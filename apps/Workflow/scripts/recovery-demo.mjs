import { readFileSync,writeFileSync } from 'node:fs';
import {pathToFileURL} from 'node:url';
const read=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8');
const modules=names=>names.map(name=>read(name+'.js').replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n');
const core=['twin','twin-sample','pulse','feasible','optimizer'];
export function workerTag(){
  return '<script id="rl-worker" type="text/plain">'+modules([...core,'recovery-worker'])+'</script>';
}
export function recoveryDemo(facilities=false) {
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>B.A.R.T.A. | Recovery Lab</title>
<style>body{background:#ebf1f1;margin:0}main{max-width:1100px;margin:auto}
${['pulse.css','recovery-lab.css'].map(read).join('\n')}</style>
<main class="ops-pulse"></main>${workerTag()}<script type="module">
${modules([...core,'investment','recovery-view'])}
${facilities?`
const target=document.querySelector('main');
const banner=labNode(target,'header','','op-header');
labNode(banner,'small','B.A.R.T.A.   /   OFFLINE EXERCISE');
labNode(banner,'h2','Can another plant save the order?');
labNode(banner,'p','The Salina press is down. Four of eight units still need a production slot. Compare Salina, Hutchinson and Emporia, then remove the extra stock to see what changes.');
labNode(target,'p','USD 650 budget · USD 125 contribution per on-time unit · no extra lane charge · immediate decision');
const root=labNode(target,'section','','rl-root');
facilityPanel(root,optimizeRecovery(null,recoveryDefaults()),null,false);
root.querySelector('details').open=true;
root.querySelector('button').click();
`:"recoveryPanel(document.querySelector('main'));"}
</script></html>`;
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)
  writeFileSync(process.argv[2]||'BARTA-Recovery-Lab.html',recoveryDemo(process.argv.includes('--facilities')));
