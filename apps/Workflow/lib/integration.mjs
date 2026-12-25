// One Board owns all assignments. Join the additional cross-app follow-ups
// to existing steps without opening a second database or persisting raw events.
import { readWork } from './steps.mjs';
import { projectSuite } from './source.mjs';

const routes = {
  sales:['promise','requester'], 'sales-file':['booking','requester'],
  feed:['publication','site_admin'], coverage:['coverage','site_admin'],
  'return-credit':['vendor_credit','payables_clerk']
};

export function integrate(snapshot, report, options) {
  const { checkedReport = report, salesFile, root } = options;
  const work = readWork(snapshot, checkedReport, {...options, live:report});
  const projection = projectSuite(snapshot,report,{root,salesFile});
  const {orders,salesCount,salesExport,waiting} = projection;
  const lines = new Map(orders.map(row=>[row.id,row]));
  const byRef = Map.groupBy(orders.filter(row=>row.reference), row=>row.reference);
  const has = (app,type) => report.feeds[app]?.state === 'verified' && report.feeds[app].types.includes(type);
  for (const sale of work.sales) {
    const row = lines.get(sale.id);
    if (!row) continue;
    sale.dispatch = {packed:row.packed,shipped:row.shipped,remaining:row.remaining};
    if (!has('shipping','shipment') || row.remaining === null) sale.stages.shipped = null;
    if (row.reference) sale.reference = row.reference;
  }
  for (const task of projection.tasks) {
    const [prefix] = task.id.split(':');
    let route = routes[prefix];
    if (prefix === 'return') {
      if (task.app === 'sales') route = ['customer_return','requester'];
      if (task.app === 'purchasing') route = ['vendor_return','receiver'];
    }
    if (!route) continue;
    // Operations emits R11 only for a manifest that was present and failed
    // verification. Keep the same incident when the manifest disappears,
    // and only deduplicate the matching publisher.
    if (prefix === 'feed' && task.app !== 'sales') {
      const key = 'finding:R11:' + task.id.slice(5);
      const existing = work.steps.find(s => s.key === key);
      if (existing) existing.previousKey = task.id;
      else {
        work.steps.push({key, previousKey:task.id, kind:'R11', source:'finding', duty:'site_admin',
          title:task.title, app:task.app, detail:task.detail, action:task.action, due:null,
          severity:task.priority, refs:[], sales:[], waits:[], confirm:false,
          seen:report.today, basis:JSON.stringify(['publication',task.due,task.detail,task.evidence])});
      }
      continue;
    }
    const [kind,duty] = route;
    const {id,title,app,action,detail,refs,due,priority:severity,evidence} = task;
    const sales = [...new Set(refs.flatMap(ref=>lines.has(ref) ? [ref] : (byRef.get(ref) ?? []).map(row=>row.id)))];
    work.steps.push({key:id,kind,duty,title,app,action,detail,refs,due,severity,sales,
      source:'step',confirm:!(kind === 'booking' && waiting?.state === 'loaded') && ['booking','promise','customer_return','vendor_return','vendor_credit'].includes(kind),
      basis:JSON.stringify([kind,due,detail,evidence]),waits:[],
      // One buyer task used to cover both halves of a vendor return.
      ...(kind === 'vendor_credit' && {splitFrom:id.replace('return-credit:','return:')})});
  }
  function settled(task) {
    switch (task.kind) {
      // Sales' own list is complete, so an order that left it was sent or
      // cancelled. An export can be filtered and cannot prove that.
      case 'booking': {
        if (waiting) return waiting.state === 'loaded' && !waiting.open.has(task.refs[0]);
        const ref = task.refs[0], stage = salesExport?.final?.get(ref);
        return stage === 'cancelled' || (stage === 'sent' && byRef.has(ref));
      }
      case 'promise': return has('desk','demand_signal') && has('shipping','shipment') &&
        task.refs.filter(id=>id.startsWith('DS-')).every(id=>{
          const row=lines.get(id);
          return row && row.packed === 0 && row.remaining === 0;
        });
      case 'R11': return report.feeds[task.key.slice('finding:R11:'.length)]?.state === 'verified';
      case 'publication': return task.key === 'feed:sales-waiting' ? waiting?.state !== 'invalid'
        : task.key === 'feed:sales-export' ? salesExport?.state === 'loaded' || waiting?.state === 'loaded'
        : report.feeds[task.key.slice(5)]?.state === 'verified';
      case 'coverage': return task.key === 'coverage:receipt' ? has('purchasing','receipt') : has('shipping','shipment');
      case 'customer_return': case 'vendor_return': case 'vendor_credit': {
        const code = task.kind === 'customer_return' ? 'OPS03' : 'OPS04';
        return report.findings.some(f => f.code === code && f.refs[0] === task.refs[0]);
      }
      default: return work.settled(task);
    }
  }
  return {...work,settled,salesCount,salesExport,waiting};
}
