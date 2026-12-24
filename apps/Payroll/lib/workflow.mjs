// Sends a reminder to the suite's Workflow app. A task carries a number and a due
// date, never a name or an amount.
import {randomUUID} from 'node:crypto'
import {need} from './problem.mjs'

export function configuration(env) {
  const {WF_URL:url,WF_LOGIN:login,WF_PASSWORD:password,WF_SITE:site,WF_DUTY:duty='site_admin'}=env
  if(!url && !login && !password && !site) return null
  if(!url || !login || !password || !site) throw Error('Set WF_URL, WF_LOGIN, WF_PASSWORD and WF_SITE together.')
  const dest=new URL(url)
  if(dest.origin!==url || !(dest.protocol==='https:' || dest.hostname==='127.0.0.1' && dest.protocol==='http:'))
    throw Error('Use an HTTPS Workflow origin or http://127.0.0.1:4370.')
  return {url,login:login.toLowerCase(),password,site,duty}
}
export function reminder(store,ref) {
  const [kind,...rest]=String(ref).split(' '), key=rest.join(' ')
  if(kind==='run') {
    const run=store.findRun(key)
    need(run.status==='review','Only a payroll that is waiting needs a reminder.')
    return {title:'Review payroll #'+run.id,ref:'PY-'+String(run.id).padStart(4,'0'),due:run.payday,detail:'Open Payroll to review and approve it before the payday. Amounts stay in Payroll.'}
  }
  const deposit=store.owed().find(d=>kind==='deposit' && d.key===key)
  need(deposit?.due && deposit.left>0,'Choose a tax payment that has a due date.')
  return {title:(deposit.kind==='futa'?'Federal unemployment':'Federal payroll')+' tax payment',ref:'PY-'+deposit.due.replaceAll('-',''),due:deposit.due,detail:'Pay it and record the confirmation number in Payroll. Amounts stay in Payroll.'}
}
export async function send(config,store,ref) {
  need(config,'Workflow is not connected. Set the WF settings on the computer that runs Payroll.')
  const task=reminder(store,ref)
  // Workflow creates one task for each request, so a retry never makes a second one.
  store.db.prepare('INSERT OR IGNORE INTO handoffs(ref,request) VALUES(?,?)').run(ref,randomUUID())
  const {request}=store.db.prepare('SELECT request FROM handoffs WHERE ref=?').get(ref)
  let cookie=''
  async function call(path,body) {
    const res=await fetch(config.url+'/api/'+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{origin:config.url,'content-type':'application/json',...(cookie?{cookie}:{})},body:body && JSON.stringify(body)})
    if(!res.ok) throw Error('Workflow '+path+' returned '+res.status)
    if(path==='login') cookie=res.headers.get('set-cookie')?.split(';')[0]
    return res.json()
  }
  try {
    await call('login',{login:config.login,password:config.password})
    if(!cookie) throw Error('Workflow sign-in failed')
    const state=await call('state')
    if(state.demo || state.site?.site!==config.site) throw Error('Workflow has a different site')
    const {id}=await call('tasks',{action:'create',request,duty:config.duty,...task})
    if(!Number.isSafeInteger(id) || id<1) throw Error('Workflow did not confirm the task')
    store.db.prepare('UPDATE handoffs SET task=? WHERE ref=?').run(id,ref)
    return id
  } catch(e) {
    need(false,/^Workflow /.test(e.message)?e.message+'. Nothing is lost, so try again.':'Workflow is not answering. Try again later.',502)
  } finally { if(cookie) await call('logout',{}).catch(()=>{}) }
}
