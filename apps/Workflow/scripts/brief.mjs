// Make docs/workflow-brief.pdf, one page to hand out or to send. It uses the
// pictures in docs/art and docs/screens, so make those first:
//   npm install --no-save --ignore-scripts @fontsource/inter@5.3.2 playwright@1.56.0
//   npm run brief
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { icons, themes } from './art/kit.mjs';

const require = createRequire(import.meta.url), { chromium } = require('playwright');
const docs = new URL('../docs/', import.meta.url), t = themes.light;
const font = weight => `@font-face{font-family:Inter;font-weight:${weight};src:url(data:font/woff2;base64,${
  readFileSync(require.resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff2`)).toString('base64')})}`;
const icon = (name, color = t.accent) => `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const mark = readFileSync(new URL('../public/mark.svg', import.meta.url), 'utf8');
const chart = readFileSync(new URL('art/morning-light.svg', docs), 'utf8');
const screen = 'data:image/webp;base64,' + readFileSync(new URL('screens/my-work.webp', docs)).toString('base64');
const app = (name, color, label) => `<li><i style="background:${color}">${icon(name, '#fff')}</i>${label}</li>`;

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Workflow on one page</title><style>
${[400, 500, 600, 700].map(font).join('')}
@page { size:Letter; margin:0 }
* { box-sizing:border-box; margin:0; padding:0 }
body { width:816px; height:1056px; overflow:hidden; font:400 12.5px/1.45 Inter; color:${t.ink}; -webkit-print-color-adjust:exact }
header { height:222px; padding:34px 48px; background:linear-gradient(120deg,#1d5a4c,${t.brand} 60%); color:white; position:relative; overflow:hidden }
.logo { display:flex; align-items:center; gap:10px; font:700 21px Inter; letter-spacing:-.03em } .logo svg { width:32px }
h1 { margin-top:20px; font:700 34px/1.08 Inter; letter-spacing:-.035em } h1 em { color:${t.lime}; font-style:normal }
header p { width:352px; margin-top:12px; font-size:13.5px; color:#d5e6df }
header img { position:absolute; left:468px; top:36px; width:420px; border-radius:9px }
main { padding:22px 48px 0 }
h2 { font:700 13.5px/1.3 Inter; letter-spacing:-.01em }
.three { display:grid; grid-template-columns:repeat(3,1fr); gap:24px } .three svg { width:21px; display:block; margin-bottom:6px }
.three p { color:${t.dim}; margin-top:3px; font-size:12px }
figure { margin:18px 0 16px } figure svg { width:720px; height:auto; display:block }
.row { display:grid; grid-template-columns:232px 1fr 1fr; gap:16px }
.box { border:1px solid ${t.line}; border-radius:12px; padding:15px 15px 14px }
.box p,.box li { color:${t.dim}; font-size:11.8px } .box p { margin-top:4px }
.warn { background:${t.bad}; border-color:${t.bad} } .warn b { display:block; font:700 31px/1 Inter; letter-spacing:-.04em; color:${t.badInk}; margin-bottom:7px } .warn p { color:#6b3a31 }
ul { list-style:none; margin-top:8px } .apps { display:grid; grid-template-columns:86px 1fr; gap:6px } .apps li { display:flex; align-items:center; gap:7px; font-size:11.4px; white-space:nowrap }
.apps i { width:19px; height:19px; border-radius:5px; display:grid; place-items:center; flex:none } .apps svg { width:12px }
.need li { padding-left:17px; position:relative; margin-top:4px } .need p,.apps + p { margin-top:9px } .need svg { position:absolute; left:0; top:3px; width:12px }
footer { position:absolute; left:48px; right:48px; top:1010px; padding-top:11px; border-top:1px solid ${t.line}; display:flex; justify-content:space-between; font-size:11.3px; color:${t.dim} }
a { color:${t.accent}; font-weight:600; text-decoration:none }
</style></head><body>
<header><div class="logo">${mark}Workflow</div><h1>Everyone knows<br><em>what to do next.</em></h1>
<p>One shared to-do list for a small manufacturer, built from the records your business apps already keep.</p>
<img alt="The My work page, with late tasks, the tasks of one person and tasks anyone can take."></header>
<main>
<section class="three">
<div>${icon('list')}<h2>One list for everyone</h2><p>Each job goes to the right person, most with a due date. Managers see what is late and what nobody has taken.</p></div>
<div>${icon('check')}<h2>Tasks that finish themselves</h2><p>When the records show that the parts arrived or the order shipped, the task is done. Nobody ticks a box.</p></div>
<div>${icon('search')}<h2>“Where is my order?”</h2><p>One page follows a sale from the parts it needs to the last shipment, with every record in between.</p></div>
</section>
<figure>${chart}</figure>
<section class="row">
<div class="box warn"><b>$984</b><h2>to question before you pay</h2><p>A vendor bills for six wheels that never came, and $11 too much for every wheel. The three records do not match, so somebody looks first.</p></div>
<div class="box"><h2>It reads your apps</h2><ul class="apps">${app('sales', t.sales, 'Sales')}${app('desk', t.desk, 'Demand Desk')}${app('purchasing', t.purchasing, 'Purchasing')}${
  app('shipping', t.shipping, 'Shipping')}${app('ledger', t.ledger, 'Ledger')}${app('operations', t.operations, 'Operations')}</ul><p>It never changes them. Start with one or two.</p></div>
<div class="box need"><h2>What you need</h2><ul>${['A Windows or Linux computer', 'A browser or a phone', 'No cloud account', 'Two minutes to try it'].map(line => `<li>${icon('check')}${line}</li>`).join('')}</ul>
<p>Your records stay with you.</p></div>
</section>
</main>
<footer><span><a href="https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow">github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Workflow</a> &nbsp;·&nbsp; <a href="https://bartaaisolutions.com">bartaaisolutions.com</a></span><span>Every record on this page is a sample.</span></footer>
</body></html>`;

const browser = await chromium.launch(process.env.BROWSER_EXE ? { executablePath:process.env.BROWSER_EXE } : {});
try {
  const tab = await browser.newPage({ viewport:{ width:816, height:1056 } });
  await tab.setContent(page);
  // A smaller copy of the screenshot keeps the file easy to send.
  await tab.evaluate(async url => {
    const full = new Image(); full.src = url; await full.decode();
    const small = document.createElement('canvas'); small.width = 1260; small.height = Math.round(full.height * 1260 / full.width);
    const g = small.getContext('2d'); g.fillStyle = '#103b34'; g.fillRect(0, 0, small.width, small.height); g.drawImage(full, 0, 0, small.width, small.height);
    const img = document.querySelector('header img'); img.src = small.toDataURL('image/jpeg', .84); await img.decode(); await document.fonts.ready;
  }, screen);
  const over = await tab.evaluate(() => document.querySelector('main').getBoundingClientRect().bottom - document.querySelector('footer').getBoundingClientRect().top);
  if (over > -6) throw Error(`The text is ${Math.ceil(over + 6)} pixels too long for one page.`);
  const file = await tab.pdf({ preferCSSPageSize:true, printBackground:true, tagged:true });
  writeFileSync(new URL('workflow-brief.pdf', docs), file);
  console.log(`Saved docs/workflow-brief.pdf, ${Math.round(file.length / 1024)} KB.`);
} finally { await browser.close(); }
