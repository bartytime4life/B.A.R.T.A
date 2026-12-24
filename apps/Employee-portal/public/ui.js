// Small helpers shared by the portal and the break-room screen.
import { looks } from './catalog.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

/** Paragraphs, "- " lists, "1. " lists, ## headings, **bold** and links. Everything is escaped first. */
export function rich(source) {
  const inline = s => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+|tel:[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,])/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  return String(source ?? '').replace(/\r/g, '').split(/\n{2,}/).map(block => {
    let out = '', open = '';
    const close = () => { if (open) out += '</' + open + '>'; open = ''; };
    let para = [];
    const flush = () => { if (para.length) out += '<p>' + para.join('<br>') + '</p>'; para = []; };
    for (const line of block.split('\n')) {
      const li = /^\s*(?:([-*•])|\d+[.)])\s+(.*)$/.exec(line), h = /^#{1,4}\s+(.*)$/.exec(line);
      if (li) {
        flush();
        const tag = li[1] ? 'ul' : 'ol';
        if (open !== tag) { close(); out += '<' + tag + '>'; open = tag; }
        out += '<li>' + inline(li[2]) + '</li>';
      } else if (h) { flush(); close(); out += '<h3>' + inline(h[1]) + '</h3>'; }
      else if (line.trim()) { close(); para.push(inline(line)); }
    }
    flush(); close();
    return out;
  }).join('');
}
export const plain = (s, max = 170) => {
  const t = String(s ?? '').replace(/^#{1,4}\s+|\*\*|^\s*[-*•]\s+/gm, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, '') + '…' : t;
};

const at = day => new Date(day + 'T12:00:00');
export const day = (d, style = {}) => d ? at(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...style }) : '';
export const clock = t => t ? new Date('2024-01-01T' + t + ':00').toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
export const clocks = (a, b) => [clock(a), clock(b)].filter(Boolean).join(' to ');
export const initials = name => String(name ?? '?').split(/\s+/).filter(Boolean).map(w => [...w][0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();
export const number = n => Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });

// ---- Colors. A chosen color is darkened or lightened until its text can be read.
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hexOf = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => hexOf(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
const light = hex => { const [r, g, b] = rgb(hex).map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const readable = (color, ground, toward) => { let c = color; for (let i = 0; i < 24 && contrast(c, ground) < 4.6; i++) c = mix(c, toward, 0.1); return c; };
const inkOn = ground => contrast('#ffffff', ground) >= 4.5 ? '#ffffff' : '#14181c';

export function palette(set, dark) {
  const look = looks[set.look] ?? looks.mill, accent = set.accent || look.accent;
  const pale = light(look.rail) > 0.6;
  const rail = set.accent && !pale ? mix(accent, '#0c1116', 0.45) : look.rail;
  const bg = dark ? mix('#14171a', pale ? '#2a3140' : rail, 0.22) : look.tint;
  const surface = dark ? mix(bg, '#ffffff', 0.055) : '#ffffff';
  const railNow = dark ? mix(pale ? '#1d222b' : rail, '#0a0c0e', 0.45) : rail;
  const button = dark ? readable(accent, '#ffffff', '#000000') : readable(accent, '#ffffff', '#000000');
  return {
    bg, surface, ink: dark ? '#eceff1' : '#1b2126', muted: dark ? '#aab3ba' : '#56616a', line: mix(surface, dark ? '#ffffff' : '#1b2126', dark ? 0.14 : 0.13), soft: mix(surface, dark ? '#ffffff' : accent, 0.07),
    accent: dark ? readable(accent, surface, '#ffffff') : readable(accent, look.tint, '#000000'), button, buttonink: '#ffffff',
    rail: railNow, railink: inkOn(railNow), railsoft: mix(railNow, inkOn(railNow), 0.13), spark: look.spark, sparkink: inkOn(look.spark),
  };
}
const fonts = {
  sturdy: ['"Bahnschrift","DIN Alternate","Avenir Next Condensed","Roboto Condensed","Liberation Sans Narrow","Arial Narrow",system-ui,sans-serif', '"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif'],
  clean: ['"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif', '"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif'],
  friendly: ['ui-rounded,"SF Pro Rounded","Hiragino Maru Gothic ProN","Quicksand","Nunito","Trebuchet MS",sans-serif', 'ui-rounded,"SF Pro Rounded","Nunito","Trebuchet MS",sans-serif'],
  bookish: ['"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif', '"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif'],
};
export function dress(root, set, tone) {
  const want = tone || document.documentElement.dataset.theme;
  const dark = want === 'dark' || (want !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  for (const [k, v] of Object.entries(palette(set, dark))) root.style.setProperty('--' + k, v);
  const [head, text] = fonts[set.font] ?? fonts.sturdy;
  root.style.setProperty('--head', head);
  root.style.setProperty('--text', text);
  root.style.setProperty('--r', { round: '16px', soft: '8px', square: '0px' }[set.corners] ?? '8px');
  root.style.colorScheme = dark ? 'dark' : 'light';
  root.dataset.density = set.density ?? 'roomy';
}
/** The page rules forbid inline styles, so markup carries data-css="name:value;…" and this applies it. */
export function applyCss(root) {
  for (const el of root.querySelectorAll('[data-css]')) for (const rule of el.dataset.css.split(';')) {
    const n = rule.indexOf(':');
    if (n > 0) el.style.setProperty(rule.slice(0, n), rule.slice(n + 1));
  }
}
