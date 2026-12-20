# aic_logexporter

[한국어](README.md) · [English](README.en.md) · [日本語](README.ja.md) · 中文

轻松保存 AI 聊天记录。

**Crack · 按回合保存记录** 是一个用户脚本，可将 Crack、[Plaitoon](https://www.plaitoon.com)、[Teapot](https://teapotchat.com)、[Caveduck](https://caveduck.io) 或 [Rofan AI](https://rofan.ai) 当前聊天的全部记录或指定范围保存为 Markdown、HTML 或 TXT。保存的 Reader MD 可以用附带的 [Obsidian 阅读配置](./obsidian/README.md)（说明为韩文）打开。

## 安装

1. 打开 [logexporter.user.js](https://raw.githubusercontent.com/smallsetupsforc/aic_logexporter/main/logexporter.user.js)，在 Tampermonkey 中安装。如果之前以旧文件名（`CrackTurnExport.user.js`）安装，下次更新时会自动换到新地址。
2. 登录 Crack、Plaitoon、Teapot、Caveduck 或 Rofan AI，打开或刷新聊天。
3. 在聊天界面打开 **按回合保存记录**。

如果是从本地文件安装的，用上面的链接再安装一次，之后即可检查更新。

## 使用

- **保存整个聊天** 会保存全部记录。
- 在消息上勾选 **从这里** 和 **到这里**，会保存包含两端的范围。不选终点则保存到聊天末尾。
- 在 **从 HUD 回合开始** 中输入回合数。如果无法自动找到，可以指定 HUD 格式，如 `T(0)` 或 `0턴`（在回合数的位置填 `0` 或 `{turn}`）。
- **修复中断的输出** 可以合并被拆成多条的续写、修复被截断的图片链接，并在 Markdown 中闭合未闭合的代码块、引号和强调。

| 格式 | 内容 |
| --- | --- |
| MD | 整理了回合标题和说话人标记的 `plain-v1` Reader Markdown |
| HTML | 可在文件内切换小说式和聊天式的独立 HTML |
| TXT | 可直接粘贴到 [Mongmongup](https://sung-undarum.github.io/Mongmongup/)（韩文摘录图片制作工具）原文框的文本 |

文件名为 `标题_YYYY-MM-DD_HH-mm.md`（本机时间，精确到分钟）。同一分钟内再次保存时，浏览器会加上 ` (1)`。MD 开头属性只保留阅读器用到的：`cssclasses`、`reader_format`、`exporter` 和 HUD 回合范围（`source_start_hud_turn` · `source_end_hud_turn`）。1.12.3 之前保存的笔记可以在浏览器中用[笔记整理工具](https://smallsetupsforc.github.io/aic_logexporter/migrate-notes.html)（韩文界面），或用 `node tools/migrate-notes.cjs "<笔记文件夹>"` 一次更新（先只预览，加 `--write` 才真正修改；详见韩文的 [Obsidian 说明](./obsidian/README.md)）。

TXT 按 Mongmongup 逐行读取的规则整理。它会去掉 `[AI · #3]` 这样的标题行、HUD 行、已闭合的代码块（状态栏）和引用符号 `>`，把对白行统一为 `名字｜"对白"`，并去掉 `*叙述*` 的星号（只要出现三处星号，Mongmongup 就会把星号以外的内容全部当作对白）。在你自己的消息里，以引号开头的行前会加上 **我的角色名**（留空则为 `用户`），让它被读作你的对白。如果名字不符合 Mongmongup 的命名规则（14 个字符以内、最多两个词、不含标点），则使用 `用户`。

保存 HTML 时填写 **我的角色名**，你的消息会显示这个名字；留空则显示 `用户`。对方回复的标题只显示 `#42`、`T-IF+4` 这样的回合标记，没有回合信息时直接从正文开始。

## 语言

面板会根据浏览器语言（通常跟随操作系统）在韩语、英语、日语、中文中选择，其他语言显示为英语。也可以在面板右上角自行选择，所选语言下次仍会保留。保存文件中的文字（用户名牌、HTML 的阅读方式切换、文件名中的范围）也跟随同一语言。聊天正文和 MD 前置元数据（front matter）的键名不随语言改变。

## Plaitoon、Teapot、Caveduck 与 Rofan AI

- 保存按钮（耙子图标）在输入框下方的按钮行（Plaitoon 在 `*` 和 `/` 后，Teapot 在添加图片后，Caveduck 在左侧按钮组末尾，Rofan AI 在右侧 `*` 前）。在 Crack 上，同样的耙子按钮出现在输入框的添加情境按钮旁边。找不到这个位置时，会浮在页面右下角。
- Plaitoon 正文里的 `{{image:…}}` 角色图片会换成真实的图片地址。
- Teapot 的一个气泡就是一个回合（你的输入 + 回复），所以 **从这里** 和 **到这里** 也按回合选择。开场白也会一起保存；编辑或重新生成过的回复按页面上显示的保存。`{{img::…}}` 变成图片段落，`<br>` 变成换行。作者的状态栏标签（如 `<StatusBar … />` 这样的 JSX 小组件）会在保存 HTML 时按页面样子预先绘制，离线也能看到。小组件代码和 React 也打包进文件，离线打开也会重新绘制，按钮也能使用（绘制失败时显示数值表）。
- Caveduck 的一个气泡也是一个回合，开场白也会一起保存。表情图片放在回复开头作为图片段落。作者的状态栏和玩家小组件会在 HTML 中按页面样子绘制。
- Teapot · Caveduck · Rofan AI 的小组件在 **MD** 中以回合 · 日期时间 · 天气 · 地点表格放在回复末尾（只放有值的格子）。放不进表格的 Teapot 小组件（如留言板）会把保存时绘制出的文字放进折叠框（`> [!widget]- 名称`）。页面上折叠着的帖子只保留标题行。直接写在回复里的 HTML（如 Caveduck 社区快捷指令的 ```` ```html ```` 留言板、状态卡片）在 HTML 中按网站样子绘制，在 MD 中转成文字放进同样的折叠框（TXT 中省略）。不想要时，打开 **导出整理 → 不导出聊天小组件**。暂时还不读取 Rofan AI 的追踪器。
- 这三个网站用 `*星号*` 表示叙述。MD 保留星号并加上 `wih-site-<网站>` 类，[阅读片段](./obsidian/README.md) 会在深色主题下按网站的颜色区分台词和叙述。保存 HTML 时会从页面气泡读取你自己选的台词 · 叙述颜色并原样使用（读不到时用网站默认色），浅色模式下用同色系的深色。回复里用 HTML 写的状态卡片，在 HTML 中按网站样子画在原位置，MD 中转成文字折叠框，TXT 中省略。
- Rofan AI 的一个气泡也是一个回合，开场白也会一起保存。正文中的 `{{user}}` 和 `{{char}}` 会像页面上一样替换成名字，表情图片放在回复开头作为图片段落。开场白、名字和表情图片通过再读取一次聊天页面获得。
- 场景标题行 `**└ 地点 | 登场人物**` 不当作说话人，保留为一行粗体；TXT 中会写成 `[└ 地点 | 登场人物]`。AI 写的 `유저 | "对白"`（用户）行在 TXT 中换成 **我的角色名**。

## 记录与设置

脚本使用浏览器中已登录的会话读取（在 Teapot 上，只在发送请求时读取网站保存在浏览器中的登录令牌，不会写入文件；在 Plaitoon、Caveduck 和 Rofan AI 上由浏览器附带登录 Cookie）当前聊天的消息，并以浏览器下载的方式保存结果。HTML 不加载任何外部查看器库。如果不想包含远程图片，请打开 **导出整理 → 删除图片 Markdown 和标签**。记录文件可能包含对话正文、聊天标题和图片地址，请与公开的源代码分开保存。

## 开发检查

请在 Node.js 22 或以上版本中运行以下命令。测试使用示例文本和模拟响应。

```sh
node --check logexporter.user.js
node tests/turn-export.test.cjs
```
