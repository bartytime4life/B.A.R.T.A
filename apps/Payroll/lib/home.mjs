// Where payroll records live, why some folders are refused, and whether the suite looks after this copy.
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {isAbsolute,join,resolve} from 'node:path'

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
// The suite's updater lists the apps it installed. Any other copy looks after itself.
export function inSuite(folder,env=process.env) {
  try {
    const state=JSON.parse(readFileSync(join(env.LOCALAPPDATA,'Programs','Business Suite','Updates','installed.json'),'utf8'))
    return resolve(state.apps.Payroll.root).toLowerCase()===resolve(folder).toLowerCase()
  } catch { return false }
}
