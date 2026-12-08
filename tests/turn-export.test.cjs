const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'CrackTurnExport.user.js'), 'utf8');
const helpers = source.split('// @@TEXT_BEGIN')[1].split('// @@TEXT_END')[0];
const anchor = source.slice(source.indexOf('  function findStart('), source.indexOf('  function exportTitle('));
const history = source.slice(source.indexOf('  async function history('), source.indexOf('  function findStart('));
const run = source.slice(source.indexOf('  async function run('), source.indexOf('  function close()'));
const scope = { URL };
vm.createContext(scope, { codeGeneration: { strings: false, wasm: false } });
vm.runInContext(helpers + anchor + history + run + '\nglobalThis.api = { detectTurns, hudMatcher, readHeader, cleanBody, readerMarkdown, readerHtml, serialize, summary, joinBrokenRows, selectExportRows, findStart, findEndBoundary, history, run, tr, pickLang, I18N, LANGS };', scope);
const api = scope.api;
// 화면 쪽에서 정하는 언어. 검사는 한국어로 본다.
scope.lang = 'ko';
scope.t = (key, vars) => api.tr('ko', key, vars);
const fence = '```';
const hidden = '[//]: # (숨김 주석)';
const date = '2037.08.25 09:21';
const row = (body, role = 'AI') => ({ role, body, turn: api.detectTurns(body, null).turn });
const allRepairs = { join: true, images: true, fences: true, inline: true };
const noRepairs = { join: false, images: false, fences: false, inline: false };
const render = (rows, repair = allRepairs, stats) => api.readerMarkdown(rows, '테스트용', null, stats, repair);
const headings = markdown => markdown.split('\n').filter(line => line.startsWith('###### '));

async function test() {
  // 언어: 브라우저 언어 목록에서 지원하는 첫 언어, 없으면 영어. 직접 고른 값이 먼저.
  assert.equal(api.pickLang('auto', ['ko-KR', 'en-US']), 'ko');
  assert.equal(api.pickLang('auto', ['fr-FR', 'ja']), 'ja');
  assert.equal(api.pickLang('auto', ['zh-TW']), 'zh');
  assert.equal(api.pickLang('auto', ['fr-FR', 'de']), 'en');
  assert.equal(api.pickLang('auto', []), 'en');
  assert.equal(api.pickLang('ja', ['ko-KR']), 'ja');
  // 네 언어가 같은 키, 같은 {빈칸}을 갖는다
  const keys = Object.keys(api.I18N.ko).sort();
  const slots = text => (text.match(/\{\w+\}/g) || []).filter(x => x !== '{turn}').sort().join();
  for (const code of api.LANGS) {
    assert.deepEqual(Object.keys(api.I18N[code]).sort(), keys, code + ' 키가 다르다');
    for (const key of keys) {
      if (/^(?:hud\.hint|err\.hudInput)$/.test(key)) continue;   // 턴 자리 표시({턴}/{turn})는 언어마다 다르다
      assert.equal(slots(api.I18N[code][key]), slots(api.I18N.ko[key]), code + ' ' + key + ' 빈칸이 다르다');
    }
  }
  assert.equal(api.tr('en', 'sum.saved', { n: 3 }), 'Saved 3 messages');
  assert.equal(api.tr('ja', 'nope'), 'nope');
  // 직접 지정 HUD 양식: {턴} 말고 {turn} · {ターン} · {回合} 도 턴 자리
  for (const slot of ['{턴}', '{turn}', '{ターン}', '{回合}'])
    assert.equal(api.hudMatcher('T(' + slot + ')')('[ T(42) | 장소 ]'), 42, slot);
  // 파일 안 글자도 언어를 따른다: 유저 이름표 · HTML 읽기 방식
  const enHtml = api.serialize([row('"Hi."', '유저')], 'html', 'Title', null, {}, undefined, '', 'en');
  assert.match(enHtml, /<html lang="en">/);
  assert.match(enHtml, /<h2 class="speaker">User<\/h2>/);
  assert.match(enHtml, /<legend>Layout<\/legend>/);
  assert.match(api.serialize([row('"Hi."', '유저')], 'html', 'T', null, {}, undefined, '', 'zh'), /<html lang="zh-CN">[\s\S]*小说式/);
  assert.equal(api.serialize([row('"やあ。"', '유저')], 'txt', '', null, {}, undefined, '', 'ja'), 'ユーザー｜"やあ。"\n');
  assert.equal(api.serialize([row('"やあ。"', '유저')], 'txt', '', null, {}, undefined, '아오이', 'ja'), '아오이｜"やあ。"\n');
  const i18nStats = { fullwidth: 6, ascii: 4, boxdraw: 0, wavy: 0, iota: 0, hangul: 0, switches: 2, sourceMessages: 3, firstTurn: 0, lastTurn: 4, fences: 1, repaired: 0, images: 0 };
  assert.equal(api.summary(2, 'md', i18nStats, 'ko'), '2개 메시지 저장 · T0–T4\n대사 10줄 (전각 6 · 반각 4) · 글리프 전환 2회\n복구 이어쓰기 1 · 코드블록 1');
  assert.equal(api.summary(2, 'md', i18nStats, 'en'), 'Saved 2 messages · T0–T4\nDialogue: 10 lines (full-width 6 · half-width 4) · glyph switches: 2\nRepaired: continuations 1 · code blocks 1');
  assert.equal(api.summary(2, 'html', i18nStats, 'ja'), '2件のメッセージを保存');
  for (const [body, number] of [
    ['[ T92 | ' + date + ' | 장소 ]', 92],
    ['> ' + date + ' | 장소 | 🔵 | #43 | 450w', 43],
    ['♆ ─⌖ T(43)\n[ ⏰' + date + ' | 📍장소 ]', 43],
    ['【 #53 | 📅' + date + ' | 장소 】', 53],
    ['[ #34｜' + date + '｜장소 ]', 34],
    [hidden + '\n**[　│' + date + '│장소│　│5턴]**', 5],
    ['<!--RP_START\n#99\nRP_END-->\n[#14｜' + date + '｜장소]', 14],
  ]) {
    assert.equal(api.detectTurns(body, null).hudTurn, number, body);
    assert.notEqual(headings(render([row(body)]))[0], '###### ✦', body);
  }
  assert.equal(api.detectTurns('♆ ─⌖ T(43)', api.hudMatcher('T(0)')).hudTurn, 43);
  assert.equal(api.detectTurns('[ T-IF+4 | ' + date + ' ]', null).hudTurn, null);
  assert.equal(api.detectTurns('[ T-IF+4 | ' + date + ' ]', api.hudMatcher('T-IF+0')).hudTurn, 4);
  assert.match(render([row('[ T-IF | ' + date + ' ]')]), /###### \[ T-IF \|/);
  assert.match(render([row('♆ ─⌖ T(43)\n[ ⏰' + date + ' | 📍장소 ]')]), /###### ♆ ─⌖ T\(43\) \[ ⏰/);
  assert.match(render([row('【 #53 | ' + date + ' 】\n  ⤷ 장면 요약')]), /###### .*⤷ 장면 요약/);
  assert.match(render([row('**🟢｜' + date + '｜장소**')]), /###### \*\*🟢/);
  assert.match(render([row(hidden + '\n[#14｜' + date + '｜장소]')]), /\[\/\/\]: # \(숨김 주석\)/);
  assert.equal(headings(render([row('# 장면 기록\n\n별도 응답.')]))[0], '###### ✦');
  assert.equal(api.detectTurns(fence + '일기\n#99\n' + fence, null).hudTurn, null);

  const speakers = [
    '인물｜"대사."', '**인물** | "대사."', '**인물**│"대사."', '인물⌇"대사."',
    '**인물** Ι "대사."', '**인물**ㅣ"대사." *지문.*',
    '**인물 |** "대사."', '**인물｜**"대사."', '**인물**｜따옴표 없는 대사.',
  ];
  const stats = {};
  const speechMarkdown = render([row(speakers.join('\n'))], allRepairs, stats);
  assert.equal((speechMarkdown.match(/^\*\*인물\*\*｜/gm) || []).length, 9);
  assert.equal(stats.fullwidth, 3);
  assert.equal(stats.ascii, 2);
  assert.equal(stats.boxdraw, 1);
  assert.equal(stats.wavy, 1);
  assert.equal(stats.iota, 1);
  assert.equal(stats.hangul, 1);
  assert.match(speechMarkdown, /"\s\*지문\.\*/);
  assert.match(render([row('**날짜**｜2037.08.25')]), /\*\*날짜\*\*｜2037/);

  const statusRows = [row('[#14｜' + date + '｜장소]\n' + fence + '\n[인물]: 예시\n[각인]: 예시\n[파트너]: 예시\n[상황]: 예시\n' + fence),
    row(fence + 'COSMOS\n[날짜 | 시각 | 장소]\n장면 서술.\n' + fence),
    row(fence + '일기\n일기 문장.\n' + fence)];
  const statusMarkdown = render(statusRows);
  assert.ok(statusMarkdown.includes(fence + 'info' + '\n[인물]'));
  assert.ok(statusMarkdown.includes(fence + 'COSMOS'));
  assert.ok(statusMarkdown.includes(fence + '일기'));
  assert.equal(headings(statusMarkdown).filter(h => h === '###### ✦').length, 2);

  const sameImage = [row(hidden + '\n\n![](https://example.com/assets'), row(hidden + '\n\n/a.png)\n\n뒤 문단.')];
  const stitchedImage = api.joinBrokenRows(sameImage, allRepairs, null);
  assert.equal(stitchedImage.length, 1);
  assert.equal(stitchedImage[0].sourceCount, 2);
  assert.match(stitchedImage[0].body, /!\[\]\(https:\/\/example\.com\/assets\/a\.png\)/);
  assert.equal(stitchedImage[0].body.split(hidden).length, 2);
  assert.match(render(stitchedImage), /source_messages: 2\nsource_joined_fragments: 1/);
  assert.ok(!api.cleanBody(stitchedImage[0].body, { images: true }).includes('example.com'));
  assert.ok(!api.cleanBody('![](https://example.com/a.png', { images: true }).includes('example.com'));
  assert.equal(api.joinBrokenRows(sameImage, noRepairs, null).length, 2);
  assert.equal(api.joinBrokenRows([sameImage[0], row('/a.png)', '유저')], allRepairs, null).length, 2);
  assert.equal(api.joinBrokenRows([sameImage[0], row('[//]: # (다른 주석)\n\n/a.png)')], allRepairs, null).length, 2);
  assert.equal(api.joinBrokenRows([row('![](https://example.com/assets'), row('문장)\n\n독립 응답.')], allRepairs, null).length, 2);

  for (const [left, right, joined] of [
    ['*그는 소리를 놓치지', '않고 걸었다.*', '*그는 소리를 놓치지 않고 걸었다.*'],
    ['*그곳에 있었지', '만, 조용했다.*', '*그곳에 있었지만, 조용했다.*'],
    ['그는 그', '아이의 손을 보았다.', '그는 그 아이의 손을 보았다.'],
  ]) assert.equal(api.joinBrokenRows([row(left), row(right)], allRepairs, null)[0].body, joined);
  assert.equal(api.joinBrokenRows([row('*그가 말했다'), row('[#42｜' + date + '｜장소]\n응답.')], allRepairs, null).length, 2);
  assert.equal(api.joinBrokenRows([row('*그가 말했다'), row('별도 요청', '유저'), row('응답.')], allRepairs, null).length, 3);
  assert.equal(api.joinBrokenRows([row(fence + 'info\n상태 예시'), row(fence + '\n\n다음 문단.')], allRepairs, null).length, 1);
  assert.ok(render([row(fence + '\n예시')]).trimEnd().endsWith(fence));
  assert.ok(!render([row(fence + '\n예시')], noRepairs).trimEnd().endsWith(fence));
  assert.match(render([row('**인물**｜"안녕')]), /\*\*인물\*\*｜"안녕"/);
  assert.match(render([row('**인물**｜"안녕')], noRepairs), /\*\*인물\*\*｜"안녕\n$/);
  assert.match(render([row('==지문', '유저')]), /> ==지문==/);
  assert.match(render([row('**강조')]), /\*\*강조\*\*/);
  assert.match(render([row('![](https://example.com/a.png')]), /!\[\]\(https:\/\/example\.com\/a\.png\)/);
  assert.ok(!render([row('![](https://example.com/a.png')], noRepairs).includes('a.png)'));
  assert.ok(!render([row('![](https://example.com/assets')]).includes('assets)'));

  const testStory = [
    row('[#42｜2037년 8월 25일｜09:21｜서재]\n\n*비가 오랫동안 처마 끝을 두드렸다.*\n\n**서윤**｜"준비되면 출발할까요?"\n\n' +
      fence + 'info\n📍 서재\n⏰ 오전\n' + fence + '\n\n> 문이 잠긴 줄 알았어요.\n> 열쇠는 창가에 있었어요.\n\n- 첫 번째 메모\n- 두 번째 메모'),
    row('잠깐만 기다려 주세요.\n창문을 닫을게요.', '유저'),
    row('## 정리\n\n첫 행\n둘째 행\n\n' + fence + '일기\n**일기에는 별표를 그대로 남긴다.**\n' + fence +
      '\n\n<!-- 숨김 주석 -->\n<!-- 숨김 --> > 같은 줄의 인용\n\n`코드`\n\n[안내](https://example.com/a?q=1&b=2)'),
  ];
  const htmlDemo = api.serialize(testStory, 'html', '비 오는 오후 <발췌>', null, {}, allRepairs, '은유');
  assert.match(htmlDemo, /<title>비 오는 오후 &lt;발췌&gt;<\/title>/);
  assert.match(htmlDemo, /id="view-novel" type="radio" name="layout" checked/);
  assert.match(htmlDemo, /id="view-chat" type="radio" name="layout"/);
  assert.match(htmlDemo, /#view-chat:checked/);
  assert.equal((htmlDemo.match(/<article class="msg-wrapper /g) || []).length, 3);
  assert.match(htmlDemo, /<article class="msg-wrapper user">/);
  assert.match(htmlDemo, /<article class="msg-wrapper assistant">/);
  assert.match(htmlDemo, /<h2 class="speaker">은유<\/h2>/);
  assert.match(htmlDemo, /<h2 class="speaker">#42<\/h2>/);
  assert.equal((htmlDemo.match(/<h2 class="speaker">/g) || []).length, 2);
  assert.ok(!htmlDemo.includes('<h2 class="speaker">AI'));
  assert.match(htmlDemo, /<p class="hud">\[#42/);
  assert.match(htmlDemo, /<em>비가 오랫동안 처마 끝을 두드렸다\.<\/em>/);
  assert.match(htmlDemo, /<strong>서윤<\/strong>｜/);
  assert.match(htmlDemo, /첫 행<br>\n둘째 행/);
  assert.match(htmlDemo, /<li>첫 번째 메모<\/li>/);
  assert.match(htmlDemo, /<blockquote><p>같은 줄의 인용<\/p><\/blockquote>/);
  assert.match(htmlDemo, /<figcaption>일기<\/figcaption>/);
  assert.match(htmlDemo, /<code>\*\*일기에는 별표를 그대로 남긴다\.\*\*<\/code>/);
  assert.match(htmlDemo, /<code>코드<\/code>/);
  assert.match(htmlDemo, /q=1&amp;b=2/);
  assert.ok(!htmlDemo.includes('숨김'));
  assert.ok(!/<script[\s>]|<link\s/i.test(htmlDemo));
  assert.ok(!htmlDemo.includes('https://cdn.'));
  assert.equal((htmlDemo.match(/준비되면 출발할까요/g) || []).length, 1);
  const hostile = api.readerHtml([row('<script>alert(1)</script>\n[클릭](javascript:alert(1))\n' +
    '<img src="https://example.com/a.png" width="250" height="180" onerror="alert(1)">\n' +
    '![또 다른 그림](https://example.com/b(2).png "설명")\n' +
    '![위험](data:image/svg+xml,bad)\n\n' + '>'.repeat(1000) + ' 깊은 인용')], '</title><script>something</script>');
  assert.ok(!/<script[\s>]|<a href="javascript:|<img src="data:/i.test(hostile));
  assert.match(hostile, /<img src="https:\/\/example\.com\/a\.png" alt="" width="250" height="180" loading="lazy"/);
  assert.match(hostile, /<img src="https:\/\/example\.com\/b\(2\)\.png" alt="또 다른 그림"/);
  assert.equal((hostile.match(/<blockquote>/g) || []).length, 8);
  const unsafeName = api.readerHtml([row('안녕하세요.', '유저')], '제목', null, ' <img src=x onerror=alert(1)> ');
  assert.match(unsafeName, /<h2 class="speaker">&lt;img src=x onerror=alert\(1\)&gt;<\/h2>/);
  assert.ok(!unsafeName.includes('<img src=x'));
  assert.match(api.readerHtml([row('안녕하세요.', '유저')], '제목'), /<h2 class="speaker">유저<\/h2>/);
  assert.match(api.readerHtml([{ ...row('외전 본문.'), hudLabel: 'T-IF+4' }], '제목'), /<h2 class="speaker">T-IF\+4<\/h2>/);
  // TXT = 몽몽업 원본 칸에 붙여넣는 글: 머리줄·HUD·코드블록·인용 표시 없이, 별표 없이, 화자는 이름｜"대사"
  assert.equal(api.serialize([row('한 줄.')], 'txt', '테스트', null), '한 줄.\n');
  const txt = api.serialize([
    row('*문을 열고 들어간다.*\n"안녕, 레비."\n*가방을 내려놓는다', '유저'),
    row('[ T12 | ' + date + ' | 카페 ]\n---\n\n창밖으로 비가 내렸다. 레비는 *천천히* 고개를 들었다.\n\n' +
      '**레비**｜"왔어?"\n베인 | "늦었네.\n\n' + fence + '\n📍 장소: 카페\n' + fence + '\n> 인용된 줄'),
    row('*웃는다* 안녕? *손을 흔든다*', '유저'),
    row('*바람이 분다.*\n*나뭇잎이 흩날린다.*\n하킴｜"가자."\n' + fence + '\n끊긴 정보창'),
  ], 'txt', '제목', null, {}, allRepairs, '시온');
  assert.equal(txt, [
    '문을 열고 들어간다.\n시온｜"안녕, 레비."\n가방을 내려놓는다',
    '창밖으로 비가 내렸다. 레비는 천천히 고개를 들었다.\n\n레비｜"왔어?"\n베인｜"늦었네."\n\n인용된 줄',
    '웃는다 "안녕?" 손을 흔든다',
    '바람이 분다.\n나뭇잎이 흩날린다.\n하킴｜"가자."\n끊긴 정보창',
  ].join('\n\n') + '\n');
  // 몽몽업은 *별표 지문*이 세 군데만 있어도 별표 밖을 대사로 뒤집어 읽는다 — 남기면 안 된다
  assert.ok(!/(?<!\*)\*(?!\*)/.test(txt), '홑별표가 남으면 몽몽업이 지문을 대사로 읽는다');
  assert.ok(!/^\[(?:AI|유저)/m.test(txt) && !txt.includes(fence) && !txt.includes('T12'));
  // 이름 칸이 몽몽업 이름 규칙(14자·두 낱말·기호 없음)을 못 넘으면 유저로
  for (const name of ['', '  ', '이름이 아주 아주 길어서 안 됨', '레비?', '하나 둘 셋', '아이7', '<b>'])
    assert.match(api.serialize([row('"응."', '유저')], 'txt', '', null, {}, allRepairs, name), /^유저｜"응\."\n$/);
  assert.match(api.serialize([row('"응."', '유저')], 'txt', '', null, {}, allRepairs, ' 은 유 '), /^은 유｜"응\."\n$/);
  // 따옴표가 있는 메시지의 별표는 강조라 감싸지 않는다
  assert.equal(api.serialize([row('그는 *정말로* 화났다. "왜?"')], 'txt', '', null), '그는 정말로 화났다. "왜?"\n');
  const unclosed = api.readerHtml([row('*그는 창가에 서 있었다.\n**굵게 시작만 했다\n베인 | "글리프는 원문대로."'),
    row('*고개를 끄덕인다', '유저')], '제목');
  assert.match(unclosed, /<em>그는 창가에 서 있었다\.<\/em>/);
  assert.match(unclosed, /<strong>굵게 시작만 했다<\/strong>/);
  assert.match(unclosed, /<em>고개를 끄덕인다<\/em>/);
  assert.ok(!/>\*[^*<]/.test(unclosed), '별표가 글자로 남으면 안 된다');
  assert.match(unclosed, /베인 \| &quot;글리프는 원문대로\.&quot;/);
  const listAndInline = api.readerHtml([row('* 목록 항목\n\n*강조*된 말\n\n**포세이돈**: 저거 봐')], '제목');
  assert.match(listAndInline, /<li>목록 항목<\/li>/);
  assert.match(listAndInline, /<em>강조<\/em>된 말/);
  assert.match(listAndInline, /<strong>포세이돈<\/strong>: 저거 봐/);

  const list = [{ id: 'first', groupId: 'room-group', body: hidden + '\n\n보이는 글. ![](https://example.com/a.png)' }];
  assert.equal(api.findStart(list, { groupId: 'room-group', body: '보이는 글.' }), 0);
  assert.equal(api.findStart(list, { groupId: 'unrelated', body: '보이는 글.' }), 0);
  assert.equal(api.findStart([...list, { ...list[0], id: 'second' }], { groupId: 'unrelated', body: '보이는 글.' }), -1);
  const groupRows = [
    { id: 'a1', groupId: 'group-a', body: '앞 부분.' },
    { id: 'a2', groupId: 'group-a', body: '뒤 부분.' },
    { id: 'b', groupId: 'group-b', body: '다음 말풍선.' },
  ];
  const groupedAnchor = { groupId: 'group-a', body: '앞 부분.\n뒤 부분.' };
  assert.equal(api.findStart(groupRows, groupedAnchor), 0);
  assert.equal(api.findEndBoundary(groupRows, 0, groupedAnchor), 2);
  assert.equal(api.findEndBoundary(groupRows, 0, null), 3);
  assert.equal(api.findEndBoundary(groupRows, 1, { id: 'a2' }), 2);
  assert.throws(() => api.findEndBoundary(groupRows, 2, groupedAnchor), /시작 말풍선보다 앞/);
  assert.throws(() => api.findEndBoundary(groupRows, 0, { id: 'missing' }), /종료 말풍선과 원문/);
  assert.throws(() => api.findEndBoundary([groupRows[0], groupRows[2], groupRows[1]], 0, groupedAnchor), /종료 말풍선과 원문/);

  const requests = [];
  const message = id => ({ _id: id, role: 'assistant', content: '테스트 본문.' });
  scope.requestPage = async (_, cursor) => {
    requests.push(cursor ?? null);
    if (!cursor) return { messages: ['c', 'b'].map(message), nextCursor: 'older' };
    return { messages: [message('a')], nextCursor: null };
  };
  scope.pause = async () => {};
  scope.message = () => {};
  assert.equal(Array.from(await api.history('room', () => {}, null, 'b'), x => x.id).join(','), 'b,c');
  assert.deepEqual(requests, [null]);
  requests.length = 0;
  assert.equal(Array.from(await api.history('room', () => {}, null), x => x.id).join(','), 'a,b,c');
  assert.deepEqual(requests, [null, 'older']);
  const t75 = {
    ...row('[ T75 | ' + date + ' | 장소 ]\n\n*그는 그 소리를 듣고 손가락'),
    id: 't75',
  };
  const continuation = { ...row('마디에 힘을 주었다.*\n\n*이어서 다른 문단이 나왔다.*'), id: 'extra' };
  const t76 = { ...row('[ T76 | ' + date + ' | 장소 ]\n\n새 응답.'), id: 't76' };
  const followup = { ...row('다음 요청.', '유저'), id: 'user' };
  const fragmented = [{ ...row('앞선 요청.', '유저'), id: 'previous-user' }, t75, continuation, followup, t76];
  for (const [start, end] of [[1, 2], [2, 3], [1, 3]]) {
    const selection = api.selectExportRows(fragmented, start, end, allRepairs, null);
    assert.equal(selection.length, 1);
    assert.equal(selection[0].id, 't75');
    assert.equal(selection[0].sourceCount, 2);
    assert.match(selection[0].body, /손가락 마디에 힘을 주었다\.\*/);
    const markdown = render(selection);
    assert.equal(headings(markdown).length, 1);
    assert.match(headings(markdown)[0], /T75/);
    assert.ok(!markdown.includes('T76'));
  }
  const expandedEnd = api.selectExportRows(fragmented, 0, 2, allRepairs, null);
  assert.equal(Array.from(expandedEnd, item => item.id).join(','), 'previous-user,t75');
  assert.equal(expandedEnd.at(-1).sourceCount, 2);
  const exactEnd = api.selectExportRows(fragmented, 1, 2, noRepairs, null);
  assert.equal(exactEnd[0].body, t75.body);
  const separated = api.selectExportRows([t75, followup, continuation], 0, 1, allRepairs, null);
  assert.equal(separated[0].body, t75.body);

  const fromPage = entry => ({ _id: entry.id, role: entry.role === '유저' ? 'user' : 'assistant', content: entry.body });
  scope.requestPage = async (_, cursor) => {
    requests.push(cursor ?? null);
    if (!cursor) return { messages: [fromPage(t76), fromPage(followup), fromPage(continuation)], nextCursor: 'older' };
    return { messages: [fromPage(t75), fromPage(fragmented[0])], nextCursor: 'not-needed' };
  };
  requests.length = 0;
  assert.equal(Array.from(await api.history('room', () => {}, null, 'extra', allRepairs), item => item.id).join(','), 't75,extra,user,t76');
  assert.deepEqual(requests, [null, 'older']);
  requests.length = 0;
  assert.equal(Array.from(await api.history('room', () => {}, null, 'extra', noRepairs), item => item.id).join(','), 'extra,user,t76');
  assert.deepEqual(requests, [null]);
  scope.requestPage = async () => ({ messages: fragmented.slice().reverse().map(fromPage), nextCursor: 'not-needed' });
  assert.equal(Array.from(await api.history('room', () => {}, null, 't75', allRepairs), item => item.id).join(','), 't75,extra,user,t76');

  const ui = { '#hud': { value: '' }, '#number': { value: '7' }, '#search': {}, '#html-character': { value: '은유' } };
  const exported = [];
  const statuses = [];
  const timeline = [
    { id: 'intro', role: 'AI', body: '도입.' },
    { id: 'request', role: '유저', body: '유저 입력.' },
    { id: 'turn7', role: 'AI', turn: 7, hudTurn: 7, body: '응답 일곱.' },
    { id: 'last', role: 'AI', body: '체크한 끝.' },
    { id: 'after', role: 'AI', body: '범위 밖.' },
  ];
  Object.assign(scope, {
    room: 'room', generation: 1, busy: false, start: null, end: null, list: [],
    syncRoom() {}, roomId: () => 'room', chosenFormat: () => 'txt',
    switches: name => name === 'repair' ? noRepairs : {},
    cleanerLabels: {}, repairLabels: {}, $: selector => ui[selector], update() {},
    message: message => statuses.push(message),
    history: async (_, active, matcher, stopId) => {
      active();
      return stopId ? timeline.slice(timeline.findIndex(item => item.id === stopId)) : timeline;
    },
    download: (rows, format, title, matcher, repair, characterName) => {
      exported.push({ ids: Array.from(rows, row => row.id), title, characterName });
    },
  });
  scope.start = { id: 'turn7' };
  scope.end = { id: 'last' };
  await api.run('from');
  assert.deepEqual(exported.at(-1).ids, ['turn7', 'last']);
  assert.match(exported.at(-1).title, /부터-.*까지$/);
  assert.equal(exported.at(-1).characterName, '은유', 'TXT도 내 캐릭터명을 쓴다');
  await api.run('all');
  assert.deepEqual(exported.at(-1).ids, ['intro', 'request', 'turn7', 'last']);
  await api.run('turn');
  assert.deepEqual(exported.at(-1).ids, ['request', 'turn7', 'last']);
  scope.end = null;
  await api.run('from');
  assert.deepEqual(exported.at(-1).ids, ['turn7', 'last', 'after']);
  scope.end = { id: 'turn7' };
  await api.run('from');
  assert.deepEqual(exported.at(-1).ids, ['turn7']);
  scope.end = { id: 'request' };
  await api.run('from');
  assert.match(statuses.at(-1), /시작 말풍선보다 앞/);
  assert.equal(exported.length, 5);
  scope.history = async () => fragmented;
  scope.switches = name => name === 'repair' ? allRepairs : {};
  scope.start = { id: 't75' };
  scope.end = { id: 't75' };
  await api.run('from');
  assert.deepEqual(exported.at(-1).ids, ['t75']);
  scope.chosenFormat = () => 'html';
  await api.run('from');
  assert.equal(exported.at(-1).characterName, '은유');
  assert.match(exported.at(-1).title, /#75부터-.*#75까지$/);
  scope.start = { id: 'extra' };
  scope.end = { id: 'extra' };
  await api.run('from');
  assert.deepEqual(exported.at(-1).ids, ['t75']);
  console.log('소설형·채팅형 HTML 생성, HUD, 복구, 저장 범위, 페이지 요청 검증 통과');
}

test().catch(error => { console.error(error); process.exitCode = 1; });
