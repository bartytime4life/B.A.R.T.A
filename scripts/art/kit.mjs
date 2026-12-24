// Drawing helpers for the pictures in docs/art. Text becomes outlines, so a
// picture looks the same on every computer and needs no font there.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const opentype = require('opentype.js');
const fonts = Object.fromEntries([400, 500, 600, 700].map(weight => {
  const file = readFileSync(require.resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff`));
  return [weight, opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))];
}));

// Each app keeps its color in every picture. The sets were checked for contrast
// and for the common kinds of color blindness on both backgrounds.
export const themes = {
  light: {
    name:'light', card:'#ffffff', wash:'#f5f7f5', band:'#eef4f0', line:'#dee6e2', rule:'#c5d3cd',
    ink:'#192f2c', dim:'#566b65', soft:'#7d918a', accent:'#126855', brand:'#103b34', brandInk:'#ffffff', lime:'#cdf58b',
    good:'#e3f4eb', goodInk:'#17674a', bad:'#fce9e5', badInk:'#a23824', warn:'#fcf1d9', warnInk:'#7d4f10',
    late:'#c0341f', soon:'#e39a2f', later:'#2f9c7c', none:'#b1c1bb', onSoon:'#33240b', onLater:'#06231b', onNone:'#24403a',
    sales:'#7a5af0', desk:'#1f8a6d', purchasing:'#e07b2a', shipping:'#2f7fd6', ledger:'#c2477f', operations:'#5b716c', central:'#5b716c'
  },
  dark: {
    name:'dark', card:'#12211e', wash:'#182a26', band:'#1a2f2a', line:'#29423b', rule:'#3c574f',
    ink:'#e9f3ef', dim:'#a5bab3', soft:'#7f978f', accent:'#6fd0ae', brand:'#1b5a4c', brandInk:'#ffffff', lime:'#cdf58b',
    good:'#173d31', goodInk:'#8fe0bf', bad:'#46231d', badInk:'#ffb6a6', warn:'#43331a', warnInk:'#f3cf8c',
    late:'#cc4631', soon:'#cd9130', later:'#35a585', none:'#5f776f', onSoon:'#20160a', onLater:'#06231b', onNone:'#ffffff',
    sales:'#9785f2', desk:'#2f9d7e', purchasing:'#d9782f', shipping:'#4b94e0', ledger:'#d6619a', operations:'#64807a', central:'#8ba39b'
  }
};

export const icons = {
  sales:'M20 13l-7 7a2 2 0 0 1-2.8 0L3 12.8V4h8.8L20 10.2a2 2 0 0 1 0 2.8zM7.6 8.1h.01',
  desk:'M3 20V9.5l6 3.8V9.5l6 3.8V4h4l1.6 16zM7.5 16.5h.01M12 16.5h.01M16.5 16.5h.01',
  purchasing:'M3 4h2.4l2.3 11h10.4L20.6 7.5H6.2M9 19.5h.01M17 19.5h.01',
  shipping:'M2 6h12v10.5H9M2 6v10.5h1.5M14 10h4l4 3.7v2.8h-1.7M8.7 17a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0zM19.9 17a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0zM14 10v6.5',
  ledger:'M5 3h14v18l-2.8-1.7L13.4 21 12 20l-1.4 1-2.8-1.7L5 21zM9 8h6M9 12h6',
  operations:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0M15.5 15.5 21 21M7.8 10.6l1.9 1.9 3.5-4',
  central:'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  maintenance:'M20.3 7.4a5.2 5.2 0 0 1-6.9 6l-6 6a2 2 0 0 1-2.8-2.8l6-6a5.2 5.2 0 0 1 6-6.9l-2.9 2.9.6 2.8 2.8.6z',
  safety:'M12 3l7.5 2.7v5.6c0 4.5-3 8-7.5 9.7-4.5-1.7-7.5-5.2-7.5-9.7V5.7zM8.7 12l2.4 2.4 4.3-4.8',
  training:'M12 5 2 9.6l10 4.6 10-4.6zM6.2 11.8v4.3c0 1.4 2.6 2.6 5.8 2.6s5.8-1.2 5.8-2.6v-4.3M22 9.6v5.2',
  folder:'M3 5.5h6l2 2.5h10v11H3z', person:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.5 20.5a7.5 7.5 0 0 1 15 0',
  check:'M5 12.5l4.5 4.5L19 7', lock:'M6 11h12v9.5H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  monitor:'M3 4h18v12H3zM8 20.5h8M12 16v4.5', phone:'M7 2.5h10v19H7zM11 18.5h2',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6.5V12l3.5 2.2', stop:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M5 5l14 14',
  search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0M15.5 15.5 21 21',
  refresh:'M20 4v6h-6M20 10a8 8 0 1 0-1 7', list:'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  note:'M4 4h16v12l-4 4H4zM16 20v-4h4M8 9h8M8 13h4', gear:'M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  play:'M7 4.5v15l12-7.5z', trash:'M4 6.5h16M9 6.5V4h6v2.5M6 6.5l1 14h10l1-14M10 10.5v6M14 10.5v6',
  file:'M6 2.5h8l4 4V21.5H6zM14 2.5v4h4', plus:'M12 5v14M5 12h14'
};

const n = value => String(Math.round(value * 100) / 100);
const attrs = list => Object.entries(list).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) =>
  ` ${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${typeof v === 'number' ? n(v) : v}"`).join('');
const xml = text => text.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);

export function measure(text, { size = 14, weight = 500, spacing = 0 } = {}) {
  return fonts[weight].getAdvanceWidth(text, size, { kerning:true, letterSpacing:spacing });
}

export class Sheet {
  constructor(width, height, theme, { title, description, style = '' }) {
    Object.assign(this, { width, height, theme, title, description, style, glyphs:new Map(), body:[] });
  }
  add(markup) { this.body.push(markup); return this; }
  group(options, draw) { this.add(`<g${attrs(options)}>`); draw(); return this.add('</g>'); }
  rect(x, y, width, height, { r = 0, ...rest } = {}) { return this.add(`<rect${attrs({ x, y, width, height, rx:r || undefined, ...rest })}/>`); }
  circle(cx, cy, r, rest = {}) { return this.add(`<circle${attrs({ cx, cy, r, ...rest })}/>`); }
  path(d, { fill = 'none', ...rest } = {}) { return this.add(`<path${attrs({ d, fill, ...rest })}/>`); }
  line(x1, y1, x2, y2, stroke = this.theme.line, width = 1, rest = {}) {
    return this.path(`M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`, { stroke, strokeWidth:width, ...rest });
  }
  text(text, x, y, { size = 14, weight = 500, fill = this.theme.ink, anchor = 'start', spacing = 0, opacity } = {}) {
    const font = fonts[weight], width = measure(text, { size, weight, spacing });
    const left = x - (anchor === 'middle' ? width / 2 : anchor === 'end' ? width : 0);
    const uses = [];
    font.forEachGlyph(text, 0, 0, font.unitsPerEm, { kerning:true, letterSpacing:spacing }, (glyph, at) => {
      const key = weight + ':' + glyph.index;
      if (!this.glyphs.has(key)) {
        const d = glyph.getPath(0, 0, font.unitsPerEm).toPathData(0);
        this.glyphs.set(key, d && { id:'g' + this.glyphs.size.toString(36), d });
      }
      const drawn = this.glyphs.get(key);
      if (drawn) uses.push(`<use href="#${drawn.id}"${Math.round(at) ? ` x="${Math.round(at)}"` : ''}/>`);
    });
    this.add(`<g${attrs({ fill, opacity })} transform="translate(${n(left)} ${n(y)}) scale(${Number((size / font.unitsPerEm).toFixed(6))})">${uses.join('')}</g>`);
    return width;
  }
  // Break a sentence into lines that fit. Returns the baseline after the last line.
  words(text, x, y, width, options = {}) {
    const { size = 14, leading = Math.round(size * 1.45) } = options;
    let line = '';
    const lines = [];
    for (const word of text.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (line && measure(next, options) > width) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
    lines.forEach((l, i) => this.text(l, x, y + i * leading, options));
    return y + lines.length * leading;
  }
  icon(name, x, y, size = 20, stroke = this.theme.ink, width = 1.8) {
    return this.add(`<path d="${icons[name]}" fill="none" stroke="${stroke}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24)})"/>`);
  }
  mark(x, y, size = 40, { field = '#c6f381', ink = '#133e35' } = {}) {
    return this.add(`<g transform="translate(${n(x)} ${n(y)}) scale(${n(size / 40)})"><rect width="40" height="40" rx="11" fill="${field}"/>` +
      `<path d="M12 12h9q7 0 7 8t-7 8h-3" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>` +
      `<circle cx="12" cy="12" r="4.5" fill="${ink}"/><circle cx="14" cy="28" r="4.5" fill="${ink}"/></g>`);
  }
  // A rounded label. Returns its width so that the next one can follow it.
  pill(text, x, y, { size = 12, weight = 600, fill = this.theme.good, ink = this.theme.goodInk, stroke, pad = 9, height = 23, dot = false, anchor = 'start' } = {}) {
    const width = measure(text, { size, weight }) + pad * 2 + (dot ? 11 : 0);
    const left = x - (anchor === 'middle' ? width / 2 : anchor === 'end' ? width : 0);
    this.rect(left, y, width, height, { r:height / 2, fill, stroke });
    if (dot) this.circle(left + pad + 3, y + height / 2, 3, { fill:ink });
    this.text(text, left + pad + (dot ? 11 : 0), y + height / 2 + size * .36, { size, weight, fill:ink });
    return width;
  }
  arrow(x1, y1, x2, y2, stroke = this.theme.rule, width = 2, head = 6) {
    const angle = Math.atan2(y2 - y1, x2 - x1), side = turn => [x2 - head * Math.cos(angle - turn), y2 - head * Math.sin(angle - turn)];
    const [a, b] = [side(.6), side(-.6)];
    return this.path(`M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}M${n(a[0])} ${n(a[1])}L${n(x2)} ${n(y2)}L${n(b[0])} ${n(b[1])}`,
      { stroke, strokeWidth:width, strokeLinecap:'round', strokeLinejoin:'round' });
  }
  // A dot that follows a line. It is hidden for people who ask for less motion.
  traveler(d, seconds, fill = this.theme.accent) {
    this.style += '@media (prefers-reduced-motion:reduce){.go{display:none}}';
    return this.add(`<circle class="go" r="5" fill="${fill}"><animateMotion dur="${seconds}s" repeatCount="indefinite" calcMode="linear" path="${d}"/>` +
      `<animate attributeName="opacity" dur="${seconds}s" repeatCount="indefinite" values="0;1;1;0" keyTimes="0;.04;.95;1"/></circle>`);
  }
  // The frame every diagram and chart shares.
  frame(eyebrow, title, note) {
    const { theme:t, width, height } = this;
    this.edge = this.body.length;
    this.rect(.5, .5, width - 1, height - 1, { r:16, fill:t.card, stroke:t.line });
    this.text(eyebrow.toUpperCase(), 32, 41, { size:11.5, weight:700, fill:t.accent, spacing:.09 });
    this.text(title, 32, 70, { size:23, weight:700, spacing:-.022 });
    if (note) this.text(note, 32, 94, { size:14, weight:400, fill:t.dim });
    return this;
  }
  // Redraw the frame once the content has decided how tall it is.
  fit() {
    const rest = this.body.splice(this.edge + 1);
    this.body.length = this.edge;
    this.rect(.5, .5, this.width - 1, this.height - 1, { r:16, fill:this.theme.card, stroke:this.theme.line });
    this.body.push(...rest);
    return this;
  }
  toString() {
    const defs = [...this.glyphs.values()].filter(Boolean).map(({ id, d }) => `<path id="${id}" d="${d}"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.width} ${this.height}" width="${this.width}" height="${this.height}" role="img" aria-labelledby="t d">` +
      `<title id="t">${xml(this.title)}</title><desc id="d">${xml(this.description)}</desc>` +
      (this.style ? `<style>${this.style}</style>` : '') + `<defs>${defs}</defs>\n${this.body.join('\n')}\n</svg>\n`;
  }
}
