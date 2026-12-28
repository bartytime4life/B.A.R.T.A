import { existsSync, lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Keep the active Board database separate from site publications, app files,
// and the older Workflow Store, which also used the name workflow.sqlite.
function storagePath(home, root) {
  if (!home) return ':memory:';
  let parent = resolve(home);
  while (!existsSync(parent)) {
    if (parent===dirname(parent)) throw Error('Workflow storage is unavailable.');
    parent=dirname(parent);
  }
  const protectedDirs = [join(import.meta.dirname,'..'),root].filter(Boolean).map(dir=>realpathSync(dir));
  function check(target) {
    for (const dir of protectedDirs) {
      const rel=relative(dir,target);
      if (!isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+sep)) {
        throw Error('Keep WORKFLOW_HOME outside the application and site folders.');
      }
    }
  }
  check(resolve(realpathSync(parent),relative(parent,home)));
  mkdirSync(home,{recursive:true,mode:0o700});
  check(realpathSync(home));
  const file=join(home,'workflow.sqlite');
  const stat=lstatSync(file,{throwIfNoEntry:false});
  if (stat && (!stat.isFile() || stat.nlink!==1)) throw Error('Choose an unlinked, regular Workflow database.');
  return file;
}

export function openBoard(home, root) {
  const db=new DatabaseSync(storagePath(home, root));
  try {
    db.exec('PRAGMA busy_timeout=2000; PRAGMA locking_mode=EXCLUSIVE; BEGIN EXCLUSIVE;');
    const tables=db.prepare("SELECT name FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' AND type!='index'").all();
    const names=new Set(tables.map(row=>row.name));
    if (tables.length && (!names.has('settings') || !names.has('users') ||
       tables.some(({name})=>!['settings','users','tasks','events','observer_heads'].includes(name)))) {
      throw Error('Incompatible database. Keep it intact and choose a separate WORKFLOW_HOME.');
    }
    db.exec('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY,value TEXT NOT NULL); COMMIT;');
    return db;
  } catch(error) { db.close(); throw error; }
}
