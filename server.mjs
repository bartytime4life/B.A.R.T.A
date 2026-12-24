import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {openStore, Invalid} from './store.mjs'
import {seed} from './demo.mjs'

const assets=new Map(['index.html','app.js','domain.js','style.css'].map(file=>[
  file==='index.html'?'/':'/'+file,
  [readFileSync(new URL('./public/'+file,import.meta.url)),file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':'text/html']
]))
export function serve(store,demo) {
  return createServer(async(req,res)=>{
    const host='127.0.0.1:'+req.socket.localPort
    function send(status,data,type='application/json') {
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
      res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))
    }
    try {
      if(req.headers.host!==host) return send(403,{error:'Use the local address.'})
      if(req.method==='GET' && assets.has(req.url)) return send(200,...assets.get(req.url))
      if(req.url!=='/api' || !['GET','POST'].includes(req.method)) return send(404,{error:'Unknown route.'})
      if(req.method==='POST') {
        if(req.headers.origin!=='http://'+host || req.headers['content-type']!=='application/json')
          return send(403,{error:'Use the Training page.'})
        let raw=''
        req.setEncoding('utf8')
        for await(const chunk of req) {
          raw+=chunk
          if(raw.length>16000) return send(413,{error:'Request too large.'})
        }
        store.write(JSON.parse(raw)??{})
      }
      send(200,{...store.read(),demo})
    } catch(e) {
      if(e instanceof Invalid) return send(400,{error:e.message})
      if(e instanceof SyntaxError) return send(400,{error:'Invalid request.'})
      console.error(e.code)
      send(500,{error:'Could not access training records. Refresh and check storage.'})
    }
  })
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const demo=process.argv.includes('--demo')
  const home=process.env.TRAINING_HOME || join(homedir(),'Business Suite Data','Training')
  if(!demo) mkdirSync(home,{recursive:true,mode:0o700})
  const store=openStore(demo?':memory:':join(home,'training.sqlite'))
  if(demo) seed(store)
  const port=Number(process.env.TRAINING_PORT || (demo?4401:4400))
  const server=serve(store,demo)
  server.listen(port,'127.0.0.1',()=>{
    const url='http://127.0.0.1:'+server.address().port
    console.log(demo?'Sample data • resets on exit':home,url)
    if(process.platform==='win32' && process.argv.includes('--open'))
      spawn('explorer.exe',[url],{windowsHide:true}).unref()
  })
}
