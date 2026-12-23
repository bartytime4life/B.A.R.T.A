// The picture at the top of the README and the wiki, and the link preview.
// One dark design that suits both the light and the dark GitHub theme.
import { Sheet, themes } from './kit.mjs';

const t = themes.light;
const pale = '#cfe3db';
const tones = { late:{ fill:t.bad, ink:t.badInk }, soon:{ fill:t.warn, ink:t.warnInk }, later:{ fill:'#edf1f0', ink:'#586b65' } };

// The first card finishes, leaves the list, and the next task moves up.
const motion = `
.a,.b,.c,.d,.tick,.was,.now{animation-duration:13s;animation-iteration-count:infinite;animation-timing-function:cubic-bezier(.45,0,.2,1)}
.a{animation-name:a}.b,.c{animation-name:up}.d{animation-name:d}.tick{animation-name:tick;stroke-dasharray:30;stroke-dashoffset:30}
.was{animation-name:was}.now{animation-name:now;opacity:0}.d{opacity:0}
@keyframes a{0%,46%{opacity:1;transform:none}53%,94%{opacity:0;transform:translateY(-26px)}95%{opacity:0;transform:none}100%{opacity:1;transform:none}}
@keyframes up{0%,49%{transform:none}57%,95%{transform:translateY(-108px)}100%{transform:none}}
@keyframes d{0%,52%{opacity:0;transform:none}61%,94%{opacity:1;transform:translateY(-108px)}98%,100%{opacity:0;transform:translateY(-108px)}}
@keyframes tick{0%,20%{stroke-dashoffset:30}26%,94%{stroke-dashoffset:0}95%,100%{stroke-dashoffset:30}}
@keyframes was{0%,20%{opacity:1}23%,94%{opacity:0}95%,100%{opacity:1}}
@keyframes now{0%,21%{opacity:0}25%,94%{opacity:1}95%,100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.a,.b,.c,.d,.tick,.was,.now{animation:none}}`;

function backdrop(s, r) {
  const { width:w, height:h } = s;
  s.add(`<defs><radialGradient id="glow" cx=".12" cy="0" r="1.1"><stop offset="0" stop-color="#27695a"/><stop offset=".62" stop-color="#123f36"/><stop offset="1" stop-color="#0c2e28"/></radialGradient>` +
    `<clipPath id="edge"><rect width="${w}" height="${h}" rx="${r}"/></clipPath></defs>`);
  s.add(`<g clip-path="url(#edge)"><rect width="${w}" height="${h}" fill="url(#glow)"/>`);
  for (let i = 0; i < 9; i++) s.circle(w - 40, h + 60, 190 + i * 44, { fill:'none', stroke:'#d0efa0', strokeWidth:1.2, opacity:.2 - i * .018 });
}

function card(s, x, y, { app, title, id, duty, due, tone, note, done }) {
  const w = 452, h = 94;
  s.rect(x, y + 5, w, h, { r:16, fill:'#04201a', opacity:.28 });
  s.rect(x, y, w, h, { r:16, fill:'#ffffff' });
  s.rect(x + 18, y + 20, 54, 54, { r:15, fill:t[app] });
  s.icon(app, x + 30, y + 32, 30, '#ffffff', 2);
  s.text(title, x + 89, y + 39, { size:20, weight:700, spacing:-.022 });
  const pills = () => {
    let left = x + 89;
    left += s.pill(due, left, y + 53, { size:14, height:26, pad:11, ...tones[tone], dot:true }) + 7;
    left += s.pill(id, left, y + 53, { size:14, height:26, pad:11, fill:'#edf3ef', ink:'#225645' }) + 7;
    s.pill(duty, left, y + 53, { size:14, height:26, pad:11, fill:'#ffffff', ink:t.dim, stroke:t.line });
  };
  if (!done) return pills();
  s.group({ class:'was' }, pills);
  s.group({ class:'now' }, () => {
    s.pill('Finished', x + 89, y + 53, { size:14, height:26, pad:11, dot:true });
    s.text(note, x + 194, y + 71, { size:14.5, weight:500, fill:t.dim });
    s.circle(x + w - 37, y + 47, 17, { fill:t.goodInk });
  });
  s.path(`M${x + w - 45} ${y + 47.5}l5.5 5.5L${x + w - 29} ${y + 42}`, { stroke:'#ffffff', strokeWidth:3.2, strokeLinecap:'round', strokeLinejoin:'round', class:'tick' });
}

const cards = [
  { app:'shipping', title:'Match a dock arrival', id:'AV-5003', duty:'Receiver', due:'2 days late', tone:'late', note:'The receipt proves it', done:true },
  { app:'purchasing', title:'Chase late delivery', id:'PO-4002', duty:'Buyer', due:'4 days late', tone:'late' },
  { app:'ledger', title:'Verify customer billing', id:'SH-8005', duty:'Payables clerk', due:'Due Dec 23', tone:'soon' },
  { app:'desk', title:'Pack and ship sale', id:'DS-2002', duty:'Shipper', due:'Due Dec 30', tone:'later' }
];

export function banner() {
  const s = new Sheet(1280, 430, t, {
    title:'Workflow. Everyone knows what to do next.',
    description:'One shared to-do list, built from the records your business apps already keep. Task cards finish and leave the list when the records show the work is done.', style:motion
  });
  backdrop(s, 22);
  s.mark(64, 58, 50);
  s.text('Workflow', 128, 95, { size:33, weight:700, fill:'#ffffff', spacing:-.045 });
  s.text('Everyone knows', 62, 190, { size:66, weight:700, fill:'#ffffff', spacing:-.045 });
  s.text('what to do next.', 62, 260, { size:66, weight:700, fill:t.lime, spacing:-.045 });
  s.text('One shared to-do list, built from the records', 64, 311, { size:22.5, weight:500, fill:pale, spacing:-.012 });
  s.text('your business apps already keep.', 64, 342, { size:22.5, weight:500, fill:pale, spacing:-.012 });
  s.text('Private. On your own computer. Nothing to retype.', 64, 385, { size:17, weight:600, fill:'#93b9ad' });
  const x = 762, y = 60;
  s.group({ class:'d' }, () => card(s, x, y + 324, cards[3]));
  s.group({ class:'c' }, () => card(s, x, y + 216, cards[2]));
  s.group({ class:'b' }, () => card(s, x, y + 108, cards[1]));
  s.group({ class:'a' }, () => card(s, x, y, cards[0]));
  return s.add('</g>');
}

export function preview() {
  const s = new Sheet(1280, 640, t, { title:'Workflow. Everyone knows what to do next.', description:'Link preview for the Workflow repository.' });
  backdrop(s, 0);
  s.mark(76, 92, 66);
  s.text('Workflow', 162, 140, { size:44, weight:700, fill:'#ffffff', spacing:-.045 });
  s.text('Everyone knows', 73, 288, { size:78, weight:700, fill:'#ffffff', spacing:-.045 });
  s.text('what to do next.', 73, 372, { size:78, weight:700, fill:t.lime, spacing:-.045 });
  s.text('One shared to-do list, built from the', 76, 444, { size:29, weight:500, fill:pale, spacing:-.014 });
  s.text('records your business apps already keep.', 76, 484, { size:29, weight:500, fill:pale, spacing:-.014 });
  s.text('Part of the Business Suite', 76, 552, { size:21, weight:600, fill:'#93b9ad' });
  cards.slice(0, 4).forEach((c, i) => card(s, 768, 96 + i * 116, { ...c, done:false }));
  return s.add('</g>');
}

// Four numbers about the product itself. The sample company has its own charts.
export function facts(t) {
  const list = [['6', 'business apps read,', 'none of them changed'], ['5 min', 'between checks,', 'or right away on request'],
    ['1 file', 'holds every account,', 'task and note'], ['0', 'cloud accounts,', 'packages or trackers']];
  const s = new Sheet(920, 104, t, {
    title:'Workflow in four numbers',
    description:list.map(fact => fact.join(' ')).join('. ') + '.'
  });
  const gap = 14, w = (920 - gap * 3) / 4;
  list.forEach(([figure, ...lines], i) => {
    const x = i * (w + gap);
    s.rect(x + .5, .5, w - 1, 103, { r:14, fill:t.card, stroke:t.line });
    s.text(figure, x + 20, 46, { size:30, weight:700, spacing:-.035 });
    lines.forEach((line, n) => s.text(line, x + 20, 68 + n * 17, { size:13, weight:500, fill:t.dim }));
  });
  return s;
}
