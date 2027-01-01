import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {openStore} from './lib/store.mjs'
import {seed} from './lib/demo.mjs'
import {Accounts} from './lib/accounts.mjs'
import {Problem,need} from './lib/problem.mjs'
import {exportRun,exportDeposit,exportYear} from './lib/exports.mjs'
import {configuration,send as remind} from './lib/workflow.mjs'
import {dataHome,inSuite} from './lib/home.mjs'
import watchUpdates from './suite-restart.cjs'
import requestStartupBackup from './central-backup.cjs'
import suiteMenu from './suite-menu.cjs'

const types={html:'text/html',js:'text/javascript',css:'text/css'}
const assets=new Map(['index.html','app.js','domain.js','style.css'].map(file=>[file==='index.html'?'/':'/'+file,
  [readFileSync(new URL('./public/'+file,import.meta.url)),types[file.split('.').pop()]]]))

// Who may do what. Anything not listed is for owners.
const preparing=['employee','archive','pay','tax','leave','deduction','endDeduction','opening','openings','run','entry','hours','submit','return','discard','register','adopt','reverse','paid','deposit','remind']
const permitted={
  preparer:[...preparing,'export'],
  approver:['approve','return','export'],
  viewer:['export']
}
const allowed=(role,action)=>role==='owner' || !!permitted[role]?.includes(action)

export function serve(store,demo,{origin,config=null}={}) {
  const accounts=new Accounts(store.db)
  if(origin && (new URL(origin).origin!==origin || !origin.startsWith('https://') || accounts.empty()))
    throw Error('Create the first owner on this computer, then set PAYROLL_ORIGIN to a private HTTPS address.')
  return createServer(async(req,res)=>{
    const expected=origin || 'http://127.0.0.1:'+req.socket.localPort
    const cookieName=origin?'__Host-payroll':'payroll_'+req.socket.localPort
    const key=req.headers.cookie?.split(/; */).find(v=>v.startsWith(cookieName+'='))?.slice(cookieName.length+1)
    function session(user) {
      accounts.sessions.delete(key)
      res.setHeader('Set-Cookie',cookieName+'='+(user?accounts.session(user):'')+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(user?28800:0)+(origin?'; Secure':''))
    }
    function send(status,data,type='application/json') {
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
      res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))
    }
    try {
      if(req.headers.host!==new URL(expected).host) return send(403,{error:'Use the address Payroll was opened with.'})
      if(suiteMenu(req,res,'payroll',{demo,origin})) return
      if(req.method==='GET' && assets.has(req.url)) return send(200,...assets.get(req.url))
      if(['cross-site','same-site'].includes(req.headers['sec-fetch-site']) || req.headers.origin && req.headers.origin!==expected) return send(403,{error:'Use the Payroll page.'})
      if(req.url!=='/api' || !['GET','POST'].includes(req.method)) return send(404,{error:'Unknown address.'})
      let x
      if(req.method==='POST') {
        if(req.headers.origin!==expected || req.headers['content-type']!=='application/json') return send(403,{error:'Use the Payroll page.'})
        let raw=''
        req.setEncoding('utf8')
        for await(const chunk of req) {
          raw+=chunk
          if(raw.length>500000) return send(413,{error:'That file is too large.'})
        }
        x=JSON.parse(raw)
        need(x && typeof x.action==='string','Choose an action.')
      }
      let user=demo?{login:'demo',role:'owner'}:accounts.current(key)
      if(!demo && x?.action==='logout') { session(null); return send(200,{user:null}) }
      if(!demo && ['setup','login','recover'].includes(x?.action)) {
        if(x.action==='setup') need(!origin && accounts.empty(),'Setup already finished.',409)
        user=x.action==='setup'?await accounts.create(x,true):x.action==='recover'?await accounts.recover(x):await accounts.verify(x)
        if(x.action==='recover') store.note(user.login,'recover','Signed in with a recovery code and chose a new password')
        session(user)
        x=undefined
      }
      if(!user) return x?send(401,{error:'Sign in again.'}):send(200,{user:null,setup:accounts.empty()})
      if(x?.action==='password' && !demo) {
        await accounts.password(x,user)
        session(null)
        return send(200,{user:null})
      }
      let reply={}
      if(x) {
        need(allowed(user.role,x.action),'Your account can’t do that. Ask an owner.',403)
        if(x.action==='recovery') need(!demo,'The sample has no passwords.')
        if(['invite','toggle'].includes(x.action)) {
          need(!demo,'The sample has one account.')
          if(x.action==='invite') {
            const added=await accounts.create({...x,managerKey:key})
            store.note(user.login,'invite','Account '+added.login+' as '+added.role)
          } else {
            accounts.toggle(x,user)
            store.note(user.login,'toggle','Account '+x.login+(x.active?' enabled':' disabled'))
          }
        } else if(x.action==='recovery') {
          reply.code=await accounts.recoveryCode(x,user)
          store.note(user.login,'recovery','Made a recovery code')
        } else if(x.action==='costReview') {
          return send(200,store.costs(x.run,x.sheet))
        } else if(x.action==='export') {
          reply.file=x.deposit?exportDeposit(store.owed(),x.deposit,store.settings()):x.year?exportYear(store.read().reports.people[x.year],String(x.year)):exportRun(store.findRun(x.run),x.type,store.settings())
          store.note(user.login,'export',reply.file.name+(x.run?' from payroll #'+Number(x.run):''))
        } else if(x.action==='remind') {
          const id=await remind(config,store,x.ref)
          store.note(user.login,'remind','Workflow task #'+id)
        } else store.write(x,user.login)
      }
      send(200,{...store.read(),...reply,demo:!!demo,user,can:user.role==='owner'?null:permitted[user.role],workflow:config?{url:config.url}:null,
        team:user.role==='owner' && !demo?accounts.list():[],recovery:user.role==='owner' && !demo?accounts.recovery(user.login):null})
    } catch(e) {
      if(e instanceof Problem) return send(e.status,{error:e.message})
      if(e instanceof SyntaxError) return send(400,{error:'Invalid request.'})
      console.error(e.code??e.name,e.message)
      send(500,{error:'Could not read or save the payroll records. Refresh, then check the disk.'})
    }
  })
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const demo=process.argv.includes('--demo')
  process.umask(0o077)
  const home=demo?null:dataHome()
  const store=openStore(demo?':memory:':join(home,'payroll.sqlite'))
  if(demo) seed(store)
  const origin=demo?undefined:process.env.PAYROLL_ORIGIN
  const server=serve(store,demo,{origin,config:demo?null:configuration(process.env)})
  if(!demo) watchUpdates('Payroll')(server)
  server.once('close',()=>store.close())
  server.listen(Number(process.env.PAYROLL_PORT || (demo?4421:4420)),'127.0.0.1',()=>{
    // On its own, Payroll never sets up unencrypted daily copies of wages without being asked.
    if(!demo && inSuite(import.meta.dirname)) requestStartupBackup()
    const url=origin || 'http://127.0.0.1:'+server.address().port
    console.log(demo?'Sample data, gone when you close this window':home,url)
    if(process.platform==='win32' && process.argv.includes('--open')) spawn('explorer.exe',[url],{windowsHide:true}).unref()
  })
}
