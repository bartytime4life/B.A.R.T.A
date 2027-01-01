import {mkdirSync,copyFileSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const hash=createHash('sha256').update(readFileSync('CentralStorage.zip')).digest('hex');
const setup=readFileSync('Install-Backup.ps1','utf8');
if(!setup.includes("$hash = '"+hash+"'") || !setup.includes("$app = 'Maintenance'"))
  throw Error('Regenerate the Maintenance companion with Central Storage Backup bundle.py.');

const files=['README.md','QR-LICENSE.txt','package.json','package-lock.json','Demo.cmd','Launch.cmd',
  'Install.cmd','Ensure-Node.ps1','Ensure-Python.ps1','Install-Backup.ps1','CentralStorage.zip',
  'suite-restart.cjs','restart-client.js','disk-drafts.js','suite-drafts.cjs','suite-menu.cjs','suite-menu.js','suite-menu.json',
  'install-backup.cjs','central-backup.cjs','test_central.py',
  'server.mjs','accounts.mjs','web.mjs','bridge.mjs','training.mjs','model.mjs','switching.mjs','report.mjs','backup.mjs','qr.cjs',
  'index.html','style.css','app.js','local-qwen.cjs','qwen.js','qwen.css','qwen.test.cjs','web.test.mjs','accounts.test.mjs','maintenance.test.mjs','workflow.test.mjs','training.test.mjs','build.mjs'];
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
