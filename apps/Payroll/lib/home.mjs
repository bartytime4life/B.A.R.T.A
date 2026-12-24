// Where payroll records live, and why some folders are refused.
import {existsSync,mkdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {isAbsolute,join} from 'node:path'

// The same folder names the suite's shared data root refuses.
export function synced(path) {
  return String(path).split(/[\\/]+/).find(part=>{
    const name=part.toLowerCase()
    return ['dropbox','google drive','googledrive','my drive'].includes(name) || ['dropbox (','onedrive','googledrive-'].some(s=>name.startsWith(s))
  }) ?? null
}
export function dataHome(env=process.env,create=true) {
  const home=env.PAYROLL_HOME || join(homedir(),'Business Suite Data','Payroll')
  if(!isAbsolute(home)) throw Error('PAYROLL_HOME must be a full path.')
  const sync=synced(home)
  if(sync) throw Error('PAYROLL_HOME is inside a synced folder ('+sync+'). Choose a folder on this computer’s own disk.')
  if(create && !existsSync(home)) mkdirSync(home,{recursive:true,mode:0o700})
  return home
}
