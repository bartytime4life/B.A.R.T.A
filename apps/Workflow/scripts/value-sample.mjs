// Deterministic fictional data for the lab and benchmarks only.
export function valueFixture(i) {
  const id='DS-'+(10001+i),site='KS',job=i+1,basis='snapshot-'+i;
  const time=Date.UTC(2026,0,i+1),at=day=>new Date(time+day*86400000).toISOString();
  const facility=i%2?'HUT':'SLN',actual=i%3,price=i%4===0?110000:185000,cost=142000;
  const h={id,site,basis,issued:at(0),due:at(3),facility,qty:10,forecast:i%2,challenger:{late:2},
    scope:{day:at(3).slice(0,10)},inputs:[{po:'PO-'+job,vendor:'Prairie'}]};
  const d={basis,id:'REC-'+job,title:'Expedite steel',owners:['manager'],receipt:'fixture-'+i,
    approved:at(1),closed:at(5),goal:10,reported:10-actual,projected:i%3===0?34000:25000,cost:30000};
  const o={id,actual,refs:['SH-'+job+' · delivered '+(10-actual)+' by deadline',...(actual?['SH-L'+job+' · '+actual+' departed next day']:[])]};
  const j={job,demand:id,sale:'SO-'+job,invoices:['INV-'+job],cost,revenue:price,profit:price-cost,balance:0,gaps:[],
    lines:[{entry:job,code:'5100',kind:'Expense',cents:112000},{entry:job,code:'6200',kind:'Expense',cents:30000}]};
  const r={state:'Complete',id:'RUN-'+job,demand:id,sale:j.sale,job,good:10,finished:{units:10,lot:'FG-'+job},
    materials:[{sku:'STEEL',units:10,lot:'ST-'+job}]};
  return [[h],[d],[o],{asOf:at(6).slice(0,10),results:[j]},[r]];
}
