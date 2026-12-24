// A dated copy of the records and files, made once a day and on request. Keeps the newest 14.
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const pattern = /^\d{4}-\d\d-\d\d-\d{6}$/;
export function backups(home) {
  const dir = join(home, 'backups');
  return existsSync(dir) ? readdirSync(dir).filter(n => pattern.test(n)).sort().reverse() : [];
}
export function backUp(store, home, now = new Date()) {
  const p = n => String(n).padStart(2, '0');
  const name = now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate()) + '-' + p(now.getHours()) + p(now.getMinutes()) + p(now.getSeconds());
  const dir = join(home, 'backups'), part = join(dir, name + '.part');
  if (existsSync(join(dir, name))) return name;
  rmSync(part, { recursive: true, force: true });
  mkdirSync(part, { recursive: true, mode: 0o700 });
  store.copyTo(join(part, 'portal.sqlite'));
  if (existsSync(join(home, 'files'))) cpSync(join(home, 'files'), join(part, 'files'), { recursive: true });
  // A copy counts only after it has been opened and checked.
  const copy = new DatabaseSync(join(part, 'portal.sqlite'), { readOnly: true });
  try { if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('The backup copy is damaged.'); }
  finally { copy.close(); }
  renameSync(part, join(dir, name));
  for (const old of backups(home).slice(14)) rmSync(join(dir, old), { recursive: true, force: true });
  return name;
}
