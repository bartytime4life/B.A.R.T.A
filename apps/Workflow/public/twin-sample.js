// Fictional production assumptions for the three outstanding Workflow samples.
export function sampleNetwork() {
  const sites=[{id:'SLN',name:'Salina'},{id:'HUT',name:'Hutchinson'},{id:'EMP',name:'Emporia'}];
  const machines=[],people=[],lots=[];
  const horizon=3360;
  for (const [i,{id:site}] of sites.entries()) {
    const shifts=[[0,480],[1440,1920],[2880,3360]];
    machines.push({id:site+'-A',site,operation:'Build',skill:'Assembly',minutes:20+i*2,down:i?[]:[[0,300]],reserved:[]},
      {id:site+'-Q',site,operation:'Inspect',skill:'Quality',minutes:8,down:[],reserved:i===1?[[0,90]]:[]});
    const pass=(id,until=horizon)=>({id,passed:true,from:0,until});
    people.push({id:'E'+(101+i*2),site,shifts:structuredClone(shifts),reserved:[],skills:[pass('Assembly')]},
      {id:'E'+(102+i*2),site,shifts:structuredClone(shifts),reserved:[],skills:[pass('Quality',i===2?110:horizon)]});
    for (const [part,qty] of [['Frame',[15,7,10][i]],['Wheel',[30,16,22][i]]])
      lots.push({id:site+'-'+part,site,part,qty,reserved:part==='Frame'?1:2,state:'stock',at:0});
  }
  lots.push({id:'L-51',site:'HUT',part:'Frame',qty:10,reserved:0,state:'confirmed',line:1,rev:1,unit:'each',at:120,vendor:'Prairie',po:'PO-51'},
    {id:'L-52',site:'HUT',part:'Wheel',qty:22,reserved:0,state:'confirmed',line:1,rev:1,unit:'each',at:120,vendor:'Prairie',po:'PO-52'},
    {id:'L-53',site:'SLN',part:'Frame',qty:9,reserved:0,state:'pending',at:1400,vendor:'Forge',po:'PO-53'});
  const orders=[['DS-2003','RIVER-27',8,0,320],['DS-2002','TRAIL-29',18,1400,1740],['DS-2004','COMMUTE-8',12,2800,3240]]
    .map(([id,item,qty,release,due])=>({id,item,qty,release,due,site:'SLN',batch:2,
      parts:[{id:'Frame',each:1},{id:'Wheel',each:2}],steps:['Build','Inspect']}));
  const routes=[{id:'HUT-SLN',from:'HUT',to:'SLN',confirmed:true,limit:16,minutes:65},
    {id:'EMP-SLN',from:'EMP',to:'SLN',confirmed:true,limit:12,minutes:110}];
  return {version:1,sample:true,workspace:'smoky-hill-demo',zone:'America/Chicago',asOf:'2026-12-22',start:'2026-12-29T14:00:00.000Z',horizon,
    sites,machines,people,lots,orders,routes};
}
