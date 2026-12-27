import { workerTag } from './recovery-demo.mjs';
// The offline tool uses the same scheduler and view as Workflow.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const read = file => readFileSync(new URL('../public/'+file,import.meta.url),'utf8');
export function pulseDemo() {
  const source=['twin','twin-sample','pulse','forecast','forecast-view','feasible','optimizer','investment','recovery-view','pulse-view'].map(f=>read(f+'.js')
    .replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n');
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>B.A.R.T.A. | Operations Pulse</title>
<style>body{background:#f5f7f5;margin:0}main{max-width:1100px;margin:auto;padding:clamp(12px,3vw,36px)}
${read('pulse.css')}${read('recovery-lab.css')}</style>
<main></main>${workerTag()}<script type="module">
${source}
pulseView(document.querySelector('main'));
</script></html>`;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)
  writeFileSync(process.argv[2] || 'BARTA-Pulse.html',pulseDemo());
