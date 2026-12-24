import {createServer} from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import watchUpdates from './suite-restart.cjs';
import drafts from './suite-drafts.cjs';
import requestStartupBackup from './central-backup.cjs';
import {homedir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {apply,check,empty,sample,tick,forecast} from './model.mjs';
import {workflow,prepare,assist} from './bridge.mjs';
import {training,checks,sampleTraining} from './training.mjs';
import {ordersCSV} from './report.mjs';
import QRCode from './qr.cjs';

function label(url) {
  const qr=new QRCode(-1,0);
  qr.addData(url);qr.make();
  const n=qr.getModuleCount();
  let path='';
  for(let y=0;y<n;y++) for(let x=0;x<n;x++)
    if(qr.isDark(y,x)) path+='M'+x+' '+y+'h1v1h-1z';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 '+(n+8)+' '+(n+8)+'" shape-rendering="crispEdges"><rect x="-4" y="-4" width="100%" height="100%" fill="white"/><path d="'+path+'"/></svg>';
}
const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
const digest=v=>createHash('sha256').update(v).digest();

export function build(env,demo=false) {
  const origin=demo?null:env.CMMS_ORIGIN;
  if(origin) check(new URL(origin).origin===origin && origin.startsWith('https://'),'Use a private HTTPS origin.');
  if(env.CMMS_MODEL) check(!/cloud/i.test(env.CMMS_MODEL),'Choose an installed local model.');
  const users=demo?{}:JSON.parse(env.CMMS_USERS||'{}');
  if(!demo) check(Object.keys(users).length && Object.entries(users).every(([k,v])=>
    /^[\w.-]{2,36}$/.test(k) && typeof v==='string' && v.length>=14),'Set CMMS_USERS with passwords of 14+ characters.');
  const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:env.CMMS_ZONE||'America/Chicago'}).format(new Date());
  const home=env.CMMS_HOME||join(homedir(),'.maintenance-desk');
  if(!demo) mkdirSync(home,{recursive:true,mode:0o700});
  const db=new DatabaseSync(demo?':memory:':join(home,'desk.sqlite'));
  db.exec('CREATE TABLE IF NOT EXISTS desk (id INTEGER PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO desk VALUES(1,0,?)').run(JSON.stringify(demo?sample(day()):empty()));
  function load() {
    const {rev,data}=db.prepare('SELECT * FROM desk WHERE id=1').get();
    return {rev,s:JSON.parse(data)};
  }
  function save(s,rev) {
    check(db.prepare('UPDATE desk SET data=?,rev=rev+1 WHERE id=1 AND rev=?').run(JSON.stringify(s),rev).changes,
      'Records changed. Refresh before trying again.');
  }
  if(!demo && env.WF_SITE && env.WF_LOGIN) {
    const {s,rev}=load();
    const identity=JSON.stringify([env.WF_SITE,env.WF_LOGIN]);
    if(s.workflow && s.workflow!==identity) {db.close();throw Error('Restore this database’s Workflow site and login.');}
    if(!s.workflow) {s.workflow=identity;save(s,rev);}
  }
  const learners=demo?sampleTraining(day()):training(env);
  const sessions=new Map(), sending=new Set();
  let attempts=0,windowEnd=0;
  const cookie=origin?'__Host-cmms':'cmms_local';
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
      if(req.headers.host!==new URL(base).host || (post && (req.headers.origin!==base ||
        req.headers['content-type']!=='application/json')) || (!post && req.method!=='GET'))
        return send({error:'Use the configured address.'},403);
      if(!post && Object.hasOwn(files,route)) {
        const [file,type]=files[route];
        return send(readFileSync(new URL('./'+file,import.meta.url)),200,type);
      }
      let p={};
      if(post && route!=='/api/suite-drafts') {
        let raw='';
        req.setEncoding('utf8');
        for await(const chunk of req) {raw+=chunk;check(raw.length<10000,'Request too large.');}
        try {p=JSON.parse(raw);} catch {throw Error('Invalid JSON.');}
        check(p && typeof p==='object' && !Array.isArray(p));
      }
      const key=req.headers.cookie?.split(/; */).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
      const now=Date.now();
      for(const [id,v] of sessions) if(v.until<now) sessions.delete(id);
      if(post && !demo && route==='/login') {
        if(now>=windowEnd){windowEnd=now+60000;attempts=0;}
        if(++attempts>30) return send({error:'Wait one minute.'},429);
        if(typeof p.user!=='string'||!Object.hasOwn(users,p.user)||typeof p.password!=='string'||
          !timingSafeEqual(digest(users[p.user]),digest(p.password))) return send({error:'Sign-in failed.'},401);
        const id=randomBytes(32).toString('hex');
        sessions.set(id,{actor:p.user,until:now+28800000});
        res.setHeader('Set-Cookie',cookie+'='+id+'; HttpOnly; SameSite=Lax; Path=/'+(origin?'; Secure':''));
        return send({});
      }
      if(post && route==='/logout'){sessions.delete(key);return send({});}
      const actor=demo?'Demo':sessions.get(key)?.actor;
      if(!actor) return send({error:'Sign in again.'},401);
      const {s,rev}=load(),today=day();
      if(post && route==='/api/suite-drafts' && !demo)
        return drafts(req,res,actor,s.site);
      if(!post && route==='/orders.csv') {
        res.setHeader('Content-Disposition','attachment; filename="maintenance-'+today+'.csv"');
        return send(ordersCSV(s),200,'text/csv');
      }
      if(!post && route==='/state') {
        const n=s.jobs.length;
        tick(s,today);
        const changed=s.jobs.length!==n;
        if(changed) save(s,rev);
        const data=await learners?.read();
        const needs=new Map(s.assets.map(a=>[a.id,a.needs||[]]));
        return send({...s,assets:s.assets.map(a=>({...a,predicted:forecast(a)})),
          jobs:s.jobs.map(j=>!j.done && needs.get(j.asset).length?{...j,checks:checks(j,needs.get(j.asset),data,today)}:j),
          training:data && {issue:data.issue,source:data.source,courses:data.courses?.filter(c=>!c.archived),
            people:data.people?.filter(p=>!p.archived).map(p=>p.name)},
          rev:rev+Number(changed),today,actor,demo,ai:!!env.CMMS_MODEL,wf:!demo && !!env.WF_URL});
      }
      if(!post && route.startsWith('/qr/') && s.assets.some(a=>a.id===route.slice(4)))
        return send(label(base+'/#asset/'+route.slice(4)),200,'image/svg+xml');
      if(post && route==='/assist') return send({answer:await assist(env.CMMS_MODEL,s,p)});
      if(post && route==='/suite' && !demo) return send(await workflow(env));
      if(post && route==='/change') {
        check(Object.keys(p).every(k=>!['password','user'].includes(k)));
        check(p.rev===rev,'Records changed. Refresh before trying again.');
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
            const latest=load();
            latest.s.tickets.find(x=>x.body.request===p.request).sent=id;
            latest.s.events.push({actor,day:today,change:p});
            save(latest.s,latest.rev);
            return send({});
          } finally {sending.delete(p.request);}
        } else apply(s,p,actor,today);
        if(p.action==='prepare') s.events.push({actor,day:today,change:p});
        save(s,rev);return send({});
      }
      send({error:'Unknown route.'},404);
    } catch(e) {
      send({error:e.constructor===Error && !e.code?e.message:'Request failed. Check configuration and connectivity.'},400);
    }
  });
  server.once('close',()=>db.close());
  return server;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  const demo=process.argv.includes('--demo');
  const port=demo?4389:Number(process.env.CMMS_PORT||4388);
  if(!demo) process.env.CMMS_HOME=resolve(process.env.CMMS_HOME||join(homedir(),'.maintenance-desk'));
  const server=build(process.env,demo);
  if(!demo) watchUpdates('Maintenance')(server);
  server.listen(port,'127.0.0.1',()=>{
    if(!demo) requestStartupBackup();
    console.log(demo?'Temporary sample':'Maintenance',
      !demo && process.env.CMMS_ORIGIN||'http://127.0.0.1:'+server.address().port);
  });
}
