import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {prepareRuns} from '../scripts/production-evidence.mjs';
import {productionReview,sampleRun} from '../public/production-cost.js';

function fixture() {
  const pack=sampleRun(),r=pack.runs[0];
  const order={id:r.demand,qty:10,shipped:10,fulfilled:10,returned:0};
  const job={job:17,demand:r.demand,revenue:185000,gaps:['Customer balance outstanding'],
    lines:[{entry:74,code:'5000',kind:'Expense',cents:112000},{entry:75,code:'6200',kind:'Expense',cents:30000}]};
  const review=()=>productionReview(pack,{asOf:'2026-12-22',results:[job]},[order],'sample')[0];
  return {review,pack,r,job,order};
}
test('costs tie once to each posting, independent of customer collections',()=>{
  const {review,pack}=fixture(),result=review();
  assert.deepEqual([result.total,result.profit,result.unitCents,result.scrapCost,result.reworkCost],
    [142000,43000,14200,5000,2000]);
  assert.equal(result.lines[2].burden,5000);
  assert.deepEqual(pack,sampleRun());
  pack.method='average';
  assert.equal(review().total,140700);
  assert.equal(review().profit,null);
});
test('mismatches, missing costs and returns withhold the unit result',()=>{
  for(const change of [x=>x.r.rows.pop(),x=>x.r.rows[0].data.estimated=true,x=>x.r.good=9,
    x=>x.r.rows[0].posting=null,x=>x.job.gaps.push('Missing Sales reference'),x=>x.order.returned=1,
    x=>x.r.scrap=0,x=>x.r.rows[4].data.minutes=5]) {
    const f=fixture();change(f);assert.equal(f.review().unitCents,null);
  }
});
test('wrong company, duplicate refs, private fields and unreasonable amounts rejected',()=>{
  for(const change of [x=>x.pack.site='other',x=>x.pack.asOf='2026-12-23',x=>x.r.rows.push(x.r.rows[1]),
    x=>x.r.rows[0].posting='1/5000',x=>x.r.rows[2].data.name='Private',x=>x.r.rows[3].data.minutes=1e13,
    x=>x.r.rows[1].data.delta=1,x=>x.r.rows[6].data.status='Open',x=>x.pack.runs.push(x.r)]) {
    const f=fixture();change(f);assert.throws(f.review);
  }
});
test('source projection excludes identity, blocks reused payroll, transfers and reversed pay',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  db.exec('CREATE TABLE runs(id INTEGER,kind TEXT,status TEXT,payday TEXT,result TEXT,reverses INTEGER)');
  const plan=sampleRun(),rows=plan.runs[0].rows;
  const person={...rows[2].data,employee:23,name:'Private'};
  delete person.benefits;
  db.prepare("INSERT INTO runs VALUES(1,'regular','approved','2026-12-21',?,NULL)").run(JSON.stringify([person]));
  rows[2].data={run:1,employees:[23],benefits:2500};
  const jobs=[{...rows[6].data,id:'WO-42',done:'2026-12-21',tech:'Private'}];
  rows[6].data={id:'WO-42'};
  const stock=rows.slice(0,2).map((row,i)=>{
    const x={...row.data,time:'2026-12-20T10:00:0'+i+'Z',bin:'A',reason:'Issue · sample',by:'Private'};
    row.data={sku:x.sku,time:x.time,bin:'A',estimated:false};
    return x;
  });
  const run=()=>prepareRuns(plan,db,stock,jobs);
  assert.deepEqual(run(),sampleRun());
  stock[0].transfer=true;assert.throws(run);stock[0].transfer=false;
  rows[2].data.employees.push(23);assert.throws(run);rows[2].data.employees.pop();
  db.exec("INSERT INTO runs VALUES(2,'reversal','review','2026-12-22',NULL,1)");
  assert.throws(run);
});

test('reviewed physical issues and payroll tie to one completed run and reject changed costs',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const expected=sampleRun(),plan=structuredClone(expected),r=plan.runs[0],rows=r.rows;
  plan.zone='UTC';
  db.exec('CREATE TABLE runs(id,kind,status,payday,result,reverses,start,end)');
  const person={...rows[2].data,employee:23};
  db.prepare("INSERT INTO runs VALUES(1,'regular','paid','2026-12-21',?,NULL,'2026-12-19','2026-12-20')").run(JSON.stringify([person]));
  rows[2].data={run:1,crew:[{operator:'OP1',employee:23,benefits:person.benefits}]};
  const jobs=[{...rows[6].data,id:'WO-42',done:'2026-12-21'}];
  rows[6].data={id:'WO-42'};
  const stock={sku:'STEEL',lot:'L',trace:'TRC-1',bin:'A/B'};
  const moves=rows.slice(0,2).map((row,i)=>{
    const m={...row.data,...stock,job:row.ref,time:'2026-12-20T10:00:0'+i+'Z',issued:true,reason:'Issue · test'};
    row.data={sku:m.sku,time:m.time,bin:m.bin,estimated:false};
    return m;
  });
  const issues=moves.map(m=>({ref:m.job,time:m.time,...m.cost}));
  const start=Date.UTC(2026,11,20);
  const work={...r,state:'Complete',crew:{proof:{},stock,team:[{operator:'OP1'}]},
    materials:moves.map(m=>({ref:m.job,units:-m.delta})),intervals:[{start,end:start+36000000}],
    logs:[{action:'inspect',resources:{issues}}]};
  const run=()=>prepareRuns(plan,db,moves,jobs,{site:plan.site,runs:[work]});
  assert.deepEqual(run(),expected);
  moves[0].cost.fifo--;assert.throws(run);moves[0].cost.fifo++;
  moves[1].trace='TRC-2';assert.throws(run);
});
