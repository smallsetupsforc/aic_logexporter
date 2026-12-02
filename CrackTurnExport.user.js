// ==UserScript==
// @name         크랙 · 턴 체크 로그 저장
// @namespace    chirona.crack.turn-export
// @version      1.9.4
// @updateURL    https://raw.githubusercontent.com/smallsetupsforc/aic_logexporter/main/CrackTurnExport.user.js
// @downloadURL  https://raw.githubusercontent.com/smallsetupsforc/aic_logexporter/main/CrackTurnExport.user.js
// @description  방 전체, 체크한 말풍선 또는 HUD 턴부터 선택한 종료점까지 HTML, Markdown, TXT로 저장
// @match        https://crack.wrtn.ai/*
// @grant        GM_xmlhttpRequest
// @connect      crack-api.wrtn.ai
// @run-at       document-idle
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  // @@TEXT_BEGIN
  // 글 처리. 화면·네트워크에 손대지 않는다. 하네스가 이 사이만 잘라 검사한다.
  const EXPORTER = 'crack-turn-export 1.9.4';
  const REPAIR_DEFAULTS = { join: true, images: true, fences: true, inline: true };

  // 상태줄을 칸 단위로 읽는다. 일반 문장 속 숫자와 코드 예시는 턴으로 세지 않는다.
  function turnNumber(body) {
    let fence = '';
    for (let line of body.normalize('NFKC').split(/\r?\n/)) {
      line = line.trim().replace(/^>\s*/, '');
      const delimiter = line.match(/^(`{3,}|~{3,})/);
      if (delimiter) {
        if (!fence) fence = delimiter[1];
        else if (delimiter[1][0] === fence[0] && delimiter[1].length >= fence.length) fence = '';
        continue;
      }
      if (fence) continue;
      line = line.replace(/^#{1,6}\s+/, '');
      for (let cell of line.split(/[|│┃║]/)) {
        cell = cell.trim().replace(/^[\s\[〔【(*]+|[\s\]〕】)*]+$/g, '');
        const hit = cell.match(/^(?:#\s*(\d+)|(?:turn|t|턴)\s*[:.#-]?\s*\(?\s*(\d+)\s*\)?|(?:제\s*)?(\d+)\s*턴)$/i);
        if (hit) return Number(hit[1] ?? hit[2] ?? hit[3]);
      }
    }
    return null;
  }

  // 전체 HUD를 붙여넣어도 턴 표시가 들어 있는 칸만 비교한다.
  const normalizeHUD = text => text.normalize('NFKC').replace(/[︎️]/g, '').trim();
  function hudMatcher(template) {
    const example = normalizeHUD(template);
    const slot = /\{턴\}/.exec(example) || /(?<!\d)0(?!\d)/.exec(example);
    if (!slot) return null;
    const left = example.slice(0, slot.index).split(/[|│┃║\[]/).pop().trim();
    const right = example.slice(slot.index + slot[0].length).split(/[|│┃║\[\]]/)[0].trim();
    const literal = part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
    const re = new RegExp('(?:^|[\\s|│┃║\\[])\\s*' + literal(left) + '\\s*(\\d+)\\s*' + literal(right) + '\\s*(?=$|[|│┃║\\[\\]])', 'i');
    return body => {
      for (const line of body.split(/\r?\n/)) {
        const hit = re.exec(normalizeHUD(line).replace(/^(?:>\s*|#{1,6}\s+)+/, '').replace(/\*\*/g, ''));
        if (hit) return Number(hit[1]);
      }
      return null;
    };
  }

  function content(value) {
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) return value.map(content).join('\n');
    if (value == null) return '';
    if (typeof value.text === 'string') return value.text;
    if (value.content != null) return content(value.content);
    return JSON.stringify(value);
  }

  const label = row => row.role + (row.hudLabel ? ' · ' + row.hudLabel : row.turn == null ? '' : ' · #' + row.turn);
  // 일부 화면은 원문 ID와 별도의 그룹 ID를 쓴다. 본문 전체가 유일하게 일치할 때만 대체한다.
  function visibleText(body) {
    return withoutComments(body).replace(IMAGE, '').replace(/\[([^\]\r\n]+)\]\([^\r\n)]*\)/g, '$1')
      .replace(/^\s*(?:#{1,6}\s+|>\s*)/gm, '').replace(/[\s*`_]/g, '').normalize('NFC');
  }
  const escape = s => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);

  // 숨김 컨테이너 — 인젝터(RP Context Manager, 위시알피 등)가 심는 <!--NAME_START … NAME_END-->.
  // 여는 이름과 닫는 이름이 맞물릴 때만 블록으로 본다. 도구 이름에 매이지 않고,
  // 짝이 다른 주석 두 개(<!--A_START--> … <!--B_END-->)를 하나로 묶어 본문을 지우는 일도 없다.
  // 한 주석으로 감싼 형태와 여닫는 주석 한 쌍 형태를 모두 덮는다.
  const hiddenBlock = /<!--\s*([A-Za-z0-9_]+?)_START\b[\s\S]*?\1_END\s*-->|&lt;!--\s*([A-Za-z0-9_]+?)_START\b[\s\S]*?\2_END\s*--&gt;/gi;
  // 블록을 먼저 소비한 뒤에 남은 개별 주석을 본다.
  const commentOrContext = /<!--\s*([A-Za-z0-9_]+?)_START\b[\s\S]*?\1_END\s*-->|&lt;!--\s*([A-Za-z0-9_]+?)_START\b[\s\S]*?\2_END\s*--&gt;|<!--[\s\S]*?-->|&lt;!--[\s\S]*?--&gt;/gi;
  const withoutHidden = body => body.replace(hiddenBlock, '');
  const markdownComment = /^[ \t]*\[(?:\/\/|comment)\]:[ \t]*#[ \t]*\([^\r\n]*\)[ \t]*\r?$/gmi;
  const withoutComments = body => body.replace(commentOrContext, '').replace(markdownComment, '');

  function firstContent(lines) {
    let hidden = false;
    return lines.findIndex(line => {
      const text = line.trim();
      if (!text || /^\[(?:\/\/|comment)\]:\s*#\s*\(.*\)$/i.test(text)) return false;
      if (hidden || /^(?:<!--|&lt;!--)/i.test(text)) {
        hidden = !/(?:-->|--&gt;)/i.test(text);
        return false;
      }
      return true;
    });
  }

  const hudTime = text => /\d{4}\s*(?:[./-]\s*\d{1,2}|년)|\b\d{1,2}:\d{2}\b/u.test(text);

  function readHeader(lines, matchHUD) {
    const index = firstContent(lines);
    if (index < 0) return null;
    const text = lines[index].trim().replace(/^(?:>\s*|#{1,6}\s+)+/, '');
    const plain = normalizeHUD(text).replace(/^\*\*|\*\*$/g, '');
    if (/^(?:`{3,}|~{3,})/.test(plain)) return null;
    const firstCell = plain.split(/[|│┃║]/, 1)[0].trim().replace(/^[\[〔【\s]+|[\]〕】\s]+$/g, '');
    const branch = firstCell.match(/^T-IF(?:\s*\+\s*(\d+))?$/i);
    const decorated = firstCell.match(/^[^\p{L}\p{N}]{1,24}T\s*\(\s*(\d+)\s*\)$/iu);
    const turn = decorated ? Number(decorated[1]) : turnNumber(plain);
    const custom = matchHUD?.(plain) ?? null;
    const timestamp = /[|│┃║]/.test(plain) && hudTime(plain) &&
      (/^[\[〔【]/.test(plain) || /^\p{Extended_Pictographic}/u.test(plain));
    if (!branch && turn === null && custom === null && !timestamp) return null;

    const parts = [text];
    let end = index + 1;
    const detail = (lines[end] || '').trim();
    if (/^[⤷↳]\s*\S/u.test(detail) || (decorated && /^\[/.test(detail) && hudTime(detail))) {
      parts.push(detail);
      end++;
    }
    return { index, end, text: parts.join(' '), turn, custom, branch: branch?.[0] ?? null };
  }

  // 턴 판정. 숨김 블록을 먼저 걷어내므로 인젝터가 HUD 위에 블록을 심어도,
  // 블록 안에 HUD처럼 생긴 줄이 있어도 흔들리지 않는다.
  function detectTurns(body, matchHUD) {
    const text = withoutHidden(body);
    const leading = text.split(/\r?\n/, 12);
    const header = readHeader(leading, matchHUD);
    const turn = header ? header.turn : turnNumber(text);
    const selected = matchHUD ? (header ? header.custom : matchHUD(text)) : turn;
    return { hudTurn: selected, turn: header?.branch ? null : turn ?? selected, hudLabel: header?.branch ?? null };
  }

  function cleanBody(body, opts) {
    let out = body;
    if (opts.context || opts.comments) {
      out = out.replace(commentOrContext, (block, a, b) => ((a || b) ? opts.context : opts.comments) ? '' : block);
    }
    if (opts.comments) {
      out = out.replace(markdownComment, '');
    }
    if (opts.ooc) {
      out = out.replace(/<(ooc_lore_context|ooc)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
        .replace(/&lt;(ooc_lore_context|ooc)\b[\s\S]*?&gt;[\s\S]*?&lt;\/\1\s*&gt;/gi, '')
        .replace(/\[OOC\][\s\S]*?\[\/OOC\]/gi, '')
        .replace(/\[\s*OOC\s*[:：](?:[^\[\]]|\[[^\[\]]*\])*\]|\(\s*OOC\s*[:：](?:[^()]|\([^()]*\))*\)/gi, '')
        .replace(/^[ \t]*(?:\/ooc\b|OOC[ \t]*[:：])[^\r\n]*/gmi, '');
    }
    if (opts.images) {
      out = out.replace(/!\[(?:\\.|[^\]\\\r\n])*\]\([ \t]*(?:<[^>\r\n]*>|(?:\\.|[^\s()\\]|\([^()\r\n]*\))*)(?:[ \t]+(?:"[^"\r\n]*"|'[^'\r\n]*'))?[ \t]*\)/g, '')
        .replace(/!\[\[[^\]\r\n]+\.(?:png|jpe?g|gif|webp|bmp|svg|avif)(?:\|[^\]\r\n]*)?\]\]/gi, '')
        .replace(/<picture\b[^>]*>[\s\S]*?<\/picture\s*>|<img\b[^>]*>|<source\b[^>]*>|\{\{image:[^}\r\n]+\}\}/gi, '')
        .replace(/^[ \t]*!\[[^\]\r\n]*\]\((https?:\/\/[^\s<>()]+)[ \t]*\r?$/gmi, (line, url) =>
          hasImageExtension(imageDestination(url)) ? '' : line);
    }
    if (opts.urls) {
      out = out.replace(/^[ \t]*(?:https?:\/\/[^\s<>]+|<https?:\/\/[^\s<>]+>)[ \t]*\r?$/gmi, '');
    }
    if (opts.blanks) {
      out = out.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
    }
    return out;
  }

  // 대사 마커. 크랙 판본에 따라 ｜(U+FF5C) · |(U+007C) · │(U+2502) 셋이 나온다.
  // 전부 **이름**｜ 로 통일하되, 원래 무엇이었는지는 tally에 센다 — 판본(모델) 식별 지표라
  // 통일하면서 지우면 안 된다.
  //   표준형      이름｜"대사"               이름 48자까지
  //   공백 없음   이름|"대사"  이름│"대사"     이름 48자까지
  //   공백 낀 형태 이름 | "대사"              이름 15자까지 — 서술 문장이 대사로 오인되는 것을 막는다
  // 이름은 글자·숫자로 시작해야 하므로 HUD([ T0 | …)와 표(|…|)는 걸리지 않는다.
  const QUOTE = /["“‘'「『]/;
  const QUOTE_WIDE = /["“”‘’'「『(（[]/;
  const SPEAKER = /^(?<name>[\p{L}\p{N}][\p{L}\p{N} .·’'_-]{0,47}?)(?<before>[ \t]*)(?<sep>[｜│|⌇Ιㅣ])(?<after>[ \t]*)/u;
  const BOLD_SPEAKER = /^\*\*(?<name>[^*\r\n]+?)\*\*(?<before>[ \t]*)(?<sep>[｜│|⌇Ιㅣ])(?<after>[ \t]*)/u;
  const BOLD_SEPARATOR = /^\*\*(?<name>[^*\r\n]+?)(?<before>[ \t]*)(?<sep>[｜│|⌇Ιㅣ])\*\*(?<after>[ \t]*)/u;
  const GLYPH = { '｜': 'fullwidth', '|': 'ascii', '│': 'boxdraw', '⌇': 'wavy', 'Ι': 'iota', 'ㅣ': 'hangul' };
  const GLYPH_NAMES = { fullwidth: '전각', ascii: '반각', boxdraw: '박스', wavy: '물결', iota: '이오타', hangul: '한글 ㅣ' };
  const glyphKeys = Object.keys(GLYPH_NAMES);

  function speakerLine(line, tally) {
    for (const re of [BOLD_SPEAKER, BOLD_SEPARATOR, SPEAKER]) {
      const m = re.exec(line);
      if (!m) continue;
      const [all] = m;
      const { name, before, sep, after } = m.groups;
      const next = line.charAt(all.length);
      const bolded = re !== SPEAKER;
      const unquoted = bolded && sep === '｜' && /^[\p{L}\p{N}]/u.test(name) && /^[\p{L}\p{N}…]/u.test(next) &&
        !/^(?:날짜|시간|시각|장소|위치|상황|상태|관계|날씨|복장|턴)$/.test(name.trim());
      const quoted = sep === '｜' || !(before || after)
        ? QUOTE.test(next)
        : (bolded || name.length <= 15) && QUOTE_WIDE.test(next);
      if (!quoted && !unquoted) return null;
      if (tally) tally[GLYPH[sep]]++;
      return '**' + name.trimEnd() + '**｜' + line.slice(all.length);
    }
    return null;
  }

  const newTally = () => ({ fullwidth: 0, ascii: 0, boxdraw: 0, wavy: 0, iota: 0, hangul: 0,
    repaired: 0, narration: 0, fences: 0, images: 0 });

  // 이미지는 혼자 한 단락에 둔다. 이미지 바로 뒤에 글이 붙으면 옵시디언이 둘을 한 덩어리로 읽는다.
  //   <img …> 한 줄 + 다음 줄 글  → 그 글이 HTML 블록에 먹혀 마크다운(**이름**)이 안 풀린다
  //   ![](…)베인｜"대사" 같은 줄   → 줄이 이미지로 시작해 대사 줄로 못 알아본다
  //   빈 줄 없이 이어진 다음 줄     → 이미지와 한 단락이 되어 리더 스니펫이 대사 줄로 못 잡는다
  // 그래서 이미지 앞뒤에 빈 줄을 넣는다. 코드펜스 안은 그대로, 이미지가 없으면 한 글자도 안 바뀐다.
  const IMAGE = /<picture\b[^>]*>[\s\S]*?<\/picture\s*>|<img\b[^>]*>|!\[(?:\\.|[^\]\\\r\n])*\]\([^)\r\n]*\)|!\[\[[^\]\r\n]+\]\]|\{\{image:[^}\r\n]+\}\}/gi;
  const GAP = {};                         // 넣은 빈 줄 표시. 원래 있던 빈 줄과 겹치면 하나로 합친다
  const openImage = /^(!\[[^\]\r\n]*\]\()(https?:\/\/[^\s<>()]+)$/i;

  function imageDestination(value) {
    try {
      const url = new URL(value);
      return /^https?:$/.test(url.protocol) && !!url.hostname && !url.username && !url.password ? url : null;
    } catch {
      return null;
    }
  }
  const hasImageExtension = url => !!url && /\.(?:png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(url.pathname);

  function pendingFence(text) {
    let open = '';
    for (const line of text.split('\n')) {
      const mark = fenceMarker(line);
      if (!mark) continue;
      if (!open) open = mark[1];
      else if (fenceEnds(mark, open)) open = '';
    }
    return open;
  }

  const fenceMarker = line => /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
  const fenceEnds = (mark, open) => mark[1][0] === open[0] && mark[1].length >= open.length && !mark[2].trim();

  const normalizeRow = row => row.body.includes('\r') ? { ...row, body: row.body.replace(/\r\n?/g, '\n') } : row;

  function joinBrokenPair(previous, row, repair, matchHUD) {
    if (previous?.role !== 'AI' || row.role !== 'AI') return null;
    previous = normalizeRow(previous);
    row = normalizeRow(row);
    const before = previous.body.trimEnd();
    const tail = before.slice(before.lastIndexOf('\n') + 1);
    const image = repair.images && openImage.exec(tail.trim());
    const openNarration = /^\*(?!\*)[^*]+$/.test(tail);
    const koreanSplit = /[가-힣]지$|(?:^|\s)[그이저]$/.test(tail);
    const mightCloseFence = repair.join && /(?:^|\n) {0,3}(?:`{3,}|~{3,})[\t ]*(?:\n|$)/.test(row.body);
    if (!image && !(repair.join && (openNarration || koreanSplit || mightCloseFence))) return null;

    const lines = row.body.split('\n');
    const start = firstContent(lines);
    if (start < 0 || readHeader(lines, matchHUD)) return null;
    // Only drop leading comments already present in the previous fragment.
    const previousPrefix = previous.body.split('\n', start + 1).map(line => line.trim());
    if (lines.slice(0, start).some(line => line.trim() && !previousPrefix.includes(line.trim()))) return null;

    const head = lines[start].trimStart();
    const existingFence = pendingFence(before);
    const headFence = fenceMarker(head);
    const imageTail = image && !existingFence && /^([^\s<>()]+)\)(?=$|[ \t])/.exec(head);
    const joinedImage = imageTail && imageDestination(image[2] + imageTail[1]);
    let separator = null;
    if (joinedImage && (imageTail[1].startsWith('/') || hasImageExtension(joinedImage))) {
      separator = '';
    } else if (repair.join && existingFence && headFence && fenceEnds(headFence, existingFence)) {
      separator = '\n';
    } else if (repair.join && !existingFence && /^[가-힣]/.test(head)) {
      const closesNarration = openNarration && /[^*]\*$/.test(head);
      const joinedWord = /지$/.test(tail) && /^만(?:[,.!?\s]|$)/.test(head);
      const separateWord = (/지$/.test(tail) && /^않[가-힣]/.test(head)) ||
        /(?:^|\s)[그이저]$/.test(tail);
      const explicitSpacing = /^[ \t]/.test(lines[start]) || /^[ \t]/.test(previous.body.slice(before.length));
      if (joinedWord) separator = explicitSpacing ? ' ' : '';
      else if (closesNarration || separateWord) separator = ' ';
    }
    if (separator === null) return null;
    return {
      ...previous, body: before + separator + [head, ...lines.slice(start + 1)].join('\n'),
      sourceCount: (previous.sourceCount || 1) + (row.sourceCount || 1)
    };
  }

  function joinBrokenRows(rows, repair, matchHUD) {
    if (!repair.join && !repair.images) return rows;
    const result = [];
    for (const original of rows) {
      const row = normalizeRow(original);
      const merged = joinBrokenPair(result.at(-1), row, repair, matchHUD);
      if (merged) result[result.length - 1] = merged;
      else result.push(row);
    }
    return result;
  }

  function selectExportRows(rows, start, end, repair, matchHUD) {
    if (!repair.join && !repair.images) return rows.slice(start, end);
    // Both checkboxes include the whole response when the boundary is a confirmed split.
    while (start > 0 && joinBrokenPair(rows[start - 1], rows[start], repair, matchHUD)) start--;
    const selected = joinBrokenRows(rows.slice(start, end), repair, matchHUD);
    while (end < rows.length) {
      const merged = joinBrokenPair(selected.at(-1), rows[end], repair, matchHUD);
      if (!merged) break;
      selected[selected.length - 1] = merged;
      end++;
    }
    return selected;
  }

  function closeSpeech(line) {
    const opening = line.match(/^\*\*[^*\n]+\*\*｜(["“‘「『])/);
    if (!opening) return line;
    const closing = { '"': '"', '“': '”', '‘': '’', '「': '」', '『': '』' }[opening[1]];
    const rest = line.slice(opening[0].length);
    if (!rest.trim()) return line;
    for (const character of rest.matchAll(/\\.|./gu)) {
      if (character[0] === closing) return line;
    }
    return line.trimEnd() + closing;
  }

  function isInfoBlock(lines, index, afterHeader) {
    const [first = '', second = '', third = ''] = lines.slice(index + 1, index + 4).map(line => line.trim());
    if (/^\[(?:👕|💞|⏰|📱)\s*[:：]/u.test(first)) return true;
    if (first.startsWith('💗') && second.startsWith('⭐') && third.startsWith('🤝')) return true;
    if (index !== afterHeader) return false;
    return (first.startsWith('👤') && second.startsWith('🥼') && third.startsWith('💬')) ||
      (first.startsWith('🚩') && second.startsWith('🏈') && third.startsWith('💬')) ||
      (/^\[[^\]]+\]\s*[:：]/.test(first) && /^\[각인\]/.test(second) && /^\[파트너\]/.test(third));
  }
  function isolateImages(body) {
    if (body.search(IMAGE) < 0) return body;
    const out = [];
    const gap = () => { const last = out[out.length - 1]; if (out.length && last !== '' && last !== GAP) out.push(GAP); };
    let fence = '', afterImage = false;
    for (const line of body.split('\n')) {
      const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
      if (fence) {
        if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && /^[ \t]*$/.test(marker[2])) fence = '';
        out.push(line); continue;
      }
      if (marker && (marker[1][0] !== '`' || !marker[2].includes('`'))) {
        if (afterImage) gap();
        fence = marker[1]; afterImage = false; out.push(line); continue;
      }
      if (!line.trim()) {
        if (out[out.length - 1] === GAP) out[out.length - 1] = ''; else out.push(line);
        afterImage = false; continue;
      }
      const hits = /^(?: {4}|\t)/.test(line) ? [] : [...line.matchAll(IMAGE)];
      if (!hits.length) { if (afterImage) gap(); out.push(line); afterImage = false; continue; }
      let at = 0;
      for (const hit of hits) {
        const text = line.slice(at, hit.index).replace(/\s+$/, '');
        if (text.trim()) { if (afterImage) gap(); out.push(at ? text.replace(/^\s+/, '') : text); }
        gap(); out.push(hit[0]); afterImage = true;
        at = hit.index + hit[0].length;
      }
      const rest = line.slice(at).replace(/^\s+/, '');
      if (rest) { gap(); out.push(rest); afterImage = false; }
    }
    while (out[out.length - 1] === GAP) out.pop();
    return out.map(line => line === GAP ? '' : line).join('\n');
  }

  function readerLines(body, user, tally, repair, matchHUD) {
    const lines = isolateImages(body.replace(/\r\n?/g, '\n')).split('\n');
    const header = user ? null : readHeader(lines, matchHUD);
    let afterHeader = header?.end ?? -1;
    if (afterHeader >= 0) {
      while (afterHeader < lines.length && (!lines[afterHeader].trim() || /^-{3,}$/.test(lines[afterHeader].trim()))) afterHeader++;
    }
    let fence = '';
    const rendered = lines.map((line, index) => {
      const marker = fenceMarker(line);
      if (fence) {
        if (marker && fenceEnds(marker, fence)) fence = '';
        return line;
      }
      if (marker && (marker[1][0] !== '`' || !marker[2].includes('`'))) {
        fence = marker[1];
        if (!marker[2] && isInfoBlock(lines, index, afterHeader)) return line + 'info';
        return line;
      }
      if (/^(?: {4}|\t)/.test(line)) return line;
      if (repair.images) {
        const image = openImage.exec(line.trim());
        const url = image && imageDestination(image[2]);
        if (hasImageExtension(url)) {
          if (tally) tally.images++;
          return line.trimEnd() + ')';
        }
      }
      if (!user) {
        const spoken = speakerLine(line, tally);
        if (spoken !== null) {
          const closed = repair.inline ? closeSpeech(spoken) : spoken;
          if (tally && closed !== spoken) tally.repaired++;
          return closed;
        }
      }
      // 통짜 지문 한 줄만 지문으로 본다. 줄 안의 강조는 그대로 둔다.
      const narration = /^\*(?![\s*])(.+?)(?<![\s*])\*$/.exec(line);
      if (narration && !/(?<![\\*])\*(?!\*)/.test(narration[1])) return user ? '==' + narration[1] + '==' : narration[1];
      // 닫는 별표가 빠진 통짜 지문(`*그는 창가에 …`). 두면 별표가 글자로 찍힌다.
      const open = repair.inline && /^(\*\*|==|\*)(?![\s*])([^*=\r\n]+?)\s*$/u.exec(line);
      if (open && (open[1] !== '==' || user)) {
        if (tally) tally.repaired++;
        if (open[1] === '*') {
          if (tally) tally.narration++;
          return user ? '==' + open[2] + '==' : open[2];
        }
        return open[1] + open[2] + open[1];
      }
      return line;
    });
    if (fence && repair.fences) {
      rendered.push(fence);
      if (tally) tally.fences++;
    }
    return { lines: rendered, heading: header };
  }

  function readerMarkdown(rows, title, matchHUD, stats, repair = REPAIR_DEFAULTS) {
    const total = newTally();
    const seq = [];                       // AI 메시지별 우세 글리프 — 판본이 바뀐 지점을 찾는다
    let firstTurn = null, lastTurn = null;
    let sourceMessages = 0;
    const blocks = [];
    for (const [index, row] of rows.entries()) {
      const user = row.role === '유저';
      sourceMessages += row.sourceCount || 1;
      const tally = newTally();
      const { lines, heading } = readerLines(row.body, user, tally, repair, matchHUD);
      for (const k in total) total[k] += tally[k];
      if (user) {
        if (index) blocks.push('---');
        blocks.push(['> [!user]', ...lines.map(line => line ? '> ' + line : '>')].join('\n'));
        continue;
      }
      if (Number.isInteger(row.turn)) {
        if (firstTurn === null) firstTurn = row.turn;
        if (lastTurn === null || row.turn > lastTurn) lastTurn = row.turn;
      }
      const dominant = glyphKeys.reduce((a, b) => tally[b] > tally[a] ? b : a);
      if (tally[dominant]) seq.push({ kind: dominant, turn: row.turn });

      if (heading) {
        blocks.push('###### ' + heading.text, '---');
        lines.splice(heading.index, heading.end - heading.index);
        const next = firstContent(lines);
        if (next >= 0 && /^-{3,}$/.test(lines[next].trim())) lines.splice(next, 1);
      } else {
        blocks.push('###### ' + (row.role === 'AI' ? '✦' : label(row)));
      }
      const rendered = lines.join('\n').replace(/^(?:[ \t]*\n)+/, '');
      if (rendered) blocks.push(rendered);
    }

    const switches = seq.slice(1).filter((s, i) => s.kind !== seq[i].kind);
    const switchTurns = switches.map(s => s.turn).filter(Number.isInteger);
    const front = ['---', 'cssclasses:', '  - cracksafe-reader', 'reader_format: plain-v1',
      'exporter: ' + EXPORTER, 'source_messages: ' + sourceMessages];
    if (sourceMessages > rows.length) front.push('source_joined_fragments: ' + (sourceMessages - rows.length));
    if (firstTurn !== null) front.push('source_start_hud_turn: ' + firstTurn, 'source_end_hud_turn: ' + lastTurn);
    front.push('dialogue_glyph_fullwidth: ' + total.fullwidth, 'dialogue_glyph_ascii: ' + total.ascii,
      'dialogue_glyph_boxdraw: ' + total.boxdraw, 'dialogue_glyph_switch_points: ' + switches.length);
    for (const glyph of glyphKeys.slice(3)) {
      if (total[glyph]) front.push('dialogue_glyph_' + glyph + ': ' + total[glyph]);
    }
    if (switchTurns.length) front.push('dialogue_glyph_switch_turns: [' + switchTurns.join(', ') + ']');
    if (total.repaired) front.push('inline_unclosed_repaired: ' + total.repaired);
    if (total.narration) front.push('narration_unclosed_repaired: ' + total.narration);
    if (total.fences) front.push('fences_unclosed_repaired: ' + total.fences);
    if (total.images) front.push('image_links_closed: ' + total.images);
    front.push('---');

    if (stats) Object.assign(stats, total, { switches: switches.length, switchTurns, firstTurn, lastTurn, sourceMessages });
    return [front.join('\n'), '# ' + title.replace(/[\r\n]+/g, ' '), ...blocks].join('\n\n') + '\n';
  }

  const htmlInlineToken = /(?<code>`+)(?<literal>[^`\n]+)\k<code>(?!`)|(?<imageTag><img\b[^>\n]*>)|(?<linked>!?)\[(?<caption>[^\]\n]*)\]\((?<target><[^>\n]+>|[^\s<>()]+(?:\([^()\n]*\)[^\s<>()]*)*)(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'))?[ \t]*\)|(?<strong>\*\*|__)(?<strongText>.+?)\k<strong>|~~(?<strike>[^~\n]+)~~|==(?<mark>[^=\n]+)==|(?<em>\*|_)(?!\s)(?<emText>[^*_\n]+?)\k<em>/gi;

  function htmlAttribute(tag, name) {
    const match = new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'=<>`]+))', 'i').exec(tag);
    return match ? match[1] ?? match[2] ?? match[3] : '';
  }

  function transcriptImage(source, alt, dimensions = '') {
    const url = imageDestination(source);
    return url ? '<img src="' + escape(url.href) + '" alt="' + escape(alt) + '"' + dimensions +
      ' loading="lazy" decoding="async" referrerpolicy="no-referrer">' : '';
  }

  function inlineHtml(value, depth = 0) {
    if (!value || depth >= 3) return escape(value);
    let result = '';
    let offset = 0;
    for (const match of value.matchAll(htmlInlineToken)) {
      result += escape(value.slice(offset, match.index));
      const token = match.groups;
      if (token.code) result += '<code>' + escape(token.literal) + '</code>';
      else if (token.imageTag) {
        const width = htmlAttribute(token.imageTag, 'width');
        const height = htmlAttribute(token.imageTag, 'height');
        const dimensions = /^[1-9]\d{0,4}$/.test(width) && /^[1-9]\d{0,4}$/.test(height) ?
          ' width="' + width + '" height="' + height + '"' : '';
        result += transcriptImage(htmlAttribute(token.imageTag, 'src'),
          htmlAttribute(token.imageTag, 'alt'), dimensions) || escape(match[0]);
      } else if (token.target !== undefined) {
        const source = token.target.replace(/^<|>$/g, '');
        const url = imageDestination(source);
        if (token.linked) result += transcriptImage(source, token.caption) || escape(match[0]);
        else result += url ? '<a href="' + escape(url.href) + '" rel="noreferrer noopener">' +
          inlineHtml(token.caption || url.href, depth + 1) + '</a>' : escape(match[0]);
      } else {
        const style = token.strong ? ['strong', token.strongText] : token.strike ? ['del', token.strike] :
          token.mark ? ['mark', token.mark] : ['em', token.emText];
        result += '<' + style[0] + '>' + inlineHtml(style[1], depth + 1) + '</' + style[0] + '>';
      }
      offset = match.index + match[0].length;
    }
    return result + escape(value.slice(offset));
  }

  const transcriptList = /^[ \t]{0,3}(?:([-+*])|(\d{1,8})[.)])[ \t]+(.+)$/;

  function transcriptBlocks(body, matchHUD, quoteDepth = 0, allowHUD = true) {
    const lines = body.replace(/\r\n?/g, '\n').split('\n');
    const hud = allowHUD ? readHeader(lines, matchHUD) : null;
    const chunks = [];
    let paragraph = [];
    let hidden = false;
    function flush() {
      if (!paragraph.length) return;
      chunks.push('<p>' + paragraph.map(line => inlineHtml(line)).join('<br>\n') + '</p>');
      paragraph = [];
    }

    for (let index = 0; index < lines.length; index++) {
      let line = lines[index];
      let text = line.trim();
      if (hud && index === hud.index) {
        flush();
        chunks.push('<p class="hud">' + inlineHtml(hud.text) + '</p>');
        index = hud.end - 1;
        continue;
      }
      if (hidden || /^(?:<!--|&lt;!--)/i.test(text)) {
        const close = /(?:-->|--&gt;)/i.exec(text);
        hidden = !close;
        if (hidden) continue;
        line = text.slice(close.index + close[0].length).trimStart();
        text = line.trim();
        if (!text) continue;
      }
      if (/^\[(?:\/\/|comment)\]:\s*#\s*\(.*\)$/i.test(text)) continue;
      const marker = fenceMarker(line);
      if (marker && (marker[1][0] !== '`' || !marker[2].includes('`'))) {
        flush();
        const code = [];
        const blockLabel = marker[2].trim() || 'INFO';
        while (++index < lines.length) {
          const close = fenceMarker(lines[index]);
          if (close && fenceEnds(close, marker[1])) break;
          code.push(lines[index]);
        }
        chunks.push('<figure class="code"><figcaption>' + escape(blockLabel) + '</figcaption>' +
          '<pre tabindex="0" role="region" aria-label="' + escape(blockLabel) + '"><code>' +
          escape(code.join('\n')) + '</code></pre></figure>');
        continue;
      }
      if (!text) { flush(); continue; }
      if (/^ {0,3}(?:-\s*){3,}$|^ {0,3}(?:\*\s*){3,}$|^ {0,3}(?:_\s*){3,}$/.test(line)) {
        flush(); chunks.push('<hr>'); continue;
      }
      const heading = /^ {0,3}(#{1,6})[ \t]+(.+?)\s*$/.exec(line);
      if (heading) {
        flush();
        const level = Math.min(heading[1].length + 2, 6);
        chunks.push('<h' + level + '>' + inlineHtml(heading[2]) + '</h' + level + '>');
        continue;
      }
      if (quoteDepth < 8 && /^ {0,3}>/.test(line)) {
        flush();
        const strip = quoted => quoted.replace(/^ {0,3}>[ \t]?/, '');
        const quote = [strip(line)];
        while (index + 1 < lines.length && /^ {0,3}>/.test(lines[index + 1])) quote.push(strip(lines[++index]));
        chunks.push('<blockquote>' + transcriptBlocks(quote.join('\n'), null, quoteDepth + 1, false) + '</blockquote>');
        continue;
      }
      const bullet = transcriptList.exec(line);
      if (bullet) {
        flush();
        const ordered = bullet[2] !== undefined;
        const tag = ordered ? 'ol' : 'ul';
        chunks.push('<' + tag + (ordered && Number(bullet[2]) !== 1 ? ' start="' + Number(bullet[2]) + '"' : '') + '>');
        let item = bullet;
        while (item && (item[2] !== undefined) === ordered) {
          chunks.push('<li>' + inlineHtml(item[3]) + '</li>');
          index++;
          item = transcriptList.exec(lines[index] || '');
        }
        index--;
        chunks.push('</' + tag + '>');
        continue;
      }
      // 닫는 별표가 빠진 통짜 지문·강조(`*그는 …`, `**…`)는 MD와 같은 규칙으로 닫는다.
      // 그대로 두면 inlineHtml 이 짝을 못 찾아 별표가 글자로 찍힌다. 글리프는 원문 그대로 둔다.
      const open = /^(\*\*|\*)(?![\s*])([^*\r\n]+?)\s*$/.exec(line);
      paragraph.push(open ? open[1] + open[2] + open[1] : line);
    }
    flush();
    return chunks.join('\n');
  }

  function readerHtml(rows, title, matchHUD, characterName = '') {
    const safeTitle = escape(title);
    const userName = characterName.trim().slice(0, 80) || '유저';
    const transcript = rows.map(row => {
      const user = row.role === '유저';
      const name = user ? userName : (row.hudLabel || (Number.isSafeInteger(row.turn) ? '#' + row.turn : ''));
      const heading = name ? '<h2 class="speaker">' + escape(name) + '</h2>' : '';
      return '<article class="msg-wrapper ' + (user ? 'user' : 'assistant') + '"><div class="msg-bubble">' + heading +
        '<div class="msg-content">' + transcriptBlocks(row.body, matchHUD, 0, !user) + '</div></div></article>';
    }).join('\n');
    return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="text-scale" content="scale">
  <meta name="color-scheme" content="light dark">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: http:; base-uri 'none'; form-action 'none'">
  <title>${safeTitle}</title>
  <style>
    :root{color-scheme:light dark;--paper:#fbf9f5;--ink:#292728;--muted:#655b56;--border:#ded6cc;--user:#efe7df;--other:#f1eeea;--link:#69404f}
    @media(prefers-color-scheme:dark){:root{--paper:#211e1e;--ink:#f1e9e1;--muted:#c0b3ab;--border:#504641;--user:#3c302e;--other:#312b2a;--link:#e8adbf}}
    *{box-sizing:border-box}
    body{max-inline-size:60rem;margin:auto;padding:clamp(.75rem,3vw,2rem);background:var(--paper);color:var(--ink);font:1rem/1.65 system-ui,-apple-system,"Malgun Gothic",sans-serif;overflow-wrap:anywhere}
    header{margin-block-end:1.7rem;padding-block-end:.9rem;border-block-end:1px solid var(--border)}
    h1{margin:0 0 .65rem;font-size:clamp(1.35rem,4vw,2rem);line-height:1.3}
    fieldset{display:flex;flex-wrap:wrap;gap:.45rem .9rem;margin:0;padding:0;border:0}
    legend{font-size:.8rem;color:var(--muted)}
    label{display:inline-flex;align-items:center;gap:.3rem;padding:.16rem 0;cursor:pointer}
    input{accent-color:var(--link)}
    main{max-inline-size:47rem;margin:auto}
    .msg-wrapper{display:flex;margin-block:1.1rem;min-inline-size:0}
    .msg-wrapper.user{justify-content:flex-end}
    .msg-bubble{max-inline-size:100%;min-inline-size:0}
    .assistant .msg-bubble{inline-size:100%}
    .assistant .msg-content{font-family:"KoPub Batang","Noto Serif KR","Batang",serif;line-height:1.8}
    .user .msg-bubble{max-inline-size:min(100%,37rem);padding:.75rem 1rem;border:1px solid var(--border);border-radius:.65rem;background:var(--user)}
    .speaker{margin:0 0 .35rem;color:var(--muted);font:600 .82rem/1.4 system-ui,sans-serif}
    .msg-content>:first-child{margin-block-start:0}.msg-content>:last-child{margin-block-end:0}
    p,ul,ol,blockquote,figure{margin-block:.65em}
    .hud{padding:.35rem .65rem;border-inline-start:.2rem solid var(--border);color:var(--muted);font:600 .85rem/1.55 system-ui,sans-serif}
    .code{max-inline-size:100%;margin-inline:0;padding:.6rem .75rem;background:var(--other);border-radius:.45rem}
    figcaption{color:var(--muted);font:600 .76rem/1.4 system-ui,sans-serif}
    pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:.35rem 0 0}
    code{font-family:ui-monospace,Consolas,monospace;font-size:.9em}
    img{display:block;max-inline-size:100%;block-size:auto;margin:.6rem 0;border-radius:.35rem}
    a{color:var(--link)} mark{padding-inline:.12em} hr{border:0;border-block-start:1px solid var(--border)}
    blockquote{margin-inline:0;padding-inline-start:.75rem;border-inline-start:.2rem solid var(--border);color:var(--muted)}
    body:has(#view-chat:checked) .msg-wrapper .msg-bubble{inline-size:fit-content;max-inline-size:min(87%,39rem);padding:.7rem .95rem;border:1px solid var(--border);border-radius:1rem}
    body:has(#view-chat:checked) .assistant .msg-bubble{background:var(--other);border-end-start-radius:.3rem}
    body:has(#view-chat:checked) .user .msg-bubble{border-end-end-radius:.3rem}
    body:has(#view-chat:checked) .assistant .msg-content{font:inherit}
    @media(max-width:30em){body:has(#view-chat:checked) .msg-wrapper .msg-bubble{max-inline-size:94%}}
    @media print{fieldset{display:none}.msg-bubble,.code{break-inside:avoid}body{max-inline-size:none}}
  </style>
</head>
<body>
  <header><h1>${safeTitle}</h1>
    <fieldset><legend>읽기 방식</legend>
      <label><input id="view-novel" type="radio" name="layout" checked> 소설형</label>
      <label><input id="view-chat" type="radio" name="layout"> 채팅형</label>
    </fieldset>
  </header>
  <main>
${transcript}
  </main>
</body>
</html>
`;
  }

  // TXT = 몽몽업(먼백업 · 발췌 이미지 메이커) 원본 칸에 그대로 붙여넣는 글.
  // 그 사이트는 줄 단위로 읽는다: 따옴표 안 = 대사, 밖 = 지문, `이름｜"대사"` = 화자.
  // 단, 글 전체에 *별표 지문*이 세 군데만 있어도 '별표 = 지문, 나머지 = 대사'로 뒤집혀 읽어서
  // 크랙의 맨글 지문이 통째로 대사 색이 된다. 그래서 별표를 걷어 따옴표 규칙 하나로 맞춘다.
  //   [유저 · #3] 같은 머리줄, HUD 첫 줄, 코드펜스 줄, 인용 > 표시는 뺀다(사이트에선 글자로 찍힌다).
  //   유저 메시지의 따옴표로 시작하는 줄에는 내 캐릭터명을 붙여 '나'의 대사로 읽히게 한다.
  const SEP_CHARS = '|｜:：/／>›»▶▷►→~∥·•⋮–—Ιǀ│┃∣¦ㅣ\\-';
  const MONG_NAME = new RegExp('^[^\\s"“”\'‘’「」『』(\\[<#*' + SEP_CHARS + '][^"“”\'‘’「『*' + SEP_CHARS + ']{0,13}$', 'u');
  function speakerName(name) {
    const text = String(name || '').replace(/\s+/g, ' ').trim();
    return MONG_NAME.test(text) && text.split(' ').length <= 2 && !/[.,!?…"'“”‘’()[\]{}<>/\\~]|\d$/.test(text) ? text : '유저';
  }
  const STAR_SPAN = /(?<![*\\])\*(?![\s*])([^*\n]+?)(?<![\s*\\])\*(?!\*)/g;
  const DIALOGUE_QUOTE = /["“”「」『』]/;
  function plainStars(line, starStyle) {
    // 닫는 별표가 빠진 통짜 지문은 별표만 뗀다
    const open = /^(\s*)\*(?![\s*])([^*]+?)\s*$/.exec(line);
    if (open) return open[1] + open[2];
    if (!/(?<![*\\])\*(?!\*)/.test(line)) return line;
    // 따옴표 없이 *지문* 대사 *지문* 으로 쓴 메시지: 별표 밖이 대사다. 줄이 별표 지문으로 시작할 때만 그렇게 본다.
    const wrap = starStyle && /^\s*\*(?![\s*])[^*\n]+?(?<![\s*])\*(?!\*)/.test(line);
    let out = '', at = 0;
    const outside = text => {
      if (!wrap || !/[\p{L}\p{N}]/u.test(text)) return text;
      const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
      return m[1] + '"' + m[2] + '"' + m[3];
    };
    for (const hit of line.matchAll(STAR_SPAN)) {
      out += outside(line.slice(at, hit.index)) + hit[1];
      at = hit.index + hit[0].length;
    }
    return out + outside(line.slice(at));
  }

  function mongmongLines(body, user, userName, repair, matchHUD) {
    let lines = body.replace(/\r\n?/g, '\n').split('\n');
    const header = user ? null : readHeader(lines, matchHUD);
    if (header) {
      let next = header.end;
      while (next < lines.length && (!lines[next].trim() || /^-{3,}$/.test(lines[next].trim()))) next++;
      lines = lines.slice(0, header.index).concat(lines.slice(next));
    }
    // 닫힌 코드블록은 크랙에서 상태창·정보창이라 통째로 뺀다(`📍 장소: 카페`가 화자로 읽힌다).
    // 안 닫힌 펜스는 출력이 끊긴 것이라 표시 줄만 떼고 글은 남긴다.
    const kept = [];
    for (let i = 0; i < lines.length; i++) {
      const open = fenceMarker(lines[i]);
      if (!open || open[2].includes('`')) { kept.push(lines[i]); continue; }
      let close = i + 1;
      while (close < lines.length && !(fenceMarker(lines[close]) && fenceEnds(fenceMarker(lines[close]), open[1]))) close++;
      if (close < lines.length) i = close;
    }
    lines = kept;
    const starStyle = !DIALOGUE_QUOTE.test(lines.join('\n'));
    const out = [];
    for (let line of lines) {
      line =line.replace(/^(?:[ \t]{0,3}>[ \t]?)+/, '').replace(/[ \t]+$/, '');
      const spoken = speakerLine(line, null);
      if (spoken !== null) {
        const closed = repair?.inline ? closeSpeech(spoken) : spoken;
        const m = /^\*\*([^*\n]+)\*\*｜/.exec(closed);
        out.push(m[1].trim() + '｜' + plainStars(closed.slice(m[0].length), false));
        continue;
      }
      line = plainStars(line, starStyle);
      if (user && /^\s*["“「『]/.test(line)) line = userName + '｜' + line.trimStart();
      out.push(line);
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
  }

  function readerText(rows, matchHUD, repair = REPAIR_DEFAULTS, characterName = '') {
    const userName = speakerName(characterName);
    return rows.map(row => mongmongLines(row.body, row.role === '유저', userName, repair, matchHUD))
      .filter(Boolean).join('\n\n') + '\n';
  }

  function serialize(rows, format, title, matchHUD, stats, repair, characterName) {
    if (format === 'md') return readerMarkdown(rows, title, matchHUD, stats, repair);
    if (format === 'html') return readerHtml(rows, title, matchHUD, characterName);
    return readerText(rows, matchHUD, repair, characterName);
  }

  // 저장 뒤 상태줄. 무엇이 정리됐는지 숫자로 보여야 조용히 틀어지는 일이 없다.
  // 원래 글리프는 기호 대신 말로 적는다 — 전각 ｜ 는 상태줄에서 구분선처럼 보여 숫자가 깨져 읽힌다.
  function summary(count, format, s) {
    let head = count.toLocaleString() + '개 메시지 저장';
    if (format !== 'md' || !s) return head;
    if (s.lastTurn != null) head += ' · T' + s.firstTurn + '–T' + s.lastTurn;
    const spoken = glyphKeys.reduce((count, glyph) => count + s[glyph], 0);
    const parts = glyphKeys.filter(glyph => s[glyph]).map(glyph => GLYPH_NAMES[glyph] + ' ' + s[glyph].toLocaleString());
    let detail = spoken ? '\n대사 ' + spoken.toLocaleString() + '줄 (' + parts.join(' · ') + ')' : '';
    if (s.switches) detail += ' · 글리프 전환 ' + s.switches + '회';
    const repairs = [];
    if (s.sourceMessages > count) repairs.push('이어쓰기 ' + (s.sourceMessages - count));
    if (s.fences) repairs.push('코드블록 ' + s.fences);
    if (s.repaired) repairs.push('대사·강조 ' + s.repaired);
    if (s.images) repairs.push('이미지 링크 ' + s.images);
    return head + detail + (repairs.length ? '\n복구 ' + repairs.join(' · ') : '');
  }
  // @@TEXT_END

  const group = '[data-message-group-id]';
  const roomId = () => location.pathname.match(/^\/stories\/[\w-]+\/episodes\/([\w-]+)\/?$/)?.[1];
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const host = document.createElement('div');
  const ui = host.attachShadow({ mode: 'open' });
  const cleanerLabels = {
    images: '이미지 마크다운·태그 제거',
    ooc: 'OOC 제거',
    urls: '단독 URL 줄 제거',
    comments: 'HTML·마크다운 주석 제거',
    context: '숨김 컨텍스트 블록 제거 (RP 매니저 등)',
    blanks: '연속 빈 줄 정리'
  };
  const repairLabels = {
    join: '끊긴 이어쓰기 함께 저장',
    images: '잘린 이미지 링크 복구',
    fences: '열린 코드블록 닫기 (MD)',
    inline: '열린 대사 따옴표·강조 닫기 (MD)'
  };
  const cleanerKey = 'chirona.turnExport.cleaner';
  let cleaner = {};
  try { cleaner = JSON.parse(localStorage.getItem(cleanerKey)) || {}; } catch {}

  const ICON_DOC = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5h11l3 3v14H5z M8.5 9h7 M8.5 12.5h7 M8.5 16h4"/></svg>';
  const ICON_X = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  ui.innerHTML = `<style>
    :host([hidden]){display:none}
    :host{all:initial;position:fixed;left:12px;bottom:16vh;z-index:2147483600;
      --bg:#fff;--bg2:#f4f3f8;--chip:#fff;--line:#e4e1ec;--text:#211f2b;--muted:#706b82;
      --accent:#6c5ce7;--accent-ink:#fff;--accent-soft:#efecfd;--ring:#6c5ce766;
      --shadow:0 14px 36px rgba(26,20,52,.18),0 2px 6px rgba(26,20,52,.08);
      color:var(--text);font:14px/1.45 system-ui,-apple-system,"Pretendard","Noto Sans KR",sans-serif}
    :host([data-theme="dark"]){--bg:#1e1d26;--bg2:#272632;--chip:#3a3848;--line:#393748;--text:#ecebf4;--muted:#a29eb6;
      --accent:#a193ff;--accent-ink:#171520;--accent-soft:#2e2a45;--ring:#a193ff66;
      --shadow:0 14px 36px rgba(0,0,0,.55),0 2px 6px rgba(0,0,0,.35)}
    *{box-sizing:border-box}
    section{position:relative;width:min(316px,92vw);max-height:calc(100dvh - 20px);overflow:auto;padding:12px 12px 10px;
      border:1px solid var(--line);border-radius:16px;background:var(--bg);box-shadow:var(--shadow);scrollbar-width:thin}
    section::before{content:"";position:absolute;inset:0 0 auto;height:3px;border-radius:16px 16px 0 0;background:transparent}
    section.busy::before{background:linear-gradient(90deg,transparent,var(--accent),transparent);background-size:50% 100%;
      background-repeat:no-repeat;animation:slide 1.1s linear infinite}
    @keyframes slide{from{background-position:-50% 0}to{background-position:150% 0}}
    @media (prefers-reduced-motion:reduce){section.busy::before{animation:none;background:var(--accent)}}
    header{display:flex;align-items:center;justify-content:space-between;margin:-4px -4px 10px 0}
    header b{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700;letter-spacing:-.01em}
    header b svg{color:var(--accent)}
    button,input,select{font:inherit;color:inherit}
    button{cursor:pointer;min-height:34px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);
      font-weight:600;transition:background .15s,border-color .15s,transform .05s}
    button:hover:not(:disabled){background:var(--bg2)}
    button:active:not(:disabled){transform:translateY(1px)}
    button:disabled{opacity:.45;cursor:default}
    button.primary{background:var(--accent);border-color:transparent;color:var(--accent-ink)}
    button.primary:hover:not(:disabled){background:var(--accent);filter:brightness(1.08)}
    button.wide{width:100%}
    .row>button:not(:disabled){color:var(--accent);border-color:var(--accent)}
    .row>button:not(:disabled):hover{background:var(--accent-soft)}
    button.icon{width:32px;min-height:32px;padding:0;display:grid;place-items:center;border-color:transparent;color:var(--muted)}
    :focus-visible{outline:2px solid var(--ring);outline-offset:2px}
    .seg{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;padding:3px;border:1px solid var(--line);border-radius:12px;background:var(--bg2)}
    .seg label{position:relative;display:block;cursor:pointer}
    .seg input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer}
    .seg span{display:block;padding:5px 0;border-radius:9px;text-align:center;font-size:12.5px;font-weight:700;color:var(--muted);transition:background .15s,color .15s}
    .seg input:checked+span{background:var(--chip);color:var(--text);box-shadow:0 1px 3px rgba(0,0,0,.14)}
    .seg input:focus-visible+span{outline:2px solid var(--ring)}
    .primary.wide{margin-top:10px}
    .group{margin-top:12px}
    .group h3{margin:0 0 5px;font-size:11px;font-weight:700;color:var(--muted)}
    .row{display:flex;align-items:stretch;gap:6px}
    .anchor{flex:1;min-width:0;margin:0;padding:7px 10px;border-radius:10px;background:var(--bg2);font-size:12.5px;line-height:1.4;color:var(--muted);
      overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;align-self:center}
    .anchor.set{background:var(--accent-soft);color:var(--text)}
    .field{display:flex;align-items:center;gap:7px;min-width:0;height:34px;padding:0 10px;border:1px solid var(--line);border-radius:10px;background:var(--bg);cursor:text}
    .field:focus-within{outline:2px solid var(--ring);outline-offset:1px}
    .field span{font-size:11px;font-weight:700;color:var(--muted);white-space:nowrap}
    .field input{flex:1;min-width:0;height:100%;padding:0;border:0;background:transparent;outline:none;font-size:14px;color:var(--text)}
    .field.grow{flex:1}.field.turn{width:76px;flex:none}
    #html-options{margin-top:.55rem}
    input[type=search]{width:100%;min-width:0;height:34px;padding:0 10px;border:1px solid var(--line);
      border-radius:10px;background:var(--bg);color:var(--text);font-size:14px}
    input::placeholder{color:var(--muted);opacity:.7}
    details{margin-top:8px;border-top:1px solid var(--line);padding-top:4px}
    details+details{margin-top:0}
    summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;color:var(--muted);padding:5px 0}
    summary::-webkit-details-marker{display:none}
    summary::before{content:"";width:6px;height:6px;border-right:1.6px solid currentColor;border-bottom:1.6px solid currentColor;
      transform:rotate(-45deg);transition:transform .15s;margin:0 3px 0 1px}
    details[open] summary::before{transform:rotate(45deg)}
    summary:hover{color:var(--text)}
    details input[type=search]{margin-top:6px}
    select#choices{width:100%;margin-top:6px;padding:4px;border:1px solid var(--line);border-radius:10px;background:var(--bg);font-size:13px}
    .switches label{display:flex;gap:8px;align-items:center;padding:4px 2px;font-size:12.5px;cursor:pointer}
    .switches input{margin:0;width:16px;height:16px;accent-color:var(--accent)}
    #status{display:block;margin-top:8px;padding:7px 10px;border-radius:10px;background:var(--bg2);font-size:12px;line-height:1.55;
      color:var(--muted);white-space:pre-line;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
    #status:empty{display:none}
    @media (pointer:coarse){.field input,input[type=search]{font-size:16px}button,.field{min-height:40px;height:auto}}
  </style>
  <section hidden aria-label="크랙 로그 저장">
    <header><b>${ICON_DOC}로그 저장</b><button id="close" class="icon" aria-label="닫기" title="닫기">${ICON_X}</button></header>
    <div class="seg" role="radiogroup" aria-label="파일 형식">
      <label><input type="radio" name="format" value="md" checked><span>MD</span></label>
      <label><input type="radio" name="format" value="html"><span>HTML</span></label>
      <label><input type="radio" name="format" value="txt"><span>TXT</span></label>
    </div>
    <div id="html-options" hidden>
      <label class="field"><span>내 캐릭터명</span><input id="html-character" type="text" maxlength="80" placeholder="비워 두면 유저" autocomplete="off"></label>
    </div>
    <button id="all" class="primary wide">방 전체 저장</button>
    <div class="group"><h3>체크한 말풍선부터</h3><div class="row">
      <p id="anchor" class="anchor"></p><button id="from" type="button" aria-label="체크한 말풍선부터 저장">저장</button></div></div>
    <div class="group"><h3>체크한 말풍선까지</h3><div class="row">
      <p id="end-anchor" class="anchor"></p><button id="clear-end" type="button" aria-label="종료점 체크 해제">해제</button></div></div>
    <div class="group"><h3>HUD 턴부터</h3><div class="row">
      <label class="field grow" title="비워 두면 자동으로 찾아. 직접 지정하려면 턴 자리에 0 또는 {턴}을 넣어 줘."><span>양식</span><input id="hud" type="text" placeholder="자동 / T(0)" aria-label="HUD 양식"></label>
      <label class="field turn"><span>턴</span><input id="number" type="text" inputmode="numeric" placeholder="82" aria-label="턴 숫자"></label>
      <button id="byTurn" type="button" aria-label="이 HUD 턴부터 저장">저장</button></div></div>
    <details id="search"><summary>목록에서 시작점 찾기</summary><input id="query" type="search" placeholder="본문 또는 #83" aria-label="메시지 검색"><select id="choices" size="5" aria-label="시작 메시지"></select></details>
    <details id="cleaner" class="switches"><summary>내보내기 정리</summary>
    ${Object.entries(cleanerLabels).map(([key, label]) =>
      '<label><input type="checkbox" id="clean-' + key + '">' + label + '</label>').join('')}</details>
    <details id="repair" class="switches"><summary>출력이 끊긴 구간 복구</summary>
    ${Object.entries(repairLabels).map(([key, label]) =>
      '<label><input type="checkbox" id="repair-' + key + '">' + label + '</label>').join('')}</details>
    <small id="status" role="status"></small>
  </section>`;
  const $ = selector => ui.querySelector(selector);
  function bindSwitches(prefix, labels) {
    for (const key of Object.keys(labels)) {
      const box = $('#' + prefix + '-' + key);
      const setting = prefix === 'clean' ? key : 'repair-' + key;
      box.checked = cleaner[setting] !== false;
      box.onchange = () => {
        cleaner[setting] = box.checked;
        try { localStorage.setItem(cleanerKey, JSON.stringify(cleaner)); } catch {}
      };
    }
  }
  bindSwitches('clean', cleanerLabels);
  bindSwitches('repair', repairLabels);
  const switches = (prefix, labels) =>
    Object.fromEntries(Object.keys(labels).map(key => [key, $('#' + prefix + '-' + key).checked]));
  const chosenFormat = () => ui.querySelector('input[name="format"]:checked')?.value || 'md';
  ui.querySelectorAll('input[name="format"]').forEach(input => {
    input.addEventListener('change', () => {
      const html = chosenFormat() === 'html';
      $('#html-options').hidden = chosenFormat() === 'md';
      if (cleaner.images === undefined) $('#clean-images').checked = !html;
    });
  });

  // 크랙 화면의 밝기를 따른다. 테일윈드 dark 클래스 → 배경색 밝기 → 시스템 설정 순.
  function syncTheme() {
    const rgb = el => {
      const c = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
      return c && (c.length < 4 || Number(c[3]) > 0.5) ? c.slice(0, 3).map(Number) : null;
    };
    const root = document.documentElement;
    let dark;
    if (root.classList.contains('dark') || root.dataset.theme === 'dark') dark = true;
    else if (root.classList.contains('light') || root.dataset.theme === 'light') dark = false;
    else {
      const c = rgb(document.body) || rgb(root);
      dark = c ? 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 128 : matchMedia('(prefers-color-scheme: dark)').matches;
    }
    host.dataset.theme = dark ? 'dark' : 'light';
  }

  const dock = document.createElement('button');
  dock.type = 'button';
  dock.className = 'px-2.5 py-[18px] box-content h-4 flex items-center space-x-2 w-auto text-left cursor-pointer';
  dock.style.cssText = 'display:flex;width:100%;box-sizing:border-box;height:52px';
  dock.innerHTML = `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--icon_secondary,currentColor)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5h11l3 3v14H5z M8.5 9h7 M8.5 12.5h7 M8.5 16h4"/></svg><span class="whitespace-nowrap overflow-hidden text-ellipsis typo-text-sm_leading-none_medium">턴 체크 로그 저장</span>`;
  const plus = document.createElement('button');
  plus.type = 'button';
  plus.textContent = '+';
  plus.title = '턴 체크 로그 저장';
  plus.setAttribute('aria-label', '턴 체크 로그 저장');
  const toolbarClass = 'relative inline-flex h-7 min-w-7 items-center justify-center rounded-full border border-border bg-card text-line-gray-1 transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-focus typo-text-sm_leading-none_bold';
  plus.className = toolbarClass;
  document.body.append(host);
  let position = 'side';
  let panelAnchor = null;

  function inLayout(el) {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < innerWidth &&
      (!el.checkVisibility || el.checkVisibility({opacityProperty:true, visibilityProperty:true}));
  }

  function place() {
    if (!room) return;
    const visible = selector => Array.from(document.querySelectorAll(selector)).find(inLayout);
    // Insert before a native settings row so other addons can still insert after User Note.
    const settings = Array.from(document.querySelectorAll('div[role="button"]'));
    const nativeRow = label => settings.find(el => el.textContent.trim() === label && inLayout(el))?.parentElement;
    const next = nativeRow('답변 길이 및 생각 조절');
    const entry = next || nativeRow('유저 노트');
    if (next) {
      if (dock.nextElementSibling !== next) next.before(dock);
    } else if (entry) {
      if (entry.nextElementSibling !== dock) entry.after(dock);
    } else if (dock.parentElement) dock.remove();

    const base = visible('button[aria-label="상황 추가"]');
    const shift = base?.parentElement.querySelector('#cbe-launch');
    const toolbar = shift && inLayout(shift) ? shift : base;
    const classes = shift?.getAttribute('data-cbe-base-class') || base?.className || toolbarClass;
    if (plus.className !== classes) plus.className = classes;
    const floating = !toolbar && !entry;
    if (toolbar && toolbar.nextElementSibling !== plus) toolbar.after(plus);
    else if (floating && plus.parentElement !== document.body) document.body.append(plus);
    else if (!toolbar && !floating && plus.parentElement) plus.remove();
    const style = floating ? 'position:fixed;right:8px;bottom:16vh;z-index:2147483599' : '';
    if ((plus.getAttribute('style') || '') !== style) plus.setAttribute('style', style);

    panelAnchor = entry && (position === 'side' || !toolbar) ? dock : plus;
    positionPanel();
  }

  function positionPanel() {
    if ($('section').hidden || !panelAnchor?.isConnected) return;
    const rect = panelAnchor.getBoundingClientRect();
    const panel = $('section').getBoundingClientRect();
    const x = panelAnchor === dock ? rect.left - panel.width - 6 : rect.left;
    const y = panelAnchor === dock ? rect.top : rect.top - panel.height - 6;
    host.style.left = Math.max(4, Math.min(x, innerWidth - panel.width - 4)) + 'px';
    host.style.top = Math.max(4, Math.min(y, innerHeight - panel.height - 4)) + 'px';
    host.style.bottom = 'auto';
  }
  let room, start = null, end = null, list = [], busy = false, generation = 0;
  const message = text => { $('#status').textContent = text; };

  function loadHUD(id) {
    let saved;
    if (id) {
      try { saved = JSON.parse(localStorage.getItem('chirona.turnExport.hud.' + id)); } catch {}
    }
    $('#hud').value = saved?.template ?? '';
    $('#number').value = saved?.number ?? '';
  }
  function saveHUD() {
    // A delayed input event from the previous route must not overwrite the new room.
    if (room !== roomId()) { syncRoom(); return; }
    if (room) {
      try { localStorage.setItem('chirona.turnExport.hud.' + room,
        JSON.stringify({template: $('#hud').value, number: $('#number').value})); } catch {}
    }
    update();
  }

  function requestPage(id, cursor) {
    const cookie = document.cookie.split(/;\s*/).find(c => c.startsWith('access_token='));
    if (!cookie) throw Error('크랙 로그인 후 다시 열어 줘.');
    const url = new URL('https://crack-api.wrtn.ai/crack-gen/v3/chats/' + encodeURIComponent(id) + '/messages');
    url.searchParams.set('limit', '300');
    if (cursor) url.searchParams.set('cursor', cursor);
    return new Promise((resolve, reject) => GM_xmlhttpRequest({
      method: 'GET', url: url.href, timeout: 30000, redirect: 'error',
      headers: { Authorization: 'Bearer ' + decodeURIComponent(cookie.slice(13)), platform: 'web' },
      onload(r) {
        if (r.status !== 200) return reject(Error('크랙 응답 ' + r.status + ' · 잠시 뒤 다시 시도해 줘.'));
        try {
          const page = JSON.parse(r.responseText).data;
          if (!Array.isArray(page?.messages)) throw Error();
          resolve(page);
        } catch { reject(Error('메시지 응답 형식을 확인할 수 없어.')); }
      },
      onerror: () => reject(Error('메시지를 불러오지 못했어. 연결을 확인해 줘.')),
      ontimeout: () => reject(Error('크랙 응답 시간이 초과됐어. 다시 시도해 줘.'))
    }));
  }

  async function history(id, active, matchHUD, stopId, repair) {
    const rows = [], seen = new Set(), cursors = new Set();
    let cursor;
    let continuation = null;
    do {
      active();
      let page;
      try { page = await requestPage(id, cursor); }
      catch (error) {
        throw Error(rows.length ? rows.length.toLocaleString() + '개 읽은 뒤 중단 · ' + error.message : error.message);
      }
      active();
      for (const m of page.messages) {
        if (!m?._id) throw Error('식별자가 없는 메시지가 있어 저장을 중단했어.');
        if (seen.has(m._id)) continue;
        seen.add(m._id);
        const body = content(m.content);
        const { hudTurn, turn, hudLabel } = detectTurns(body, matchHUD);
        const row = { id: m._id, groupId: m.messageGroupId ?? m.groupId, body,
          role: m.role === 'user' ? '유저' : m.role === 'assistant' ? 'AI' : (m.role || 'AI'), hudTurn, turn, hudLabel };
        if (continuation && !joinBrokenPair(row, continuation, repair, matchHUD)) return rows.reverse();
        rows.push(row);
        if (continuation) continuation = row;
        else if (m._id === stopId) {
          if ((!repair?.join && !repair?.images) || row.role !== 'AI' ||
            readHeader(body.split(/\r?\n/, 12), matchHUD)) return rows.reverse();
          continuation = row;
        }
      }
      message(rows.length.toLocaleString() + '개 읽는 중…');
      cursor = page.nextCursor;
      if (cursor && cursors.has(cursor)) throw Error('같은 페이지가 반복돼 저장을 중단했어.');
      if (cursor) { cursors.add(cursor); await pause(300); }
    } while (cursor);
    if (!rows.length) throw Error('이 방에 저장할 메시지가 없어.');
    return rows.reverse();
  }

  function findStart(rows, anchor, useGroupEnd = false) {
    if (anchor.id) return rows.findIndex(r => r.id === anchor.id);
    const byId = rows.filter(r => r.groupId === anchor.groupId || r.id === anchor.groupId);
    if (byId.length === 1) return rows.indexOf(byId[0]);
    const key = visibleText(anchor.body);
    if (key && byId.length > 1) {
      const first = rows.indexOf(byId[0]);
      const last = rows.indexOf(byId.at(-1));
      if (last - first + 1 === byId.length && visibleText(byId.map(row => row.body).join('\n')) === key) {
        return useGroupEnd ? last : first;
      }
    }
    const same = (byId.length ? byId : rows).filter(r => key && visibleText(r.body) === key);
    return same.length === 1 ? rows.indexOf(same[0]) : -1;
  }

  function findEndBoundary(rows, startIndex, selection) {
    if (!selection) return rows.length;
    const endIndex = findStart(rows, selection, true);
    if (endIndex < 0) throw Error('종료 말풍선과 원문을 연결할 수 없어. 여기까지 체크를 다시 해 줘.');
    if (endIndex < startIndex) throw Error('종료 말풍선이 시작 말풍선보다 앞에 있어. 체크 순서를 확인해 줘.');
    return endIndex + 1; // slice의 끝은 제외되므로 체크한 메시지까지 포함한다.
  }

  function exportTitle() {
    // Match the current room even when its header is still updating after navigation.
    const path = location.pathname.replace(/\/$/, '');
    for (const link of document.querySelectorAll('a[class*="chat-list-item"]')) {
      if (link.pathname.replace(/\/$/, '') !== path) continue;
      for (const span of link.querySelectorAll('span')) {
        if (span.children.length) continue;
        const title = span.textContent.trim();
        if (title) return title;
      }
    }
    const header = document.querySelector('[class*="group/header"]');
    return header?.querySelector('button > .crt-title')?.textContent.trim()
      || header?.querySelector('button > span.line-clamp-1')?.textContent.trim()
      || document.title.trim() || '크랙';
  }

  function download(rows, format, range, matchHUD, repair, characterName) {
    const title = exportTitle();
    const name = title.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 65);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const mime = { md:'text/markdown', html:'text/html', txt:'text/plain' }[format];
    const stats = {};
    const url = URL.createObjectURL(new Blob([serialize(rows, format, title, matchHUD, stats, repair, characterName)], {type: mime + ';charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = [name, room.slice(-6), range, stamp].join('_') + '.' + format;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return stats;
  }

  function update() {
    $('#anchor').textContent = start ? '시작 · ' + start.preview : '시작할 말풍선에 체크해 줘.';
    $('#anchor').classList.toggle('set', !!start);
    $('#end-anchor').textContent = end ? '끝 · ' + end.preview : '종료점 미선택 · 방 끝까지';
    $('#end-anchor').classList.toggle('set', !!end);
    $('#clear-end').disabled = busy || !end;
    $('#html-character').disabled = busy;
    $('section').classList.toggle('busy', busy);
    $('#from').disabled = busy || !start;
    $('#all').textContent = end ? '방 처음부터 체크한 곳까지 저장' : '방 전체 저장';
    $('#all').disabled = $('#choices').disabled = busy;
    $('#byTurn').disabled = busy || !$('#number').value.trim();
    document.querySelectorAll('label[data-ctlog]').forEach(el => {
      const selection = el.dataset.ctlog === 'end' ? end : start;
      el.firstChild.checked = selection?.groupId === el.closest(group)?.dataset.messageGroupId;
      el.firstChild.disabled = busy;
    });
  }

  function decorate() {
    if (!room || $('section').hidden) return;
    document.querySelectorAll(group).forEach(el => {
      if (el.querySelector('[data-ctlog-controls]')) return;
      const controls = document.createElement('div');
      controls.dataset.ctlogControls = '';
      controls.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 6px';
      for (const [edge, title] of [['start', '여기서부터'], ['end', '여기까지']]) {
        const box = document.createElement('input'), tag = document.createElement('label');
        box.type = 'checkbox'; tag.dataset.ctlog = edge;
        box.checked = (edge === 'end' ? end : start)?.groupId === el.dataset.messageGroupId;
        box.disabled = busy;
        box.style.cssText = 'margin:0;width:14px;height:14px;accent-color:#6c5ce7;cursor:pointer';
        tag.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 8px;' +
          'border:1px solid rgba(127,117,170,.45);border-radius:999px;font:12px/1.4 system-ui,sans-serif;color:inherit;' +
          'opacity:.85;cursor:pointer;user-select:none';
        tag.append(box, title);
        tag.onclick = event => event.stopPropagation();
        box.onchange = () => {
          const body = box.checked ? el.querySelector('.wrtn-markdown')?.innerText || '' : '';
          const selected = box.checked ? {
            groupId: el.dataset.messageGroupId, body, preview: body.trim().slice(0, 60) || '선택한 메시지'
          } : null;
          if (edge === 'end') end = selected;
          else {
            start = selected;
            $('#choices').selectedIndex = -1;
          }
          message(''); update();
        };
        controls.append(tag);
      }
      el.prepend(controls);
    });
  }

  const searchText = new WeakMap();
  function options() {
    const query = $('#query').value.trim().toLowerCase();
    const number = /^#(\d+)$/.exec(query);
    const target = number ? Number(number[1]) : null;
    const matches = !query ? list : list.filter(row => {
      if (target !== null) return row.role === 'AI' && (row.hudTurn === target || (!row.hudLabel && row.turn === target));
      if (!searchText.has(row)) searchText.set(row, row.body.toLowerCase());
      return row.hudLabel?.toLowerCase() === query || searchText.get(row).includes(query);
    });
    $('#choices').replaceChildren(...matches.slice(-100).reverse().map(r =>
      new Option(label(r) + ' · ' + r.body.replace(/\s+/g, ' ').slice(0, 85), r.id)));
    $('#choices').value = start?.id || '';
    message(matches.length + '개 일치 · 최근 100개까지 표시');
  }

  async function run(action) {
    syncRoom();
    if (busy || !room) return;
    const id = room, version = generation, anchor = start, endSelection = end, format = chosenFormat();
    const characterName = format === 'md' ? '' : $('#html-character').value;
    const cleaning = switches('clean', cleanerLabels);
    const repair = switches('repair', repairLabels);
    const template = normalizeHUD($('#hud').value);
    const matchHUD = template && template !== '#0' ? hudMatcher(template) : null;
    const numText = normalizeHUD($('#number').value);
    const number = Number(numText);
    if (action === 'turn' && ((template && template !== '#0' && !matchHUD) || !/^\d+$/.test(numText) || !Number.isSafeInteger(number))) {
      message('HUD 양식에는 턴 자리의 0 또는 {턴}, 턴 숫자에는 0 이상의 정수를 적어 줘.');
      return;
    }
    const active = () => { if (id !== roomId() || generation !== version) throw Error('방이 바뀌었어.'); };
    busy = true; update(); message('메시지 읽는 중…');
    try {
      const stopId = action === 'from' && !endSelection ? anchor?.id : null;
      const rowsRead = await history(id, active, matchHUD, stopId, repair);
      active();
      if (!stopId) list = rowsRead;
      if (action === 'list') { options(); return; }
      let index = 0, named = null;
      if (action === 'turn') {
        const matches = rowsRead.filter(r => r.role === 'AI' && r.hudTurn === number);
        if (!matches.length) throw Error('입력한 HUD 양식으로 ' + number + '턴을 찾지 못했어.');
        if (matches.length > 1) {
          $('#query').value = '#' + number; $('#search').open = true; options();
          throw Error('같은 턴이 여러 개야. 목록에서 시작 메시지를 고른 뒤 체크부터 저장을 눌러 줘.');
        }
        named = matches[0];
        index = rowsRead.indexOf(named);
        // 그 턴을 부른 유저 입력부터 담는다. 안 그러면 지난 저장(…T50)과 이번 저장(T51…)
        // 사이의 유저 입력이 어느 파일에도 들어가지 않는다.
        while (index > 0 && rowsRead[index - 1].role === '유저') index--;
      }
      if (action === 'from') {
        index = findStart(rowsRead, anchor);
        if (index < 0) {
          $('#search').open = true; options();
          throw Error('말풍선과 원문을 하나로 연결할 수 없어. 목록에서 시작 메시지를 골라 줘.');
        }
      }
      const endBoundary = findEndBoundary(rowsRead, index, endSelection);
      const selectedRows = selectExportRows(rowsRead, index, endBoundary, repair, matchHUD);
      const rows = [];
      for (const row of selectedRows) {
        const body = cleanBody(row.body, cleaning);
        if (body === row.body || body.trim()) rows.push({...row, body});
      }
      if (!rows.length) throw Error('정리 후 저장할 본문이 없어. 내보내기 정리 옵션을 확인해 줘.');
      const fromLabel = action === 'all' ? (endSelection ? '처음부터' : '전체') : label(named || selectedRows[0]).replace(' · ', '') + '부터';
      const range = endSelection ? fromLabel + '-' + label(selectedRows.at(-1)).replace(' · ', '') + '까지' : fromLabel;
      const stats = download(rows, format, range, matchHUD, repair, characterName);
      message(summary(rows.length, format, stats));
    } catch (e) { if (generation === version && roomId() === id) message(e.message); }
    finally { if (generation === version) { busy = false; update(); } }
  }

  function close() {
    $('section').hidden = true;
    document.querySelectorAll('[data-ctlog-controls]').forEach(el => el.remove());
  }
  function openAt(nextPosition) {
    syncRoom();
    if (!room) return;
    if (!$('section').hidden && position === nextPosition) { close(); return; }
    position = nextPosition;
    syncTheme();
    $('section').hidden = false; decorate(); place();
  }
  dock.onclick = () => openAt('side');
  plus.onclick = () => openAt('bottom');
  $('#hud').oninput = $('#number').oninput = saveHUD;
  $('#byTurn').onclick = () => run('turn');
  let positionFrame = 0;
  function queuePlace() {
    if (!$('section').hidden && !positionFrame) {
      positionFrame = requestAnimationFrame(() => { positionFrame = 0; positionPanel(); });
    }
  }
  window.addEventListener('resize', queuePlace);
  window.addEventListener('scroll', queuePlace, true);
  document.addEventListener('transitionend', queuePlace, true);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (!$('section').hidden) syncTheme(); });

  new ResizeObserver(queuePlace).observe($('section'));
  $('#close').onclick = close;
  $('#all').onclick = () => run('all');
  $('#from').onclick = () => { if (start) run('from'); };
  $('#clear-end').onclick = () => { end = null; message(''); update(); };
  $('#search').ontoggle = () => { if ($('#search').open && !busy) { if (list.length) options(); else run('list'); } };
  $('#query').oninput = options;
  $('#choices').onchange = () => {
    const row = list.find(r => r.id === $('#choices').value);
    if (row) { start = { id: row.id, groupId: row.groupId || row.id, preview: label(row) + ' · ' + row.body.slice(0, 45) }; update(); }
  };

  function syncRoom() {
    const next = roomId();
    if (room === next) return;
    room = next; generation++; busy = false; start = null; end = null; list = [];
    close(); $('#search').open = false; $('#choices').replaceChildren(); $('#query').value = ''; message('');
    $('#html-character').value = '';
    loadHUD(room);
    host.hidden = !room;
    if (!room) { dock.remove(); plus.remove(); }

    place(); update();
  }
  host.hidden = true; syncRoom();
  let frame = 0;
  let needsPlace = false, needsDecorate = false;
  const toolButton = 'button[aria-label="상황 추가"], #cbe-launch, div[role="button"]';
  new MutationObserver(records => {
    if (room !== roomId()) needsPlace = needsDecorate = true;
    for (const record of records) {
      const target = record.target;
      if (target === host || target === dock || target === plus || target.closest?.('[data-ctlog-controls]')) continue;
      if (record.type === 'attributes') {
        if (!target.closest(group) && (target.contains(dock) || target.contains(plus) ||
          target.matches(toolButton) || target.querySelector(toolButton))) needsPlace = true;
        continue;
      }
      if (target.closest(group)) continue; // Streaming text inside a message does not replace controls.
      for (const node of [...record.addedNodes, ...record.removedNodes]) {
        if (node.nodeType !== 1 || node === dock || node === plus || node === host) continue;
        if (node.matches(group) || node.querySelector(group)) needsDecorate = true;
        if (node.matches(toolButton) || node.querySelector(toolButton)) needsPlace = true;
      }
    }
    if (frame || (!needsPlace && ($('section').hidden || !needsDecorate))) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const mount = needsPlace, decorateMessages = needsDecorate;
      needsPlace = needsDecorate = false;
      if (room !== roomId()) syncRoom();
      else {
        if (mount) place();
        if (decorateMessages) decorate();
      }
    });
  }).observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['class', 'style', 'hidden', 'inert']});
  window.addEventListener('popstate', syncRoom);
})();
