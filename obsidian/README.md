# Obsidian에서 Reader MD 읽기

크랙 발췌기의 **MD**로 저장한 로그를 Obsidian의 읽기 보기에서 열 때 사용하는 스니펫과 이미지 표시 플러그인입니다.

## 리더 스니펫

1. Obsidian의 **설정 → 외형 → CSS 스니펫**에서 스니펫 폴더를 엽니다. 기본 설정 폴더를 쓰는 경우 볼트의 `.obsidian/snippets/`입니다.
2. [cracksafe-reader-plain.css](./snippets/cracksafe-reader-plain.css)를 그 폴더에 복사합니다. 따뜻한 색을 쓰려면 [cracksafe-reader-warm-ui-v11.css](./snippets/cracksafe-reader-warm-ui-v11.css)도 함께 복사합니다.
3. CSS 스니펫을 새로 불러오고 복사한 항목을 켭니다. Reader MD를 열어 **읽기 보기**로 바꾸면 HUD 제목, 지문·대사, 유저 카드에 스타일이 적용됩니다.

Reader MD에는 `cssclasses`의 `cracksafe-reader` 값이 자동으로 들어갑니다. 기존 노트에도 아래 속성을 추가해 동일한 스타일을 적용할 수 있습니다.

```yaml
cssclasses:
  - cracksafe-reader
```

티팟 · 케이브덕 · 로판AI에서 저장한 MD에는 `cs-site-teapot` · `cs-site-caveduck` · `cs-site-rofan` 클래스가 함께 붙습니다. 이 스니펫은 어두운 테마에서 그 사이트 화면과 같은 대사 · 지문 색(`*별표*` = 지문)을 쓰고, 밝은 테마에서는 같은 색 계열을 진하게 써서 대사와 지문이 갈려 보이게 합니다(HTML 저장본과 같은 색). 답 끝의 위젯 표(턴 · 일시 · 날씨 · 장소)는 작은 글씨로 보이고, 게시판 같은 위젯의 접힌 칸(`> [!widget]-`)은 펴면 작고 흐린 글씨로 보입니다.

따뜻한 색 스니펫은 Obsidian의 밝은 테마와 어두운 테마를 따라갑니다. 별도로 Style Settings 플러그인을 쓰는 경우, **CrackSafe Reader plain** 항목에서 본문 크기와 행간 등을 조절할 수 있습니다. [Obsidian CSS 스니펫 안내](https://obsidian.md/help/snippets)

## Image Visibility Toggle 수동 설치

1. [image-visibility-toggle](./plugins/image-visibility-toggle/) 폴더를 볼트의 `.obsidian/plugins/`에 복사합니다. 최종 폴더 안에 `main.js`, `manifest.json`, `styles.css`가 함께 있어야 합니다.
2. Obsidian을 다시 연 뒤 **설정 → 커뮤니티 플러그인 → 설치된 플러그인**에서 **Image Visibility Toggle**을 켭니다. [Obsidian 플러그인 활성화 안내](https://docs.obsidian.md/Plugins/Getting%20started/Build%20a%20plugin#Step%203%3A%20Enable%20the%20plugin)
3. 리본이나 노트의 눈 아이콘으로 이미지와 이미지 링크를 숨기거나 다시 표시합니다. 플러그인 설정에서 이미지 표시 크기를 본문 너비의 10–100%로 지정할 수 있습니다.

플러그인의 설정은 각 볼트에 저장됩니다. 숨김과 너비 조정은 화면에만 적용됩니다.
