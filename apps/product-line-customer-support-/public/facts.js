// What the assistant is given to read. The app works out every date and deadline here, so the model never has to.
import {alike,caseNumber,issueStates,kinds,localDay,priorities,resolutions,severities,statuses,entryKinds} from './domain.js'

const limit=12000
const date=day=>new Date(day+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
const day=time=>date(localDay(new Date(time)))
const orders={draft:'draft',confirmed:'to ship',fulfilled:'shipped',cancelled:'cancelled'}, shipments={draft:'being packed',packed:'packed, not left yet',shipped:'on its way',delivered:'delivered'}

// The known issues and approved answers that share the most words with a case.
export function helpful(c,data) {
  const about=c.subject+' '+c.entries.filter(e=>e.kind==='customer').map(e=>e.body).join(' ')
  const near=list=>list.map(x=>[alike(about,[x.title,x.symptom,x.body].join(' ')),x]).filter(([n,x])=>n>1 || n && x.product===c.product && c.product).sort((a,b)=>b[0]-a[0]).slice(0,4).map(([,x])=>x)
  const known=data.issues.find(i=>i.id===c.issue)
  return {issues:known?[known]:near(data.issues.filter(i=>i.product===c.product)),answers:near(data.answers.filter(a=>a.status==='approved' && (!a.product || a.product===c.product)))}
}
function next(c,now) {
  if(c.status==='solved') return 'solved '+day(c.solved)+(c.resolution?', '+resolutions[c.resolution].toLowerCase():'')
  if(c.due) return (c.due<now?'reply is LATE, it was due ':'reply due ')+day(c.due)
  return c.followup?'follow up on '+date(c.followup):'no date set'
}
function warranty(c) {
  if(!c.unit) return 'unknown, the serial number is not registered'
  if(!c.covered) return 'unknown, no warranty date is recorded'
  return (localDay(new Date(c.opened))<=c.covered?'covered to ':'ended ')+date(c.covered)
}
export function caseFacts(c,data) {
  const p=data.products.find(p=>p.id===c.product), {issues,answers}=helpful(c,data), s=c.suite
  // Goods sold to somebody else say nothing about this customer.
  const theirs=x=>!x.customer || x.customer.toLowerCase()===c.customerName.toLowerCase()
  const goods=x=>(x.lines??[x]).map(l=>l.qty+' x '+l.name).join(', ')
  const head=['Today: '+date(data.today),'Case: '+caseNumber(c.id)+', '+c.subject,'Customer: '+c.customerName,'Type: '+kinds[c.kind],'Status: '+statuses[c.status]+' ('+next(c,data.now)+')',
    ...(p?['Product: '+p.name,'Warranty: '+warranty(c)]:['Product: not set']),
    ...(p?.ends?['Support for this product '+(p.ends<data.today?'ended ':'ends ')+date(p.ends)]:[]),
    ...(c.safety?['Safety report: '+(c.decision?'reviewed by a manager. Decision: '+c.decision:'NOT reviewed yet. Give no advice about using or repairing the product.')]:[]),
    ...(s?.orders??[]).filter(theirs).map(o=>'Order '+o.number+': '+goods(o)+', '+(orders[o.status]??o.status)+', due '+date(o.due)),
    ...(s?.shipments??[]).filter(theirs).map(x=>'Shipment '+x.id+': '+goods(x)+', '+(shipments[x.status]??x.status)+(x.shipped?', left '+date(x.shipped):'')+(x.carrier?', carrier '+x.carrier:'')+(x.tracking?', tracking '+x.tracking:'')),
    ...(s?.returns??[]).map(x=>'Return '+x.id+': '+goods(x)+', arrived '+date(x.arrived)),
    ...issues.map(i=>(c.issue===i.id?'Known issue on this case: ':'Possible known issue, NOT confirmed for this case: ')+i.title+'. '+i.symptom+' State: '+issueStates[i.status].toLowerCase()+', '+severities[i.severity].toLowerCase()+'.'+(i.affected?' Affected: '+i.affected:'')+(i.fix?' Fix: '+i.fix:i.workaround?' Workaround: '+i.workaround:'')),
    ...answers.map(a=>'Approved answer, '+a.title+': '+a.body)].join('\n').slice(0,limit-3000)
  // Private notes stay with the team. The newest messages matter most when a case is long.
  const said=c.entries.filter(e=>['customer','reply'].includes(e.kind)).map(e=>'['+day(e.at)+'] '+entryKinds[e.kind]+': '+e.body), kept=[]
  let room=limit-head.length-100
  while(said.length && room>0) {
    const line=said.pop()
    kept.unshift(line.slice(0,room))
    room-=line.length+1
  }
  return head+'\n\nConversation, oldest first'+(said.length?' ('+said.length+' older messages left out)':'')+':\n'+kept.join('\n')
}
export function listFacts(cases,data) {
  const rank=c=>(c.safety && !c.decision?'0':c.due && c.due<data.now?'1':c.due?'2':'3')+(c.due??c.followup??'9999')
  const rows=cases.toSorted((a,b)=>rank(a)<rank(b)?-1:1).map(c=>[caseNumber(c.id),c.subject,c.productName??'no product',kinds[c.kind],priorities[c.priority]+' priority',statuses[c.status],next(c,data.now),c.owner?'owner '+c.owner:'nobody has it',...(c.safety && !c.decision?['SAFETY report waiting for a manager']:[])].join(' | '))
  const top='Today: '+date(data.today)+'\nOpen cases: '+rows.length+'\nLate replies: '+cases.filter(c=>c.due && c.due<data.now).length+'\n'
  let used=top.length+100, shown=0
  while(shown<rows.length && used+rows[shown].length<limit) used+=rows[shown++].length+1
  return top+(shown<rows.length?'Only the '+shown+' most urgent are listed.\n':'')+'\n'+rows.slice(0,shown).join('\n')
}
