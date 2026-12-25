// What the assistant is given to read. The app works out every number and date here, so the model never has to.
import { booked } from './insights.js';

const limit = 12000;
const stages = {quote:'quote, not confirmed',confirmed:'confirmed, not sent to production yet',sent:'sent to production',
  retry:'only partly sent to production, needs a retry',sending:'being sent to production',cancelled:'cancelled'};
const shipments = {draft:'being packed',packed:'packed, not left yet',shipped:'on its way',delivered:'delivered',cancelled:'cancelled'};
const date = day => new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const today = now => date(new Date(now).toISOString().slice(0,10));
const days = n => n+(n===1?' day':' days');

export function timing(o,now) {
  if (o.stage==='cancelled') return 'cancelled';
  if (o.filled) return 'finished';
  const left = Math.round((Date.parse(o.dueDate)-now)/86400000);
  if (!booked(o)) return left<0?'the requested date has passed':'not an order yet';
  return left<0?days(-left)+' LATE':left?'due in '+days(left):'due today';
}
const goods = o => o.lines.map(l=>l.qty+' x '+l.item).join(', ');
function progress(s) {
  const b = s.balance;
  return b?`${b.dispatched} dispatched, ${b.packed} packed, ${b.remaining} remaining`+(b.applied?`, ${b.applied} returned`:''):
    'progress unknown until the records agree';
}

export function orderFacts(o,now) {
  const lines = [
    'Today: '+today(now), 'Order: '+o.id, 'Customer: '+o.customer, ...(o.po?['Customer PO: '+o.po]:[]),
    'Stage: '+(stages[o.stage]??o.stage), 'Due: '+date(o.dueDate)+' ('+timing(o,now)+')', 'Ordered: '+goods(o),
    ...o.signals.map(s=>`Progress on ${s.description}: ${s.qty} ordered, `+progress(s)),
    ...o.shipments.map(s=>`Shipment ${s.id}: ${s.lines.reduce((n,l)=>n+l.qty,0)} units, ${shipments[s.status]??s.status}`+
      (s.shippedDate?', left '+date(s.shippedDate):'')+(s.carrier?', carrier '+s.carrier:'')+(s.tracking?', tracking '+s.tracking:'')),
    ...o.returns.map(r=>`Return ${r.id}: ${r.qty} returned${r.damaged?', '+r.damaged+' damaged':''}, ${date(r.date)}`),
    ...o.materials.map(m=>`Material ${m.item}: ${m.qty} needed by ${date(m.needDate)}, ${m.status}`+
      (m.shared?' (also for other orders)':'')+(m.documents.length?', purchasing '+m.documents.map(d=>d.id+' '+d.status.replaceAll('_',' ')).join(', '):', no purchasing document found')),
    ...o.reasons.map(reason=>'To check: '+reason), ...(o.issue?['To check: '+o.issue]:[])
  ];
  return lines.join('\n').slice(0,limit);
}

export function listFacts(orders,now) {
  const open = orders.filter(o=>booked(o) && !o.filled).sort((a,b)=>a.dueDate<b.dueDate?-1:a.dueDate>b.dueDate?1:0);
  const late = open.filter(o=>Date.parse(o.dueDate)<now).length;
  const quotes = orders.filter(o=>o.stage==='quote').length;
  const rows = open.map(o=>[o.id,o.customer,goods(o),stages[o.stage],'due '+date(o.dueDate),timing(o,now),
    ...o.signals.filter(s=>s.balance).map(s=>s.balance.remaining+' '+s.description+' remaining'),
    ...(o.review||o.issue?['records need a check']:[])].join(' | '));
  const top = `Today: ${today(now)}\nOpen orders: ${open.length}\nLate orders: ${late}\nQuotes waiting for an answer: ${quotes}\n`;
  let used = top.length+100, shown = 0;
  while (shown<rows.length && used+rows[shown].length<limit) used += rows[shown++].length+1;
  return top+(shown<rows.length?`Only the ${shown} with the earliest due dates are listed.\n`:'')+'\n'+rows.slice(0,shown).join('\n');
}
