// The offline tool uses the same scheduler and view as Workflow.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const read = file => readFileSync(new URL('../public/'+file,import.meta.url),'utf8');
export function twinDemo() {
  const source=['twin','twin-sample','twin-view'].map(f=>read(f+'.js')
    .replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n');
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>B.A.R.T.A. | Facility twin</title>
<style>body{background:#f5f7f5;margin:0}main{max-width:1100px;margin:auto;padding:clamp(12px,3vw,36px)}
${read('twin.css')}</style>
<main></main><script type="module">
${source}
facilityTwin(document.querySelector('main'));
</script></html>`;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)
  writeFileSync(process.argv[2] || 'BARTA-Facility-Twin.html',twinDemo());
