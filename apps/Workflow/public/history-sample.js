// One fictional product, three production sites and three commitments per
// month. These scripted outcomes illustrate replay, never predictive accuracy.
export function historySample() {
  const rows=[];
  const demand=[16,16,19,22,25,28,29,28,25,23,21,18];
  for(let month=1;month<=12;month++) {
    for(const [site,facility] of ['SLN','HUT','EMP'].entries()) {
      for(let wave=1;wave<=3;wave++) {
        const key=facility+'-'+String(month).padStart(2,'0')+'-'+wave;
        const day=[1,10,20][wave-1];
        const time=(offset,hour=12)=>new Date(Date.UTC(2026,month-1,day+offset,hour)).toISOString();
        function emit(prefix,kind,source,at,label,refs=[],extra={}) {
          const id=prefix+'-'+key;
          rows.push({id,rev:1,facility,kind,effective:at,recorded:at,source,label,refs,...extra});
          return id;
        }
        const qty=demand[month-1]+wave+site;
        const supplier=facility==='HUT'&&month>=5&&month<=10&&wave!==1;
        const wear=facility==='SLN'&&wave===2&&month>=3;
        const expired=facility==='EMP'&&wave===1&&month%3===0;
        const pressure=Math.max(0,qty-[29,30,30][site]);
        const missing=key==='EMP-04-2';
        const po=emit('PO','purchase','Purchasing',time(0,8),
          supplier?'Prairie frames · delayed until after build start':'Frames confirmed for production',[],{qty});
        const order=emit('SO','order','Sales',time(0,10),'Cycle order · '+qty+' due '+time(6,16).slice(0,10),[po],{qty});
        const shortage=supplier?7:0;
        const stock=emit('LOT','inventory','Purchasing',time(1),
          shortage?'Frame shortage · 7 awaiting delivery':'Available frames',[po],{qty:qty-shortage});
        const refs=[order,stock];
        if(missing) refs.push('CERT-EMP-MISSING');
        if(wear) refs.push(emit('WO','maintenance','Maintenance',time(2,8),
          month%4===0?'Press bearing service scheduled':'Press vibration trending upward'));
        if(expired) refs.push(emit('CERT','qualification','Training',time(2,8),'Inspector qualification expires before dispatch'));
        if(pressure) refs.push(emit('CAP','capacity','Operations',time(2,9),'Assembly load exceeds available capacity',[order],{qty:pressure}));
        const forecast=Math.max(pressure,supplier?5:0,expired?3:0,wear&&month%4===1?4:0);
        const due=time(6,16);
        const fc=emit('FC','forecast','Workflow',time(2,12),
          'Redispatch · '+forecast+' units predicted late',refs,{qty,forecast,due});
        const service=wear&&month%4===0;
        const expedite=supplier&&wave===2;
        const relief=expired&&month!==9;
        const decision=emit('DEC','decision','Workflow',time(3),
          expedite?'Approve expedited frames':service?'Approve press service':relief?'Approve qualified relief':'Hold current assignments',[fc]);
        const breakdown=wear&&[5,9,11].includes(month);
        const interruption=breakdown?emit('STOP','outage','Maintenance',time(4),
          'Press offline for 180 minutes',[decision]):null;
        const late=Math.max(pressure,supplier?(expedite?(month===7?3:month===10?7:0):7):0,
          expired&&!relief?4:0,breakdown?6:0,month>=11&&wave===3?3:0);
        const evidence=[fc,decision];
        if(interruption) evidence.push(interruption);
        if(key!=='EMP-12-3') {
          const corrected=key==='HUT-07-2';
          const count=corrected?6:late;
          const out=emit('OUT','outcome','Shipping',time(6,17),'Dispatch report · '+count+' late',evidence,{qty,actual:count});
          if(corrected) emit('OUT','outcome','Shipping',time(6,17),'Signed dock count replaces preliminary count · 3 late',
            [...evidence],{qty,actual:late,rev:2,recorded:time(9)});
          const costCents=expedite?32000:service?18000:relief?21000:breakdown?69000:0;
          if(costCents) emit('GL','expense','Accounting',time(7),
            'Sample invoice matched · '+(breakdown?'emergency repair':'intervention cost'),[decision,out],{costCents});
        }
        if(key==='EMP-12-3') emit('GAP','exception','Operations',time(11),'Dispatch evidence missing. Outcome unknown.',[fc]);
      }
    }
  }
  return rows.sort((a,b)=>a.recorded.localeCompare(b.recorded)||a.id.localeCompare(b.id));
}
