import {Accounts} from '../lib/accounts.mjs';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {demoSnapshot} from '../lib/demo.mjs';
import {fabric,fabricVersion} from '../lib/fabric.mjs';
import {registerRuns,runDemand} from '../lib/run-register.mjs';
import {floorExercise} from '../public/run-floor.js';
import {orderJournal} from '../lib/order-journal.mjs';
import {upload} from '../lib/ledger-upload.mjs';
import {transfer} from '../public/order-review.js';

export function trial({home,policy,interruptAt}={}) {
  const snapshot=demoSnapshot(),site=snapshot.site.site,login='manager',demand='DS-2002';
  let db=openBoard(home),board=new Board(db),recovery;
  if(home) new Accounts(db);
  const sale='SO-1234-abc01234';
  for(const e of snapshot.events) {
    if(e.id===demand) e.record.order_reference=sale;
    if(['SH-8001','SH-8003'].includes(e.id)) e.record.status='cancelled';
  }
  const ds=snapshot.events.filter(e=>e.id===demand).at(-1).record;
  Object.assign(ds,{qty:4,fulfilled_qty:0,shipments:[],status:'confirmed'});
  const steps=floorExercise();
  Object.assign(steps[0].fields,{job:1,sale,demand,units:4});
  Object.assign(steps[4].fields,{good:2,wh:90000});
  Object.assign(steps[8].fields,{good:2,wh:110000});
  steps[13].fields.units=4;
  const events=policy?steps.filter(x=>x.action!=='issue'):steps;
  for(const [version,event] of events.entries()) {
    const run=cmd=>board.transaction(()=>registerRuns(db,site,login,runDemand(snapshot),cmd,event.at,policy));
    if(policy&&event.action==='plan') {
      const fields={demand,sale,units:4};
      const preview=run({site,login,version,key:'preview',action:'previewCrew',fields}).preview;
      event.fields={...fields,job:1,approval:preview.fingerprint};
    }
    const cmd={...event,site,login,version};
    const committed=run(cmd);
    if(version===interruptAt&&home) {
      db.close();
      const start=performance.now();
      db=openBoard(home);board=new Board(db);
      const replay=run(cmd);
      if(replay.checksum!==committed.checksum||replay.version!==version+1) throw Error('Duplicate production effect');
      recovery={action:event.action,version:replay.version,checksum:replay.checksum,ms:performance.now()-start};
    }
  }
  Object.assign(ds,{fulfilled_qty:4,shipments:['SH-8002'],status:'fulfilled'});
  const invoice={invoice:'INV-1',issued:'2026-12-22',due:'2026-12-28',totalCents:180000,void:null,
    links:[{shipment:'SH-8002',line:1,units:4}],payments:[{id:'P-1-1',cents:80000,reversal:null}],credits:[]};
  const file={version:1,asOf:'2026-12-22',opening:70000,bills:[],openAR:100000,unassignedMagnitude:0,
    ar:{version:2,site,currency:'USD',rows:[invoice]},batches:[{job:1,invoices:['INV-1']}],
    postings:[{job:1,entry:1,code:'4000',kind:'Revenue',cents:-180000},{job:1,entry:2,code:'5000',kind:'Expense',cents:110000}]};
  const version=()=>fabricVersion(db,site);
  const post=cmd=>board.transaction(()=>upload(db,site,login,{...cmd,login},version()));
  const journal=(action='inspect',token)=>board.transaction(()=>orderJournal(db,snapshot,login,{login,demand,action,token,file}));
  async function commit() {
    const {id}=await transfer(new Blob([JSON.stringify(file)]),version(),post,()=>{});
    function run(action,token) {
      return board.transaction(()=>{
        const ar=action==='advance'?null:upload(db,site,login,{id,action:'load',login},version(),true).ar;
        const v=fabric(db,snapshot,login,{login,version:version(),action,token,file:ar});
        if(action==='stage') upload(db,site,login,{login,id,action:'discard'},version());
        return v;
      });
    }
    run('stage',run('preview').token);
    return run('advance');
  }
  function settle() {
    invoice.payments.push({id:'P-2-1',cents:100000,reversal:null});
    file.openAR=0;
  }
  function deliver() {
    const sh=snapshot.events.filter(e=>e.id==='SH-8002').at(-1);
    snapshot.events.push({...sh,rev:sh.rev+1,record:{...sh.record,status:'delivered'}});
  }
  return {site,login,demand,db,board,recovery,snapshot,invoice,file,commit,journal,post,settle,deliver};
}
