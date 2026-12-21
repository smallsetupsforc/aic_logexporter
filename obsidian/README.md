# Obsidian에서 Reader MD 읽기

크랙 발췌기의 **MD**로 저장한 로그를 Obsidian의 읽기 보기에서 열 때 사용하는 스니펫과 이미지 표시 플러그인입니다.

## 리더 스니펫

1. Obsidian의 **설정 → 외형 → CSS 스니펫**에서 스니펫 폴더를 엽니다. 기본 설정 폴더를 쓰는 경우 볼트의 `.obsidian/snippets/`입니다.
2. [wih-reader-plain.css](./snippets/wih-reader-plain.css)를 그 폴더에 복사합니다. 따뜻한 색을 쓰려면 [wih-reader-warm.css](./snippets/wih-reader-warm.css)도 함께 복사합니다.
3. CSS 스니펫을 새로 불러오고 복사한 항목을 켭니다. Reader MD를 열어 **읽기 보기**로 바꾸면 HUD 제목, 지문·대사, 유저 카드에 스타일이 적용됩니다.

Reader MD에는 `cssclasses`의 `wih-reader` 값이 자동으로 들어갑니다. 기존 노트에도 아래 속성을 추가해 동일한 스타일을 적용할 수 있습니다.

```yaml
cssclasses:
  - wih-reader
```

티팟 · 케이브덕 · 로판AI에서 저장한 MD에는 `wih-site-teapot` · `wih-site-caveduck` · `wih-site-rofan` 클래스가 함께 붙습니다. 이 스니펫은 어두운 테마에서 그 사이트 화면과 같은 대사 · 지문 색(`*별표*` = 지문)을 쓰고, 밝은 테마에서는 같은 색 계열을 진하게 써서 대사와 지문이 갈려 보이게 합니다(HTML 저장본과 같은 색). 답 끝의 위젯 표(턴 · 일시 · 날씨 · 장소)는 작은 글씨로 보이고, 게시판 같은 위젯의 접힌 칸(`> [!widget]-`)은 펴면 작고 흐린 글씨로 보입니다.

따뜻한 색 스니펫은 Obsidian의 밝은 테마와 어두운 테마를 따라갑니다. 별도로 Style Settings 플러그인을 쓰는 경우, **Widget Inserted HTML Reader plain** 항목에서 본문 크기와 행간 등을 조절할 수 있습니다. [Obsidian CSS 스니펫 안내](https://obsidian.md/help/snippets)

## 예전에 저장한 노트 정리

1.12.3 전에 저장한 노트는 머리 속성 이름이 예전 것이고, 점검용 숫자도 들어 있습니다. 노트 정리 도구로 한꺼번에 새 규칙에 맞출 수 있습니다.

**브라우저에서 (설치 없음)**: [노트 정리 도구 열기](https://smallsetupsforc.github.io/aic_logexporter/migrate-notes.html) → 노트 폴더 고르기 → 목록 확인 → 고치기. 노트는 내 컴퓨터 밖으로 나가지 않습니다. 크롬 · 엣지 · 웨일 같은 크롬 계열 브라우저에서는 고른 폴더에 바로 고쳐 쓰고(처음에 폴더 수정 허용을 한 번 묻습니다), 다른 브라우저에서는 고친 노트를 zip으로 받아 노트 폴더에 덮어씁니다. 아래 옵션은 화면의 체크 칸으로 고릅니다.

**Node.js로**: [tools/migrate-notes.cjs](../tools/migrate-notes.cjs)도 같은 일을 합니다. [Node.js](https://nodejs.org/)가 필요합니다.

```sh
node tools/migrate-notes.cjs "<노트 폴더>"                    # 바뀔 노트만 보여 줍니다 (아무것도 안 고침)
node tools/migrate-notes.cjs "<노트 폴더>" --write            # 실제로 고칩니다
node tools/migrate-notes.cjs "<노트 폴더>" --write --rename   # 파일 이름도 제목_YYYY-MM-DD_HH-mm.md 로 바꿉니다
```

- 머리에 `reader_format: plain-v1`이 있거나 `cssclasses`에 리더 클래스가 있는 노트만 고칩니다. 하위 폴더도 봅니다. `.obsidian` 폴더 안은 건드리지 않습니다.
- `cssclasses`는 `wih-reader` · `wih-site-<사이트>`로 바꾸고, `reader_format` · `exporter` · HUD 턴 범위만 남깁니다. 메시지 수 · 대사 글리프 · 보정 수 · 읽은 색, 그 전 변환기(`converter_version`)가 적던 점검용 값은 지웁니다.
- `tags` · `aliases` · `작품명`처럼 내가 넣은 속성은 그대로 둡니다(한글 · 띄어쓰기 · 따옴표가 든 이름도). 이것까지 지우려면 `--clear-all`을 붙입니다. 머리 속성을 제대로 읽지 못한 노트는 건드리지 않습니다.
- `--rename`은 옛 이름(`제목_방ID_구간_시각.md`)에 든 시각을 내 컴퓨터 시각으로 바꿔 새 이름을 만듭니다. 같은 분이 겹치면 ` (1)`을 붙입니다. 이름을 바꾸면 그 노트를 가리키던 `[[링크]]`가 끊길 수 있습니다.
- 고친 노트의 원본은 노트 폴더 안 `.wih-backup-<시각>/`에 같은 경로로 보관합니다. 결과를 확인한 뒤 지워도 됩니다.
- 두 번 돌려도 이미 고친 노트는 다시 고치지 않습니다.
- 고치기 직전에 노트를 다시 읽습니다. 미리 본 뒤 노트가 바뀌었거나, 새 이름 자리에 파일이 생겼으면 아무것도 고치지 않고 알려 줍니다. 이미 있는 파일은 덮어쓰지 않습니다.

## Image Visibility Toggle 수동 설치

1. [image-visibility-toggle](./plugins/image-visibility-toggle/) 폴더를 볼트의 `.obsidian/plugins/`에 복사합니다. 최종 폴더 안에 `main.js`, `manifest.json`, `styles.css`가 함께 있어야 합니다.
2. Obsidian을 다시 연 뒤 **설정 → 커뮤니티 플러그인 → 설치된 플러그인**에서 **Image Visibility Toggle**을 켭니다. [Obsidian 플러그인 활성화 안내](https://docs.obsidian.md/Plugins/Getting%20started/Build%20a%20plugin#Step%203%3A%20Enable%20the%20plugin)
3. 리본이나 노트의 눈 아이콘으로 이미지와 이미지 링크를 숨기거나 다시 표시합니다. 플러그인 설정에서 이미지 표시 크기를 본문 너비의 10–100%로 지정할 수 있습니다.

플러그인의 설정은 각 볼트에 저장됩니다. 숨김과 너비 조정은 화면에만 적용됩니다.
