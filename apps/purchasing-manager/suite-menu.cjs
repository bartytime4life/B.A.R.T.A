// The menu of B.A.R.T.A apps beside this app's name: where each one opens, and whether it is open now.
// Every app has the same copy of suite-menu.js, .json and .cjs. Change them all together;
// front-door/test/menu.test.mjs compares them. Nothing is sent to another app.
const {readFileSync}=require('node:fs')
const {connect}=require('node:net')
const {join}=require('node:path')

const known=JSON.parse(readFileSync(join(__dirname,'suite-menu.json'),'utf8'))
const script=readFileSync(join(__dirname,'suite-menu.js'))
const local=/^http:\/\/127\.0\.0\.1(:\d+)?$/

function networkURL(env,id) {
  if(!env.BARTA_NETWORK_ID)return undefined
  let urls
  try{urls=JSON.parse(env.BARTA_NETWORK_URLS||'{}')}catch{throw Error('Invalid suite network settings')}
  const value=urls[id==='ledger'?'accounting':id]
  if(value!==undefined && !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(value))throw Error('Configured suite links must stay on this computer')
  return value
}

// Settings such as SALES_WORKFLOW_URL name another address. Without one, an app is expected at its usual port.
// Sample apps only point at sample apps, so nobody lands in real records from the sample.
function addresses(app,{demo=false,env=process.env}={}) {
  const prefixes=[app,...(app==='maintenance'?['cmms']:[])]
  return known.map(({id,name,about,setting,port,alone,sample,samplePath=''})=>{
    const own=demo?undefined:prefixes.flatMap(p=>[id,...(setting?[setting]:[])].map(t=>env[(p+'_'+t+'_URL').toUpperCase()])).find(Boolean)
    // An address that isn't a plain web address is left out rather than guessed.
    const good=own && URL.canParse(own) && new URL(own).origin===own && (own.startsWith('https://') || local.test(own))
    const configured=networkURL(env,id)
    const url=configured?configured+(demo?samplePath:''):own?(good?own:null):'http://127.0.0.1:'+(demo?sample+samplePath:alone && !env.LEDGER_DATA_ROOT?alone:port)
    return {id,name,about,url,here:id===app}
  })
}

// null means the app is at another address, so nobody can tell from here.
function open(url,wait=600,installation=null,id=null) {
  if(!url) return Promise.resolve(false)
  if(installation)return fetch(new URL('/api/suite-identity',url),{signal:AbortSignal.timeout(wait),redirect:'error'}).then(r=>r.json()).then(x=>x.installation===installation && x.app===id).catch(()=>false)
  const {hostname,port}=new URL(url)
  if(hostname!=='127.0.0.1') return Promise.resolve(null)
  return new Promise(done=>{
    const socket=connect({host:hostname,port:Number(port)||80})
    const finish=answer=>{ socket.destroy(); done(answer) }
    socket.setTimeout(wait,()=>finish(false))
    socket.once('connect',()=>finish(true)).once('error',()=>finish(false))
  })
}
const list=(app,options)=>Promise.all(addresses(app,options).map(async a=>({...a,open:a.here || await open(a.url,600,options.env?.BARTA_NETWORK_ID??null,a.id)})))

// Shared links are operator-provided origins only. Never probe peers or expose launcher controls.
function sharedApps(app,env) {
  const apps=[]
  for(const {id,name,about} of known) {
    if(id==='barta') continue
    const here=id===app
    const url=here?null:env['BARTA_MENU_'+id.toUpperCase()+'_URL']
    if(!here && !teamOrigin(url)) continue
    apps.push({id,name,about,url,here,open:here?true:null})
  }
  return apps.length>1?apps:null
}

function teamOrigin(value) {
  if(typeof value!=='string' || !/^https:\/\/[a-z0-9.-]+(:[1-9]\d{0,4})?$/.test(value)) return false
  if(!URL.canParse(value) || new URL(value).origin!==value) return false
  const host=new URL(value).hostname
  if(/^[0-9.]+$/.test(host)) return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
  return host.length<=253 && host.includes('.') && !host.endsWith('.localhost') &&
    /^[a-z]/.test(host.split('.').at(-1)) &&
    host.split('.').every(label=>/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
}

/** Answers the menu's two addresses and returns true, or returns false for anything else. Check the Host header first. */
function suiteMenu(req,res,app,{demo=false,origin=null,env=process.env}={}) {
  const path=req.url.split('?')[0]
  if(req.method!=='GET' || !['/suite-menu.js','/api/suite-menu','/api/suite-identity'].includes(path)) return false
  const send=(status,type,body)=>{
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'})
    res.end(body)
  }
  if(!['same-origin','none',undefined].includes(req.headers['sec-fetch-site'])) send(403,'text/plain','Not allowed from another page.')
  else if(path==='/api/suite-identity') send(200,'application/json',JSON.stringify({app,installation:env.BARTA_NETWORK_ID??null}))
  else if(origin) {
    const apps=demo?null:sharedApps(app,env)
    if(!apps) path==='/suite-menu.js'?send(200,'text/javascript','// No menu at a shared address.'):send(404,'text/plain','Not found.')
    else if(path==='/suite-menu.js') send(200,'text/javascript',script)
    else send(200,'application/json',JSON.stringify({apps,shared:true}))
  }
  else if(path==='/suite-menu.js') send(200,'text/javascript',script)
  else list(app,{demo,env}).then(apps=>send(200,'application/json',JSON.stringify({apps,installation:env.BARTA_NETWORK_ID??null})))
  return true
}
module.exports=Object.assign(suiteMenu,{addresses,known,networkURL,open})
