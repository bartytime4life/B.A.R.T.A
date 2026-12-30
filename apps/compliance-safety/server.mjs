import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {isAbsolute,join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {openStore, Invalid} from './store.mjs'
import {withoutInjuries} from './library.mjs'
import {seed} from './demo.mjs'
import watchUpdates from './suite-restart.cjs'
import drafts from './suite-drafts.cjs'
import {training} from './training.mjs'
import requestStartupBackup from './central-backup.cjs'
import suiteMenu from './suite-menu.cjs'

const assets=new Map(['index.html','app.js','domain.js','rules.js','switching.js','pages.js','style.css'].map(file=>[
  file==='index.html'?'/':'/'+file,
  [readFileSync(new URL('./public/'+file,import.meta.url)),file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':'text/html']
]))
// practice is an empty sample, to try an import from the Switch to B.A.R.T.A guide.
export function serve(store,demo,outside=null,practice=false) {
  const {accounts}=store
  // A username can't hold a colon, so nobody can sign up for the drafts under 'local'.
  const draftOwner=user=>['Compliance & Safety',accounts.first(user.login)?'local':'user:'+user.login,store.workspace]
  const server=createServer(async(req,res)=>{
    const host='127.0.0.1:'+req.socket.localPort
    // Browsers share cookies between ports, so the port is part of the name.
    const name='safety_'+req.socket.localPort
    const key=req.headers.cookie?.split(/; */).find(v=>v.startsWith(name+'='))?.slice(name.length+1)
    const who=()=>demo?{login:'demo',role:'owner',injuries:true}:accounts.current(key)
    function session(user) {
      accounts.signOut(key)
      res.setHeader('Set-Cookie',name+'='+(user?accounts.signIn(user):'')+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(user?28800:0))
    }
    function send(status,data,type='application/json') {
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
      res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))
    }
    try {
      if(req.headers.host!==host) return send(403,{error:'Use the local address.'})
      if(suiteMenu(req,res,'safety',{demo})) return
      if(req.method==='GET' && req.url==='/favicon.ico') return send(204,'')
      if(req.method==='GET' && assets.has(req.url)) return send(200,...assets.get(req.url))
      if(!demo && req.url==='/api/suite-drafts'){
        if(req.headers.origin!=='http://'+host) return send(403,{error:'Use the Safety page.'})
        const user=who()
        if(!user) return send(401,{error:'Sign in again.'})
        return drafts(req,res,draftOwner(user))
      }
      if(outside && req.method==='GET' && req.url==='/api/training')
        return who()?send(200,await outside()):send(401,{error:'Sign in again.'})
      if(req.url!=='/api' || !['GET','POST'].includes(req.method)) return send(404,{error:'Unknown route.'})
      let user=who(), code
      if(req.method==='POST') {
        if(req.headers.origin!=='http://'+host || req.headers['content-type']!=='application/json')
          return send(403,{error:'Use the Safety page.'})
        // Only someone signed in can send a whole list.
        const most=user?4000000:16000
        let raw=''
        req.setEncoding('utf8')
        for await(const chunk of req) {
          raw+=chunk
          if(raw.length>most) return send(413,{error:'Request too large.'})
        }
        const p=JSON.parse(raw)??{}
        if(demo) await store.write(p)
        else if(['setup','login','recover'].includes(p.action)) session(user=await accounts[p.action](p))
        else if(p.action==='logout') {
          session(null)
          user=null
        } else {
          user=who()
          if(!user) return send(401,{error:'You are signed out.',signedOut:true})
          if(p.action==='password') {
            await accounts.password(p,user)
            session(user)
          } else if(p.action==='recovery') code=await accounts.code(p,key)
          else {
            if(['invite','reset','access','toggle'].includes(p.action)) await accounts.manage(p,key)
            else await store.write(p,user)
            user=who()
          }
        }
      }
      if(!user) return send(200,{user:null,setup:accounts.empty()})
      const state=store.read()
      send(200,{...(user.injuries?state:withoutInjuries(state)),demo,practice,user,linked:Boolean(outside),
        ...(!demo && {drafts:draftOwner(user),team:user.role==='owner'?accounts.team():[],
          recovery:user.role==='owner'?accounts.recovery(user.login):null,...(code && {code})})})
    } catch(e) {
      if(e instanceof Invalid) return send(e.status,{error:e.message})
      if(e instanceof SyntaxError) return send(400,{error:'Invalid request.'})
      console.error(e.code)
      send(500,{error:'Could not access safety records. Refresh and check storage.'})
    }
  })
  server.suiteBusy=store.busy
  return server
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const practice=process.argv.includes('--practice'), demo=practice || process.argv.includes('--demo')
  let home=process.env.SAFETY_HOME || join(homedir(),'Business Suite Data','Safety')
  if(!demo && process.platform==='win32' && process.env.CENTRAL_BACKUP_ON_START!=='0' && process.env.CI!=='true') {
    const config=join(homedir(),'Central Storage Backups','safety.json')
    try {
      const registered=JSON.parse(readFileSync(config,'utf8')).home
      if(!isAbsolute(registered) || (process.env.SAFETY_HOME && resolve(home).toLowerCase()!==resolve(registered).toLowerCase()))
        throw Error('Check SAFETY_HOME against the registered Central Storage Backup folder.')
      home=registered
    } catch(error) { if(error.code!=='ENOENT') throw error }
  }
  if(!demo && !isAbsolute(home)) throw Error('Use an absolute SAFETY_HOME.')
  if(!demo) mkdirSync(home,{recursive:true,mode:0o700})
  if(process.argv.includes('--forget-accounts')) {
    console.error('This command was removed, because anyone who uses this computer could take over the injury log. Nothing has changed.\n'+
      'Use your recovery code, or ask another owner: https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/compliance-safety/docs/security.md#forgotten-passwords')
    process.exit(1)
  }
  const store=openStore(demo?':memory:':join(home,'safety.sqlite'),demo?{}:process.env)
  if(demo && !practice) await seed(store)
  const port=practice?4413:Number(process.env.SAFETY_PORT || (demo?4411:4410))
  const server=serve(store,demo,demo?null:training(process.env),practice)
  if(!demo) watchUpdates('Compliance & Safety',{busy:()=>server.suiteBusy()})(server)
  server.once('close',()=>store.close())
  server.listen(port,'127.0.0.1',()=>{
    const url='http://127.0.0.1:'+server.address().port
    console.log(practice?'Practice copy • empty again when it stops':demo?'Sample data • resets on exit':home,url)
    if(!demo) requestStartupBackup()
    if(process.platform==='win32' && process.argv.includes('--open'))
      spawn('explorer.exe',[url],{windowsHide:true}).unref()
  })
  // B.A.R.T.A holds the other end of a practice copy. Once it is gone, the copy goes too.
  if(process.argv.includes('--tied')) process.stdin.on('close',()=>process.exit()).resume()
}
