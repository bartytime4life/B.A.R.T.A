import {registerRuns} from './run-register.mjs';
import {hash} from 'node:crypto';
import {orderHistory,orderJournal} from './order-journal.mjs';
import {requireThat} from './problem.mjs';

const digest=x=>hash('sha256',JSON.stringify(x));
const check=(ok,message)=>requireThat(ok,message,409);

// Each transition commits independently. Never hold a sender transaction
// across a receiver commit. The order journal is the immutable payload.
export function delivery(db,board,site,demand,receiver) {
  check(/^DS-[0-9]{4,9}$/.test(demand),'Check demand identity.');
  const prefix='delivery:v1:'+digest([site,demand])+':';
  function read() {
    const records=orderHistory(db,site,demand);
    let previous=null,sequence=0,ack=null,pending=null,attempts=0;
    const events=db.prepare('SELECT key,value FROM settings WHERE key GLOB ? ORDER BY key').all(prefix+'step:*').map(row=>{
      const {proof,...e}=JSON.parse(row.value);
      check(e.site===site&&e.demand===demand&&e.previous===previous&&e.sequence===++sequence&&
        row.key===prefix+'step:'+String(sequence).padStart(12,'0')&&digest(e)===proof&&
        records[e.review-1]?.receipt===e.id,'Reconcile delivery history with the order journal.');
      previous=proof;
      if(e.action==='queued'){pending=records[e.review-1];attempts=0;}
      if(e.action==='attempt') attempts++;
      if(e.action==='acknowledged'){ack=e.result.ack;pending=null;attempts=0;}
      if(e.action==='withdrawn'){pending=null;attempts=0;}
      return {...e,proof};
    });
    const head=db.prepare('SELECT value FROM settings WHERE key=?').get(prefix+'head')?.value??null;
    check(head===previous,'Review the restored sender watermark.');
    return {previous,events,pending,attempts,ack,latest:records.at(-1)};
  }
  function append(actor,action,row,expected,result=null) {
    return board.transaction(()=>{
      const s=read();
      check(s.previous===expected,'Competing change. Refresh delivery history.');
      const event={site,demand,actor,action,at:new Date().toISOString(),review:row.sequence,id:row.receipt,
        sequence:s.events.length+1,previous:expected,result};
      const proof=digest(event);
      db.prepare('INSERT INTO settings VALUES(?,?)').run(prefix+'step:'+String(event.sequence).padStart(12,'0'),JSON.stringify({...event,proof}));
      db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run(prefix+'head',proof);
      return proof;
    });
  }
  function status() {
    const s=read();
    let remote,mode;
    try {remote=receiver.latest(site,demand);}
    catch {mode='Receiver unavailable';}
    if(!mode) {
      if(s.pending&&remote?.id===s.pending.receipt&&remote.previous===s.ack) mode='Recover acknowledgement';
      else if((remote?.ack??null)!==s.ack) mode='Restore mismatch';
      else if(s.pending&&s.pending.receipt!==s.latest.receipt) mode='Superseded';
      else if(s.pending) mode=s.attempts>=3?'Quarantined':s.attempts?'Retry required':'Queued';
      else mode=!s.latest?'No review':s.latest.receipt===remote?.id?'Acknowledged':'Awaiting approval';
    }
    return {mode,site,demand,review:s.latest?.sequence??0,queued:s.pending?.sequence??null,
      attempts:s.attempts,ack:s.ack,events:s.events,token:digest([s.previous,s.latest?.receipt,mode,remote?.ack])};
  }
  function act(login,cmd,snapshot,file) {
    const v=status(),s=read();
    check(cmd.login===login&&cmd.token===v.token,'Refresh the recovery panel.');
    const {action}=cmd;
    if(action==='recover'&&v.mode==='Recover acknowledgement') {
      // A lost acknowledgement has no reason to re-run the business action.
      const remote=receiver.latest(site,demand);
      check(remote?.id===s.pending.receipt&&remote.previous===s.ack,'Check Operations receipt.');
      append(login,'acknowledged',s.pending,s.previous,remote);
    } else if(action==='withdraw'&&['Superseded','Retry required','Quarantined','Queued'].includes(v.mode)) {
      append(login,'withdrawn',s.pending,s.previous);
    } else {
      check((action==='queue'&&v.mode==='Awaiting approval')||
        (action==='deliver'&&['Queued','Retry required'].includes(v.mode)),'Hold delivery. Review both histories.');
      const inspected=orderJournal(db,snapshot,login,{demand,login,file,action:'inspect'});
      check(inspected.recorded,'Reattach matching Ledger evidence or record a fresh review.');
      if(action==='queue') append(login,'queued',s.latest,s.previous);
      else {
        const attempt=append(login,'attempt',s.pending,s.previous);
        let result;
        try {
          const runs=registerRuns(db,site,login,[]).runs.filter(r=>r.demand===demand&&r.state!=='Cancelled');
          result=receiver.accept(s.pending,s.ack,runs);
        }
        catch {return status();}
        check(result.id===s.pending.receipt&&result.previous===s.ack&&result.site===site&&result.demand===demand,
          'Receiver acknowledged a different review.');
        append(login,'acknowledged',s.pending,attempt,result);
      }
    }
    return status();
  }
  return {status,act};
}
