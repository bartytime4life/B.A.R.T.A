import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {openStore} from './lib/store.mjs'
import {seed,crew,sampleSuite} from './lib/demo.mjs'
import {Accounts} from './lib/accounts.mjs'
import {Problem,need} from './lib/problem.mjs'
import {dataHome,inSuite} from './lib/home.mjs'
import {suiteReader,behind} from './lib/feeds.mjs'
import {configuration,send as remind} from './lib/workflow.mjs'
import {addresses,listApps} from './lib/apps.mjs'
import {daily} from './backup.mjs'
import assistant from './assistant.cjs'
import watchUpdates from './suite-restart.cjs'
import requestStartupBackup from './central-backup.cjs'
import {allowed} from './public/domain.js'
import suiteMenu from './suite-menu.cjs'

const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'}
const assets=new Map(['index.html','app.js','domain.js','facts.js','assistant.js','style.css','assistant.css','mark.svg'].map(file=>[file==='index.html'?'/':'/'+file,
  [readFileSync(new URL('./public/'+file,import.meta.url)),types[file.split('.').pop()]]]))
const limit=2*1024**2

export function serve(store,{demo=false,origin,backups=()=>null,suite=()=>null,workflow=null,apps=[]}={}) {
  const accounts=new Accounts(store.db)
  if(origin && (new URL(origin).origin!==origin || !origin.startsWith('https://') || accounts.empty()))
    throw Error('Create the first owner on this computer, then set SUPPORT_ORIGIN to a private HTTPS address without a slash at the end.')
  store.suite=suite
  const team=()=>demo?crew:accounts.list().filter(u=>u.active).map(u=>u.login)
  return createServer(async(req,res)=>{
    const expected=origin || 'http://127.0.0.1:'+req.socket.localPort
    const cookieName=origin?'__Host-support':'support_'+req.socket.localPort
    const key=req.headers.cookie?.split(/; */).find(v=>v.startsWith(cookieName+'='))?.slice(cookieName.length+1)
    function session(user) {
      accounts.sessions.delete(key)
      res.setHeader('Set-Cookie',cookieName+'='+(user?accounts.session(user):'')+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(user?28800:0)+(origin?'; Secure':''))
    }
    function send(status,data,type='application/json',more={}) {
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin',
        'Content-Security-Policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",...more})
      res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))
    }
    const state=user=>{
      const records=store.read(), shared=suite()
      const fresh=shared && allowed(user.role,'bring')?Object.fromEntries(Object.entries(store.offer()).map(([k,v])=>[k,v.total])):null
      return {...records,demo,user,team:team(),workflow:!!workflow,suite:shared && {name:shared.name,feeds:shared.feeds,fresh},arrived:store.arrived(records.cases),...(user.role==='owner'?{accounts:demo?[]:accounts.list(),recovery:demo?null:accounts.recovery(user.login),backup:backups()}:{})}
    }
    try {
      if(req.headers.host!==new URL(expected).host) return send(403,{error:'Open Product Support at '+expected})
      const url=new URL(req.url,expected), path=url.pathname
      if(suiteMenu(req,res,'support',{demo,origin})) return
      if(req.method==='GET' && assets.has(path)) return send(200,...assets.get(path))
      if(['cross-site','same-site'].includes(req.headers['sec-fetch-site']) || req.headers.origin && req.headers.origin!==expected) return send(403,{error:'Use the Product Support page.'})
      let user=demo?{login:crew[0],role:'owner'}:accounts.current(key)
      if(req.method==='GET') {
        const q=Object.fromEntries(url.searchParams)
        if(path==='/api') return send(200,user?state(user):{user:null,setup:!origin && accounts.empty()})
        const reads={'/api/case':()=>{ const c=store.oneCase(q.id), shared=suite(); return {...c,suite:shared && behind(shared,c)} },'/api/cases':()=>store.cases(q),'/api/units':()=>store.units(q),'/api/report':()=>store.report(q.days),
          '/api/offer':()=>{ need(allowed(user.role,'bring'),'Only owners and managers add these.',403); return store.offer() },'/api/apps':()=>listApps(apps),'/api/assistant':()=>assistant.status(),
          '/api/activity':()=>{ need(user.role==='owner','Only owners see the history.',403); return store.activity() }}
        need(Object.hasOwn(reads,path),'There is nothing at this address.',404)
        need(user,'Sign in again.',401)
        return send(200,await reads[path]())
      }
      need(['/api','/api/assistant'].includes(path) && req.method==='POST','There is nothing at this address.',404)
      need(req.headers.origin===expected && req.headers['content-type']==='application/json','Use the Product Support page.',403)
      const parts=[]
      let size=0
      for await(const part of req) {
        size+=part.length
        if(size>limit) return send(413,{error:'That is too large. Split the file and try again.'},undefined,{Connection:'close'})
        parts.push(part)
      }
      const x=JSON.parse(Buffer.concat(parts))
      if(path==='/api/assistant') {
        need(user,'Sign in again.',401)
        return await assistant.ask(res,x,'The app is Product Support. A person checks and sends every reply. Never promise a refund, a replacement, warranty cover or a date unless the facts say so. Never guess at the cause of an injury or a hazard.')
      }
      need(x && typeof x.action==='string','Choose an action.')
      if(!demo) {
        if(x.action==='logout') { session(null); return send(200,{state:{user:null}}) }
        if(['setup','login','recover'].includes(x.action)) {
          if(x.action==='setup') need(!origin && accounts.empty(),'Setup already finished.',409)
          user=x.action==='setup'?await accounts.create(x,true):x.action==='recover'?await accounts.recover(x):await accounts.verify(x)
          if(x.action==='recover') store.note(user.login,'recover','Signed in with a recovery code and chose a new password')
          session(user)
          return send(200,{state:state(user)})
        }
        need(user,'Sign in again.',401)
        if(x.action==='password') {
          await accounts.password(x,user)
          session(null)
          return send(200,{state:{user:null}})
        }
      }
      need(allowed(user.role,x.action),'Your account can’t do that. Ask an owner.',403)
      let reply={}
      if(['invite','toggle'].includes(x.action)) {
        need(!demo,'The sample has no accounts.')
        if(x.action==='invite') {
          const added=await accounts.create({...x,managerKey:key})
          store.note(user.login,'invite','Account '+added.login+' as '+added.role)
        } else {
          accounts.toggle(x,user)
          store.note(user.login,'toggle','Account '+String(x.login).toLowerCase()+(x.active?' turned on':' turned off'))
        }
      } else if(x.action==='recovery') {
        need(!demo,'The sample has no passwords.')
        reply.code=await accounts.recoveryCode(x,user)
        store.note(user.login,'recovery','Made a recovery code')
      } else if(x.action==='remind') reply.task=await remind(workflow,store,x.id,user.login)
      else if(x.action==='export') {
        reply.file=store.export(x.type,x.product)
        store.note(user.login,'export','Downloaded '+reply.file.name)
      } else reply=store.write(x,user.login,team())
      send(200,{reply,state:state(user)})
    } catch(e) {
      if(res.headersSent) return res.destroy()
      if(e instanceof Problem) return send(e.status,{error:e.message})
      if(e instanceof SyntaxError) return send(400,{error:'The request was not readable.'})
      console.error(e)
      send(500,{error:'Could not read or save the records. Nothing was changed. Check the window Product Support runs in.'})
    }
  })
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const demo=process.argv.includes('--demo')
  process.umask(0o077)
  const home=demo?null:dataHome()
  const store=openStore(demo?':memory:':join(home,'support.sqlite'))
  if(demo) seed(store)
  const copies=demo?null:daily(store.db,home)
  const suite=demo?sampleSuite(store):process.env.SUPPORT_DATA_ROOT?suiteReader(process.env.SUPPORT_DATA_ROOT):undefined
  const server=serve(store,{demo,origin:demo?undefined:process.env.SUPPORT_ORIGIN,backups:()=>copies?.status() ?? null,suite,
    workflow:demo?null:configuration(process.env),apps:addresses(demo?{}:process.env)})
  if(!demo) watchUpdates('Product Support')(server)
  const port=Number(process.env.SUPPORT_PORT || (demo?4441:4440))
  server.once('close',()=>store.close())
  server.once('error',e=>{
    console.error(e.code==='EADDRINUSE'?'Port '+port+' is in use. Product Support may already be running. Otherwise set SUPPORT_PORT.':e.message)
    process.exit(1)
  })
  server.listen(port,'127.0.0.1',()=>{
    if(!demo && inSuite(import.meta.dirname)) requestStartupBackup()
    const url=(demo?'':process.env.SUPPORT_ORIGIN) || 'http://127.0.0.1:'+server.address().port
    console.log((demo?'Sample company. Everything resets when this window closes.':'Records: '+home)+'\nOpen '+url)
    if(process.platform==='win32' && process.argv.includes('--open')) spawn('explorer.exe',[url],{windowsHide:true}).unref()
  })
}
