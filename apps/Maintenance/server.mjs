import {createServer} from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import watchUpdates from './suite-restart.cjs';
import drafts from './suite-drafts.cjs';
import requestStartupBackup from './central-backup.cjs';
import {homedir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {apply,check,empty,sample,tick,forecast} from './model.mjs';
import {workflow,prepare,assist} from './bridge.mjs';
import {training,checks,sampleTraining} from './training.mjs';
import {ordersCSV} from './report.mjs';
import {openWeb,connection} from './web.mjs';
import {openAccounts,setting} from './accounts.mjs';
import QRCode from './qr.cjs';
import suiteMenu from './suite-menu.cjs';

function label(url) {
  const qr=new QRCode(-1,0);
  qr.addData(url);qr.make();
  const n=qr.getModuleCount();
  let path='';
  for(let y=0;y<n;y++) for(let x=0;x<n;x++)
    if(qr.isDark(y,x)) path+='M'+x+' '+y+'h1v1h-1z';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 '+(n+8)+' '+(n+8)+'" shape-rendering="crispEdges"><rect x="-4" y="-4" width="100%" height="100%" fill="white"/><path d="'+path+'"/></svg>';
}
const files={'/qwen.js':['qwen.js','text/javascript'],'/qwen.css':['qwen.css','text/css'],
  '/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css'],
  '/switching.mjs':['switching.mjs','text/javascript']};

function openLocal(env,demo,practice) {
  const home=env.CMMS_HOME||join(homedir(),'.maintenance-desk');
  if(!demo) mkdirSync(home,{recursive:true,mode:0o700});
  const db=new DatabaseSync(demo?':memory:':join(home,'desk.sqlite'));
  db.exec('CREATE TABLE IF NOT EXISTS desk (id INTEGER PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO desk VALUES(1,0,?)').run(JSON.stringify(demo && !practice?sample(today(env)):empty()));
  db.prepare('INSERT OR IGNORE INTO desk VALUES(2,0,?)').run('{"people":[]}');
  const row=id=>({
    load() {
      const {rev,data}=db.prepare('SELECT * FROM desk WHERE id=?').get(id);
      return {rev,s:JSON.parse(data)};
    },
    save:(s,rev)=>db.prepare('UPDATE desk SET data=?,rev=rev+1 WHERE id=? AND rev=?').run(JSON.stringify(s),id,rev).changes===1
  });
  // Row 1 has the records and row 2 the accounts.
  return {...row(1),accounts:row(2),close:()=>db.close()};
}
const today=env=>new Intl.DateTimeFormat('sv-SE',{timeZone:env.CMMS_ZONE||'America/Chicago'}).format(new Date());
// Ties the records to one Workflow site and login. Returns whether that is new.
function pin(env,s) {
  if(!env.WF_SITE || !env.WF_LOGIN) return false;
  const identity=JSON.stringify([env.WF_SITE,env.WF_LOGIN]);
  if(s.workflow && s.workflow!==identity) throw Error('Restore this database’s Workflow site and login.');
  if(s.workflow) return false;
  s.workflow=identity;
  return true;
}
const stale='Records changed. Refresh before trying again.';

// `web` is the desk of a copy on a web host. See start().
// practice is an empty copy that keeps nothing, to try an import from the Switch to B.A.R.T.A guide.
export function build(env,demo=false,web=null,practice=false) {
  const origin=demo?null:env.CMMS_ORIGIN;
  if(origin) check(new URL(origin).origin===origin && origin.startsWith('https://'),'Use a private HTTPS origin.');
  if(env.CMMS_MODEL) check(!/cloud/i.test(env.CMMS_MODEL),'Choose an installed local model.');
  const users=demo?[]:setting(env.CMMS_USERS);
  const day=()=>today(env);
  const desk=web||openLocal(env,demo,practice);
  if(!web && !demo) {
    try {
      const {s,rev}=desk.load();
      const initialize=!!env.CMMS_PULSE_USERS && s.availability===undefined;
      if(initialize) s.availability=[];
      if(pin(env,s) || initialize) check(desk.save(s,rev),stale);
    } catch(e) {desk.close();throw e;}
  }
  const accounts=demo?null:openAccounts(desk.accounts);
  // Only a desk that nobody else can reach lets its first visitor become the owner.
  const open=!web && !origin;
  const ready=(async()=>{
    if(demo) return;
    await accounts.adopt(users);
    check(open || !await accounts.empty(),'Set CMMS_USERS with a name and a password of 14+ characters for the first owner. See docs/install.md.');
  })();
  ready.catch(()=>{}); // Reported by start() and by each request.
  const load=()=>desk.load();
  const save=async(s,rev)=>check(await desk.save(s,rev),stale);
  // For the app's own changes: starts over when someone else saved first.
  async function update(change) {
    for(let left=5;;left--) {
      const {s,rev}=await load();
      if(!change(s)) return {s,rev};
      if(await desk.save(s,rev)) return {s,rev:rev+1};
      check(left>1,stale);
    }
  }
  const learners=practice?null:demo?sampleTraining(day()):training(env);
  const sessions=new Map(), sending=new Set();
  let attempts=0,windowEnd=0;
  const secure=!!web||!!origin;
  const cookie=secure?'__Host-cmms':'cmms_local';
  const server=createServer(async(req,res)=>{
    function send(value,code=200,type='application/json') {
      res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
      res.end(type==='application/json'?JSON.stringify(value):value);
    }
    try {
      const base=origin||'http://127.0.0.1:'+req.socket.localPort;
      const post=req.method==='POST',route=req.url;
      // A web host's proxy decides which address reaches the app, so there the browser says
      // whether a change came from this app's own page. Other sites can't fake that header.
      const own=web?req.headers['sec-fetch-site']==='same-origin':req.headers.origin===base;
      if((!web && req.headers.host!==new URL(base).host) || (post && (!own ||
        req.headers['content-type']!=='application/json')) || (!post && req.method!=='GET' && !(web && req.method==='HEAD')))
        return send({error:'Use the configured address.'},403);
      if(suiteMenu(req,res,'maintenance',{demo,origin:web||origin,env})) return;
      if(!post && Object.hasOwn(files,route)) {
        const [file,type]=files[route];
        return send(readFileSync(new URL('./'+file,import.meta.url)),200,type);
      }
      const key=req.headers.cookie?.split(/; */).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
      // Only someone signed in can send a whole list.
      const most=route==='/change' && (demo || sessions.get(key)?.until>=Date.now())?4000000:10000;
      let p={};
      if(post && route!=='/api/suite-drafts') {
        let raw='';
        req.setEncoding('utf8');
        for await(const chunk of req) {raw+=chunk;check(raw.length<most,'Request too large.');}
        try {p=JSON.parse(raw);} catch {throw Error('Invalid JSON.');}
        check(p && typeof p==='object' && !Array.isArray(p));
      }
      await ready;
      const now=Date.now();
      for(const [id,v] of sessions) if(v.until<now) sessions.delete(id);
      function signIn(person) {
        const id=randomBytes(32).toString('hex');
        sessions.delete(key);
        sessions.set(id,{actor:person.login,version:person.version,until:now+28800000});
        res.setHeader('Set-Cookie',cookie+'='+id+'; HttpOnly; SameSite=Lax; Path=/'+(secure?'; Secure':''));
        return send({});
      }
      if(post && !demo && ['/login','/setup','/password'].includes(route)) {
        if(now>=windowEnd){windowEnd=now+60000;attempts=0;}
        if(++attempts>30) return send({error:'Wait one minute.'},429);
      }
      if(post && !demo && route==='/login') {
        const person=await accounts.login(p.user,p.password);
        return person?signIn(person):send({error:'Sign-in failed.'},401);
      }
      if(post && !demo && open && route==='/setup') return signIn(await accounts.setup(p.user,p.password));
      if(post && route==='/logout'){sessions.delete(key);return send({});}
      const session=sessions.get(key),person=!demo && session?await accounts.current(session):null;
      const actor=demo?'Demo':person?.login;
      if(!actor) return send({error:'Sign in again.',setup:open && await accounts.empty()},401);
      if(post && !demo && route==='/password') return signIn(await accounts.password(actor,p.current,p.password));
      if(post && !demo && route==='/people') {
        await accounts.manage(actor,{action:p.action,login:p.login,password:p.password});
        await update(s=>s.events.push({actor,day:day(),change:{action:'account '+p.action,id:p.login}}));
        return send({});
      }
      if(post && route==='/api/qwen') return (await import('./local-qwen.cjs')).default(req,res,p);
      const today=day();
      const canReport=demo || (!web && (env.CMMS_PULSE_USERS||'').split(',').includes(actor));
      if(!post && route==='/state') {
        const {s,rev}=await update(s=>{
          const n=s.jobs.length;
          tick(s,today);
          return s.jobs.length!==n;
        });
        const data=await learners?.read();
        const needs=new Map(s.assets.map(a=>[a.id,a.needs||[]]));
        return send({...s,assets:s.assets.map(a=>({...a,predicted:forecast(a)})),
          jobs:s.jobs.map(j=>!j.done && needs.get(j.asset).length?{...j,checks:checks(j,needs.get(j.asset),data,today)}:j),
          training:data && {issue:data.issue,source:data.source,courses:data.courses?.filter(c=>!c.archived),
            people:data.people?.filter(p=>!p.archived).map(p=>p.name)},
          rev,today,actor,demo,practice,canReport,owner:!!person?.owner,people:person?.owner?await accounts.team():[],oldSetting:!!person?.owner && !!users.length,ai:!!env.CMMS_MODEL,wf:!demo && !!env.WF_URL});
      }
      const {s,rev}=await load();
      // Drafts are files beside the Central backups, which a web host doesn't have.
      if(post && route==='/api/suite-drafts' && !demo && !web)
        return drafts(req,res,actor,s.site);
      if(!post && route==='/orders.csv') {
        res.setHeader('Content-Disposition','attachment; filename="maintenance-'+today+'.csv"');
        return send(ordersCSV(s),200,'text/csv');
      }
      if(!post && route.startsWith('/qr/') && s.assets.some(a=>a.id===route.slice(4)))
        return send(label((web && !origin?'https://'+req.headers.host:base)+'/#asset/'+route.slice(4)),200,'image/svg+xml');
      if(post && route==='/assist') return send({answer:await assist(env.CMMS_MODEL,s,p)});
      if(post && route==='/suite' && !demo) return send(await workflow(env));
      if(post && route==='/change') {
        check(Object.keys(p).every(k=>!['password','user'].includes(k)));
        check(p.rev===rev,'Records changed. Refresh before trying again.');
        if(p.action==='availability') check(canReport,'Availability reporting is disabled for this account.');
        if(p.action==='needs') {
          // Titles come from Training, so the browser only sends course numbers.
          check(Array.isArray(p.courses));
          const data=p.courses.length?await learners?.read():{courses:[]};
          check(data?.courses,data?.issue||'Training isn’t connected.');
          p.needs=[...new Set(p.courses)].map(id=>{
            const course=data.courses.find(c=>c.id===id && !c.archived);
            check(course,'Choose courses that are active in Training.');
            return {id,name:course.name,source:data.source};
          });
          delete p.courses;
        }
        if(p.action==='prepare') {
          prepare(s,p,actor);
        } else if(p.action==='send' && !demo) {
          const t=s.tickets.find(x=>x.body.request===p.request);
          check(t && !t.sent && !sending.has(p.request),'Already sent or in progress.');
          sending.add(p.request);
          try {
            const id=await workflow(env,t);
            await update(s=>{
              s.tickets.find(x=>x.body.request===p.request).sent=id;
              return s.events.push({actor,day:today,change:p});
            });
            return send({});
          } finally {sending.delete(p.request);}
        } else apply(s,p,actor,today);
        if(p.action==='prepare') s.events.push({actor,day:today,change:p});
        await save(s,rev);return send({});
      }
      send({error:'Unknown route.'},404);
    } catch(e) {
      if(web && (e.constructor!==Error || e.code)) console.error(e);
      send({error:e.constructor===Error && !e.code?e.message:'Request failed. Check configuration and connectivity.'},400);
    }
  });
  server.once('close',()=>desk.close());
  server.ready=ready;
  return server;
}
async function start(env) {
  const practice=process.argv.includes('--practice'),demo=practice || process.argv.includes('--demo');
  // Web hosts such as GoDaddy set DB_HOST and PORT. A copy on your own computer has neither.
  if(!demo && env.DB_HOST) {
    const web=await openWeb(connection());
    const {s,rev}=await web.load();
    if(pin(env,s)) check(await web.save(s,rev),stale);
    const server=build(env,false,web);
    await server.ready;
    server.listen(Number(env.PORT||4388),'0.0.0.0',()=>console.log('Maintenance is running with its records in MySQL.'));
    return;
  }
  const port=practice?4391:demo ? Number(env.BARTA_NETWORK_ID ? env.CMMS_PORT||4389 : 4389) : Number(env.CMMS_PORT||4388);
  if(!demo) env.CMMS_HOME=resolve(env.CMMS_HOME||join(homedir(),'.maintenance-desk'));
  const server=build(env,demo,null,practice);
  await server.ready;
  if(!demo) watchUpdates('Maintenance')(server);
  server.listen(port,'127.0.0.1',()=>{
    if(!demo) requestStartupBackup();
    console.log(practice?'Practice copy':demo?'Temporary sample':'Maintenance',
      !demo && env.CMMS_ORIGIN||'http://127.0.0.1:'+server.address().port);
    if(!demo && env.PORT) console.log('Only this computer can open it. On a web host, turn on the MySQL database.');
  });
  // B.A.R.T.A holds the other end of a practice copy. Once it is gone, the copy goes too.
  if(process.argv.includes('--tied')) process.stdin.on('close',()=>process.exit()).resume();
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  start(process.env).catch(e=>{console.error(e.message);process.exit(1);});
}
