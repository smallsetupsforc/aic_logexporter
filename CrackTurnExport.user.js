// ==UserScript==
// @name         크랙 · 턴 체크 로그 저장
// @name:en      Crack · Turn log export
// @name:ja      クラック · ターン指定ログ保存
// @name:zh-CN  Crack · 按回合保存记录
// @namespace    chirona.crack.turn-export
// @version      1.12.12
// @updateURL    https://raw.githubusercontent.com/smallsetupsforc/aic_logexporter/main/logexporter.user.js
// @downloadURL  https://raw.githubusercontent.com/smallsetupsforc/aic_logexporter/main/logexporter.user.js
// @description  크랙 · 플레이툰 · 티팟 · 케이브덕 · 로판AI 방 전체, 체크한 말풍선 또는 HUD 턴부터 선택한 종료점까지 HTML, Markdown, TXT로 저장
// @description:en Save a whole Crack, Plaitoon, Teapot, Caveduck or Rofan AI chat, or a range from a checked message or HUD turn, as HTML, Markdown or TXT
// @description:ja クラック・Plaitoon・Teapot・Caveduck・ロファンAI のチャット全体、またはチェックしたメッセージやHUDのターンから指定した所までを HTML・Markdown・TXT で保存
// @description:zh-CN 将 Crack、Plaitoon、Teapot、Caveduck 或 Rofan AI 整个聊天，或从勾选的消息、HUD 回合到指定终点的部分，保存为 HTML、Markdown 或 TXT
// @match        https://crack.wrtn.ai/*
// @match        https://www.plaitoon.com/*
// @match        https://plaitoon.com/*
// @match        https://teapotchat.com/*
// @match        https://www.teapotchat.com/*
// @match        https://caveduck.io/*
// @match        https://www.caveduck.io/*
// @match        https://rofan.ai/*
// @match        https://www.rofan.ai/*
// @grant        GM_xmlhttpRequest
// @connect      crack-api.wrtn.ai
// @run-at       document-idle
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  // @@TEXT_BEGIN
  // 글 처리. 화면·네트워크에 손대지 않는다. 하네스가 이 사이만 잘라 검사한다.
  const EXPORTER = 'crack-turn-export 1.12.12';
  const REPAIR_DEFAULTS = { join: true, images: true, fences: true, inline: true };

  // 화면·파일에 나오는 문장. 언어마다 같은 키, 같은 {빈칸}. 없는 키는 한국어로 나온다.
  // 파일 안 문장(유저 이름표, HTML 읽기 방식, 파일 이름의 구간 표기)도 여기서 고른다.
  // MD 프론트매터 키와 로그 본문은 언어와 상관없이 그대로다 — 옵시디언 리더가 그 이름으로 읽는다.
  const LANGS = ['ko', 'en', 'ja', 'zh'];
  const LANG_NAMES = { ko: '한국어', en: 'English', ja: '日本語', zh: '中文' };
  const I18N = {
    ko: {
      'app.name': '턴 체크 로그 저장', 'panel.aria': '크랙 로그 저장', 'panel.title': '로그 저장', 'close': '닫기',
      'format.aria': '파일 형식', 'lang.aria': '언어', 'lang.auto': '자동',
      'name.label': '내 캐릭터명', 'name.ph': '비워 두면 유저',
      'all': '방 전체 저장', 'all.toEnd': '방 처음부터 체크한 곳까지 저장',
      'from.title': '체크한 말풍선부터', 'from.aria': '체크한 말풍선부터 저장', 'save': '저장',
      'end.title': '체크한 말풍선까지', 'end.clear': '해제', 'end.clear.aria': '종료점 체크 해제',
      'hud.title': 'HUD 턴부터', 'hud.hint': '비워 두면 자동으로 찾아. 직접 지정하려면 턴 자리에 0 또는 {턴}을 넣어 줘.',
      'hud.label': '양식', 'hud.ph': '자동 / T(0)', 'hud.aria': 'HUD 양식',
      'turn.label': '턴', 'turn.aria': '턴 숫자', 'turn.save.aria': '이 HUD 턴부터 저장',
      'search.summary': '목록에서 시작점 찾기', 'search.ph': '본문 또는 #83', 'search.aria': '메시지 검색', 'choices.aria': '시작 메시지',
      'search.count': '{n}개 일치 · 최근 100개까지 표시',
      'clean.summary': '내보내기 정리', 'clean.images': '이미지 마크다운·태그 제거', 'clean.ooc': 'OOC 제거',
      'clean.urls': '단독 URL 줄 제거', 'clean.comments': 'HTML·마크다운 주석 제거',
      'clean.context': '숨김 컨텍스트 블록 제거 (RP 매니저 등)', 'clean.blanks': '연속 빈 줄 정리', 'clean.widgets': '대화 위젯 빼기 (티팟 · 케이브덕 · 로판AI)',
      'repair.summary': '출력이 끊긴 구간 복구', 'repair.join': '끊긴 이어쓰기 함께 저장', 'repair.images': '잘린 이미지 링크 복구',
      'repair.fences': '열린 코드블록 닫기 (MD)', 'repair.inline': '열린 대사 따옴표·강조 닫기 (MD)',
      'anchor.set': '시작 · {preview}', 'anchor.none': '시작할 말풍선에 체크해 줘.',
      'end.set': '끝 · {preview}', 'end.none': '종료점 미선택 · 방 끝까지',
      'mark.start': '여기서부터', 'mark.end': '여기까지', 'preview.fallback': '선택한 메시지',
      'reading': '메시지 읽는 중…', 'readingN': '{n}개 읽는 중…',
      'err.hudInput': 'HUD 양식에는 턴 자리의 0 또는 {턴}, 턴 숫자에는 0 이상의 정수를 적어 줘.',
      'err.roomChanged': '방이 바뀌었어.',
      'err.turnNotFound': '입력한 HUD 양식으로 {n}턴을 찾지 못했어.',
      'err.turnDup': '같은 턴이 여러 개야. 목록에서 시작 메시지를 고른 뒤 체크부터 저장을 눌러 줘.',
      'err.noLink': '말풍선과 원문을 하나로 연결할 수 없어. 목록에서 시작 메시지를 골라 줘.',
      'err.empty': '정리 후 저장할 본문이 없어. 내보내기 정리 옵션을 확인해 줘.',
      'err.login': '크랙 로그인 후 다시 열어 줘.',
      'err.status': '크랙 응답 {n} · 잠시 뒤 다시 시도해 줘.',
      'err.format': '메시지 응답 형식을 확인할 수 없어.',
      'err.network': '메시지를 불러오지 못했어. 연결을 확인해 줘.',
      'err.timeout': '크랙 응답 시간이 초과됐어. 다시 시도해 줘.',
      'err.partial': '{n}개 읽은 뒤 중단 · {msg}',
      'err.noId': '식별자가 없는 메시지가 있어 저장을 중단했어.',
      'err.loop': '같은 페이지가 반복돼 저장을 중단했어.',
      'err.noMessages': '이 방에 저장할 메시지가 없어.',
      'err.endLink': '종료 말풍선과 원문을 연결할 수 없어. 여기까지 체크를 다시 해 줘.',
      'err.endBefore': '종료 말풍선이 시작 말풍선보다 앞에 있어. 체크 순서를 확인해 줘.',
      'panel.aria.plaitoon': '플레이툰 로그 저장', 'title.plaitoon': '플레이툰',
      'err.p.status': '플레이툰 응답 {n} · 잠시 뒤 다시 시도해 줘.',
      'err.p.format': '플레이툰 대화 응답을 읽지 못했어. 로그인 상태를 확인하고 새로고침해 줘.',
      'err.p.action': '플레이툰 화면에서 대화 불러오기 기능을 찾지 못했어. 새로고침한 뒤 다시 시도해 줘.',
      'err.p.timeout': '플레이툰 응답 시간이 초과됐어. 다시 시도해 줘.',
      'panel.aria.teapot': '티팟 로그 저장', 'title.teapot': '티팟',
      'err.t.login': '티팟 로그인 정보를 찾지 못했어. 로그인한 뒤 새로고침해 줘.',
      'err.t.expired': '티팟 로그인이 만료됐어. 새로고침한 뒤 다시 시도해 줘.',
      'err.t.status': '티팟 응답 {n} · 잠시 뒤 다시 시도해 줘.',
      'err.t.format': '티팟 대화 응답을 읽지 못했어.',
      'err.t.timeout': '티팟 응답 시간이 초과됐어. 다시 시도해 줘.',
      'panel.aria.caveduck': '케이브덕 로그 저장', 'title.caveduck': '케이브덕',
      'err.c.login': '케이브덕 로그인 후 새로고침해 줘.',
      'err.c.status': '케이브덕 응답 {n} · 잠시 뒤 다시 시도해 줘.',
      'err.c.format': '케이브덕 대화 응답을 읽지 못했어.',
      'err.c.timeout': '케이브덕 응답 시간이 초과됐어. 다시 시도해 줘.',
      'panel.aria.rofan': '로판AI 로그 저장', 'title.rofan': '로판AI',
      'err.r.login': '로판AI 로그인 후 새로고침해 줘.',
      'err.r.status': '로판AI 응답 {n} · 잠시 뒤 다시 시도해 줘.',
      'err.r.format': '로판AI 대화 응답을 읽지 못했어.',
      'err.r.timeout': '로판AI 응답 시간이 초과됐어. 다시 시도해 줘.',
      'file.all': '전체', 'file.fromStart': '처음부터', 'file.from': '{label}부터', 'file.to': '{label}까지',
      'role.user': '유저', 'title.fallback': '크랙',
      'colors.summary': 'HTML 색', 'colors.background': '바탕', 'colors.narration': '지문', 'colors.dialogue': '대사', 'colors.user': '유저대사', 'colors.userNarration': '유저지문',
      'colors.tabs': '고를 색', 'colors.sv': '채도와 밝기 (방향키로 조절)', 'colors.hue': '색상', 'colors.hex': '헥스 코드', 'colors.compare': '위: 지금 색 · 아래: 확인했던 색',
      'colors.favs': '즐겨찾는 색', 'colors.saveFav': '★ 지금 색 저장', 'colors.edit': '편집', 'colors.editDone': '편집 끝',
      'colors.revert': '되돌리기', 'colors.import': '가져오기', 'colors.ok': '확인', 'colors.revert.title': '확인했던 색으로', 'colors.import.title': '이 사이트에 지정된 색을 전부 가져오기',
      'colors.slotEmpty': '빈 칸 {n}: 누르면 지금 색 저장', 'colors.slot': '즐겨찾기 {n}: {hex}',
      'colors.n.saved': '{hex} 를 {n}번 칸에 저장했어.', 'colors.n.replaced': '{n}번 칸을 {hex} 로 바꿨어.', 'colors.n.cleared': '{n}번 칸을 비웠어.',
      'colors.n.dup': '이미 저장된 색이야.', 'colors.n.full': '칸이 다 찼어. 바꿀 칸을 눌러 줘.', 'colors.n.editHint': '칸을 누르면 지금 색으로 바뀌고, × 를 누르면 비워져.',
      'colors.n.reverted': '확인했던 색으로 되돌렸어.', 'colors.n.importing': '사이트 색을 읽는 중…', 'colors.n.imported': '이 사이트에 지정된 색을 가져왔어.',
      'colors.n.partial': '못 읽은 칸은 사이트 기본값을 넣었어.', 'colors.n.applied': 'HTML 로 저장할 때 이 색을 써.', 'colors.n.auto': '아직 확인 전이라 HTML 은 사이트 색 그대로 저장돼.', 'colors.n.storeFail': '이 브라우저에 색을 저장하지 못했어.',
      'html.lang': 'ko', 'html.layout': '읽기 방식', 'html.novel': '소설형', 'html.chat': '채팅형',
      'widget.item': '항목', 'widget.value': '내용', 'widget.turn': '턴', 'widget.when': '일시', 'widget.weather': '날씨', 'widget.place': '장소', 'widget.offline': '위젯은 저장한 때의 모습입니다. 인터넷이 연결돼 있으면 다시 그려져 버튼도 움직입니다.', 'widget.packed': '위젯을 그리는 코드가 이 파일 안에 있어 인터넷 없이도 다시 그려지고 버튼이 움직입니다.', 'widget.drawing': '위젯 그리는 중…',
      'sum.saved': '{n}개 메시지 저장', 'sum.lines': '대사 {n}줄 ({parts})', 'sum.switch': '글리프 전환 {n}회',
      'sum.repair': '복구 {parts}', 'sum.join': '이어쓰기 {n}', 'sum.fences': '코드블록 {n}',
      'sum.inline': '대사·강조 {n}', 'sum.images': '이미지 링크 {n}',
      'glyph.fullwidth': '전각', 'glyph.ascii': '반각', 'glyph.boxdraw': '박스', 'glyph.wavy': '물결',
      'glyph.iota': '이오타', 'glyph.hangul': '한글 ㅣ'
    },
    en: {
      'app.name': 'Turn log export', 'panel.aria': 'Crack log export', 'panel.title': 'Save log', 'close': 'Close',
      'format.aria': 'File format', 'lang.aria': 'Language', 'lang.auto': 'Auto',
      'name.label': 'My character', 'name.ph': 'Blank = User',
      'all': 'Save whole chat', 'all.toEnd': 'Save from the start to the checked message',
      'from.title': 'From checked message', 'from.aria': 'Save from the checked message', 'save': 'Save',
      'end.title': 'To checked message', 'end.clear': 'Clear', 'end.clear.aria': 'Clear the end point',
      'hud.title': 'From HUD turn', 'hud.hint': 'Leave blank to detect it automatically. To set it yourself, put 0 or {turn} where the turn number goes.',
      'hud.label': 'Format', 'hud.ph': 'Auto / T(0)', 'hud.aria': 'HUD format',
      'turn.label': 'Turn', 'turn.aria': 'Turn number', 'turn.save.aria': 'Save from this HUD turn',
      'search.summary': 'Find a start point in the list', 'search.ph': 'Text or #83', 'search.aria': 'Search messages', 'choices.aria': 'Start message',
      'search.count': '{n} matches · showing the latest 100',
      'clean.summary': 'Export cleanup', 'clean.images': 'Remove image Markdown and tags', 'clean.ooc': 'Remove OOC',
      'clean.urls': 'Remove lines that are only a URL', 'clean.comments': 'Remove HTML and Markdown comments',
      'clean.context': 'Remove hidden context blocks (RP managers etc.)', 'clean.blanks': 'Collapse repeated blank lines', 'clean.widgets': 'Leave out chat widgets (Teapot · Caveduck · Rofan AI)',
      'repair.summary': 'Repair cut-off output', 'repair.join': 'Join a reply split into several messages', 'repair.images': 'Fix cut-off image links',
      'repair.fences': 'Close unclosed code blocks (MD)', 'repair.inline': 'Close unclosed quotes and emphasis (MD)',
      'anchor.set': 'Start · {preview}', 'anchor.none': 'Check the message to start from.',
      'end.set': 'End · {preview}', 'end.none': 'No end point · to the end of the chat',
      'mark.start': 'Start here', 'mark.end': 'End here', 'preview.fallback': 'Selected message',
      'reading': 'Reading messages…', 'readingN': 'Read {n}…',
      'err.hudInput': 'In the HUD format, put 0 or {turn} where the turn goes. The turn must be a whole number, 0 or more.',
      'err.roomChanged': 'The chat changed.',
      'err.turnNotFound': 'Couldn\'t find turn {n} with this HUD format.',
      'err.turnDup': 'This turn appears more than once. Pick the start message in the list, then press Save under "From checked message".',
      'err.noLink': 'Couldn\'t match the message on screen to the original. Pick the start message in the list.',
      'err.empty': 'Nothing is left to save after cleanup. Check the export cleanup options.',
      'err.login': 'Log in to Crack, then open this again.',
      'err.status': 'Crack responded {n} · try again in a moment.',
      'err.format': 'Couldn\'t read the message response.',
      'err.network': 'Couldn\'t load the messages. Check your connection.',
      'err.timeout': 'Crack took too long to respond. Try again.',
      'err.partial': 'Stopped after {n} · {msg}',
      'err.noId': 'Stopped: a message has no ID.',
      'err.loop': 'Stopped: the same page came back twice.',
      'err.noMessages': 'This chat has no messages to save.',
      'err.endLink': 'Couldn\'t match the end message to the original. Check "End here" again.',
      'err.endBefore': 'The end message comes before the start message. Check the order.',
      'panel.aria.plaitoon': 'Plaitoon log export', 'title.plaitoon': 'Plaitoon',
      'err.p.status': 'Plaitoon responded {n} · try again in a moment.',
      'err.p.format': 'Couldn\'t read the Plaitoon chat response. Check that you\'re logged in, then reload.',
      'err.p.action': 'Couldn\'t find how this Plaitoon page loads the chat. Reload the page and try again.',
      'err.p.timeout': 'Plaitoon took too long to respond. Try again.',
      'panel.aria.teapot': 'Teapot log export', 'title.teapot': 'Teapot',
      'err.t.login': 'Couldn\'t find your Teapot login. Log in, then reload.',
      'err.t.expired': 'Your Teapot login expired. Reload the page and try again.',
      'err.t.status': 'Teapot responded {n} · try again in a moment.',
      'err.t.format': 'Couldn\'t read the Teapot chat response.',
      'err.t.timeout': 'Teapot took too long to respond. Try again.',
      'panel.aria.caveduck': 'Caveduck log export', 'title.caveduck': 'Caveduck',
      'err.c.login': 'Log in to Caveduck, then reload.',
      'err.c.status': 'Caveduck responded {n} · try again in a moment.',
      'err.c.format': 'Couldn\'t read the Caveduck chat response.',
      'err.c.timeout': 'Caveduck took too long to respond. Try again.',
      'panel.aria.rofan': 'Rofan AI log export', 'title.rofan': 'Rofan AI',
      'err.r.login': 'Log in to Rofan AI, then reload.',
      'err.r.status': 'Rofan AI responded {n} · try again in a moment.',
      'err.r.format': 'Couldn\'t read the Rofan AI chat response.',
      'err.r.timeout': 'Rofan AI took too long to respond. Try again.',
      'file.all': 'all', 'file.fromStart': 'from-start', 'file.from': 'from-{label}', 'file.to': 'to-{label}',
      'role.user': 'User', 'title.fallback': 'Crack',
      'colors.summary': 'HTML colors', 'colors.background': 'Page', 'colors.narration': 'Narr.', 'colors.dialogue': 'Speech', 'colors.user': 'You', 'colors.userNarration': 'Your narr.',
      'colors.tabs': 'Color to edit', 'colors.sv': 'Saturation and brightness (arrow keys)', 'colors.hue': 'Hue', 'colors.hex': 'Hex code', 'colors.compare': 'Top: current · bottom: confirmed',
      'colors.favs': 'Favorites', 'colors.saveFav': '★ Save current', 'colors.edit': 'Edit', 'colors.editDone': 'Done',
      'colors.revert': 'Revert', 'colors.import': 'Import', 'colors.ok': 'OK', 'colors.revert.title': 'Back to the confirmed colors', 'colors.import.title': 'Import every color this site uses',
      'colors.slotEmpty': 'Empty slot {n}: tap to save the current color', 'colors.slot': 'Favorite {n}: {hex}',
      'colors.n.saved': 'Saved {hex} to slot {n}.', 'colors.n.replaced': 'Slot {n} is now {hex}.', 'colors.n.cleared': 'Cleared slot {n}.',
      'colors.n.dup': 'That color is already saved.', 'colors.n.full': 'All slots are full. Tap one to replace it.', 'colors.n.editHint': 'Tap a slot to replace it, or × to clear it.',
      'colors.n.reverted': 'Back to the confirmed colors.', 'colors.n.importing': 'Reading the site colors…', 'colors.n.imported': 'Imported this site\'s colors.',
      'colors.n.partial': 'Colors that couldn\'t be read use the site defaults.', 'colors.n.applied': 'HTML saves will use these colors.', 'colors.n.auto': 'Not confirmed yet, so HTML keeps the site colors.', 'colors.n.storeFail': 'Couldn\'t save the colors in this browser.',
      'html.lang': 'en', 'html.layout': 'Layout', 'html.novel': 'Novel', 'html.chat': 'Chat',
      'widget.item': 'Item', 'widget.value': 'Value', 'widget.turn': 'Turn', 'widget.when': 'Date & time', 'widget.weather': 'Weather', 'widget.place': 'Place', 'widget.offline': 'Widgets show as they were when saved. When you are online they are redrawn and their buttons work.', 'widget.packed': 'The widget code is inside this file, so widgets are redrawn and their buttons work even offline.', 'widget.drawing': 'Drawing widgets…',
      'sum.saved': 'Saved {n} messages', 'sum.lines': 'Dialogue: {n} lines ({parts})', 'sum.switch': 'glyph switches: {n}',
      'sum.repair': 'Repaired: {parts}', 'sum.join': 'continuations {n}', 'sum.fences': 'code blocks {n}',
      'sum.inline': 'quotes/emphasis {n}', 'sum.images': 'image links {n}',
      'glyph.fullwidth': 'full-width', 'glyph.ascii': 'half-width', 'glyph.boxdraw': 'box-drawing', 'glyph.wavy': 'wavy',
      'glyph.iota': 'iota', 'glyph.hangul': 'Hangul ㅣ'
    },
    ja: {
      'app.name': 'ターン指定ログ保存', 'panel.aria': 'クラックのログ保存', 'panel.title': 'ログ保存', 'close': '閉じる',
      'format.aria': 'ファイル形式', 'lang.aria': '言語', 'lang.auto': '自動',
      'name.label': '自キャラ名', 'name.ph': '空欄ならユーザー',
      'all': 'チャット全体を保存', 'all.toEnd': '最初からチェックした所まで保存',
      'from.title': 'チェックしたメッセージから', 'from.aria': 'チェックしたメッセージから保存', 'save': '保存',
      'end.title': 'チェックしたメッセージまで', 'end.clear': '解除', 'end.clear.aria': '終点のチェックを解除',
      'hud.title': 'HUDのターンから', 'hud.hint': '空欄なら自動で探します。自分で指定するときは、ターン番号の位置に 0 か {turn} を入れてください。',
      'hud.label': '書式', 'hud.ph': '自動 / T(0)', 'hud.aria': 'HUDの書式',
      'turn.label': 'ターン', 'turn.aria': 'ターン番号', 'turn.save.aria': 'このHUDのターンから保存',
      'search.summary': '一覧から開始点を探す', 'search.ph': '本文 または #83', 'search.aria': 'メッセージ検索', 'choices.aria': '開始メッセージ',
      'search.count': '{n}件一致 · 最新100件まで表示',
      'clean.summary': '書き出し時の整理', 'clean.images': '画像のMarkdown・タグを削除', 'clean.ooc': 'OOCを削除',
      'clean.urls': 'URLだけの行を削除', 'clean.comments': 'HTML・Markdownのコメントを削除',
      'clean.context': '隠しコンテキストブロックを削除（RPマネージャーなど）', 'clean.blanks': '連続する空行をまとめる', 'clean.widgets': 'チャットのウィジェットを入れない（ティーポット・ケイブダック・ロファンAI）',
      'repair.summary': '途切れた出力の修復', 'repair.join': '分かれた続きの出力をつなげて保存', 'repair.images': '切れた画像リンクを修復',
      'repair.fences': '閉じていないコードブロックを閉じる（MD）', 'repair.inline': '閉じていない台詞の引用符・強調を閉じる（MD）',
      'anchor.set': '開始 · {preview}', 'anchor.none': '開始するメッセージにチェックしてください。',
      'end.set': '終点 · {preview}', 'end.none': '終点なし · チャットの最後まで',
      'mark.start': 'ここから', 'mark.end': 'ここまで', 'preview.fallback': '選択したメッセージ',
      'reading': 'メッセージを読み込み中…', 'readingN': '{n}件読み込み中…',
      'err.hudInput': 'HUDの書式にはターンの位置に 0 か {turn} を、ターン番号には0以上の整数を入れてください。',
      'err.roomChanged': 'チャットが切り替わりました。',
      'err.turnNotFound': '入力したHUDの書式では{n}ターンが見つかりませんでした。',
      'err.turnDup': '同じターンが複数あります。一覧から開始メッセージを選び、「チェックしたメッセージから」の保存を押してください。',
      'err.noLink': '画面のメッセージと原文を対応づけられませんでした。一覧から開始メッセージを選んでください。',
      'err.empty': '整理したあとに保存する本文が残っていません。書き出し時の整理の設定を確認してください。',
      'err.login': 'クラックにログインしてから開き直してください。',
      'err.status': 'クラックの応答 {n} · 少し待ってからもう一度試してください。',
      'err.format': 'メッセージ応答の形式を確認できませんでした。',
      'err.network': 'メッセージを読み込めませんでした。接続を確認してください。',
      'err.timeout': 'クラックの応答がタイムアウトしました。もう一度試してください。',
      'err.partial': '{n}件読んだところで中断 · {msg}',
      'err.noId': 'IDのないメッセージがあるため保存を中断しました。',
      'err.loop': '同じページが繰り返されたため保存を中断しました。',
      'err.noMessages': 'このチャットには保存するメッセージがありません。',
      'err.endLink': '終点のメッセージと原文を対応づけられませんでした。「ここまで」をもう一度チェックしてください。',
      'err.endBefore': '終点のメッセージが開始より前にあります。チェックの順番を確認してください。',
      'panel.aria.plaitoon': 'Plaitoon のログ保存', 'title.plaitoon': 'Plaitoon',
      'err.p.status': 'Plaitoon の応答 {n} · 少し待ってからもう一度試してください。',
      'err.p.format': 'Plaitoon の会話の応答を読めませんでした。ログイン状態を確認して再読み込みしてください。',
      'err.p.action': 'Plaitoon の画面で会話を読み込む機能が見つかりませんでした。再読み込みしてからもう一度試してください。',
      'err.p.timeout': 'Plaitoon の応答がタイムアウトしました。もう一度試してください。',
      'panel.aria.teapot': 'Teapot のログ保存', 'title.teapot': 'Teapot',
      'err.t.login': 'Teapot のログイン情報が見つかりません。ログインしてから再読み込みしてください。',
      'err.t.expired': 'Teapot のログインの期限が切れました。再読み込みしてからもう一度試してください。',
      'err.t.status': 'Teapot の応答 {n} · 少し待ってからもう一度試してください。',
      'err.t.format': 'Teapot の会話の応答を読めませんでした。',
      'err.t.timeout': 'Teapot の応答がタイムアウトしました。もう一度試してください。',
      'panel.aria.caveduck': 'Caveduck のログ保存', 'title.caveduck': 'Caveduck',
      'err.c.login': 'Caveduck にログインしてから再読み込みしてください。',
      'err.c.status': 'Caveduck の応答 {n} · 少し待ってからもう一度試してください。',
      'err.c.format': 'Caveduck の会話の応答を読めませんでした。',
      'err.c.timeout': 'Caveduck の応答がタイムアウトしました。もう一度試してください。',
      'panel.aria.rofan': 'ロファンAI のログ保存', 'title.rofan': 'ロファンAI',
      'err.r.login': 'ロファンAI にログインしてから再読み込みしてください。',
      'err.r.status': 'ロファンAI の応答 {n} · 少し待ってからもう一度試してください。',
      'err.r.format': 'ロファンAI の会話の応答を読めませんでした。',
      'err.r.timeout': 'ロファンAI の応答がタイムアウトしました。もう一度試してください。',
      'file.all': '全体', 'file.fromStart': '最初から', 'file.from': '{label}から', 'file.to': '{label}まで',
      'role.user': 'ユーザー', 'title.fallback': 'クラック',
      'colors.summary': 'HTMLの色', 'colors.background': '背景', 'colors.narration': '地の文', 'colors.dialogue': '台詞', 'colors.user': '自分の台詞', 'colors.userNarration': '自分の地の文',
      'colors.tabs': '選ぶ色', 'colors.sv': '彩度と明るさ (矢印キーで調整)', 'colors.hue': '色相', 'colors.hex': 'カラーコード', 'colors.compare': '上: 今の色 · 下: 確定した色',
      'colors.favs': 'お気に入りの色', 'colors.saveFav': '★ 今の色を保存', 'colors.edit': '編集', 'colors.editDone': '編集終了',
      'colors.revert': '元に戻す', 'colors.import': '読み込む', 'colors.ok': '確定', 'colors.revert.title': '確定した色に戻す', 'colors.import.title': 'このサイトで指定された色をすべて読み込む',
      'colors.slotEmpty': '空き {n}: 押すと今の色を保存', 'colors.slot': 'お気に入り {n}: {hex}',
      'colors.n.saved': '{hex} を {n} 番に保存したよ。', 'colors.n.replaced': '{n} 番を {hex} に変えたよ。', 'colors.n.cleared': '{n} 番を空にしたよ。',
      'colors.n.dup': 'もう保存されている色だよ。', 'colors.n.full': 'いっぱいだよ。置き換える枠を押してね。', 'colors.n.editHint': '枠を押すと今の色に、× を押すと空になるよ。',
      'colors.n.reverted': '確定した色に戻したよ。', 'colors.n.importing': 'サイトの色を読んでいるよ…', 'colors.n.imported': 'このサイトで指定された色を読み込んだよ。',
      'colors.n.partial': '読めなかった色はサイトの既定値にしたよ。', 'colors.n.applied': 'HTML で保存するときこの色を使うよ。', 'colors.n.auto': 'まだ確定していないので、HTML はサイトの色のまま保存されるよ。', 'colors.n.storeFail': 'このブラウザに色を保存できなかったよ。',
      'html.lang': 'ja', 'html.layout': '表示', 'html.novel': '小説風', 'html.chat': 'チャット風',
      'widget.item': '項目', 'widget.value': '内容', 'widget.turn': 'ターン', 'widget.when': '日時', 'widget.weather': '天気', 'widget.place': '場所', 'widget.offline': 'ウィジェットは保存したときの姿です。オンラインのときは描き直され、ボタンも動きます。', 'widget.packed': 'ウィジェットを描くコードがこのファイルに入っているので、オフラインでも描き直され、ボタンも動きます。', 'widget.drawing': 'ウィジェットを描いています…',
      'sum.saved': '{n}件のメッセージを保存', 'sum.lines': '台詞 {n}行（{parts}）', 'sum.switch': 'グリフ切替 {n}回',
      'sum.repair': '修復 {parts}', 'sum.join': '続き {n}', 'sum.fences': 'コードブロック {n}',
      'sum.inline': '台詞・強調 {n}', 'sum.images': '画像リンク {n}',
      'glyph.fullwidth': '全角', 'glyph.ascii': '半角', 'glyph.boxdraw': '罫線', 'glyph.wavy': '波線',
      'glyph.iota': 'イオタ', 'glyph.hangul': 'ハングル ㅣ'
    },
    zh: {
      'app.name': '按回合保存记录', 'panel.aria': '保存 Crack 记录', 'panel.title': '保存记录', 'close': '关闭',
      'format.aria': '文件格式', 'lang.aria': '语言', 'lang.auto': '自动',
      'name.label': '我的角色名', 'name.ph': '留空则为用户',
      'all': '保存整个聊天', 'all.toEnd': '从开头保存到勾选处',
      'from.title': '从勾选的消息开始', 'from.aria': '从勾选的消息开始保存', 'save': '保存',
      'end.title': '到勾选的消息为止', 'end.clear': '清除', 'end.clear.aria': '取消终点勾选',
      'hud.title': '从 HUD 回合开始', 'hud.hint': '留空则自动查找。要自行指定，请在回合数的位置填 0 或 {turn}。',
      'hud.label': '格式', 'hud.ph': '自动 / T(0)', 'hud.aria': 'HUD 格式',
      'turn.label': '回合', 'turn.aria': '回合数', 'turn.save.aria': '从此 HUD 回合开始保存',
      'search.summary': '在列表中查找起点', 'search.ph': '正文或 #83', 'search.aria': '搜索消息', 'choices.aria': '起始消息',
      'search.count': '{n} 条匹配 · 最多显示最近 100 条',
      'clean.summary': '导出整理', 'clean.images': '删除图片 Markdown 和标签', 'clean.ooc': '删除 OOC',
      'clean.urls': '删除只有网址的行', 'clean.comments': '删除 HTML 和 Markdown 注释',
      'clean.context': '删除隐藏的上下文块（RP 管理器等）', 'clean.blanks': '合并连续空行', 'clean.widgets': '不导出聊天小组件（Teapot · Caveduck · Rofan AI）',
      'repair.summary': '修复中断的输出', 'repair.join': '合并被拆成多条的续写', 'repair.images': '修复被截断的图片链接',
      'repair.fences': '闭合未闭合的代码块（MD）', 'repair.inline': '闭合未闭合的引号和强调（MD）',
      'anchor.set': '起点 · {preview}', 'anchor.none': '请勾选要开始的消息。',
      'end.set': '终点 · {preview}', 'end.none': '未选终点 · 直到聊天末尾',
      'mark.start': '从这里', 'mark.end': '到这里', 'preview.fallback': '已选消息',
      'reading': '正在读取消息…', 'readingN': '已读取 {n} 条…',
      'err.hudInput': 'HUD 格式中请在回合数的位置填 0 或 {turn}，回合数请填 0 以上的整数。',
      'err.roomChanged': '聊天已切换。',
      'err.turnNotFound': '按此 HUD 格式未找到第 {n} 回合。',
      'err.turnDup': '有多个相同的回合。请在列表中选择起始消息，然后点“从勾选的消息开始”旁的保存。',
      'err.noLink': '无法将屏幕上的消息对应到原文。请在列表中选择起始消息。',
      'err.empty': '整理后没有可保存的正文。请检查导出整理选项。',
      'err.login': '请登录 Crack 后重新打开。',
      'err.status': 'Crack 返回 {n} · 请稍后重试。',
      'err.format': '无法识别消息响应的格式。',
      'err.network': '无法加载消息。请检查网络连接。',
      'err.timeout': 'Crack 响应超时。请重试。',
      'err.partial': '读取 {n} 条后中断 · {msg}',
      'err.noId': '有消息缺少 ID，已停止保存。',
      'err.loop': '同一页面重复出现，已停止保存。',
      'err.noMessages': '此聊天没有可保存的消息。',
      'err.endLink': '无法将终点消息对应到原文。请重新勾选“到这里”。',
      'err.endBefore': '终点消息在起始消息之前。请检查勾选顺序。',
      'panel.aria.plaitoon': '保存 Plaitoon 记录', 'title.plaitoon': 'Plaitoon',
      'err.p.status': 'Plaitoon 返回 {n} · 请稍后重试。',
      'err.p.format': '无法读取 Plaitoon 的聊天响应。请确认已登录后刷新页面。',
      'err.p.action': '未在 Plaitoon 页面中找到加载聊天的功能。请刷新页面后重试。',
      'err.p.timeout': 'Plaitoon 响应超时。请重试。',
      'panel.aria.teapot': '保存 Teapot 记录', 'title.teapot': 'Teapot',
      'err.t.login': '未找到 Teapot 的登录信息。请登录后刷新页面。',
      'err.t.expired': 'Teapot 登录已过期。请刷新页面后重试。',
      'err.t.status': 'Teapot 返回 {n} · 请稍后重试。',
      'err.t.format': '无法读取 Teapot 的聊天响应。',
      'err.t.timeout': 'Teapot 响应超时。请重试。',
      'panel.aria.caveduck': '保存 Caveduck 记录', 'title.caveduck': 'Caveduck',
      'err.c.login': '请登录 Caveduck 后刷新页面。',
      'err.c.status': 'Caveduck 返回 {n} · 请稍后重试。',
      'err.c.format': '无法读取 Caveduck 的聊天响应。',
      'err.c.timeout': 'Caveduck 响应超时。请重试。',
      'panel.aria.rofan': '保存 Rofan AI 记录', 'title.rofan': 'Rofan AI',
      'err.r.login': '请登录 Rofan AI 后刷新页面。',
      'err.r.status': 'Rofan AI 返回 {n} · 请稍后重试。',
      'err.r.format': '无法读取 Rofan AI 的聊天响应。',
      'err.r.timeout': 'Rofan AI 响应超时。请重试。',
      'file.all': '全部', 'file.fromStart': '从开头', 'file.from': '从{label}', 'file.to': '到{label}',
      'role.user': '用户', 'title.fallback': 'Crack',
      'colors.summary': 'HTML 颜色', 'colors.background': '背景', 'colors.narration': '旁白', 'colors.dialogue': '对白', 'colors.user': '我的对白', 'colors.userNarration': '我的旁白',
      'colors.tabs': '要选的颜色', 'colors.sv': '饱和度和亮度 (方向键调整)', 'colors.hue': '色相', 'colors.hex': '十六进制色码', 'colors.compare': '上: 当前颜色 · 下: 已确认的颜色',
      'colors.favs': '常用颜色', 'colors.saveFav': '★ 保存当前颜色', 'colors.edit': '编辑', 'colors.editDone': '完成',
      'colors.revert': '还原', 'colors.import': '导入', 'colors.ok': '确认', 'colors.revert.title': '回到已确认的颜色', 'colors.import.title': '导入本网站设定的全部颜色',
      'colors.slotEmpty': '空位 {n}: 点一下保存当前颜色', 'colors.slot': '常用 {n}: {hex}',
      'colors.n.saved': '已把 {hex} 存到第 {n} 格。', 'colors.n.replaced': '第 {n} 格已换成 {hex}。', 'colors.n.cleared': '已清空第 {n} 格。',
      'colors.n.dup': '这个颜色已经存过了。', 'colors.n.full': '格子满了。点一格来替换。', 'colors.n.editHint': '点格子换成当前颜色，点 × 清空。',
      'colors.n.reverted': '已回到确认过的颜色。', 'colors.n.importing': '正在读取网站颜色…', 'colors.n.imported': '已导入本网站设定的颜色。',
      'colors.n.partial': '读不到的颜色用了网站默认值。', 'colors.n.applied': '保存 HTML 时会用这些颜色。', 'colors.n.auto': '还没确认，HTML 会沿用网站颜色。', 'colors.n.storeFail': '没能在这个浏览器里保存颜色。',
      'html.lang': 'zh-CN', 'html.layout': '阅读方式', 'html.novel': '小说式', 'html.chat': '聊天式',
      'widget.item': '项目', 'widget.value': '内容', 'widget.turn': '回合', 'widget.when': '日期时间', 'widget.weather': '天气', 'widget.place': '地点', 'widget.offline': '小组件显示为保存时的样子。联网时会重新绘制，按钮也能使用。', 'widget.packed': '绘制小组件的代码已在此文件中，离线也会重新绘制，按钮也能使用。', 'widget.drawing': '正在绘制小组件…',
      'sum.saved': '已保存 {n} 条消息', 'sum.lines': '对白 {n} 行（{parts}）', 'sum.switch': '符号切换 {n} 次',
      'sum.repair': '修复 {parts}', 'sum.join': '续写 {n}', 'sum.fences': '代码块 {n}',
      'sum.inline': '对白/强调 {n}', 'sum.images': '图片链接 {n}',
      'glyph.fullwidth': '全角', 'glyph.ascii': '半角', 'glyph.boxdraw': '制表符', 'glyph.wavy': '波浪',
      'glyph.iota': 'Iota', 'glyph.hangul': '韩文 ㅣ'
    }
  };
  // 고른 값('auto' 또는 언어 코드)과 브라우저 언어 목록으로 언어를 정한다. 지원하지 않는 언어만 있으면 영어.
  function pickLang(choice, preferred) {
    if (LANGS.includes(choice)) return choice;
    for (const tag of preferred || []) {
      const base = String(tag || '').toLowerCase().split(/[-_]/)[0];
      if (LANGS.includes(base)) return base;
    }
    return 'en';
  }
  function tr(lang, key, vars) {
    const dict = Object.hasOwn(I18N, lang) ? I18N[lang] : I18N.ko;
    const text = (Object.hasOwn(dict, key) ? dict[key] : Object.hasOwn(I18N.ko, key) ? I18N.ko[key] : key);
    return vars ? text.replace(/\{(\w+)\}/g, (all, name) => Object.hasOwn(vars, name) ? String(vars[name]) : all) : text;
  }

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
    const slot = /\{(?:턴|turn|ターン|回合)\}/i.exec(example) || /(?<!\d)0(?!\d)/.exec(example);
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

  const label = (row, lang = 'ko') => (row.role === '유저' ? tr(lang, 'role.user') : row.role) + (row.hudLabel ? ' · ' + row.hudLabel : row.turn == null ? '' : ' · #' + row.turn);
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

  // 장면 머리줄(플레이툰 봇 등): `** └ 제5과 지하 격리시설 … | 권도현, 한겨울**` = 장소 | 등장인물.
  // 화자 줄이 아니다. MD · HTML은 굵은 한 줄로 다듬고(여는 ** 뒤 빈칸이 있으면 굵게 안 풀린다),
  // TXT는 [ ]로 감싼다 — 몽몽업은 별표를 떼고 읽어서 `**└ 지하실 | 도현**`의 '└ 지하실'을 화자로 잡는다.
  // 굵게 감싼 줄만 본다. 맨 줄 `└ 닉네임｜댓글`은 게시판 댓글이라 몽몽업이 화자로 읽는 게 맞다.
  const SCENE = /^[ \t]*\*\*[ \t]*([└┗╰↳⤷][^\r\n*]*?[|｜│][^\r\n*]*?)[ \t]*\*\*[ \t]*$/u;
  const sceneLine = line => SCENE.exec(line)?.[1].replace(/\*\*/g, '').trim() || null;
  // AI가 쓴 `유저 | "대사"` · `{{user}}｜"대사"`는 유저 캐릭터의 대사다. TXT에선 내 캐릭터명으로 바꾼다.
  const USER_SPEAKER = /^(?:유저|user|ユーザー|用户|\{\{user\}\}|<user>)$/i;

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

  // keepStars: 티팟 · 케이브덕 · 로판AI 는 *별표* 가 지문 표시다. 풀지 않고 남겨야 스니펫이 지문(em) · 대사(문단)를 가른다.
  function readerLines(body, user, tally, repair, matchHUD, keepStars = false) {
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
      const scene = sceneLine(line);
      if (scene) return '**' + scene + '**';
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
      if (narration && !/(?<![\\*])\*(?!\*)/.test(narration[1])) return keepStars ? line : user ? '==' + narration[1] + '==' : narration[1];
      // 닫는 별표가 빠진 통짜 지문(`*그는 창가에 …`). 두면 별표가 글자로 찍힌다.
      const open = repair.inline && /^(\*\*|==|\*)(?![\s*])([^*=\r\n]+?)\s*$/u.exec(line);
      if (open && (open[1] !== '==' || user)) {
        if (tally) tally.repaired++;
        if (open[1] === '*') {
          if (tally) tally.narration++;
          return keepStars ? '*' + open[2] + '*' : user ? '==' + open[2] + '==' : open[2];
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

  // opts: { site, widgets, lang } — site 가 SITE_COLORS 에 있으면 지문 별표를 남기고 wih-site-<사이트> 클래스를 단다.
  // widgets 가 false 가 아니면 AI 메시지 끝에 위젯 네 칸 표를 넣는다.
  function readerMarkdown(rows, title, matchHUD, stats, repair = REPAIR_DEFAULTS, opts = {}) {
    const keepStars = !!siteColors(opts.site);
    const total = newTally();
    const seq = [];                       // AI 메시지별 우세 글리프 — 판본이 바뀐 지점을 찾는다
    let firstTurn = null, lastTurn = null;
    let sourceMessages = 0;
    const blocks = [];
    for (const [index, row] of rows.entries()) {
      const user = row.role === '유저';
      sourceMessages += row.sourceCount || 1;
      const tally = newTally();
      const { lines, heading } = readerLines(row.body, user, tally, repair, matchHUD, keepStars);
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
      const table = opts.widgets === false ? '' : widgetTable(row.widgets, opts.lang);
      if (table) blocks.push(table);
      if (opts.widgets !== false) for (const callout of widgetCallouts(row.widgets, opts.jsx?.rendered)) blocks.push(callout);
    }

    const switches = seq.slice(1).filter((s, i) => s.kind !== seq[i].kind);
    const switchTurns = switches.map(s => s.turn).filter(Number.isInteger);
    // 머리 속성은 리더 · 이어 뽑기에 쓰는 것만: 스니펫 클래스, 형식, 만든 판, HUD 턴 범위.
    // 점검용 숫자(메시지 수 · 대사 글리프 · 보정 수 · 읽은 색)는 opts.diagnostics 일 때만 — 같은 숫자는 stats 와 저장 뒤 상태줄에도 있다.
    const front = ['---', 'cssclasses:', '  - wih-reader', ...(keepStars ? ['  - wih-site-' + opts.site] : []), 'reader_format: plain-v1',
      'exporter: ' + EXPORTER];
    if (firstTurn !== null) front.push('source_start_hud_turn: ' + firstTurn, 'source_end_hud_turn: ' + lastTurn);
    if (opts.diagnostics) {
      front.push('source_messages: ' + sourceMessages);
      const live = keepStars ? siteColors(opts.site, opts.colors)?.live : null;
      if (live) front.push('site_colors: "' + COLOR_KEYS.filter(key => live[key]).map(key => key + ' ' + live[key]).join(', ') + '"');
      if (sourceMessages > rows.length) front.push('source_joined_fragments: ' + (sourceMessages - rows.length));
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
    }
    front.push('---');

    if (stats) Object.assign(stats, total, { switches: switches.length, switchTurns, firstTurn, lastTurn, sourceMessages });
    return [front.join('\n'), '# ' + title.replace(/[\r\n]+/g, ' '), ...blocks].join('\n\n') + '\n';
  }

  // 지문 *…* 안의 **굵게** 도 받는다(닫는 * 가 ** 의 첫 글자면 안 된다).
  const htmlInlineToken = /(?<code>`+)(?<literal>[^`\n]+)\k<code>(?!`)|(?<imageTag><img\b[^>\n]*>)|(?<linked>!?)\[(?<caption>[^\]\n]*)\]\((?<target><[^>\n]+>|[^\s<>()]+(?:\([^()\n]*\)[^\s<>()]*)*)(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'))?[ \t]*\)|(?<strong>\*\*|__)(?<strongText>.+?)\k<strong>|~~(?<strike>[^~\n]+)~~|==(?<mark>[^=\n]+)==|(?<em>\*|_)(?![\s*_])(?<emText>(?:\*\*[^*\n]+?\*\*|[^*_\n])+?)\k<em>(?![*_])/gi;

  const ATTR_RE = new Map();
  function htmlAttribute(tag, name) {
    let re = ATTR_RE.get(name);
    if (!re) {
      re = new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'=<>`]+))', 'i');
      ATTR_RE.set(name, re);
    }
    const match = re.exec(tag);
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
      const scene = sceneLine(line);
      const open = /^(\*\*|\*)(?![\s*])([^*\r\n]+?)\s*$/.exec(line);
      paragraph.push(scene ? '**' + scene + '**' : open ? open[1] + open[2] + open[1] : line);
    }
    flush();
    return chunks.join('\n');
  }

  // 사이트 글씨 색. 어두운 화면에서는 사이트 색 그대로, 밝은 화면에서는 지문만 흐리게 한다(사이트 색은 어두운 바탕용이다).
  function siteColorCss(site, live) {
    const c = siteColors(site, live);
    if (!c) return '';
    const slant = c.italic ? 'italic' : 'normal';
    // 어두운 화면 = 사이트에서 잰 색. 밝은 화면 = 같은 색 계열을 진하게(밝은 바탕에서도 대사 · 지문이 갈려 보이게).
    const palette = p => `.assistant .msg-content{color:${p.dialogue}}.assistant .msg-content em{color:${p.narration}}` +
      `.user .msg-content{color:${p.user}}.user .msg-content em{color:${p.userNarration}}`;
    return `
    .msg-content em{font-style:${slant}}
    @media(prefers-color-scheme:light){${palette(c.light || c)}}
    @media(prefers-color-scheme:dark){${palette(c)}}
    .widget-inline{margin-block:.65em;font-family:system-ui,sans-serif;line-height:1.5}`;
  }
  // 사람이 고른 HTML 색(바탕 · 지문 · 대사 · 유저 대사 · 유저 지문). 다섯 칸이 다 #rrggbb 일 때만 쓴다.
  // 어두운 · 밝은 화면 모두 이 색 하나로 그리고, 테두리 · 흐린 글씨 · 말풍선 바탕은 고른 색을 섞어 만든다.
  // 값은 :root 의 --wih-* 변수로 두어 리더가 변수만 바꿔 다시 칠할 수 있게 한다.
  const HTML_COLOR_KEYS = ['background', 'narration', 'dialogue', 'user', 'userNarration'];
  function htmlColorSet(value) {
    if (!value || typeof value !== 'object') return null;
    const out = {};
    for (const key of HTML_COLOR_KEYS) {
      if (typeof value[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(value[key])) return null;
      out[key] = value[key].toLowerCase();
    }
    return out;
  }
  function colorLuminance(hex) {
    const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function customColorCss(value) {
    const c = htmlColorSet(value);
    if (!c) return '';
    const mix = (key, amount) => `color-mix(in srgb,var(--wih-${key}) ${amount}%,var(--wih-background))`;
    return `
    :root{color-scheme:${colorLuminance(c.background) < 0.18 ? 'dark' : 'light'};${HTML_COLOR_KEYS.map(key => '--wih-' + key + ':' + c[key]).join(';')};
      --paper:var(--wih-background);--ink:var(--wih-dialogue);--muted:${mix('dialogue', 62)};--border:${mix('dialogue', 22)};
      --user:${mix('user', 12)};--other:${mix('dialogue', 7)};--link:var(--wih-narration)}
    .assistant .msg-content{color:var(--wih-dialogue)}.assistant .msg-content em{color:var(--wih-narration)}
    .user .msg-content{color:var(--wih-user)}.user .msg-content em{color:var(--wih-userNarration)}`;
  }
  const WIDGET_CSS = `
    .widgets{display:grid;gap:.6rem;margin-block:.9rem .2rem}
    .widget{max-inline-size:100%;overflow-x:auto;font-family:system-ui,sans-serif;line-height:1.4}
    .widget summary::-webkit-details-marker{display:none}
    .widget-jsx{display:block;inline-size:100%;block-size:7.5rem;border:0;background:transparent;color-scheme:dark}
    .widget-props{border-collapse:collapse;font:.85rem/1.45 system-ui,sans-serif}
    .widget-props caption{text-align:start;font-weight:700;color:var(--muted)}
    .widget-props th,.widget-props td{padding:.2rem .5rem;border:1px solid var(--border);text-align:start;vertical-align:top}
    .widget-note{margin-block-start:2rem;color:var(--muted);font-size:.8rem;text-align:center}
    @keyframes flash{50%{opacity:.25}}@keyframes pulse{50%{opacity:.4}}`;

  // opts: { site, widgets, jsx } — jsx = { components: [{name, code}], frame(fallbackHtml), script, scripts }
  // 티팟 JSX 위젯은 sandbox iframe 안에서 React(unpkg)로 그린다. 그래서 그때만 CSP 를 스크립트에 연다.
  // 위젯 iframe 은 같은 출처가 아니라 이 문서를 만질 수 없다. 인터넷이 없으면 iframe 안의 값 표가 보인다.
  // 티팟 말풍선 화자 줄(`<strong>이름</strong>｜`) 앞에 동그란 썸네일. 그림이 없으면 티팟처럼 이름 첫 글자.
  // avatars: Map 이름 → 그림 주소('' = 없음) — teapotChars 가 실제로 바꾼 이름만 들어 있다.
  function withAvatars(html, avatars) {
    if (!avatars?.size) return html;
    return html.replace(/(<p>|<br>\n|<li>)<strong>([^<]{1,200})<\/strong>｜/g, (all, before, shown) => {
      const name = shown.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
      if (!avatars.has(name)) return all;
      const image = transcriptImage(avatars.get(name), '').replace('<img ', '<img class="avatar" ');
      const badge = image || '<span class="avatar" aria-hidden="true">' + escape((Array.from(name.replace(TEAPOT_EMOJI_HEAD, '') || name)[0] || '').toUpperCase()) + '</span>';
      return before + badge + '<strong>' + shown + '</strong>｜';
    });
  }
  function readerHtml(rows, title, matchHUD, characterName = '', lang = 'ko', opts = {}) {
    const safeTitle = escape(title);
    const userName = characterName.trim().slice(0, 80) || tr(lang, 'role.user');
    const showWidgets = opts.widgets !== false;
    const jsx = showWidgets && opts.jsx?.frame && opts.jsx.components?.length ? opts.jsx : null;
    // 저장할 때 미리 그리며 받은 React · 컴파일된 위젯 코드가 있으면 저장본만으로 위젯이 산다(인터넷 · Babel 없이)
    const offline = jsx?.rendered?.offline?.react && Array.isArray(jsx.rendered.offline.lib) ? jsx.rendered.offline : null;
    let usesWidgets = false, usesJsx = false;
    const transcript = rows.map(row => {
      const user = row.role === '유저';
      const name = user ? userName : (row.hudLabel || (Number.isSafeInteger(row.turn) ? '#' + row.turn : ''));
      const heading = name ? '<h2 class="speaker">' + escape(name) + '</h2>' : '';
      const widgets = showWidgets && !user ? widgetsHtml(row.widgets, jsx, userName, title) : '';
      const inline = siteColors(opts.site) ? inlineHtmlParts(row.body) : [{ text: row.body }];
      if (showWidgets && inline.some(part => part.html)) usesWidgets = true;
      // 말풍선 썸네일은 AI 답의 본문에만(유저 말풍선 · 답 속 HTML 카드는 그대로)
      const content = inline.map(part => part.html === undefined ? (user ? transcriptBlocks(part.text, matchHUD, 0, false) : withAvatars(transcriptBlocks(part.text, matchHUD, 0, true), opts.avatars))
        : showWidgets ? '<div class="widget widget-inline">' + fillNames(inlineHtmlMarkup(part.html, part.fenced), userName, title) + '</div>' : '').join('\n');
      if (widgets) usesWidgets = true;
      if (widgets.includes('class="widget-jsx"')) usesJsx = true;
      return '<article class="msg-wrapper ' + (user ? 'user' : 'assistant') + '"><div class="msg-bubble">' + heading +
        '<div class="msg-content">' + content + '</div>' + widgets + '</div></article>';
    }).join('\n');
    const json = value => JSON.stringify(value).replace(/</g, '\\u003c');
    const scripts = usesJsx ? `
  <p class="widget-note">${escape(tr(lang, offline ? 'widget.packed' : 'widget.offline'))}</p>
  ${offline ? `<script type="application/json" id="wih-jsx">${json(offline.lib)}</script>
  <script type="application/json" id="wih-react">${json(offline.react)}</script>`
    : `<script type="application/json" id="wih-jsx">${json(jsx.components.map(c => ({ name: c.name, code: c.code })))}</script>
  ${jsx.scripts || ''}`}
  <script>${jsx.script || ''}</script>` : '';
    const policy = usesJsx
      ? "default-src 'none'; style-src 'unsafe-inline' https:; img-src https: http: data:; font-src https: data:; script-src 'unsafe-inline' 'unsafe-eval'" + (offline ? '' : ' https://unpkg.com') + "; frame-src 'self'; base-uri 'none'; form-action 'none'"
      : "default-src 'none'; style-src 'unsafe-inline'; img-src https: http:; base-uri 'none'; form-action 'none'";
    return `<!doctype html>
<html lang="${escape(tr(lang, 'html.lang'))}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="text-scale" content="scale">
  <meta name="color-scheme" content="light dark">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="${policy}">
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
    .avatar{display:inline-block;inline-size:1.75em;block-size:1.75em;margin:0 .45em 0 0;border-radius:50%;object-fit:cover;vertical-align:middle}
    span.avatar{background:var(--border);color:var(--ink);font:600 .85em/2.06em system-ui,sans-serif;text-align:center}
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
    @media print{fieldset{display:none}.msg-bubble,.code{break-inside:avoid}body{max-inline-size:none}}${siteColorCss(opts.site, opts.colors)}${customColorCss(opts.htmlColors)}${usesWidgets ? WIDGET_CSS : ''}
  </style>
</head>
<body>
  <header><h1>${safeTitle}</h1>
    <fieldset><legend>${escape(tr(lang, 'html.layout'))}</legend>
      <label><input id="view-novel" type="radio" name="layout" checked> ${escape(tr(lang, 'html.novel'))}</label>
      <label><input id="view-chat" type="radio" name="layout"> ${escape(tr(lang, 'html.chat'))}</label>
    </fieldset>
  </header>
  <main>
${transcript}
  </main>${scripts}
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
  function speakerName(name, lang = 'ko') {
    const text = String(name || '').replace(/\s+/g, ' ').trim();
    return MONG_NAME.test(text) && text.split(' ').length <= 2 && !/[.,!?…"'“”‘’()[\]{}<>/\\~]|\d$/.test(text) ? text : tr(lang, 'role.user');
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
      const scene = sceneLine(line);
      if (scene) { out.push('[' + scene + ']'); continue; }
      const spoken = speakerLine(line, null);
      if (spoken !== null) {
        const closed = repair?.inline ? closeSpeech(spoken) : spoken;
        const m = /^\*\*([^*\n]+)\*\*｜/.exec(closed);
        const name = m[1].trim();
        out.push((USER_SPEAKER.test(name) ? userName : name) + '｜' + plainStars(closed.slice(m[0].length), false));
        continue;
      }
      line = plainStars(line, starStyle);
      if (user && /^\s*["“「『]/.test(line)) line = userName + '｜' + line.trimStart();
      out.push(line);
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
  }

  function readerText(rows, matchHUD, repair = REPAIR_DEFAULTS, characterName = '', lang = 'ko') {
    const userName = speakerName(characterName, lang);
    return rows.map(row => mongmongLines(row.body, row.role === '유저', userName, repair, matchHUD))
      .filter(Boolean).join('\n\n') + '\n';
  }

  // opts: { site, widgets, jsx } — readerMarkdown · readerHtml 참고. TXT 는 위젯 · 색을 쓰지 않는다.
  function serialize(rows, format, title, matchHUD, stats, repair, characterName, lang = 'ko', opts = {}) {
    // MD · TXT: 답 속 HTML 덩어리는 본문에서 뺀다. MD 는 그 글을 위젯 접힌 칸으로 답 끝에 남긴다(게시판 같은 것).
    if (format !== 'html' && siteColors(opts?.site)) {
      rows = rows.map(row => {
        const parts = inlineHtmlParts(row.body);
        if (!parts.some(part => part.html)) return row;
        return {
          ...row,
          body: stripInlineHtmlParts(parts),
          ...(format === 'md' && opts.widgets !== false
            ? { widgets: [...(Array.isArray(row.widgets) ? row.widgets : []), ...inlineHtmlWidgetsFromParts(parts)] }
            : {})
        };
      });
    }
    if (format === 'md') return readerMarkdown(rows, title, matchHUD, stats, repair, { ...opts, lang });
    if (format === 'html') return readerHtml(rows, title, matchHUD, characterName, lang, opts);
    return readerText(rows, matchHUD, repair, characterName, lang);
  }

  // 저장 파일 이름: [사이트 약어_]제목_YYYY-MM-DD_HH-mm.확장자 (내 컴퓨터 시각, 분까지).
  //   약어는 책장에서 방 제목을 사이트별로 모아 보이게 붙인다(CR 크랙 · CD 케이브덕 · TP 티팟 · RF 로판AI · PT 플레이툰).
  //   제목에서 파일 이름에 못 쓰는 글자는 _ 로, 65자까지, 끝의 점 · 빈칸은 뗀다(윈도우).
  //   같은 분에 또 저장하면 브라우저가 " (1)" 을 붙인다 — 리더는 /^(.+)_(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})(?: \(\d+\))?\.(md|html|txt)$/ 로 읽는다.
  const SITE_PREFIX = { crack: 'CR', caveduck: 'CD', teapot: 'TP', rofan: 'RF', plaitoon: 'PT' };
  function saveName(title, format, when = new Date(), site = '') {
    const prefix = Object.hasOwn(SITE_PREFIX, site) ? SITE_PREFIX[site] + '_' : '';
    const name = prefix + (String(title).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 65).replace(/[. ]+$/, '') || '_');
    const two = n => String(n).padStart(2, '0');
    const stamp = when.getFullYear() + '-' + two(when.getMonth() + 1) + '-' + two(when.getDate()) + '_' + two(when.getHours()) + '-' + two(when.getMinutes());
    return name + '_' + stamp + '.' + format;
  }

  // 저장 뒤 상태줄. 무엇이 정리됐는지 숫자로 보여야 조용히 틀어지는 일이 없다.
  // 원래 글리프는 기호 대신 말로 적는다 — 전각 ｜ 는 상태줄에서 구분선처럼 보여 숫자가 깨져 읽힌다.
  function summary(count, format, s, lang = 'ko') {
    const t = (key, vars) => tr(lang, key, vars);
    let head = t('sum.saved', { n: count.toLocaleString() });
    if (format !== 'md' || !s) return head;
    if (s.lastTurn != null) head += ' · T' + s.firstTurn + '–T' + s.lastTurn;
    const spoken = glyphKeys.reduce((count, glyph) => count + s[glyph], 0);
    const parts = glyphKeys.filter(glyph => s[glyph]).map(glyph => t('glyph.' + glyph) + ' ' + s[glyph].toLocaleString());
    let detail = spoken ? '\n' + t('sum.lines', { n: spoken.toLocaleString(), parts: parts.join(' · ') }) : '';
    if (s.switches) detail += ' · ' + t('sum.switch', { n: s.switches });
    const repairs = [];
    if (s.sourceMessages > count) repairs.push(t('sum.join', { n: s.sourceMessages - count }));
    if (s.fences) repairs.push(t('sum.fences', { n: s.fences }));
    if (s.repaired) repairs.push(t('sum.inline', { n: s.repaired }));
    if (s.images) repairs.push(t('sum.images', { n: s.images }));
    return head + detail + (repairs.length ? '\n' + t('sum.repair', { parts: repairs.join(' · ') }) : '');
  }

  // ── 플레이툰 ──
  // 대화는 REST API가 아니라 Next.js 서버 액션 getChatRoomMessages 가 RSC(flight) 글로 돌려준다.
  //   0:{"a":"$@1",…}                         답의 뿌리 — 1번 줄을 가리킨다
  //   1:[{id, parts, role, createdAt, …}, …]   메시지 (오래된 것부터)
  //   2:T1aef,<본문>                           긴 글. 길이는 UTF-8 바이트 수(16진)이고 줄바꿈 없이 다음 줄이 붙는다
  // 메시지 본문은 "$2" · "$a" 처럼 줄 번호(16진)로 가리키고, '$'로 시작하는 원래 글은 '$$'로 적힌다.
  const PLAITOON_PAGE = 100;
  function parseFlight(text) {
    const json = {}, texts = {};
    let at = 0;
    while (at < text.length) {
      const colon = text.indexOf(':', at);
      if (colon < 0) break;
      const id = text.slice(at, colon).trim();
      const sized = /^T([0-9a-f]+),/.exec(text.slice(colon + 1, colon + 12));
      if (sized) {
        let bytes = parseInt(sized[1], 16), end = colon + 1 + sized[0].length;
        const begin = end;
        while (bytes > 0 && end < text.length) {
          const code = text.codePointAt(end);
          bytes -= code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
          end += code > 0xffff ? 2 : 1;
        }
        texts[id] = text.slice(begin, end);
        at = end;
      } else {
        let end = text.indexOf('\n', colon);
        if (end < 0) end = text.length;
        try { json[id] = JSON.parse(text.slice(colon + 1, end)); } catch { json[id] = undefined; }
        at = end + 1;
      }
    }
    const resolve = (value, depth) => {
      if (depth > 32) return undefined;
      if (typeof value === 'string') {
        if (value.startsWith('$$')) return value.slice(1);
        const ref = /^\$@?([0-9a-f]+)$/.exec(value);
        if (ref) return ref[1] in texts ? texts[ref[1]] : resolve(json[ref[1]], depth + 1);
        if (value.startsWith('$D')) return value.slice(2);
        return value === '$undefined' ? undefined : value;
      }
      if (Array.isArray(value)) return value.map(item => resolve(item, depth + 1));
      if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolve(item, depth + 1)]));
      }
      return value;
    };
    return resolve(json['0'] && 'a' in json['0'] ? json['0'].a : json['1'], 0);
  }

  // 서버 액션 ID는 배포마다 바뀐다. 방 화면 청크의 createServerReference("<ID>", …, "getChatRoomMessages")에서 찾는다.
  const plaitoonAction = js =>
    /createServerReference\)?\(\s*"([0-9a-f]{32,})"[^"()]*?"getChatRoomMessages"\s*\)/.exec(js)?.[1] ?? null;

  // 본문의 {{image:image14}} = 캐릭터 그림. 방 화면 HTML의 flight에 이름 → 주소가 있다.
  // 캐릭터가 여럿이라 같은 이름이 다른 그림을 가리키면 어느 쪽인지 모르므로 풀지 않는다.
  function plaitoonAssets(page) {
    const pushes = [...page.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)];
    const flight = pushes.length ? pushes.map(m => { try { return JSON.parse(m[1]); } catch { return ''; } }).join('') : page;
    const found = Object.create(null);
    const asset = /"assetName":("(?:[^"\\]|\\.)+"),"activationContext":(null|"(?:[^"\\]|\\.)*"),"assetPath":"(https:\/\/[^"\\\s]+)"/g;
    for (const m of flight.matchAll(asset)) {
      let name, alt;
      try { name = JSON.parse(m[1]); alt = m[2] === 'null' ? '' : JSON.parse(m[2]); } catch { continue; }
      if (!Object.hasOwn(found, name)) found[name] = { url: m[3], alt };
      else if (found[name] && found[name].url !== m[3]) found[name] = null;
    }
    return found;
  }

  // 그림 표시는 그 줄에서 떼어 바로 다음 단락으로 옮긴다. 지문 별표 안(`*…빛났다.{{image:x}}*`)에
  // 그대로 두면 이미지 단락 규칙이 줄을 쪼개면서 *지문*이 깨진다. 주소를 모르면 표시를 그대로 남긴다
  // (내보내기 정리의 이미지 제거가 지운다).
  const IMAGE_TOKEN = /\{\{image:([^}\r\n]+)\}\}/g;
  function plaitoonBody(message, assets = {}) {
    const body = (Array.isArray(message?.parts) ? message.parts : []).map(part =>
      typeof part?.text === 'string' ? part.text
        : typeof part?.url === 'string' && imageDestination(part.url) ? '![](' + part.url + ')' : '').filter(Boolean).join('\n\n');
    if (!body.includes('{{image:')) return body;
    return body.split('\n').map(line => {
      const tokens = [...line.matchAll(IMAGE_TOKEN)];
      if (!tokens.length) return line;
      const text = line.replace(/([ \t]*)\{\{image:[^}\r\n]+\}\}([ \t]*)/g, (all, before, after) => before && after ? ' ' : '').trimEnd();
      const images = tokens.map(token => {
        const key = token[1].trim();
        const found = assets && Object.hasOwn(assets, key) ? assets[key] : null;
        if (!found || !imageDestination(found.url)) return token[0];
        return '![' + (found.alt || token[1]).replace(/[\[\]\r\n]/g, '') + '](' + found.url + ')';
      });
      return [text, ...images].filter(part => part.trim()).join('\n\n');
    }).join('\n');
  }

  // 한 페이지(오래된 것부터)를 크랙 응답 꼴(최신 먼저 · 다음 커서)로 바꾼다. 그래야 수집 · 범위 · 복구를 그대로 쓴다.
  // 다음 페이지는 '이 메시지보다 오래된 것' — 이 페이지에서 가장 오래된 메시지 ID가 커서다.
  function plaitoonRows(list, assets, limit = PLAITOON_PAGE) {
    return {
      messages: list.slice().reverse().map(m => ({ _id: m?.id, role: m?.role, content: plaitoonBody(m, assets) })),
      nextCursor: list.length >= limit ? list[0]?.id ?? null : null
    };
  }

  // ── 티팟 ──
  // REST API(api.teapotchat.com). 메시지 하나가 한 턴이다: 유저 입력 user_chat + 고른 답 selected_response.
  //   GET /v1/chat/chats/<방>/messages?limit=N&before_index=K → { messages: [오래된 것부터], next_before_index }
  // next_before_index 는 이 페이지에서 가장 작은 index, 더 없으면 null. 첫 인사말은 메시지가 아니라
  // 방 정보(GET /v1/chat/chats/<방>)의 start_setting.start_message 에 있다.
  // 본문 표시: {{img::주소}} = 그림, <br> = 줄바꿈, <StatusBar … /> 같은 대문자 태그 = 제작자 상태창(위젯).
  // 위젯 태그는 본문에서 빼고 메시지의 widgets 로 따로 붙인다(teapotWidgets — HTML 은 JSX 를 되살리고, MD 는 네 칸 표).
  const TEAPOT_PAGE = 100;
  const TEAPOT_IMAGE = /\{\{img::([^}\s]+)\}\}/g;

  // 그림은 그 줄에서 떼어 바로 다음 단락으로 옮기고 앞뒤를 빈 줄로 띄운다(플레이툰과 같은 까닭 —
  // *지문* 안에 두거나 글과 한 단락에 두면 깨진다). 주소가 http(s)가 아니면 표시를 그대로 남긴다.
  // 위젯 태그(teapotSplit 이 찾은 것)는 지우고 그 자리를 단락 경계로 둔다. `"대사"<br>` 바로 뒤 줄바꿈은 <br>과 같은 한 번의 줄바꿈이다.
  // ctx: { names: 방에 등록된 위젯 이름 Set } — 없으면 대문자로 시작하는 스스로 닫는 태그를 위젯으로 본다(예전과 같다).
  const TEAPOT_SLOT = '\u0001';
  const TEAPOT_IMAGE_OR_SLOT = new RegExp('([ \\t]*)(?:' + TEAPOT_IMAGE.source + '|' + TEAPOT_SLOT + ')([ \\t]*)', 'g');
  function teapotBody(text, ctx, splitParts) {
    const body = teapotBodyCore(text, ctx, splitParts);
    return body.includes('{{char::') ? teapotChars(body, ctx) : body;
  }
  // 캐릭터 말풍선 {{char::이름|대사}}: 티팟 화면은 썸네일 · 이름 · 대사. 발췌는 그 자리를 `이름｜대사` 화자 줄 한 단락으로 바꾼다
  // (MD · TXT 는 화자 줄 그대로, HTML 은 이름 앞에 썸네일). 이름은 캐릭터 목록의 표시 이름(앞 이모지 · 대소문자 무시로 찾음), _ 는 빈칸.
  // 쓴 이름과 그림은 ctx.speakers(Map 이름 → 그림 주소 또는 '')에 모은다.
  const TEAPOT_CHAR = /\{\{char::([\s\S]*?)\}\}/g;
  const TEAPOT_EMOJI_HEAD = /^(?:[\p{Extended_Pictographic}\p{Emoji_Modifier}\s]|\u200d|\ufe0f)+/u;
  function teapotCastKey(name) {
    const s = String(name ?? '').trim();
    return (s.replace(TEAPOT_EMOJI_HEAD, '') || s).replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function teapotChars(text, ctx = {}) {
    const SPLIT = '\u0000';
    const out = text.replace(TEAPOT_CHAR, (all, inner) => {
      const [head, ...rest] = inner.split('|');
      const key = teapotCastKey(head);
      const known = key && typeof ctx.cast?.get === 'function' ? ctx.cast.get(key) : null;
      // 이름 속 * ` ~ = 는 굵게 · 기울임으로 읽혀 화자 줄이 깨지니 뺀다
      const name = String(known?.name || head || '').trim().replace(/_/g, ' ').replace(/[\r\n｜]+/g, ' ').replace(/[*`~=]/g, '').replace(/\s+/g, ' ').trim();
      const line = rest.join('|').trim().replace(/^```\w*\n?|\n?```$/g, '').replace(/[ \t]*\n[ \t\n]*/g, ' ').trim();
      if (!name) return line ? SPLIT + line + SPLIT : '';
      if (typeof ctx.speakers?.set === 'function' && !ctx.speakers.get(name)) ctx.speakers.set(name, known?.image && imageDestination(known.image) ? known.image : '');
      return SPLIT + '**' + name + '**｜' + line + SPLIT;
    });
    return out.replace(/[ \t]*\u0000[ \t]*/g, SPLIT).replace(/\n*(?:\u0000\n*)+/g, '\n\n').replace(/^\n\n/, '').replace(/\n\n$/, '');
  }
  function teapotBodyCore(text, ctx, splitParts) {
    if (typeof text !== 'string') return '';
    let body = text.replace(/\u0001/g, '');
    if (Array.isArray(splitParts)) body = splitParts.map(part => part.kind === 'text' ? part.value : TEAPOT_SLOT).join('');
    else if (/<[A-Za-z_]|\{\{jsx::/.test(body)) body = teapotSplit(body, ctx).map(part => part.kind === 'text' ? part.value : TEAPOT_SLOT).join('');
    body = body.replace(/<br\s*\/?>[ \t]*(?:\r?\n)?/gi, '\n');
    if (!body.includes('{{img::') && !body.includes(TEAPOT_SLOT)) return body;
    const SPLIT = '\u0000';
    let moved = false;
    const marked = body.split('\n').map(line => {
      const blocks = [];
      const rest = line.replace(TEAPOT_IMAGE_OR_SLOT,
        (all, before, url, after) => {
          if (url && !imageDestination(url)) return all;
          blocks.push(url ? '![](' + url + ')' : '');
          return before && after ? ' ' : '';
        }).trimEnd();
      if (!blocks.length) return line;
      moved = true;
      return (rest.trim() ? rest : '') + blocks.map(block => SPLIT + block + SPLIT).join('');
    }).join('\n');
    if (!moved) return body;
    // 표시 자리 = 단락 경계. 원래 있던 빈 줄과 겹치면 하나로 합친다.
    return marked.replace(/\n*\u0000+\n*/g, '\n\n').replace(/^\n\n/, '').replace(/\n\n$/, '');
  }

  // 이름 자리: 티팟 화면처럼 {user} · {{user}} 는 페르소나 이름, {char} · {{char}} 는 캐릭터 이름으로. 이름을 모르면 그대로 둔다.
  function teapotNames(text, user, char) {
    if (typeof text !== 'string') return text;
    let out = text;
    if (typeof user === 'string' && user.trim()) out = out.replace(/\{\{\s*user\s*\}\}|\{user\}/gi, () => user.trim());
    if (typeof char === 'string' && char.trim()) out = out.replace(/\{\{\s*char\s*\}\}|\{char\}/gi, () => char.trim());
    return out;
  }
  // 명령어: 입력창의 /이름 은 `⟦cmd:이름⟧\n숨은 지시문\n⟦/cmd⟧\n나머지` 로 저장된다. 화면은 `/이름 나머지` 만 보여 준다(지시문은 숨김).
  const TEAPOT_COMMAND = /^⟦cmd:([가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9_-]{1,10})⟧\n([\s\S]*?)\n⟦\/cmd⟧(?:\n([\s\S]*))?$/;
  // 다른 꼴(앞에 글이 있거나 줄바꿈이 다른 것)도 제목만 남긴다: ⟦cmd:이름⟧…⟦/cmd⟧ → `/이름`, 닫는 표시가 없으면 그 뒤 지시문까지 뺀다.
  const TEAPOT_COMMAND_ANY = /⟦cmd:([^⟧\n]{1,20})⟧(?:[\s\S]*?⟦\/cmd⟧|[\s\S]*$)/g;
  function teapotCommand(text) {
    if (typeof text !== 'string' || !text.includes('⟦cmd:')) return text;
    const plain = text.replace(/\r\n?/g, '\n');
    const m = TEAPOT_COMMAND.exec(plain);
    if (m && !(m[3] ?? '').includes('⟦cmd:')) {
      const rest = m[3] ?? '';
      return rest ? '/' + m[1] + ' ' + rest : '/' + m[1];
    }
    // 명령어 자리만 표시해 두고, 그 자리 앞뒤의 빈칸 · 줄바꿈만 빈칸 하나로 합친다(본문의 다른 줄바꿈 · / 는 그대로).
    const MARK = '\u0002';
    return plain.replace(/\u0002/g, '').replace(TEAPOT_COMMAND_ANY, (all, name) => MARK + '/' + name.trim() + MARK)
      .replace(/\s*((?:\u0002\/[^\u0002]*\u0002\s*)+)/g, (all, run, at, whole) =>
        (at > 0 ? ' ' : '') + run.split(MARK).filter(part => part.startsWith('/')).join(' ') + (at + all.length < whole.length ? ' ' : '')).trim();
  }

  // 한 페이지를 크랙 응답 꼴(최신 먼저 · 다음 커서)로 바꾼다. 턴 하나 = 유저 메시지 + AI 메시지 두 줄이고,
  // 둘 다 groupId 가 그 턴 ID라 화면 말풍선(data-message-id)과 이어진다. 마지막 페이지엔 인사말을 붙인다.
  // ctx: { names: 위젯 이름 Set, user: 페르소나 이름, cast: 캐릭터 목록 Map, speakers: 쓴 말풍선 이름 Map }
  function teapotRows(page, meta, ctx = {}) {
    const rows = [];
    const fill = text => teapotNames(text, ctx.user, meta?.oc_name);
    for (const m of Array.isArray(page?.messages) ? page.messages : []) {
      if (!m?.id || m.is_deleted) continue;
      const answer = fill((m.selected_response ?? m.selected_original_response)?.response);
      if (typeof m.user_chat === 'string' && m.user_chat.trim()) {
        rows.push({ _id: m.id + ':user', groupId: m.id, role: 'user', content: teapotBody(fill(teapotCommand(m.user_chat)), ctx) });
      }
      if (typeof answer === 'string') {
        const clean = answer.replace(/\u0001/g, '');
        const parts = /<[A-Za-z_]|\{\{jsx::/.test(clean) ? teapotSplit(clean, ctx) : null;
        rows.push({ _id: m.id, groupId: m.id, role: 'assistant', content: teapotBody(clean, ctx, parts), widgets: parts ? teapotWidgets(clean, ctx, parts) : [] });
      }
    }
    const next = page?.next_before_index;
    const last = next === null || next === undefined;
    const greeting = fill(meta?.start_setting?.start_message);
    if (last && typeof greeting === 'string' && greeting.trim()) {
      const key = 'start-' + meta.oc_id + '-' + (meta.start_setting_idx ?? 0);
      const clean = greeting.replace(/\u0001/g, '');
      const parts = /<[A-Za-z_]|\{\{jsx::/.test(clean) ? teapotSplit(clean, ctx) : null;
      rows.unshift({ _id: key, groupId: key, role: 'assistant', content: teapotBody(clean, ctx, parts), widgets: parts ? teapotWidgets(clean, ctx, parts) : [] });
    }
    return { messages: rows.reverse(), nextCursor: last ? null : String(next) };
  }

  // ── 케이브덕 ──
  // 같은 사이트 API(로그인 쿠키). 대화 하나(chat)가 한 턴이다: 유저 입력 query + 고른 답 answer, 둘 다 언어별 글.
  //   GET /api/chat/sessions/<방>/chats?page_size=N[&chat_id=<커서>] → { chats: [최신 먼저], has_next }
  // 커서는 이 페이지에서 가장 오래된 chat id, has_next 면 더 오래된 것이 있다. page_size 는 100까지 된다.
  // 첫 대화(greeting)는 인사말이고 query 는 자리 채움('...')이라 유저 메시지로 넣지 않는다.
  // 표정 그림(media)은 답 맨 앞 그림 단락으로 둔다. 제작자 상태창 · 플레이어 위젯(템플릿 + 값)은 본문에 넣지 않고
  // 메시지의 widgets 로 따로 붙인다(caveduckWidgets — HTML 은 그대로 그리고, MD 는 네 칸 표).
  const CAVEDUCK_PAGE = 100;
  function caveduckText(value, langs) {
    if (typeof value === 'string') return value;
    if (!value || typeof value !== 'object') return '';
    for (const lang of langs) if (typeof value[lang] === 'string' && value[lang].trim()) return value[lang];
    return Object.values(value).find(text => typeof text === 'string' && text.trim()) || '';
  }
  function caveduckRows(page) {
    const rows = [];
    const chats = Array.isArray(page?.chats) ? page.chats : [];
    for (const chat of chats) {
      const data = chat?.content?.data;
      if (chat?.id === null || chat?.id === undefined || !data || typeof data !== 'object') continue;
      const key = String(chat.id);
      const langs = [data.user_lang, data.lang_llm_out, data.lang_llm_in, 'ko'].filter(Boolean);
      const parts = [];
      const files = Array.isArray(data.media?.files) ? data.media.files : [];
      const picture = files.find(file => file?.name === 'standard') ?? files[0];
      if (picture && typeof picture.url === 'string' && imageDestination(picture.url)) {
        parts.push('![' + String(data.imageName ?? '').replace(/[\[\]\r\n]/g, '') + '](' + picture.url + ')');
      }
      const answer = caveduckText(data.answer, langs);
      if (answer.trim()) parts.push(answer);
      if (parts.length) rows.push({ _id: key, groupId: key, role: 'assistant', content: parts.join('\n\n'), widgets: caveduckWidgets(data) });
      const query = data.greeting ? '' : caveduckText(data.query, langs);
      if (query.trim()) rows.push({ _id: key + ':user', groupId: key, role: 'user', content: query });
    }
    const oldest = chats.at(-1)?.id;
    return { messages: rows, nextCursor: page?.has_next && oldest !== null && oldest !== undefined ? String(oldest) : null };
  }

  // ── 로판AI ──
  // 같은 사이트 API(로그인 쿠키). 기록 하나(log)가 한 턴이다: 유저 입력 user_chat + 답 bot_chat.
  //   POST /api/chat/GetChatLogs { chatId, beforeTimestamp, limit } → [오래된 것 먼저] (없으면 null)
  // 커서는 이 페이지에서 가장 오래된 기록의 created, 페이지가 limit 보다 적으면 끝이다.
  // 인사말 · 캐릭터 이름 · 표정 그림은 방 화면 HTML의 __NEXT_DATA__ 에 있다. 글의 {{user}} · {{char}} 는 이름으로 바꾼다.
  // 표정(emotion)은 그림 ID다. 그림을 찾으면 답 맨 앞 그림 단락으로 둔다.
  const ROFAN_PAGE = 100;
  function rofanSetup(page) {
    const data = String(page ?? '').match(/<script\b[^>]*\bid="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    let props = null;
    try { props = JSON.parse(data ?? 'null')?.props?.pageProps; } catch {}
    const chat = props?.oriChatData && typeof props.oriChatData === 'object' ? props.oriChatData : {};
    const text = value => typeof value === 'string' ? value : '';
    const assets = new Map();
    for (const asset of Array.isArray(props?.botAssets) ? props.botAssets : []) {
      if (asset?.asset_id !== null && asset?.asset_id !== undefined && typeof asset.image === 'string') {
        assets.set(String(asset.asset_id), { image: asset.image, name: text(asset.emotion) });
      }
    }
    return { char: text(chat.char), user: text(chat.user), greeting: text(chat.first_message), assets };
  }
  const rofanFill = (value, setup) => (typeof value === 'string' ? value : '')
    .replace(/\{\{\s*(user|char)\s*\}\}/gi, (whole, who) => setup?.[who.toLowerCase()]?.trim() ? setup[who.toLowerCase()] : whole);
  function rofanRows(logs, setup) {
    const list = (Array.isArray(logs) ? logs : []).filter(log => log && log.log_id !== null && log.log_id !== undefined)
      .sort((a, b) => String(a.created ?? '').localeCompare(String(b.created ?? '')));
    const last = (Array.isArray(logs) ? logs.length : 0) < ROFAN_PAGE;
    const rows = [];
    if (last && setup?.greeting?.trim()) rows.push({ _id: 'greeting', groupId: 'greeting', role: 'assistant', content: rofanFill(setup.greeting, setup) });
    for (const log of list) {
      const key = String(log.log_id);
      const user = rofanFill(log.user_chat, setup);
      if (user.trim()) rows.push({ _id: key + ':user', groupId: key, role: 'user', content: user });
      const parts = [];
      const picture = setup?.assets?.get?.(String(log.emotion));
      if (picture && imageDestination(picture.image)) parts.push('![' + picture.name.replace(/[\[\]\r\n]/g, '') + '](' + picture.image + ')');
      const answer = rofanFill(log.bot_chat, setup);
      if (answer.trim()) parts.push(answer);
      if (parts.length) rows.push({ _id: key, groupId: key, role: 'assistant', content: parts.join('\n\n') });
    }
    const oldest = list[0]?.created;
    return { messages: rows.reverse(), nextCursor: last || !oldest ? null : String(oldest) };
  }

  // ── 대화 위젯 · 사이트 글씨 색 (티팟 · 케이브덕 · 로판AI) ──
  // 위젯은 메시지(AI)의 widgets 에 붙어 온다: { kind, name, fields, html?, tag?, props? }
  //   kind 'html' = 이미 채운 HTML(케이브덕 템플릿), 'jsx' = 티팟 JSX 태그(코드는 방 단위로 따로),
  //   'state' = 그림 없이 값만(케이브덕 environment_state).
  // MD 에는 턴 · 일시 · 날씨 · 장소 네 칸만 표로 넣는다. 값이 있는 칸만 넣는다.
  // HTML 에는 위젯을 화면처럼 그린다. '위젯 빼기'를 켜면 둘 다 넣지 않는다.
  // 글씨 색은 세 화면(어두운 테마)에서 잰 값이다. 세 곳 모두 원문의 *별표* = 지문, 나머지 = 대사.
  const SITE_COLORS = {
    teapot: { dialogue: '#d4d4af', narration: '#ffffffcc', user: '#d4d4af', userNarration: '#ffffffcc', italic: false,
      light: { dialogue: '#7a6400', narration: '#52525b', user: '#7a6400', userNarration: '#52525b' } },
    caveduck: { dialogue: '#fdc700', narration: '#d1d5db', user: '#efa8ed', userNarration: '#d1d5db', italic: true,
      light: { dialogue: '#a16207', narration: '#4b5563', user: '#a21caf', userNarration: '#4b5563' } },
    rofan: { dialogue: '#ffffff', narration: '#ffc200', user: '#818cf8', userNarration: '#a3a3a3', italic: true,
      light: { dialogue: '#292728', narration: '#b45309', user: '#4f46e5', userNarration: '#737373' } }
  };
  // 화면에서 읽은 그 사람의 색(#rrggbb 또는 #rrggbbaa)이 있으면 그것, 없는 칸은 위의 기본값.
  // 밝은 화면 색은 읽은 색을 같은 색 계열로 진하게 만든다(읽은 칸이 없으면 기본 밝은 색).
  const COLOR_KEYS = ['dialogue', 'narration', 'user', 'userNarration'];
  const HEX_COLOR = /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i;
  function shadeColor(hex, most = 0.34) {
    if (!HEX_COLOR.test(hex)) return '';
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (max !== min) h = max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4;
    const L = Math.min(l, most), C = (1 - Math.abs(2 * L - 1)) * s, X = C * (1 - Math.abs(((h % 6) + 6) % 6 % 2 - 1)), m = L - C / 2;
    const [R, G, B] = [[C, X, 0], [X, C, 0], [0, C, X], [0, X, C], [X, 0, C], [C, 0, X]][Math.floor(((h % 6) + 6) % 6)];
    return '#' + [R, G, B].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
  }
  function siteColors(site, live) {
    if (!Object.hasOwn(SITE_COLORS, site)) return null;
    const base = SITE_COLORS[site], read = {};
    for (const key of COLOR_KEYS) if (typeof live?.[key] === 'string' && HEX_COLOR.test(live[key])) read[key] = live[key].toLowerCase();
    if (!Object.keys(read).length) return base;
    const light = { ...base.light };
    for (const key of Object.keys(read)) light[key] = shadeColor(read[key]);
    return { ...base, ...read, light, live: read };
  }

  // 위젯 값 이름 → 네 칸. 이름은 위젯마다 달라서 같은 뜻을 묶는다(대소문자 · 공백 · _ · - 무시).
  // 장소 쪽 영어 이름은 loca 로 시작하는 낱말 하나로 받는다.
  const WIDGET_KEYS = [
    ['turn', /^(?:turn(?:number|no|num|count)?|턴|턴수|회차)$/],
    ['when', /^(?:datetime|일시)$/],
    ['date', /^(?:(?:current)?date|날짜|일자)$/],
    ['day', /^(?:dayofweek|weekday|요일)$/],
    ['time', /^(?:(?:current)?time|시간|시각)$/],
    ['weather', /^(?:weather|날씨)$/],
    ['place', /^(?:loca[a-z]*|place|위치|장소|현재위치)$/]
  ];
  const EMPTY_VALUE = /^[\s\-–—─·.]*$/;
  function widgetFields(values) {
    const found = {};
    if (!values || typeof values !== 'object') return {};
    for (const [name, raw] of Object.entries(values)) {
      if (typeof raw !== 'string' && typeof raw !== 'number') continue;
      const value = String(raw).replace(/\s+/g, ' ').trim();
      if (EMPTY_VALUE.test(value)) continue;
      const key = WIDGET_KEYS.find(([, test]) => test.test(name.toLowerCase().replace(/[\s_-]/g, '')))?.[0];
      if (key && !Object.hasOwn(found, key)) found[key] = value;
    }
    const when = found.when || [found.date, found.day, found.time].filter(Boolean).join(' ');
    const out = {};
    if (found.turn) out.turn = found.turn;
    if (when) out.when = when;
    if (found.weather) out.weather = found.weather;
    if (found.place) out.place = found.place;
    return out;
  }
  // 한 메시지의 위젯 여럿에서 칸마다 먼저 나온 값을 쓴다.
  function mergedFields(widgets) {
    const out = {};
    for (const widget of Array.isArray(widgets) ? widgets : []) {
      for (const [key, value] of Object.entries(widget?.fields || {})) if (!Object.hasOwn(out, key) && value) out[key] = value;
    }
    return out;
  }
  const WIDGET_ROWS = ['turn', 'when', 'weather', 'place'];
  function widgetTable(widgets, lang = 'ko') {
    const fields = mergedFields(widgets);
    const cell = value => String(value).replace(/\\/g, '\\\\').replace(/\|/g, '\\|');
    const rows = WIDGET_ROWS.filter(key => fields[key]).map(key => '| ' + tr(lang, 'widget.' + key) + ' | ' + cell(fields[key]) + ' |');
    return rows.length ? ['| ' + tr(lang, 'widget.item') + ' | ' + tr(lang, 'widget.value') + ' |', '|---|---|', ...rows].join('\n') : '';
  }

  // 티팟 JSX 태그의 속성 → 값. "글" · '글' · {숫자} · {"글"} 만 읽고 나머지 식은 건너뛴다.
  // ── 티팟 위젯 태그 풀기 ──
  // 티팟 화면의 해석 규칙을 그대로 옮겼다(태그 글을 Babel 로 컴파일하지 않는다 — 값이 사이트와 달라진다):
  //   따옴표 값이 [ { 로 시작하면 JSON(작은따옴표 · 따옴표 없는 키 · 끝 쉼표 · 주석은 너그럽게 고쳐서),
  //   "12" 는 숫자, "true" · "false" 는 참거짓, {식} 은 JSON(안 되면 글자), 따옴표 없는 값도 받는다.
  //   태그는 <이름 … /> · <이름 …>…</이름> · {{jsx::이름|{값}}} 세 꼴. 방에 등록된 이름만 위젯이다.
  const tpScalar = value => /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value === 'true' ? true : value === 'false' ? false : value;
  // 작은따옴표 글 안의 '\'' 와 영어 축약(don't · I'm …)은 닫는 따옴표가 아니다. 건너뛸 글자 수.
  function tpApostrophe(s, i, quote) {
    if (quote !== "'" || s[i] !== "'") return 0;
    if (s.startsWith("'\\''", i)) return 4;
    return /[A-Za-z]/.test(s[i - 1] ?? '') && /^(?:t|m|s|re|ll|ve|d)(?![A-Za-z])/i.test(s.slice(i + 1, i + 4)) ? 1 : 0;
  }
  // 따옴표 글 풀기: 작은따옴표 글의 '\'' 와, 그 따옴표를 막은 \" · \' (태그 끝 찾기도 이것을 건너뛴다)
  const tpUnquote = (s, quote) => (quote === "'" ? s.replace(/'\\''/g, "'") : s).replace(quote === '"' ? /\\"/g : /\\'/g, quote);
  const tpQuoteCloses = (s, i) => /^(?:\s*(?:\/\s*>|>|[A-Za-z_][\w-]*\s*=)|\s*$)/.test(s.slice(i + 1, i + 81));
  const TP_NEXT_ATTR = /\s[A-Za-z_][\w-]*\s*=\s*["'{[]/;
  function tpQuoteEnd(s, start, quote) {
    let i = start + 1;
    while (i < s.length) {
      if (s[i] === '\\') { i += 2; continue; }
      const skip = tpApostrophe(s, i, quote);
      if (skip) { i += skip; continue; }
      if (s[i] === quote) return i;
      i++;
    }
    return s.length - 1;
  }
  function tpBracketEnd(s, start) {
    const open = s[start], close = open === '[' ? ']' : '}';
    if (open !== '[' && open !== '{') return -1;
    let depth = 0, quote = null;
    for (let i = start; i < s.length; i++) {
      const c = s[i];
      if (quote) {
        if (c === '\\') { i++; continue; }
        const skip = tpApostrophe(s, i, quote);
        if (skip) { i += skip - 1; continue; }
        if (c === quote) quote = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === open) depth++;
      else if (c === close && --depth === 0) return i;
    }
    return -1;
  }
  // 따옴표 글 안쪽 → JSON 글 안쪽: 그 글의 따옴표를 막은 \' 는 풀고, 큰따옴표는 막고, 다른 \x 는 그대로, 날 제어 글자는 \n 꼴로.
  function tpJsonText(body, quote) {
    let out = '';
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (c === '\\' && i + 1 < body.length) {
        const next = body[++i];
        out += next === "'" && quote === "'" ? "'" : '\\' + next;
      } else if (c === '"') out += '\\"';
      else if (c === '\n') out += '\\n';
      else if (c === '\r') out += '\\r';
      else if (c === '\t') out += '\\t';
      else out += c;
    }
    return out;
  }
  // JS 객체 글 → JSON 글 (작은따옴표 · 따옴표 없는 키 · 끝 쉼표 · 주석)
  function tpLooseJson(s) {
    let out = '', lastNonWs = '', i = 0;
    const n = s.length;
    while (i < n) {
      const c = s[i];
      if (c === '"' || c === "'") {   // 글 안의 날 줄바꿈 · 탭은 JSON 이 못 읽어 \n 으로, 작은따옴표 글은 큰따옴표 글로
        const end = tpQuoteEnd(s, i, c);
        out += '"' + tpJsonText(c === "'" ? s.slice(i + 1, end).replace(/'\\''/g, "'") : s.slice(i + 1, end), c) + '"';
        lastNonWs = '"';
        i = end + 1; continue;
      }
      if (c === '/' && s[i + 1] === '/') { const end = s.indexOf('\n', i); i = end === -1 ? n : end; continue; }
      if (c === '/' && s[i + 1] === '*') { const end = s.indexOf('*/', i + 2); i = end === -1 ? n : end + 2; continue; }
      if (c === ',') {   // 끝 쉼표: 뒤의 빈칸 · 주석을 건너뛰고 } ] 면 뺀다
        let j = i + 1;
        for (;;) {
          while (j < n && /\s/.test(s[j])) j++;
          if (s.startsWith('//', j)) { const end = s.indexOf('\n', j); j = end === -1 ? n : end; continue; }
          if (s.startsWith('/*', j)) { const end = s.indexOf('*/', j + 2); j = end === -1 ? n : end + 2; continue; }
          break;
        }
        if (s[j] !== '}' && s[j] !== ']') { out += ','; lastNonWs = ','; }
        i++; continue;
      }
      if (/[A-Za-z_$]/.test(c)) {
        let j = i;
        while (j < n && /[\w$]/.test(s[j])) j++;
        const word = s.slice(i, j);
        let k = j;
        while (k < n && /\s/.test(s[k])) k++;
        const quoted = s[k] === ':' && (lastNonWs === '{' || lastNonWs === ',' || lastNonWs === '') && !/^(?:true|false|null)$/.test(word);
        out += quoted ? '"' + word + '"' : word;
        lastNonWs = quoted ? '"' : word[word.length - 1];
        i = j; continue;
      }
      out += c;
      if (!/\s/.test(c)) lastNonWs = c;
      i++;
    }
    return out;
  }
  const TP_ENTITY = /&(?:quot|apos|amp|lt|gt|#\d+|#x[0-9a-f]+);/i;
  const tpCodePoint = (n, raw) => { try { return String.fromCodePoint(n); } catch { return raw; } };
  function tpValue(text) {
    const s = String(text).trim();
    if (s === '') return '';
    try { return JSON.parse(s); } catch {}
    try { return JSON.parse(tpLooseJson(s)); } catch {}
    if (TP_ENTITY.test(s)) {
      const plain = s.replace(/&quot;/gi, '"').replace(/&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
        .replace(/&#(\d+);/g, (all, d) => tpCodePoint(Number(d), all)).replace(/&#x([0-9a-f]+);/gi, (all, h) => tpCodePoint(parseInt(h, 16), all))
        .replace(/&amp;/gi, '&').trim();
      if (plain.startsWith('[') || plain.startsWith('{')) {
        try { return JSON.parse(plain); } catch {}
        try { return JSON.parse(tpLooseJson(plain)); } catch {}
      }
    }
    return tpScalar(s);
  }
  // 따옴표 안이 [ … ] · { … } 인 값
  function tpQuotedObject(s, at, quote) {
    let open = at + 1;
    while (open < s.length && /\s/.test(s[open])) open++;   // ' [{…}]' 처럼 앞에 빈칸이 있어도
    if (s[open] !== '{' && s[open] !== '[') return null;
    const end = tpBracketEnd(s, open);
    if (end !== -1) {
      let k = end + 1;
      while (k < s.length && /\s/.test(s[k])) k++;
      if (s[k] === quote) {
        const value = tpValue(tpUnquote(s.slice(open, end + 1), quote));
        if (value !== null && typeof value === 'object') return { value, next: k + 1 };
      }
    }
    const close = tpQuoteEnd(s, at, quote);
    const value = tpValue(tpUnquote(s.slice(at + 1, close), quote));
    return value !== null && typeof value === 'object' ? { value, next: close + 1 } : null;
  }
  // 따옴표 글의 끝: 닫는 따옴표 뒤가 태그 끝 · 다음 속성일 때까지(글 안에 같은 따옴표가 있어도)
  function tpStringEnd(s, at, quote) {
    const first = tpQuoteEnd(s, at, quote);
    if (first >= s.length - 1 || tpQuoteCloses(s, first)) return first;
    for (let i = first + 1; i < s.length; i++) {
      if (s[i] === '\\') { i++; continue; }
      if (s[i] === quote && tpQuoteCloses(s, i)) return TP_NEXT_ATTR.test(s.slice(first + 1, i)) ? first : i;
    }
    return first;
  }
  function tpExpression(inner) {
    const value = tpValue(inner);
    if (typeof value !== 'string') return value;
    const s = inner.trim();
    if (s && !s.startsWith('{') && s.includes(':')) {
      const object = tpValue('{' + s + '}');
      if (object !== null && typeof object === 'object') return object;
    }
    return value;
  }
  const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  function tpProps(s) {
    const props = {}, attr = /([A-Za-z_][\w-]*)\s*=\s*/g;
    // 값 없는 속성(<Card compact />)은 참. 속성 사이 빈 곳의 낱말만 본다(태그 이름은 뺀다).
    const bare = gap => { for (const w of gap.matchAll(/(?:^|\s)([A-Za-z_][\w-]*)(?=\s|\/|>|$)/g)) if (!UNSAFE_KEYS.has(w[1]) && !Object.hasOwn(props, w[1])) props[w[1]] = true; };
    const put = (key, val) => { if (!UNSAFE_KEYS.has(key)) props[key] = val; };
    let m, from = /^\s*<\s*[A-Za-z_]\w*/.exec(s)?.[0].length ?? 0;
    while ((m = attr.exec(s)) !== null) {
      if (m.index < from) continue;
      bare(s.slice(from, m.index));
      const key = m[1], at = attr.lastIndex, c = s[at];
      if (c === '"' || c === "'") {
        const object = tpQuotedObject(s, at, c);
        if (object) { put(key, object.value); attr.lastIndex = from = object.next; continue; }
        const end = tpStringEnd(s, at, c);
        put(key, tpScalar(tpUnquote(s.slice(at + 1, end), c)));
        attr.lastIndex = end + 1;
      } else if (c === '{' || c === '[') {
        const end = tpBracketEnd(s, at);
        if (end === -1) break;
        put(key, c === '{' ? tpExpression(s.slice(at + 1, end)) : tpValue(s.slice(at, end + 1)));
        attr.lastIndex = end + 1;
      } else if (c !== undefined && !/\s/.test(c) && c !== '>' && c !== '/') {
        let end = at;
        while (end < s.length && !/\s/.test(s[end]) && s[end] !== '>' && !(s[end] === '/' && s[end + 1] === '>')) end++;
        put(key, tpScalar(s.slice(at, end)));
        attr.lastIndex = end;
      }
      from = attr.lastIndex;
    }
    bare(s.slice(from).replace(/\/?\s*>[\s\S]*$/, ''));
    return props;
  }
  // 태그 하나 → { name, props }. `<이름 …>` 또는 jsx:: 안의 `이름|{값}`
  function tpTag(source) {
    const s = String(source ?? '').trim();
    if (s.startsWith('<')) {
      const m = /^<\s*([A-Za-z_]\w*)/.exec(s);
      return m ? { name: m[1], props: tpProps(s) } : null;
    }
    const bar = s.indexOf('|');
    const name = (bar === -1 ? s : s.slice(0, bar)).trim();
    if (!/^[A-Za-z_]\w*$/.test(name)) return null;
    const rest = bar === -1 ? '' : s.slice(bar + 1).trim();
    const value = rest ? tpValue(rest) : null;
    return { name, props: value && typeof value === 'object' && !Array.isArray(value) ? value : {} };
  }
  // 여는 태그의 끝 '>' (따옴표 · 중괄호 안의 '>' 는 건너뛴다)
  function tpTagEnd(s, start) {
    const scan = (braces, strict = false) => {
      let i = start + 1, quote = null, depth = 0;
      while (i < s.length) {
        const c = s[i];
        if (quote) {
          if (c === '\\') { i += 2; continue; }
          const skip = tpApostrophe(s, i, quote);
          if (skip) { i += skip; continue; }
          if (c === quote && !(strict && depth === 0 && !tpQuoteCloses(s, i))) quote = null;
        } else if (c === '"' || c === "'") quote = c;
        else if (braces && c === '{') depth++;
        else if (braces && c === '}') { if (depth > 0) depth--; }
        else if (c === '>' && depth === 0) {
          let k = i - 1;
          while (k > start && /\s/.test(s[k])) k--;
          return { tagEnd: i, selfClosing: s[k] === '/' };
        }
        i++;
      }
      return { tagEnd: -1, selfClosing: false };
    };
    const first = scan(true);
    if (first.tagEnd !== -1) return first;
    const strict = scan(true, true);
    return strict.tagEnd !== -1 ? strict : scan(false);
  }
  // 글을 [{ kind: 'text', value } | { kind: 'jsx', inner }] 로 나눈다. 이름을 모르면 대문자로 시작하는 스스로 닫는 태그만 위젯으로.
  const NO_NAMES = new Set();
  const CLOSE_JSX_TAG = new Map();
  function teapotSplit(text, ctx) {
    const names = typeof ctx?.names?.has === 'function' && ctx.names.size ? ctx.names : NO_NAMES;
    const guess = !names.size;
    const parts = [];
    let i = 0, from = 0;
    const flush = to => { if (to > from) parts.push({ kind: 'text', value: text.slice(from, to) }); };
    while (i < text.length) {
      if (text.startsWith('{{jsx::', i)) {
        let j = i + 7, depth = 0, end = -1, quote = null;
        while (j < text.length) {
          const c = text[j];
          if (quote) {
            if (c === '\\') { j += 2; continue; }
            const skip = tpApostrophe(text, j, quote);
            if (skip) { j += skip; continue; }
            if (c === quote) quote = null;
          } else if (c === '"' || c === "'") quote = c;
          else if (c === '{') depth++;
          else if (c === '}') { if (depth > 0) depth--; else if (text[j + 1] === '}') { end = j; break; } }
          j++;
        }
        // 이름을 알면 등록된 위젯만 뗀다. 모르는 이름의 {{jsx::…}} 은 티팟 화면처럼 글로 남긴다.
        const inner = end === -1 ? '' : text.slice(i + 7, end);
        const known = guess || names.has(inner.split('|')[0].trim());
        if (end !== -1 && known) { flush(i); parts.push({ kind: 'jsx', inner }); i = from = end + 2; continue; }
        if (end !== -1) { i = end + 2; continue; }
      }
      if (text[i] === '<') {
        const m = /^<\s*([A-Za-z_]\w*)/.exec(text.slice(i, i + 80));
        if (m && (names.has(m[1]) || guess && /^[A-Z]/.test(m[1]))) {
          const { tagEnd, selfClosing } = tpTagEnd(text, i);
          if (tagEnd !== -1 && (selfClosing || !guess)) {
            flush(i);
            let next = tagEnd + 1;
            if (!selfClosing) {   // 닫는 태그는 이름이 꼭 맞는 것(</Card> 를 찾다 </CardItem> 에 걸리지 않게). 안쪽 글은 티팟처럼 쓰지 않는다.
              let close = CLOSE_JSX_TAG.get(m[1]);
              if (!close) { close = new RegExp('</\\s*' + m[1] + '\\s*>', 'g'); CLOSE_JSX_TAG.set(m[1], close); }
              close.lastIndex = next;
              const hit = close.exec(text);
              if (hit) next = hit.index + hit[0].length;
            }
            parts.push({ kind: 'jsx', inner: text.slice(i, tagEnd + 1) });
            i = from = next;
            continue;
          }
        }
      }
      i++;
    }
    flush(text.length);
    return parts;
  }
  // 위젯 값 속 {{img::…}}: 글과 섞여 있으면 뺀다(티팟 화면도 안 보여 준다), 값 전체가 그림 하나면 그 주소.
  const TP_IMAGE_IN_VALUE = /\{\{img(?:::|:)\s*([^}]*?)\s*\}\}/g;
  function tpImages(value) {
    if (typeof value === 'string') {
      if (!value.includes('{{img')) return value;
      const rest = value.replace(TP_IMAGE_IN_VALUE, '');
      if (rest.trim()) return rest.replace(/[ \t]{2,}/g, ' ').trim();
      const url = [...value.matchAll(TP_IMAGE_IN_VALUE)][0]?.[1]?.trim() || '';
      return /^https?:\/\//i.test(url) ? url : '';
    }
    if (Array.isArray(value)) return value.map(tpImages);
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) if (!UNSAFE_KEYS.has(k)) out[k] = tpImages(v);
      return out;
    }
    return value;
  }
  function teapotWidgets(text, ctx, splitParts) {
    if (!Array.isArray(splitParts) && (typeof text !== 'string' || !/<[A-Za-z_]|\{\{jsx::/.test(text))) return [];
    const names = typeof ctx?.names?.has === 'function' && ctx.names.size ? ctx.names : NO_NAMES;
    const widgets = [];
    for (const part of Array.isArray(splitParts) ? splitParts : teapotSplit(text, ctx)) {
      if (part.kind !== 'jsx') continue;
      const tag = tpTag(part.inner);
      if (!tag || !(names.has(tag.name) || !names.size && /^[A-Z]/.test(tag.name))) continue;
      const props = tpImages(tag.props);
      widgets.push({ kind: 'jsx', name: tag.name, tag: part.inner, props, fields: widgetFields(props) });
    }
    return widgets;
  }

  // 케이브덕 위젯 템플릿: {{이름}} 자리에 값(또는 txt_ 글)을 넣는다. 값은 글자로만 넣는다(줄바꿈은 <br>).
  function fillTemplate(template, values, labels) {
    const pick = name => {
      for (const source of [values, labels]) {
        if (source && typeof source === 'object' && Object.hasOwn(source, name)) {
          const value = source[name];
          if (typeof value === 'string' || typeof value === 'number') return escape(String(value)).replace(/\r?\n/g, '<br>');
        }
      }
      return /^(user|char)$/i.test(name) ? '{{' + name.toLowerCase() + '}}' : '';   // 유저 · 캐릭터 이름은 저장할 때 HTML 에서 채운다
    };
    return String(template ?? '').replace(/\{\{\s*([^{}\r\n]+?)\s*\}\}/g, (all, name) => pick(name));
  }
  // 제작자 HTML을 내보내기 파일에 그대로 넣기 전에 거른다.
  // 정규식 대신 한 번 훑는(O(N)) 토크나이저로 읽어 주석 끼워 넣기(<sc<!---->ript>), 슬래시 구분자(<img/onerror=…>),
  // 엔티티 우회(&#106;avascript:), 중첩 태그, 속성 안 '>' 우회와 ReDoS 를 한꺼번에 막는다.
  // allowStyle: 저장본 바깥 문서에선 <style> 을 내용까지 빼고, sandbox iframe 프리렌더(teapotPrerender)에서만 허용한다.
  const VOID_TAGS = new Set(['area', 'br', 'col', 'hr', 'img', 'source', 'track', 'wbr', 'input']);
  const DROP_WHOLE_SET = new Set([
    'script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'noscript', 'noembed', 'noframes', 'template', 'title',
    'textarea', 'xmp', 'plaintext', 'math', 'foreignobject', 'animate', 'set', 'animatemotion',
    'animatetransform', 'mpath', 'handler'
  ]);
  const DROP_TAG_SET = new Set([...DROP_WHOLE_SET, 'link', 'meta', 'base', 'form', 'head', 'html', 'body', 'use', 'image']);
  const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'poster', 'background', 'srcset']);
  const BAD_ATTRS = new Set(['srcdoc', 'formaction', 'action', 'ping', 'dynsrc', 'lowsrc']);
  const SAFE_ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', tab: '\t', newline: '\n' };
  function decodeAttrValue(raw) {
    let s = raw;
    for (let pass = 0; pass < 2; pass++) {
      const next = s.replace(/&(?:#x([0-9a-f]+);?|#(\d+);?|([a-z]+);)/gi, (all, hex, dec, name) => {
        if (hex !== undefined) return tpCodePoint(parseInt(hex, 16), '');
        if (dec !== undefined) return tpCodePoint(Number(dec), '');
        const lower = name.toLowerCase();
        return Object.hasOwn(SAFE_ENTITY, lower) ? SAFE_ENTITY[lower] : all;
      });
      if (next === s) break;
      s = next;
    }
    return s;
  }
  function isSafeAttrUrl(key, rawValue) {
    const unquoted = rawValue.replace(/^["']|["']$/g, '');
    const checkOne = part => {
      const cleaned = decodeAttrValue(part).replace(/[\s\x00-\x1f\x7f]+/g, '').toLowerCase();
      const scheme = /^([a-z][a-z0-9+.-]*):/.exec(cleaned);
      if (!scheme) return true;
      if (scheme[1] === 'http' || scheme[1] === 'https') return true;
      if (key === 'href' && scheme[1] === 'mailto') return true;
      if (key === 'src' && /^data:image\/(?:png|jpe?g|gif|webp|avif);/.test(cleaned)) return true;
      return false;
    };
    if (key === 'srcset') return unquoted.split(',').every(item => checkOne(item.trim().split(/\s+/)[0] || ''));
    return checkOne(unquoted);
  }
  function isSafeStyle(rawValue) {
    const cleaned = decodeAttrValue(rawValue.replace(/^["']|["']$/g, '')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/[\x00-\x1f\x7f]+/g, '');
    return !/(?:expression\s*\(|(?:java|vb)script\s*:|-moz-binding\s*:|behavior\s*:)/i.test(cleaned);
  }
  // <style> 안 글은 그대로 옮기되 '<' 는 CSS 이스케이프로 바꾼다. svg · math 안의 <style> 은 브라우저가 글이 아니라 태그로 읽어
  // (<svg><style><img onerror=…>) 거르지 않은 태그가 살아날 수 있다. CSS 에서 '<' 는 글 안에서만 쓰여 \3c 로 같은 뜻이 된다.
  const rawCss = text => text.replace(/</g, '\\3c ');
  function safeWidgetHtml(html, { allowStyle = false } = {}) {
    const s = String(html ?? ''), n = s.length, stack = [];
    let out = '', i = 0, skipUntil = '', rawKeep = '';
    const isWs = c => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';
    const isNameStart = c => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
    const isNameChar = c => isNameStart(c) || (c >= '0' && c <= '9') || c === '_' || c === '-' || c === ':';
    const findCloseTag = (start, tag) => {
      let pos = start;
      while (pos < n) {
        const lt = s.indexOf('</', pos);
        if (lt < 0) return null;
        let k = lt + 2;
        while (k < n && isWs(s[k])) k++;
        const end = k + tag.length;
        if (s.slice(k, end).toLowerCase() === tag && (end >= n || isWs(s[end]) || s[end] === '>' || s[end] === '/')) {
          const gt = s.indexOf('>', end);
          return { start: lt, after: gt < 0 ? n : gt + 1 };
        }
        pos = lt + 2;
      }
      return null;
    };
    while (i < n) {
      if (skipUntil) {
        const hit = findCloseTag(i, skipUntil);
        i = hit ? hit.after : n;
        skipUntil = '';
        continue;
      }
      if (rawKeep) {
        const hit = findCloseTag(i, rawKeep);
        if (hit) {
          out += rawCss(s.slice(i, hit.start)) + '</' + rawKeep + '>';
          const at = stack.lastIndexOf(rawKeep);
          if (at >= 0) stack.length = at;
          i = hit.after;
        } else {
          out += rawCss(s.slice(i));
          i = n;
        }
        rawKeep = '';
        continue;
      }
      const lt = s.indexOf('<', i);
      if (lt < 0) { out += s.slice(i); break; }
      if (lt > i) out += s.slice(i, lt);
      i = lt;
      if (s.startsWith('<!--', i)) {
        const end = s.indexOf('-->', i + 4);
        i = end < 0 ? n : end + 3;
        continue;
      }
      if (s[i + 1] === '!' || s[i + 1] === '?') {
        const end = s.indexOf('>', i + 2);
        i = end < 0 ? n : end + 1;
        continue;
      }
      const closing = s[i + 1] === '/';
      let j = i + (closing ? 2 : 1);
      if (!isNameStart(s[j] || '')) { out += '&lt;'; i++; continue; }
      const nameStart = j;
      while (j < n && isNameChar(s[j])) j++;
      const name = s.slice(nameStart, j).toLowerCase();
      if (closing) {
        while (j < n && isWs(s[j])) j++;
        const gt = s.indexOf('>', j);
        i = gt < 0 ? n : gt + 1;
        if (DROP_TAG_SET.has(name) || (!allowStyle && name === 'style')) continue;
        const at = stack.lastIndexOf(name);
        if (at >= 0) { stack.length = at; out += '</' + name + '>'; }
        continue;
      }
      let kept = '', selfClosing = false, closed = false;
      while (j < n) {
        while (j < n && isWs(s[j])) j++;
        if (j >= n) break;
        if (s[j] === '>') { closed = true; j++; break; }
        if (s[j] === '/') {
          if (s[j + 1] === '>') { selfClosing = true; closed = true; j += 2; break; }
          j++; continue;   // <img/src=x/onerror=…> 처럼 슬래시가 속성 구분자여도 다음 속성을 끝까지 검사한다
        }
        if (s[j] === '<') break;
        const kStart = j;
        while (j < n && !isWs(s[j]) && s[j] !== '=' && s[j] !== '>' && s[j] !== '/' && s[j] !== '"' && s[j] !== "'" && s[j] !== '<') j++;
        const rawKey = s.slice(kStart, j);
        if (!rawKey) { j++; continue; }
        let wsAfter = j;
        while (wsAfter < n && isWs(s[wsAfter])) wsAfter++;
        let hasVal = false, rawVal = '';
        if (s[wsAfter] === '=') {
          hasVal = true;
          j = wsAfter + 1;
          while (j < n && isWs(s[j])) j++;
          if (s[j] === '"' || s[j] === "'") {
            const q = s[j], vEnd = s.indexOf(q, j + 1);
            if (vEnd < 0) { j = n; break; }
            rawVal = s.slice(j, vEnd + 1);
            j = vEnd + 1;
          } else {
            const vStart = j;
            while (j < n && !isWs(s[j]) && s[j] !== '>' && !(s[j] === '/' && s[j + 1] === '>')) {
              if (s[j] === '/' && (rawKey.toLowerCase() === 'src' || rawKey.toLowerCase() === 'href')) {
                // 무따옴표 URL 속성은 공백 전까지 읽되, 뒤따르는 /on...= 패턴이 붙으면 끊는다
                if (/^\/on[a-z]+\s*=/i.test(s.slice(j, j + 24))) break;
              } else if (s[j] === '/') break;
              j++;
            }
            rawVal = s.slice(vStart, j);
          }
        }
        const key = rawKey.toLowerCase();
        if (/^on/.test(key) || BAD_ATTRS.has(key)) continue;
        if (URL_ATTRS.has(key) && hasVal && !isSafeAttrUrl(key, rawVal)) continue;
        if (key === 'style' && hasVal && !isSafeStyle(rawVal)) continue;
        kept += ' ' + rawKey + (hasVal ? '=' + rawVal : '');
      }
      if (!closed) { i = j; continue; }
      i = j;
      if (DROP_WHOLE_SET.has(name) || (!allowStyle && name === 'style')) {
        if (!selfClosing) skipUntil = name;
        continue;
      }
      if (DROP_TAG_SET.has(name)) continue;
      if (!selfClosing && !VOID_TAGS.has(name)) stack.push(name);
      out += '<' + name + kept + (selfClosing ? ' /' : '') + '>';
      if (allowStyle && name === 'style' && !selfClosing) rawKeep = 'style';
    }
    return out + stack.reverse().map(name => '</' + name + '>').join('');
  }
  function caveduckWidgets(data) {
    const widgets = [];
    const parts = [['creator', data?.creator_widget_template, data?.creator_widget_value, data?.creator_widget_labels],
      ['player', data?.player_widget_template, data?.player_widget_template_value, data?.player_widget_template_labels]];
    for (const [name, template, values, labels] of parts) {
      if (!values || typeof values !== 'object') continue;
      const fields = widgetFields(values);
      if (typeof template === 'string' && template.trim()) {
        widgets.push({ kind: 'html', name, html: safeWidgetHtml(fillTemplate(template, values, labels)), fields });
      } else if (Object.keys(fields).length) widgets.push({ kind: 'state', name, fields });   // 템플릿이 없으면 값만
    }
    const state = data?.environment_state;
    if (state && typeof state === 'object') {
      const fields = widgetFields({ time: state.time, weather: state.weather, place: state.place });
      if (Object.keys(fields).length) widgets.push({ kind: 'state', name: 'environment', fields });
    }
    return widgets;
  }

  // HTML 위젯 덩어리. JSX(티팟)는 jsx.frame 이 있으면 sandbox iframe 으로, 없으면 값 표로 그린다.
  function widgetPropsTable(widget) {
    const rows = Object.entries(widget.props || {}).map(([key, value]) =>
      '<tr><th>' + escape(key) + '</th><td>' + escape(value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value)).replace(/\\n|\r?\n/g, '<br>') + '</td></tr>');
    return '<table class="widget-props"><caption>' + escape(widget.name || '') + '</caption>' + rows.join('') + '</table>';
  }
  const fillNames = (html, userName, charName) => html.replace(/\{\{\s*user\s*\}\}/gi, escape(userName)).replace(/\{\{\s*char\s*\}\}/gi, escape(charName));
  function widgetsHtml(widgets, jsx, userName = '', charName = '') {
    const parts = [];
    for (const widget of Array.isArray(widgets) ? widgets : []) {
      if (widget?.kind === 'html' && widget.html) parts.push('<div class="widget">' + fillNames(widget.html, userName, charName) + '</div>');
      else if (widget?.kind === 'jsx') {
        // 저장할 때 미리 그린 그림(오프라인에서도 보임) → 없으면 값 표. 온라인이면 iframe 이 그 위에 다시 그린다.
        // 그린 높이를 틀에 적어 둔다: 스크립트가 안 도는 곳(리더 · 미리보기 · 인터넷 없음)에서도 잘리지 않게.
        const { html: drawn, height } = drawnOf(jsx?.rendered, widget.tag);
        const fallback = drawn.trim() ? drawn : widgetPropsTable(widget);
        const size = drawn.trim() && height > 0 ? ' data-height="' + height + '" style="block-size:' + height + 'px"' : '';
        const data = JSON.stringify({ name: widget.name, props: widget.props || {} });
        parts.push(jsx?.frame ? '<iframe class="widget-jsx" sandbox="allow-scripts" loading="lazy" title="' + escape(widget.name || 'widget') +
          '" data-widget="' + escape(data) + '"' + size + ' srcdoc="' + escape(jsx.frame(fallback, !!jsx.rendered?.offline)) + '"></iframe>' : '<div class="widget">' + fallback + '</div>');
      }
    }
    return parts.length ? '<div class="widgets">' + parts.join('\n') + '</div>' : '';
  }
  // 저장할 때 미리 그린 결과: 예전 꼴(HTML 글자열) 또는 { html, text }
  const drawnOf = (rendered, tag) => {
    const drawn = typeof rendered?.get === 'function' ? rendered.get(tag) : null;
    return typeof drawn === 'string' ? { html: drawn, text: '', height: 0 } : { html: drawn?.html || '', text: drawn?.text || '', height: Number(drawn?.height) || 0 };
  };
  // MD: 미리 그린 JSX 위젯의 글을 접힌 칸(> [!widget]- 이름)으로. 마크다운 기호는 글자로 막고, 너무 길면 자른다.
  // 턴 · 일시 · 날씨 · 장소 표를 채운 위젯(상태창)은 표가 MD 요약이므로 넣지 않는다 — 게시판처럼 표에 안 잡히는 위젯만.
  const WIDGET_TEXT_LIMIT = 6000;
  function widgetCallouts(widgets, rendered) {
    const out = [];
    for (const widget of Array.isArray(widgets) ? widgets : []) {
      const kind = widget?.kind;
      if ((kind !== 'jsx' && kind !== 'text') || WIDGET_ROWS.some(key => widget.fields?.[key])) continue;
      let text = (kind === 'text' ? String(widget.text || '') : drawnOf(rendered, widget.tag).text).replace(/\r\n?/g, '\n').replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      if (!text) continue;
      if (text.length > WIDGET_TEXT_LIMIT) text = text.slice(0, WIDGET_TEXT_LIMIT).trimEnd() + ' …';
      const name = String(widget.name || 'widget').replace(/[^\w가-힣 .-]/g, '').trim() || 'widget';
      const lines = text.split('\n').map(line => line.trim().replace(/([\\`*_[\]<>|#~=])/g, '\\$1').replace(/^(\d+)\. /, '$1\\. ').replace(/^[-+] /, '\\$&'));
      out.push(['> [!widget]- ' + name, ...lines.map(line => line ? '> ' + line : '>')].join('\n'));
    }
    return out;
  }
  // 본문 속 HTML 덩어리: 티팟 · 케이브덕 · 로판AI 화면은 답에 쓴 HTML(상태 카드 같은 것)을 그대로 그린다.
  // 줄 머리가 블록 태그로 시작하면 그 태그가 닫힐 때까지 한 덩어리. 끝내 안 닫히면 그 단락(빈 줄 앞)까지만.
  const INLINE_HTML_START = /^[ \t]*<(div|details|section|aside|article|header|footer|table|center|figure|nav|main)\b[^>]*>/i;
  // 케이브덕 '커뮤니티' 단축어처럼 ```html 울타리 안에 HTML 만 쓴 답도 화면은 그대로 그린다 → 같은 덩어리로 본다.
  const HTML_FENCE = /^[ \t]*```[ \t]*html[ \t]*$/i, FENCE_END = /^[ \t]*```[ \t]*$/;
  const INLINE_TAG_RE = new Map();
  function inlineTagRe(name) {
    let pair = INLINE_TAG_RE.get(name);
    if (!pair) {
      pair = [new RegExp('<' + name + '\\b', 'gi'), new RegExp('</' + name + '\\s*>', 'gi')];
      INLINE_TAG_RE.set(name, pair);
    }
    return pair;
  }
  function inlineHtmlParts(body) {
    const str = String(body ?? '');
    if (!str.includes('<') && !str.includes('```')) return str ? [{ text: str }] : [];
    const lines = str.split('\n'), parts = [];
    let text = [];
    const flush = () => { if (text.length) parts.push({ text: text.join('\n') }); text = []; };
    for (let i = 0; i < lines.length; i++) {
      if (HTML_FENCE.test(lines[i])) {
        let close = -1;
        for (let j = i + 1; j < lines.length; j++) if (FENCE_END.test(lines[j])) { close = j; break; }
        // 답이 중간에 끊겨 닫는 울타리가 없으면 답 끝까지. 끝의 반쯤 쓴 태그(<span style=)는 버린다.
        const last = close > i ? close : lines.length;
        const inner = lines.slice(i + 1, last).join('\n').replace(/<[^<>]*$/, '');
        if (/^\s*</.test(inner)) { flush(); parts.push({ html: inner.trim(), fenced: true }); i = last; continue; }
      }
      const start = lines[i].match(INLINE_HTML_START);
      if (!start) { text.push(lines[i]); continue; }
      const [openRe, closeRe] = inlineTagRe(start[1].toLowerCase());
      const count = (line, re) => (line.match(re) || []).length;
      let depth = 0, end = -1, para = -1;
      for (let j = i; j < lines.length; j++) {
        if (para < 0 && j > i && !lines[j].trim()) para = j - 1;
        depth += count(lines[j], openRe) - count(lines[j], closeRe);
        if (depth <= 0) { end = j; break; }
      }
      if (end < 0) end = para >= 0 ? para : lines.length - 1;
      flush();
      parts.push({ html: lines.slice(i, end + 1).join('\n') });
      i = end;
    }
    flush();
    return parts;
  }
  const hasInlineHtml = body => inlineHtmlParts(body).some(part => part.html);
  // MD · TXT: 덩어리를 빼고 앞뒤 단락만 남긴다(위젯 전체 모습은 HTML 에서만).
  const stripInlineHtmlParts = parts => parts
    .map(part => part.text !== undefined ? part.text.replace(/^\n+|\n+$/g, '') : htmlMarkdownImageList(part.html).join('\n\n'))
    .filter(Boolean).join('\n\n');
  function stripInlineHtml(body) {
    const parts = inlineHtmlParts(body);
    return parts.some(part => part.html) ? stripInlineHtmlParts(parts) : body;
  }
  // MD: HTML 덩어리를 글로. 블록 태그 · <br> 은 줄 나눔, 칸(td · th)은 ' · ', 태그는 지우고 글자 참조는 푼다.
  // 기호뿐인 줄은 뺀다. 첫 줄은 접힌 칸 이름으로 쓴다.
  const HTML_ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  function htmlText(html) {
    const text = String(html ?? '')
      .replace(/<(style|script|template)\b[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/!\[[^\]\r\n]*\]\([^)\r\n]*\)/g, ' ')   // 그림 ![](주소) 는 글이 아니다(MD 는 stripInlineHtml 이 따로 남긴다)
      .replace(/\r?\n/g, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<(?:td|th)\b[^>]*>/gi, '').replace(/<\/(?:td|th)\s*>/gi, ' · ')
      .replace(/<\/?(?:div|p|details|summary|section|aside|article|header|footer|table|thead|tbody|tr|ul|ol|li|h[1-6]|center|figure|figcaption|nav|main|blockquote|hr|pre)\b[^>]*>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, code) => {
        if (code[0] === '#') {
          const n = parseInt(code[1].toLowerCase() === 'x' ? code.slice(2) : code.slice(1), code[1].toLowerCase() === 'x' ? 16 : 10) || 32;
          return tpCodePoint(n, all);
        }
        const lower = code.toLowerCase();
        return Object.hasOwn(HTML_ENTITY, lower) ? HTML_ENTITY[lower] : all;
      });
    return text.split('\n').map(line => line.replace(/\s+/g, ' ').trim().replace(/(?:· ?)+$/, '').replace(/^(?:· ?)+/, '').replace(/· (?:· )+/g, '· ').trim())
      .filter(line => /[\p{L}\p{N}]/u.test(line)).join('\n');
  }
  const inlineHtmlWidgetsFromParts = parts => parts.filter(part => part.html).map(part => {
    const [name = 'HTML', ...rest] = htmlText(part.html).split('\n');
    return { kind: 'text', name: name.slice(0, 40), text: rest.join('\n') };
  }).filter(widget => widget.text);
  const inlineHtmlWidgets = body => inlineHtmlWidgetsFromParts(inlineHtmlParts(body));
  // HTML: 줄바꿈은 <br>(사이트가 그리는 것과 같다), 거른 뒤 <style> 은 문서 전체에 번지므로 뺀다.
  // ```html 울타리 안은 HTML 소스라 줄바꿈이 그냥 빈칸이다.
  // 덩어리 속 그림 ![](주소): 티팟은 {{img::주소}} 를 HTML 안에 써도 그 자리에 그림을 그린다(발췌기는 본문을 읽을 때 ![](주소) 로 바꿔 둔다).
  // 태그 밖 글에서만 찾고(속성 · <style> · <code> · <pre> · <textarea> 안은 그대로), 앞뒤 빈 줄은 그림이 한 줄을 차지하니 먹는다.
  // http(s) 가 아닌 주소는 글자 그대로 둔다.
  const HTML_MD_IMAGE = /(?:[ \t]*\r?\n){0,2}[ \t]*!\[([^\]\r\n]*)\]\((<[^>\r\n]+>|[^\s<>()]+(?:\([^()\r\n]*\)[^\s<>()]*)*)\)[ \t]*(?:\r?\n[ \t]*){0,2}/g;
  const HTML_RAW_TEXT = /^<(style|code|pre|textarea|script)\b/i;
  const CLOSE_RAW_TAG = { style: /^<\/style\s*>/i, code: /^<\/code\s*>/i, pre: /^<\/pre\s*>/i, textarea: /^<\/textarea\s*>/i, script: /^<\/script\s*>/i };
  function forHtmlText(html, edit) {
    let raw = '';
    html = String(html ?? '');
    if (!html.includes('![')) return html;
    return html.split(/(<[^<>]*>)/).map((piece, i) => {
      if (i % 2) {
        const open = HTML_RAW_TEXT.exec(piece);
        if (open && !raw) raw = open[1].toLowerCase();
        else if (raw && CLOSE_RAW_TAG[raw].test(piece)) raw = '';
        return piece;
      }
      return raw || !piece.includes('![') ? piece : edit(piece);
    }).join('');
  }
  const htmlMarkdownImages = html => forHtmlText(html, text => text.replace(HTML_MD_IMAGE, (all, alt, target) =>
    transcriptImage(target.replace(/^<|>$/g, ''), alt) || all));
  // MD · TXT: 덩어리를 빼면 그 속 그림도 사라지니 주소만 따로 모은다.
  const htmlMarkdownImageList = html => {
    const found = [];
    forHtmlText(html, text => { for (const m of text.matchAll(HTML_MD_IMAGE)) if (imageDestination(m[2].replace(/^<|>$/g, ''))) found.push('![](' + m[2].replace(/^<|>$/g, '') + ')'); return text; });
    return found;
  };
  const inlineHtmlMarkup = (html, fenced = false) => {
    const pictured = htmlMarkdownImages(html);
    return safeWidgetHtml(fenced ? pictured : pictured.replace(/\r?\n/g, '<br>'));
  };
  // @@TEXT_END

  // 크랙 · 플레이툰 · 티팟 · 케이브덕 · 로판AI는 수집 · 말풍선 · 버튼 자리만 다르고 나머지(범위 · 복구 · 저장 형식)는 같다.
  const PLAITOON = /(?:^|\.)plaitoon\.com$/.test(location.hostname);
  const TEAPOT = /(?:^|\.)teapotchat\.com$/.test(location.hostname);
  const CAVEDUCK = /(?:^|\.)caveduck\.io$/.test(location.hostname);
  const ROFAN = /(?:^|\.)rofan\.ai$/.test(location.hostname);
  const SITE_KEY = PLAITOON ? 'plaitoon' : TEAPOT ? 'teapot' : CAVEDUCK ? 'caveduck' : ROFAN ? 'rofan' : 'crack';
  const HEADER_SITE = PLAITOON || TEAPOT || CAVEDUCK || ROFAN;   // 크랙 밖 사이트(저장 버튼은 입력창 버튼 줄)
  const TURN_BUBBLE = TEAPOT || CAVEDUCK || ROFAN;              // 말풍선 하나 = 턴 하나(유저 + AI)
  const group = PLAITOON ? 'div[id^="message-"]' : TEAPOT ? '[data-message-id]'
    : CAVEDUCK ? 'div[id^="chat-message-"]' : ROFAN ? 'div[data-turn="true"]' : '[data-message-group-id]';
  // 로판AI 말풍선에는 ID 속성이 없다. 화면(React)이 말풍선에 붙인 key 가 기록 ID(log_id)다.
  function rofanKey(el) {
    const name = Object.keys(el).find(key => key.startsWith('__reactFiber$'));
    let fiber = name ? el[name] : null;
    for (let depth = 0; fiber && depth < 4; depth++, fiber = fiber.return) {
      if (typeof fiber.key === 'string' && fiber.key) return fiber.key;
    }
    return undefined;
  }
  // 말풍선 → 원문 ID. 플레이툰은 말풍선 id 가 message-<메시지 ID>, 티팟은 data-message-id 가 턴 ID(인사말은 start-…),
  // 케이브덕은 id 가 chat-message-<대화 ID>다.
  const groupKey = el => !el ? undefined : PLAITOON ? el.id.slice('message-'.length)
    : TEAPOT ? el.dataset.messageId : CAVEDUCK ? el.id.slice('chat-message-'.length)
    : ROFAN ? rofanKey(el) : el.dataset.messageGroupId;
  const roomId = () => PLAITOON
    ? location.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2,4})?\/)?rooms\/([\w-]+)\/?$/i)?.[1]
    : TEAPOT || ROFAN ? location.pathname.match(/^\/chat\/([\w-]+)\/?$/)?.[1]
    : CAVEDUCK ? location.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2,4})?\/)?talk\/([\w-]+)\/?$/i)?.[1]
    : location.pathname.match(/^\/stories\/[\w-]+\/episodes\/([\w-]+)\/?$/)?.[1];
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const host = document.createElement('div');
  const ui = host.attachShadow({ mode: 'open' });
  // 스위치 이름 → 문장 키. 문장은 I18N에 있다.
  const cleanerLabels = { images: 'clean.images', ooc: 'clean.ooc', urls: 'clean.urls', comments: 'clean.comments',
    context: 'clean.context', blanks: 'clean.blanks', ...(TURN_BUBBLE ? { widgets: 'clean.widgets' } : {}) };
  const OFF_BY_DEFAULT = new Set(['widgets']);   // 위젯 빼기는 켜야만 뺀다(기본은 위젯을 넣는다)
  const repairLabels = { join: 'repair.join', images: 'repair.images', fences: 'repair.fences', inline: 'repair.inline' };
  const cleanerKey = 'chirona.turnExport.cleaner';
  let cleaner = {};
  try { cleaner = JSON.parse(localStorage.getItem(cleanerKey)) || {}; } catch {}

  // 언어: 고른 값(자동이 기본)과 브라우저 언어. 브라우저 언어는 보통 운영체제 언어를 따른다.
  const langKey = 'chirona.turnExport.lang';
  let langChoice = 'auto';
  try { langChoice = localStorage.getItem(langKey) || 'auto'; } catch {}
  const browserLangs = () => navigator.languages?.length ? navigator.languages : [navigator.language];
  let lang = pickLang(langChoice, browserLangs());
  const t = (key, vars) => tr(lang, key, vars);

  const ICON_DOC = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5h11l3 3v14H5z M8.5 9h7 M8.5 12.5h7 M8.5 16h4"/></svg>';
  const ICON_CHECK = '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const ICON_X = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  ui.innerHTML = `<style>
    :host([hidden]){display:none}
    :host{all:initial;position:fixed;left:12px;bottom:16vh;z-index:2147483600;
      --le-bg:#fff;--le-bg2:#f4f3f8;--le-chip:#fff;--le-line:#e4e1ec;--le-text:#211f2b;--le-muted:#706b82;
      --le-accent:#6c5ce7;--le-accent-ink:#fff;--le-accent-soft:#efecfd;--le-ring:#6c5ce766;
      --le-shadow:0 14px 36px rgba(26,20,52,.18),0 2px 6px rgba(26,20,52,.08);
      color:var(--le-text);font:14px/1.45 system-ui,-apple-system,"Pretendard","Noto Sans KR",sans-serif}
    :host([data-theme="dark"]){--le-bg:#1e1d26;--le-bg2:#272632;--le-chip:#3a3848;--le-line:#393748;--le-text:#ecebf4;--le-muted:#a29eb6;
      --le-accent:#a193ff;--le-accent-ink:#171520;--le-accent-soft:#2e2a45;--le-ring:#a193ff66;
      --le-shadow:0 14px 36px rgba(0,0,0,.55),0 2px 6px rgba(0,0,0,.35)}
    *{box-sizing:border-box}
    section{position:relative;width:min(316px,92vw);max-height:calc(100dvh - 20px);overflow:auto;padding:12px 12px 10px;
      border:1px solid var(--le-line);border-radius:16px;background:var(--le-bg);box-shadow:var(--le-shadow);scrollbar-width:thin}
    section::before{content:"";position:absolute;inset:0 0 auto;height:3px;border-radius:16px 16px 0 0;background:transparent}
    section.busy::before{background:linear-gradient(90deg,transparent,var(--le-accent),transparent);background-size:50% 100%;
      background-repeat:no-repeat;animation:slide 1.1s linear infinite}
    @keyframes slide{from{background-position:-50% 0}to{background-position:150% 0}}
    @media (prefers-reduced-motion:reduce){section.busy::before{animation:none;background:var(--le-accent)}}
    header{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:-4px -4px 10px 0}
    header b{flex:1;min-width:0}
    select#lang{height:28px;max-width:112px;padding:0 4px;border:1px solid var(--le-line);border-radius:8px;background:var(--le-bg);font-size:12px;color:var(--le-muted)}
    header b{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700;letter-spacing:-.01em}
    header b svg{color:var(--le-accent)}
    button,input,select{font:inherit;color:inherit}
    button{cursor:pointer;min-height:34px;padding:0 12px;border:1px solid var(--le-line);border-radius:10px;background:var(--le-bg);
      font-weight:600;transition:background .15s,border-color .15s,transform .05s}
    button:hover:not(:disabled){background:var(--le-bg2)}
    button:active:not(:disabled){transform:translateY(1px)}
    button:disabled{opacity:.45;cursor:default}
    button.primary{background:var(--le-accent);border-color:transparent;color:var(--le-accent-ink)}
    button.primary:hover:not(:disabled){background:var(--le-accent);filter:brightness(1.08)}
    button.wide{width:100%}
    .row>button:not(:disabled){color:var(--le-accent);border-color:var(--le-accent)}
    .row>button:not(:disabled):hover{background:var(--le-accent-soft)}
    button.icon{width:32px;min-height:32px;padding:0;display:grid;place-items:center;border-color:transparent;color:var(--le-muted)}
    :focus-visible{outline:2px solid var(--le-ring);outline-offset:2px}
    .seg{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;padding:3px;border:1px solid var(--le-line);border-radius:12px;background:var(--le-bg2)}
    .seg label{position:relative;display:block;cursor:pointer}
    .seg input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer}
    .seg span{display:block;padding:5px 0;border-radius:9px;text-align:center;font-size:12.5px;font-weight:700;color:var(--le-muted);transition:background .15s,color .15s}
    .seg input:checked+span{background:var(--le-chip);color:var(--le-text);box-shadow:0 1px 3px rgba(0,0,0,.14)}
    .seg input:focus-visible+span{outline:2px solid var(--le-ring)}
    .primary.wide{margin-top:10px}
    .group{margin-top:12px}
    .group h3{margin:0 0 5px;font-size:11px;font-weight:700;color:var(--le-muted)}
    .row{display:flex;align-items:stretch;gap:6px}
    .anchor{flex:1;min-width:0;margin:0;padding:7px 10px;border-radius:10px;background:var(--le-bg2);font-size:12.5px;line-height:1.4;color:var(--le-muted);
      overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;align-self:center}
    .anchor.set{background:var(--le-accent-soft);color:var(--le-text)}
    .field{display:flex;align-items:center;gap:7px;min-width:0;height:34px;padding:0 10px;border:1px solid var(--le-line);border-radius:10px;background:var(--le-bg);cursor:text}
    .field:focus-within{outline:2px solid var(--le-ring);outline-offset:1px}
    .field span{font-size:11px;font-weight:700;color:var(--le-muted);white-space:nowrap}
    .field input{flex:1;min-width:0;height:100%;padding:0;border:0;background:transparent;outline:none;font-size:14px;color:var(--le-text)}
    .field.grow{flex:1}.field.turn{width:auto;flex:none}.field.turn input{width:2.6em;flex:none}
    #html-options{margin-top:.55rem}
    input[type=search]{width:100%;min-width:0;height:34px;padding:0 10px;border:1px solid var(--le-line);
      border-radius:10px;background:var(--le-bg);color:var(--le-text);font-size:14px}
    input::placeholder{color:var(--le-muted);opacity:.7}
    details{margin-top:8px;border-top:1px solid var(--le-line);padding-top:4px}
    details+details{margin-top:0}
    summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;color:var(--le-muted);padding:5px 0}
    summary::-webkit-details-marker{display:none}
    summary::before{content:"";width:6px;height:6px;border-right:1.6px solid currentColor;border-bottom:1.6px solid currentColor;
      transform:rotate(-45deg);transition:transform .15s;margin:0 3px 0 1px}
    details[open] summary::before{transform:rotate(45deg)}
    summary:hover{color:var(--le-text)}
    details input[type=search]{margin-top:6px}
    select#choices{width:100%;margin-top:6px;padding:4px;border:1px solid var(--le-line);border-radius:10px;background:var(--le-bg);font-size:13px}
    .switches label{display:flex;gap:8px;align-items:center;padding:4px 2px;font-size:12.5px;cursor:pointer}
    .switches input{margin:0;width:16px;height:16px;accent-color:var(--le-accent)}
    #status{display:block;margin-top:8px;padding:7px 10px;border-radius:10px;background:var(--le-bg2);font-size:12px;line-height:1.55;
      color:var(--le-muted);white-space:pre-line;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
    #status:empty{display:none}
    #colors summary .dots{margin-left:auto;display:flex;gap:3px}
    #colors summary .dots i{width:12px;height:12px;border-radius:4px;border:1px solid rgba(0,0,0,.2)}
    .picker{display:grid;gap:10px;padding:2px 0 8px}
    .tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px;padding:3px;border-radius:12px;background:var(--le-bg2)}
    .tabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:48px;padding:4px 1px;border:0;border-radius:9px;
      background:transparent;font-size:11px;font-weight:600;line-height:1.15;color:var(--le-muted);text-align:center;overflow-wrap:anywhere}
    .tabs button i{width:18px;height:18px;border-radius:6px;border:1px solid rgba(0,0,0,.2);flex:none}
    .tabs button[aria-selected=true]{background:var(--le-chip);color:var(--le-text);box-shadow:0 1px 3px rgba(0,0,0,.14)}
    .tabs button:hover:not(:disabled){background:var(--le-chip)}
    .sv{position:relative;height:150px;border-radius:12px;touch-action:none;cursor:crosshair;
      background:linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,transparent),var(--hue,red)}
    .hue{position:relative;height:22px;border-radius:11px;touch-action:none;cursor:pointer;background:linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)}
    .knob{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:3px solid #fff;
      box-shadow:0 0 0 1px rgba(0,0,0,.35),0 2px 6px rgba(0,0,0,.35);pointer-events:none}
    .hue .knob{top:50%;width:26px;height:26px;margin:-13px 0 0 -13px}
    .hexrow{display:flex;gap:8px}
    .compare{flex:none;display:grid;grid-template-rows:1fr 1fr;width:40px;border-radius:10px;overflow:hidden;border:1px solid var(--le-line)}
    .hexrow .field{flex:1;height:40px}.hexrow .field.bad{border-color:#e5484d}
    .hexrow .field span{font:600 14px ui-monospace,Consolas,monospace}
    .hexrow .field input{font:600 15px ui-monospace,Consolas,monospace;text-transform:uppercase;letter-spacing:.04em}
    .favhead{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;font-weight:700;color:var(--le-muted)}
    .favhead button{min-height:28px;padding:0 8px;border-color:transparent;font-size:12px;color:var(--le-muted)}
    .favhead button[aria-pressed=true]{background:var(--le-accent-soft);border-color:var(--le-accent);color:var(--le-accent)}
    .favs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px}
    .fav{position:relative;aspect-ratio:1;min-height:38px;padding:0;border-radius:11px;border:1px solid rgba(0,0,0,.14)}
    .fav.empty{border:1.5px dashed var(--le-line);background:transparent;color:var(--le-muted);font-size:18px;font-weight:400}
    .fav.pick{box-shadow:0 0 0 2px var(--le-bg),0 0 0 4px var(--le-accent)}
    .fav .x{position:absolute;top:-7px;right:-7px;width:22px;height:22px;border-radius:50%;background:var(--le-text);color:var(--le-bg);display:none;place-items:center;font-size:13px;line-height:1}
    .favs.editing .fav:not(.empty) .x{display:grid}
    .favs.editing .fav:not(.empty){outline:2px dashed var(--le-accent);outline-offset:2px}
    #color-note{margin:-4px 0 0;min-height:1.4em;font-size:11.5px;color:var(--le-muted)}
    .acts{display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:6px}
    .acts button{display:flex;align-items:center;justify-content:center;gap:4px;padding:0 6px;font-size:12.5px}
    @media (pointer:coarse){.field input,input[type=search]{font-size:16px}button,.field{min-height:40px;height:auto}.favhead button{min-height:32px}}
  </style>
  <section hidden data-i18n-aria="panel.aria">
    <header><b>${ICON_DOC}<span data-i18n="panel.title"></span></b>
      <select id="lang" data-i18n-aria="lang.aria"><option value="auto"></option>${LANGS.map(code =>
        '<option value="' + code + '">' + LANG_NAMES[code] + '</option>').join('')}</select>
      <button id="close" class="icon" data-i18n-aria="close" data-i18n-title="close">${ICON_X}</button></header>
    <div class="seg" role="radiogroup" data-i18n-aria="format.aria">
      <label><input type="radio" name="format" value="md" checked><span>MD</span></label>
      <label><input type="radio" name="format" value="html"><span>HTML</span></label>
      <label><input type="radio" name="format" value="txt"><span>TXT</span></label>
    </div>
    <div id="html-options" hidden>
      <label class="field"><span data-i18n="name.label"></span><input id="html-character" type="text" maxlength="80" data-i18n-ph="name.ph" autocomplete="off"></label>
    </div>
    <button id="all" class="primary wide"></button>
    <div class="group"><h3 data-i18n="from.title"></h3><div class="row">
      <p id="anchor" class="anchor"></p><button id="from" type="button" data-i18n="save" data-i18n-aria="from.aria"></button></div></div>
    <div class="group"><h3 data-i18n="end.title"></h3><div class="row">
      <p id="end-anchor" class="anchor"></p><button id="clear-end" type="button" data-i18n="end.clear" data-i18n-aria="end.clear.aria"></button></div></div>
    <div class="group"><h3 data-i18n="hud.title"></h3><div class="row">
      <label class="field grow" data-i18n-title="hud.hint"><span data-i18n="hud.label"></span><input id="hud" type="text" data-i18n-ph="hud.ph" data-i18n-aria="hud.aria"></label>
      <label class="field turn"><span data-i18n="turn.label"></span><input id="number" type="text" inputmode="numeric" placeholder="82" data-i18n-aria="turn.aria"></label>
      <button id="byTurn" type="button" data-i18n="save" data-i18n-aria="turn.save.aria"></button></div></div>
    <details id="colors" hidden><summary><span data-i18n="colors.summary"></span><span class="dots" id="color-dots" aria-hidden="true"></span></summary>
      <div class="picker">
        <div class="tabs" id="color-tabs" role="tablist" data-i18n-aria="colors.tabs">${HTML_COLOR_KEYS.map(key =>
          '<button type="button" role="tab" data-key="' + key + '"><i></i><span data-i18n="colors.' + key + '"></span></button>').join('')}</div>
        <div class="sv" id="color-sv" tabindex="0" role="slider" data-i18n-aria="colors.sv"><div class="knob"></div></div>
        <div class="hue" id="color-hue" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="360" data-i18n-aria="colors.hue"><div class="knob"></div></div>
        <div class="hexrow"><div class="compare" data-i18n-title="colors.compare"><span id="color-now"></span><span id="color-was"></span></div>
          <label class="field" id="color-hex-field"><span>#</span><input id="color-hex" type="text" inputmode="text" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" data-i18n-aria="colors.hex"></label></div>
        <div class="favhead"><span data-i18n="colors.favs"></span><span><button type="button" id="fav-save" data-i18n="colors.saveFav"></button><button type="button" id="fav-edit" aria-pressed="false"></button></span></div>
        <div class="favs" id="favs"></div>
        <p id="color-note" aria-live="polite"></p>
        <div class="acts"><button type="button" id="color-revert" data-i18n="colors.revert" data-i18n-title="colors.revert.title"></button>
          <button type="button" id="color-import" data-i18n="colors.import" data-i18n-title="colors.import.title"></button>
          <button type="button" id="color-ok" class="primary">${ICON_CHECK}<span data-i18n="colors.ok"></span></button></div>
      </div></details>
    <details id="search"><summary data-i18n="search.summary"></summary><input id="query" type="search" data-i18n-ph="search.ph" data-i18n-aria="search.aria"><select id="choices" size="5" data-i18n-aria="choices.aria"></select></details>
    <details id="cleaner" class="switches"><summary data-i18n="clean.summary"></summary>
    ${Object.entries(cleanerLabels).map(([key, label]) =>
      '<label><input type="checkbox" id="clean-' + key + '"><span data-i18n="' + label + '"></span></label>').join('')}</details>
    <details id="repair" class="switches"><summary data-i18n="repair.summary"></summary>
    ${Object.entries(repairLabels).map(([key, label]) =>
      '<label><input type="checkbox" id="repair-' + key + '"><span data-i18n="' + label + '"></span></label>').join('')}</details>
    <small id="status" role="status"></small>
  </section>`;
  const $ = selector => ui.querySelector(selector);
  function bindSwitches(prefix, labels) {
    for (const key of Object.keys(labels)) {
      const box = $('#' + prefix + '-' + key);
      const setting = prefix === 'clean' ? key : 'repair-' + key;
      box.checked = OFF_BY_DEFAULT.has(setting) ? cleaner[setting] === true : cleaner[setting] !== false;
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
  const widgetsOff = () => !!$('#clean-widgets')?.checked;
  // 점검용 숫자를 MD 머리에 다시 적는 숨은 스위치 (화면 설정 없음). 콘솔에서 localStorage.setItem('chirona.turnExport.diagnostics', '1')
  const diagnosticsOn = () => { try { return localStorage.getItem('chirona.turnExport.diagnostics') === '1'; } catch { return false; } };
  const chosenFormat = () => ui.querySelector('input[name="format"]:checked')?.value || 'md';
  ui.querySelectorAll('input[name="format"]').forEach(input => {
    input.addEventListener('change', () => {
      const html = chosenFormat() === 'html';
      $('#html-options').hidden = chosenFormat() === 'md';
      $('#colors').hidden = !html;
      if (cleaner.images === undefined) $('#clean-images').checked = !html;
    });
  });

  // ── HTML 색 고르개 ──
  // 확인한 색은 사이트마다 따로 둔다(chirona.turnExport.htmlColors = { 사이트: {background, narration, dialogue, user, userNarration} }).
  // 확인 전이면 저장본은 지금처럼 사이트 색을 그대로 쓴다. 즐겨찾기 5칸은 사이트와 상관없이 하나.
  const htmlColorsKey = 'chirona.turnExport.htmlColors';
  const favColorsKey = 'chirona.turnExport.favColors';
  const readJson = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const writeJson = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
  function savedHtmlColors() {
    const all = readJson(htmlColorsKey);
    return all && typeof all === 'object' ? htmlColorSet(all[SITE_KEY]) : null;
  }
  const hex6 = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '';
  function parseHex(text) {
    let v = String(text).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(v)) v = v.replace(/./g, c => c + c);
    return /^[0-9a-f]{6}$/i.test(v) ? [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16)) : null;
  }
  const rgbHex = rgb => '#' + rgb.map(n => Math.round(n).toString(16).padStart(2, '0')).join('');
  // #rrggbbaa 는 바탕 위에 섞어 불투명으로(저장본 색은 불투명 다섯 칸이다)
  function flatColor(value, background) {
    const hex = typeof value === 'string' ? hexColor(value.trim()) : '';
    if (!hex) return '';
    if (hex.length === 7) return hex;
    const a = parseInt(hex.slice(7), 16) / 255, fg = parseHex(hex.slice(0, 7)), bg = parseHex(background) || [0, 0, 0];
    return rgbHex(fg.map((v, i) => v * a + bg[i] * (1 - a)));
  }
  function hsvRgb(h, s, v) {
    const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return [f(5), f(3), f(1)].map(x => x * 255);
  }
  function rgbHsv([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    let h = 0;
    if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, max ? d / max : 0, max];
  }
  // 화면 바탕: 메시지 글에서 위로 올라가며 처음 불투명한 바탕(티팟은 말풍선 바탕이 된다)
  const MESSAGE_PROBE = { teapot: '[data-capture-speaker]', caveduck: 'div[id^="chat-message-"]', rofan: 'div[data-turn="true"]',
    plaitoon: '.markdown-container', crack: '.wrtn-markdown' };
  function pageBackground() {
    for (let node = document.querySelector(MESSAGE_PROBE[SITE_KEY]) || document.body; node; node = node.parentElement) {
      const hex = hexColor(getComputedStyle(node).backgroundColor);
      if (hex && (hex.length === 7 || parseInt(hex.slice(7), 16) > 200)) return hex.slice(0, 7);
    }
    return '';
  }
  // 사이트에 지정된 글씨 색. 사이트 설정 → 화면에 칠해진 색 → 발췌기 기본값 순으로 채운다.
  async function siteSetColors() {
    const dark = ui.host?.dataset.theme === 'dark';
    const read = {};
    const put = (key, value) => { if (!read[key] && typeof value === 'string' && value.trim()) read[key] = value.trim(); };
    try {
      if (TEAPOT && room) {   // 방마다 다르다: 방 설정(states)의 색 칸
        const states = (await teapotGet(encodeURIComponent(room) + '/states'))?.states;
        const seen = new Set();
        const find = (value, depth) => {
          if (!value || typeof value !== 'object' || depth > 6 || seen.has(value)) return null;
          seen.add(value);
          if (Object.hasOwn(value, 'italic_color') || Object.hasOwn(value, 'dialog_color')) return value;
          for (const child of Object.values(value)) { const hit = find(child, depth + 1); if (hit) return hit; }
          return null;
        };
        const set = find(states, 0);
        if (set) {
          put('dialogue', set.dialog_color || set.color); put('narration', set.italic_color);
          put('user', set.input_dialog_color || set.input_color); put('userNarration', set.input_italic_color);
          put('background', set.bubble_style?.background || set.background_color);
        }
      } else if (CAVEDUCK) {   // 브라우저 전체: localStorage chat-setting(빈 칸은 사이트 CSS 변수)
        const c = readJson('chat-setting')?.state?.textColor || {};
        put('dialogue', c.characterDialogueMessage); put('narration', c.characterDescriptionMessage);
        put('user', c.userDialogueMessage); put('userNarration', c.userDescriptionMessage);
      } else if (PLAITOON) {   // 브라우저 전체: localStorage chatStyleSettings(밝은 화면은 …Light)
        const c = readJson('chatStyleSettings') || {}, L = dark ? '' : 'Light';
        const root = getComputedStyle(document.documentElement);
        put('dialogue', c['characterMessageColor' + L] || root.getPropertyValue('--character-message'));
        put('narration', c['characterSituationColor' + L] || root.getPropertyValue('--character-situation'));
        put('user', c['userMessageColor' + L] || root.getPropertyValue('--user-message'));
        put('userNarration', c['userSituationColor' + L] || root.getPropertyValue('--user-situation'));
      } else if (!ROFAN) {   // 크랙: 사용자 설정 없이 테마 색. 캐릭터 글(부모 w-full) · 유저 글(부모 w-auto)의 p · em
        const boxes = [...document.querySelectorAll('.wrtn-markdown')];
        const mine = boxes.filter(box => box.parentElement?.classList.contains('w-auto')), theirs = boxes.filter(box => !mine.includes(box));
        put('dialogue', commonColor(within(theirs, 'p'))); put('narration', commonColor(within(theirs, 'em')));
        put('user', commonColor(within(mine, 'p'))); put('userNarration', commonColor(within(mine, 'em')));
      }
    } catch {}
    if (TURN_BUBBLE) for (const [key, value] of Object.entries(pageColors())) put(key, value);   // 로판은 여기서(말풍선의 인라인 색)
    put('background', pageBackground());
    const base = SITE_COLORS[SITE_KEY], fallback = base ? (dark ? base : base.light) : null;
    const background = hex6(flatColor(read.background || '', '#000000')) || (dark ? '#1e1d26' : '#fbf9f5');
    const ink = getComputedStyle(document.body).color;
    const out = { background }, missing = [];
    for (const key of HTML_COLOR_KEYS.slice(1)) {
      out[key] = flatColor(read[key] || '', background);
      if (!out[key]) { missing.push(key); out[key] = flatColor(fallback?.[key] || (key === 'narration' || key === 'userNarration' ? '' : ink) || ink, background) || (dark ? '#ecebf4' : '#292728'); }
    }
    return { colors: out, partial: missing.length > 0 };
  }

  const picker = { key: 'narration', colors: null, committed: null, hsv: [0, 0, 0], editing: false, importing: 0 };
  let favs = readJson(favColorsKey);
  favs = (Array.isArray(favs) && favs.length === 5 ? favs : Array(5).fill(null)).map(v => hex6(v) || null);
  const colorNote = text => { $('#color-note').textContent = text; };
  const colorDots = HTML_COLOR_KEYS.map(() => { const el = document.createElement('i'); $('#color-dots').append(el); return el; });
  function paintTabs() {
    for (const tab of $('#color-tabs').children) {
      tab.setAttribute('aria-selected', tab.dataset.key === picker.key);
      tab.firstElementChild.style.background = picker.colors[tab.dataset.key];
    }
    HTML_COLOR_KEYS.forEach((key, i) => { colorDots[i].style.background = picker.colors[key]; });
  }
  function paintFavs() {
    const now = picker.colors[picker.key];
    $('#favs').classList.toggle('editing', picker.editing);
    $('#favs').innerHTML = favs.map((hex, i) => hex
      ? '<button type="button" class="fav' + (hex === now ? ' pick' : '') + '" data-i="' + i + '" style="background:' + hex + '" aria-label="' + escape(t('colors.slot', { n: i + 1, hex })) + '"><span class="x" data-x="' + i + '" aria-hidden="true">×</span></button>'
      : '<button type="button" class="fav empty" data-i="' + i + '" aria-label="' + escape(t('colors.slotEmpty', { n: i + 1 })) + '">+</button>').join('');
    $('#fav-edit').setAttribute('aria-pressed', picker.editing);
    $('#fav-edit').textContent = t(picker.editing ? 'colors.editDone' : 'colors.edit');
  }
  // 고르개 상태(hsv) → 화면 · 지금 칸 색
  function paintPicker(fromHex) {
    const [h, sat, v] = picker.hsv, hex = rgbHex(hsvRgb(h, sat, v));
    picker.colors[picker.key] = hex;
    const sv = $('#color-sv'), hue = $('#color-hue');
    sv.style.setProperty('--hue', 'hsl(' + h + ' 100% 50%)');
    Object.assign(sv.firstElementChild.style, { left: sat * 100 + '%', top: (1 - v) * 100 + '%', background: hex });
    Object.assign(hue.firstElementChild.style, { left: h / 360 * 100 + '%', background: 'hsl(' + h + ' 100% 50%)' });
    sv.setAttribute('aria-valuetext', Math.round(sat * 100) + '% · ' + Math.round(v * 100) + '%');
    hue.setAttribute('aria-valuenow', Math.round(h));
    $('#color-now').style.background = hex;
    if (!fromHex) { $('#color-hex').value = hex.slice(1).toUpperCase(); $('#color-hex-field').classList.remove('bad'); }
    paintTabs();
    for (const fav of $('#favs').children) fav.classList.toggle('pick', favs[fav.dataset.i] === hex);
  }
  function setPickerHex(hex, fromHex) {
    const rgb = parseHex(hex);
    if (!rgb) return false;
    const [h, sat, v] = rgbHsv(rgb);
    picker.hsv = [sat && v ? h : picker.hsv[0], sat, v];   // 회색은 색상이 없으니 막대 자리를 그대로 둔다
    paintPicker(fromHex);
    return true;
  }
  function selectColor(key) {
    picker.key = key;
    $('#color-was').style.background = picker.committed?.[key] || picker.colors[key];
    paintFavs();
    setPickerHex(picker.colors[key]);
  }
  async function importColors(note = true) {
    const ticket = ++picker.importing;
    if (note) colorNote(t('colors.n.importing'));
    const { colors, partial } = await siteSetColors();
    if (ticket !== picker.importing) return;   // 그사이 또 눌렀으면 뒤의 것만
    picker.colors = colors;
    selectColor(picker.key);
    if (note) colorNote(t('colors.n.imported') + (partial ? ' ' + t('colors.n.partial') : ''));
  }
  let pickerReady = false;
  async function openPicker() {
    if (pickerReady) return;
    pickerReady = true;
    picker.committed = savedHtmlColors();
    if (picker.committed) { picker.colors = { ...picker.committed }; selectColor(picker.key); colorNote(''); }
    else { picker.colors = Object.fromEntries(HTML_COLOR_KEYS.map(key => [key, '#888888'])); paintTabs(); await importColors(false); colorNote(t('colors.n.auto')); }
  }
  $('#colors').addEventListener('toggle', () => { if ($('#colors').open) openPicker(); });
  function dragOn(el, move) {
    el.addEventListener('pointerdown', e => {
      if (e.button > 0 || !picker.colors) return;
      el.setPointerCapture(e.pointerId);
      el.focus({ preventScroll: true });
      const at = ev => { const box = el.getBoundingClientRect(); move(Math.min(1, Math.max(0, (ev.clientX - box.left) / box.width)), Math.min(1, Math.max(0, (ev.clientY - box.top) / box.height))); };
      at(e);
      const stop = () => { el.removeEventListener('pointermove', at); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', stop); };
      el.addEventListener('pointermove', at); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
    });
  }
  dragOn($('#color-sv'), (x, y) => { picker.hsv[1] = x; picker.hsv[2] = 1 - y; paintPicker(); });
  dragOn($('#color-hue'), x => { picker.hsv[0] = Math.min(x * 360, 359.9); paintPicker(); });
  $('#color-sv').addEventListener('keydown', e => {
    const step = e.shiftKey ? 0.1 : 0.02, d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (!d || !picker.colors) return;
    e.preventDefault();
    picker.hsv[1] = Math.min(1, Math.max(0, picker.hsv[1] + d[0])); picker.hsv[2] = Math.min(1, Math.max(0, picker.hsv[2] + d[1])); paintPicker();
  });
  $('#color-hue').addEventListener('keydown', e => {
    const step = e.shiftKey ? 15 : 3, d = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step }[e.key];
    if (!d || !picker.colors) return;
    e.preventDefault();
    picker.hsv[0] = (picker.hsv[0] + d + 360) % 360; paintPicker();
  });
  $('#color-hex').addEventListener('input', e => {
    const text = e.target.value.replace(/[^0-9a-f#]/gi, '');
    if (text !== e.target.value) e.target.value = text;
    const ok = /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(text);
    $('#color-hex-field').classList.toggle('bad', !ok && text.replace('#', '').length >= 6);
    if (ok && picker.colors) setPickerHex(text, true);
  });
  $('#color-hex').addEventListener('blur', () => { if (picker.colors) paintPicker(); });   // 덜 친 값은 지금 색으로
  $('#color-hex').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
  $('#color-hex').addEventListener('paste', e => {
    const text = (e.clipboardData?.getData('text') || '').trim();
    if (parseHex(text) && picker.colors) { e.preventDefault(); setPickerHex(text); }
  });
  $('#color-tabs').addEventListener('click', e => {
    const tab = e.target.closest('[data-key]');
    if (tab && picker.colors) { picker.editing = false; colorNote(''); selectColor(tab.dataset.key); }
  });
  $('#favs').addEventListener('click', e => {
    if (!picker.colors) return;
    const x = e.target.closest('[data-x]'), now = picker.colors[picker.key];
    if (x && picker.editing) {
      favs[x.dataset.x] = null;
      writeJson(favColorsKey, favs); paintFavs(); colorNote(t('colors.n.cleared', { n: +x.dataset.x + 1 }));
      return;
    }
    const slot = e.target.closest('.fav');
    if (!slot) return;
    const i = +slot.dataset.i;
    if (!favs[i] || picker.editing) {
      const was = favs[i];
      favs[i] = now;
      writeJson(favColorsKey, favs); paintFavs();
      colorNote(t(was ? 'colors.n.replaced' : 'colors.n.saved', { n: i + 1, hex: now.toUpperCase() }));
      return;
    }
    setPickerHex(favs[i]); colorNote('');
  });
  $('#fav-save').addEventListener('click', () => {
    if (!picker.colors) return;
    const now = picker.colors[picker.key];
    if (favs.includes(now)) { colorNote(t('colors.n.dup')); return; }
    const i = favs.indexOf(null);
    if (i < 0) { picker.editing = true; paintFavs(); colorNote(t('colors.n.full')); return; }
    favs[i] = now;
    writeJson(favColorsKey, favs); paintFavs(); colorNote(t('colors.n.saved', { n: i + 1, hex: now.toUpperCase() }));
  });
  $('#fav-edit').addEventListener('click', () => {
    picker.editing = !picker.editing;
    if (picker.colors) paintFavs();
    colorNote(picker.editing ? t('colors.n.editHint') : '');
  });
  $('#color-revert').addEventListener('click', async () => {
    if (!picker.colors) return;
    if (picker.committed) { picker.colors = { ...picker.committed }; selectColor(picker.key); colorNote(t('colors.n.reverted')); }
    else { await importColors(false); colorNote(t('colors.n.auto')); }
  });
  $('#color-import').addEventListener('click', () => { if (picker.colors) importColors(); });
  $('#color-ok').addEventListener('click', () => {
    if (!picker.colors) return;
    const all = readJson(htmlColorsKey);
    const next = { ...(all && typeof all === 'object' && !Array.isArray(all) ? all : {}), [SITE_KEY]: { ...picker.colors } };
    if (!writeJson(htmlColorsKey, next)) { colorNote(t('colors.n.storeFail')); return; }
    picker.committed = { ...picker.colors };
    $('#color-was').style.background = picker.committed[picker.key];
    colorNote(t('colors.n.applied'));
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
  dock.innerHTML = `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--icon_secondary,currentColor)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5h11l3 3v14H5z M8.5 9h7 M8.5 12.5h7 M8.5 16h4"/></svg><span class="whitespace-nowrap overflow-hidden text-ellipsis typo-text-sm_leading-none_medium"></span>`;
  const plus = document.createElement('button');
  plus.type = 'button';
  // 입력창 버튼 줄의 그림 크기에 맞춘 갈퀴(로그를 긁어모은다). 글자(ψ)는 글꼴마다 높이 · 굵기가 달라 옆 그림과 안 맞아 SVG 로 그린다.
  // 새 사이트에선 옆 그림보다 살짝 흐린 회색, 크랙은 옆 그림 색 그대로.
  const psi = size => '<svg aria-hidden="true" data-le-icon="rake" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" ' +
    'style="display:block;flex:none;color:' + (HEADER_SITE ? '#9ca3af' : 'inherit') + '" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 13.5V20.5"/>' +
    '<path d="M5 2.5v8a7 3 0 0 0 14 0v-8"/><path d="M9.5 2.5v10.8M14.5 2.5v10.8"/></svg>';
  plus.innerHTML = psi(PLAITOON || CAVEDUCK ? 18 : 16);
  const toolbarClass = 'relative inline-flex h-7 min-w-7 items-center justify-center rounded-full border border-border bg-card text-line-gray-1 transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-focus typo-text-sm_leading-none_bold';
  plus.className = toolbarClass;
  if (HEADER_SITE) {
    $('section').dataset.i18nAria = PLAITOON ? 'panel.aria.plaitoon' : TEAPOT ? 'panel.aria.teapot'
      : CAVEDUCK ? 'panel.aria.caveduck' : 'panel.aria.rofan';
  }
  document.body.append(host);
  let position = 'side';
  let panelAnchor = null;

  function inLayout(el) {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < innerWidth &&
      (!el.checkVisibility || el.checkVisibility({opacityProperty:true, visibilityProperty:true}));
  }

  // 저장 버튼(갈퀴 그림)은 입력창 아래 버튼 줄에 둔다. 모양(class)은 옆 버튼 것을 빌린다. 그림으로 찾아 화면 언어와 무관하다.
  //   플레이툰: 상황 설명(*) · 단축어(/) 묶음 끝.   케이브덕: 더 보기 · 모델 · 메모리 · 단축어 묶음 끝.
  //   티팟: 사진 첨부 버튼 뒤.                      로판AI: 오른쪽 별표(*) 버튼 앞.
  // 못 찾으면 화면 오른쪽 아래에 띄운다.
  const inputTool = PLAITOON ? 'svg.lucide-asterisk' : TEAPOT ? 'svg.lucide-image-plus'
    : CAVEDUCK ? 'div.order-first.overflow-x-auto' : 'form svg.fill-neutral-400';
  function inputSpot() {
    const low = el => inLayout(el) && el.getBoundingClientRect().top > innerHeight / 2;
    const pick = selector => Array.from(document.querySelectorAll(selector)).find(low);
    if (PLAITOON) {
      const look = pick('button:has(> svg.lucide-asterisk)');
      return look && { look, at: look.parentElement, how: 'append' };
    }
    if (CAVEDUCK) {
      const row = pick('div.order-first.overflow-x-auto');
      const look = row && Array.from(row.querySelectorAll('button')).filter(b => b !== plus).at(-1);
      return look && { look, at: row, how: 'append' };
    }
    const look = pick(TEAPOT ? 'button:has(> svg.lucide-image-plus)' : 'form button:has(svg.fill-neutral-400)');
    if (!look) return null;
    if (TEAPOT) return { look, at: look, how: 'after' };
    // 로판AI 별표 버튼은 가로줄(flex)이 아닌 칸에 한 겹 싸여 있다 → 그 칸 앞에 둔다.
    const wrapped = !/flex/.test(getComputedStyle(look.parentElement).display);
    return { look, at: wrapped ? look.parentElement : look, how: 'before' };
  }
  function placeInput() {
    if (dock.parentElement) dock.remove();
    let spot = null;
    try { spot = inputSpot(); } catch {}
    if (spot) {
      const { look, at, how } = spot;
      if (how === 'append' && at.lastElementChild !== plus) at.append(plus);
      else if (how === 'after' && at.nextElementSibling !== plus) at.after(plus);
      else if (how === 'before' && at.previousElementSibling !== plus) at.before(plus);
      if (plus.className !== look.className) plus.className = look.className;
    } else if (plus.parentElement !== document.body) document.body.append(plus);
    const style = spot ? 'cursor:pointer'
      : 'position:fixed;right:8px;bottom:16vh;z-index:2147483599;width:36px;height:36px;border-radius:999px;' +
        'display:inline-flex;align-items:center;justify-content:center;border:1px solid #8886;background:#fff2;color:inherit;cursor:pointer';
    if ((plus.getAttribute('style') || '') !== style) plus.setAttribute('style', style);
    panelAnchor = plus;
    positionPanel();
  }

  function place() {
    if (!host.isConnected && document.body) document.body.append(host);
    if (!room) return;
    if (HEADER_SITE) { placeInput(); return; }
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
    let y = panelAnchor === dock ? rect.top : rect.top - panel.height - 6;
    // 버튼이 화면 위쪽(플레이툰 · 티팟 · 케이브덕 머리글)에 있으면 위로 펼 자리가 없다 → 아래로 편다.
    if (panelAnchor !== dock && y < 4 && rect.bottom + 6 + panel.height <= innerHeight) y = rect.bottom + 6;
    host.style.left = Math.max(4, Math.min(x, innerWidth - panel.width - 4)) + 'px';
    host.style.top = Math.max(4, Math.min(y, innerHeight - panel.height - 4)) + 'px';
    host.style.bottom = 'auto';
  }
  let room, start = null, end = null, list = [], busy = false, generation = 0;
  const message = text => { $('#status').textContent = text; };

  // 화면 글자를 지금 언어로. 말풍선에 붙인 체크 칸은 떼었다가 다시 붙인다(체크 상태는 start/end에서 되살아난다).
  function applyLang() {
    lang = pickLang(langChoice, browserLangs());
    $('section').lang = tr(lang, 'html.lang');
    ui.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    ui.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
    ui.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
    ui.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
    $('#lang').value = langChoice;
    $('#lang').options[0].textContent = t('lang.auto') + ' · ' + LANG_NAMES[pickLang('auto', browserLangs())];
    dock.lastElementChild.textContent = t('app.name');
    plus.title = t('app.name');
    plus.setAttribute('aria-label', t('app.name'));
    document.querySelectorAll('[data-ctlog-controls]').forEach(el => el.remove());
    decorate();
    update();
  }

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

  // 플레이툰: 화면이 쓰는 서버 액션을 같은 방식으로 부른다. 로그인 쿠키는 브라우저가 붙인다(스크립트는 읽지 않는다).
  let plaitoonCache = null;   // { room, action, assets }
  async function plaitoonRequest(url, init, timeoutKey = 'err.p.timeout') {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 30000);
    try { return await fetch(url, { credentials: 'same-origin', ...init, signal: abort.signal }); }
    catch (error) { throw Error(t(error?.name === 'AbortError' ? timeoutKey : 'err.network')); }
    finally { clearTimeout(timer); }
  }
  async function plaitoonSetup(id, fresh) {
    if (!fresh && plaitoonCache?.room === id) return plaitoonCache;
    const response = await plaitoonRequest(location.pathname);
    if (!response.ok) throw Error(t('err.p.status', { n: response.status }));
    const page = await response.text();
    const sources = new Set();
    for (const m of page.matchAll(/<script\b[^>]*?\ssrc="([^"]+)"/g)) sources.add(m[1].replace(/&amp;/g, '&'));
    document.querySelectorAll('script[src]').forEach(el => sources.add(el.getAttribute('src')));
    performance.getEntriesByType?.('resource').forEach(entry => sources.add(entry.name));
    const chunks = [...sources].map(src => { try { return new URL(src, location.href); } catch { return null; } })
      .filter(url => url && url.origin === location.origin && /^\/_next\/static\/chunks\/.+\.js$/.test(url.pathname));
    // 방 화면 청크에 있다. 못 찾으면 나머지 청크도 본다.
    chunks.sort((a, b) => /\/rooms\//.test(decodeURIComponent(b.pathname)) - /\/rooms\//.test(decodeURIComponent(a.pathname)));
    let action = null;
    for (const url of chunks.slice(0, 80)) {
      const code = await plaitoonRequest(url.href).then(r => r.ok ? r.text() : '', () => '');
      if ((action = plaitoonAction(code))) break;
    }
    if (!action) throw Error(t('err.p.action'));
    plaitoonCache = { room: id, action, assets: plaitoonAssets(page) };
    return plaitoonCache;
  }
  async function plaitoonPage(id, cursor) {
    for (let attempt = 0; ; attempt++) {
      const setup = await plaitoonSetup(id, attempt > 0);
      const response = await plaitoonRequest(location.pathname, {
        method: 'POST',
        headers: { Accept: 'text/x-component', 'Next-Action': setup.action, 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify([id, cursor || null, PLAITOON_PAGE])
      });
      const list = response.status === 200 ? parseFlight(await response.text()) : null;
      // 사이트가 새로 배포되면 옛 액션 ID가 안 듣는다. 한 번만 다시 찾는다.
      if (!Array.isArray(list) && attempt === 0) continue;
      if (response.status !== 200) throw Error(t('err.p.status', { n: response.status }));
      if (!Array.isArray(list)) throw Error(t('err.p.format'));
      return plaitoonRows(list, setup.assets, PLAITOON_PAGE);
    }
  }

  // 티팟: 화면과 같은 API를 부른다. 로그인 토큰은 화면(Firebase)이 브라우저 저장소에 둔 것을 그때그때 읽어
  // 요청 머리에만 쓴다 — 어디에도 적거나 보내지 않는다. 화면이 열려 있는 동안 Firebase가 알아서 새로 받아 둔다.
  async function teapotToken() {
    let db;
    try {
      db = await new Promise((resolve, reject) => {
        const open = indexedDB.open('firebaseLocalStorageDb');
        open.onupgradeneeded = () => open.transaction.abort();   // 없으면 새로 만들지 않는다
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      const rows = await new Promise((resolve, reject) => {
        const get = db.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
        get.onsuccess = () => resolve(get.result);
        get.onerror = () => reject(get.error);
      });
      const user = rows.map(row => row?.value).find(value => typeof value?.stsTokenManager?.accessToken === 'string');
      if (user) return user.stsTokenManager;
    } catch {} finally { db?.close(); }
    throw Error(t('err.t.login'));
  }
  async function teapotGet(path, base = 'chat/chats/') {
    const session = await teapotToken();
    if (session.expirationTime && session.expirationTime < Date.now()) throw Error(t('err.t.expired'));
    const response = await plaitoonRequest('https://api.teapotchat.com/v1/' + base + path,
      { credentials: 'omit', redirect: 'error', headers: { Authorization: 'Bearer ' + session.accessToken } }, 'err.t.timeout');
    if (response.status === 401) throw Error(t('err.t.expired'));
    if (response.status !== 200) throw Error(t('err.t.status', { n: response.status }));
    try { return await response.json(); } catch { throw Error(t('err.t.format')); }
  }
  // 위젯(JSX) 코드는 방 설정(states)에 있다. 없으면 캐릭터 상세에서 찾는다. 못 읽어도 대화 저장은 그대로 한다(위젯은 값 표로).
  // 같은 방 설정에 페르소나 이름(states.user.user_profile.user_name)도 있다 — {user} 자리와 유저 이름표에 쓴다.
  async function teapotRoomInfo(room, meta) {
    const pick = list => (Array.isArray(list) ? list : [])
      .filter(c => c && c.enabled !== false && /^[A-Za-z_]\w*$/.test(c.name) && typeof c.code === 'string' && c.code.trim())
      .map(c => ({ name: c.name, code: c.code }));
    let components = [], persona = '', detail = null;
    try {
      const states = (await teapotGet(room + '/states'))?.states;
      const name = states?.user?.user_profile?.user_name;
      if (typeof name === 'string') persona = name.trim().slice(0, 80);
      components = pick(states?.jsx_component?.components);
    } catch {}
    try {
      if (meta?.oc_id) detail = await teapotGet(encodeURIComponent(meta.oc_id) + '?include=detail', 'characters/');
    } catch {}
    if (!components.length) components = pick(detail?.jsx_components);
    return { components, persona, cast: teapotCast(detail, meta) };
  }
  // {{char::이름}} 말풍선의 이름 · 그림: 캐릭터 상세의 characters(표시 이름 · 그림), 대표 캐릭터, 방의 캐릭터(티팟 화면과 같은 순서로 덮어씀).
  function teapotCast(detail, meta) {
    const cast = new Map();
    const put = (key, name, image) => {
      const k = teapotCastKey(key);
      if (k && typeof name === 'string' && name.trim()) cast.set(k, { name: name.trim().slice(0, 48), image: typeof image === 'string' ? image : '' });
    };
    for (const c of Array.isArray(detail?.characters) ? detail.characters : []) put(c?.name, c?.display_name || c?.name, c?.image);
    if (detail?.char_name) put(detail.char_name, detail.char_name, detail.image);
    if (meta?.oc_name) put(meta.oc_name, meta.oc_name, meta.oc_image);
    return cast;
  }
  let teapotCache = null;   // { room, meta, components, persona, names, cast, speakers }
  async function teapotPage(id, cursor) {
    const room = encodeURIComponent(id);
    if (teapotCache?.room !== id) {
      const meta = await teapotGet(room + '?include_deleted=true');
      const { components, persona, cast } = await teapotRoomInfo(room, meta);
      teapotCache = { room: id, meta, components, persona, names: new Set(components.map(c => c.name)), cast, speakers: new Map() };
    }
    if (!cursor) teapotCache.speakers = new Map();   // 새로 모을 때마다(앞 저장의 이름이 남지 않게)
    const query = '?limit=' + TEAPOT_PAGE + (cursor ? '&before_index=' + encodeURIComponent(cursor) : '');
    const page = await teapotGet(room + '/messages' + query);
    if (!Array.isArray(page?.messages)) throw Error(t('err.t.format'));
    return teapotRows(page, teapotCache.meta, { names: teapotCache.names, user: teapotCache.persona, cast: teapotCache.cast, speakers: teapotCache.speakers });
  }

  // 티팟 JSX 위젯을 내보낸 HTML 안에서 되살리는 두 조각. 티팟 화면과 같은 방식이다:
  //   바깥 문서가 Babel 로 위젯 코드와 태그를 한 번씩 컴파일해 iframe 에 보낸다.
  //   iframe(sandbox="allow-scripts", 출처 없음)은 React 18 로 그리고 제 높이를 알려 준다.
  // 코드를 못 받거나 그리다 실패하면 iframe 안에 미리 넣어 둔 값 표가 그대로 남는다.
  const JSX_CDN = 'https://unpkg.com/';
  const JSX_PAGE_LIBS = '<script src="' + JSX_CDN + '@babel/standalone@7.26.4/babel.min.js" crossorigin="anonymous"></script>';
  const JSX_PAGE_SCRIPT = `(() => {
  let lib = null, names = null, react;
  const source = () => { try { return JSON.parse(document.getElementById('wih-jsx').textContent); } catch { return []; } };
  // 저장할 때 넣어 둔 React(있으면): 틀이 unpkg 에 못 닿아도 이걸로 살린다
  const reactText = () => {
    if (react === undefined) { try { react = JSON.parse(document.getElementById('wih-react')?.textContent || 'null'); } catch { react = null; } }
    return react;
  };
  const compile = code => Babel.transform(code, { presets: [['typescript', { isTSX: true, allExtensions: true }], 'react'], filename: 'widget.tsx', sourceType: 'script' }).code;   // 위젯 코드는 TypeScript 일 수도 있다
  const frames = new WeakMap();
  const frameOf = win => {
    let hit = win && frames.get(win);
    if (hit && hit.isConnected) return hit;
    for (const f of document.querySelectorAll('iframe.widget-jsx')) {
      if (f.contentWindow) frames.set(f.contentWindow, f);
      if (f.contentWindow === win) hit = f;
    }
    return hit || null;
  };
  addEventListener('message', event => {
    const data = event.data, frame = frameOf(event.source);
    if (!frame || !data || typeof data !== 'object') return;
    if (data.type === 'wih-widget-height') {
      const h = Number(data.height);
      if (h > 0) frame.style.blockSize = Math.min(h, 6000) + 'px';
    } else if (data.type === 'wih-widget-ready') {
      if (data.needReact && !reactText()) return;   // 틀이 아직 unpkg 의 React 를 읽는 중: 준비되면 다시 묻는다
      try {
        if (lib === null) {
          const parts = source().filter(c => /^[A-Za-z_]\\w*$/.test(c.name));
          if (parts.some(c => typeof c.compiled === 'string')) lib = parts.map(c => typeof c.compiled === 'string' ? c.compiled : '');   // 저장할 때 컴파일해 둔 것
          else if (typeof Babel !== 'undefined') lib = parts.map(c => {   // 위젯마다 따로(같은 이름 const 가 부딪치지 않게)
            try { return compile(c.code + '\\n;self[' + JSON.stringify(c.name) + '] = ' + c.name + ';'); } catch (error) { console.warn('[widget]', c.name, error); return ''; }
          });
          else return;   // Babel 을 아직 읽는 중: 틀이 다시 묻는다
          names = parts.map(c => c.name);
        }
        let widget = null;
        try { widget = JSON.parse(frame.dataset.widget); } catch {}
        event.source.postMessage({ type: 'wih-widget-code', lib, names, widget, react: data.needReact ? reactText() : null }, '*');
      } catch (error) { console.warn('[widget]', error); }
    }
  });
})();`;
  const JSX_HEAD = `<meta charset="utf-8"><meta name="color-scheme" content="dark">
<style>html,body{margin:0;padding:0;background:transparent;overflow:hidden;color:#e5e5e5;font:13px/1.45 -apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
.widget-props{border-collapse:collapse}.widget-props caption{text-align:start;font-weight:700;opacity:.7}
.widget-props th,.widget-props td{padding:2px 8px;border:1px solid #555;text-align:start;vertical-align:top}</style>`;
  const JSX_RENDER_CSP = `<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline' https:; img-src https: http: data:; font-src https: data:; script-src 'unsafe-inline' 'unsafe-eval' https://unpkg.com; connect-src https://unpkg.com; base-uri 'none'; form-action 'none'">`;
  const JSX_REACT = `<script src="${JSX_CDN}react@18.3.1/umd/react.production.min.js" crossorigin="anonymous"></script>
<script src="${JSX_CDN}react-dom@18.3.1/umd/react-dom.production.min.js" crossorigin="anonymous"></script>`;
  // 위젯 코드가 기대하는 전역: React 훅, 채팅 보내기(저장본에선 아무 일도 안 함), 직전 메시지
  const JSX_GLOBALS = `for (const name of ['useState', 'useEffect', 'useMemo', 'useRef', 'useCallback', 'useReducer', 'useContext',
    'useLayoutEffect', 'useId', 'useTransition', 'useDeferredValue', 'useSyncExternalStore']) {
    if (typeof React[name] === 'function') self[name] = React[name];
  }
  self.sendToChat = self.sendToReroll = () => {};
  self.getPrevUserMessage = self.getPrevCharMessage = () => '';`;
  // 저장할 때 한 번: 숨은 sandbox iframe 에서 위젯을 모두 그려 HTML 로 돌려받는다(스크립트는 저장본에 남기지 않는다).
  const JSX_RENDER_PAGE = `<!doctype html><html><head>${JSX_RENDER_CSP}${JSX_HEAD}</head><body>
${JSX_REACT}
${JSX_PAGE_LIBS}
<script>(() => {
  const compile = code => Babel.transform(code, { presets: [['typescript', { isTSX: true, allExtensions: true }], 'react'], filename: 'widget.tsx', sourceType: 'script' }).code;   // 위젯 코드는 TypeScript 일 수도 있다
  // MD 용 글: 화면 배치를 따라 한 줄로 놓인 것(가로 flex)은 한 줄로, 블록은 줄을 나눈다. 버튼 · 숨은 것 · 접힌 내용 · 기호뿐인 줄은 뺀다.
  const SKIP = /^(BUTTON|SVG|INPUT|TEXTAREA|SELECT|OPTION|SCRIPT|STYLE|NOSCRIPT|CANVAS|VIDEO|AUDIO|IFRAME|TEMPLATE)$/;
  const textOf = node => {
    if (node.nodeType === 3) return node.textContent.replace(/\\s+/g, ' ');
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toUpperCase();
    if (SKIP.test(tag) || node.getAttribute('role') === 'button' || node.getAttribute('aria-hidden') === 'true') return '';
    if (tag === 'BR') return '\\n';
    const css = getComputedStyle(node);
    if (css.display === 'none' || css.visibility === 'hidden') return '';   // 투명(opacity 0)은 나타나는 움직임일 때가 많아 센다
    let kids = [...node.childNodes];
    if (tag === 'DETAILS' && !node.open) kids = kids.filter(kid => kid.nodeType === 1 && kid.tagName.toUpperCase() === 'SUMMARY');
    const row = /flex/.test(css.display) && !/column/.test(css.flexDirection);
    const out = [];
    let line = '';
    for (const kid of kids) {
      const text = textOf(kid);
      if (text === '\\n') { out.push(line); line = ''; continue; }
      if (!text.trim()) { if (!row && text) line += ' '; continue; }
      const block = kid.nodeType === 1 && !/^(inline|contents)/.test(getComputedStyle(kid).display);
      if (row) line += (line.trim() ? ' ' : '') + text.trim();
      else if (block) { if (line.trim()) out.push(line); out.push(text); line = ''; }
      else line += text;
    }
    if (line.trim()) out.push(line);
    return out.join('\\n');
  };
  const widgetText = box => textOf(box).split('\\n').map(line => line.replace(/\\s+/g, ' ').trim())
    .filter(line => /[\\p{L}\\p{N}]/u.test(line)).join('\\n');
  addEventListener('message', async event => {
    const data = event.data;
    if (event.source !== parent || !data || data.type !== 'wih-render' || !Array.isArray(data.items)) return;
    let out = [], compiled = [], react = null;
    try {
      ${JSX_GLOBALS}
      // '화면에 보이면 시작'하는 위젯도 바로 그리게: 모든 상자가 보인다고 알린다(저장용 그림에서만)
      self.IntersectionObserver = class { constructor(callback) { this.callback = callback; }
        observe(target) { setTimeout(() => this.callback([{ isIntersecting: true, intersectionRatio: 1, target }], this), 0); }
        unobserve() {} disconnect() {} takeRecords() { return []; } };
      const allowed = new Set();
      for (const part of Array.isArray(data.lib) ? data.lib : []) {   // 위젯마다 따로 컴파일 · 실행, 이름은 전역으로
        let code = '';
        if (part && /^[A-Za-z_]\\w*$/.test(part.name)) {
          try { code = compile(String(part.code) + '\\n;self[' + JSON.stringify(part.name) + '] = ' + part.name + ';'); (0, eval)(code); allowed.add(part.name); } catch {}
        }
        compiled.push(code);   // 저장본은 이 컴파일된 코드를 그대로 쓴다(열 때 Babel 이 필요 없다)
      }
      // 위젯이 머리(head)에 넣는 <style> 은 그 위젯 이름에만 붙인다(남의 위젯 스타일까지 모든 틀에 싣지 않게).
      const before = new Set(document.head.querySelectorAll('style'));
      const owned = new Map(), seen = new Set(before);
      const boxes = data.items.map(item => {
        const box = document.createElement('div');
        box.style.display = 'flow-root';   // 안쪽 여백까지 높이에 넣는다
        document.body.append(box);
        try {
          const widget = item && allowed.has(item.name) ? self[item.name] : null;
          if (typeof widget !== 'function') throw Error('no widget');
          const root = ReactDOM.createRoot(box);
          ReactDOM.flushSync(() => root.render(React.createElement(widget, item.props && typeof item.props === 'object' ? item.props : {})));
        } catch { box.dataset.failed = '1'; }
        const fresh = [...document.head.querySelectorAll('style')].filter(style => !seen.has(style));
        fresh.forEach(style => seen.add(style));
        if (fresh.length && item) owned.set(item.name, (owned.get(item.name) || '') + fresh.map(style => style.outerHTML).join(''));
        return box;
      });
      await new Promise(done => setTimeout(done, 400));   // 처음 한 번 도는 효과(시계 · 애니메이션 시작값)까지
      const late = [...document.head.querySelectorAll('style')].filter(style => !seen.has(style)).map(style => style.outerHTML).join('');
      out = boxes.map((box, i) => box.dataset.failed || !box.innerHTML.trim() ? null
        : { html: (owned.get(data.items[i]?.name) || '') + late + box.innerHTML, text: widgetText(box), height: Math.ceil(box.getBoundingClientRect().height) });
    } catch {}
    // React 글을 저장본에 함께 넣으려고 받아 둔다(방금 읽은 것이라 캐시에서 온다). 못 받으면 저장본은 예전처럼 unpkg 에서 읽는다.
    // 받기는 5초까지만: 늦으면 꾸러미 없이(예전 방식) 보내고, 이미 그린 그림은 그대로 쓴다. MD 저장은 받지 않는다.
    if (data.react) {
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 5000);
      try {
        react = await Promise.all(${JSON.stringify(['react@18.3.1/umd/react.production.min.js', 'react-dom@18.3.1/umd/react-dom.production.min.js'])}
          .map(path => fetch(${JSON.stringify('https://unpkg.com/')} + path, { signal: stop.signal }).then(r => r.ok ? r.text() : Promise.reject(Error(r.status)))));
      } catch { react = null; } finally { clearTimeout(timer); }
    }
    parent.postMessage({ type: 'wih-rendered', html: out, compiled, react }, '*');
  });
  let tries = 0;
  const ready = () => {
    if (typeof ReactDOM !== 'undefined' && typeof Babel !== 'undefined') parent.postMessage({ type: 'wih-render-ready' }, '*');
    else if (tries++ < 200) setTimeout(ready, 100);
  };
  ready();
})();<\/script></body></html>`;
  // 위젯들 → Map(tag → { html: 안전하게 거른 HTML, text: 화면 글, height: 그린 높이 px }). 실패 · 시간 초과면 빈 Map(값 표로 대신한다).
  // pack: 저장본에 넣을 React 를 받을지(HTML 저장일 때만)
  function teapotPrerender(components, widgets, timeout = 30000, pack = false) {
    const byTag = new Map();
    for (const widget of widgets) if (typeof widget?.tag === 'string' && widget.tag && !byTag.has(widget.tag)) byTag.set(widget.tag, widget);
    const unique = [...byTag.keys()];
    if (!components?.length || !unique.length || !document.body) return Promise.resolve(new Map());
    return new Promise(resolve => {
      const frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.setAttribute('aria-hidden', 'true');
      frame.tabIndex = -1;
      frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:720px;height:600px;border:0;opacity:0;pointer-events:none';
      let finished = false, sent = false;
      const finish = (list, compiled, react) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        frame.remove();
        const drawn = new Map();
        (Array.isArray(list) ? list : []).forEach((item, i) => {
          if (i >= unique.length || !item || typeof item.html !== 'string') return;
          const html = safeWidgetHtml(item.html, { allowStyle: true });
          const height = Math.min(Math.max(Math.round(Number(item.height) || 0), 0), 6000);
          if (html.trim()) drawn.set(unique[i], { html, text: typeof item.text === 'string' ? item.text.slice(0, 20000) : '', height });
        });
        // 저장본을 인터넷 없이 · 빨리 살리는 꾸러미: 컴파일된 위젯 코드 + React 두 파일. 모양이 이상하면 쓰지 않는다(예전 방식).
        const texts = Array.isArray(react) && react.length === 2 && react.every(text => typeof text === 'string' && text.length > 1000 && text.length < 600000) ? react : null;
        const code = Array.isArray(compiled) && compiled.length === components.length ? components.map((c, i) => ({ name: c.name, compiled: typeof compiled[i] === 'string' ? compiled[i] : '' })) : null;
        if (texts && code?.some(c => c.compiled)) drawn.offline = { react: texts, lib: code };
        resolve(drawn);
      };
      const onMessage = event => {
        if (event.source !== frame.contentWindow || !event.data || typeof event.data !== 'object') return;
        if (event.data.type === 'wih-render-ready' && !sent) {
          sent = true;
          const items = unique.map(tag => ({ name: byTag.get(tag).name, props: byTag.get(tag).props || {} }));
          frame.contentWindow.postMessage({ type: 'wih-render', lib: components.map(c => ({ name: c.name, code: c.code })), items, react: pack }, '*');
        } else if (event.data.type === 'wih-rendered') finish(event.data.html, event.data.compiled, event.data.react);
      };
      const timer = setTimeout(() => finish([]), timeout);
      window.addEventListener('message', onMessage);
      frame.srcdoc = JSX_RENDER_PAGE;
      document.body.append(frame);
    });
  }
  // offline: 저장본에 React · 컴파일된 코드가 들어 있다 → 틀은 unpkg 를 읽지 않고 바깥 문서에서 받는다.
  function jsxFrame(fallback, offline = false) {
    return `<!doctype html><html><head>${JSX_HEAD}</head>
<body><div id="root">${fallback}</div>
${offline ? '' : JSX_REACT}
<script>(() => {
  const root = document.getElementById('root'), fallback = root.innerHTML;
  const height = () => parent.postMessage({ type: 'wih-widget-height', height: Math.ceil(document.body.scrollHeight) }, '*');
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(height).observe(document.body);
  height();
  let done = false, tries = 0;
  addEventListener('message', event => {
    const data = event.data;
    if (done || event.source !== parent || !data || data.type !== 'wih-widget-code') return;
    if (typeof ReactDOM === 'undefined' && Array.isArray(data.react)) {
      for (const text of data.react) { try { (0, eval)(String(text)); } catch (error) { console.warn('[widget]', error); } }
    }
    if (typeof ReactDOM === 'undefined') return;
    done = true;
    try {
      ${JSX_GLOBALS}
      for (const code of [].concat(data.lib)) { try { if (code) (0, eval)(code); } catch (error) { console.warn('[widget]', error); } }
      const widget = data.widget;
      const allowed = Array.isArray(data.names) ? data.names : null;
      if (!widget || typeof widget.name !== 'string' || !/^[A-Za-z_]\\w*$/.test(widget.name) || (allowed && !allowed.includes(widget.name)) || typeof self[widget.name] !== 'function') throw Error('no widget');
      const element = React.createElement(self[widget.name], widget.props && typeof widget.props === 'object' ? widget.props : {});
      class Guard extends React.Component {
        constructor(props) { super(props); this.state = { failed: false }; }
        static getDerivedStateFromError() { return { failed: true }; }
        render() { return this.state.failed ? React.createElement('div', { dangerouslySetInnerHTML: { __html: fallback } }) : this.props.children; }
      }
      ReactDOM.createRoot(root).render(React.createElement(Guard, null, element));
      setTimeout(height, 60);
    } catch (error) { root.innerHTML = fallback; height(); }
  });
  // 폰에서는 React · Babel 을 읽는 데 오래 걸릴 수 있어 1분까지 묻는다. React 가 없으면 바깥 문서에 달라고 한다.
  // 꾸러미 저장본은 React 를 바깥 문서에 달라고 한다. 예전 방식은 unpkg 에서 React 를 다 읽은 뒤에만 묻는다.
  const ready = () => {
    if (done || tries++ > 240) return;
    if (${offline ? 'true' : "typeof ReactDOM !== 'undefined'"}) parent.postMessage({ type: 'wih-widget-ready', needReact: typeof ReactDOM === 'undefined' }, '*');
    setTimeout(ready, 250);
  };
  ready();
})();<\/script></body></html>`;
  }

  // 저장할 때 화면 말풍선에서 지금 쓰는 대사 · 지문 색을 읽는다(사람마다 설정이 다르다). 못 읽은 칸은 빼고 기본값에 맡긴다.
  let colorPaint = null;
  function hexColor(value) {
    if (!value || typeof CSS === 'undefined' || !CSS.supports('color', value)) return '';
    if (!colorPaint) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      colorPaint = canvas.getContext('2d', { willReadFrequently: true });
    }
    if (!colorPaint) return '';
    colorPaint.clearRect(0, 0, 1, 1);
    colorPaint.fillStyle = value;
    colorPaint.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = colorPaint.getImageData(0, 0, 1, 1).data;
    if (!a) return '';
    return '#' + [r, g, b, ...(a < 255 ? [a] : [])].map(n => n.toString(16).padStart(2, '0')).join('');
  }
  const ownText = el => [...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim());
  function commonColor(elements, skip = '') {
    const count = new Map();
    const list = elements.length > 120 ? elements.slice(-120) : elements;
    for (const el of list) {
      if (!ownText(el)) continue;
      const color = getComputedStyle(el).color;
      if (color && color !== skip) count.set(color, (count.get(color) || 0) + 1);
    }
    return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  }
  const within = (boxes, selector) => boxes.flatMap(box => [...box.querySelectorAll(selector)]);
  function pageColors() {
    const read = {};
    try {
      if (TEAPOT) {   // 문단 = 대사색, 문단 속 span(별표 지문) = 지문색. 답 속 HTML 카드(테두리 · 배경 style)는 빼고 센다.
        const card = (el, box) => {
          for (let node = el; node && node !== box; node = node.parentElement) if (/border|background/i.test(node.getAttribute('style') || '')) return true;
          return false;
        };
        const plain = (boxes, selector) => boxes.flatMap(box => [...box.querySelectorAll(selector)].filter(el => !card(el, box)));
        const pair = boxes => {
          const dialogue = commonColor(plain(boxes, 'p'));
          const narration = commonColor(plain(boxes, 'p span').filter(el => !/\btext-fg-brand\b/.test(el.className)), dialogue);
          return [dialogue, narration];
        };
        [read.dialogue, read.narration] = pair([...document.querySelectorAll('[data-capture-speaker="llm"]')]);
        [read.user, read.userNarration] = pair([...document.querySelectorAll('[data-capture-speaker="user"]')]);
      } else if (CAVEDUCK) {   // 캐릭터 · 지문은 CSS 변수, 유저 대사는 그 사람이 고른 색(인라인 style)
        const root = getComputedStyle(document.documentElement);
        const used = name => commonColor([...document.querySelectorAll('span[style*="' + name + '"]')]) || root.getPropertyValue(name).trim();
        read.dialogue = used('--color-char-message');
        read.narration = read.userNarration = used('--color-desc-message');
        read.user = commonColor([...document.querySelectorAll('div[id^="chat-message-"] span.hyphens-auto[style^="color: "]')]
          .filter(el => !/var\(/.test(el.getAttribute('style')))) || root.getPropertyValue('--color-user-message').trim();
      } else if (ROFAN) {   // 캐릭터 글 = 턴 안 div.mt-1, 유저 글 = 그 밖의 p. i(별표 지문) = 지문색, 나머지 색 span = 대사색
        const turns = [...document.querySelectorAll('div[data-turn="true"]')];
        const pair = boxes => {
          const narration = commonColor(within(boxes, 'i'));
          return [commonColor(within(boxes, 'span[style*="color"]'), narration), narration];
        };
        [read.dialogue, read.narration] = pair(within(turns, 'div.mt-1'));
        [read.user, read.userNarration] = pair(within(turns, 'p').filter(el => !el.closest('.mt-1')));
      }
    } catch {}
    const colors = {};
    for (const [key, value] of Object.entries(read)) { const hex = hexColor(value); if (hex) colors[key] = hex; }
    return colors;
  }

  // 케이브덕: 같은 사이트 API라 로그인 쿠키는 브라우저가 붙인다(스크립트는 읽지 않는다).
  async function caveduckPage(id, cursor) {
    const query = '?page_size=' + CAVEDUCK_PAGE + (cursor ? '&chat_id=' + encodeURIComponent(cursor) : '');
    const response = await plaitoonRequest('/api/chat/sessions/' + encodeURIComponent(id) + '/chats' + query,
      { headers: { Accept: 'application/json' } }, 'err.c.timeout');
    if (response.status === 401 || response.status === 403) throw Error(t('err.c.login'));
    if (response.status !== 200) throw Error(t('err.c.status', { n: response.status }));
    let page;
    try { page = await response.json(); } catch { throw Error(t('err.c.format')); }
    if (!Array.isArray(page?.chats)) throw Error(t('err.c.format'));
    return caveduckRows(page);
  }

  // 로판AI: 같은 사이트 API라 로그인 쿠키는 브라우저가 붙인다(스크립트는 읽지 않는다).
  // 인사말 · 이름 · 표정 그림은 방 화면 HTML에서 한 번만 읽는다. 화면 안 다른 값은 쓰지 않고 버린다.
  let rofanCache = null;   // { room, setup }
  async function rofanPage(id, cursor) {
    if (rofanCache?.room !== id) {
      const response = await plaitoonRequest('/chat/' + encodeURIComponent(id), { headers: { Accept: 'text/html' } }, 'err.r.timeout');
      const setup = rofanSetup(response.ok ? await response.text() : '');
      rofanCache = { room: id, setup };
    }
    const response = await plaitoonRequest('/api/chat/GetChatLogs', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId: id, beforeTimestamp: cursor || null, limit: ROFAN_PAGE })
    }, 'err.r.timeout');
    if (response.status === 401 || response.status === 403) throw Error(t('err.r.login'));
    if (response.status !== 200) throw Error(t('err.r.status', { n: response.status }));
    let logs;
    try { logs = await response.json(); } catch { throw Error(t('err.r.format')); }
    if (logs !== null && !Array.isArray(logs)) throw Error(t('err.r.format'));
    return rofanRows(logs, rofanCache.setup);
  }

  function requestPage(id, cursor) {
    if (PLAITOON) return plaitoonPage(id, cursor);
    if (TEAPOT) return teapotPage(id, cursor);
    if (CAVEDUCK) return caveduckPage(id, cursor);
    if (ROFAN) return rofanPage(id, cursor);
    const cookie = document.cookie.split(/;\s*/).find(c => c.startsWith('access_token='));
    if (!cookie) throw Error(t('err.login'));
    const url = new URL('https://crack-api.wrtn.ai/crack-gen/v3/chats/' + encodeURIComponent(id) + '/messages');
    url.searchParams.set('limit', '300');
    if (cursor) url.searchParams.set('cursor', cursor);
    let token = cookie.slice(13);
    try { token = decodeURIComponent(token); } catch {}
    return new Promise((resolve, reject) => GM_xmlhttpRequest({
      method: 'GET', url: url.href, timeout: 30000, redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, platform: 'web' },
      onload(r) {
        if (r.status !== 200) return reject(Error(t('err.status', { n: r.status })));
        try {
          const page = JSON.parse(r.responseText).data;
          if (!Array.isArray(page?.messages)) throw Error();
          resolve(page);
        } catch { reject(Error(t('err.format'))); }
      },
      onerror: () => reject(Error(t('err.network'))),
      ontimeout: () => reject(Error(t('err.timeout')))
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
        throw Error(rows.length ? t('err.partial', { n: rows.length.toLocaleString(), msg: error.message }) : error.message);
      }
      active();
      for (const m of page.messages) {
        if (!m?._id) throw Error(t('err.noId'));
        if (seen.has(m._id)) continue;
        seen.add(m._id);
        const body = content(m.content);
        const { hudTurn, turn, hudLabel } = detectTurns(body, matchHUD);
        const row = { id: m._id, groupId: m.messageGroupId ?? m.groupId, body,
          role: m.role === 'user' ? '유저' : m.role === 'assistant' ? 'AI' : (m.role || 'AI'), hudTurn, turn, hudLabel };
        if (Array.isArray(m.widgets) && m.widgets.length) row.widgets = m.widgets;
        if (continuation && !joinBrokenPair(row, continuation, repair, matchHUD)) return rows.reverse();
        rows.push(row);
        if (continuation) continuation = row;
        else if (m._id === stopId) {
          if ((!repair?.join && !repair?.images) || row.role !== 'AI' ||
            readHeader(body.split(/\r?\n/, 12), matchHUD)) return rows.reverse();
          continuation = row;
        }
      }
      message(t('readingN', { n: rows.length.toLocaleString() }));
      cursor = page.nextCursor;
      if (cursor && cursors.has(cursor)) throw Error(t('err.loop'));
      if (cursor) { cursors.add(cursor); await pause(300); }
    } while (cursor);
    if (!rows.length) throw Error(t('err.noMessages'));
    return rows.reverse();
  }

  function findStart(rows, anchor, useGroupEnd = false) {
    if (anchor.id) return rows.findIndex(r => r.id === anchor.id);
    if (anchor.turn) {
      const at = rows.findIndex(r => r.groupId === anchor.groupId);
      if (at < 0 || !useGroupEnd) return at;
      let last = at;
      while (rows[last + 1]?.groupId === anchor.groupId) last++;
      return last;
    }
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
    if (endIndex < 0) throw Error(t('err.endLink'));
    if (endIndex < startIndex) throw Error(t('err.endBefore'));
    return endIndex + 1; // slice의 끝은 제외되므로 체크한 메시지까지 포함한다.
  }

  function exportTitle() {
    if (PLAITOON) {
      // 화면 폭에 따라 머리글이 둘(모바일 · 넓은 화면)이고 하나는 숨어 있다. 글이 있는 첫 제목을 쓴다.
      for (const heading of document.querySelectorAll('h1')) {
        const title = heading.textContent.trim();
        if (title) return title;
      }
      return t('title.plaitoon');
    }
    if (TEAPOT) {
      // 방 이름이 따로 있으면 그것, 아니면 머리글의 캐릭터 이름.
      const name = teapotCache?.room === room && typeof teapotCache.meta?.chat_name === 'string' ? teapotCache.meta.chat_name.trim() : '';
      return name || document.querySelector('header h1')?.textContent.trim() || t('title.teapot');
    }
    if (CAVEDUCK) {
      // 머리글 왼쪽, 그림 없이 글만 있는 버튼이 캐릭터 이름이다.
      for (const button of document.querySelectorAll('header button')) {
        const title = button.querySelector('svg') ? '' : button.textContent.trim();
        if (title) return title;
      }
      return t('title.caveduck');
    }
    if (ROFAN) {
      // 화면 제목은 '<캐릭터> x <내 이름> | 로판 AI' 꼴이다. 캐릭터 이름을 쓴다.
      const name = rofanCache?.room === room ? rofanCache.setup.char.trim() : '';
      const head = document.title.replace(/\s*\|[^|]*$/, '');
      const cut = head.lastIndexOf(' x ');
      return name || (cut > 0 ? head.slice(0, cut) : head).trim() || t('title.rofan');
    }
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
      || document.title.trim() || t('title.fallback');
  }

  async function download(rows, format, range, matchHUD, repair, characterName) {
    const title = exportTitle();
    // 내 캐릭터 이름 칸이 비었으면 티팟 페르소나 이름(MD 는 이름을 쓰지 않는다)
    if (format !== 'md' && !characterName?.trim() && TEAPOT && teapotCache?.room === room && teapotCache.persona) characterName = teapotCache.persona;
    const mime = { md:'text/markdown', html:'text/html', txt:'text/plain' }[format];
    const stats = {};
    const components = TEAPOT && teapotCache?.room === room ? teapotCache.components : [];
    const opts = { site: TEAPOT ? 'teapot' : CAVEDUCK ? 'caveduck' : ROFAN ? 'rofan' : '', colors: TURN_BUBBLE ? pageColors() : null, widgets: !widgetsOff(), diagnostics: diagnosticsOn(),
      avatars: TEAPOT && teapotCache?.room === room ? teapotCache.speakers : null,
      jsx: components?.length ? { components, frame: jsxFrame, script: JSX_PAGE_SCRIPT, scripts: JSX_PAGE_LIBS } : null,
      htmlColors: format === 'html' ? savedHtmlColors() : null };
    if ((format === 'html' || format === 'md') && opts.jsx && opts.widgets) {
      const widgets = rows.flatMap(row => row.role === '유저' || !Array.isArray(row.widgets) ? [] : row.widgets.filter(w => w?.kind === 'jsx'));
      if (widgets.length) { message(t('widget.drawing')); opts.jsx.rendered = await teapotPrerender(components, widgets, 30000, format === 'html'); }
    }
    const url = URL.createObjectURL(new Blob([serialize(rows, format, title, matchHUD, stats, repair, characterName, lang, opts)], {type: mime + ';charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = saveName(title, format, new Date(), SITE_KEY);
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return stats;
  }

  function update() {
    $('#anchor').textContent = start ? t('anchor.set', { preview: start.preview }) : t('anchor.none');
    $('#anchor').classList.toggle('set', !!start);
    $('#end-anchor').textContent = end ? t('end.set', { preview: end.preview }) : t('end.none');
    $('#end-anchor').classList.toggle('set', !!end);
    $('#clear-end').disabled = busy || !end;
    $('#html-character').disabled = busy;
    $('section').classList.toggle('busy', busy);
    $('#from').disabled = busy || !start;
    $('#all').textContent = end ? t('all.toEnd') : t('all');
    $('#all').disabled = $('#choices').disabled = busy;
    $('#byTurn').disabled = busy || !$('#number').value.trim();
    document.querySelectorAll('label[data-ctlog]').forEach(el => {
      const selection = el.dataset.ctlog === 'end' ? end : start;
      el.firstChild.checked = selection?.groupId === groupKey(el.closest(group));
      el.firstChild.disabled = busy;
    });
  }

  function decorate() {
    if (!room || $('section').hidden) return;
    document.querySelectorAll(group).forEach(el => {
      const key = groupKey(el);
      if (!key || el.querySelector('[data-ctlog-controls]')) return;
      const controls = document.createElement('div');
      controls.dataset.ctlogControls = '';
      controls.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 6px';
      for (const [edge, title] of [['start', t('mark.start')], ['end', t('mark.end')]]) {
        const box = document.createElement('input'), tag = document.createElement('label');
        box.type = 'checkbox'; tag.dataset.ctlog = edge;
        box.checked = (edge === 'end' ? end : start)?.groupId === key;
        box.disabled = busy;
        box.style.cssText = 'margin:0;width:14px;height:14px;accent-color:#6c5ce7;cursor:pointer';
        tag.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 8px;' +
          'border:1px solid rgba(127,117,170,.45);border-radius:999px;font:12px/1.4 system-ui,sans-serif;color:inherit;' +
          'opacity:.85;cursor:pointer;user-select:none';
        tag.append(box, title);
        tag.onclick = event => event.stopPropagation();
        box.onchange = () => {
          const body = !box.checked ? '' : PLAITOON
            ? Array.from(el.querySelectorAll('.markdown-container'), part => part.innerText).join('\n')
            : TEAPOT ? (el.querySelector('[data-capture-speaker="llm"]') || el).innerText
            : CAVEDUCK ? el.innerText
            : ROFAN ? (el.lastElementChild || el).innerText
            : el.querySelector('.wrtn-markdown')?.innerText || '';
          // 플레이툰 말풍선은 원문 ID를 그대로 갖고 있어 본문 대조 없이 바로 찾는다.
          // 티팟 · 케이브덕 말풍선 하나 = 턴 하나(유저 + AI). 시작은 그 턴의 첫 메시지, 끝은 마지막 메시지다.
          const selected = box.checked ? {
            ...(PLAITOON ? { id: key } : TURN_BUBBLE ? { turn: true } : {}), groupId: key, body,
            preview: body.trim().slice(0, 60) || t('preview.fallback')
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
      new Option(label(r, lang) + ' · ' + r.body.replace(/\s+/g, ' ').slice(0, 85), r.id)));
    $('#choices').value = start?.id || '';
    message(t('search.count', { n: matches.length }));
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
      message(t('err.hudInput'));
      return;
    }
    const active = () => { if (id !== roomId() || generation !== version) throw Error(t('err.roomChanged')); };
    busy = true; update(); message(t('reading'));
    try {
      const stopId = action === 'from' && !endSelection ? anchor?.id : null;
      const rowsRead = await history(id, active, matchHUD, stopId, repair);
      active();
      if (!stopId) list = rowsRead;
      if (action === 'list') { options(); return; }
      let index = 0, named = null;
      if (action === 'turn') {
        const matches = rowsRead.filter(r => r.role === 'AI' && r.hudTurn === number);
        if (!matches.length) throw Error(t('err.turnNotFound', { n: number }));
        if (matches.length > 1) {
          $('#query').value = '#' + number; $('#search').open = true; options();
          throw Error(t('err.turnDup'));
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
          throw Error(t('err.noLink'));
        }
      }
      const endBoundary = findEndBoundary(rowsRead, index, endSelection);
      const selectedRows = selectExportRows(rowsRead, index, endBoundary, repair, matchHUD);
      const rows = [];
      for (const row of selectedRows) {
        const body = cleanBody(row.body, cleaning);
        if (body === row.body || body.trim()) rows.push({...row, body});
      }
      if (!rows.length) throw Error(t('err.empty'));
      const short = row => label(row, lang).replace(' · ', '');
      const fromLabel = action === 'all' ? t(endSelection ? 'file.fromStart' : 'file.all') : t('file.from', { label: short(named || selectedRows[0]) });
      const range = endSelection ? fromLabel + '-' + t('file.to', { label: short(selectedRows.at(-1)) }) : fromLabel;
      const stats = await download(rows, format, range, matchHUD, repair, characterName);
      message(summary(rows.length, format, stats, lang));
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
    if (row) { start = { id: row.id, groupId: row.groupId || row.id, preview: label(row, lang) + ' · ' + row.body.slice(0, 45) }; update(); }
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
  $('#lang').onchange = () => {
    langChoice = $('#lang').value;
    try { localStorage.setItem(langKey, langChoice); } catch {}
    message('');
    applyLang();
  };
  window.addEventListener('languagechange', () => { if (langChoice === 'auto') applyLang(); });
  applyLang();
  host.hidden = true; syncRoom();
  let frame = 0;
  let needsPlace = false, needsDecorate = false;
  const toolButton = HEADER_SITE ? inputTool : 'button[aria-label="상황 추가"], #cbe-launch, div[role="button"]';
  new MutationObserver(records => {
    const hidden = $('section').hidden;
    if (room !== roomId()) needsPlace = needsDecorate = true;
    const scanNodes = list => {
      for (let i = 0; i < list.length; i++) {
        const node = list[i];
        // 화면이 입력창을 다시 그리며 저장 버튼을 떼어 내면 다시 붙인다.
        if (node === plus && !plus.isConnected) needsPlace = true;
        // 케이브덕은 처음 그린 뒤 body 를 다시 맞추며 낯선 자식(패널 상자)을 떼어 낸다 → 다시 붙인다.
        if (node === host && !host.isConnected) needsPlace = true;
        if (node.nodeType !== 1 || node === dock || node === plus || node === host) continue;
        if (!hidden && !needsDecorate && (node.matches(group) || node.querySelector(group))) needsDecorate = true;
        if (!needsPlace && (node.matches(toolButton) || node.querySelector(toolButton))) needsPlace = true;
        if (needsPlace && (hidden || needsDecorate)) return;
      }
    };
    for (const record of records) {
      if (needsPlace && (hidden || needsDecorate)) break;
      const target = record.target;
      if (target === host || target === dock || target === plus || target.closest?.('[data-ctlog-controls]')) continue;
      if (record.type === 'attributes') {
        if (!needsPlace && !target.closest(group) && (target.contains(dock) || target.contains(plus) ||
          target.matches(toolButton) || target.querySelector(toolButton))) needsPlace = true;
        continue;
      }
      if (target.closest(group)) continue; // Streaming text inside a message does not replace controls.
      scanNodes(record.addedNodes);
      if (!(needsPlace && (hidden || needsDecorate))) scanNodes(record.removedNodes);
    }
    if (frame || (!needsPlace && (hidden || !needsDecorate))) return;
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
