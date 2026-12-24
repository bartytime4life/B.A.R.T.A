import {existsSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {checkIntegration} from './integration-check.mjs'
import {Problem,requireThat} from './problem.mjs'

const training='Continuing Education & Training'

// Only the enrolled checkout should act on this machine's update notices.
export function suiteUpdate(local=process.env.LOCALAPPDATA,root=import.meta.dirname){
  if(!local) return
  const dir=join(local,'Programs','Business Suite','Updates')
  try {
    if(existsSync(join(dir,'pending.json'))) return
    const state=JSON.parse(readFileSync(join(dir,'installed.json'),'utf8'))
    const app=state.apps[training], workflow=state.apps.Workflow.version
    if(resolve(app.root).toLowerCase()!==resolve(root).toLowerCase()) return
    if(![app.version,workflow].every(v=>typeof v==='string' && /^[a-f0-9]{40}$/.test(v))) return
    const release=state.release
    if(!Number.isSafeInteger(release) || release<=0) return
    const checked=state.checked?.[training]===app.version && state.checked?.Workflow===workflow
    return {release,training:app.version,workflow,checked,complete:state.complete===release}
  } catch { /* Standalone install or update still being written. */ }
}

async function test(config,automatic){
  try { return await checkIntegration(config) }
  catch(e){
    // Workflow may still be coming back up after a coordinated update.
    if(!automatic || !e.retryConnection) throw e
    await delay(5000)
    return checkIntegration(config)
  }
}

export function integrationMonitor(db,config,readUpdate){
  db.exec(`CREATE TABLE IF NOT EXISTS integration_status(
    id INTEGER PRIMARY KEY CHECK(id=1), automatic TEXT, result TEXT NOT NULL)`)
  const saved=db.prepare('SELECT automatic,result FROM integration_status').get()
  let last=saved && JSON.parse(saved.result)
  // Older automatic failures already have a release ID. Carry the warning
  // across unsuccessful manual retries until a check confirms cleanup.
  const warning=()=>Boolean(last?.error && (last.release || last.warning))
  let automatic=saved?.automatic && JSON.parse(saved.automatic)
  let running=false,candidate
  const loaded=config && readUpdate?.()?.training
  const save=db.prepare(`INSERT INTO integration_status VALUES(1,?,?)
    ON CONFLICT(id) DO UPDATE SET automatic=excluded.automatic,result=excluded.result`)

  async function run(update){
    requireThat(config,'Connect Workflow before running this test.',409)
    requireThat(!running,'An integration test is already running.',409)
    running=true
    try {
      let report,error
      try { report=await test(config,update) }
      catch(e){
        error=e instanceof Problem?e:new Problem('Integration test failed. Check both servers.',502)
      }
      const result={at:new Date().toISOString(),release:update?.release,
        ...(error?{error:error.message,warning:Boolean(update)||warning()}:{...report,cleaned:true})}
      const marker=update || automatic
      save.run(marker?JSON.stringify(marker):null,JSON.stringify(result))
      automatic=marker
      last=result
      if(error) throw error
      return {...report,cleaned:true}
    } finally { running=false }
  }

  async function poll(){
    if(!config || running) return
    const current=readUpdate()
    // Leave a Training upgrade to the replacement process, after the suite
    // has finished protecting active forms and reloading the server.
    if(!current || (loaded && loaded!==current.training)){
      candidate=undefined
      return
    }
    const {release,training,workflow,complete}=current
    const pair=training+workflow
    const stable=candidate===release+'/'+pair
    candidate=release+'/'+pair
    if(!stable) return
    // Unrelated apps can defer the whole release. A changed pair still needs
    // a check, but a download alone must never trigger one.
    if(automatic && automatic.training+automatic.workflow===pair &&
      (!complete || automatic.release===release)) return
    if(!automatic && !complete && !current.checked) return
    try { await run({release,training,workflow}) }
    catch(e){
      if(!(e instanceof Problem)) console.error('Could not save integration test result.',e.code)
    }
  }
  return {run,poll,warning,status:()=>({running,last:last??null})}
}
