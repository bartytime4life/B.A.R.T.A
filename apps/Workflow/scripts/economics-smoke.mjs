import {orderJournal} from '../lib/order-journal.mjs';
import {upload} from '../lib/ledger-upload.mjs';
import {transfer} from '../public/order-review.js';
import {registerRuns,runDemand} from '../lib/run-register.mjs';
import {floorExercise} from '../public/run-floor.js';
import {runCostCheck} from '../public/run-events.js';
import {productionReview,sampleRun} from '../public/production-cost.js';
// Opt-in sibling test. Both fixtures are synthetic. Align one shipment key to exercise the wire format.
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {demoSnapshot} from '../lib/demo.mjs';
import {fabric} from '../lib/fabric.mjs';

const accounting=resolve(import.meta.dirname,'../../Accounting');
const raw=execFileSync(process.env.SALES_SMOKE_PYTHON||'python',['-c',`
from tests.test_shipping import Shipping, invoice, shipment, sale, publish
import sys, subprocess
case = Shipping('test_an_invoice_follows_its_shipment')
try:
    case.setUp()
    case.connect()
    publish(case.out, 'desk', 'demand_signal', sale(key='DS-2002', item='TRAIL-29', qty=4, order_reference='SO-1234-abc01234'))
    sent = shipment(key='SH-8002')
    sent['record']['lines'][0].update(demand_signal='DS-2002', item='TRAIL-29')
    case.send_shipping(sent)
    case.post('/jobs', name='Synthetic job')
    case.post('/documents', **invoice(shipment='SH-8002',job=1))
    case.post('/entries', date='2026-01-05', description='Direct cost', request_id='wood',
              lines=[dict(code='5000',debit='1100',credit=''),dict(code='1000',debit='',credit='1100')])
    case.post('/jobs', entries=[2], job=1)
    case.post('/payments', document=1, amount='1800', date='2026-01-05', code='1000', request_id='deposit')
    path = case.store.books_dir / f'{case.company}.sqlite3'
    target = case.root / 'selected.json'
    subprocess.run([sys.executable,'src/order_economics.py',str(path),'smoky-hill-demo','2026-01-06',str(target),'1'],check=True)
    print(target.read_text())
finally:
    case.doCleanups()
`],{cwd:accounting,encoding:'utf8',env:{...process.env,CENTRAL_BACKUP_ON_START:'0'}});
const evidence=JSON.parse(raw),file=evidence.ar,snapshot=demoSnapshot(),db=openBoard(),board=new Board(db);
try {
  for(const e of snapshot.events) {
    if(e.id==='DS-2002') e.record.order_reference='SO-1234-abc01234';
    if(['SH-8001','SH-8003'].includes(e.id)) e.record.status='cancelled';
  }
  const ds=snapshot.events.filter(e=>e.id==='DS-2002').at(-1).record;
  Object.assign(ds,{qty:4,fulfilled_qty:0,shipments:[],status:'confirmed'});
  const steps=floorExercise();
  Object.assign(steps[0].fields,{job:1,sale:ds.order_reference,demand:ds.id,units:4});
  Object.assign(steps[4].fields,{good:2,wh:90000});
  Object.assign(steps[8].fields,{good:2,wh:110000});
  steps[13].fields.units=4;
  const shift=Date.UTC(2026,0,4,8)-steps[0].at;
  steps[1].fields.until+=shift;
  let floor;
  for(const [version,event] of steps.entries()) floor=board.transaction(()=>registerRuns(db,file.site,
    'manager',runDemand(snapshot),{...event,site:file.site,login:'manager',version},event.at+shift));
  assert.equal(floor.runs[0].state,'Complete');
  Object.assign(snapshot.events.filter(e=>e.id==='DS-2002').at(-1).record,
    {qty:4,fulfilled_qty:4,shipments:['SH-8002'],status:'fulfilled'});
  const run=(action,token)=>board.transaction(()=>fabric(db,snapshot,'manager',
    {login:'manager',action,token,file:action==="economics"?evidence:file,version:fabric(db,snapshot,'manager').version}));
  const send=cmd=>board.transaction(()=>upload(db,file.site,'manager',{...cmd,login:'manager'},0));
  const staged=await transfer(new Blob([raw]),0,send,()=>{});
  const loaded=upload(db,file.site,'manager',{action:'load',id:staged.id,login:'manager'},0,true);
  assert.deepEqual(loaded,evidence);
  const preview=run('preview');
  run('stage',preview.token);
  const order=run('advance').orders.find(r=>r.id==='DS-2002');
  assert.equal(order.balance,0);
  assert.equal(order.invoices[0].units,4);
  assert.equal(run('preview').changed,false);
  const {results:[j],opening}=run('economics').economics;
  assert.deepEqual([j.sale,j.demand,j.revenue,j.cost,j.profit,j.balance,opening],
    ['SO-1234-abc01234','DS-2002',180000,110000,70000,0,70000]);
  assert.deepEqual(j.gaps,[]);
  const pack=sampleRun(),r=pack.runs[0];
  pack.site=file.site;pack.asOf=evidence.asOf;
  Object.assign(r,{job:1,demand:j.demand,good:4});
  for(const x of r.rows) x.posting='2/5000';
  r.rows[2].data.hours=200;
  r.rows[5].data.wh=200000;
  r.rows[7].data.cents=10000;
  const v=run('economics');
  assert.deepEqual(runCostCheck(floor.runs[0],r,j),[]);
  const [result]=productionReview(pack,v.economics,v.orders,v.site);
  assert.deepEqual([result.issues,result.total,result.profit,result.unitCents],[[],110000,70000,27500]);
  const trace=(action,token)=>board.transaction(()=>orderJournal(db,snapshot,'manager',
    {action,token,login:'manager',demand:ds.id,file:loaded}));
  assert.equal(trace('inspect').evidence.bookedProfit,null);
  const sh=snapshot.events.find(e=>e.id==='SH-8002');
  snapshot.events.push({...sh,rev:sh.rev+1,record:{...sh.record,status:'delivered'}});
  run('stage',run('preview').token);
  run('advance');
  const reviewed=trace('record',trace('inspect').token);
  assert.deepEqual([reviewed.history.length,reviewed.evidence.bookedProfit],[1,70000]);
  console.log('PASS · Ledger to Workflow · 180000 paid, 110000 booked cost, 70000 booked result');
} finally {db.close();}
