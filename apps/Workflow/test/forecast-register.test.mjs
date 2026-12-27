import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleNetwork} from '../public/twin-sample.js';
import {forecastRegister} from '../lib/forecast-register.mjs';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {siteDate} from '../lib/report.mjs';
import {executeDecision} from '../public/execution.js';
import {executionProposal} from '../public/execution-replay.js';
import {prevent} from '../public/prevent.js';
import {executiveScene} from '../public/executive-model.js';

test('first order forecast survives retries and only accepts matured, evidenced observations',t=>{
  const db=openBoard(),board=new Board(db);
  t.after(()=>db.close());
  const source=sampleNetwork();source.sample=false;
  const site=source.workspace,start=Date.parse(source.start);
  const feed={workspace:site,sample:false,now:start,equipmentDisabled:true,events:[],through:0,assets:{}};
  const workflow={executionBasis:'a',demo:false,today:source.asOf,site:{site,time_zone:source.zone},
    feeds:{desk:{state:'verified'},shipping:{state:'verified'}},
    sales:source.orders.map(o=>({id:o.id,status:'confirmed',item:o.item,due:siteDate(source.zone,new Date(start+o.due*60000)),dispatch:{remaining:o.qty}}))};
  const run=(cmd,now=start)=>board.transaction(()=>forecastRegister(db,site,'lead',cmd,()=>({feed,workflow}),now)).history;
  const save={action:'save',source,basis:'a',login:'lead'};
  assert.throws(()=>run({...save,basis:'b'}),/changed/);
  assert.throws(()=>run({...save,login:'other'}),/session/);
  assert.throws(()=>run({...save,source:sampleNetwork()}),/changed/);
  const rows=run(save);assert.equal(rows.length,3);
  assert.deepEqual(run(save),rows);
  workflow.executionBasis='b';
  assert.throws(()=>run({...save,basis:'b'}),/frozen/);
  const r=rows[0],due=Date.parse(r.due);
  const cmd={action:'observe',login:'lead',id:r.id,onTime:r.qty-1,evidence:'Dock record'};
  assert.throws(()=>run(cmd,due-1),/due/);
  assert.throws(()=>run({...cmd,onTime:r.qty+1},due),/invalid/);
  assert.throws(()=>run({...cmd,evidence:''},due),/evidence/);
  const actual=run(cmd,due);
  assert.equal(actual[0].actual,1);
  assert.equal(actual[0].forecast,r.forecast);
  assert.throws(()=>run(cmd,due),/duplicate/);
});
test('stale preventive intervention needs a new calculation, even after revision',()=>{
  const ctx=executiveScene(3),x=prevent(ctx);
  const c={...executionProposal(x.current,'lead',ctx.now),reviewBy:x.deadline,action:'propose',version:0};
  const before=new Date(ctx.now).toISOString(),after=new Date(Date.parse(x.deadline)+1).toISOString();
  const pending=executeDecision(null,c,'lead',before);
  const approve={id:c.id,version:1,action:'approve'};
  assert.equal(executeDecision(pending,approve,'robin',before).state,'approved');
  assert.throws(()=>executeDecision(pending,approve,'robin',after),/window/);
  assert.throws(()=>executeDecision(pending,{...c,version:1,action:'revise',reviewBy:null},'lead',after),/window/);
});
