// Self-contained demonstrations. Never read a site root or a real report.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { demoSnapshot } from '../src/demo.mjs';
import { buildReport } from '../src/report.mjs';

const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
const logo = 'data:image/svg+xml;base64,' + Buffer.from(read('mark.svg')).toString('base64');
const template = read('index.html').replaceAll('/mark.svg', logo)
  .replace('<link rel="stylesheet" href="/style.css">', () => '<style>' + read('style.css') + '</style>');
const app = read('app.js');
mkdirSync('dist', { recursive: true });
for (const [file, followUp] of [['Operations-Demo.html',false], ['Operations-Pickup-Review.html',true]]) {
  const sample = JSON.stringify(buildReport(demoSnapshot({followUp}), {demo:true})).replaceAll('<', '\\u003c');
  const html = template.replace('<script src="/app.js"></script>',
    () => '<script>window.operationsDemo=' + sample + ';\n' + app + '</script>');
  writeFileSync('dist/' + file, html);
  console.log('Created dist/' + file);
}
