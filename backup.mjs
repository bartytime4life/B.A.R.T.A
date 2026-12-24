import {DatabaseSync,backup} from 'node:sqlite';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function snapshot(home,destination) {
  const source=new DatabaseSync(join(home,'desk.sqlite'),{readOnly:true});
  try {
    mkdirSync(destination,{recursive:true,mode:0o700});
    const folder=mkdtempSync(join(destination,'maintenance-'+new Date().toISOString().replaceAll(':','-')+'-'));
    const file=join(folder,'desk.sqlite');
    await backup(source,file);
    const copy=new DatabaseSync(file,{readOnly:true});
    try {
      if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')
        throw Error('Snapshot failed SQLite integrity check.');
      const state=JSON.parse(copy.prepare('SELECT data FROM desk WHERE id=1').get().data);
      if(!state.site || !['assets','jobs','parts','events','tickets'].every(k=>Array.isArray(state[k])))
        throw Error('Snapshot has an invalid Maintenance record.');
      return file;
    } finally {copy.close();}
  } finally {source.close();}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  if(!process.argv[2]) throw Error('Usage: node backup.mjs <protected destination folder>');
  const home=process.env.CMMS_HOME||join(homedir(),'.maintenance-desk');
  console.log('Verified snapshot',await snapshot(home,resolve(process.argv[2])));
}
