import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {fabricHistory,pinnedFabric} from '../lib/fabric.mjs';
import {syncFixture} from './sync-fixture.mjs';

// Build only from generated records. Export counters and content digests.
export function syncReplay() {
  const db=openBoard();
  try {
    const board=new Board(db),sync=pinnedFabric(syncFixture(1000));
    let v=sync(db,'lead');
    const total=v.pending;
    const post=(action,page=0)=>{v=board.transaction(()=>sync(db,'lead',{login:'lead',version:v.version,token:v.token,page,action}));};
    for(let i=0;i<10;i++) post('preview',i);
    post('stage');post('advance');post('pause');post('resume');
    while(v.queue) post('advance');
    const receipts=fabricHistory(db,'LAB').map(({action,applied,remaining,progress,complete})=>({action,applied,remaining,progress,complete}));
    if(!v.current||receipts.reduce((n,x)=>n+x.applied,0)!==total) throw Error('Incomplete exercise');
    return {total,receipts};
  } finally {db.close();}
}
