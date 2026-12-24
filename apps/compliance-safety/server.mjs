import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {isAbsolute,join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {openStore, Invalid} from './store.mjs'
import {seed} from './demo.mjs'
import watchUpdates from './suite-restart.cjs'
import drafts from './suite-drafts.cjs'
import requestStartupBackup from './central-backup.cjs'

const assets=new Map(['index.html','app.js','domain.js','rules.js','pages.js','style.css'].map(file=>[
  file==='index.html'?'/':'/'+file,
  [readFileSync(new URL('./public/'+file,import.meta.url)),file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':'text/html']
]))
export function serve(store,demo) {
  const server=createServer(async(req,res)=>{
    const host='127.0.0.1:'+req.socket.localPort
    function send(status,data,type='application/json') {
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
      res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))
    }
    try {
      if(req.headers.host!==host) return send(403,{error:'Use the local address.'})
      if(req.method==='GET' && assets.has(req.url)) return send(200,...assets.get(req.url))
      if(!demo && req.url==='/api/suite-drafts'){
        if(req.headers.origin!=='http://'+host) return send(403,{error:'Use the Safety page.'})
        return drafts(req,res,['Compliance & Safety','local',store.workspace])
      }
      if(req.url!=='/api' || !['GET','POST'].includes(req.method)) return send(404,{error:'Unknown route.'})
      if(req.method==='POST') {
        if(req.headers.origin!=='http://'+host || req.headers['content-type']!=='application/json')
          return send(403,{error:'Use the Safety page.'})
        let raw=''
        req.setEncoding('utf8')
        for await(const chunk of req) {
          raw+=chunk
          if(raw.length>16000) return send(413,{error:'Request too large.'})
        }
        await store.write(JSON.parse(raw)??{})
      }
      send(200,{...store.read(),demo,workspace:demo?undefined:store.workspace})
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
  const demo=process.argv.includes('--demo')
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
  const store=openStore(demo?':memory:':join(home,'safety.sqlite'),demo?{}:process.env)
  if(demo) await seed(store)
  const port=Number(process.env.SAFETY_PORT || (demo?4411:4410))
  const server=serve(store,demo)
  if(!demo) watchUpdates('Compliance & Safety',{busy:()=>server.suiteBusy()})(server)
  server.once('close',()=>store.close())
  server.listen(port,'127.0.0.1',()=>{
    const url='http://127.0.0.1:'+server.address().port
    console.log(demo?'Sample data • resets on exit':home,url)
    if(!demo) requestStartupBackup()
    if(process.platform==='win32' && process.argv.includes('--open'))
      spawn('explorer.exe',[url],{windowsHide:true}).unref()
  })
}
