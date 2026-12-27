// Reuse the browser modules directly, without external URLs or a build dependency.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const read = path => readFileSync(new URL('../public/' + path,import.meta.url),'utf8');
export function decisionDemo() {
  const source = ['evidence','packing','recovery','disruptions','decisions'].map(name =>
    read(name+'.js').replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n');
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>B.A.R.T.A. | Decision Center</title>
<style>body{background:#f3f6f2;margin:0}main{max-width:1060px;margin:auto;padding:clamp(12px,3vw,36px)}
${read('decisions.css')}</style>
<main></main><script type="module">
${source}
decisionCenter(document.querySelector('main'));
</script></html>`;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  writeFileSync(process.argv[2] || 'BARTA-Decision-Center.html',decisionDemo());
