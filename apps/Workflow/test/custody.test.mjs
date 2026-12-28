import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {Accounts} from '../lib/accounts.mjs';
import {executionRegister} from '../lib/execution-store.mjs';
import {custodyStockGate,custodyRegister} from '../lib/custody.mjs';
import {custodyStory,moveScope} from '../public/custody.js';

function setup(t,physical) {
  const dir=mkdtempSync(join(tmpdir(),'move-'));
  let db,board;
  function restart(){db?.close();db=openBoard(dir);new Accounts(db);board=new Board(db);}
  restart();t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const env={site:'test',people:['alex','sam'],demo:false,basis:'a',now:'2026-12-22T08:00:00Z'};
  function decide(c,login='alex') {
    return board.transaction(()=>executionRegister(db,{...env,login},c)).decisions;
  }
  function approve(id) {
    decide({id,version:0,basis:'a',action:'propose',title:'Hutchinson relief',source:'MOVE EMP/A HUT/'+id+' FRAME LOT-27 EACH 16 10',
      expires:'2026-12-23T00:00:00Z',goal:10,projectedCents:10000,limitCents:12000,
      tasks:[{id:'ship',title:'Ship',team:'Shipping',owner:'alex',minutes:10,depends:[],due:id==='B'?'2026-12-22T14:00:00Z':'2026-12-22T12:00:00Z'}]});
    decide({id,version:1,basis:'a',action:'approve'},'sam');
  }
  const run=(c=null)=>{
    const decisions=decide(null);
    return board.transaction(()=>custodyRegister(db,{site:'test',login:c?.login??'alex',decisions,proof:physical??(()=>({revision:1,trace:'TRC-1'}))},c,Date.parse(env.now)));
  };
  const cmds=custodyStory().map(({event:{action,qty,cents,ref}},version)=>({id:'A',key:ref,ref,site:'test',
    action,qty,cents,version,login:version<4||action==='use'?'alex':'sam'}));
  return {env,approve,run,cmds,restart,db};
}

test('decision to reservation, partial arrival, quarantine, recovery, production and reviewed variance',t=>{
  const {approve,run,cmds,restart}=setup(t);
  assert.throws(()=>run(cmds[0]),/approval/);
  approve('A');
  assert.throws(()=>run({...cmds[0],login:'sam'}),/assigned/);
  for(const [i,c] of cmds.entries()) {
    if(i===6) {
      restart();
      const r=run().rows[0];
      assert.deepEqual([r.pending,r.held,r.transit,r.released],[4,2,4,0]);
      assert.throws(()=>run({...cmds[11],version:i}));
      assert.throws(()=>run({...cmds[13],version:i}));
    }
    const row=run(c);
    assert.equal(row.version,i+1);
    assert.deepEqual(run(c),row);
    assert.equal(row.history.length,i+1);
  }
  const r=run(cmds[0]);
  assert.deepEqual([r.used,r.loss,r.cents,r.variance,r.closed],[9,1,13500,1500,true]);
});
test('shared balance contention, cancellation and stale commands roll back',t=>{
  const {approve,run,cmds}=setup(t);approve('A');approve('B');
  const b={...cmds[0],id:'B',key:'B',ref:'OTHER'};
  run(cmds[0]);assert.throws(()=>run(b),/Insufficient/);
  assert.throws(()=>run({...cmds[1],ref:cmds[0].ref}),/already used/);
  assert.throws(()=>run({...cmds[0],qty:9}),/key already/);
  run({...cmds[1],action:'cancel',qty:4});
  assert.throws(()=>run({...cmds[1],key:'STALE'}),/Stale/);
  assert.equal(run(b).reserved,10);
  assert.equal(run().rows[0].reserved,6);
});
test('changed evidence still permits receipt and quarantine, but prevents acceptance',t=>{
  const {approve,run,cmds,env}=setup(t);approve('A');
  cmds.slice(0,4).forEach(run);env.basis='changed';
  run(cmds[4]);run(cmds[5]);assert.throws(()=>run(cmds[6]),/approval/);
  assert.throws(()=>moveScope({source:'MOVE A/B A/C KIT LOT EACH 10 10'}));
});
test('missing immutable event stops subsequent transitions',t=>{
  const {approve,run,cmds,db}=setup(t);approve('A');run(cmds[0]);
  db.exec("DELETE FROM settings WHERE key='custody:v1:event:A:1'");
  assert.throws(()=>run(cmds[1]),/Incomplete custody/);
});

test('production cannot use the donor lot or unreleased receipt',t=>{
  const {db,approve,run,cmds}=setup(t);approve('A');
  const check=(bin,opening)=>custodyStockGate(db,'test',{bin,opening,sku:'FRAME',lot:'LOT-27',trace:'TRC-1',unit:'EACH'});
  cmds.slice(0,11).forEach(run);
  assert.throws(()=>check('EMP/A',16),/dedicated/);
  assert.throws(()=>check('HUT/A',9),/release/);
  run(cmds[11]);check('HUT/A',9);
  assert.throws(()=>check('HUT/A',10),/release/);
});

import {DatabaseSync} from 'node:sqlite';
import {writeFileSync} from 'node:fs';
import {stockProof} from '../lib/custody-stock.mjs';

test('physical stock, paired transfer and completed issue must agree before reconciliation',t=>{
  const dir=mkdtempSync(join(tmpdir(),'transfer-')),path=join(dir,'policy.json'),purchasing=join(dir,'stock.db');
  const db=new DatabaseSync(purchasing);t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const runs=[],proof=(r,e)=>stockProof(path,'test',r,e,runs);
  const {env,approve,run,cmds}=setup(t,proof);
  const from='EMP/A',to='HUT/A',time=env.now,trace='TRC-1',sku='FRAME',lot='LOT-27',unit='EACH';
  db.exec('CREATE TABLE workspace(id,revision,data)');
  const put=(a,b,movements,revision)=>{
    const bins={[from]:a,[to]:b};
    const data={movements,warehouses:['EMP','HUT'].map(code=>({code,bins:[{code:'A',available:true}]})),
      inventory:[{id:sku,tracking:'Lot',unit,lots:[{id:trace,lot,hold:false,bins}],balances:bins}]};
    db.exec('DELETE FROM workspace');
    db.prepare('INSERT INTO workspace VALUES(1,?,?)').run(revision,JSON.stringify(data));
    writeFileSync(path,JSON.stringify({site:'test',zone:'UTC',version:1,resources:{revision,purchasing,reviewedAt:time}}));
  };
  approve('A');put(15,0,[],1);assert.throws(()=>run(cmds[0]),/Purchasing/);
  put(16,0,[],2);cmds.slice(0,11).forEach(run);
  const pair=[from,to].map((bin,i)=>({reference:'TR-3',transfer:true,bin,delta:i?9:-9,trace,sku,lot,time}));
  cmds[11].ref='TR-3';cmds[12].ref='USE-7';
  put(6,9,pair.slice(1),3);assert.throws(()=>run(cmds[11]),/Purchasing/);
  put(6,9,pair,4);run(cmds[11]);
  const issue={job:'USE-7',bin:to,trace,lot,sku,issued:true,delta:-9,time};
  put(6,0,[...pair,issue],5);
  assert.throws(()=>run(cmds[12]),/Purchasing/);
  runs.push({state:'Complete',facility:'HUT',crew:{stock:{trace,bin:to,sku,unit}},
    materials:[{ref:issue.job,lot,units:9}],logs:[{action:'inspect',resources:{issues:[{ref:issue.job,time}]}}]});
  run(cmds[12]);assert.equal(run(cmds[13]).closed,true);
  assert.equal(db.prepare('SELECT revision FROM workspace').get().revision,5);
});
