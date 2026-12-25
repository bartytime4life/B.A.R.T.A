// Puts a case on the suite's Workflow board. A task carries a case number and a date, never a customer or what they wrote.
import {randomUUID} from 'node:crypto'
import {need} from './problem.mjs'
import {caseNumber,localDay} from '../public/domain.js'

export function configuration(env) {
  const {WF_URL:url,WF_LOGIN:login,WF_PASSWORD:password,WF_SITE:site,WF_DUTY:duty='requester'}=env
  if(!url && !login && !password && !site) return null
  if(!url || !login || !password || !site) throw Error('Set WF_URL, WF_LOGIN, WF_PASSWORD and WF_SITE together.')
  if(!URL.canParse(url) || new URL(url).origin!==url || !(url.startsWith('https://') || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(url)))
    throw Error('WF_URL must be an HTTPS address or http://127.0.0.1:4370, without a slash at the end.')
  return {url,login,password,site,duty}
}
export function reminder(c,today) {
  need(c.status!=='solved','Only an open case needs a reminder.')
  const number=caseNumber(c.id), review=c.safety && !c.decision
  return {title:(review?'Review the safety report in ':c.due?'Answer support case ':'Follow up on support case ')+number,ref:number,due:c.due?localDay(new Date(c.due)):c.followup ?? today,
    detail:'Open '+number+' in Product Support. Customer details stay there.',urgent:!!review || c.priority==='urgent'}
}
export async function send(config,store,id,actor) {
  need(config,'Workflow is not connected. Set the WF settings on the computer that runs Product Support.')
  const c=store.oneCase(id), task={duty:config.duty,...reminder(c,store.today())}
  // The same reminder always carries the same request, so a retry never makes a second task.
  const key=JSON.stringify(task)
  store.db.prepare('INSERT OR IGNORE INTO handoffs(key,request) VALUES(?,?)').run(key,randomUUID())
  const {request,task:old}=store.db.prepare('SELECT request,task FROM handoffs WHERE key=?').get(key)
  need(!old,'This is already in Workflow as task #'+old+'.',409)
  let cookie=''
  async function call(path,body) {
    const res=await fetch(config.url+'/api/'+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{origin:config.url,'content-type':'application/json',...(cookie?{cookie}:{})},body:body && JSON.stringify(body)})
    if(!res.ok) throw Error('Workflow '+path+' returned '+res.status)
    if(path==='login') cookie=res.headers.get('set-cookie')?.split(';')[0]
    return res.json()
  }
  let made
  try {
    await call('login',{login:config.login,password:config.password})
    if(!cookie) throw Error('Workflow sign-in failed')
    const state=await call('state')
    if(state.demo || state.site?.site!==config.site) throw Error('Workflow has a different site')
    made=(await call('tasks',{action:'create',request,...task})).id
    if(!Number.isSafeInteger(made) || made<1) throw Error('Workflow did not confirm the task')
  } catch(e) {
    need(false,/^Workflow /.test(e.message)?e.message+'. Nothing is lost, so try again.':'Workflow is not answering. Try again later.',502)
  } finally { if(cookie) await call('logout',{}).catch(()=>{}) }
  store.handed(c.id,key,made,actor)
  return made
}
