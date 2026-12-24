import {existsSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {checkIntegration} from './integration-check.mjs'
import {Problem,requireThat} from './problem.mjs'

const training='Continuing Education & Training'
const retryDelay=5*60*1000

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

export function integrationMonitor(db,config,readUpdate,check=test){
  db.exec(`CREATE TABLE IF NOT EXISTS integration_status(
    id INTEGER PRIMARY KEY CHECK(id=1), automatic TEXT, result TEXT NOT NULL)`)
  const saved=db.prepare('SELECT automatic,result FROM integration_status').get()
  let last=saved && JSON.parse(saved.result)
  // Older automatic failures already have a release ID. Carry the warning
  // across unsuccessful manual retries until a check confirms cleanup.
  const warning=()=>Boolean(last?.error && (last.release || last.warning))
  let automatic=saved?.automatic && JSON.parse(saved.automatic)
  let running=false,candidate,timer,active=false
  const loaded=config && readUpdate?.()?.training
  const save=db.prepare(`INSERT INTO integration_status VALUES(1,?,?)
    ON CONFLICT(id) DO UPDATE SET automatic=excluded.automatic,result=excluded.result`)

  // Derive the deadline from the persisted failure, even after a restart.
  function retryAt(){
    return config && last?.error ? Date.parse(last.at)+retryDelay : null
  }
  function schedule(minimum=0){
    clearTimeout(timer)
    const due=retryAt()
    if(!active || !due || running) return
    timer=setTimeout(()=>{
      const current=loaded && readUpdate()
      if(current && current.training!==loaded){
        // Let the new Training process handle a pending upgrade.
        timer=setTimeout(schedule,15000).unref()
        return
      }
      void background(undefined,true)
    },Math.max(minimum,due-Date.now())).unref()
  }
  function stop(){
    active=false
    clearTimeout(timer)
  }
  async function run(update,retry=false){
    requireThat(config,'Connect Workflow before running this test.',409)
    requireThat(!running,'An integration test is already running.',409)
    clearTimeout(timer)
    running=true
    const previous=last
    try {
      let report,error
      try { report=await check(config,update) }
      catch(e){
        error=e instanceof Problem?e:new Problem('Integration test failed. Check both servers.',502)
      }
      const result={at:new Date().toISOString(),release:retry?last.release:update?.release,
        ...(retry?{retry:true}:{}),
        ...(error?{error:error.message,warning:retry||Boolean(update)||warning()}:{...report,cleaned:true})}
      const marker=update || automatic
      save.run(marker?JSON.stringify(marker):null,JSON.stringify(result))
      automatic=marker
      last=result
      if(error) throw error
      return {...report,cleaned:true}
    } finally {
      running=false
      // A storage error must not turn an overdue retry into a tight loop.
      schedule(last===previous?retryDelay:0)
    }
  }

  async function background(update,retry){
    try { await run(update,retry) }
    catch(e){
      if(!(e instanceof Problem)) console.error('Could not save integration test result.',e.code)
    }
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
    await background({release,training,workflow})
  }
  return {run,poll,warning,start(){active=true; schedule()},stop,
    status:()=>({running,last:last??null,retryAt:running?null:retryAt()})}
}
