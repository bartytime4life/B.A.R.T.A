// Local operator tool. Never send the private mapping or raw snapshots to Workflow.
import {allocateCrew} from '../lib/crew-pay.mjs';
import {registerRuns} from '../lib/run-register.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {productionReview,sampleRun} from '../public/production-cost.js';

function need(ok) {
  if(!ok) throw Error('Check dates, source identity, unique allocation and approved records.');
}
function one(matches) {need(matches.length===1);return matches[0];}
export function prepareRuns(plan,db,movements,jobs,register=null) {
  const used=new Set();
  function use(key) {need(!used.has(key));used.add(key);}
  const crewPay=allocateCrew(plan,db,register,use);
  const labor=db.prepare(`SELECT result FROM runs r WHERE id=? AND kind='regular'
    AND status IN ('approved','paid') AND payday<=?
    AND NOT EXISTS(SELECT 1 FROM runs v WHERE v.reverses=r.id)`);
  const runs=plan.runs.map(r=>{
    const work=register?.runs.find(x=>x.id===r.id);
    if(work?.crew?.proof) need(work.state==='Complete'&&crewPay.has(r.id)&&work.materials.length===r.rows.filter(x=>x.kind==='material').length);
    const rows=r.rows.map(({ref,kind,activity,posting,data})=>{
      let d=data;
      if(kind==='labor'&&data.crew) d=crewPay.get(r.id);
      else if(kind==='labor') {
        need(!crewPay.has(r.id));
        const {run,employees,benefits}=data;
        need(Number.isSafeInteger(run)&&Array.isArray(employees)&&employees.length>0);
        const source=labor.get(run,plan.asOf);
        need(source);
        const pay=JSON.parse(source.result);
        d={gross:0,hours:0,employerSs:0,employerMedicare:0,futa:0,suta:0};
        for(const id of employees) {
          need(Number.isSafeInteger(id));use('pay/'+run+'/'+id);
          const p=one(pay.filter(x=>x.employee===id));
          need(p.hours>0);
          for(const k of Object.keys(d)) {
            need(Number.isSafeInteger(p[k])&&p[k]>=0);d[k]+=p[k];
          }
        }
        d.benefits=benefits;
      } else if(kind==='material') {
        const {sku,time,bin,estimated}=data;
        const m=one(movements.filter(x=>x.sku===sku&&x.time===time&&x.bin===bin));
        need(typeof time==='string'&&Number.isFinite(Date.parse(time))&&new Date(time).toISOString().slice(0,10)<=plan.asOf&&
          m.reason?.startsWith('Issue · ')&&!m.transfer&&m.delta<0);
        if(work?.crew?.proof) {
          const stock=work.crew.stock;
          const issue=one(work.logs.find(l=>l.action==='inspect').resources.issues.filter(i=>i.ref===ref));
          need(m.job===ref&&m.issued===true&&m.trace===stock.trace&&bin===stock.bin&&m.lot===stock.lot&&sku===stock.sku&&
            time===issue.time&&issue.fifo===m.cost.fifo&&issue.average===m.cost.average&&
            one(work.materials.filter(x=>x.ref===ref)).units===-m.delta);
        }
        use(JSON.stringify([sku,time,bin]));
        d={sku,delta:m.delta,cost:{fifo:m.cost.fifo,average:m.cost.average},estimated};
      } else if(kind==='maintenance') {
        const m=one(jobs.filter(x=>x.id===data.id));
        need(/^\d{4}-\d\d-\d\d$/.test(m.done)&&m.done<=plan.asOf);
        use('service/'+m.id);
        d={asset:m.asset,status:m.status,minutes:m.minutes,labor:m.labor,used:m.used.map(({qty,price})=>({qty,price}))};
      }
      return {ref,kind,activity,posting,data:d};
    });
    return {id:r.id,job:r.job,demand:r.demand,good:r.good,scrap:r.scrap,reworked:r.reworked,rows};
  });
  const {version,site,asOf,currency,method}=plan;
  need(typeof site==='string'&&/^[\w.-]{1,64}$/.test(site)&&/^\d{4}-\d\d-\d\d$/.test(asOf)&&new Date(asOf).toISOString().slice(0,10)===asOf);
  for(const r of runs) need(Number.isSafeInteger(r.job)&&r.job>0&&/^DS-\d+$/.test(r.demand));
  const pack={version,site,asOf,currency,method,runs};
  // Only structural checks here. The manager must match the actual Ledger and dispatch evidence.
  const structure=runs.map(r=>({...r,lines:[],gaps:[]}));
  productionReview({...pack,runs:runs.map(r=>({...r,rows:r.rows.map(x=>({...x,posting:null}))}))},
    {asOf,results:structure},runs.map(r=>({id:r.demand})),site);
  for(const r of runs) for(const x of r.rows) need(x.posting===null||typeof x.posting==='string'&&/^[1-9]\d*\/[\w.-]{1,8}$/.test(x.posting));
  return pack;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  const [map,pay,stock,service,out,board]=process.argv.slice(2);
  const read=path=>JSON.parse(readFileSync(path,'utf8'));
  if(map==='--sample') console.log(JSON.stringify(sampleRun(),null,2));
  else {
    const db=new DatabaseSync(pay,{readOnly:true});
    try {
      db.exec('BEGIN');
      const plan=read(map);
      let register;
      if(board) {
        const snapshot=new DatabaseSync(board,{readOnly:true});
        try {
          snapshot.exec('BEGIN');
          register=registerRuns(snapshot,plan.site,'review',[]);
        } finally {snapshot.close();}
      }
      const text=JSON.stringify(prepareRuns(plan,db,read(stock),read(service),register));
      need(Buffer.byteLength(text)<=900000);
      writeFileSync(out,text,{flag:'wx',mode:0o600});
    } finally {db.close();}
  }
}
