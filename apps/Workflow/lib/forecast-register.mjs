import {siteDate} from './report.mjs';
import {shortageWatch} from '../public/shortage.js';
import { requireThat } from './problem.mjs';
import { evaluateForecast,forecast } from '../public/forecast.js';
import { projectPulse } from '../public/pulse.js';
import { hash } from 'node:crypto';

// Detect accidental changes to new rows. Legacy records remain readable.
function seal(row) {
  return JSON.stringify({...row,checksum:hash('sha256',JSON.stringify(row))});
}
function decode(value) {
  const row=JSON.parse(value);
  const {checksum,...fields}=row;
  if('challenger' in fields||checksum!==undefined)
    requireThat(checksum===hash('sha256',JSON.stringify(fields)),'Check forecast record integrity.',409);
  return row;
}

const prefix='forecast:v1:';
export function forecastRegister(db,site,login,command,load,clock=Date.now()) {
  const rows=()=>db.prepare("SELECT value FROM settings WHERE key GLOB 'forecast:v1:*' ORDER BY key").all()
    .map(r=>decode(r.value));
  const write=db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)');
  if(command) {
    requireThat(command.login===login,'Manager session changed.',403);
    if(command.action==='save') {
      const {feed,workflow}=load();
      requireThat(command.basis===workflow.executionBasis && !command.source?.sample && feed.workspace===site,
        'Sources changed. Reload the plan.',409);
      const s=command.source;
      let prediction,result;
      try {
        result=projectPulse(s,feed,workflow);
        prediction=forecast(s,result,feed.now);
      } catch {requireThat(false,'Plan validation failed. Reload and check the sources.',409);}
      let shadow;
      if(!feed.equipmentDisabled && workflow.inbound?.supplierHistory) {
        const risk=shortageWatch(s,result,feed.now,workflow.inbound.supplierHistory);
        if(risk?.orders&&!risk.unknown.length) shadow=risk;
      }
      const plan=hash('sha256',JSON.stringify(s));
      let count=db.prepare("SELECT count(*) n FROM settings WHERE key GLOB 'forecast:v1:*'").get().n;
      for(const order of prediction.orders) {
        const id=order.id;
        requireThat(order.due>clock && order.due>feed.now,'Forecast must precede delivery.',409);
        const key=prefix+id;
        const old=db.prepare('SELECT value FROM settings WHERE key=?').get(key);
        if(old) {
          const previous=decode(old.value);
          requireThat(previous.plan===plan && previous.basis===command.basis && previous.site===site,
            'Order already has a frozen forecast. Keep the original for scoring.',409);
          continue;
        }
        requireThat(++count<=10000,'Forecast pilot capacity reached. Review retention before adding cases.',409);
        const jobs=result.base.jobs.filter(j=>j.order===id);
        const sites=[...new Set(jobs.map(j=>j.site))];
        const noticeSeq=result.changes.filter(c=>jobs.some(j=>j.draws.some(d=>d.lot===c.lot))).map(c=>c.seq);
        const challenger=shadow?{model:shadow.model,late:order.qty-shadow.orders.find(x=>x.id===id).after,
          evidence:hash('sha256',JSON.stringify(shadow.lots))}:null;
        const sale=workflow.sales.find(x=>x.id===id);
        const scope={item:sale.item,day:sale.due,from:siteDate(s.zone,new Date(feed.now)),zone:s.zone};
        const inputs=s.lots.filter(l=>l.state==='confirmed'&&jobs.some(j=>j.draws.some(d=>d.lot===l.id)))
          .map(({po,line,vendor,part})=>({po,line,vendor,part}));
        write.run(key,seal({inputs,scope,challenger,id,site,facility:sites.length===1?sites[0]:'Network',noticeSeq,plan,basis:command.basis,login,start:s.start,qty:order.qty,
          issued:new Date(feed.now).toISOString(),due:new Date(order.due).toISOString(),
          forecast:order.qty-order.onTime,actual:null,observed:null}));
      }
    } else {
      requireThat(command.action==='observe'&&typeof command.id==='string','Check observation.');
      const item=rows().find(x=>x.id===command.id);
      requireThat(item&&item.site===site&&item.observed===null&&typeof command.evidence==='string'&&
        command.evidence.trim().length>0&&command.evidence.length<=160,'Check order, duplicate or missing evidence.',409);
      const order={id:item.id,due:Date.parse(item.due),qty:item.qty,onTime:item.qty-item.forecast};
      const identity={version:1,workspace:site,start:item.start,sample:false};
      try {
        evaluateForecast({...identity,orders:[order],asOf:Date.parse(item.issued)},
          {...identity,orders:[{...order,onTime:command.onTime}],observedAt:clock});
      } catch {requireThat(false,'Delivery not due or quantity invalid.',409);}
      const {checksum,...frozen}=item;
      write.run(prefix+item.id,seal({...frozen,actual:item.qty-command.onTime,observed:new Date(clock).toISOString(),
        reporter:login,evidence:command.evidence.trim()}));
    }
  }
  const history=rows();
  requireThat(history.every(r=>r.site===site),'Workspace mismatch.',409);
  return {history};
}
