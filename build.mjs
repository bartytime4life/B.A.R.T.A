import {mkdirSync,copyFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

const files=['README.md','QR-LICENSE.txt','package.json','Demo.cmd','Launch.cmd',
  'server.mjs','bridge.mjs','model.mjs','report.mjs','backup.mjs','qr.cjs',
  'index.html','style.css','app.js','maintenance.test.mjs','workflow.test.mjs','build.mjs'];
const output=join('dist','Maintenance');
mkdirSync(output,{recursive:true});
for(const file of files) {
  if(/\.[cm]?js$/.test(file)) execFileSync(process.execPath,['--check',file]);
  copyFileSync(file,join(output,file));
}
console.log('Built',output);
if(process.platform==='win32') {
  execFileSync('tar.exe',['-a','-cf','dist/Maintenance.zip','-C',output,...files]);
  console.log('Packaged dist/Maintenance.zip');
}
