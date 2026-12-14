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
const mapClass = name => CLASS[name] || name.replace(/^cs-site-/, 'wih-site-');
const READER_CLASS = /^(?:cracksafe-reader|wih-reader|cs-site-[a-z]+|wih-site-[a-z]+)$/;
// 옛 파일 이름: 제목_방ID끝6자_구간_2026-12-12T12-03-04-393Z.md (구간에는 _ 가 없다). 시각은 UTC.
const OLD_NAME = /^(.+)_([^_]{1,6})_([^_]+)_(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z(?: \(\d+\))?\.md$/;
const SKIP_DIRS = new Set(['.obsidian', '.trash', '.git', 'node_modules']);

// 머리(--- … ---)를 맨 윗줄 열쇠마다 덩어리로 자른다. 들여쓴 줄(  - 항목)은 앞 열쇠에 붙는다.
function splitFront(text) {
  const m = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  if (!m) return null;
  const entries = [];
  for (const line of m[1].split('\n')) {
    const key = /^([A-Za-z0-9_-]+)\s*:(.*)$/.exec(line);
    if (key) entries.push({ key: key[1], inline: key[2].trim(), lines: [line] });
    else if (entries.length) entries[entries.length - 1].lines.push(line);
    else entries.push({ key: null, inline: '', lines: [line] });   // 열쇠 없는 앞 줄(주석 등)은 그대로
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
    else if (/\.md$/i.test(entry.name)) yield path.join(dir, entry.name);
  }
}

function plan(root, { rename = false, clearAll = false } = {}) {
  const taken = new Set(), changes = [];
  for (const file of notes(root)) {
    const text = fs.readFileSync(file, 'utf8');
    const fixed = migrateText(text, { clearAll });
    const front = fixed === null ? splitFront(text.replace(/\r\n/g, '\n')) : null;
    const byKey = front ? new Map(front.entries.filter(e => e.key).map(e => [e.key, e])) : null;
    const reader = fixed !== null || (!!byKey && isReader(byKey, classesOf(byKey.get('cssclasses'))));
    const target = rename && reader ? newName(path.basename(file)) : null;
    const to = target ? path.join(path.dirname(file), freeName(path.dirname(file), target, taken)) : null;
    if (fixed !== null || to) changes.push({ file, text: fixed, to });
  }
  return changes;
}

function apply(root, changes, stamp = new Date().toISOString().replace(/[:.]/g, '-')) {
  const backup = path.join(root, '.wih-backup-' + stamp);
  for (const { file, text, to } of changes) {
    const keep = path.join(backup, path.relative(root, file));
    fs.mkdirSync(path.dirname(keep), { recursive: true });
    fs.copyFileSync(file, keep);
    if (text !== null) { const temp = file + '.wih-tmp'; fs.writeFileSync(temp, text); fs.renameSync(temp, file); }
    if (to) fs.renameSync(file, to);
  }
  return backup;
}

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
  const backup = apply(root, changes);
  console.log(`\n${changes.length}개 노트를 고쳤어요. 원본은 ${path.relative(root, backup)} 에 있어요.`);
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { migrateText, newName, plan, apply, main, OLD_NAME };
