const { Plugin, PluginSettingTab, Setting, MarkdownView, Notice, setIcon } = require('obsidian');
const { Decoration, ViewPlugin } = require('@codemirror/view');
const HIDDEN = 'ivt-images-hidden';
const BUTTON = 'ivt-toggle-button';
const SCALED = 'ivt-images-scaled';
const ALIGNED = 'ivt-images-aligned';
const WIDTH = '--ivt-image-width';

function normalizeImageSize(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 100;
  return Math.min(100, Math.max(10, Math.round(value)));
}

class ImageVisibilitySettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    const setting = new Setting(containerEl)
      .setName('이미지 표시 크기')
      .setDesc('노트 본문 너비 기준 최대 이미지 너비 (10~100%). 작은 이미지는 확대하지 않습니다. 100%는 원래 크기 제한으로 복원합니다. 원문과 테마의 이미지 정렬을 유지합니다.');
    let slider, valueLabel;
    setting.addSlider(component => {
      slider = component;
      component.setLimits(10, 100, 5).setValue(this.plugin.imageSize).setDynamicTooltip()
        .onChange(value => {
          this.plugin.setImageSize(value);
          if (valueLabel) valueLabel.textContent = `${this.plugin.imageSize}%`;
        });
    });
    valueLabel = setting.controlEl.createSpan({text: `${this.plugin.imageSize}%`, cls: 'ivt-size-value'});
    setting.addExtraButton(button => button.setIcon('rotate-ccw').setTooltip('기본값 100%로 복원').onClick(() => {
      this.plugin.setImageSize(100);
      slider.setValue(100);
      valueLabel.textContent = '100%';
    }));
  }
}

const READING = '.markdown-preview-view, .markdown-reading-view, .markdown-rendered';
const LINK_CLASS = 'ivt-image-link';
const TEXT_CLASS = 'ivt-image-text';


// Image destinations only: do not hide ordinary web pages or note links.
function isImageTarget(value) {
  const target = String(value || '').trim().replace(/^<|>$/g, '');
  if (/^data:image\//i.test(target)) return true;
  let decoded = target;
  try { decoded = decodeURIComponent(target); } catch (_) {}
  const path = decoded.split(/[?#|]/, 1)[0].trim();
  return /\.(?:avif|bmp|gif|ico|jpe?g|jfif|png|svg|tiff?|webp|heic|heif|apng)$/i.test(path)
    || /^https?:\/\//i.test(decoded) && /[?&](?:format|fm|ext|image_format)=(?:avif|gif|jpe?g|png|webp|svg)(?:[&#]|$)/i.test(decoded);
}

const MD_IMAGE_RE = /(!?)\[(?:\\.|[^\]\\])*\]\(\s*(<[^>\n]+>|(?:\\.|[^\s()\\]|\([^()\n]*\))*)(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^()\n]*\)))?\s*\)/g;
const WIKI_IMAGE_RE = /!?\[\[([^\]\n]+)\]\]/g;
const HTML_REF_IMAGE_RE = /<img\b(?:"[^"]*"|'[^']*'|[^'">])*\s*\/?>|!\[(?:\\.|[^\]\\])*\]\[[^\]\n]*\]/gi;
const BARE_URL_RE = /<https?:\/\/[^\s<>]+>|https?:\/\/[^\s<>\[\]"']+/gi;
const FAST_IMAGE_HINT = /[[\<]|https?:\/\//i;

function imageRanges(line) {
  if (!line || !FAST_IMAGE_HINT.test(line)) return [];
  const ranges = [];
  const add = (start, end) => ranges.push([start, end]);
  // Markdown inline images, including remote URLs with no filename extension.
  // Also ordinary Markdown links whose destination is recognizably an image.
  if (line.includes('[')) {
    for (const m of line.matchAll(MD_IMAGE_RE)) {
      if (m[1] || isImageTarget(m[2])) add(m.index, m.index + m[0].length);
    }
    // Obsidian attachment links/embeds; leave audio, PDFs and note embeds alone.
    for (const m of line.matchAll(WIKI_IMAGE_RE)) {
      if (isImageTarget(m[1])) add(m.index, m.index + m[0].length);
    }
  }
  // HTML image tags and Markdown reference-image syntax.
  if (line.includes('<') || line.includes('![')) {
    for (const m of line.matchAll(HTML_REF_IMAGE_RE)) add(m.index, m.index + m[0].length);
  }
  // Standalone image URLs and autolinks, preserving punctuation outside them.
  if (line.includes('://')) {
    for (const m of line.matchAll(BARE_URL_RE)) {
      let value = m[0];
      if (!value.startsWith('<')) value = value.replace(/[),.;!?]+$/, '');
      if (isImageTarget(value)) add(m.index, m.index + value.length);
    }
  }
  // Combine overlapping matches (e.g. an image URL inside a Markdown image).
  ranges.sort((a,b) => a[0]-b[0] || b[1]-a[1]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length-1];
    if (last && r[0] < last[1]) last[1] = Math.max(last[1], r[1]);
    else if (r[1] > r[0]) merged.push(r);
  }
  return merged;
}

const imageSourceMark = Decoration.mark({class: 'ivt-image-source'});
const imageSourceExtension = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = this.build(view); }
  update(update) {
    if (update.docChanged || update.viewportChanged) this.decorations = this.build(update.view);
  }
  build(view) {
    const result = [], seen = new Set(), doc = view.state.doc;
    for (const range of view.visibleRanges) {
      for (let pos = range.from; pos <= range.to;) {
        const line = doc.lineAt(pos);
        if (!seen.has(line.number)) {
          seen.add(line.number);
          for (const [a,b] of imageRanges(line.text)) result.push(imageSourceMark.range(line.from+a, line.from+b));
        }
        if (line.to >= doc.length) break;
        pos = line.to+1;
      }
    }
    return Decoration.set(result, true);
  }
}, {decorations: value => value.decorations});

// Reading view can create or replace sections after the Markdown postprocessor
// runs. Inspect the live DOM as well as the original Markdown render output.
function markImageLinks(root) {
  const selector = 'a, [data-href].internal-link, [data-href].external-link';
  const links = [...root.querySelectorAll(selector)];
  if (root.matches?.(selector)) links.unshift(root);
  for (const a of links) {
    const label = (a.textContent || '').trim();
    const targets = [a.getAttribute('data-href'), a.getAttribute('href'),
      a.getAttribute('data-url'), a.href];
    const isImage = targets.some(isImageTarget) ||
      (/^(?:https?:\/\/|<https?:\/\/)/i.test(label) && isImageTarget(label)) ||
      !!a.querySelector('img, .image-embed');
    a.classList.toggle(LINK_CLASS, isImage);
  }
  // Some renderers leave bare URLs or image Markdown as plain text, not <a>.
  // Wrap only matching characters, never the surrounding paragraph.
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, 4); // NodeFilter.SHOW_TEXT
  const pending = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement || node.parentElement.closest(
      `a, .${LINK_CLASS}, .${TEXT_CLASS}, script, style, textarea, svg, .image-embed`)) continue;
    const ranges = imageRanges(node.nodeValue || '');
    if (ranges.length) pending.push([node, ranges]);
  }
  for (const [node, ranges] of pending) {
    if (!node.parentNode) continue;
    const value = node.nodeValue;
    const fragment = doc.createDocumentFragment();
    let pos = 0;
    for (const [start, end] of ranges) {
      if (start > pos) fragment.appendChild(doc.createTextNode(value.slice(pos, start)));
      const span = doc.createElement('span');
      span.className = TEXT_CLASS;
      span.textContent = value.slice(start, end);
      fragment.appendChild(span);
      pos = end;
    }
    if (pos < value.length) fragment.appendChild(doc.createTextNode(value.slice(pos)));
    node.parentNode.replaceChild(fragment, node);
  }
}

function scanReading(container) {
  // Use outermost reading roots only (nested Markdown embeds are included).
  for (const root of container.querySelectorAll(READING)) {
    if (root.parentElement?.closest(READING)) continue;
    markImageLinks(root);
  }
}

function clearReading(container) {
  for (const el of container.querySelectorAll(`.${LINK_CLASS}`)) el.classList.remove(LINK_CLASS);
  const touched = new Set();
  for (const el of container.querySelectorAll(`.${TEXT_CLASS}`)) {
    const parent = el.parentNode;
    if (!parent) continue;
    parent.replaceChild(el.ownerDocument.createTextNode(el.textContent || ''), el);
    touched.add(parent);
  }
  for (const parent of touched) parent.normalize();
}

module.exports = class ImageVisibilityToggle extends Plugin {
  async onload() {
    const saved = await this.loadData();
    this.hidden = saved?.hidden === true;
    this.imageSize = normalizeImageSize(saved?.imageSize);
    this.views = new Map();
    this.observers = new Map();
    this.writeQueue = Promise.resolve();
    this.addSettingTab(new ImageVisibilitySettings(this.app, this));
    this.registerEditorExtension(imageSourceExtension);
    this.registerMarkdownPostProcessor(el => { if (!this.unloaded && this.hidden) markImageLinks(el); });
    this.ribbon = this.addRibbonIcon('eye', '이미지 표시 전환', () => this.toggle());
    this.ribbon.classList.add(BUTTON);
    this.addCommand({ id: 'toggle-images', name: '이미지 표시/숨기기', callback: () => this.toggle() });
    this.registerEvent(this.app.workspace.on('layout-change', () => this.sync()));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.sync()));
    this.registerEvent(this.app.workspace.on('file-open', () => this.sync()));
    this.app.workspace.onLayoutReady(() => { if (!this.unloaded) this.sync(); });
    this.updateButton(this.ribbon);
  }

  sync() {
    if (this.unloaded) return;
    const current = new Set();
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view;
      if (!(view instanceof MarkdownView)) continue;
      current.add(view);
      view.containerEl.classList.toggle(HIDDEN, this.hidden);
      this.applyImageSize(view);
      if (this.hidden) {
        this.watchReading(view);
        scanReading(view.containerEl);
      } else {
        this.stopWatching(view);
        clearReading(view.containerEl);
      }
      let button = this.views.get(view);
      if (!button || !view.containerEl.contains(button)) {
        button?.remove();
        button = view.addAction('eye', '이미지 표시 전환', () => this.toggle());
        button.classList.add(BUTTON);
        this.views.set(view, button);
      }
      this.updateButton(button);
    }
    for (const [view, button] of this.views) {
      if (!current.has(view)) {
        this.stopWatching(view);
        view.containerEl.classList.remove(HIDDEN);
        this.clearImageSize(view);
        clearReading(view.containerEl);
        button.remove();
        this.views.delete(view);
      }
    }
    this.updateButton(this.ribbon);
  }

  watchReading(view) {
    if (this.observers.has(view)) return;
    const container = view.containerEl;
    const win = container.ownerDocument.defaultView;
    if (!win?.MutationObserver) return;
    const record = { observer: null, frame: null, win };
    record.observer = new win.MutationObserver(mutations => {
      if (!this.hidden || this.unloaded || record.frame !== null) return;
      const relevant = mutations.some(m => {
        const target = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        if (target?.closest(READING)) return true;
        return [...m.addedNodes].some(n => n.nodeType === 1 &&
          (n.matches(READING) || n.querySelector(READING)));
      });
      if (!relevant) return;
      record.frame = win.requestAnimationFrame(() => {
        record.frame = null;
        if (!this.hidden || this.unloaded || !this.observers.has(view)) return;
        // Avoid reacting to our own DOM-only wrappers.
        record.observer.disconnect();
        try { scanReading(container); }
        finally { if (this.hidden && !this.unloaded && this.observers.has(view)) observe(); }
      });
    });
    const observe = () => record.observer.observe(container, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['href', 'data-href', 'data-url', 'src']
    });
    this.observers.set(view, record);
    observe();
  }

  stopWatching(view) {
    const record = this.observers.get(view);
    if (!record) return;
    record.observer.disconnect();
    if (record.frame !== null) record.win.cancelAnimationFrame(record.frame);
    this.observers.delete(view);
  }

  updateButton(button) {
    if (!button) return;
    setIcon(button, this.hidden ? 'eye-off' : 'eye');
    const label = this.hidden ? '이미지 숨김 · 클릭하여 표시' : '이미지 표시 중 · 클릭하여 숨기기';
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
    button.setAttribute('aria-pressed', String(this.hidden));
    button.classList.toggle('ivt-off', this.hidden);
  }

  toggle() {
    if (this.unloaded) return;
    this.hidden = !this.hidden;
    this.sync();
    new Notice(this.hidden ? '이미지 및 이미지 링크 숨김' : '이미지 및 이미지 링크 표시', 1100);
    this.saveSettings();
  }

  applyImageSize(view) {
    const el = view.containerEl;
    el.classList.remove(ALIGNED); // Remove legacy forced alignment from v1.2.1.
    el.classList.toggle(SCALED, this.imageSize < 100);
    if (this.imageSize < 100) el.style.setProperty(WIDTH, `${this.imageSize}%`);
    else el.style.removeProperty(WIDTH);
  }

  clearImageSize(view) {
    view.containerEl.classList.remove(SCALED, ALIGNED);
    view.containerEl.style.removeProperty(WIDTH);
  }

  setImageSize(value) {
    if (this.unloaded) return;
    this.imageSize = normalizeImageSize(value);
    for (const view of this.views.keys()) this.applyImageSize(view);
    this.saveSettings();
  }

  saveSettings() {
    const snapshot = { hidden: this.hidden, imageSize: this.imageSize };
    this.writeQueue = this.writeQueue.catch(() => {}).then(() => this.saveData(snapshot)).catch(error => {
      console.error('Image Visibility Toggle: settings save failed', error);
      new Notice('이미지 표시 설정을 저장하지 못했습니다.');
    });
  }

  onunload() {
    this.unloaded = true;
    for (const view of this.observers?.keys() || []) this.stopWatching(view);
    for (const [view, button] of this.views || []) {
      view.containerEl.classList.remove(HIDDEN);
      this.clearImageSize(view);
      clearReading(view.containerEl);
      button.remove();
    }
    this.views?.clear();
    this.ribbon?.remove();
  }
};
