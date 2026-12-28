import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {hash} from 'node:crypto';
import {delivery} from '../lib/order-delivery.mjs';
import {trial} from '../scripts/order-trial.mjs';
import {fabricAsk} from '../public/fabric-lab.js';
import {existsSync} from 'node:fs';
const sibling=new URL('../../Operations/order-inbox.mjs',import.meta.url);
const skip=existsSync(sibling)?false:'requires the Operations sibling';

async function example(t) {
  const {inbox}=await import(sibling);
  const x=trial(),peer=new DatabaseSync(':memory:');
  const receiver=inbox(peer,()=>x.snapshot);
  t.after(()=>{x.db.close();receiver.close();});
  const flow=delivery(x.db,x.board,x.site,x.demand,receiver);
  const act=(action,token=flow.status().token)=>flow.act(x.login,{action,login:x.login,token},x.snapshot,x.file);
  await x.commit();
  const record=()=>x.journal('record',x.journal().token).history.at(-1);
  const row=record();
  return {...x,peer,receiver,flow,act,row,record};
}

test('delivery is opt-in, competing approvals lose, retries are idempotent and tampered restores hold',{skip},async t=>{
  const {act,row,peer,receiver,flow,settle,commit,record}=await example(t);
  const token=flow.status().token;
  assert.equal(act('queue').mode,'Queued');
  assert.throws(()=>act('queue',token),/Refresh/);
  const first=act('deliver');
  assert.equal(first.mode,'Acknowledged');
  assert.equal(receiver.accept(row,null).ack,first.ack);
  assert.throws(()=>receiver.accept({...row,balance:0},null));
  assert.equal(peer.prepare('SELECT count(*) n FROM reviews').get().n,1);
  assert.match(fabricAsk({delivery:first},'DS-2002 operations receipt'),/Acknowledged/);
  assert.match(fabricAsk({delivery:first},'DS-2001 delivery recovery'),/^ABSTAIN/);
  settle();await commit();record();act('queue');act('deliver');
  peer.exec('DELETE FROM reviews WHERE seq=1');
  assert.equal(flow.status().mode,'Receiver unavailable');
  assert.throws(()=>act('deliver'),/Hold/);
});

test('changed evidence, repeated outage and superseded review hold before effects',{skip},async t=>{
  const {act,file,receiver,flow,settle,commit,record}=await example(t);
  act('queue');
  file.postings[1].cents++;
  assert.throws(()=>act('deliver'),/Reattach/);
  file.postings[1].cents--;
  const original=receiver.accept;
  receiver.accept=()=>{throw Error('offline');};
  for(let i=1;i<=3;i++) assert.equal(act('deliver').attempts,i);
  assert.equal(flow.status().mode,'Quarantined');
  assert.throws(()=>act('deliver'),/Hold/);
  act('withdraw');receiver.accept=original;
  act('queue');settle();await commit();record();
  assert.equal(flow.status().mode,'Superseded');
  act('withdraw');act('queue');
  assert.equal(act('deliver').mode,'Acknowledged');
});

test('Operations rejects a rehashed but financially inconsistent review',{skip},async t=>{
  const {row,receiver}=await example(t);
  const {receipt,...changed}=row;
  changed.paid++;
  assert.throws(()=>receiver.accept({...changed,receipt:hash('sha256',JSON.stringify(changed))},null),/mismatch/);
});
test('restart after planning, output and receiving preserves physical and financial control totals',{skip},async()=>{
  const {recoveryTrial}=await import('../scripts/recovery-trial.mjs');
  for(const index of [0,3,11]) {
    const v=await recoveryTrial(index);
    assert.equal(v.recovery.version,index+1);
    assert.equal(v.inventory.remaining,6);
    assert.equal(v.stale,'Restore mismatch');
    assert.equal(v.frames[2].interruption,'Recover acknowledgement');
  }
});
