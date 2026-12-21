#!/usr/bin/env node
// 옛 Reader MD 노트 정리 — 머리 속성을 1.12.3 규칙으로 갈아 끼우고, 원하면 파일 이름도 새 꼴로 바꾼다.
//
//   node tools/migrate-notes.cjs <노트 폴더>               바뀔 것만 보여 준다 (아무것도 안 고침)
//   node tools/migrate-notes.cjs <노트 폴더> --write       실제로 고친다 (원본은 <폴더>/.wih-backup-<시각>/ 에 보관)
//     --rename      파일 이름도 제목_YYYY-MM-DD_HH-mm.md 로 (옵시디언 [[링크]]가 끊길 수 있다)
//     --clear-all   리더에 쓰는 속성만 남기고 내가 넣은 속성(tags 등)까지 지운다
//
// 고치는 노트: 머리에 reader_format: plain-v1 이 있거나 cssclasses 에 리더 클래스가 있는 것만. 다른 노트는 건드리지 않는다.
// 남기는 속성: cssclasses(cracksafe-reader → wih-reader, cs-site-* → wih-site-*) · reader_format · exporter ·
//   source_start_hud_turn · source_end_hud_turn. 지우는 속성: 발췌기 · 그 전 변환기가 적던 점검용 값과 site_colors.
//   그 밖의 속성은 내가 넣은 것으로 보고 그대로 둔다(--clear-all 이면 지운다).
'use strict';
const fs = require('node:fs');
const path = require('node:path');

// ── core 시작: 아래부터 'core 끝'까지는 docs/migrate-notes.html(GitHub Pages) 에 글자 그대로 들어간다 (tester 가 같은지 본다) ──
const KEEP = ['reader_format', 'exporter', 'source_start_hud_turn', 'source_end_hud_turn'];
// 지우는 속성: 발췌기가 적던 점검용 숫자 + 그 전 변환기(converter_version: 2.12-plain-reader)가 적던 점검용 값.
const DROP = new RegExp('^(?:' + [
  'source_messages', 'source_joined_fragments', 'site_colors', 'dialogue_glyphs?_[a-z_]+', 'inline_unclosed_repaired',
  'narration_unclosed_repaired', 'fences_unclosed_repaired', 'image_links_closed',
  'source_format', 'source_file', 'converter_version', 'source_start_message', 'source_total_messages', 'narration_marks',
  'images_removed', 'lore_blocks_removed', 'unclosed_narration_repaired', 'unclosed_code_fences_repaired',
  'narration_dialogue_breaks_added', 'dialogue_names_bolded', 'pc_name', 'ai_turns', 'user_turns', 'ai_split_[a-z_]+', 'plain_[a-z_]+',
].join('|') + ')$');
const CLASS = { 'cracksafe-reader': 'wih-reader' };
const mapClass = name => Object.hasOwn(CLASS, name) ? CLASS[name] : name.replace(/^cs-site-/, 'wih-site-');
const READER_CLASS = /^(?:cracksafe-reader|wih-reader|cs-site-[a-z]+|wih-site-[a-z]+)$/;
// 옛 파일 이름: 제목_방ID끝6자_구간_2026-12-12T12-03-04-393Z.md (구간에는 _ 가 없다). 시각은 UTC.
const OLD_NAME = /^(.+)_([^_]{1,6})_([^_]+)_(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z(?: \(\d+\))?\.md$/;
const SKIP_DIRS = new Set(['.obsidian', '.trash', '.git', 'node_modules']);

// 맨 윗줄 열쇠. YAML 처럼 읽는다: 한글 · 공백이 든 이름(작품명: · 작품 이름:)도, 따옴표로 감싼 이름("인물 목록":)도 열쇠다.
// 따옴표 없는 이름은 ': ' 또는 줄 끝의 ':' 앞까지. 예전처럼 영문 이름은 'key:값'(띄어쓰기 없음)도 받는다.
const KEY_LINE = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^\s#:'"?{}[\],&*!|>%@`-][^:#]*?))[ \t]*:(?:[ \t]+(.*)|)$/;
const ASCII_KEY_LINE = /^([A-Za-z0-9_-]+)\s*:(.*)$/;
function keyOf(line) {
  const m = KEY_LINE.exec(line);
  if (m) {
    const key = m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : m[2] !== undefined ? m[2].replace(/''/g, "'") : m[3];
    return { key, inline: (m[4] || '').trim() };
  }
  const a = ASCII_KEY_LINE.exec(line);
  return a ? { key: a[1], inline: a[2].trim() } : null;
}

// 머리(--- … ---)를 맨 윗줄 열쇠마다 덩어리로 자른다. 들여쓴 줄(  - 항목) · 맨 앞 '- ' 목록 · 빈 줄은 앞 열쇠에 붙고,
// 맨 윗줄 주석(#)은 따로 한 덩어리로 그대로 둔다. 열쇠로도 목록으로도 읽히지 않는 맨 윗줄이 있으면
// 머리를 제대로 읽지 못한 것이니 null — 그 노트는 건드리지 않는다(잘못 읽고 고치면 속성이 사라진다).
function splitFront(text) {
  const m = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  if (!m) return null;
  const entries = [];
  for (const line of m[1].split('\n')) {
    const key = /^[ \t]/.test(line) || !line.trim() || /^-(?:\s|$)/.test(line) ? null : keyOf(line);
    if (key) entries.push({ key: key.key, inline: key.inline, lines: [line] });
    else if (/^#/.test(line)) entries.push({ key: null, inline: '', lines: [line] });
    else if (!/^[ \t]/.test(line) && line.trim() && !/^-(?:\s|$)/.test(line)) return null;   // 읽을 수 없는 맨 윗줄
    else if (entries.length) entries[entries.length - 1].lines.push(line);
    else if (!line.trim()) entries.push({ key: null, inline: '', lines: [line] });
    else return null;   // 열쇠 없이 들여쓴 줄 · 목록으로 시작하는 머리
  }
  return { entries, body: text.slice(m[0].length) };
}

function classesOf(entry) {
  if (!entry) return [];
  const clean = s => s.trim().replace(/^["']|["']$/g, '');
  if (entry.inline) {
    const inner = entry.inline.replace(/^\[|\]$/g, '');
    return inner.split(/[,\s]+/).map(clean).filter(Boolean);
  }
  return entry.lines.slice(1).map(l => /^\s*-\s*(.*)$/.exec(l)).filter(Boolean).map(m => clean(m[1])).filter(Boolean);
}

// 리더 노트: reader_format: plain-v1 이 있거나, cssclasses 에 리더 클래스가 있는 노트(머리에 cssclasses 만 있던 옛 노트).
function isReader(byKey, classes) {
  return /^plain-v1$/.test((byKey.get('reader_format')?.inline || '').replace(/^["']|["']$/g, '')) || classes.some(c => READER_CLASS.test(c));
}

// 노트 한 편의 새 글. 고칠 게 없으면 null.
function migrateText(text, { clearAll = false } = {}) {
  const crlf = text.includes('\r\n');
  const plain = crlf ? text.replace(/\r\n/g, '\n') : text;
  const front = splitFront(plain);
  if (!front) return null;
  const byKey = new Map(front.entries.filter(e => e.key).map(e => [e.key, e]));
  const old = classesOf(byKey.get('cssclasses'));
  if (!isReader(byKey, old)) return null;

  const classes = [...new Set(old.map(mapClass))];
  if (!classes.includes('wih-reader')) classes.unshift('wih-reader');
  const out = ['cssclasses:', ...classes.map(c => '  - ' + c)];
  for (const key of KEEP) if (byKey.has(key)) out.push(...byKey.get(key).lines);
  if (!clearAll) {
    for (const e of front.entries) {
      if (e.key === 'cssclasses' || KEEP.includes(e.key) || (e.key && DROP.test(e.key))) continue;
      out.push(...e.lines);
    }
  }
  const next = '---\n' + out.join('\n') + '\n---\n' + front.body;
  if (next === plain) return null;
  return crlf ? next.replace(/\n/g, '\r\n') : next;
}

// 옛 파일 이름 → 새 이름(내 컴퓨터 시각, 분까지). 옛 꼴이 아니면 null.
function newName(file) {
  const m = OLD_NAME.exec(file);
  if (!m) return null;
  const [, title, , , y, mo, d, h, mi, s, ms] = m;
  const when = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s, +ms));
  const two = n => String(n).padStart(2, '0');
  return `${title}_${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())}_${two(when.getHours())}-${two(when.getMinutes())}.md`;
}

// ── core 끝 ──

// 이미 있거나 이번에 쓸 이름과 겹치면 브라우저처럼 " (1)" 을 붙인다.
function freeName(dir, name, taken) {
  let candidate = name;
  for (let n = 1; fs.existsSync(path.join(dir, candidate)) || taken.has(path.join(dir, candidate)); n++)
    candidate = name.replace(/\.md$/, ` (${n}).md`);
  taken.add(path.join(dir, candidate));
  return candidate;
}

function* notes(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.wih-backup-')) yield* notes(path.join(dir, entry.name)); }
    else if (entry.isFile() && /\.md$/i.test(entry.name)) yield path.join(dir, entry.name);
  }
}

function plan(root, { rename = false, clearAll = false } = {}) {
  const taken = new Set(), changes = [];
  for (const file of notes(root)) {
    const text = fs.readFileSync(file, 'utf8');
    const fixed = migrateText(text, { clearAll });
    const candidate = rename ? newName(path.basename(file)) : null;
    let reader = fixed !== null;
    if (!reader && candidate) {
      const front = splitFront(text.replace(/\r\n/g, '\n'));
      const byKey = front ? new Map(front.entries.filter(e => e.key).map(e => [e.key, e])) : null;
      reader = !!byKey && isReader(byKey, classesOf(byKey.get('cssclasses')));
    }
    const target = reader ? candidate : null;
    const to = target ? path.join(path.dirname(file), freeName(path.dirname(file), target, taken)) : null;
    if (fixed !== null || to) changes.push({ file, text: fixed, to, original: text });
  }
  return changes;
}

// 없을 때만 false. 권한 · 잠김 같은 다른 오류는 '없음'이 아니라 멈춤이다.
function exists(p) {
  try { fs.lstatSync(p); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; }
}
function readNow(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
// 미리 본 뒤에 달라졌는지: 노트 글이 바뀌었거나 없어졌으면, 새 이름 자리에 이미 무언가 있으면 그 노트는 어긋남.
function staleOf({ file, to, original }) {
  const now = readNow(file);
  if (now !== original) return { file, why: now === null ? 'gone' : 'changed' };
  if (to && exists(to)) return { file, to, why: 'taken' };
  return null;
}
const ignoreGone = fn => { try { fn(); } catch (e) { if (e.code !== 'ENOENT') throw e; } };

// 고치기. 먼저 모든 노트를 다시 읽어 미리 볼 때와 같은지, 새 이름 자리가 비었는지 본다 — 하나라도 어긋나면 아무것도 안 고친다.
// 고치는 동안에도 노트마다 쓰기 직전 · 원본을 지우기 직전에 다시 보고, 그 사이 바뀐 노트는 건드리지 않고 conflicts 에 남긴다.
// 이미 있는 파일은 덮어쓰지 않는다(새 이름 · 원본 보관 모두 'wx' / COPYFILE_EXCL).
// 돌려주는 것: { backup: 원본 보관 폴더 | null, done: [고친 노트], conflicts: [{ file, why, to? }] }
function apply(root, changes, stamp = new Date().toISOString().replace(/[:.]/g, '-')) {
  const before = changes.map(staleOf).filter(Boolean);
  if (before.length) return { backup: null, done: [], conflicts: before };
  const backup = path.join(root, '.wih-backup-' + stamp);
  const done = [], conflicts = [];
  for (const change of changes) {
    const { file, text, to, original } = change;
    const late = staleOf(change);
    if (late) { conflicts.push(late); continue; }
    const keep = path.join(backup, path.relative(root, file));
    fs.mkdirSync(path.dirname(keep), { recursive: true });
    fs.copyFileSync(file, keep, fs.constants.COPYFILE_EXCL);
    // 새 글을 옆에 먼저 쓰고(새 이름이면 그 자리, 아니면 임시 파일), 원본이 그대로인지 한 번 더 본 뒤에 바꾼다.
    const next = to || `${file}.wih-tmp-${process.pid}-${Date.now()}-${done.length}`;
    try {
      if (text !== null) fs.writeFileSync(next, text, { flag: 'wx' });
      else fs.copyFileSync(file, next, fs.constants.COPYFILE_EXCL);
    } catch (e) {
      if (e.code === 'EEXIST') { conflicts.push({ file, to, why: 'taken' }); continue; }
      throw e;
    }
    if (readNow(file) !== original) {
      ignoreGone(() => fs.unlinkSync(next));   // 방금 이 도구가 만든 파일만 걷는다
      conflicts.push({ file, why: 'changed' });
      continue;
    }
    if (to) fs.unlinkSync(file);
    else fs.renameSync(next, file);
    done.push(file);
  }
  return { backup: done.length ? backup : null, done, conflicts };
}

const WHY = { changed: '미리 본 뒤에 글이 바뀜', gone: '미리 본 뒤에 없어짐', taken: '새 이름 자리에 이미 파일이 있음' };

function main(argv) {
  const FLAGS = ['--write', '--rename', '--clear-all'];
  const args = argv.filter(a => !FLAGS.includes(a));
  const bad = args.filter(a => a.startsWith('--'));
  if (bad.length || args.length !== 1) {
    console.error((bad.length ? `모르는 옵션 ${bad.join(' ')}\n` : '') + '쓰는 법: node tools/migrate-notes.cjs <노트 폴더> [--write] [--rename] [--clear-all]');
    return 1;
  }
  const root = path.resolve(args[0]);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) { console.error(`폴더가 없어: ${root}`); return 1; }
  const write = argv.includes('--write');
  const changes = plan(root, { rename: argv.includes('--rename'), clearAll: argv.includes('--clear-all') });
  for (const { file, text, to } of changes) {
    const rel = path.relative(root, file);
    console.log(`${text !== null ? '속성 정리' : '         '}${to ? ' · 이름 → ' + path.relative(root, to) : ''}  ${rel}`);
  }
  if (!changes.length) { console.log('고칠 노트가 없어요.'); return 0; }
  if (!write) { console.log(`\n${changes.length}개 노트가 바뀔 예정이에요. 실제로 바꾸려면 --write 를 붙여 다시 돌려 주세요.`); return 0; }
  const { backup, done, conflicts } = apply(root, changes);
  const list = conflicts.map(c => `  ${WHY[c.why]}: ${path.relative(root, c.file)}${c.to ? ' → ' + path.relative(root, c.to) : ''}`).join('\n');
  if (!done.length && conflicts.length) {
    console.error(`\n미리 본 뒤에 달라진 노트가 있어서 아무것도 안 고쳤어요. 다시 돌려 주세요.\n${list}`);
    return 1;
  }
  console.log(`\n${done.length}개 노트를 고쳤어요. 원본은 ${path.relative(root, backup)} 에 있어요.`);
  if (conflicts.length) { console.error(`고치는 사이 달라진 ${conflicts.length}개는 건드리지 않았어요.\n${list}`); return 1; }
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { migrateText, splitFront, newName, plan, apply, main, OLD_NAME };
