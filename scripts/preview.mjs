// Self-contained demonstration. Never read a site root or a real report.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { demoSnapshot } from '../src/demo.mjs';
import { buildReport } from '../src/report.mjs';

const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
const logo = 'data:image/svg+xml;base64,' + Buffer.from(read('mark.svg')).toString('base64');
const sample = JSON.stringify(buildReport(demoSnapshot(), { demo: true })).replaceAll('<', '\\u003c');
const html = read('index.html').replaceAll('/mark.svg', logo)
  .replace('<link rel="stylesheet" href="/style.css">', () => '<style>' + read('style.css') + '</style>')
  .replace('<script src="/app.js"></script>', () => '<script>window.operationsDemo=' + sample + ';\n' + read('app.js') + '</script>');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/Operations-Demo.html', html);
console.log('Created dist/Operations-Demo.html');
