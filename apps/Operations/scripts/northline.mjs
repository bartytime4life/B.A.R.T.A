// Opt-in integration run using trusted sibling checkouts. No existing site is accepted.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { readExport, readSnapshot } from '../src/reader.mjs';
import { buildReport } from '../src/report.mjs';
import { saveReport } from '../src/watch.mjs';
import { publishDrive } from './publish-drive.mjs';
import { offlineReview } from './offline-review.mjs';
import { reviewCompany } from '../src/source-audit.mjs';

assert.ok(['--create','--trial'].includes(process.argv[2]) && process.argv.length === 3);
const parent = resolve(import.meta.dirname, '../..');
// Prefer the suite checkout. Keep previously supported sibling layouts usable.
const folders = new Map([
  ['Production-demand-desk','production-demand-desk'],
  ['Purchasing Manager','purchasing-manager'],
  ['Shipping & Receiving','bartytime4life-Shipping---Receiving']
]);
const load = (app, file) => {
  const folder=folders.get(app);
  const source=folder && existsSync(join(parent,folder)) ? folder : app;
  return import(pathToFileURL(join(parent,source,file)));
};
const company = mkdtempSync(join(process.argv[2] === '--create' ? homedir() : tmpdir(), 'Northline-TEST-'));
console.log('Synthetic company', company);
const root = join(company, 'site');
const site = { site:'northline-test', name:'Northline Fabrication (TEST)', currency:'USD',
  time_zone:'America/Chicago', spec:'0.2.3', level:1, suite:null,
  dropbox:{ intake:false, exports:false, backup:false, bridge:false } };
mkdirSync(root);
writeFileSync(join(root,'site.json'), JSON.stringify(site), { flag:'wx' });
for (const k of Object.keys(process.env)) {
  if (/^(DESK|SALES|PURCHASING|SHIPPING|LEDGER|WORKFLOW|OPERATIONS|CENTRAL)_/i.test(k)) delete process.env[k];
}
Object.assign(process.env, { CI:'true', CENTRAL_BACKUP_ON_START:'0', PURCHASING_DATA_ROOT:root });
const servers = [];
async function client(server) {
  servers.push(server);
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  let cookie = '';
  return async (route, data) => {
    const res = await fetch(origin + '/api/' + route, { method:data ? 'POST' : 'GET',
      headers:{ origin, cookie, 'content-type':'application/json' }, redirect:'error',
      signal:AbortSignal.timeout(12000), body:JSON.stringify(data) });
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    const response = await res.json();
    assert.ok(res.ok, route + ' ' + response.error);
    return response;
  };
}
function ledger(action) {
  return JSON.parse(execFileSync(process.env.TEST_COMPANY_PYTHON || 'python',
    ['-I','-B',join(import.meta.dirname,'northline_books.py'),join(parent,'Accounting','src'),action],
    { cwd:root, encoding:'utf8', timeout:30000 }));
}
const save = (path,data) => writeFileSync(path,JSON.stringify(data,null,2),{flag:'wx'});
let sql, dock;
async function run() {
  const { default:startDesk } = await load('Production-demand-desk','server.cjs');
  const { buildServer } = await load('Sales','server.mjs');
  const { ordersCsv } = await load('Sales','public/orders-csv.js');
  const { initial, apply, reconcile } = await load('Purchasing Manager','workflow.mjs');
  const { createOutbox, numberSuppliers } = await load('Purchasing Manager','outbox.mjs');
  const { reader, outstanding, requestNeeds } = await load('Purchasing Manager','needs.mjs');
  const { createStore } = await load('Shipping & Receiving','store.mjs');
  const { place } = await load('Shipping & Receiving','snapshot.mjs');
  const workflow = await import(pathToFileURL(join(process.env.TEST_COMPANY_WORKFLOW || join(parent,'Workflow'),'server.mjs')));
  ledger('open');
  mkdirSync(join(root,'purchasing'));
  sql = new DatabaseSync(join(root,'purchasing','purchasing.sqlite'));
  const out = createOutbox(sql, join(root,'outbox','purchasing'),site);
  const db = initial('blank'), buyer = { id:1, name:'Morgan Lane', role:'Admin' };
  db.company = site.name;
  const reviewer={id:2,name:'Casey Reed',role:'Approver'};
  function publish(actor=buyer) {
    reconcile(db);
    numberSuppliers(db);
    assert.ok(!out.stage(db,actor)?.length);
    out.flush();
  }
  function act(command) {
    const actor=command.status==='Approved'?reviewer:buyer;
    apply(db,actor,command);
    publish(actor);
  }
  const vendor='Flint Creek Metals';
  reconcile(db);
  act({ type:'inventory', data:{ id:'RAIL', name:'Rail', supplier:vendor, unit:'ea',
    price:18.5, lead:1, multiple:1, auto:false, point:0, target:24, safety:0, onHand:0 } });
  const token=randomUUID(), id='northline';
  mkdirSync(join(root,'desk'));
  const desk=startDesk(join(root,'desk','desk.sqlite'),0,token,
    { root, dataRoot:root, backups:join(root,'snapshots','desk'), env:{} });
  const plan=await client(desk);
  const monday=new Date();
  monday.setUTCDate(monday.getUTCDate()+7-(monday.getUTCDay()+6)%7);
  const week=n=>new Date(monday.getTime()+n*604800000).toISOString().slice(0,10);
  const config={ name:site.name, unit:'unit', profile:'manufacture', stocked:true, currency:'USD',
    observed:4, threshold:1.5, weekStart:week(0), timeZone:site.time_zone, strategy:'MTO',
    approved:true, budget:1000000, rate:6000, forecast:Array(12).fill(0), capacity:{ Shop:1000 },
    items:[{name:'Rack',lead:1,minutes:30,center:'Shop',parts:{Rail:2}},{name:'Rail',lead:1,cost:1850}] };
  await plan('desks',{id,version:0,action:{ type:'create',config }});
  await plan('outbox',{command:'enable',id});
  await plan('desks',{id,version:1,action:{type:'purchasing',connect:true}});
  const sales=await client(buildServer({root,home:join(company,'sales'),
    desk:{deskId:id,token,port:desk.address().port}}).listen(0,'127.0.0.1'));
  await sales('setup',{login:'test-sales',password:randomUUID()});
  const [customer]=(await sales('refresh')).customers;
  const quote=await sales('orders',{action:'create',request:randomUUID(),customer:customer.name,
    customerId:customer.id,shipTo:customer.address,dueDate:week(4),po:'BR-4821',
    lines:[{item:'Rack',qty:12,price:34900}]});
  const order=await sales('orders',{...quote,action:'confirm'});
  const sent=await sales('orders',{...order,action:'send'});
  assert.equal(sent.stage,'sent',sent.issue);
  await plan('outbox',{command:'publish'});
  const [sale]=(await sales('refresh')).orders;
  const requirements=reader(join(root,'outbox','desk'),site)();
  const [need]=outstanding(db,requirements);
  assert.equal(need.left,24);
  requestNeeds(db,buyer,{ids:[need.id]},requirements);
  publish();
  const request=db.requests[0].id;
  act({type:'transition',kind:'PR',id:request,status:'Approved'});
  act({type:'document',kind:'PO',request,data:{supplier:vendor,category:'Parts',due:week(2),requester:buyer.name,
    lines:[{sku:'RAIL',item:'Rail',unit:'ea',qty:30,price:18.5}]}});
  const po=db.orders[0].id;
  for(const status of ['Pending approval','Approved','Issued']) act({type:'transition',kind:'PO',id:po,status});
  dock=createStore(place({SHIPPING_DATA_ROOT:root,SHIPPING_DB:join(root,'shipping','shipping.sqlite')}));
  const session=dock.first({login:'test-dock',name:'Avery Park',password:randomUUID()});
  const operator=dock.who(session);
  const {shipping,today}=dock.state(operator);
  const dockAct=(type,fields)=>dock.act(operator,type,{key:randomUUID(),date:today,...fields},session).id;
  const arrival=dockAct('arrival',{order:po,lines:[{po_line:1,qty:30}]});
  act({type:'receive',kind:'PO',id:po,arrival,data:{q0:30}});
  act({type:'movement',id:'RAIL',data:{kind:'Issue',qty:24,reason:'Fabricate 12 racks for BR-4821'}});
  const signal=sale.signals[0].id;
  const delivery=shipping.sales.find(s=>s.lines.some(l=>l.demand_signal===signal));
  const shipments=[8,4].map(qty=>dockAct('shipment',{sale:delivery.id,customer:delivery.customer,
    ship_to:delivery.ship_to,sent:true,carrier:'Plains Freight',lines:[{demand_signal:signal,qty}]}));
  const [{version}]=await plan('desks');
  await plan('desks',{id,version,action:{type:'adjust',item:'Rack',location:'Main',
    direction:'in',qty:12,reason:'BR-4821 assembly completed'}});
  await plan('outbox',{command:'publish'});
  assert.equal((await sales('refresh')).orders[0].filled,true);
  sql.close(); sql=null;
  const { openSample }=await load('Purchasing Manager','api.mjs');
  openSample({db,log:[],evidence:[]},[{...buyer,login:'test-buyer'},{...reviewer,login:'test-reviewer'}],randomUUID());
  const approval={order:po,amount:27750,approver:'u-'+reviewer.id,reference:'payment-7184'};
  save(join(root,'ledger','test-approval.json'),approval);
  const evidence=ledger('post');
  const snapshot=readSnapshot(root);
  const preliminary=buildReport(snapshot);
  const mirror=join(company,'export');
  mkdirSync(mirror);
  const result=publishDrive(root,mirror,site.site);
  assert.ok(Object.values(result).every(r=>r.state==='mirrored' && r.records>0),JSON.stringify(result));
  const {exportId}=readExport(root,mirror);
  const payment=snapshot.events.find(e=>e.type==='payment');
  const controls={site:site.site,currency:site.currency,asOf:preliminary.today,exportId,
    invoiced:evidence.invoiced,approvers:{[payment.id]:approval.approver},
    inventory:{source:Math.round(db.inventory[0].onHand*db.inventory[0].price*100),ledger:evidence.inventory},
    payables:{source:preliminary.metrics.balance,ledger:evidence.payable}};
  assert.equal(payment.record.amount,approval.amount);
  assert.deepEqual(controls.inventory,{source:11100,ledger:11100});
  assert.deepEqual(controls.payables,{source:27750,ledger:27750});
  save(join(mirror,'controls.json'),controls);
  const report=reviewCompany(root,mirror);
  assert.equal(report.checks.length,23);
  assert.deepEqual(report.checks.filter(c=>c.state!=='checked'),[]);
  assert.deepEqual(report.findings,[]);
  assert.ok(report.sales[0].refs.includes(payment.id));
  // Prove a discrepancy is detected without changing either book or export.
  const changed=readExport(root,mirror);
  changed.controls.payables.source++;
  assert.deepEqual(buildReport(changed).findings.map(f=>f.code),['R12']);
  saveReport(root,report);
  const salesFile=join(company,'Sales-orders.csv');
  writeFileSync(salesFile,ordersCsv((await sales('refresh')).orders),{flag:'wx'});
  const board=await client(workflow.buildServer({root,links:{},home:join(company,'workflow'),salesFile}).listen(0,'127.0.0.1'));
  await board('setup',{login:'test-coordinator',password:randomUUID()});
  const state=await board('refresh');
  assert.equal(state.feeds.operations.stale,false,'Use a Workflow version that recognizes sourceDigest');
  assert.equal(state.feeds.operations.state,'verified');
  assert.ok(state.sales.some(s=>s.id===signal));
  assert.ok(state.tasks.length);
  const next=await board('refresh');
  assert.deepEqual(next.tasks.map(t=>t.id),state.tasks.map(t=>t.id));
  save(join(company,'tasks.json'),state.tasks);
  save(join(company,'review.json'),report);
  writeFileSync(join(company,'Northline.html'),offlineReview({...report,demo:true}),{flag:'wx'});
  console.log({order:order.id,signal,need:need.id,request,po,arrival,shipments,tasks:state.tasks.length,
    feeds:result,findings:report.findings.map(f=>f.code)});
}
try { await run(); } finally {
  await Promise.all(servers.map(server=>new Promise(done=>server.close(done))));
  dock?.close(); sql?.close();
}
