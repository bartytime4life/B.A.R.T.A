import {hash} from 'node:crypto';
import {moveScope,custodyNext} from '../public/custody.js';
import {requireThat} from './problem.mjs';

const digest=x=>hash('sha256',JSON.stringify(x));
const check=(v,m='Reload transfer evidence and check the selected site.')=>requireThat(v,m,409);
const prefix='custody:v1:';

// Caller holds Board.transaction. Index records live in the existing backup boundary.
export function custodyRegister(db,{site,login,decisions,proof},cmd=null,now=Date.now()) {
  const read=db.prepare('SELECT value FROM settings WHERE key=?');
  const append=db.prepare('INSERT INTO settings(key,value) VALUES(?,?)');
  const write=db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)');
  function unpack(json) {
    const {value,checksum}=JSON.parse(json);
    check(value.site===site&&digest(value)===checksum,'Custody history needs review.');
    return value;
  }
  function get(k) {const x=read.get(prefix+k);return x?unpack(x.value):null;}
  function put(k,obj) {
    const value={...obj,site};
    const stmt=/^(event|key|ref):/.test(k)?append:write;
    stmt.run(prefix+k,JSON.stringify({value,checksum:digest(value)}));
  }
  function verify(row) {
    let previous=null;
    for(let i=1;i<=row.version;i++) {
      const record=get('event:'+row.id+':'+i);
      check(record&&record.previous===previous&&record.approval===row.approval&&
        digest(record.event)===digest(row.history[i-1]),'Incomplete custody history.');
      previous=digest(record);
    }
    check(row.receipt===previous,'Transfer receipt mismatch.');
    return row;
  }
  const approved=decisions.filter(d=>d.state==='approved'&&d.source.startsWith('MOVE '));
  if(!cmd) {
    const rows=db.prepare("SELECT value FROM settings WHERE key GLOB 'custody:v1:head:*' ORDER BY key").all()
      .map(x=>unpack(x.value).row);
    return {site,login,rows,available:approved.filter(d=>!get('head:'+d.id)).map(({id,source})=>({id,source}))};
  }
  const {id,key,version,action,qty,ref,cents}=cmd;
  check(cmd.site===site&&cmd.login===login&&[id,key].every(x=>typeof x==='string'&&/^[\w.-]{1,64}$/.test(x)));
  const request=digest(cmd),retry=get('key:'+key);
  const prior=get('head:'+id)?.row;
  if(prior) verify(prior);
  else check(!get('event:'+id+':1'),'Restore the missing transfer head.');
  if(retry) {check(retry.request===request,'Event key already used.');return prior;}
  check(version===(prior?.version??0),'Stale transfer version. Refresh.');
  check(typeof ref==='string'&&!get('ref:'+ref),'Evidence reference already used.');
  const d=approved.find(x=>x.id===id);
  // Receiving and isolation must remain possible after authorization expires.
  if(!['receive','damage','cancel'].includes(action)) {
    check(d&&(!prior||prior.approval===d.receipt),'Current unchanged decision approval required.');
    check(login===(['reserve','pick','inspect','dispatch','use'].includes(action)?d.proposer:d.approver),
      'Use the assigned proposing or approving manager.');
  }
  let row,scope;
  const event={id,key,version,action,ref,at:now,actor:login,...(action==="close"?{cents}:{qty})};
  try {
    scope=prior??(d?moveScope(d):null);
    if(action==='reserve') {
      check(qty==null||qty===scope.qty,'Use the approved quantity.');
      event.qty=scope.qty;
    }
    row=custodyNext(prior,event,scope);
  } catch(e) {check(false,e.message);}
  if(['reserve','dispatch','release','use'].includes(action)) {
    check(typeof proof==='function','Configure physical evidence.');
    event.stock=proof(row,event);
    check(event.stock,'Physical evidence is missing.');
  }
  if(action==='reserve'||action==='cancel') {
    const k='pool:'+digest([row.from,row.sku,row.lot]);
    if(action==='cancel') check(get(k),'Missing donor pool.');
    const pool=get(k)??{opening:row.opening,unit:row.unit,available:row.opening};
    check(pool.opening===row.opening&&pool.unit===row.unit,'Opening balance or unit changed.');
    pool.available+=action==='reserve'?-row.qty:event.qty;
    check(pool.available>=0&&pool.available<=pool.opening,'Insufficient unreserved source quantity.');
    put(k,pool);
  }
  if(['reserve','release','cancel'].includes(action)) {
    const k='destination:'+digest([row.to,row.sku,row.lot]);
    const existing=get(k);
    if(action==='reserve') {
      check(!existing&&!get('pool:'+digest([row.to,row.sku,row.lot]))&&!get('destination:'+digest([row.from,row.sku,row.lot])),
        'Use a dedicated destination lot.');
    } else check(existing?.id===id,'Destination mismatch.');
    if(row.cancelled===row.qty) db.prepare('DELETE FROM settings WHERE key=?').run(prefix+k);
    else put(k,{id,trace:event.stock?.trace??existing?.trace,unit:row.unit,released:row.released+row.used});
  }
  if(action==='reserve') {row.approval=d.receipt;row.limit=d.limitCents;row.proposer=d.proposer;row.approver=d.approver;}
  if(action==='close') row.variance=cents-row.limit;
  const record={event,previous:prior?.receipt??null,approval:row.approval,site};
  row.receipt=digest(record);row.history=[...(prior?.history??[]),event];
  put('event:'+id+':'+row.version,record);
  put('key:'+key,{request});put('ref:'+ref,{id,version:row.version});
  put('head:'+id,{row});
  return row;
}

// A donor lot stays dedicated after dispatch. Only a released destination
// balance can enter a source-checked production run.
export function custodyStockGate(db,site,stock) {
  if(!stock?.bin) return;
  const read=db.prepare('SELECT value FROM settings WHERE key=?');
  const key=digest([stock.bin,stock.sku,stock.lot]);
  for(const kind of ['pool','destination']) {
    const row=read.get(prefix+kind+':'+key);
    if(!row) continue;
    const {value,checksum}=JSON.parse(row.value);
    check(value.site===site&&digest(value)===checksum,'Review transfer history.');
    if(kind==='pool') check(value.available===value.opening,'Source lot dedicated to a transfer.');
    else check(value.released===stock.opening&&value.unit===stock.unit&&value.trace===stock.trace,
      'Wait for verified destination release and reconcile the opening quantity.');
  }
}
