import {join} from 'node:path';
import {lstatSync, readdirSync, renameSync, existsSync} from 'node:fs';
import {backup} from 'node:sqlite';
import {spawn} from 'node:child_process';

// Run only from the normal CLI after the server has successfully bound its port.
export function requestStartupBackup() {
  if (process.platform !== 'win32' || process.env.CI === 'true' || process.env.CENTRAL_BACKUP_ON_START === '0') return;
  const setup = join(import.meta.dirname, '..', 'Install-Backup.ps1');
  const bundled = existsSync(setup);
  const task = spawn(join(process.env.SystemRoot, 'System32', bundled ? 'WindowsPowerShell/v1.0/powershell.exe' : 'schtasks.exe'),
    bundled ? ['-NoProfile','-ExecutionPolicy','RemoteSigned','-File',setup,'-StartBackup']
      : ['/Run', '/TN', 'Central Storage Backup'], {windowsHide:true, stdio:['ignore','ignore','inherit']});
  task.once('error', err => console.warn('Could not request startup backup:', err.message));
  task.once('exit', code => {
    if (code !== 0) console.warn('Check the Central Storage Backup scheduled task.');
  });
  task.unref();
}

export function enableBackup(db, home, server) {
  if (!home) return;
  let busy = false;
  server.backupBusy = () => busy;
  const timer = setInterval(async () => {
    if (busy) return;
    if (!db.isOpen) { clearInterval(timer); return; }
    busy = true;
    try {
      for (const name of readdirSync(home)) {
        if (!/^\.central-request-[0-9a-f]{32}$/.test(name)) continue;
        const dir = join(home, name);
        const stat = lstatSync(dir);
        if (!stat.isDirectory() || stat.isSymbolicLink() || Date.now()-stat.mtimeMs > 120000) continue;
        const temp = join(dir, 'pending.sqlite');
        const ready = join(dir, 'ready.sqlite');
        if (existsSync(temp) || existsSync(ready)) continue;
        await backup(db, temp);
        renameSync(temp, ready);
      }
    } catch (err) {
      console.error('Local backup request failed:', err.message);
    } finally { busy = false; }
  }, 1000);
  timer.unref();
  server.once('close', () => clearInterval(timer));
}
