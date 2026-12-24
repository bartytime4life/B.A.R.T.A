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

// The current assignment is the source of truth. Reconcile even after a crash
// between a business transaction and the first delivery attempt.
export function workflow(db,config) {
  if(!config) return {sync:async()=>{},summary:()=>({enabled:false})}
  const {url,site,login,password,duty}=config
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
  let running,issue='',last='',cookie=''
  function plan(){
    const today=localDay()
    const insert=db.prepare('INSERT OR IGNORE INTO handoffs(assignment,cycle,request,payload) VALUES(?,?,?,?)')
    for(const a of db.prepare(`SELECT a.*, c.name FROM assignments a JOIN courses c ON a.course=c.id
      WHERE a.due IS NOT NULL AND (a.passed IS NULL OR a.due<=?)
      AND NOT EXISTS(SELECT 1 FROM handoffs h WHERE h.assignment=a.id AND h.cycle=coalesce(a.passed,''))`).all(shift(today,30))){
      const request=randomUUID()
      const payload={action:'create',request,duty,due:a.due,urgent:a.due<today,
        title:('Training #'+a.id+' · '+a.name).slice(0,120),
        detail:'Learner #'+a.person+' · '+(a.passed?'Renewal':'Initial training')+'. Return assessment evidence to Training.'}
      insert.run(a.id,a.passed||'',request,JSON.stringify(payload))
    }
  }
  const pending=()=>db.prepare(`SELECT h.*, a.passed FROM handoffs h JOIN assignments a ON a.id=h.assignment
    WHERE finished=0 AND (task IS NULL OR cycle<>coalesce(a.passed,'')) ORDER BY h.rowid`).all()
  async function api(path,body){
    const response=await fetch(url+'/api/'+path,{method:body?'POST':'GET',redirect:'error',
      headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(8000)})
    if(!response.ok) throw Error('Workflow '+path+' returned '+response.status)
    if(path==='login') cookie=response.headers.get('set-cookie')?.split(';')[0]
    return response.json()
  }
  async function deliver(){
    plan()
    const jobs=pending()
    if(!jobs.length && last && !issue) return
    try {
      if(!cookie) await api('login',{login,password})
      const state=await api('state')
      if(!cookie || state.demo || state.site?.site!==site || state.user?.login!==login ||
         !['manager','member'].includes(state.user.role) || !Object.hasOwn(state.duties,duty))
        throw Error('Workflow site, account or duty mismatch')
      issue=''
      for(const job of jobs){
        try {
          // Workflow keys create requests by service login and request UUID.
          // Replaying also obtains the current version before a guarded close.
          let task=await api('tasks',JSON.parse(job.payload))
          if(!Number.isSafeInteger(task.id) || (job.task && job.task!==task.id))
            throw Error('Workflow task identity changed')
          db.prepare('UPDATE handoffs SET task=? WHERE request=?').run(task.id,job.request)
          if(job.cycle!==(job.passed||'')){
            if(task.state==='open'){
              const previous=state.tasks.find(t=>t.id===task.id)
              if(state.user.role==='member' && previous?.assignee!==login)
                task=await api('tasks',{action:'take',id:task.id,version:task.version})
              task=await api('tasks',{action:'close',id:task.id,version:task.version,note:'Assessment passed in Training on '+job.passed})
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
      if(cookie) await api('logout',{}).catch(()=>{})
      cookie=''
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
    tasks:db.prepare(`SELECT h.assignment,h.task FROM handoffs h JOIN assignments a ON a.id=h.assignment
      WHERE h.finished=0 AND h.task IS NOT NULL AND h.cycle=coalesce(a.passed,'')`).all()})}
}
