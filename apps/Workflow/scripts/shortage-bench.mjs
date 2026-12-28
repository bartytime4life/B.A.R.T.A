import {pathToFileURL} from 'node:url';
import {supplierHistory} from '../lib/supplier-history.mjs';

export function journal(n) {
  const events=[];
  for(let i=0;i<n;i++) {
    const line={line:1,item:'Frame',qty:10,unit:'each'};
    const po={vendor:'Prairie',due_date:'2026-12-10'};
    const push=(type,id,rev,day,record)=>events.push({module:'purchasing',site:'KS',type,id,rev,at:'2026-12-'+day+'T14:00:00Z',record});
    push('purchase_order','P'+i,1,'01',{...po,status:'issued',lines:[{...line,received_qty:0}]});
    const day=i%2?'13':'10';
    push('receipt','R'+i,1,day,{purchase_order:'P'+i,received_date:'2026-12-'+day,status:'posted',lines:[{po_line:1,item:'Frame',qty:10}]});
    push('purchase_order','P'+i,2,day,{...po,status:'received',lines:[{...line,received_qty:10}]});
  }
  return {site:{site:'KS'},feeds:{purchasing:{state:'verified'}},events};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  for(const n of [100,1000,10000,100000]) {
    const snapshot=journal(n),start=performance.now(),cpu=process.cpuUsage();
    const {profiles}=supplierHistory(snapshot,'2026-12-20',Date.parse('2026-12-20'));
    const delta=process.cpuUsage(cpu);
    if(profiles[0].n!==20) throw Error('Window mismatch');
    console.log({orders:n,ms:Math.round(performance.now()-start),cpuMs:Math.round((delta.user+delta.system)/1000),
      rssMiB:Math.round(process.memoryUsage().rss/1048576)});
  }
}
