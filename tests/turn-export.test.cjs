const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'logexporter.user.js'), 'utf8');
// 옛 이름(CrackTurnExport.user.js)은 예전 설치가 업데이트 주소를 옮겨 갈 때까지만 둔다. 내용은 늘 새 파일과 같아야 한다.
const legacy = path.join(__dirname, '..', 'CrackTurnExport.user.js');
if (fs.existsSync(legacy)) assert.equal(fs.readFileSync(legacy, 'utf8'), source, 'CrackTurnExport.user.js 는 logexporter.user.js 와 같아야 해 (복사해 둘 것)');
const helpers = source.split('// @@TEXT_BEGIN')[1].split('// @@TEXT_END')[0];
const anchor = source.slice(source.indexOf('  function findStart('), source.indexOf('  function exportTitle('));
const history = source.slice(source.indexOf('  async function history('), source.indexOf('  function findStart('));
const run = source.slice(source.indexOf('  async function run('), source.indexOf('  function close()'));
const scope = { URL };
vm.createContext(scope, { codeGeneration: { strings: false, wasm: false } });
vm.runInContext(helpers + anchor + history + run + '\nglobalThis.api = { detectTurns, hudMatcher, readHeader, cleanBody, readerMarkdown, readerHtml, serialize, summary, joinBrokenRows, selectExportRows, findStart, findEndBoundary, history, run, tr, pickLang, I18N, LANGS, sceneLine, parseFlight, plaitoonAction, plaitoonAssets, plaitoonBody, plaitoonRows, PLAITOON_PAGE, teapotBody, teapotRows, teapotSplit, teapotCommand, teapotNames, TEAPOT_PAGE, caveduckRows, CAVEDUCK_PAGE, rofanSetup, rofanRows, ROFAN_PAGE, widgetFields, widgetTable, teapotWidgets, fillTemplate, safeWidgetHtml, caveduckWidgets, SITE_COLORS, inlineHtmlParts, stripInlineHtml, htmlText, siteColors, shadeColor, saveName, customColorCss, htmlColorSet };', scope);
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

// 실제로 생성하는 바깥 스크립트를 실행해 틀이 받는 코드와 높이 갱신을 본다.
function widgetBundles() {
  const start = source.indexOf('  function widgetPlan(');
  const end = source.indexOf('  function teapotPrerender(', start);
  const { widgetPlan, JSX_PAGE_SCRIPT, JSX_RENDER_PAGE } = vm.runInNewContext(
    source.slice(start, end) + '\n({ widgetPlan, JSX_PAGE_SCRIPT, JSX_RENDER_PAGE })');
  const components = [
    { name: 'Label', code: 'function Label(){return <Icon/>}' },
    { name: 'Unused', code: 'function Unused(){}' },
    { name: 'Board', code: 'function Board(){return <Label/>}' },
    { name: 'Icon', code: 'function Icon(){return Label}' },
    { name: 'Clock', code: 'function Clock(){}' },
  ];
  const widgets = [{ name: 'Board' }, { name: 'Clock' }, { name: 'Board' }];
  const plan = widgetPlan(components, widgets);
  assert.deepEqual(plan.components.map(c => c.name), ['Label', 'Board', 'Icon', 'Clock']);
  assert.equal(plan.groups.length, 2);
  assert.equal(widgetPlan(components, [widgets[1]]).components.length, 1);
  const dynamic = [...components, { name: 'Dynamic', code: 'function Dynamic(p){return self[p.name]}' }];
  assert.equal(widgetPlan(dynamic, [{ name: 'Dynamic' }]).components.length, dynamic.length);
  assert.equal(widgetPlan(components, [{ name: 'Unknown' }]).components, components);
  assert.match(JSX_RENDER_PAGE, /default-src 'none';[^"]*img-src data: blob:;[^"]*script-src-attr 'none'; connect-src https:\/\/unpkg\.com\/react@/);
  assert.match(JSX_RENDER_PAGE, /name="referrer" content="no-referrer"/);
  new vm.Script(JSX_RENDER_PAGE.split('<script>')[1].split('</script>')[0]);
  for (const packed of [true, false]) {
    let onMessage, scans = 0;
    const data = {
      'wih-jsx': packed ? plan.components.map(({ name }) => ({ name, compiled: name })) : plan.components,
      'wih-groups': plan.groups,
    };
    const seen = [];
    const frames = widgets.map(widget => ({
      contentWindow: { postMessage: msg => seen.push(Array.from(msg.lib)) },
      dataset: { widget: JSON.stringify(widget) }, style: {},
    }));
    vm.runInNewContext(JSX_PAGE_SCRIPT, {
      document: {
        querySelectorAll() { scans++; return frames; },
        getElementById: id => ({ textContent: JSON.stringify(data[id]) }),
      },
      Babel: { transform: code => ({ code: /function (\w+)/.exec(code)[1] }) },
      addEventListener: (_, handler) => { onMessage = handler; },
    });
    const ready = { type: 'wih-widget-ready' };
    onMessage({ data: ready, source: { postMessage: () => assert.fail('등록하지 않은 틀') } });
    for (const frame of frames) {
      onMessage({ data: ready, source: frame.contentWindow });
      onMessage({ data: { type: 'wih-widget-height', height: 9000 }, source: frame.contentWindow });
      onMessage({ data: { type: 'wih-widget-height', height: '1' }, source: frame.contentWindow });
      assert.equal(frame.style.blockSize, '6000px');
    }
    assert.equal(scans, 1);
    assert.deepEqual(seen, [['Label', 'Board', 'Icon'], ['Clock'], ['Label', 'Board', 'Icon']]);
  }
}
widgetBundles();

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
  assert.match(api.readerMarkdown(stitchedImage, '테스트용', null, undefined, allRepairs, { diagnostics: true }), /source_messages: 2\nsource_joined_fragments: 1/);
  assert.ok(!/source_messages|source_joined|dialogue_glyph/.test(render(stitchedImage)), '점검용 숫자는 기본으로 머리에 안 씀');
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

  // 실제 download 함수에서 비동기 미리 그리기가 끝나면 방을 다시 확인해야 한다.
  let moved = false;
  const download = vm.runInNewContext(
    source.slice(source.indexOf('  async function download('), source.indexOf('  function update()')) + '\ndownload', {
      TEAPOT: true, room: 'one', teapotCache: { room: 'one', components: [{}] }, TURN_BUBBLE: false,
      exportTitle: () => '등대', widgetsOff: () => false, diagnosticsOn: () => false,
      jsxFrame() {}, JSX_PAGE_SCRIPT: '', JSX_PAGE_LIBS: '', message() {}, t() {}, widgetPlan: components => ({ components }),
      async teapotPrerender() { moved = true; return new Map(); },
    });
  await assert.rejects(download([{ role: 'AI', widgets: [{ kind: 'jsx' }] }], 'md', '', null, {}, '', () => {
    if (moved) throw Error('다른 방으로 이동');
  }), /다른 방으로 이동/);

  await plaitoon();
  await teapot();
  await caveduck();
  await rofan();
  console.log('소설형·채팅형 HTML 생성, HUD, 복구, 저장 범위, 페이지 요청, 플레이툰 · 티팟 · 케이브덕 · 로판AI 검증 통과');
}

// 플레이툰. 실제 대화는 올리지 않는다 — 아래는 꾸며 낸 대화로 응답 꼴만 실물과 같게 맞췄다.
// RSC(flight) 글: 0번 줄이 1번(메시지 배열)을 가리키고, 긴 본문은 `<번호>:T<UTF-8 바이트 수 16진>,<본문>`으로 붙는다.
function flight(messages, texts) {
  let out = '0:{"a":"$@1","f":"","b":"build"}\n1:' + JSON.stringify(messages) + '\n';
  for (const [id, text] of Object.entries(texts)) out += id + ':T' + Buffer.byteLength(text, 'utf8').toString(16) + ',' + text;
  return out;
}

async function plaitoon() {
  const long = '[ T(3) | 🗓 2041.11.02(토) | ⏰ PM 09:10 | 📍 북쪽 등대 관리실 ]\n\n' +
    '*낡은 무전기가 지직거렸다. 세라는 창틀에 기대 바다를 내려다보았다.{{image:image3}}*\n\n' +
    '세라｜「……늦었네요. 🌊 등은 제가 켜 둘게요.」 (번역 없음)\n\n' +
    '** └ 북쪽 등대 관리실 | 세라, 도윤**\n\n' +
    '유저 | "괜찮아, 내가 할게."\n\n' +
    '└ 바닷바람｜오늘 파도 높대요\n\n' +
    '도윤 {{image:image9}} 이 문을 닫았다.';
  const other = '두 번째 긴 글 — $ 기호와 "따옴표"가 섞여 있다.';
  const messages = [
    { id: 'user-100-aaaaa', parts: [{ type: 'text', text: '$$달러로 시작하는 유저 글' }], role: 'user', createdAt: '$D2041-11-02T12:00:00.000Z', parentMessageId: null },
    { id: '0b5d0c2e-1111-4a4a-9b9b-000000000001', parts: [{ type: 'text', text: '$2' }], role: 'assistant', createdAt: '$D2041-11-02T12:00:30.000Z', parentMessageId: 'user-100-aaaaa' },
    { id: 'user-101-bbbbb', parts: [{ type: 'text', text: '"문 열어 줘."' }], role: 'user', createdAt: '$D2041-11-02T12:01:00.000Z', parentMessageId: null },
    { id: '0b5d0c2e-1111-4a4a-9b9b-000000000002', parts: [{ type: 'text', text: '$a' }], role: 'assistant', createdAt: '$D2041-11-02T12:01:30.000Z', parentMessageId: 'user-101-bbbbb' },
  ];
  const list = api.parseFlight(flight(messages, { 2: long, a: other }));
  assert.equal(list.length, 4);
  assert.equal(list[0].parts[0].text, '$달러로 시작하는 유저 글');
  assert.equal(list[1].parts[0].text, long, '한글 · 이모지가 섞인 긴 글을 바이트 수대로 자른다');
  assert.equal(list[3].parts[0].text, other, '16진 줄 번호($a)도 찾는다');
  assert.equal(list[1].createdAt, '2041-11-02T12:00:30.000Z');
  assert.equal(api.parseFlight('0:{"a":"$@1"}\n1:E{"digest":"x"}\n'), undefined, '오류 줄은 배열이 아니다');

  // 서버 액션 ID 찾기 — 압축된 청크 모양 그대로
  const chunk = 'let rM=(0,ek.createServerReference)("40aa11bb22cc33dd44ee55ff66aa77bb88cc99dd00",ek.callServer,void 0,ek.findSourceMapURL,"addAssetToGallery"),' +
    'o=(0,ek.createServerReference)("7f0123456789abcdef0123456789abcdef01234567",ek.callServer,void 0,ek.findSourceMapURL,"getChatRoomMessages");';
  assert.equal(api.plaitoonAction(chunk), '7f0123456789abcdef0123456789abcdef01234567');
  assert.equal(api.plaitoonAction('nothing here'), null);

  // 캐릭터 그림: 방 화면 HTML 안 flight(문자열로 한 번 더 감싸져 있다). 이름이 겹쳐 주소가 다르면 풀지 않는다.
  const asset = (name, context, url) => '{"id":"x","characterId":"c","folderId":null,"assetType":"image","assetName":"' + name +
    '","activationContext":' + (context === null ? 'null' : '"' + context + '"') + ',"assetPath":"' + url + '"}';
  const flightInPage = '[' + [asset('image3', '세라_미소', 'https://cdn.example/a/3.png'), asset('image9', null, 'https://cdn.example/a/9.png'),
    asset('image7', '도윤', 'https://cdn.example/a/7.png'), asset('image7', '도윤2', 'https://cdn.example/b/7.png')].join(',') + ']';
  const html = '<script>self.__next_f.push([1,' + JSON.stringify(flightInPage) + '])</script>';
  const assets = api.plaitoonAssets(html);
  assert.deepEqual(JSON.parse(JSON.stringify(assets)), {
    image3: { url: 'https://cdn.example/a/3.png', alt: '세라_미소' }, image9: { url: 'https://cdn.example/a/9.png', alt: '' }, image7: null });

  // 그림 표시는 줄에서 떼어 다음 단락으로 — 지문 별표가 깨지지 않게
  const body = api.plaitoonBody(list[1], assets);
  assert.match(body, /^\*낡은 무전기가 지직거렸다\. 세라는 창틀에 기대 바다를 내려다보았다\.\*\n\n!\[세라_미소\]\(https:\/\/cdn\.example\/a\/3\.png\)$/m);
  assert.match(body, /^도윤 이 문을 닫았다\.\n\n!\[image9\]\(https:\/\/cdn\.example\/a\/9\.png\)$/m);
  assert.ok(!body.includes('{{image:'));
  assert.equal(api.plaitoonBody({ parts: [{ type: 'text', text: '*지문.{{image:image7}}*' }] }, assets), '*지문.*\n\n{{image:image7}}', '주소를 모르면 표시를 남긴다');
  assert.equal(api.plaitoonBody({ parts: [{ type: 'text', text: '그림 없음' }] }, assets), '그림 없음');

  // 한 페이지 → 크랙 응답 꼴(최신 먼저). 다 찬 페이지면 가장 오래된 메시지가 다음 커서
  const page = api.plaitoonRows(list, assets, 4);
  assert.deepEqual(page.messages.map(m => m._id), list.map(m => m.id).reverse());
  assert.equal(page.nextCursor, 'user-100-aaaaa');
  assert.equal(api.plaitoonRows(list, assets).nextCursor, null, '덜 찬 페이지 = 방의 처음');
  assert.equal(page.messages[2].content, body);

  // 수집: 페이지 둘을 이어 붙여 오래된 순서로
  const older = [{ id: 'first', parts: [{ type: 'text', text: '[ T(0) | 첫 인사 ]\n\n세라｜「어서 와요.」' }], role: 'assistant' }];
  const asked = [];
  scope.requestPage = async (_, cursor) => {
    asked.push(cursor ?? null);
    return cursor ? api.plaitoonRows(older, assets, 4) : api.plaitoonRows(list, assets, 4);
  };
  const rows = await api.history('room', () => {}, null);
  assert.deepEqual(Array.from(rows, r => r.id), ['first', ...list.map(m => m.id)]);
  assert.deepEqual(asked, [null, 'user-100-aaaaa']);
  assert.deepEqual(Array.from(rows, r => r.role), ['AI', '유저', 'AI', '유저', 'AI']);
  assert.equal(rows[2].turn, 3, 'T(3) HUD를 턴으로 읽는다');
  // 모르는 커서를 주면 사이트가 최신 페이지를 다시 준다 → 같은 페이지 반복으로 멈춘다
  scope.requestPage = async () => api.plaitoonRows(list, assets, 4);
  await assert.rejects(api.history('room', () => {}, null), /같은 페이지가 반복/);

  // 장면 머리줄 · 유저 화자 · 게시판 댓글 — 세 형식
  const aiRow = { role: 'AI', body, turn: 3 };
  assert.equal(api.sceneLine('** └ 북쪽 등대 관리실 | 세라, 도윤**'), '└ 북쪽 등대 관리실 | 세라, 도윤');
  assert.equal(api.sceneLine('└ 바닷바람｜오늘 파도 높대요'), null, '굵지 않은 └ 줄은 게시판 댓글');
  assert.equal(api.sceneLine('**└ 장소만**'), null, '구분자 없으면 손대지 않는다');
  const md = api.readerMarkdown([aiRow], '등대', null, {}, allRepairs, { diagnostics: true });
  assert.match(md, /^\*\*└ 북쪽 등대 관리실 \| 세라, 도윤\*\*$/m);
  assert.match(md, /^\*\*유저\*\*｜"괜찮아, 내가 할게\."$/m);
  assert.match(md, /^└ 바닷바람｜오늘 파도 높대요$/m);
  assert.match(md, /^\*\*세라\*\*｜「……늦었네요\. 🌊 등은 제가 켜 둘게요\.」 \(번역 없음\)$/m);
  assert.match(md, /^!\[세라_미소\]\(https:\/\/cdn\.example\/a\/3\.png\)\n\n\*\*세라\*\*/m, '그림 단락 뒤 빈 줄');
  assert.match(md, /^dialogue_glyph_fullwidth: 1$/m);
  assert.match(md, /^dialogue_glyph_ascii: 1$/m, '장면 머리줄은 대사로 세지 않는다');
  const page2 = api.readerHtml([aiRow], '등대', null, '도하');
  assert.match(page2, /<strong>└ 북쪽 등대 관리실 \| 세라, 도윤<\/strong>/);
  assert.match(page2, /<img src="https:\/\/cdn\.example\/a\/3\.png" alt="세라_미소"/);
  const txt = api.serialize([{ role: '유저', body: '"문 열어 줘."' }, aiRow], 'txt', '등대', null, {}, allRepairs, '도하', 'ko');
  assert.match(txt, /^\[└ 북쪽 등대 관리실 \| 세라, 도윤\]$/m, 'TXT 장면 머리줄은 [ ]로 감싸 화자로 안 읽히게');
  assert.match(txt, /^도하｜"괜찮아, 내가 할게\."$/m, 'AI가 쓴 유저 대사는 내 캐릭터명');
  assert.match(txt, /^도하｜"문 열어 줘\."$/m);
  assert.match(txt, /^└ 바닷바람｜오늘 파도 높대요$/m);
  assert.match(txt, /^낡은 무전기가 지직거렸다\. 세라는 창틀에 기대 바다를 내려다보았다\.$/m);
  assert.ok(!/T\(3\)|\*/.test(txt), 'HUD 첫 줄 · 별표 없음');
  assert.ok(!/^\*\*/m.test(api.serialize([aiRow], 'txt', '', null, {}, allRepairs, '', 'ko')));
  assert.match(api.serialize([aiRow], 'txt', '', null, {}, allRepairs, '', 'ko'), /^유저｜"괜찮아/m, '이름이 비면 유저');
}

// 티팟. 꾸며 낸 대화 — 응답 꼴(턴 하나 = user_chat + selected_response, before_index 페이지)만 실물과 같다.
async function teapot() {
  const img = 'https://cdn.example/o/scene%2F7.webp?alt=media&token=fake-0000';
  const answer = (n, line) => '{{img::' + img + '}}\n*등대의 불이 ' + n + '번째로 깜박였다.*\n\n' +
    '**세라 |** "' + line + '"<br>(번역 ' + n + ')\n\n*파도가 높았다.{{img::javascript:alert(1)}}*\n\n' +
    '**도윤 |** "Hold the rope."<br>\n(밧줄 잡아.)\n\n' +
    '<StatusBar turnNumber="' + n + '" location="북쪽 등대" moonBrightness={4} songLyric="파도 ' + fence + ' 빛" />';
  const turn = (index, user, line) => ({ id: 'turn-' + index, index, is_deleted: false, user_chat: user, response_count: 1, response_idx: 0,
    selected_original_response: { response: '원래 답 ' + index }, selected_response: { response: answer(index, line) } });
  const meta = { chat_name: '', oc_id: 'ocFAKE', oc_name: '세라', start_setting_idx: 0,
    start_setting: { start_message: '*안개 낀 밤, 등대지기 세라가 문을 열었다.*\n\n**세라 |** "Welcome."<br>(어서 와요.)' } };

  // 본문: 그림은 자기 단락, <br>은 줄바꿈, 상태창(위젯) 태그는 일단 저장하지 않는다, http(s)가 아닌 그림은 그대로
  const body = api.teapotBody(answer(3, 'Late again.'));
  assert.equal(body.split('\n\n')[0], '![](' + img + ')');
  assert.match(body, /^\*\*세라 \|\*\* "Late again\."\n\(번역 3\)$/m);
  assert.match(body, /^\*\*도윤 \|\*\* "Hold the rope\."\n\(밧줄 잡아\.\)$/m, '<br> 뒤 줄바꿈은 한 번');
  assert.match(body, /^\*파도가 높았다\.\{\{img::javascript:alert\(1\)\}\}\*$/m);
  assert.ok(body.endsWith('(밧줄 잡아.)') && !/StatusBar|turnNumber|북쪽 등대/.test(body), body);
  assert.equal(api.teapotBody('앞 <StatusBar a="1" /> 뒤\n다음 줄'), '앞 뒤\n\n다음 줄', '줄 가운데 위젯은 지우고 단락 경계로');
  assert.equal(api.teapotBody('*지문.{{img::' + img + '}}* 끝'), '*지문.* 끝\n\n![](' + img + ')', '줄 가운데 그림은 그 줄 뒤로');
  assert.equal(api.teapotBody('그림 없음<br/>둘째 줄'), '그림 없음\n둘째 줄');
  assert.equal(api.teapotBody(null), '');

  // 페이지 → 크랙 응답 꼴(최신 먼저). 턴 = 유저 + AI, 둘 다 groupId 가 턴 ID. 지운 턴 · 빈 유저 입력은 뺀다.
  const newer = { messages: [turn(3, '아니, 그다지...', 'Late again.'), { ...turn(4, '', 'Quiet.'), is_deleted: true }, turn(5, '', 'Quiet.')], next_before_index: 3 };
  const page = api.teapotRows(newer, meta);
  assert.deepEqual(Array.from(page.messages, m => m._id), ['turn-5', 'turn-3', 'turn-3:user']);
  assert.deepEqual(Array.from(page.messages, m => m.groupId), ['turn-5', 'turn-3', 'turn-3']);
  assert.equal(page.nextCursor, '3');
  const oldest = api.teapotRows({ messages: [turn(1, '"문 열어 줘."', 'Come in.'), turn(2, '*고개를 끄덕였다*', 'Good.')], next_before_index: null }, meta);
  assert.equal(oldest.nextCursor, null);
  assert.deepEqual(Array.from(oldest.messages, m => m._id).slice(-2), ['turn-1:user', 'start-ocFAKE-0'], '마지막 페이지 끝에 인사말');
  assert.equal(api.teapotRows({ messages: [], next_before_index: null }, {}).messages.length, 0, '인사말 없으면 붙이지 않는다');

  // 수집 → 오래된 순서. 턴 앵커: 시작은 그 턴의 유저 메시지, 끝은 AI 메시지
  const asked = [];
  scope.requestPage = async (_, cursor) => { asked.push(cursor ?? null); return cursor ? oldest : page; };
  const rows = await api.history('room', () => {}, null);
  assert.deepEqual(asked, [null, '3']);
  assert.deepEqual(Array.from(rows, r => r.id), ['start-ocFAKE-0', 'turn-1:user', 'turn-1', 'turn-2:user', 'turn-2', 'turn-3:user', 'turn-3', 'turn-5']);
  assert.deepEqual(Array.from(rows, r => r.role), ['AI', '유저', 'AI', '유저', 'AI', '유저', 'AI', 'AI']);
  assert.equal(api.findStart(rows, { turn: true, groupId: 'turn-2' }), 3);
  assert.equal(api.findStart(rows, { turn: true, groupId: 'turn-2' }, true), 4);
  assert.equal(api.findEndBoundary(rows, 3, { turn: true, groupId: 'turn-3' }), 7);
  assert.equal(api.findStart(rows, { turn: true, groupId: 'start-ocFAKE-0' }), 0);
  assert.equal(api.findStart(rows, { turn: true, groupId: 'nope' }), -1);

  // 위젯: 본문에서 빠진 태그가 메시지의 widgets 로 붙는다
  const widget = rows[6].widgets?.[0];
  assert.equal(widget?.kind, 'jsx');
  assert.equal(widget.name, 'StatusBar');
  assert.ok(widget.tag.startsWith('<StatusBar turnNumber="3"') && widget.tag.endsWith('/>'));
  assert.deepEqual({ ...widget.fields }, { turn: '3', place: '북쪽 등대' });
  assert.equal(widget.props.moonBrightness, 4, '{숫자} 속성은 숫자(티팟 화면과 같다)');
  assert.equal(widget.props.turnNumber, 3, '"3" 도 숫자');
  assert.equal(rows[5].widgets, undefined, '유저 메시지엔 위젯 없음');

  // 저장 형식: 화자 줄 · 번역 줄 · 그림 단락, 위젯은 네 칸 표(MD) · 값 표나 iframe(HTML)
  const pair = rows.slice(5, 7);
  const md = api.readerMarkdown(pair, '등대', null, {}, allRepairs);
  assert.match(md, /^\*\*세라\*\*｜"Late again\."\n\(번역 3\)$/m);
  assert.match(md, /^!\[\]\(https:\/\/cdn\.example\/o\/scene%2F7\.webp\?alt=media&token=fake-0000\)\n\n등대의 불이 3번째로 깜박였다\.$/m);
  assert.ok(!/StatusBar|turnNumber/.test(md));
  assert.match(md, /\(밧줄 잡아\.\)\n\n\| 항목 \| 내용 \|\n\|---\|---\|\n\| 턴 \| 3 \|\n\| 장소 \| 북쪽 등대 \|\n$/, '위젯 표는 값 있는 칸만, AI 메시지 끝에');
  assert.ok(!/\| 일시|\| 날씨/.test(md));
  assert.ok(!/\| 항목/.test(api.readerMarkdown(pair, '등대', null, {}, allRepairs, { widgets: false })), '위젯 빼기');
  // 사이트 색: 지문 별표를 남기고 cssclass 를 단다(크랙 MD 는 그대로)
  const siteMd = api.serialize(pair, 'md', '등대', null, {}, allRepairs, '', 'en', { site: 'teapot' });
  assert.match(siteMd, /^cssclasses:\n {2}- wih-reader\n {2}- wih-site-teapot$/m);
  assert.match(siteMd, /^\*등대의 불이 3번째로 깜박였다\.\*$/m, '지문 별표 남김');
  assert.match(siteMd, /^\| Turn \| 3 \|$/m, '표 머리글은 고른 언어');
  assert.ok(!/wih-site|^\*등대/m.test(md));
  const html = api.serialize(pair, 'html', '등대', null, {}, allRepairs, '도하', 'ko');
  assert.match(html, /<p><img src="https:\/\/cdn\.example\/o\/scene%2F7\.webp\?alt=media&amp;token=fake-0000"[^>]*><\/p>/);
  assert.ok(!/<figcaption>/.test(html));
  assert.match(html, /<div class="widget"><table class="widget-props"><caption>StatusBar<\/caption><tr><th>turnNumber<\/th><td>3<\/td><\/tr>/, 'JSX 코드가 없으면 값 표');
  assert.ok(!/<script|unsafe-eval/.test(html), '스크립트 없음 · CSP 그대로');
  assert.ok(!/widget/.test(api.serialize(pair, 'html', '등대', null, {}, allRepairs, '도하', 'ko', { widgets: false })), '위젯 빼기');
  const jsx = { components: [{ name: 'StatusBar', code: 'function StatusBar(){return <b>x</b>}</script>' }], frame: inner => '<!doctype html><body>' + inner + '</body>', script: '/*page*/', scripts: '<script src="https://unpkg.com/x.js"></script>' };
  const live = api.serialize(pair, 'html', '등대', null, {}, allRepairs, '도하', 'ko', { site: 'teapot', jsx });
  assert.match(live, /<iframe class="widget-jsx" sandbox="allow-scripts" loading="lazy" title="StatusBar" data-widget="\{&quot;name&quot;:&quot;StatusBar&quot;,&quot;props&quot;:\{&quot;turnNumber&quot;:3,/);
  assert.ok(!/data-height/.test(live), '그린 그림이 없으면 높이도 없음');
  assert.match(live, /srcdoc="&lt;!doctype html&gt;&lt;body&gt;&lt;table class=&quot;widget-props&quot;/);
  assert.match(live, /script-src 'unsafe-inline' 'unsafe-eval' https:\/\/unpkg\.com/);
  assert.match(live, /<script type="application\/json" id="wih-jsx">\[\{"name":"StatusBar","code":"function StatusBar\(\)\{return \\u003cb>x\\u003c\/b>\}\\u003c\/script>"\}\]<\/script>/, '코드 속 </script 는 끊지 않는다');
  assert.match(live, /@media\(prefers-color-scheme:dark\)\{\.assistant \.msg-content\{color:#d4d4af\}/, '사이트 색');
  assert.match(live, /<p class="widget-note">위젯은 저장한 때의 모습입니다\./);
  assert.equal(source.split("presets: [['typescript', { isTSX: true, allExtensions: true }], 'react']").length, 3, 'TypeScript 위젯 코드도 컴파일(저장본 · 미리 그리기 둘 다)');
  assert.match(live, /@media\(prefers-color-scheme:light\)\{\.assistant \.msg-content\{color:#7a6400\}\.assistant \.msg-content em\{color:#52525b\}/, '밝은 화면에서도 사이트 색 계열');

  // 사람마다 고른 색: 화면에서 읽은 색이 있으면 그 색, 밝은 화면은 같은 색 계열을 진하게. 못 읽은 칸 · 이상한 값은 기본값
  const mine = { dialogue: '#00FF88', narration: '#ffffffcc', user: 'red', userNarration: '' };
  const merged = api.siteColors('teapot', mine);
  assert.equal(merged.dialogue, '#00ff88');
  assert.equal(merged.user, '#d4d4af', '이상한 값은 버리고 기본값');
  assert.equal(merged.light.dialogue, api.shadeColor('#00ff88'));
  assert.equal(merged.light.user, '#7a6400');
  assert.deepEqual({ ...merged.live }, { dialogue: '#00ff88', narration: '#ffffffcc' });
  assert.equal(api.siteColors('teapot', {}), api.SITE_COLORS.teapot);
  assert.equal(api.siteColors('crack', mine), null);
  assert.equal(api.shadeColor('#fdc700'), '#ad8800', '밝은 노랑 → 같은 색 계열의 진한 노랑');
  assert.equal(api.shadeColor('#ffffff'), '#575757');
  assert.equal(api.shadeColor('#1a1a1a'), '#1a1a1a', '이미 어두우면 그대로');
  const mineHtml = api.serialize(pair, 'html', '등대', null, {}, allRepairs, '', 'ko', { site: 'teapot', colors: mine });
  assert.match(mineHtml, /@media\(prefers-color-scheme:dark\)\{\.assistant \.msg-content\{color:#00ff88\}\.assistant \.msg-content em\{color:#ffffffcc\}\.user \.msg-content\{color:#d4d4af\}/);
  const mineMd = api.serialize(pair, 'md', '등대', null, {}, allRepairs, '', 'ko', { site: 'teapot', colors: mine, diagnostics: true });
  assert.match(mineMd, /^site_colors: "dialogue #00ff88, narration #ffffffcc"$/m, 'MD 머리에 읽은 색을 남긴다');
  assert.ok(!/site_colors/.test(md), '읽은 색이 없으면 없음');
  const plainMd = api.serialize(pair, 'md', '등대', null, {}, allRepairs, '', 'ko', { site: 'teapot', colors: mine });
  assert.match(plainMd, /^---\ncssclasses:\n {2}- wih-reader\n {2}- wih-site-teapot\nreader_format: plain-v1\nexporter: crack-turn-export [\d.]+\n---\n/,
    '머리 속성은 리더에 쓰는 것만: cssclasses · 형식 · 판 · HUD 턴 범위');
  assert.match(api.readerMarkdown([{ role: 'AI', body: '본문', turn: 7 }, { role: 'AI', body: '본문', turn: 9 }], '등대', null, {}, allRepairs),
    /\nexporter: [^\n]+\nsource_start_hud_turn: 7\nsource_end_hud_turn: 9\n---\n/, 'HUD 턴 범위는 남김 (이어 뽑기)');
  // 파일 이름: 제목_YYYY-MM-DD_HH-mm.확장자 (내 시각, 분까지)
  const when = new Date(2026, 11, 4, 9, 5, 59);
  assert.equal(api.saveName('등대 지기', 'md', when), '등대 지기_2026-12-04_09-05.md');
  assert.equal(api.saveName('a/b:c*d?. ', 'html', when), 'a_b_c_d__2026-12-04_09-05.html', '못 쓰는 글자는 _, 끝 점 · 빈칸은 뗌');
  assert.equal(api.saveName('가'.repeat(80), 'txt', when), '가'.repeat(65) + '_2026-12-04_09-05.txt');
  // 사이트 약어: 책장에서 사이트별로 모이게 제목 앞에(1.12.11)
  for (const [site, code] of [['crack', 'CR'], ['caveduck', 'CD'], ['teapot', 'TP'], ['rofan', 'RF'], ['plaitoon', 'PT']])
    assert.equal(api.saveName('등대 지기', 'html', when, site), code + '_등대 지기_2026-12-04_09-05.html', site + ' 약어');
  assert.equal(api.saveName('등대', 'md', when, 'toString'), '등대_2026-12-04_09-05.md', '모르는 사이트 · 프로토타입 이름은 약어 없음');
  assert.equal(api.saveName('가'.repeat(80), 'txt', when, 'teapot'), 'TP_' + '가'.repeat(65) + '_2026-12-04_09-05.txt', '65자는 제목에만');
  // 고른 HTML 색: 다섯 칸이 다 #rrggbb 일 때만, 사이트 색 뒤에 와서 이긴다. 바탕 밝기로 color-scheme 을 고른다.
  const picked = { background: '#1A1B1B', narration: '#d1d5db', dialogue: '#fdc700', user: '#efa8ed', userNarration: '#a3a3a3' };
  const painted = api.readerHtml([{ role: 'AI', body: '"안녕" *고개를 든다*' }, { role: '유저', body: '"응" *웃는다*' }], '방', null, '', 'ko', { site: 'caveduck', htmlColors: picked });
  assert.match(painted, /--wih-background:#1a1b1b;--wih-narration:#d1d5db;--wih-dialogue:#fdc700;--wih-user:#efa8ed;--wih-userNarration:#a3a3a3/, '색은 소문자 변수로');
  assert.match(painted, /:root\{color-scheme:dark;/, '어두운 바탕 = dark');
  assert.ok(painted.lastIndexOf('.user .msg-content em{color:var(--wih-userNarration)}') > painted.lastIndexOf('prefers-color-scheme:dark'), '사이트 색보다 뒤 (이김)');
  assert.match(api.readerHtml([{ role: 'AI', body: '글' }], '방', null, '', 'ko', { htmlColors: { ...picked, background: '#fbf9f5' } }), /:root\{color-scheme:light;/, '크랙(사이트 색 없음)에서도, 밝은 바탕 = light');
  for (const bad of [null, {}, { ...picked, user: 'red' }, { ...picked, narration: '#fff' }, { ...picked, dialogue: '#ffffff;}body{display:none' }, [picked]])
    assert.equal(api.customColorCss(bad), '', '반쪽 · 이름 색 · 짧은 헥스 · CSS 끼워 넣기는 버림: ' + JSON.stringify(bad));
  assert.doesNotMatch(api.readerHtml([{ role: 'AI', body: '글' }], '방', null, '', 'ko', { site: 'teapot' }), /--wih-/, '고른 색이 없으면 지금처럼 사이트 색만');
  const NAME = /^(.+)_(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})(?: \(\d+\))?\.(md|html|txt)$/;
  assert.deepEqual([...NAME.exec('밤_바다_2026-12-04_09-05 (1).md')].slice(1), ['밤_바다', '2026-12-04', '09', '05', 'md'], '제목 속 _ · 브라우저 번호도 읽힘');

  // 지문 안 굵게(*… **굵게** …*): 닫는 * 를 ** 의 첫 글자로 잘못 잡지 않는다
  const nested = api.serialize([{ role: 'AI', body: '*별명은 **관리청의 재앙.** 검은 장갑.*\n\n*a* 와 *b*' }], 'html', '등대', null, {}, allRepairs, '', 'ko', { site: 'teapot' });
  assert.match(nested, /<p><em>별명은 <strong>관리청의 재앙\.<\/strong> 검은 장갑\.<\/em><\/p>/);
  assert.match(nested, /<p><em>a<\/em> 와 <em>b<\/em><\/p>/);

  // 답 속 HTML 덩어리(사이트가 그대로 그리는 상태 카드): HTML 은 제자리에 거른 HTML, MD · TXT 는 뺀다
  const card = '<div style="border:1px solid #7cf;color:#ccd" onclick="x()"><small style="color:#5ee">◈ HQ</small>\n<b>B3 검사실</b>\n에스퍼 · {{user}}<script>alert(1)</script><style>body{display:none}</style></div>';
  const inlineBody = card + '\n*지문 하나.*\n\n<div>\n안 닫힌 카드\n\n뒤 단락';
  assert.deepEqual(Array.from(api.inlineHtmlParts(inlineBody), p => p.html !== undefined ? 'html' : 'text'), ['html', 'text', 'html', 'text']);
  assert.equal(api.inlineHtmlParts(inlineBody)[2].html, '<div>\n안 닫힌 카드', '안 닫히면 그 단락까지만');
  assert.equal(api.stripInlineHtml(inlineBody), '*지문 하나.*\n\n뒤 단락');
  assert.equal(api.stripInlineHtml('본문 <div>줄 가운데</div>'), '본문 <div>줄 가운데</div>', '줄 머리가 아니면 그대로');
  const cardHtml = api.serialize([{ role: 'AI', body: inlineBody }], 'html', '등대', null, {}, allRepairs, '도하', 'ko', { site: 'teapot' });
  assert.match(cardHtml, /<div class="msg-content"><div class="widget widget-inline"><div style="border:1px solid #7cf;color:#ccd"><small style="color:#5ee">◈ HQ<\/small><br><b>B3 검사실<\/b><br>에스퍼 · 도하<\/div><\/div>\n<p><em>지문 하나\.<\/em><\/p>/);
  assert.ok(!/onclick|alert|body\{display:none/.test(cardHtml), '스크립트 · 이벤트 · <style> 은 뺀다');
  assert.ok(!/class="widget widget-inline"|HQ/.test(api.serialize([{ role: 'AI', body: inlineBody }], 'html', '등대', null, {}, allRepairs, '도하', 'ko', { site: 'teapot', widgets: false })), '위젯 빼기');
  const cardMd = api.serialize([{ role: 'AI', body: inlineBody }], 'md', '등대', null, {}, allRepairs, '', 'ko', { site: 'teapot' });
  assert.ok(!/<div|HQ|검사실/.test(cardMd) && /^\*지문 하나\.\*$/m.test(cardMd), cardMd);
  assert.ok(!/<div|HQ/.test(api.serialize([{ role: 'AI', body: inlineBody }], 'txt', '등대', null, {}, allRepairs, '', 'ko', { site: 'teapot' })));
  assert.match(api.serialize([{ role: 'AI', body: inlineBody }], 'html', '등대', null, {}, allRepairs, '', 'ko'), /&lt;div style=/, '크랙(사이트 없음)은 예전처럼 글자로');
  // 카드 속 그림: 티팟은 HTML 덩어리 안의 {{img::주소}} 도 그림으로 그린다. 글자 ![](…) 로 찍히면 안 된다(1.12.10).
  const cardPic = 'https://firebasestorage.googleapis.com/v0/b/chat-ai-7a275.firebasestorage.app/o/users%2Fx%2Fcharacter_images%2Fa.webp?alt=media&token=t';
  const picBody = api.teapotBody('<div style="padding:1rem">\n<b>보고서</b>\n일시: 10월 18일\n{{img::' + cardPic + '}}\n장소: 성동구\n<code>![](https://x.test/a.png)</code>\n<a title="![](https://x.test/b.png)">링크</a>\n![](javascript:alert(1))\n</div>\n*지문.*');
  const picHtml = api.serialize([{ role: 'AI', body: picBody }], 'html', '등대', null, {}, allRepairs, '도하', 'ko', { site: 'teapot' });
  const picCard = /<div class="widget widget-inline">([\s\S]*?)<\/div><\/div>/.exec(picHtml)[1];
  assert.ok(picCard.includes('일시: 10월 18일<img src="' + cardPic.replace(/&/g, '&amp;') + '" alt=""'), picCard);
  assert.match(picCard, /referrerpolicy="no-referrer">장소: 성동구<br>/, '그림 앞뒤 빈 줄은 먹는다');
  assert.ok(!/!\[\]\(https:\/\/firebase/.test(picCard), '주소가 글자로 찍히지 않는다');
  assert.ok(picCard.includes('<code>![](https://x.test/a.png)</code>') && picCard.includes('title="![](https://x.test/b.png)"'), '코드 · 속성 안은 그대로');
  assert.ok(picCard.includes('![](javascript:alert(1))') && !/src="javascript/i.test(picCard), 'http(s) 가 아니면 글자 그대로');
  const picMd = api.serialize([{ role: 'AI', body: picBody }], 'md', '등대', null, {}, allRepairs, '', 'ko', { site: 'teapot' });
  assert.ok(picMd.includes('\n\n![](' + cardPic + ')\n\n'), 'MD 는 카드를 빼도 그림은 남긴다\n' + picMd);
  assert.equal(api.htmlText('<div><b>보고서</b><br>일시\n![](' + cardPic + ')\n장소</div>'), '보고서\n일시 장소', 'MD 접힌 칸 글에 그림 주소를 안 넣는다');
  // 저장할 때 미리 그린 그림이 있으면 값 표 대신 그것(오프라인에서도 보임). 다른 realm 의 Map 이어도 된다.
  const drawn = api.serialize(pair, 'html', '등대', null, {}, allRepairs, '도하', 'ko', { site: 'teapot', jsx: { ...jsx, rendered: new Map([[widget.tag, '<div style="color:red">그린 위젯</div>']]) } });
  assert.match(drawn, /srcdoc="&lt;!doctype html&gt;&lt;body&gt;&lt;div style=&quot;color:red&quot;&gt;그린 위젯&lt;\/div&gt;&lt;\/body&gt;"/);
  assert.ok(!/srcdoc="[^"]*widget-props/.test(drawn), '그림이 있으면 값 표 없음');
  const tall = api.serialize(pair, 'html', '등대', null, {}, allRepairs, '도하', 'ko', { site: 'teapot', jsx: { ...jsx, rendered: new Map([[widget.tag, { html: '<div>그린 위젯</div>', text: '', height: 412 }]]) } });
  assert.match(tall, /data-height="412" style="block-size:412px" srcdoc=/, '그린 높이를 틀에 적어 둔다(스크립트 없이 봐도 안 잘리게)');
  // 저장할 때 받은 React · 컴파일된 코드가 있으면 저장본만으로 산다: 바깥 문서에 넣고 Babel · 틀의 unpkg 는 뺀다
  const packed = new Map([[widget.tag, { html: '<div>그린 위젯</div>', text: '', height: 40 }]]);
  packed.offline = { react: ['self.React={}', 'self.ReactDOM={}'], lib: [{ name: 'StatusBar', compiled: 'function StatusBar(){};self["StatusBar"]=StatusBar;' }] };
  const offline = api.serialize(pair, 'html', '등대', null, {}, allRepairs, '도하', 'ko', { site: 'teapot', jsx: { ...jsx, rendered: packed } });
  assert.match(offline, /<script type="application\/json" id="wih-react">\["self.React=\{\}","self.ReactDOM=\{\}"\]<\/script>/);
  assert.match(offline, /id="wih-jsx">\[\{"name":"StatusBar","compiled":/);
  assert.ok(!offline.includes(jsx.scripts) && tall.includes(jsx.scripts), '오프라인 꾸러미면 Babel(unpkg) 안 읽음, 없으면 예전처럼');
  const missed = api.serialize(pair, 'html', '등대', null, {}, allRepairs, '도하', 'ko', { site: 'teapot', jsx: { ...jsx, rendered: new Map([['<Other />', 'x']]) } });
  assert.match(missed, /srcdoc="[^"]*widget-props/, '그 태그의 그림이 없으면 값 표');
  // 지금 꼴 { html, text }: HTML 은 html, MD 는 표에 안 잡히는 위젯(게시판)만 그린 글을 접힌 칸으로
  const boardTag = '<Board posts="잡담|물 끊김|익명|14:05" />';
  const boardRows = [{ id: 'b', role: 'AI', body: '*게시판을 열었다.*', widgets: [...api.teapotWidgets(boardTag), widget] }];
  const boardDrawn = new Map([
    [boardTag, { html: '<div>게시판 그림</div>', text: '[잡담] 물 끊김 *3*\n익명1 · 14:05\n- 첫 줄 | 둘\n\n\n\n1. 끝' }],
    [widget.tag, { html: '<div>상태 그림</div>', text: '상태 글' }]
  ]);
  const boardMd = api.serialize(boardRows, 'md', '등대', null, {}, allRepairs, '', 'ko', { site: 'teapot', jsx: { ...jsx, rendered: boardDrawn } });
  assert.ok(boardMd.includes('> [!widget]- Board\n> \\[잡담\\] 물 끊김 \\*3\\*\n> 익명1 · 14:05\n> \\- 첫 줄 \\| 둘\n>\n> 1\\. 끝'), boardMd);
  assert.ok(!/상태 글|\[!widget\]- StatusBar/.test(boardMd), '표를 채운 위젯(상태창)은 접힌 칸 없이 표만');
  assert.match(boardMd, /^\| 장소 \|/m);
  assert.ok(!/\[!widget\]/.test(api.serialize(boardRows, 'md', '등대', null, {}, allRepairs, '', 'ko', { site: 'teapot', widgets: false, jsx: { ...jsx, rendered: boardDrawn } })), '위젯 빼기면 없음');
  assert.ok(!/\[!widget\]/.test(api.serialize(boardRows, 'md', '등대', null, {}, allRepairs, '', 'ko', { site: 'teapot', jsx })), '그린 글이 없으면 없음');
  const boardHtml = api.serialize(boardRows, 'html', '등대', null, {}, allRepairs, '도하', 'ko', { site: 'teapot', jsx: { ...jsx, rendered: boardDrawn } });
  assert.ok(boardHtml.includes('&lt;div&gt;게시판 그림&lt;/div&gt;') && boardHtml.includes('&lt;div&gt;상태 그림&lt;/div&gt;'), '{ html } 을 iframe 에');
  await teapotSite();
  const txt = api.serialize(pair, 'txt', '등대', null, {}, allRepairs, '도하', 'ko');
  assert.match(txt, /^아니, 그다지\.\.\.$/m, '따옴표 없는 유저 입력은 크랙과 같이 그대로');
  assert.match(txt, /^세라｜"Late again\."\n\(번역 3\)$/m);
  assert.ok(!/turnNumber|\*/.test(txt), 'TXT엔 상태창 · 별표 없음');
}

// 티팟 화면 규칙(사이트 스크립트에서 옮긴 것): 위젯 값 해석 · 태그 세 꼴 · {user} 자리 · 명령어. 값은 꾸며 낸 것.
async function teapotSite() {
  const names = new Set(['Board', 'Status', 'Card']);
  const ctx = { names };
  const one = (text, c = ctx) => api.teapotWidgets(text, c)[0];
  // 따옴표 안 JSON 은 배열 · 객체로 (게시판 posts='[…]' 가 빈 게시판이 되던 것)
  const board = one(`<Board posts='[{"title": "물 끊김", "comments": [{"nick": "익명1", "text": "나도"}]}, {"title": "둘째"}]' index={18} />`);
  assert.equal(board.name, 'Board');
  assert.ok(Array.isArray(board.props.posts) && board.props.posts.length === 2, JSON.stringify(board.props));
  assert.equal(board.props.posts[0].comments[0].nick, '익명1');
  assert.equal(board.props.index, 18);
  // 너그러운 JSON: 작은따옴표 · 따옴표 없는 키 · 끝 쉼표 · 주석
  assert.deepEqual(JSON.parse(JSON.stringify(one("<Status list={[{a: 'x', b: 2,}, /* 메모 */ {a: \"it's\"},]} />").props.list)), [{ a: 'x', b: 2 }, { a: "it's" }]);
  // 겹친 중괄호 · 속성 안의 > · 참거짓 · 따옴표 없는 값
  const status = one('<Status data={{"hp": {"now": 3}}} note="a > b" on="true" off="false" mode=fast big={1.5} />');
  assert.equal(status.props.data.hp.now, 3);
  assert.equal(status.props.note, 'a > b');
  assert.equal(status.props.on, true);
  assert.equal(status.props.off, false);
  assert.equal(status.props.mode, 'fast');
  assert.equal(status.props.big, 1.5);
  // 검수 #11: 파서 경계
  assert.deepEqual(JSON.parse(JSON.stringify(one(`<Board posts='[{"title": "첫째 줄` + '\n' + `둘째 줄"}]' />`).props.posts)), [{ title: '첫째 줄\n둘째 줄' }], '글 안 날 줄바꿈');
  assert.deepEqual(JSON.parse(JSON.stringify(one(`<Board posts=' [{"title": "a"}]' />`).props.posts)), [{ title: 'a' }], '따옴표 뒤 빈칸');
  assert.deepEqual(JSON.parse(JSON.stringify(one('<Board posts="[{\\"title\\": \\"안녕\\"}]" />').props.posts)), [{ title: '안녕' }], '큰따옴표 안 \\"');
  assert.deepEqual(JSON.parse(JSON.stringify(one('<Board posts={[{ title: "a", /* note */ }]} />').props.posts)), [{ title: 'a' }], '주석 앞 끝 쉼표');
  assert.equal(api.teapotBody('<Card title="x"><CardItem>내용</CardItem></Card> 뒤', ctx), '뒤', '닫는 태그는 이름이 꼭 맞는 것');
  assert.equal(api.teapotBody('앞 {{jsx::Unknown|{"a":1}}} 뒤', ctx), '앞 {{jsx::Unknown|{"a":1}}} 뒤', '등록 안 된 jsx:: 는 글로 남김');
  assert.equal(api.teapotWidgets('앞 {{jsx::Unknown|{"a":1}}} 뒤', ctx).length, 0);
  const compact = one('<Card compact title="x" wide />').props;
  assert.equal(compact.compact, true); assert.equal(compact.wide, true); assert.equal(compact.title, 'x');
  assert.equal(JSON.parse(JSON.stringify(one(`<Status list={[{a: 'say \\"hi\\"'}]} />`).props.list))[0].a, 'say "hi"', "작은따옴표 글 안 \\\"");
  // 영어 축약은 작은따옴표 글을 끝내지 않는다
  assert.equal(one("<Status line='I don't know' n='2' />").props.line, "I don't know");
  // 따옴표 안 글이 [ 로 시작해도 JSON 이 아니면 글자 그대로
  assert.equal(one('<Status device="[인사과] 명령서 수신" />').props.device, '[인사과] 명령서 수신');
  // 태그 세 꼴: 스스로 닫음 · 닫는 태그 따로 · {{jsx::이름|{값}}}
  assert.equal(one('<Card title="x">안쪽 글</Card>').props.title, 'x');
  assert.equal(api.teapotBody('앞\n<Card title="x">안쪽 글</Card>\n뒤', ctx), '앞\n\n\n뒤'.replace('\n\n\n', '\n\n'), '닫는 태그까지 통째로 뺀다');
  const inline = one('지문 {{jsx::Card|{"title": "인라인", "n": 2}}} 끝');
  assert.equal(inline.name, 'Card');
  assert.equal(inline.props.n, 2);
  assert.equal(api.teapotBody('지문 {{jsx::Card|{"title": "인라인"}}} 끝', ctx), '지문 끝');
  // 이름을 알면 등록된 위젯만: 본문에 쓴 다른 태그는 글로 남는다
  assert.equal(api.teapotWidgets('<Note>메모</Note> <Board posts="[]" />', ctx).length, 1);
  assert.match(api.teapotBody('<Note>메모</Note> 본문', ctx), /^<Note>메모<\/Note> 본문$/);
  // 이름을 모르면 예전처럼 대문자로 시작하는 스스로 닫는 태그만
  assert.equal(api.teapotWidgets('<Note>메모</Note> <Board a="1" />').length, 1);
  assert.match(api.teapotBody('<Note>메모</Note> 본문'), /<Note>메모<\/Note> 본문/);
  // 위젯 값 속 {{img::}}: 글과 섞이면 빼고, 값 전체면 주소
  const pic = one('<Card title="사진 {{img::https://cdn.example/a.webp}} 봄" cover="{{img::https://cdn.example/b.webp}}" bad="{{img::이름}}" />');
  assert.equal(pic.props.title, '사진 봄');
  assert.equal(pic.props.cover, 'https://cdn.example/b.webp');
  assert.equal(pic.props.bad, '');
  // CRLF 줄바꿈이어도 같은 결과
  assert.equal(one('<Board\r\n  posts=\'[{"title": "a"}]\'\r\n/>').props.posts[0].title, 'a');

  // 이름 자리: {user} · {{user}} → 페르소나, {char} · {{char}} → 캐릭터. 이름을 모르면 그대로
  assert.equal(api.teapotNames('신규 사수 {user}. {{user}} 와 {char}', '박가연', '송·피'), '신규 사수 박가연. 박가연 와 송·피');
  assert.equal(api.teapotNames('{user} 그대로', '', ''), '{user} 그대로');
  // 명령어: 화면처럼 /이름 (숨은 지시문은 빠진다), 나머지 글은 뒤에
  assert.equal(api.teapotCommand('⟦cmd:속마음⟧\nOOC: 숨은 지시문\n⟦/cmd⟧\n유저 캐릭터에 대한 호감도.\n\n*억울한 얼굴.*'), '/속마음 유저 캐릭터에 대한 호감도.\n\n*억울한 얼굴.*');
  assert.equal(api.teapotCommand('⟦cmd:커뮤⟧\n\n⟦/cmd⟧'), '/커뮤');
  assert.equal(api.teapotCommand('⟦cmd:일기⟧\r\n지시\r\n⟦/cmd⟧'), '/일기', 'CRLF');
  // 다른 꼴도 제목만: 앞에 글이 있으면 그 줄에 붙이고, 닫는 표시가 없으면 뒤 지시문까지 뺀다
  assert.equal(api.teapotCommand('앞 글\n⟦cmd:보고서⟧\n# 보고서\n- 지시\n⟦/cmd⟧\n뒤 글'), '앞 글 /보고서 뒤 글');
  assert.equal(api.teapotCommand('앞 글 ⟦cmd:보고서⟧\n# 보고서\n- 지시'), '앞 글 /보고서');
  assert.equal(api.teapotCommand('그냥 글'), '그냥 글');
  // 검수 #11: 명령어 여러 개 · 본문의 / 와 줄바꿈은 그대로
  assert.equal(api.teapotCommand('⟦cmd:일기⟧\n숨은지시1\n⟦/cmd⟧\n⟦cmd:커뮤⟧\n숨은지시2\n⟦/cmd⟧'), '/일기 /커뮤');
  assert.equal(api.teapotCommand('앞 글\n⟦cmd:보고서⟧\n지시\n⟦/cmd⟧\n참고 https://example.com/a\n\n다음 문단\n오전/오후\n둘째 줄'),
    '앞 글 /보고서 참고 https://example.com/a\n\n다음 문단\n오전/오후\n둘째 줄');
  assert.equal(api.teapotCommand('⟦cmd:아주긴명령어이름하나둘⟧\n숨은지시\n⟦/cmd⟧\n첫 문단 오전/오후\n\n둘째 문단'), '/아주긴명령어이름하나둘 첫 문단 오전/오후\n\n둘째 문단');
  // 캐릭터 말풍선 {{char::이름|대사}} → **이름**｜대사 한 단락, 목록의 표시 이름 · 그림(앞 이모지 · 대소문자 무시)
  const cast = new Map([['단역 센티넬', { name: '단역 센티넬', image: 'https://example.com/a.png' }], ['ocelot', { name: 'OCELOT', image: '' }]]);
  const speakers = new Map();
  const charBody = api.teapotBody('*지문.*\n{{char::단역 센티넬 | "거칠게 굴고 간 모양이지."}}\n*다음.*\n{{char::🐱Ocelot|```\n뭐야\n```}}\n{{char::모르는_이 | 안녕}}', { cast, speakers });
  assert.equal(charBody, '*지문.*\n\n**단역 센티넬**｜"거칠게 굴고 간 모양이지."\n\n*다음.*\n\n**OCELOT**｜뭐야\n\n**모르는 이**｜안녕');
  assert.deepEqual([...speakers], [['단역 센티넬', 'https://example.com/a.png'], ['OCELOT', ''], ['모르는 이', '']]);
  const charHtml = api.serialize([{ role: 'AI', body: charBody, turn: 1 }], 'html', '방', null, {}, undefined, '나', 'ko', { site: 'teapot', avatars: speakers });
  assert.match(charHtml, /<p><img class="avatar" src="https:\/\/example\.com\/a\.png"[^>]*><strong>단역 센티넬<\/strong>｜&quot;거칠게/);
  assert.match(charHtml, /<p><span class="avatar" aria-hidden="true">O<\/span><strong>OCELOT<\/strong>｜뭐야<\/p>/);
  assert.ok(!charHtml.includes('{{char'), 'HTML 에 {{char:: 가 남지 않음');
  assert.match(api.serialize([{ role: 'AI', body: charBody, turn: 1 }], 'txt', '방', null, {}, undefined, '나', 'ko', { site: 'teapot' }), /^단역 센티넬｜"거칠게 굴고 간 모양이지\."$/m);
  // 검수 #11: _ 이름도 목록에서 찾고, * 는 이름에서 뺀다. 썸네일은 AI 본문에만(유저 · 답 속 카드 아님)
  const speakers2 = new Map();
  assert.equal(api.teapotBody('{{char::단역_센티넬|안녕}}\n{{char::A*B*C|안녕}}', { cast, speakers: speakers2 }), '**단역 센티넬**｜안녕\n\n**ABC**｜안녕');
  assert.deepEqual([...speakers2], [['단역 센티넬', 'https://example.com/a.png'], ['ABC', '']]);
  const mixed = api.serialize([{ role: '유저', body: '**단역 센티넬**｜"유저가 쓴 줄"' }, { role: 'AI', body: '**ABC**｜안녕\n\n<div style="color:red"><p><strong>ABC</strong>｜카드</p></div>', turn: 1 }],
    'html', '방', null, {}, undefined, '나', 'ko', { site: 'teapot', avatars: speakers2 });
  assert.equal((mixed.match(/class="avatar"/g) || []).length, 1, '썸네일은 AI 본문의 화자 줄 하나에만');
  // teapotRows 에서 한꺼번에: 인사말 · 답 · 위젯 값의 {user}, 유저 명령어
  const meta = { oc_id: 'oc', oc_name: '송·피', start_setting_idx: 0, start_setting: { start_message: '*신규 사수 {user}.*\n\n<Board posts=\'[{"title": "{user} 목격"}]\' />' } };
  const rows = api.teapotRows({ messages: [{ id: 't1', index: 1, user_chat: '⟦cmd:커뮤⟧\n지시\n⟦/cmd⟧', selected_response: { response: '<Status who="{{user}}" />' } }], next_before_index: null },
    meta, { names, user: '박가연' }).messages;
  assert.deepEqual(Array.from(rows, r => r.content), ['', '/커뮤', '*신규 사수 박가연.*']);
  assert.equal(rows[0].widgets[0].props.who, '박가연');
  assert.equal(rows[2].widgets[0].props.posts[0].title, '박가연 목격');
}

// 케이브덕. 꾸며 낸 대화 — 응답 꼴(chat 하나 = query + answer 언어별 글, 최신 먼저, has_next 커서)만 실물과 같다.
async function caveduck() {
  const picture = { name: 'standard', url: 'https://cdn.example/expr/sera-smile.webp', mimetype: 'image/webp', width: 468, height: 684 };
  const chat = (id, count, user, answer, extra = {}) => ({ id, created_at: '2041-11-02T12:00:00.000Z', num_content: 1, selected_chat_content_id: id + 1000,
    content: { sibling_index: 0, feedback: {}, data: { chat_count: count, user_lang: 'ko', lang_llm_in: 'ko', lang_llm_out: 'ko',
      query: { en: '', ko: user }, answer: { en: '', ko: answer }, media: { hash: '', files: [] },
      creator_widget_value: { 날씨: '🌫️안개', 위치: '북쪽 등대', 상황요약: '세라가 등을 켰다.\n바람이 분다.', 빈칸: '' },
      player_widget_template_value: { 퀘스트상태: '진행 중', 관전대화: '```끝```' }, ...extra } } });
  const greeting = { id: 9000, created_at: '2041-11-02T11:00:00.000Z', num_content: 1, content: { sibling_index: 0, data: {
    chat_count: 0, greeting: true, query: { ko: '...' }, answer: { ko: '*안개 낀 밤, 세라가 문을 열었다.*\n\n"어서 와요."' }, media: { hash: '', files: [] } } } };
  const newer = { chats: [
    chat(9003, 3, '"불 켜 줘."', '*세라가 고개를 끄덕였다.*\n\n"알았어요."', { imageName: '미소', media: { hash: 'h', files: [{ ...picture, name: '160x160' }, picture] } }),
    chat(9002, 2, '', '*바람이 불었다.*', { answer: { en: 'Wind.', ko: '' }, user_lang: 'ko', lang_llm_out: 'ko' }),
  ], has_next: true, has_prev: false };
  const older = { chats: [chat(9001, 1, '*문을 두드린다*\n"계세요?"', '"누구세요?"'), greeting], has_next: false, has_prev: true };

  // 한 페이지 → 크랙 응답 꼴(최신 먼저). 턴 = AI + 유저(유저가 더 오래됨), 둘 다 groupId 가 대화 ID
  const page = api.caveduckRows(newer);
  assert.deepEqual(Array.from(page.messages, m => m._id), ['9003', '9003:user', '9002']);
  assert.deepEqual(Array.from(page.messages, m => m.groupId), ['9003', '9003', '9002']);
  assert.equal(page.nextCursor, '9002', '다음 커서 = 이 페이지에서 가장 오래된 대화');
  const ai = page.messages[0].content;
  assert.ok(ai.startsWith('![미소](https://cdn.example/expr/sera-smile.webp)\n\n*세라가 고개를 끄덕였다.*'), '표정 그림(standard)이 맨 앞 단락');
  assert.ok(ai.endsWith('"알았어요."') && !/날씨|퀘스트|status|player/.test(ai), '상태창 · 플레이어 위젯은 본문에 넣지 않는다: ' + ai);
  // 위젯은 메시지에 따로 붙는다. 템플릿이 없으면 값만(state)
  assert.deepEqual(Array.from(page.messages[0].widgets, w => w.kind + ':' + w.name), ['state:creator']);
  assert.deepEqual({ ...page.messages[0].widgets[0].fields }, { weather: '🌫️안개', place: '북쪽 등대' });
  assert.equal(page.messages[1].widgets, undefined, '유저 메시지엔 위젯 없음');
  // 템플릿이 있으면 값을 넣은 HTML. 값은 글자로만, txt_ 글도 채운다, 위험한 태그 · 속성은 뺀다
  const filled = api.caveduckWidgets({
    creator_widget_template: '<div onclick="x()" style="color:#fff"><b>{{txt_head}}</b> {{위치}} <i>{{상황요약}}</i>{{없는칸}}<script>alert(1)</script><a href="javascript:alert(1)">x</a></span></div><section>',
    creator_widget_value: { 위치: '<북쪽> 등대', 상황요약: '하나\n둘', 턴수: '7', 날짜: '2041.11.02', 시간: '12:00' },
    creator_widget_labels: { txt_head: 'MONITOR' },
    player_widget_template: '<p>{{퀘스트상태}}</p>', player_widget_template_value: { 퀘스트상태: '진행 중' },
    environment_state: { time: '2041-11-02 12:00 PM', place: '등대', weather: '비' } });
  assert.deepEqual(Array.from(filled, w => w.kind + ':' + w.name), ['html:creator', 'html:player', 'state:environment']);
  assert.equal(filled[0].html, '<div style="color:#fff"><b>MONITOR</b> &lt;북쪽&gt; 등대 <i>하나<br>둘</i><a>x</a></div><section></section>');
  assert.deepEqual({ ...filled[0].fields }, { turn: '7', when: '2041.11.02 12:00', place: '<북쪽> 등대' });
  assert.equal(filled[1].html, '<p>진행 중</p>');
  const named = api.caveduckWidgets({ creator_widget_template: '<b>{{user}} · {{ char }}</b>', creator_widget_value: { 위치: '등대' } });
  assert.equal(named[0].html, '<b>{{user}} · {{char}}</b>', '유저 · 캐릭터 이름은 HTML 저장 때 채운다');
  assert.match(api.serialize([{ role: 'AI', body: '"응."', widgets: named }], 'html', '등<대>', null, {}, allRepairs, '도<하>', 'ko', { site: 'caveduck' }), /<b>도&lt;하&gt; · 등&lt;대&gt;<\/b>/, '{{char}} = 채팅 제목(캐릭터 이름)');
  // 케이브덕 '커뮤니티' 단축어: ```html 울타리 안 HTML 게시판. HTML 은 제자리에(줄바꿈은 <br> 아님), MD 는 글로 바꾼 접힌 칸, TXT 는 뺀다
  const board = '```html\n<div style="color:#161513">\n  <div>■ RF-NET</div>\n  <details open><summary><span>[잡담]</span> 물 끊김 &amp; 정전</summary>\n    <div>본문 <b>한 줄</b><br>둘째 줄</div>\n    <table><tr><td>익명</td><td>15:18</td></tr></table>\n  </details>\n</div>\n```';
  const boardParts = api.inlineHtmlParts(board);
  assert.equal(boardParts.length, 1);
  assert.ok(boardParts[0].fenced && boardParts[0].html.startsWith('<div style="color:#161513">') && boardParts[0].html.endsWith('</div>'));
  const cut = api.inlineHtmlParts('앞 글\n\n```html\n<div>\n  <span>잘린 답</span>\n  <span style=');
  assert.deepEqual(Array.from(cut, p => p.html ?? p.text), ['앞 글\n', '<div>\n  <span>잘린 답</span>'], '닫는 울타리가 없으면 답 끝까지, 반쯤 쓴 태그는 버림');
  assert.equal(api.inlineHtmlParts('```html\n그냥 글\n```').length, 1, 'HTML 로 시작하지 않으면 그대로 글(코드 블록)');
  assert.equal(api.inlineHtmlParts('```html\n그냥 글\n```')[0].text, '```html\n그냥 글\n```');
  assert.equal(api.htmlText(boardParts[0].html), '■ RF-NET\n[잡담] 물 끊김 & 정전\n본문 한 줄\n둘째 줄\n익명 · 15:18');
  const boardHtml = api.serialize([{ role: 'AI', body: board }], 'html', 'DUX-4', null, {}, allRepairs, '도하', 'ko', { site: 'caveduck' });
  assert.match(boardHtml, /<div class="widget widget-inline"><div style="color:#161513">\n  <div>■ RF-NET<\/div>/, '울타리 HTML 은 줄바꿈을 <br> 로 바꾸지 않는다');
  assert.ok(!/```html|&lt;div/.test(boardHtml), '코드 블록으로 남지 않음');
  const boardMd = api.serialize([{ role: 'AI', body: board }], 'md', 'DUX-4', null, {}, allRepairs, '', 'ko', { site: 'caveduck' });
  assert.ok(boardMd.includes('> [!widget]- RF-NET\n> \\[잡담\\] 물 끊김 & 정전\n> 본문 한 줄\n> 둘째 줄\n> 익명 · 15:18'), boardMd);
  assert.ok(!/```|<div/.test(boardMd));
  assert.ok(!/\[!widget\]/.test(api.serialize([{ role: 'AI', body: board }], 'md', 'DUX-4', null, {}, allRepairs, '', 'ko', { site: 'caveduck', widgets: false })), '위젯 빼기면 접힌 칸 없음');
  assert.ok(!/RF-NET|```/.test(api.serialize([{ role: 'AI', body: board }], 'txt', 'DUX-4', null, {}, allRepairs, '', 'ko', { site: 'caveduck' })), 'TXT 는 뺀다');
  assert.match(api.serialize([{ role: 'AI', body: board }], 'md', 'DUX-4', null, {}, allRepairs, '', 'ko'), /^```html$/m, '크랙(사이트 없음)은 예전처럼 코드 블록');
  assert.equal(api.safeWidgetHtml('<details open><summary>a</summary><iframe src="x"></iframe><img src=x onerror=alert(1)></details></div></div>'),
    '<details open><summary>a</summary><img src=x></details>', '짝 없는 닫는 태그는 버린다');
  assert.equal(api.widgetTable(filled, 'ko'), '| 항목 | 내용 |\n|---|---|\n| 턴 | 7 |\n| 일시 | 2041.11.02 12:00 |\n| 날씨 | 비 |\n| 장소 | <북쪽> 등대 |', '칸마다 먼저 나온 값, 빈 칸은 다음 위젯 값');
  assert.equal(api.widgetTable([{ fields: { place: 'a|b' } }]), '| 항목 | 내용 |\n|---|---|\n| 장소 | a\\|b |');
  assert.equal(api.widgetTable([]), '');
  assert.deepEqual({ ...api.widgetFields({ TurnNumber: 12, currentDate: '2097.06.12', dayOfWeek: 'WED', currentTime: '02:17', Location: '-', place: '항구', 기타: 'x' }) },
    { turn: '12', when: '2097.06.12 WED 02:17', place: '항구' }, '이름 묶기 · 빈 값(-) 건너뜀');
  assert.ok(page.messages[2].content.startsWith('Wind.'), '고른 언어 글이 비면 다른 언어 글');
  const last = api.caveduckRows(older);
  assert.equal(last.nextCursor, null);
  assert.deepEqual(Array.from(last.messages, m => m._id), ['9001', '9001:user', '9000'], '인사말의 자리 채움 query 는 뺀다');
  assert.equal(api.caveduckRows({ chats: [{ id: 1 }, null] }).messages.length, 0);

  // 수집 → 오래된 순서, 턴 앵커
  const asked = [];
  scope.requestPage = async (_, cursor) => { asked.push(cursor ?? null); return cursor ? last : page; };
  const rows = await api.history('room', () => {}, null);
  assert.deepEqual(asked, [null, '9002']);
  assert.deepEqual(Array.from(rows, r => r.id), ['9000', '9001:user', '9001', '9002', '9003:user', '9003']);
  assert.equal(api.findStart(rows, { turn: true, groupId: '9003' }), 4);
  assert.equal(api.findEndBoundary(rows, 1, { turn: true, groupId: '9001' }), 3);

  // 저장 형식
  const pair = rows.slice(4);
  const md = api.serialize(pair, 'md', '등대', null, {}, allRepairs, '', 'ko', { site: 'caveduck' });
  assert.match(md, /^!\[미소\]\(https:\/\/cdn\.example\/expr\/sera-smile\.webp\)$/m);
  assert.match(md, /^ {2}- wih-site-caveduck$/m);
  assert.match(md, /^\*세라가 고개를 끄덕였다\.\*$/m, '지문 별표 남김');
  assert.match(md, /"알았어요\."\n\n\| 항목 \| 내용 \|\n\|---\|---\|\n\| 날씨 \| 🌫️안개 \|\n\| 장소 \| 북쪽 등대 \|\n$/);
  const html = api.serialize(pair, 'html', '등대', null, {}, allRepairs, '도하', 'ko', { site: 'caveduck' });
  assert.match(html, /<img src="https:\/\/cdn\.example\/expr\/sera-smile\.webp" alt="미소"/);
  assert.ok(!/<figcaption>|class="widget/.test(html), '템플릿 없는 위젯은 HTML 에 그리지 않는다');
  assert.match(html, /\.assistant \.msg-content\{color:#fdc700\}\.assistant \.msg-content em\{color:#d1d5db\}/);
  assert.match(html, /\.msg-content em\{font-style:italic\}/);
  const drawn = api.serialize([{ role: 'AI', body: '"응."', widgets: filled }], 'html', '등대', null, {}, allRepairs, '', 'ko', { site: 'caveduck' });
  assert.match(drawn, /<div class="widgets"><div class="widget"><div style="color:#fff"><b>MONITOR<\/b>/);
  assert.match(drawn, /@keyframes flash/);
  assert.match(drawn, /default-src 'none'; style-src 'unsafe-inline'; img-src https: http:;/, 'HTML 위젯만 있으면 CSP 는 그대로');
  const txt = api.serialize(pair, 'txt', '등대', null, {}, allRepairs, '도하', 'ko');
  assert.match(txt, /^도하｜"불 켜 줘\."$/m);
  assert.ok(!/날씨|퀘스트|\*/.test(txt), 'TXT엔 상태창 · 별표 없음');
}

// 로판AI. 꾸며 낸 대화 — 응답 꼴(기록 하나 = user_chat + bot_chat, 오래된 것 먼저, created 커서)만 실물과 같다.
async function rofan() {
  const props = { chatId: 'room', cookies: 'secret=1', userData: { user_id: 'u' },
    oriChatData: { chat_id: 'room', char: '등대지기 세라', user: '도하', chat_title: null,
      first_message: '*안개 낀 밤, 세라가 문을 열었다.*\n\n{{user}}, 어서 와요. 나는 {{ char }}.' },
    botAssets: [{ asset_id: 'a-smile', image: 'https://img.example/sera-smile.webp', emotion: '미소', status: 'public' },
      { asset_id: 'a-bad', image: 'javascript:alert(1)', emotion: 'x' }] };
  const html = '<html><head></head><body><div id="__next"></div><script id="__NEXT_DATA__" type="application/json">' +
    JSON.stringify({ props: { pageProps: props }, page: '/chat/[id]' }) + '</script></body></html>';
  const setup = api.rofanSetup(html);
  assert.deepEqual(Object.keys(setup), ['char', 'user', 'greeting', 'assets'], '화면 값 중 이름 · 인사말 · 그림만 쓴다');
  assert.equal(setup.char, '등대지기 세라');
  assert.equal(setup.assets.size, 2);
  const empty = api.rofanSetup('<html>없음</html>');
  assert.equal(empty.greeting, '');

  const log = (n, user, bot, emotion = 'a-smile') => ({ pk: n, log_id: 'log-' + n, chat_id: 'room', user_chat: user, bot_chat: bot,
    emotion, status: 'open', created: new Date(Date.UTC(2041, 10, 2, 12) + n * 60000).toISOString() });
  // 한 페이지가 가득 차면(ROFAN_PAGE) 더 오래된 것이 있다 → 커서 = 가장 오래된 created, 인사말은 아직 없다
  const full = Array.from({ length: api.ROFAN_PAGE }, (_, i) => log(i + 3, '"' + (i + 3) + '"', '*' + (i + 3) + '*'));
  const page = api.rofanRows(full, setup);
  assert.equal(page.nextCursor, full[0].created);
  assert.equal(page.messages[0]._id, 'log-' + (api.ROFAN_PAGE + 2), '최신 먼저');
  assert.ok(!page.messages.some(m => m._id === 'greeting'));
  // 마지막 페이지(덜 참) → 인사말을 맨 앞에, 커서 없음. {{user}} · {{char}} 는 이름으로
  const older = [log(2, '*문을 두드린다*\n{{user}}는 기다렸다.', '"누구세요, {{user}}?"', 'a-bad'), log(1, '', '*바람이 불었다.*', 'none')];
  const last = api.rofanRows(older, setup);
  assert.equal(last.nextCursor, null);
  assert.deepEqual(Array.from(last.messages, m => m._id), ['log-2', 'log-2:user', 'log-1', 'greeting'], '순서가 뒤섞여 와도 created 로 맞춘다');
  assert.equal(last.messages.at(-1).content, '*안개 낀 밤, 세라가 문을 열었다.*\n\n도하, 어서 와요. 나는 등대지기 세라.');
  assert.equal(last.messages[0].content, '"누구세요, 도하?"', 'http 가 아닌 그림은 넣지 않는다');
  assert.equal(last.messages[1].content, '*문을 두드린다*\n도하는 기다렸다.');
  assert.deepEqual(Array.from(api.rofanRows(null, setup).messages, m => m._id), ['greeting'], '빈 페이지(null) = 끝, 인사말만');
  assert.equal(api.rofanRows([{ log_id: null }, null], {}).messages.length, 0);
  assert.equal(api.rofanRows([log(1, '{{user}}', 'x')], { assets: new Map() }).messages[1].content, '{{user}}', '이름을 모르면 그대로');
  const pictured = api.rofanRows([log(5, '"불 켜 줘."', '*세라가 고개를 끄덕였다.*\n\n"알았어요."')], setup);
  assert.equal(pictured.messages[0].content, '![미소](https://img.example/sera-smile.webp)\n\n*세라가 고개를 끄덕였다.*\n\n"알았어요."', '표정 그림이 맨 앞 단락');

  // 수집 → 오래된 순서, 턴 앵커
  const asked = [];
  scope.requestPage = async (_, cursor) => { asked.push(cursor ?? null); return cursor ? last : page; };
  const rows = await api.history('room', () => {}, null);
  assert.deepEqual(asked, [null, full[0].created]);
  assert.deepEqual(Array.from(rows.slice(0, 5), r => r.id), ['greeting', 'log-1', 'log-2:user', 'log-2', 'log-3:user']);
  assert.equal(rows.length, 4 + api.ROFAN_PAGE * 2);
  assert.equal(api.findStart(rows, { turn: true, groupId: 'log-2' }), 2);
  assert.equal(api.findEndBoundary(rows, 1, { turn: true, groupId: 'log-2' }), 4);

  // 저장 형식
  scope.requestPage = async () => pictured;
  const pair = (await api.history('room', () => {}, null)).slice(1);
  assert.deepEqual(Array.from(pair, r => r.id), ['log-5:user', 'log-5']);
  const htmlOut = api.serialize(pair, 'html', '등대', null, {}, allRepairs, '도하', 'ko');
  assert.match(htmlOut, /<img src="https:\/\/img\.example\/sera-smile\.webp" alt="미소"/);
  const txt = api.serialize(pair, 'txt', '등대', null, {}, allRepairs, '도하', 'ko');
  assert.match(txt, /^도하｜"불 켜 줘\."$/m);
  assert.ok(!/\*/.test(txt), 'TXT엔 별표 없음');
}

test().catch(error => { console.error(error); process.exitCode = 1; });
