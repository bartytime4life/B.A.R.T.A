// node backup.mjs <folder>   Saves a checked copy, also while Product Support is running.
// The server also keeps a copy for each of the last 14 days it was used, in "backups" beside the records.
import {DatabaseSync,backup} from 'node:sqlite'
import {existsSync,mkdirSync,readdirSync,renameSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {dataHome} from './lib/home.mjs'
import {localDay} from './public/domain.js'

const keep=14, pattern=/^support-\d{4}-\d\d-\d\d\.sqlite$/

export async function snapshot(source,file) {
  const draft=file+'.part'
  rmSync(draft,{force:true})
  try {
    await backup(source,draft)
    const copy=new DatabaseSync(draft)
    try {
      // One plain file is easier to move and restore than a file with a journal beside it.
      copy.exec('PRAGMA journal_mode=DELETE')
      if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok' || copy.prepare('PRAGMA foreign_key_check').get()) throw Error('The copy is damaged. Try again.')
      for(const table of ['products','customers','cases','entries']) copy.prepare('SELECT count(*) n FROM '+table).get()
    } finally { copy.close() }
    renameSync(draft,file)
    return file
  } finally { for(const end of ['','-journal','-wal','-shm']) rmSync(draft+end,{force:true}) }
}
export function daily(db,home,{every=3600000,today=localDay}={}) {
  const folder=join(home,'backups')
  mkdirSync(folder,{recursive:true,mode:0o700})
  const list=()=>readdirSync(folder).filter(n=>pattern.test(n)).sort().reverse()
  let error=''
  async function check() {
    const file=join(folder,'support-'+today()+'.sqlite')
    try {
      if(!existsSync(file)) await snapshot(db,file)
      for(const old of list().slice(keep)) rmSync(join(folder,old))
      error=''
    } catch(e) {
      error='The last backup failed. Check free space and the data folder.'
      console.error('Backup failed:',e.message)
    }
  }
  const first=check()
  setInterval(check,every).unref()
  return {check,first,status:()=>({folder,latest:list()[0]?.slice(8,18) ?? null,error})}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  process.umask(0o077)
  if(!process.argv[2]) throw Error('Usage: node backup.mjs <private folder>')
  const folder=resolve(process.argv[2]), source=new DatabaseSync(join(dataHome(process.env,false),'support.sqlite'),{readOnly:true})
  mkdirSync(folder,{recursive:true,mode:0o700})
  try { console.log('Checked copy saved in',await snapshot(source,join(folder,'support-'+new Date().toISOString().replaceAll(':','-').slice(0,19)+'.sqlite'))) } finally { source.close() }
}
