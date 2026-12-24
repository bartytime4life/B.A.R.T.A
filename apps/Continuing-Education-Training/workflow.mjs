import {randomUUID} from 'node:crypto'
import {localDay,shift} from './public/domain.js'

export function configuration(env) {
  const {WF_URL:url,WF_LOGIN:login,WF_PASSWORD:password,WF_SITE:site,WF_DUTY:duty='site_admin'}=env
  if(!url && !login && !password && !site) return null
  if(!url || !login || !password || !site) throw Error('Set WF_URL, WF_LOGIN, WF_PASSWORD and WF_SITE together.')
  const dest=new URL(url)
  if(dest.origin!==url || !(dest.protocol==='https:' || dest.hostname==='127.0.0.1' && dest.protocol==='http:'))
    throw Error('Use an HTTPS Workflow origin or http://127.0.0.1:4370.')
  return {url,login:login.toLowerCase(),password,site,duty}
}

// A check uses a dedicated login for its whole lifetime. Its task URLs never
// resolve to production routes, even if the remote server is an older build.
export function workflowClient({url,site,login,password,duty},testing=false) {
  let cookie=''
  const prefix=testing?'training-test/':''
  async function api(path,body){
    const response=await fetch(url+'/api/'+path,{method:body?'POST':'GET',redirect:'error',
      headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(8000)})
    if(path==='training-test/open' && response.status===404) throw Error('Workflow update required')
    if(!response.ok) throw Error('Workflow '+path+' returned '+response.status)
    if(path==='login') cookie=response.headers.get('set-cookie')?.split(';')[0]
    return response.json()
  }
  async function connect(){
    if(!cookie) await api('login',{login,password})
    if(!cookie) throw Error('Workflow login failed')
  }
  async function state(){
    const result=await api(prefix+'state')
    if((testing && result.isolated!==true) || result.demo || result.site?.site!==site ||
       result.user?.login!==login || !['manager','member'].includes(result.user.role) ||
       !Object.hasOwn(result.duties,duty)) throw Error('Workflow site, account or duty mismatch')
    return result
  }
  async function logout(){
    if(cookie) await api('logout',{}).catch(()=>{})
    cookie=''
  }
  return {
    connect,state,logout,
    task:body=>api(prefix+'tasks',body),
    async openTest(){
      if(!testing) throw Error('Test client required')
      await connect()
      const result=await api('training-test/open',{site})
      if(result.isolated!==true) throw Error('Workflow update required')
    },
    async closeTest(){
      try {
        if(testing && cookie && !(await api('training-test/close',{})).cleaned)
          throw Error('Cleanup unconfirmed')
      } finally {await logout()}
    }
  }
}

// Shared by ordinary saves and the manager check. Normal saves need not wait.
export function saveTraining(store,bridge,input,actor){
  store.write(input,actor)
  return bridge.sync()
}

// The current assignment is the source of truth. Reconcile even after a crash
// between a business transaction and the first delivery attempt.
export function workflow(db,config,testClient) {
  if(!config) return {sync:async()=>{},summary:()=>({enabled:false})}
  const {url,site,login,duty}=config
  const client=testClient ?? workflowClient(config)
  db.exec(`
    CREATE TABLE IF NOT EXISTS wf_target(id INTEGER PRIMARY KEY,site TEXT,login TEXT,origin TEXT);
    CREATE TABLE IF NOT EXISTS handoffs(
      assignment INTEGER,cycle TEXT,request TEXT UNIQUE,payload TEXT,task INTEGER,
      finished INTEGER DEFAULT 0,PRIMARY KEY(assignment,cycle));
  `)
  db.prepare('INSERT OR IGNORE INTO wf_target VALUES(1,?,?,?)').run(site,login,url)
  const target=db.prepare('SELECT * FROM wf_target').get()
  if(target.site!==site || target.login!==login || target.origin!==url)
    throw Error('Restore the original Workflow site, origin and account for this database.')
  let running,issue='',last=''
  function plan(){
    const today=localDay()
    const insert=db.prepare('INSERT OR IGNORE INTO handoffs(assignment,cycle,request,payload) VALUES(?,?,?,?)')
    for(const a of db.prepare(`SELECT a.*, c.name FROM standing a JOIN courses c ON a.course=c.id
      WHERE a.ended IS NULL AND a.due IS NOT NULL AND (a.passed IS NULL OR a.due<=?)
      AND NOT EXISTS(SELECT 1 FROM handoffs h WHERE h.assignment=a.id AND h.cycle=a.cycle)`).all(shift(today,30))){
      const request=randomUUID()
      const payload={action:'create',request,duty,due:a.due,urgent:a.due<today,
        title:('Training #'+a.id+' · '+a.name).slice(0,120),
        detail:'Learner #'+a.person+' · '+(a.passed?'Renewal':'Initial training')+'. Return assessment evidence to Training.'}
      insert.run(a.id,a.cycle,request,JSON.stringify(payload))
    }
  }
  const pending=()=>db.prepare(`SELECT h.*, a.passed, a.ended, a.ended IS NOT NULL OR h.cycle<>a.cycle AS stale
    FROM handoffs h JOIN standing a ON a.id=h.assignment
    WHERE finished=0 AND (task IS NULL OR stale) ORDER BY h.rowid`).all()
  const closing=job=>job.ended ? 'Assignment ended in Training'
    : job.passed && !job.cycle.startsWith(job.passed) ? 'Assessment passed in Training on '+job.passed
    : 'Replaced after a change in Training'
  async function deliver(){
    plan()
    const jobs=pending()
    if(!jobs.length && last && !issue) return
    try {
      await client.connect()
      const state=await client.state()
      issue=''
      for(const job of jobs){
        try {
          // Workflow keys create requests by service login and request UUID.
          // Replaying also obtains the current version before a guarded close.
          let task=await client.task(JSON.parse(job.payload))
          if(!Number.isSafeInteger(task.id) || (job.task && job.task!==task.id))
            throw Error('Workflow task identity changed')
          db.prepare('UPDATE handoffs SET task=? WHERE request=?').run(task.id,job.request)
          if(job.stale){
            if(task.state==='open'){
              const previous=state.tasks.find(t=>t.id===task.id)
              if(state.user.role==='member' && previous?.assignee!==login)
                task=await client.task({action:'take',id:task.id,version:task.version})
              task=await client.task({action:'close',id:task.id,version:task.version,note:closing(job)})
            }
            if(task.state!=='closed') throw Error('Workflow closure pending')
            db.prepare('UPDATE handoffs SET finished=1 WHERE request=?').run(job.request)
          }
        } catch(e) {
          issue=e.message
          if(!/^Workflow tasks returned (403|409)$/.test(issue)) throw e
        }
      }
      last=new Date().toISOString()
    } finally {
      if(!testClient) await client.logout()
    }
  }
  // A write during delivery may start a new cycle after plan() took its snapshot.
  let rescan=false
  async function drain(){
    do {
      rescan=false
      await deliver()
    } while(rescan)
  }
  function sync(){
    if(running) rescan=true
    else running=drain().catch(e=>{
      issue=/^Workflow [a-z]+ returned \d+$|^Workflow (site, account or duty mismatch|task identity changed)$/.test(e.message)
        ? e.message : 'Workflow unavailable'
    }).finally(()=>{running=null})
    return running
  }
  return {sync,busy:()=>!!running,summary:()=>({enabled:true,url,duty,last,issue,syncing:!!running,pending:pending().length,
    // An old closure can still be pending when the renewal has its own task.
    tasks:db.prepare(`SELECT h.assignment,h.task FROM handoffs h JOIN standing a ON a.id=h.assignment
      WHERE h.finished=0 AND h.task IS NOT NULL AND a.ended IS NULL AND h.cycle=a.cycle`).all()})}
}
