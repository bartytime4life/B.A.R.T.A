// The other apps of the suite: where each one opens and whether it is running. Nothing is sent to them from here.
import {connect} from 'node:net'

const known=[
  ['barta','B.A.R.T.A',4300,'Starts and opens every app'],
  ['sales','Sales',4360,'Quotes and customer orders'],
  ['desk','Production Demand Desk',4387,'Order dates and quantities come from here'],
  ['shipping','Shipping & Receiving',4340,'Shipments and returns come from here'],
  ['ledger','Ledger',8766,'Customer names come from here'],
  ['purchasing','Purchasing Manager',4320,'Product names come from here'],
  ['workflow','Workflow',4370,'Takes reminders about cases'],
  ['operations','Operations',4350,'Checks that the records agree'],
  ['maintenance','Maintenance',4388,'Machines, repairs and spare parts'],
  ['safety','Compliance & Safety',4410,'Inspections and what is due'],
  ['training','Continuing Education & Training',4400,'Courses and renewals'],
  ['payroll','Payroll',4420,'Hours and pay'],
  ['portal','Employee Portal',4430,'News, forms and questions']
]
const local=/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/

// SUPPORT_SALES_URL and so on. Without one, an app is expected at its usual port on this computer.
// That address means nothing on another computer, so it is left out when people connect through SUPPORT_ORIGIN.
export function addresses(env={}) {
  return known.flatMap(([app,name,port,about])=>{
    const setting='SUPPORT_'+app.toUpperCase()+'_URL', value=env[setting]
    if(!value) return env.SUPPORT_ORIGIN?[]:[{app,name,about,url:'http://127.0.0.1:'+port}]
    if(!URL.canParse(value) || new URL(value).origin!==value || !(value.startsWith('https://') || local.test(value))) throw Error(setting+' must be an HTTPS address, or one on this computer, without a slash at the end.')
    return [{app,name,about,url:value}]
  })
}
// Only this computer is checked. null means the app is somewhere else.
export function running(url,wait=600) {
  if(!local.test(url)) return Promise.resolve(null)
  const {hostname,port}=new URL(url)
  return new Promise(done=>{
    const socket=connect({host:hostname,port:Number(port)||80})
    const finish=answer=>{ socket.destroy(); done(answer) }
    socket.setTimeout(wait,()=>finish(false))
    socket.once('connect',()=>finish(true)).once('error',()=>finish(false))
  })
}
export const listApps=links=>Promise.all(links.map(async link=>({...link,running:await running(link.url)})))
