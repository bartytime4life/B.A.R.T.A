import {yearModel} from './year-model.mjs';
export function syncFixture(orders) {
  const {journal:events}=yearModel({orders:Math.min(10000,orders)});
  if(orders===100000) {
    const original=JSON.stringify(events);
    for(let i=1;i<10;i++) {
      const part=JSON.parse(original.replace(/(DS|SH|AV)-(\d+)/g,(_,kind,n)=>kind+"-"+(Number(n)+i*100000)));
      for(const e of part) events.push(e);
    }
  } else if(orders>10000) throw Error("Unsupported fixture size");
  const feeds={};
  for(const module of ['desk','shipping','purchasing','ledger']) {
    const subset=events.filter(e=>e.module===module);
    feeds[module]={state:'verified',types:[...new Set(subset.map(e=>e.type))],records:subset.length,batches:1,issues:[]};
  }
  return {site:{site:'LAB',name:'Fictional',currency:'USD',time_zone:'UTC',spec:'0.2.3'},feeds,events};
}
