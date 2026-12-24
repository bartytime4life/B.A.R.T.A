import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {join,isAbsolute} from 'node:path'
import {homedir} from 'node:os'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {openStore, Invalid} from './store.mjs'
import {seed} from './demo.mjs'

import {managerActions} from './public/domain.js'
import {backupStatus,suiteLinks} from './suite.mjs'
import {Accounts} from './accounts.mjs'
import {Problem,requireThat} from './problem.mjs'
import {integrationMonitor,suiteUpdate} from './integration-monitor.mjs'
import {workflow,configuration,saveTraining} from './workflow.mjs'
import watchUpdates from './suite-restart.cjs'
import drafts from './suite-drafts.cjs'
import requestStartupBackup from './central-backup.cjs'

const assets=new Map(['index.html','app.js','domain.js','programs.js','style.css'].map(file=>[
  file==='index.html'?'/':'/'+file,
  [readFileSync(new URL('./public/'+file,import.meta.url)),file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':'text/html']
]))
export function serve(store,demo,{origin,config,home,links={},readUpdate,updateInterval=15000}={}) {
  const accounts=new Accounts(store.db)
  if(origin && (new URL(origin).origin!==origin || !origin.startsWith('https://') || accounts.empty()))
    throw Error('Create the first manager locally, then set TRAINING_ORIGIN to a private HTTPS origin.')
  const bridge=workflow(store.db,demo?null:config)
  const checks=demo?null:integrationMonitor(store.db,config,readUpdate)
  const integration=user=>({
    integrationWarning:checks?.warning(),
    integration:user.role==='manager'?checks?.status():undefined
  })
  const server=createServer(async(req,res)=>{
    const expected=origin || 'http://127.0.0.1:'+req.socket.localPort
    const host=new URL(expected).host
    const cookieName=origin?'__Host-training':'training_'+req.socket.localPort
    const key=req.headers.cookie?.split(/; */).find(v=>v.startsWith(cookieName+'='))?.slice(cookieName.length+1)
    function session(user){
      accounts.sessions.delete(key)
      res.setHeader('Set-Cookie',cookieName+'='+(user?accounts.session(user):'')+
        '; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(user?28800:0)+(origin?'; Secure':''))
    }
    function send(status,data,type='application/json') {
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
      res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))
    }
    try {
      if(req.headers.host!==host) return send(403,{error:'Use the local address.'})
      if(req.method==='GET' && assets.has(req.url)) return send(200,...assets.get(req.url))
      if(req.headers['sec-fetch-site']==='cross-site' || (req.headers.origin && req.headers.origin!==expected))
        return send(403,{error:'Use the Training page.'})
      if(req.url==='/session' && req.method==='GET'){
        const user=accounts.current(key)
        return send(200,user?{user,workflow:bridge.summary(),...integration(user)}:{user:null})
      }
      if(!demo && req.url==='/api/suite-drafts'){
        const actor=accounts.current(key)
        if(!actor) return send(401,{error:'Sign in again.'})
        if(req.headers.origin!==expected || actor.role==='viewer') return send(403,{error:'No draft access.'})
        return drafts(req,res,['Continuing Education & Training',actor.login,actor.role,store.workspace])
      }
      if(req.url!=='/api' || !['GET','POST'].includes(req.method)) return send(404,{error:'Unknown route.'})
      let x
      if(req.method==='POST') {
        if(req.headers.origin!==expected || req.headers['content-type']!=='application/json')
          return send(403,{error:'Use the Training page.'})
        let raw=''
        req.setEncoding('utf8')
        for await(const chunk of req) {
          raw+=chunk
          if(raw.length>200000) return send(413,{error:'Request too large.'})
        }
        x=JSON.parse(raw)??{}
        requireThat(typeof x.action==='string','Choose an action.')
      }
      let user=demo?{login:'demo',role:'manager'}:accounts.current(key)
      if(!demo && x){
        if(x.action==='logout'){
          session(null)
          return send(200,{user:null})
        }
        if(x.action==='setup' || x.action==='login'){
          if(x.action==='setup') requireThat(!origin && accounts.empty(),'Setup already finished.',409)
          user=x.action==='setup'?await accounts.create(x,true):await accounts.verify(x)
          session(user)
        }
      }
      if(!user){
        if(x) return send(401,{error:'Sign in again.'})
        return send(200,{user:null,setup:accounts.empty()})
      }
      if(x?.action==='integration-check'){
        requireThat(!demo && user.role==='manager','Manager access required.',403)
        const result=await checks.run()
        requireThat(accounts.current(key),'Sign in again.',401)
        return send(200,result)
      }
      if(x && !['login','setup'].includes(x.action)){
        if(!demo && x.action==='password'){
          await accounts.password(x,user)
          session(null)
          return send(200,{user:null})
        }
        if(!demo && ['invite','toggle','sync'].includes(x.action)){
          requireThat(user.role==='manager','Manager access required.',403)
          if(x.action==='invite') await accounts.create({...x,managerKey:key})
          if(x.action==='toggle') accounts.toggle(x,user)
          if(x.action==='sync') await bridge.sync()
          requireThat(accounts.current(key),'Sign in again.',401)
        }else{
          requireThat(user.role!=='viewer','Read-only access.',403)
          requireThat(user.role==='manager' || !managerActions.includes(x.action),'Manager access required.',403)
          void saveTraining(store,bridge,x,user.login)
        }
      }
      send(200,{...store.read(),demo,user,workspace:demo?undefined:store.workspace,workflow:bridge.summary(),
        links:demo?{}:links,backup:!demo && user.role==='manager'?backupStatus(home):null,
        ...integration(user),team:user.role==='manager'?accounts.list():[]})
    } catch(e) {
      if(e instanceof Problem) return send(e.status,{error:e.message})
      if(e instanceof Invalid) return send(400,{error:e.message})
      if(e instanceof SyntaxError) return send(400,{error:'Invalid request.'})
      console.error(e.code)
      send(500,{error:'Could not access training records. Refresh and check storage.'})
    }
  })
  if(!demo && config) server.once('listening',()=>{
    checks.start()
    void bridge.sync()
    const timer=setInterval(()=>void bridge.sync(),60000).unref()
    const updates=readUpdate && setInterval(checks.poll,updateInterval).unref()
    if(updates) void checks.poll()
    server.once('close',()=>{
      checks.stop()
      clearInterval(timer)
      clearInterval(updates)
    })
  })
  server.suiteBusy=()=>checks?.status().running || bridge.busy?.() || false
  return server
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const demo=process.argv.includes('--demo')
  const home=process.env.TRAINING_HOME || join(homedir(),'Business Suite Data','Training')
  process.umask(0o077)
  if(!demo && !isAbsolute(home)) throw Error('Use an absolute TRAINING_HOME.')
  if(!demo) mkdirSync(home,{recursive:true,mode:0o700})
  const store=openStore(demo?':memory:':join(home,'training.sqlite'))
  if(demo) seed(store)
  const port=Number(process.env.TRAINING_PORT || (demo?4401:4400))
  const origin=demo?null:process.env.TRAINING_ORIGIN
  const server=serve(store,demo,{origin,home,readUpdate:suiteUpdate,links:demo?{}:suiteLinks(process.env,origin),config:demo?null:configuration(process.env)})
  if(!demo) watchUpdates('Continuing Education & Training',{busy:()=>server.suiteBusy()})(server)
  server.once('close',()=>store.close())
  server.listen(port,'127.0.0.1',()=>{
    if(!demo) requestStartupBackup()
    const url=origin || 'http://127.0.0.1:'+server.address().port
    console.log(demo?'Sample data • resets on exit':home,url)
    if(process.platform==='win32' && process.argv.includes('--open'))
      spawn('explorer.exe',[url],{windowsHide:true}).unref()
  })
}
