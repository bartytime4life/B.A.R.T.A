import {reportAhead} from './lib/report-ahead.mjs';
import {delivery as orderDelivery} from './lib/order-delivery.mjs';
import {inspectValues} from './lib/freshness.mjs';
import {financialReview,valueHistory} from './lib/value-register.mjs';
import {reconcile} from './lib/reconcile.mjs';
import {hash} from 'node:crypto';
import {supplierHistory} from './lib/supplier-history.mjs';
import {stockProof} from './lib/custody-stock.mjs';
import {custodyRegister} from './lib/custody.mjs';
import {registerRuns,runDemand} from './lib/run-register.mjs';
import {upload} from './lib/ledger-upload.mjs';
import {orderJournal,orderHistory} from './lib/order-journal.mjs';
import { fabric,fabricVersion } from './lib/fabric.mjs';
import { historyLedger } from './lib/history-ledger.mjs';
import { forecastRegister } from './lib/forecast-register.mjs';
import { executionRegister, executionBasis, closedContext } from './lib/execution-store.mjs';
import { executiveRecords } from './lib/executive.mjs';
import { openLines, notices } from './lib/supply.mjs';
import { maintenanceReader } from './lib/pulse.mjs';
import { templates, tokens, editTemplate, mailer, externalState, invite, guest } from './lib/paperwork.mjs';
import watchUpdates from "./suite-restart.cjs";
import { enableBackup, requestStartupBackup } from './lib/central-backup.mjs';
import { createServer } from 'node:http';
import { createServer as createTLS } from 'node:https';
import { readFileSync } from 'node:fs';
import { openBoard } from './lib/storage.mjs';
import { integrate } from './lib/integration.mjs';
import { buildReport } from './src/report.mjs';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { Accounts } from './lib/accounts.mjs';
import { trainingTests } from './lib/training-checks.mjs';
import { Board } from './lib/board.mjs';
import { configuration } from './lib/config.mjs';
import { demoSnapshot } from './lib/demo.mjs';
import { Problem, requireThat } from './lib/problem.mjs';
import {taskView,taskResponses,sealSales} from './lib/task-view.mjs';
import {observer} from './lib/observer.mjs';
import { readSite, readSnapshot } from './lib/reader.mjs';
import { digestOf, readReport, siteDate } from './lib/report.mjs';
import { duties, kinds } from './lib/steps.mjs';
import suiteMenu from './suite-menu.cjs';

const files = new Map([['/sign',['sign.html','text/html']], ['/sign.js',['sign.js','text/javascript']],
  ['/', ['index.html','text/html']], ['/style.css',['style.css','text/css']],
  ['/qwen.js',['qwen.js','text/javascript']], ['/qwen.css',['qwen.css','text/css']],
  ['/order-fit.js',['order-fit.js','text/javascript']],
  ['/order-fit-view.js',['order-fit-view.js','text/javascript']],
  ['/order-fit.css',['order-fit.css','text/css']],
  ['/twin.js',['twin.js','text/javascript']],
  ['/twin-sample.js',['twin-sample.js','text/javascript']],
  ['/twin-view.js',['twin-view.js','text/javascript']],
  ['/forecast.js',['forecast.js','text/javascript']],
  ['/forecast-view.js',['forecast-view.js','text/javascript']],
  ['/optimizer.js',['optimizer.js','text/javascript']],
  ['/feasible.js',['feasible.js','text/javascript']],
  ['/investment.js',['investment.js','text/javascript']],
  ['/recovery-worker.js',['recovery-worker.js','text/javascript']],
  ['/recovery-view.js',['recovery-view.js','text/javascript']],
  ['/history.css',['history.css','text/css']],
  ...['value','learning','shortage','custody','run-events','run-floor','production-cost','fabric-view','fabric-lab','order-review','history-model','history-view','history-sample','reliability','weather','prevent','prevent-worker','backtest','month','execution','execution-board','execution-outcomes','execution-replay'].map(name=>['/'+name+'.js',[name+'.js','text/javascript']]),
  ['/execution.css',['execution.css','text/css']],
  ['/executive',['executive.html','text/html']],
  ['/executive.css',['executive.css','text/css']],
  ['/executive-home.js',['executive-home.js','text/javascript']],
  ['/executive-model.js',['executive-model.js','text/javascript']],
  ['/capabilities.js',['capabilities.js','text/javascript']],
  ['/pulse.js',['pulse.js','text/javascript']],
  ['/pulse-view.js',['pulse-view.js','text/javascript']],
  ['/recovery-lab.css',['recovery-lab.css','text/css']],
  ['/pulse.css',['pulse.css','text/css']],
  ['/twin.css',['twin.css','text/css']],
  ['/recovery.js',['recovery.js','text/javascript']],
  ['/decisions.js',['decisions.js','text/javascript']],
  ['/decisions.css',['decisions.css','text/css']],
  ['/disruptions.js',['disruptions.js','text/javascript']],
  ['/evidence.js',['evidence.js','text/javascript']],
  ['/packing.js',['packing.js','text/javascript']],
  ['/app.js',['app.js','text/javascript']], ['/mark.svg',['mark.svg','image/svg+xml']],
  // The help page also opens from disk, so its pictures keep the paths they have there.
  ['/help',['help.html','text/html']], ['/help.css',['help.css','text/css']],
  ['/docs/art/life-light.svg',['../docs/art/life-light.svg','image/svg+xml']],
  ['/docs/screens/my-work-guide.webp',['../docs/screens/my-work-guide.webp','image/webp']]]);
const headers = {
  'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer',
  'Cross-Origin-Resource-Policy':'same-origin', 'Cross-Origin-Opener-Policy':'same-origin', 'X-Frame-Options':'DENY',
  'Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};

async function body(req) {
  requireThat(req.headers['content-type']?.split(';')[0] === 'application/json', 'JSON required.', 415);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    requireThat(size <= (['/api/suite-drafts','/api/forecasts','/api/fabric'].includes(req.url) ? 1048576 : 64 * 1024), 'Request too large.', 413);
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString()); } catch { throw new Problem('Invalid JSON.'); }
  requireThat(value && typeof value === 'object' && !Array.isArray(value), 'Expected a JSON object.');
  return value;
}

// Billing steps need a person to confirm them. On a site with years of history,
// only ask about goods that moved shortly before Workflow was first used.
const lookback = 30;
const demoTeam = [['alex','manager',['buyer','receiver']], ['jordan','member',['payables_clerk']],
  ['casey','member',['shipper','planner']], ['riley','member',['purchase_approver','payment_approver']]];

export function buildServer(config) {
  const { demo, origin, home, root } = config;
  const site = demo ? demoSnapshot().site : root ? readSite(root) : null;
  const pulse=maintenanceReader(config.pulse,site?.site);
  const db = openBoard(home, root);
  const supply=notices(db,site?.site);
  const tests = trainingTests();
  let board, accounts, since;
  try {
    accounts = new Accounts(db);
    if (origin && accounts.empty()) throw Error('Start locally without WORKFLOW_ORIGIN and create the first manager first.');
    const setting = key => db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value;
    const pinned = setting('site');
    if (pinned && pinned !== site?.site) throw Error('Restore the original WORKFLOW_DATA_ROOT for this Workflow database.');
    if (site && !pinned) {
      const today = demo ? '2026-12-22' : siteDate(site.time_zone);
      const start = new Date(Date.parse(today) - lookback * 86400000).toISOString().slice(0,10);
      const put = db.prepare('INSERT INTO settings VALUES(?,?)');
      put.run('site', site.site);
      put.run('since', start);
    }
    since = setting('since');
    board = new Board(db);
    if (demo) for (const [login, role, list] of demoTeam) {
      db.prepare("INSERT INTO users(login,role,salt,password,duties) VALUES(?,?,'',x'',?)").run(login, role, JSON.stringify(list));
    }
  } catch (error) { db.close(); throw error; }

  const taskResponse=taskResponses(taskView(db,board));
  const watch=!demo&&site?observer(db,board,root,site,{compact:config.compactObserver}):null;
  // Read every feed, then bring the task list up to date with it.
  const ahead=config.reportAhead && !demo && site ? reportAhead(root) : null;
  let cache, cachedAt = 0;
  function records(fresh = false, projection = false, equipment = null) {
    if (!site) return { site:null, today:siteDate('UTC'), feeds:{}, sales:[] };
    const age=Date.now()-cachedAt;
    if (cache && (demo || (!fresh && age>=0 && age<5000))) {
      if(age>=4500) ahead?.prepare();
      return cache;
    }
    if(fresh || age<0) ahead?.invalidate();
    cache = null;
    let snapshot, found;
    try {
      snapshot = demo ? demoSnapshot() : readSnapshot(root);
      found = demo ? { state:'sample', issue:null, report:JSON.parse(readFileSync(new URL('./lib/demo-report.json', import.meta.url))) }
        : readReport(root, snapshot.site);
    } catch (error) {
      console.error('Shared folder could not be read:', error.message);
      throw new Problem('Check the shared site folder and site.json.', 503);
    }
    requireThat(snapshot.site.site === site.site, 'The shared site changed. Restore the original site.', 503);
    const today = demo ? '2026-12-22' : siteDate(snapshot.site.time_zone);
    const { report } = found;
    const current = (!fresh && ahead?.take(snapshot,today)) || buildReport(snapshot,{demo});
    // Drive status and dated controls affect the report but aren't part of the four outboxes.
    // Ledger's summary of its books has its own digest.
    const stale = !!report && !demo && (
      (report.sourceDigest ?? report.digest) !== digestOf(site.site,report.today,snapshot) ||
      (report.booksDigest ?? null) !== (current.booksDigest ?? null) ||
      (report.controlsAsOf != null && (report.controlsAsOf !== today || report.today !== today))
    );
    // Use saved Operations findings only for matching inputs. A missing or
    // outdated summary can be recomputed locally without writing to the site.
    const checkedReport = found.state === 'invalid' ? null : stale || !report ? current : report;
    const work = integrate(snapshot,current,{today,since,checkedReport,salesFile:config.salesFile,root:demo ? null : root});
    if (!projection) board.sync(work);
    const { name, time_zone } = snapshot.site;
    const feeds = Object.fromEntries(Object.entries(snapshot.feeds).map(([m, f]) =>
      [m, { state:demo ? 'sample' : f.state, records:f.records, latestAt:f.latestAt, issue:f.issues[0] ?? null, types:f.types }]));
    feeds.operations = { state:found.state, records:report?.findings.length ?? 0, latestAt:report?.today ?? null, issue:found.issue, types:[],
      // Say so when the other apps have published since Operations last looked.
      stale, computed:checkedReport === current };
    const csv = work.salesExport, { waiting } = work;
    feeds.sales = {state:demo ? 'sample' : [csv?.state,waiting?.state].includes('invalid') ? 'invalid' :
        waiting ? 'shared' : csv ? 'exported' : work.salesCount ? 'linked' : 'missing',
      references:work.salesCount, records:csv?.count ?? null, waiting:waiting?.count ?? null, types:[],
      issue:waiting?.state === 'invalid' ? 'Workflow cannot read the list of waiting orders. Open Sales to write it again.' :
        csv?.state === 'invalid' ? 'Replace the Sales CSV with an original export for this site.' : null};
    if (projection) {
      const sales=work.sales.map(({id,status,item,due,dispatch})=>({id,status,item,due,dispatch:{remaining:dispatch?.remaining}}));
      let inbound;
      if(config.supply) {
        try { inbound={lines:openLines(snapshot),history:supply.read()}; }
        catch { throw new Problem('Check Purchasing feed and notice history.',409); }
        try {
          const history=supplierHistory(snapshot,today);
          const key=(vendor,item,unit)=>JSON.stringify([vendor,item,unit]);
          const open=new Set(inbound.lines.map(l=>key(l.vendor,l.item,l.unit)));
          if(history) inbound.supplierHistory={...history,profiles:history.profiles.filter(p=>open.has(key(p.vendor,p.part,p.unit)))};
        } catch { inbound.supplierHistory=null; }
      }
      return {executionBasis:executionBasis(snapshot,inbound?.history??null,equipment),inbound,site:{site:site.site,time_zone},today,feeds:{desk:feeds.desk,shipping:feeds.shipping},sales};
    }
    cache = { site:{ site:site.site, name, time_zone }, today, feeds, sales:sealSales(work.sales) };
    cachedAt = Date.now();
    return cache;
  }
  const cookieName = origin ? '__Host-workflow' : 'workflow_local';
  const cookie = id => cookieName + '=' + id + '; HttpOnly; SameSite=Strict; Path=/' +
    (origin ? '; Secure' : '') + (id ? '' : '; Max-Age=0');

  const mail = demo ? null : config.mail;
  const delivery = mailer(db,mail,origin);
  const external = !!(mail?.external && origin);
  // Short-lived aggregate pressure only. Never retain users or request data.
  let lastRead=-Infinity, slowest=0;
  function pressure() {
    const value=performance.now()-lastRead<5000 ? slowest : 0;
    slowest=0;
    return value;
  }
  async function handle(req,res) {
    const expected = origin || 'http://127.0.0.1:' + req.socket.localPort;
    const send = (value, status = 200, type = 'application/json') => {
      res.writeHead(status, { ...headers, 'Content-Type':type + '; charset=utf-8' });
      res.end(type === 'application/json' ? JSON.stringify(value) : value);
    };
    try {
      // A link on a website or in web mail may open a page. The page itself holds no records.
      const opening = req.method === 'GET' && files.has(req.url) && req.headers['sec-fetch-mode'] === 'navigate' &&
        req.headers['sec-fetch-dest'] === 'document';
      requireThat(req.headers.host === new URL(expected).host && (!req.headers.origin || req.headers.origin === expected) &&
        (opening || req.headers['sec-fetch-site'] !== 'cross-site'), 'Open the configured Workflow address.', 403);
      if (suiteMenu(req,res,'workflow',{ demo, origin })) return;
      const route = req.url;
      const post = req.method === 'POST';
      requireThat(post || req.method === 'GET', 'Unsupported method.', 405);
      if (post) requireThat(req.headers.origin === expected, 'Use the Workflow page for changes.', 403);
      if (!post && files.has(route)) {
        const [file,type] = files.get(route);
        return send(readFileSync(new URL('./public/' + file, import.meta.url)), 200, type);
      }
      const input = post ? await body(req) : null;
      const key = (req.headers.cookie || '').split(/; */).find(s => s.startsWith(cookieName + '='))?.slice(cookieName.length+1);
      const user = demo ? { login:'alex', role:'manager', duties:accounts.list().find(u => u.login === 'alex').duties } : accounts.current(key);
      if (!post && route === '/api/session') return send({ demo:!!demo, setup:!demo && accounts.empty(), user });
      if (!demo && post && (route === '/api/setup' || route === '/api/login')) {
        const setup = route === '/api/setup';
        if (setup) requireThat(!origin && accounts.empty(), 'Setup is available on the host only, before first sign-in.', 403);
        const next = setup ? await accounts.create({ ...input, duties:Object.keys(duties) },true) : await accounts.verify(input);
        tests.close(key);
        accounts.sessions.delete(key);
        res.setHeader('Set-Cookie', cookie(accounts.session(next)));
        return send({ user:next });
      }
      if (!demo && post && route === '/api/recover') {
        const next = await accounts.recover(input);
        tests.close(key);
        accounts.sessions.delete(key);
        res.setHeader('Set-Cookie', cookie(accounts.session(next)));
        return send({ user:next });
      }
      if (post && route === '/api/logout') {
        tests.close(key);
        accounts.sessions.delete(key);
        res.setHeader('Set-Cookie',cookie(''));
        return send({ ok:true });
      }
      if (post && external && route === '/api/sign') {
        const result = guest(board,mail,input);
        if (result.ok) delivery.run();
        return send(result);
      }
      requireThat(user, 'Sign in again.', 401);
      if (post && route === '/api/qwen') return (await import('./local-qwen.cjs')).default(req,res,input);
      if (post && ['/api/templates','/api/invite','/api/revoke','/api/retry-mail'].includes(route)) {
        requireThat(user.role === 'manager','Manager access required.',403);
        if (route === '/api/templates') editTemplate(db,input);
        else if (route === '/api/revoke') {
          requireThat(Number.isSafeInteger(input.paper),'Choose a document.');
          const item = externalState(db,input.paper);
          requireThat(item && !item.signed,'No active invitation.',409);
          board.transaction(() => {
            db.prepare('DELETE FROM settings WHERE key=?').run('invite:'+input.paper);
            board.log(board.papers(input.paper)[0].task,user.login,'Revoked signature link for paperwork #'+input.paper);
          });
        }
        else if (route === '/api/invite') await invite(board,mail,origin,input,user);
        else {
          db.exec("UPDATE settings SET value=json_set(value,'$.attempts',0,'$.next',0) WHERE key GLOB 'mail:*'");
          delivery.run();
        }
        return send({ok:true});
      }
      const testing = route.startsWith('/api/training-test/');
      if (testing) {
        requireThat(!demo && site && user.role !== 'viewer', 'A configured site and write access are required.', 403);
        if (post && route === '/api/training-test/open') {
          requireThat(input.site === site.site, 'Check the Workflow site.', 409);
          tests.open(key);
          return send({ isolated:true });
        }
        if (post && route === '/api/training-test/close') {
          tests.close(key);
          return send({ cleaned:true });
        }
        if (!post && route === '/api/training-test/state') {
          return send({ isolated:true, user, duties, site:{site:site.site}, demo:false, tasks:tests.get(key).list() });
        }
      }
      if (post && !demo && route === '/api/suite-drafts')
        return (await import('./suite-drafts.cjs')).default(req,res,'Workflow',user,input);
      if(route==='/api/production-runs') {
        requireThat(!demo&&site&&user.role==='manager','Configured manager required.',403);
        let orders=[];
        try {
          const snapshot=readSnapshot(root);
          if(snapshot.site.site===site.site) orders=runDemand(snapshot);
        } catch { /* Keep pause and hold available without publisher data. */ }
        const run=()=>registerRuns(db,site.site,user.login,orders,input,Date.now(),config.crew,pulse);
        return send(post?board.transaction(run):run());
      }
      if (route==='/api/observer') {
        requireThat(watch&&user.role==='manager','Configured manager required.',403);
        if(post) {
          const before=watch.status();
          requireThat(input.login===user.login&&input.version===before.version,'Refresh publisher controls.',409);
          if(input.action==='start') {
            requireThat(!before.running&&[5000,15000,60000].includes(input.interval),'Check interval or refresh.',409);
            const adaptive=config.adaptiveObserver && input.interval===5000;
            watch.start(user.login,input.interval,()=>accounts.current(key)?.role==='manager',
              adaptive ? {minDelay:1500,responseMs:pressure} : undefined);
          } else if(input.action==='stop') watch.stop();
          else {
            requireThat(input.action==='inspect'&&before.feeds.some(f=>f.id===input.id),'Choose a publisher.',400);
            watch.tick(input.id,Date.now(),true);
          }
        }
        return send(watch.status());
      }
      if (route==='/api/ledger-upload') {
        requireThat(!demo&&site&&user.role==='manager','Configured manager required.',403);
        return send(board.transaction(()=>upload(db,site.site,user.login,input,fabricVersion(db,site.site))));
      }
      if (route==='/api/order-delivery') {
        requireThat(post&&!demo&&site&&user.role==='manager','Configured manager required.',403);
        requireThat(config.orderRecovery,'Local Operations review is disabled.',409);
        requireThat(input.login===user.login&&typeof input.demand==='string'&&/^DS-[0-9]{4,9}$/.test(input.demand),'Check demand ID.');
        let receiver;
        try {
          const {openInbox}=await import('../Operations/order-inbox.mjs');
          requireThat(accounts.current(key)?.role==='manager','Refresh manager access.',403);
          receiver=openInbox(home,root);
        } catch {throw new Problem('Operations review store unavailable. Check installation and recovery copies.',409);}
        try {
          const channel=orderDelivery(db,board,site.site,input.demand,receiver);
          if(input.action==='status') return send(channel.status());
          const fresh=['queue','deliver'].includes(input.action);
          const snapshot=fresh?readSnapshot(root):null;
          if(fresh) requireThat(snapshot.site.site===site.site,'Check workspace identity.',409);
          const file=fresh&&input.upload?upload(db,site.site,user.login,{action:'load',login:user.login,id:input.upload},
            fabricVersion(db,site.site),true):null;
          return send(channel.act(user.login,input,snapshot,file));
        } finally { receiver.close(); }
      }
      if (route==='/api/order-journal') {
        requireThat(post&&!demo&&site&&user.role==='manager','Configured manager required.',403);
        requireThat(input.login===user.login&&typeof input.demand==='string'&&/^DS-[0-9]{4,9}$/.test(input.demand),'Check demand ID.');
        if(input.action==='history') return send({history:orderHistory(db,site.site,input.demand)});
        const snapshot=readSnapshot(root);
        requireThat(snapshot.site.site===site.site,'Check workspace identity.',409);
        return send(board.transaction(()=>{
          const file=input.upload?upload(db,site.site,user.login,{action:'load',login:user.login,id:input.upload},
            fabricVersion(db,site.site),true):null;
          return orderJournal(db,snapshot,user.login,{...input,file});
        }));
      }
      if (route==='/api/fabric') {
        requireThat(!demo && site && user.role==='manager','Configured manager required.',403);
        const snapshot=readSnapshot(root);
        requireThat(snapshot.site.site===site.site,'Check workspace identity.',409);
        const run=()=>{
          if(input?.upload) {
            requireThat(['preview','stage','economics'].includes(input.action)&&!input.file,'Check staged source.');
            const file=upload(db,site.site,user.login,{login:user.login,action:'load',id:input.upload},
              fabricVersion(db,site.site),true);
            input.file=input.action==='economics'?file:file.ar??file;
          }
          const view=fabric(db,snapshot,user.login,input,true);
          if(input?.upload&&input.action==='stage') upload(db,site.site,user.login,
            {login:user.login,id:input.upload,action:'discard'},view.version);
          if(view.economics) {
            view.productionRuns=registerRuns(db,site.site,user.login,[]).runs;
            view.value=financialReview(db,snapshot,user.login,view,input.allocation);
          }
          return view;
        };
        return send(post?board.transaction(run):run());
      }
      if (route==='/api/history-ledger') {
        requireThat(!demo && site && user.role==='manager','Configured manager required.',403);
        const run=()=>historyLedger(db,site.site,user.login,input);
        return send(post?board.transaction(run):run());
      }
      if (route==='/api/forecasts') {
        requireThat(!demo && site && user.role==='manager','Configured manager access required.',403);
        const load=()=>{
          requireThat(config.pulse||config.supply,'Enable a planning feed.',409);
          const feed=config.pulse?pulse():{sample:false,workspace:site.site,now:Date.now(),
            equipmentDisabled:true,events:[],through:0,assets:{}};
          return {feed,workflow:{...records(true,true,config.pulse?feed:null),demo:false}};
        };
        const run=()=>forecastRegister(db,site.site,user.login,input,load);
        const result=post?board.transaction(run):run();
        try {result.values=valueHistory(db,site.site);}
        catch {result.valueError='Check financial evidence integrity.';}
        if(result.history.length) {
          try {
            const snapshot=readSnapshot(root);
            requireThat(snapshot.site.site===site.site,'Workspace mismatch.',409);
            const now=Date.now();
            const rows=reconcile(result.history,snapshot,now);
            const digest=hash('sha256',JSON.stringify(['delivery-v1',site.site,rows.map(({observed,...r})=>r)]));
            result.learning={rows,digest,checked:new Date(now).toISOString()};
            try { result.learning.decisions=closedContext(db,site.site,result.history); }
            catch { result.learning.decisions=null; }
            if(result.values?.length&&result.learning.decisions) {
              try {
                result.checks=inspectValues(result.values,fabric(db,snapshot,user.login),rows,
                  registerRuns(db,site.site,user.login,[]).runs,result.learning.decisions);
              } catch { result.valueError='Refresh unavailable. Review source coverage and register integrity.'; }
            }
          } catch { result.learningError='Delivery evidence unavailable. Check shared records and coverage.'; }
        }
        return send(result);
      }
      if(route==='/api/custody') {
        requireThat(!demo&&site&&user.role==='manager','Configured manager required.',403);
        const run=()=>{
          let decisions=[];
          try {
            const snapshot=readSnapshot(root);
            const people=accounts.list().filter(a=>a.active&&a.role==='manager').map(a=>a.login);
            if(snapshot.site.site===site.site) {
              const basis=executionBasis(snapshot,config.supply?supply.read():null,config.pulse?pulse():null);
              decisions=executionRegister(db,{site:site.site,basis,people,login:user.login,demo:false}).decisions;
            }
          } catch { /* Still permit observation, receipt and isolation. */ }
          const proof=(row,event)=>stockProof(config.crew,site.site,row,event,registerRuns(db,site.site,user.login,[]).runs);
          return custodyRegister(db,{site:site.site,login:user.login,decisions,proof},input);
        };
        return send(board.transaction(run));
      }
      if (route==='/api/execution') {
        requireThat(user.role==='manager','Manager access required.',403);
        requireThat(site,'Connect a Workflow site first.',409);
        const snapshot=demo?demoSnapshot():readSnapshot(root);
        requireThat(snapshot.site.site===site.site,'Reconnect the original workspace.',409);
        const people=demo?['alex','robin','sam']:accounts.list().filter(a=>a.active&&a.role==='manager').map(a=>a.login);
        const basis=executionBasis(snapshot,config.supply?supply.read():null,config.pulse?pulse():null);
        const run=()=>executionRegister(db,{site:site.site,basis,people,login:user.login,demo},input);
        return send(post?board.transaction(run):run());
      }
      if (!post && route==='/api/executive') {
        requireThat(user.role==='manager','Manager access required.',403);
        requireThat(site,'Connect a Workflow site first.',409);
        const snapshot=demo?demoSnapshot():readSnapshot(root);
        requireThat(snapshot.site.site===site.site,'Reconnect the original workspace.',409);
        const ownership=executiveRecords(snapshot,user,demo);
        // Board.list schedules recurring tasks. This view must be observational.
        const tasks=db.prepare("SELECT id,title,duty,due,severity,app,refs FROM tasks WHERE state='open' AND listed=1 ORDER BY due IS NULL,due,id").all()
          .map(t=>({...t,refs:JSON.parse(t.refs)}));
        const feeds=Object.entries(snapshot.feeds).map(([id,f])=>({id,state:f.state,latest:f.latestAt??null}));
        return send({version:1,demo:!!demo,login:user.login,site:site.site,name:site.name,
          today:demo?'2026-12-22':siteDate(site.time_zone),checked:Date.now(),tasks,feeds,...ownership});
      }
      if (post && route==='/api/pulse-supply') {
        requireThat(!demo && site && config.supply && user.role==='manager','Supplier planning unavailable.',403);
        const {inbound}=records(true,true);
        try { return send(board.transaction(()=>supply.append(input,inbound.lines,user.login))); }
        catch { return send({error:'Check for a changed PO, duplicate notice or invalid ETA. Refresh before retrying.'},409); }
      }
      if (!post && route==='/api/pulse') {
        requireThat(!demo && user.role==='manager','Manager access required.',403);
        if (!config.pulse && !config.supply) return send({error:'Maintenance feed disabled on this host.'},409);
        let feed;
        try { feed=config.pulse?pulse():{sample:false,workspace:site?.site,now:Date.now(),
          equipmentDisabled:true,events:[],through:0,assets:{}}; }
        catch { return send({error:'Maintenance unavailable. Check the site, mapping and availability history.'},409); }
        return send({feed,workflow:{...records(true,true,config.pulse?feed:null),demo:false}});
      }
      if (!post && ['/api/state','/api/refresh'].includes(route)) {
        const began=performance.now();
        const data = records(route === '/api/refresh');
        const team = accounts.list();
        const {payload,tag}=taskResponse({ ...data, user, demo:!!demo, links:config.links, duties, since:since ?? null,
          pages:Object.fromEntries(Object.entries(kinds).map(([k, { page }]) => [k, page ?? null])), papers:board.papers(),
          templates:templates(db), tokens, external,
          notifications:user.role !== 'manager' ? null : { enabled:!!mail,
            mapped:team.filter(u => mail && Object.hasOwn(mail.recipients,u.login)).map(u => u.login),
            ...db.prepare("SELECT count(*) pending, count(*) FILTER (WHERE json_extract(value,'$.attempts')>0) failed FROM settings WHERE key GLOB 'mail:*'").get() },
          people:team.filter(u => u.active && u.role !== 'viewer').map(({ login, duties }) => ({ login, duties })),
          team:user.role === 'manager' ? team : [],
          recovery:user.role === 'manager' && !demo ? accounts.recovery(user.login) : null },demo?null:accounts.sessions.get(key),req.headers['x-workflow-tasks'],route==='/api/refresh');
        if(config.adaptiveObserver) {
          const end=performance.now();
          slowest=Math.max(end-lastRead<5000?slowest:0,end-began);
          lastRead=end;
        }
        if(tag) res.setHeader('X-Workflow-Tasks',tag);
        res.writeHead(200,{...headers,'Content-Type':'application/json; charset=utf-8'});
        return res.end(payload);
      }
      if (!post && /^\/api\/papers\/[1-9]\d{0,14}$/.test(route)) {
        const [entry] = board.papers(Number(route.split('/').pop()));
        requireThat(entry, 'Unknown submission.', 404);
        return send({ ...entry, external:externalState(db,entry.id) });
      }
      if (!post && /^\/api\/history\/\d{1,15}$/.test(route)) return send(board.history(Number(route.split('/').pop())));
      if (post && route === '/api/password' && !demo) {
        await accounts.password(input, user);
        res.setHeader('Set-Cookie', cookie(''));
        return send({ ok:true });
      }
      if (post && route === '/api/recovery' && !demo) {
        requireThat(user.role === 'manager', 'Manager access required.', 403);
        return send({ code:await accounts.recoveryCode(input, user) });
      }
      if (post && route === '/api/team' && !demo) {
        requireThat(user.role === 'manager', 'Manager access required.', 403);
        if (input.action === 'toggle') {
          accounts.toggle(input, user);
          if (!input.active) board.releaseAll(input.login.toLowerCase(), user.login);
        } else if (input.action === 'duties') accounts.setDuties(input);
        else await accounts.create(input);
        return send({ ok:true });
      }
      if (post && (route === '/api/tasks' || route === '/api/training-test/tasks')) {
        requireThat(user.role !== 'viewer', 'Read-only access.', 403);
        const target = testing ? tests.get(key) : board;
        if (testing) {
          requireThat(['create','take','close'].includes(input.action), 'Unsupported test action.');
          requireThat(input.action !== 'create' || target.list().length < 8, 'Test task limit reached.', 429);
        } else if (input.action !== 'create' && board.get(input.id).source !== 'manual') records(true);
        const task = input.action === 'create' ? target.create(input, user) : target.change(input, user, accounts, testing ? null : mail);
        if (!testing) delivery.run();
        return send({ id:task.id, version:task.version, state:task.state });
      }
      throw new Problem('Not found.', 404);
    } catch (error) {
      if (error instanceof Problem) return send({ error:error.message }, error.status);
      console.error('Workflow request failed:', error.code ?? error.name);
      return send({ error:'Workflow could not complete the request. Refresh and check the server.' }, 500);
    }
  }
  const server = config.tls ? createTLS(config.tls,handle) : createServer(handle);
  // Follow the records while nobody is looking, so the history has true times.
  const follow = root && setInterval(() => {
    try { records(true); } catch (error) { console.error('Could not follow the shared records:', error.message); }
  }, 5 * 60_000).unref();
  server.trainingBusy = tests.busy;
  if (!demo) enableBackup(db, home, server);
  server.once('close', () => { ahead?.close(); watch?.stop(); delivery.close(); clearInterval(follow); tests.dispose(); db.close(); });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  const { values } = parseArgs({ options:{ demo:{type:'boolean'},open:{type:'boolean'} } });
  const config = configuration(process.env, values.demo);
  const url = config.origin || 'http://127.0.0.1:' + config.port;
  const show = () => {
    const launch = { win32:['rundll32.exe','url.dll,FileProtocolHandler'], darwin:['open'] }[process.platform] ?? ['xdg-open'];
    spawn(launch[0], [...launch.slice(1),url], { stdio:'ignore' }).on('error',()=>console.log('Open',url)).unref();
  };
  // An automatic update restarts Workflow without a window. The shortcut then only has to show the page.
  const running = () => { console.log('Workflow is already running.'); show(); };
  let server;
  try { server = buildServer(config); }
  catch (error) {
    if (!values.open || error.errcode !== 5) throw error; // SQLITE_BUSY
    running();
  }
  if (server) {
    if (!config.demo) watchUpdates('Workflow', {busy: () => server.backupBusy?.() || server.trainingBusy()})(server);
    server.once('error', async error => {
      if (error.code !== 'EADDRINUSE') throw error;
      server.close();
      // The sample has no database file to lock, so ask the port whether the sample is what answers there.
      const sample = config.demo && values.open && await fetch(url + '/api/session', { signal:AbortSignal.timeout(3000) })
        .then(answer => answer.json()).then(session => session?.demo, () => false);
      if (sample) return running();
      console.error(`Error: Port ${config.port} is already in use. Close the program that uses it${
        config.demo ? '' : ' or set WORKFLOW_PORT to another number'}, then start Workflow again.`);
      process.exitCode = 1;
    });
    server.listen(config.port, config.host, () => {
      if (!config.demo) requestStartupBackup();
      console.log(config.demo ? 'Workflow demo · resets when stopped' : 'Workflow', url);
      if (values.open) show();
    });
    for (const signal of ['SIGTERM','SIGINT']) process.once(signal, () => server.close());
  }
}
