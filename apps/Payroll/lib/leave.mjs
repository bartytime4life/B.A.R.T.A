// Paid time off and sick leave balances, in hundredths of an hour. Pure
// arithmetic: no database, no clock. Nothing is stored, so a balance can always
// be explained from the plans and the approved payrolls.
import {divide} from './tax.mjs'

export const leaveKinds=['pto','sick']

// plans: [{starts, data}] in the order they apply. runs: in the order they were
// approved, [{id, end, regular, paid, worked, used:{pto, sick}}]. A plan with a
// balance starts over from it. One without carries the balance on.
export function balances(plans,runs,today) {
  const now={}, byRun={}
  let next=0, plan
  const begin=day=>{
    for(;next<plans.length && plans[next].starts<=day;next++) {
      plan=plans[next].data
      for(const kind of leaveKinds) if(!plan[kind]) delete now[kind]
        else now[kind]=plan[kind].balance??now[kind]??0
    }
  }
  for(const r of runs) {
    begin(r.end)
    if(!plan) continue
    byRun[r.id]={}
    for(const kind of leaveKinds) {
      const p=plan[kind]
      if(!p) continue
      const used=r.used[kind]??0
      const earns=p.worked?divide(r.worked*p.earn,p.worked):r.regular && r.paid?p.earn:0
      const before=now[kind], after=before-used
      // A limit stops earning. It never takes away hours that are already there.
      const left=p.limit?Math.max(after,Math.min(after+earns,p.limit)):after+earns
      now[kind]=left
      byRun[r.id][kind]={before,used,earned:left-after,left}
    }
  }
  begin(today)
  return {now,byRun}
}
