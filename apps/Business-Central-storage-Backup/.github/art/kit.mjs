// Shared look for the drawings. Each drawing is one HTML card, saved at twice its size.
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';

const {chromium}=createRequire(import.meta.url)('playwright');
export const root=resolve(import.meta.dirname,'../..');
export const images=join(root,'docs/images');
mkdirSync(images,{recursive:true});

export const css=`
*{box-sizing:border-box;margin:0}
:root{--ink:#172b37;--dim:#506674;--navy:#0b302f;--teal:#006c65;--gold:#ffb84d;--page:#eef2f4;--line:#d5dfe3}
body{width:1200px;font:17px/1.45 Inter,"Segoe UI",system-ui,sans-serif;color:var(--ink);background:var(--page)}
#art{padding:44px 48px 40px}
.eyebrow{font-size:13.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--teal);margin-bottom:8px}
h1{font-size:36px;line-height:1.15;letter-spacing:-.035em;font-weight:700}
h2{font-size:20px;letter-spacing:-.02em;font-weight:680;line-height:1.25}
.lead{color:var(--dim);font-size:18.5px;margin-top:8px;max-width:900px}
p,small{color:var(--dim);font-size:16px;line-height:1.42}small{font-size:14.5px;display:block}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:20px 22px}
.card h2+p,.card h2+small{margin-top:6px}
.dark{background:var(--navy);border-color:var(--navy);color:#fff}.dark p,.dark small{color:#bdcfd7}
.tint{background:#e3f1ee;border-color:#bfdcd6}.warm{background:#fff4de;border-color:#f0d9a8}
.row{display:flex;gap:16px;margin-top:26px}.row+.row{margin-top:16px}.row>*{flex:1;min-width:0}
.num{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:var(--gold);color:var(--navy);font-weight:750;margin-bottom:12px}
.big{font-size:32px;font-weight:720;letter-spacing:-.035em;line-height:1.15;color:var(--ink)}.dark .big{color:#fff}
.tag{display:inline-block;border-radius:20px;padding:3px 11px;font-size:14px;font-weight:650;background:#d9eeea;color:#00534d}
.tag.w{background:#ffedd0;color:#7d4300}
code{font:600 14.5px/1.5 "JetBrains Mono",Consolas,monospace;color:var(--ink);overflow-wrap:anywhere}.dark code{color:#fff}
.note{margin-top:22px;font-size:14.5px;color:var(--dim)}
svg text{font-family:Inter,"Segoe UI",system-ui,sans-serif}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:11px 12px;border-top:1px solid var(--line);font-size:16px;vertical-align:top}
th{font-size:14px;color:var(--dim);border:0;font-weight:650}
.arrow{flex:0 0 26px;align-self:center;text-align:center;font-size:24px;color:#5b7f86}`;

export const head=(eyebrow,title,lead='')=>`<div class="eyebrow">${eyebrow}</div><h1>${title}</h1>${lead?`<p class="lead">${lead}</p>`:''}`;
export const card=(title,body,cls='')=>`<div class="card ${cls}"><h2>${title}</h2>${body}</div>`;
export const steps=list=>list.map(([title,body],i)=>`<div class="card"><div class="num">${i+1}</div><h2>${title}</h2><p>${body}</p></div>`).join('');

export async function draw(all) {
  const only=process.argv.slice(2);
  const browser=await chromium.launch();
  const page=await browser.newPage({viewport:{width:1200,height:700},deviceScaleFactor:2});
  for(const [name,body] of Object.entries(all)) {
    if(only.length && !only.includes(name)) continue;
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style><div id="art">${body}</div>`);
    const wide=await page.evaluate(()=>[...document.querySelectorAll('#art *')].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth).map(e=>e.className||e.tagName));
    if(wide.length) console.warn(name,'has text that does not fit:',wide.join(', '));
    await page.locator('#art').screenshot({path:join(images,name+'.png')});
    console.log('Drew',name);
  }
  await browser.close();
}
