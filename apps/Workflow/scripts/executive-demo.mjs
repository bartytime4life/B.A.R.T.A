import { readFileSync,writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { executiveRecords } from '../lib/executive.mjs';
import { demoSnapshot } from '../lib/demo.mjs';
import { workerTag } from './recovery-demo.mjs';

const read=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8');
export function executiveDemo(transfers=false,watch=false) {
  const snapshot=demoSnapshot();
  const data={version:1,demo:true,transfers,watch,site:snapshot.site.site,name:snapshot.site.name,today:'2026-12-22',
    checked:Date.parse('2026-12-22T18:00:00Z'),tasks:[],
    feeds:Object.entries(snapshot.feeds).map(([id,f])=>({id,state:f.state,latest:f.latestAt??null})),
    ...executiveRecords(snapshot,{role:'manager'},true)};
  const files=['twin','twin-sample','pulse','forecast','feasible','optimizer','investment',
    'recovery-view','capabilities','executive-model','execution-outcomes','execution','execution-replay','execution-board','prevent','backtest','month','shortage','learning','value','weather','history-model','history-sample','reliability','history-view','fabric-lab','custody','run-events','run-floor','production-cost','fabric-view','executive-home'];
  const source=files.map(f=>read(f+'.js').replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n');
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>B.A.R.T.A. | Executive exercise</title><style>'+['pulse.css','recovery-lab.css','executive.css','execution.css','history.css'].map(read).join('\n')+
    '</style><main id="executive"></main>'+workerTag()+'<script id="exercise" type="application/json">'+
    JSON.stringify(data).replaceAll('<','\\u003c')+'</script><script type="module">'+source+'</script></html>';
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)
  writeFileSync(process.argv[2]||'BARTA-Executive-Command.html',executiveDemo(process.argv.includes('--transfers'),process.argv.includes('--watch')));
