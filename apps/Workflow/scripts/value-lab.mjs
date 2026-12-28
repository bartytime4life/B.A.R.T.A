import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {valueCandidates,recordValue} from '../lib/value-register.mjs';
import {openBoard} from '../lib/storage.mjs';
import {valueFixture} from './value-sample.mjs';

export function valueLab(held=false) {
  const db=openBoard();let rows=[];
  try {
    for(let i=0;i<25;i++) {
      const args=valueFixture(i===24?0:i);
      if(i===24) {
        const j=args[3].results[0];j.revenue+=15000;j.profit+=15000;args[3].asOf='2026-02-01';
      }
      const [r]=valueCandidates(...args);
      rows=recordValue(db,'KS','reviewer',[r],{decision:r.decision,order:r.order,token:r.token,
        previous:rows.at(-1)?.checksum??'',reason:i===24?'Corrected invoice':'Approved recovery line',
        postings:[r.job+'/6200']},Date.UTC(2026,0,8+i));
    }
  } finally {db.close();}
  const script=readFileSync(new URL('../public/value.js',import.meta.url),'utf8');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>B.A.R.T.A. | Recovery economics</title><style>
*{box-sizing:border-box}body{background:#091926;color:#e9f3f9;max-width:1050px;margin:auto;font:17px/1.55 system-ui;padding:4vw}
small,summary{color:#84dfca}h1{font-size:clamp(27px,5vw,55px);line-height:1.1}h3{margin:8px 0;font-size:24px}
.card{padding:clamp(10px,2vw,24px);background:#102739;border:1px solid #2d4659;border-radius:16px;margin:12px 0}
.card .card{background:#143146}.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:14px}
label{min-width:0}input,select,button{font:inherit;width:100%;max-width:100%;background:#cef4e9;color:#112533;padding:8px;border:0;border-radius:6px}
summary,select,button{cursor:pointer}</style><main><small>OFFLINE EXERCISE / FICTIONAL USD RECORDS</small>
<h1>What did recovery cost?</h1><p>24 orders · 25 reviews. Compare review 24 with 25 to replay a corrected invoice for DS-10001. Filter for overruns and expand the supporting records.</p>
<p>Enter a margin to test supplier exposure. The input changes only the hypothetical amount. The recorded job result stays fixed.</p>
<section id="lab"></section></main><script type="module">${script}
valuePanel(document.querySelector('#lab'),${JSON.stringify(rows).replaceAll('<','\\u003c')}${held?',[]':''});
</script></html>`;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  writeFileSync(process.argv[2]||'BARTA-Value-Lab.html',valueLab());
