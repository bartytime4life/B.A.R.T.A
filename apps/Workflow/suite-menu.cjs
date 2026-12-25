// The menu of B.A.R.T.A apps beside this app's name: where each one opens, and whether it is open now.
// Every app has the same copy of suite-menu.js, .json and .cjs. Change them all together;
// front-door/test/menu.test.mjs compares them. Nothing is sent to another app.
const {readFileSync}=require('node:fs')
const {connect}=require('node:net')
const {join}=require('node:path')

const known=JSON.parse(readFileSync(join(__dirname,'suite-menu.json'),'utf8'))
const script=readFileSync(join(__dirname,'suite-menu.js'))
const local=/^http:\/\/127\.0\.0\.1(:\d+)?$/

// Settings such as SALES_WORKFLOW_URL name another address. Without one, an app is expected at its usual port.
// Sample apps only point at sample apps, so nobody lands in real records from the sample.
function addresses(app,{demo=false,env=process.env}={}) {
  const prefixes=[app,...(app==='maintenance'?['cmms']:[])]
  return known.map(({id,name,about,setting,port,alone,sample,samplePath=''})=>{
    const own=demo?undefined:prefixes.flatMap(p=>[id,...(setting?[setting]:[])].map(t=>env[(p+'_'+t+'_URL').toUpperCase()])).find(Boolean)
    // An address that isn't a plain web address is left out rather than guessed.
    const good=own && URL.canParse(own) && new URL(own).origin===own && (own.startsWith('https://') || local.test(own))
    const url=own?(good?own:null):'http://127.0.0.1:'+(demo?sample+samplePath:alone && !env.LEDGER_DATA_ROOT?alone:port)
    return {id,name,about,url,here:id===app}
  })
}

// null means the app is at another address, so nobody can tell from here.
function open(url,wait=600) {
  if(!url) return Promise.resolve(false)
  const {hostname,port}=new URL(url)
  if(hostname!=='127.0.0.1') return Promise.resolve(null)
  return new Promise(done=>{
    const socket=connect({host:hostname,port:Number(port)||80})
    const finish=answer=>{ socket.destroy(); done(answer) }
    socket.setTimeout(wait,()=>finish(false))
    socket.once('connect',()=>finish(true)).once('error',()=>finish(false))
  })
}
const list=(app,options)=>Promise.all(addresses(app,options).map(async a=>({...a,open:a.here || await open(a.url)})))

/** Answers the menu's two addresses and returns true, or returns false for anything else. Check the Host header first. */
function suiteMenu(req,res,app,{demo=false,origin=null,env=process.env}={}) {
  const path=req.url.split('?')[0]
  if(req.method!=='GET' || !['/suite-menu.js','/api/suite-menu'].includes(path)) return false
  const send=(status,type,body)=>{
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'})
    res.end(body)
  }
  if(!['same-origin','none',undefined].includes(req.headers['sec-fetch-site'])) send(403,'text/plain','Not allowed from another page.')
  // Someone who connects from another computer can't open 127.0.0.1, so there the page has no menu.
  else if(origin) path==='/suite-menu.js'?send(200,'text/javascript','// No menu at a shared address.'):send(404,'text/plain','Not found.')
  else if(path==='/suite-menu.js') send(200,'text/javascript',script)
  else list(app,{demo,env}).then(apps=>send(200,'application/json',JSON.stringify({apps})))
  return true
}
module.exports=Object.assign(suiteMenu,{addresses,known})
