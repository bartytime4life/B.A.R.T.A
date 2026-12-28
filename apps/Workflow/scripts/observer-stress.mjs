// Fictional files and real Board transactions. Only the clock is accelerated.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Accounts} from '../lib/accounts.mjs';
import {Board} from '../lib/board.mjs';
import {openBoard} from '../lib/storage.mjs';
import {observer} from '../lib/observer.mjs';
import {readSnapshot} from '../lib/reader.mjs';
import {publications} from './observer-fixture.mjs';

export function exercise({incoming=false,turns=600,reopen=[]}={}) {
  const dir=mkdtempSync(join(tmpdir(),'desk-fair-')),root=join(dir,'site'),home=join(dir,'home');
  let db,service;
  try {
    const {site,append}=publications(root);
    const manifest=join(root,'outbox','desk','manifest.json');
    const initial=JSON.parse(readFileSync(manifest)).files.length;
    for(let i=initial;i<214;i++) append(i);
    function open() {
      db=openBoard(home,root);
      new Accounts(db);
      service=observer(db,new Board(db),root,site);
      assert.equal(service.status().running,false);
    }
    open();
    const size=()=>db.prepare('SELECT page_count*page_size n FROM pragma_page_count,pragma_page_size').get().n;
    const cursor=()=>JSON.parse(db.prepare('SELECT value FROM settings WHERE key=?').get('observe:v1:'+site.site+':desk').value).data;
    const start=1000,step=20000;
    let v,now=start+3600000;
    for(let i=0;i<214;i++) v=service.tick('desk',start);
    assert.equal(v.state,'observed');
    const original=Object.keys(cursor().files).sort();
    assert.equal(original.length,214);
    const initialBytes=size(),trace=[],visits=original.map(()=>0);
    let additions=0,audits=0,coveredAt=null;
    for(let i=1;i<=turns;i++) {
      if(reopen.includes(i)) {
        const before=cursor();
        db.close();
        open();
        assert.deepEqual(cursor(),before);
      }
      if(incoming) append(10000+i);
      now+=step;
      const begin=performance.now();
      v=service.tick('desk',now);
      const ms=+(performance.now()-begin).toFixed(3);
      assert.ok(v.read>0&&['catching up','observed'].includes(v.state));
      const hits=Object.entries(cursor().files).filter(([,f])=>f.checked===now);
      assert.equal(hits.length,1);
      const [name]=hits[0];
      const index=original.indexOf(name);
      if(v.rechecked) {
        audits++;
        if(index>=0) visits[index]++;
      } else {
        assert.equal(v.added,1);
        additions++;
      }
      if(!coveredAt&&visits.every(Boolean)) coveredAt=i;
      trace.push({turn:i,lane:v.rechecked?'audit':'new',name,ms,coverage:visits.filter(Boolean).length,
        additions,pending:v.pending,bytes:size()});
    }
    const beforeDrain=size(),pending=v.pending;
    // Stop arrivals and hold the clock steady while clearing all remaining work.
    let drained=0;
    while(v.pending&&drained<2*(214+turns)) {
      v=service.tick('desk',now);
      drained++;
    }
    assert.equal(v.state,'observed');
    const snap=readSnapshot(root);
    assert.ok(Object.values(snap.feeds).every(f=>f.state==='verified'));
    const expected=snap.events.filter(e=>e.module==='desk').length;
    assert.equal(v.count,expected);
    const times=trace.map(r=>r.ms).sort((a,b)=>a-b);
    const quantile=p=>times[Math.ceil(times.length*p)-1];
    return {incoming,turns,step,reopen,original,visits,coveredAt,additions,audits,pending,
      initialBytes,beforeDrain,drained,finalBytes:size(),expected,actual:v.count,receipt:v.receipt,
      p50:quantile(.5),p95:quantile(.95),p99:quantile(.99),max:times.at(-1),trace};
  } finally {
    if(db?.isOpen) db.close();
    rmSync(dir,{recursive:true,force:true});
  }
}

if(import.meta.main) {
  console.log(JSON.stringify([exercise(),exercise({incoming:true,reopen:[2,53,180,301,428,519]})]));
}
