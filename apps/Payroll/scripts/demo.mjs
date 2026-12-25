// Writes docs/demo.html, a sample that works without the app. It carries the
// app's own calculation code, so its amounts are never retyped. With --check it only compares.
import {readFileSync,writeFileSync} from 'node:fs'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8').replaceAll('\r\n','\n')
// The files share no top-level names, so they can become one script.
const code=['lib/problem.mjs','public/domain.js','lib/tax.mjs','lib/calculate.mjs'].map(name=>
  '// '+name+'\n'+read(name).replace(/^import [^\n]*\n/gm,'').replace(/^export (?=const|function|class)/gm,'').trim()).join('\n\n')
const page=read('scripts/demo.html').replace('/*CODE*/',()=>code)
if(!process.argv.includes('--check')) writeFileSync(new URL('../docs/demo.html',import.meta.url),page)
else if(read('docs/demo.html')!==page) {
  console.error('docs/demo.html is out of date. Run: node scripts/demo.mjs')
  process.exitCode=1
}
