# aic_logexporter

[한국어](README.md) · English · [日本語](README.ja.md) · [中文](README.zh.md)

Save your AI chat logs with less hassle.

**Crack · Turn log export** is a userscript that saves the current chat on Crack, [Plaitoon](https://www.plaitoon.com), [Teapot](https://teapotchat.com) [Caveduck](https://caveduck.io) or [Rofan AI](https://rofan.ai), in full or a chosen range, as Markdown, HTML or TXT. You can open the Reader MD with the included [Obsidian reader setup](./obsidian/README.md) (guide in Korean).

## Install

1. Open [logexporter.user.js](https://raw.githubusercontent.com/smallsetupsforc/aic_logexporter/main/logexporter.user.js) and install it in Tampermonkey. If you installed it under the old name (`CrackTurnExport.user.js`), the next update moves it to the new address on its own.
2. Log in to Crack, Plaitoon, Teapot, Caveduck or Rofan AI and open (or reload) a chat.
3. Open **Turn log export** in the chat.

If you installed from a local file, install once from the link above so that Tampermonkey can check for updates.

## Use

- **Save whole chat** saves the entire log.
- Check **Start here** and **End here** on messages to save that range, both ends included. Without an end point it saves to the end of the chat.
- Under **From HUD turn**, enter a turn number. If the turn isn't found automatically, give the HUD format, such as `T(0)` or `0턴` (put `0` or `{turn}` where the turn number goes).
- **Repair cut-off output** joins a reply that was split into several messages, fixes cut-off image links, and closes unclosed code blocks, quotes and emphasis in Markdown.

| Format | What you get |
| --- | --- |
| MD | `plain-v1` Reader Markdown with turn headings and speaker marks |
| HTML | A standalone HTML file that switches between novel and chat layouts |
| TXT | Text you can paste straight into the source box of [Mongmongup](https://sung-undarum.github.io/Mongmongup/) (a Korean excerpt-image maker) |

Files are named `title_YYYY-MM-DD_HH-mm.md` (your computer’s local time, to the minute). If you save again in the same minute, the browser adds ` (1)`. The MD header keeps only what the reader uses: `cssclasses`, `reader_format`, `exporter` and the HUD turn range (`source_start_hud_turn` · `source_end_hud_turn`). Notes saved before 1.12.3 can be updated in one go in your browser with the [note migration tool](https://smallsetupsforc.github.io/aic_logexporter/migrate-notes.html) (Korean UI), or with `node tools/migrate-notes.cjs "<notes folder>"` (preview first, then `--write`; see the [Obsidian guide](./obsidian/README.md), in Korean).

TXT follows the line-by-line rules Mongmongup reads with. It leaves out header lines such as `[AI · #3]`, the HUD line, closed code blocks (status windows) and `>` quote marks. Dialogue lines become `Name｜"line"`, and `*narration*` asterisks are removed (Mongmongup reads everything outside asterisks as dialogue once it sees only three of them). In your own messages, lines that start with a quote get **My character** (blank = `User`) in front, so they read as your lines. A name that doesn't fit Mongmongup's name rules (14 characters, at most two words, no punctuation) falls back to `User`.

With HTML, **My character** becomes the name on your messages; blank shows `User`. The other side's messages show only the turn mark, such as `#42` or `T-IF+4`, or start straight with the text when there is no turn information.

## Language

The panel follows your browser language (which usually follows your OS) and picks Korean, English, Japanese or Chinese; any other language shows English. You can also pick one at the top right of the panel, and the choice is remembered. Text inside saved files (the user label, the HTML layout switch, the range in the file name) follows the same language. The log itself and the MD front-matter keys never change with the language.

## Plaitoon, Teapot, Caveduck and Rofan AI

- The save button (rake icon) sits in the button row under the message box (after `*` and `/` on Plaitoon, after attach photo on Teapot, at the end of the left button group on Caveduck, before the right-hand `*` on Rofan AI). On Crack the same rake button sits next to the add-situation button in the message box. If that spot isn't found, it floats at the bottom right.
- On Plaitoon, `{{image:…}}` character pictures become their real image addresses.
- On Teapot one bubble is one turn (your input + the reply), so **From here** and **Up to here** pick whole turns. The greeting is saved too, and edited or rerolled replies are saved as shown. `{{img::…}}` becomes an image paragraph, and `<br>` a line break. Creator status tags (JSX widgets such as `<StatusBar … />`) are drawn into the HTML when you save, so they show as on screen even offline. The widget code and React are packed into the file too, so even offline they are redrawn and their buttons work (if drawing fails, a table of values).
- On Caveduck one bubble is also one turn, and the greeting is saved too. The expression picture becomes an image paragraph at the top of the reply. Creator status and player widgets are drawn in HTML as on screen.
- In **MD**, Teapot · Caveduck · Rofan AI widgets become a turn · date & time · weather · place table at the end of the reply (only cells with a value). Teapot widgets that don’t fit that table (such as message boards) go in as a folded callout (`> [!widget]- name`) with the text of the widget as drawn when you save. Posts folded on screen give only their title line. HTML written straight into a reply (such as a Caveduck Community shortcut board in a ```` ```html ```` block, or a status card) is drawn as on the site in HTML, and turned into text in the same kind of folded callout in MD (left out of TXT). To leave them out, turn on **Export cleanup → Leave out chat widgets**. Rofan AI trackers are not read yet.
- On these three sites `*asterisks*` mark narration. MD keeps the asterisks and adds a `wih-site-<site>` class, so the [reader snippet](./obsidian/README.md) colours dialogue and narration like the site in dark themes. When saving HTML, the dialogue and narration colours you picked are read from the chat on screen and used as they are (the site defaults if they can’t be read), with darker shades in light mode. Status cards written as HTML inside a reply are drawn in place in HTML like on the site, turned into a folded text callout in MD, and left out of TXT.
- On Rofan AI one bubble is also one turn, and the greeting is saved too. `{{user}}` and `{{char}}` in the text are replaced with the names, as on screen, and the expression picture becomes an image paragraph at the top of the reply. The greeting, names and pictures come from reading the chat page once more.
- Scene header lines `**└ place | cast**` are not read as speakers; they stay one bold line, and TXT wraps them as `[└ place | cast]`. A `유저 | "line"` (user) line written by the AI gets **My character** in TXT.

## Logs and settings

The script reads the current chat's messages using the session you're logged in with in the browser (on Teapot it reads the login token the site keeps in the browser only to make the request, and never writes it to a file; on Plaitoon, Caveduck and Rofan AI the browser sends the login cookie), and saves the result as a normal browser download. The HTML file loads no outside viewer library. To leave out remote images, turn on **Export cleanup → Remove image Markdown and tags**. Log files can contain the conversation, the chat title and image addresses, so keep them apart from public sources.

## Development checks

Run these with Node.js 22 or later. The tests use sample text and mock responses.

```sh
node --check logexporter.user.js
node tests/turn-export.test.cjs
```
