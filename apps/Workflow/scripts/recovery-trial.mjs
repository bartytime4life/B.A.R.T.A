import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync,backup} from 'node:sqlite';
import assert from 'node:assert/strict';
import {Board} from '../lib/board.mjs';
import {registerRuns} from '../lib/run-register.mjs';
import {trial} from './order-trial.mjs';
import {orderHistory} from '../lib/order-journal.mjs';
import {delivery} from '../lib/order-delivery.mjs';
import {inbox} from '../../Operations/order-inbox.mjs';

function resources(home) {
  const training=join(home,'training.sqlite'),path=join(home,'crew.json');
  const tr=new DatabaseSync(training);
  try {
    tr.exec(`CREATE TABLE draft_workspace(id,value);INSERT INTO draft_workspace VALUES(1,'lab');
      CREATE TABLE people(id,role);INSERT INTO people VALUES(1,'operator');
      CREATE TABLE requirements(role,course);CREATE TABLE courses(id);INSERT INTO courses VALUES(7);
      CREATE TABLE assignments(id,person,course,passed,due);
      INSERT INTO assignments VALUES(1,1,7,'2026-12-01',NULL);
      CREATE TABLE plan(assignment,ended);CREATE TABLE archive(kind,id);`);
  } finally {tr.close();}
  const station={operator:'OP-1',person:1,asset:'M-1',skill:'PRESS',courses:[7],available:true,restricted:false,maintenanceReleased:true};
  const slot={demand:'DS-2002',sale:'SO-1234-abc01234',units:4,facility:'A',review:'OK-1',released:true,
    start:'2026-12-22T08:00:00.000Z',end:'2026-12-22T18:00:00.000Z',stations:[station],
    lot:{sku:'KIT',id:'LOT-1',opening:16,reserve:10,perUnit:2,available:true}};
  writeFileSync(path,JSON.stringify({version:1,site:'smoky-hill-demo',zone:'UTC',workspace:'lab',training,slots:[slot]}));
  return path;
}

export async function recoveryTrial(interruptAt=3) {
  const home=mkdtempSync(join(tmpdir(),'continuity-'));
  let t,remote,copy,mirror,old;
  try {
    t=trial({home,policy:resources(home),interruptAt});
    const {db,board,site,demand,snapshot,login,file}=t;
    const peer=new DatabaseSync(join(home,'receiver.sqlite'));
    remote=inbox(peer,()=>snapshot);
    const source=()=>registerRuns(db,site,login,[]).runs[0];
    const r=source();
    assert.deepEqual([r.consumed,r.good,r.scrap,r.finished.units,r.materials.length],[10,4,1,4,2]);
    assert.equal(r.materials.reduce((a,x)=>a+x.units,0),r.consumed);
    const frames=[];
    const flow=delivery(db,board,site,demand,remote);
    const action=(name,channel=flow)=>channel.act(login,{login,action:name,token:channel.status().token},snapshot,file);
    for(const step of ['Deposit','Settlement','Delivery','Reversal','Replacement']) {
      if(step==='Settlement') t.settle();
      if(step==='Delivery') t.deliver();
      if(step==='Reversal') {t.invoice.payments[1].reversal=8;file.openAR=100000;}
      if(step==='Replacement') {t.invoice.payments.push({id:'P-3-1',cents:100000,reversal:null});file.openAR=0;}
      await t.commit();
      const recorded=t.journal('record',t.journal().token).history.at(-1);
      const queued=action('queue');
      assert.equal(queued.mode,'Queued');
      let interruption=null;
      if(step==='Settlement') {
        const offline=delivery(db,board,site,demand,{...remote,accept(){throw Error('unavailable');}});
        interruption=action('deliver',offline).mode;
        assert.equal(interruption,'Retry required');
      }
      if(step==='Delivery') {
        await backup(peer,join(home,'old.sqlite'));
        const lost=delivery(db,board,site,demand,{...remote,accept(...args){remote.accept(...args);throw Error('lost reply');}});
        interruption=action('deliver',lost).mode;
        assert.equal(interruption,'Recover acknowledgement');
      }
      const start=performance.now();
      const state=action(step==='Delivery'?'recover':'deliver');
      const elapsed=performance.now()-start;
      const ack=remote.latest(site,demand);
      assert.equal(state.mode,'Acknowledged');
      assert.equal(ack.id,recorded.receipt);
      assert.deepEqual(ack.totals.inventory,[{run:'RUN-17',opening:16,reserve:10,used:10,made:4,scrap:1,received:4}]);
      frames.push({step,interruption,elapsed,ack,review:recorded.receipt});
    }
    assert.deepEqual(frames.map(x=>x.ack.totals.balance),[100000,0,0,100000,0]);
    assert.deepEqual(frames.map(x=>x.ack.totals.booked),[null,null,70000,null,70000]);
    assert.equal(peer.prepare('SELECT count(*) n FROM reviews').get().n,5);
    const before=performance.now();
    await backup(db,join(home,'board-copy.sqlite'));
    await backup(peer,join(home,'peer-copy.sqlite'));
    const backupMs=performance.now()-before,start=performance.now();
    copy=new DatabaseSync(join(home,'board-copy.sqlite'));
    const other=new DatabaseSync(join(home,'peer-copy.sqlite'));
    mirror=inbox(other,()=>snapshot);
    for(const handle of [copy,other]) assert.equal(handle.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    const restored=delivery(copy,new Board(copy),site,demand,mirror).status();
    assert.deepEqual(restored,flow.status());
    assert.deepEqual(orderHistory(copy,site,demand),orderHistory(db,site,demand));
    assert.deepEqual(registerRuns(copy,site,login,[]).runs[0],r);
    const restoreMs=performance.now()-start;
    old=inbox(new DatabaseSync(join(home,'old.sqlite')),()=>snapshot);
    const stale=delivery(copy,new Board(copy),site,demand,old).status();
    assert.equal(stale.mode,'Restore mismatch');
    return {frames,recovery:t.recovery,events:restored.events,backupMs,restoreMs,stale:stale.mode,
      inventory:{opening:16,reserved:10,used:r.consumed,remaining:16-r.consumed,finished:r.finished.units,scrap:r.scrap}};
  } finally {
    for(const handle of [copy,mirror,old,remote,t?.db]) handle?.close();
    rmSync(home,{recursive:true,force:true,maxRetries:4});
  }
}
