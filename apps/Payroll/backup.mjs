// node backup.mjs <folder>   Saves a checked copy, also while Payroll is running.
import {DatabaseSync,backup} from 'node:sqlite'
import {mkdirSync,mkdtempSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {dataHome} from './lib/home.mjs'

export async function snapshot(home,destination) {
  const source=new DatabaseSync(join(home,'payroll.sqlite'),{readOnly:true})
  try {
    mkdirSync(destination,{recursive:true,mode:0o700})
    const file=join(mkdtempSync(join(destination,'payroll-'+new Date().toISOString().replaceAll(':','-')+'-')),'payroll.sqlite')
    await backup(source,file)
    const copy=new DatabaseSync(file,{readOnly:true})
    try {
      if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok' || copy.prepare('PRAGMA foreign_key_check').get()) throw Error('The copy is damaged. Try again.')
      const count=sql=>JSON.stringify(copy.prepare(sql).get())
      for(const table of ['employees','runs','activity']) count('SELECT count(*) n FROM '+table)
      return file
    } finally { copy.close() }
  } finally { source.close() }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  process.umask(0o077)
  if(!process.argv[2]) throw Error('Usage: node backup.mjs <private folder>')
  console.log('Checked copy saved in',await snapshot(dataHome(process.env,false),resolve(process.argv[2])))
}
