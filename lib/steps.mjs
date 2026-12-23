// Work out who has to do what next from the records the other apps publish.
// Nothing is stored here. Each step has a key that stays the same for as long
// as the same record needs the same action, so the board can follow it.
import rules from '../docs/alignment/reconciliation.json' with { type:'json' };
import ids from '../docs/alignment/ids.json' with { type:'json' };
import ownership from '../docs/alignment/ownership.json' with { type:'json' };
import { dispatch } from './dispatch.mjs';
import { reviewReturns } from './returns.mjs';

const limits = rules.defaults;
export const duties = {
  planner:'Planner', buyer:'Buyer', purchase_approver:'Purchase approver', receiver:'Receiver',
  shipper:'Shipper', payables_clerk:'Payables clerk', payment_approver:'Payment approver', site_admin:'Site admin'
};

// `reads` lists the feeds that prove a step is needed or finished. While one is
// missing or damaged the step stays on the board. `confirm` marks steps whose
// result no app publishes, so a person has to say they are done.
export const kinds = {
  handoff:      { duty:'planner', app:'sales', reads:[], title:'Send order to Demand Desk' },
  request:      { duty:'buyer', app:'purchasing', page:'Demand', reads:['desk','purchasing'], title:'Request parts' },
  review:       { duty:'purchase_approver', app:'purchasing', page:'Approvals', reads:['purchasing'], title:'Review purchase request' },
  order:        { duty:'buyer', app:'purchasing', page:'Requisitions', reads:['purchasing'], title:'Create purchase order' },
  submit:       { duty:'buyer', app:'purchasing', page:'Purchase orders', reads:['purchasing'], title:'Submit draft order' },
  approve:      { duty:'purchase_approver', app:'purchasing', page:'Approvals', reads:['purchasing'], title:'Approve purchase order' },
  issue:        { duty:'buyer', app:'purchasing', page:'Purchase orders', reads:['purchasing'], title:'Send approved order' },
  chase:        { duty:'buyer', app:'purchasing', page:'Purchase orders', reads:['purchasing','shipping'], title:'Chase late delivery' },
  receive:      { duty:'receiver', app:'purchasing', page:'Receiving', reads:['purchasing','shipping'], title:'Post delivery to stock' },
  bill:         { duty:'payables_clerk', app:'ledger', reads:['purchasing','ledger'], title:'Enter vendor bill' },
  bill_hold:    { duty:'payables_clerk', app:'ledger', reads:['ledger'], title:'Resolve bill on hold' },
  bill_approve: { duty:'payment_approver', app:'ledger', reads:['ledger'], title:'Approve vendor bill' },
  pay:          { duty:'payment_approver', app:'ledger', reads:['ledger'], title:'Pay vendor bill' },
  ship:         { duty:'shipper', app:'shipping', reads:['desk','shipping'], title:'Pack and ship sale' },
  send:         { duty:'shipper', app:'shipping', reads:['shipping'], title:'Send packed shipment' },
  invoice:      { duty:'payables_clerk', app:'ledger', reads:['shipping'], confirm:true, title:'Invoice shipped goods' },
  returned:     { duty:'planner', app:'desk', reads:['desk','shipping'], title:'Review customer return' },
  credit:       { duty:'payables_clerk', app:'ledger', reads:['shipping'], confirm:true, title:'Decide credit for return' }
};
// Operations reports these three as findings. They are already steps here, with
// the same time limits, so they would only appear twice.
const covered = new Set(['R02','R05','R15']);

// Sales stages that still need somebody to send the order on.
const unsent = new Set(['confirmed','retry','sending']);
const active = new Set(['issued','in_transit','partially_received']);
const arrivedAll = new Set(['received','closed_short']);
const left = s => ['shipped','delivered'].includes(s.status);
const unique = list => [...new Set(list.filter(Boolean))];
const units = (n, item) => `${n} × ${item || 'unlisted item'}`;
const addDays = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0,10);
const earliest = days => days.filter(Boolean).sort()[0] ?? null;

const owners = Object.fromEntries(Object.entries(ids.prefixes).map(([prefix, { issuer }]) => [prefix, issuer]));
// Items have no prefix. A finding can also name a stock location or an account.
export const ownerOf = id => owners[/^([A-Z]{2,4})-\d{4,9}$/.exec(id)?.[1]] ?? null;

function latest(events) {
  const found = new Map();
  for (const e of events) {
    const key = e.type + ' ' + e.id;
    if (!found.has(key) || found.get(key).rev < e.rev) found.set(key, e);
  }
  const data = {};
  for (const e of found.values()) (data[e.type] ??= []).push(e.record);
  return data;
}

// The sales a document belongs to, through the material requirement (MR-) that
// every purchasing line carries, or the sale (DS-) on every shipment line.
function tracer(data) {
  const index = type => new Map((data[type] ?? []).map(r => [r.id, r]));
  const at = { DS:index('demand_signal'), MR:index('material_requirement'), PR:index('requisition'),
    PO:index('purchase_order'), AV:index('arrival'), GR:index('receipt'), VI:index('vendor_invoice'), SH:index('shipment') };
  function up(id, seen = new Set()) {
    if (!id || seen.has(id)) return [];
    seen.add(id);
    const prefix = id.split('-')[0], r = at[prefix]?.get(id);
    if (!r) return [];
    if (prefix === 'DS') return r.kind === 'sale' ? [id] : [];
    const parents = prefix === 'MR' ? r.sources
      : [r.purchase_order, r.shipment, r.arrival, ...(r.lines ?? []).flatMap(l => [l.mr, l.demand_signal, l.purchase_order])];
    return unique(parents).flatMap(p => up(p, seen));
  }
  return { at, sales:list => unique(list.flatMap(id => up(id))).sort() };
}

// `orders` is the optional Sales export, by reference. Null when it is not in use
// or could not be read.
export function readWork(snapshot, report, { today, since, orders:exported = null }) {
  const { feeds } = snapshot;
  const verified = m => feeds[m]?.state === 'verified';
  const has = (m, type) => verified(m) && feeds[m].types.includes(type);
  const data = latest(snapshot.events.filter(e => verified(e.module)));
  const rows = type => data[type] ?? [];
  const trace = tracer(data);
  const vendorName = new Map(rows('vendor').map(v => [v.id, v.name]));
  const customerName = new Map(rows('customer').map(c => [c.id, c.name]));
  const steps = [];

  // `basis` is what the step depends on. A step somebody closed by hand comes
  // back only when it changes.
  function add(kind, id, { detail, action, due = null, refs = [], basis = '', waits = [], severity = 'medium' }) {
    const { duty, app, title, confirm } = kinds[kind];
    const all = unique([id, ...refs]);
    steps.push({ key:kind + ':' + id, source:'step', kind, title, detail, action, app, duty, due, severity,
      confirm:!!confirm, refs:all, sales:trace.sales(all), basis:String(basis), waits });
  }

  for (const o of exported?.values() ?? []) if (unsent.has(o.stage)) {
    const lines = rows('demand_signal').filter(s => s.order_reference === o.ref).map(s => s.id);
    const partly = o.started || o.review || lines.length > 0;
    add('handoff', o.ref, { due:o.due, refs:lines, severity:partly ? 'high' : 'medium', basis:`${o.stage} ${o.review} ${o.due}`,
      detail:lines.length ? `Demand Desk already has ${lines.join(', ')} for ${o.id}. The Sales export may be old, or only part of the order was sent.`
        : partly ? `Sales marked ${o.id} for review or started sending it. Some lines may already be in Demand Desk.`
          : `${o.id} is confirmed in Sales, but was not sent when the list was exported.`,
      action:partly ? 'Compare every line in Sales and Demand Desk before you retry. Never book a second order.'
        : 'Open the order in Sales and send it to Demand Desk.' });
  }

  const requests = rows('requisition'), orders = rows('purchase_order'), needs = rows('material_requirement');
  const receipts = rows('receipt').filter(r => r.status === 'posted');
  const arrivals = rows('arrival').filter(a => a.status === 'recorded');
  const release = r => earliest(r.lines.map(l => trace.at.MR.get(l.mr)?.release_date));

  if (verified('desk') && verified('purchasing')) {
    const asked = new Set([...requests.filter(r => !['withdrawn','rejected'].includes(r.status)),
      ...orders.filter(o => !['rejected','cancelled'].includes(o.status))].flatMap(r => r.lines.map(l => l.mr)));
    for (const r of needs) if (r.status === 'open' && r.qty > 0 && !asked.has(r.id)) {
      add('request', r.id, { detail:`${units(r.qty, r.item)} needed by ${r.need_date}. Nobody has requested it yet.`,
        action:'Request the parts in Purchasing Manager.', due:r.release_date, refs:r.sources, basis:r.qty });
    }
  }
  const list = r => r.lines.map(l => units(l.qty, l.item)).join(', ');
  for (const r of requests) {
    const more = { due:release(r), refs:r.lines.map(l => l.mr), basis:list(r) };
    if (r.status === 'requested') add('review', r.id, { ...more, detail:list(r) + ' requested.',
      action:'Approve or reject the request in Purchasing Manager. The requester cannot approve it.' });
    if (['approved','sourcing'].includes(r.status)) add('order', r.id, { ...more, detail:list(r) + ' approved for purchase.',
      action:'Choose the vendor and create the order in Purchasing Manager.' });
  }

  const stocked = new Set(receipts.map(r => r.arrival).filter(Boolean));
  const manual = new Set(receipts.filter(r => !r.arrival).map(r => r.id));
  const unposted = arrivals.filter(a => a.kind === 'purchase' && !stocked.has(a.id) && !manual.has(a.receipt));
  for (const o of orders) {
    const from = vendorName.get(o.vendor) ?? o.vendor;
    const more = { refs:[o.requisition, ...o.lines.map(l => l.mr)], basis:list(o) };
    if (o.status === 'draft') add('submit', o.id, { ...more, due:release(o), detail:`${list(o)} from ${from}.`,
      action:'Finish the draft and submit it for approval in Purchasing Manager.' });
    // Purchasing shares an approved order as pending until it is issued.
    if (o.status === 'pending_approval' && o.approvers.length) add('issue', o.id, { ...more, due:release(o), detail:`${list(o)} from ${from}. Approved, but not issued.`,
      action:'Issue the order in Purchasing Manager and send it to the vendor. A large order may need a second approval first.' });
    else if (o.status === 'pending_approval') add('approve', o.id, { ...more, due:release(o), detail:`${list(o)} from ${from}.`,
      action:'Review the order in Purchasing Manager. Someone other than its author approves it.' });
    if (!active.has(o.status) || o.due_date >= today || !(verified('shipping') || feeds.shipping?.state === 'missing')) continue;
    // Goods on the dock have arrived, even if nobody has posted them to stock.
    const short = o.lines.map(l => ({ item:l.item, qty:l.qty - l.received_qty - unposted.filter(a => a.purchase_order === o.id)
      .flatMap(a => a.lines).filter(d => d.po_line === l.line).reduce((n, d) => n + d.qty, 0) })).filter(l => l.qty > 0);
    if (short.length) add('chase', o.id, { ...more, due:o.due_date, severity:'high', basis:o.due_date + ' ' + list({ lines:short }),
      detail:`${list({ lines:short })} still to come from ${from}.`,
      action:'Contact the vendor, then update the due date or close the order short in Purchasing Manager.' });
  }

  if (verified('purchasing')) for (const a of unposted) {
    add('receive', a.id, { due:addDays(a.arrived_date, limits.arrival_without_receipt_days), refs:[a.purchase_order], basis:list(a),
      detail:`${list(a)} arrived ${a.arrived_date} for ${a.purchase_order}.`,
      action:'Check for an existing receipt, then post this arrival in Purchasing Manager.' });
  }

  const bills = rows('vendor_invoice').filter(b => !['draft','void'].includes(b.status));
  if (has('ledger','vendor_invoice')) {
    const billed = new Set(bills.flatMap(b => b.lines.map(l => l.purchase_order + ' ' + l.po_line)));
    for (const r of receipts) {
      const open = r.lines.filter(l => !billed.has(r.purchase_order + ' ' + l.po_line));
      if (open.length) add('bill', r.id, { due:addDays(r.received_date, limits.receipt_without_invoice_days), refs:[r.purchase_order],
        basis:list({ lines:open }), detail:`${list({ lines:open })} received ${r.received_date}. No bill is linked to ${r.purchase_order}.`,
        action:'Look for an unlinked bill in Ledger before entering a new one.' });
    }
  }
  for (const b of bills) {
    const from = vendorName.get(b.vendor) ?? b.vendor;
    const step = { on_hold:'bill_hold', matched:'bill_approve', approved:'pay', partially_paid:'pay' }[b.status];
    if (step) add(step, b.id, { due:b.due_date, refs:b.lines.map(l => l.purchase_order), basis:`${b.total} ${b.paid ?? ''}`,
      detail:`Bill ${b.vendor_number} from ${from}, due ${b.due_date}.`,
      action:{ bill_hold:'Check its order and delivery in Ledger and Purchasing Manager.',
        bill_approve:'Check the match and approve the bill in Ledger.',
        pay:'Pay the bill in Ledger. The person who requested the purchase cannot approve its payment.' }[step] });
  }

  // Operations' own rules for what is left to pack, so both apps agree.
  const returns = reviewReturns(data, has);
  const outbound = dispatch(data, has, [], returns);
  for (const s of outbound) if (s.remaining > 0) {
    const waits = needs.filter(m => m.sources.includes(s.id) && ['open','requisitioned','ordered'].includes(m.status)).map(m => m.id);
    const sale = trace.at.DS.get(s.id);
    add('ship', s.id, { due:s.due, refs:sale.shipments ?? [], waits, basis:`${s.remaining} ${s.due}`,
      detail:`${units(s.remaining, s.item)} of ${s.qty} left to pack` +
        (customerName.has(sale.customer) ? ` for ${customerName.get(sale.customer)}.` : '.'),
      action:(s.returned > 0 ? 'Some units came back. Confirm the customer wants replacements and check Ledger for a credit first. ' : '') +
        'Check finished stock, then pack in Shipping & Receiving.' });
  }
  for (const s of rows('shipment')) {
    const signals = s.lines.map(l => l.demand_signal);
    if (s.status === 'packed') add('send', s.id, { due:earliest(signals.map(id => trace.at.DS.get(id)?.due_date)), refs:signals, basis:list(s),
      detail:`${list(s)} packed and waiting at the dock.`, action:'Hand it to the carrier and mark it shipped in Shipping & Receiving.' });
    if (s.kind === 'sale' && left(s) && s.shipped_date >= since) add('invoice', s.id, {
      due:addDays(s.shipped_date, limits.shipment_without_invoice_days), refs:signals, basis:list(s),
      detail:`${list(s)} shipped ${s.shipped_date}.`,
      action:'Post the customer invoice in Ledger under Invoices → Shipments, then confirm here. Ledger does not share customer invoices.' });
  }
  const pending = Map.groupBy(returns.rows.filter(r => r.kind === 'customer' && r.state === 'pending'), r => r.id);
  for (const [id, group] of pending) add('returned', id, { due:group[0].date, refs:group.flatMap(r => r.refs), basis:list({ lines:group }),
    detail:`${list({ lines:group })} came back on ${group[0].date}. Demand Desk has not counted it.`,
    action:'Record the return in Demand Desk and decide between a replacement and a refund.' });
  for (const a of arrivals) if (a.kind === 'customer_return' && a.arrived_date >= since) add('credit', a.id, {
    due:addDays(a.arrived_date, limits.shipment_without_invoice_days), refs:[a.shipment], basis:list(a),
    detail:`${list(a)} returned from ${a.shipment}.`,
    action:'Check the original invoice in Ledger. Credit it if the customer is owed one, then confirm here. Ledger does not share credits.' });

  // Records that disagree prove nothing, so they never finish a step.
  const unclear = new Set([...outbound.filter(s => s.remaining === null).map(s => 'ship:' + s.id),
    ...returns.rows.filter(r => ['review','unknown'].includes(r.state)).map(r => 'returned:' + r.id)]);

  const findings = (report?.findings ?? []).filter(f => !covered.has(f.code));
  const same = Map.groupBy(findings, f => 'finding:' + f.code + ':' + ([...f.refs].sort().join(',') || f.detail.split(' • ')[0]));
  for (const [key, group] of same) {
    const [f] = group, details = unique(group.map(g => g.detail));
    steps.push({ key, source:'finding', kind:f.code, title:f.title, detail:details.join(' '), action:f.action, app:'operations',
      duty:Object.hasOwn(duties, f.resolver) ? f.resolver : 'site_admin', due:null, severity:f.severity, confirm:false, seen:report.today,
      refs:unique(f.refs), sales:trace.sales(f.refs),
      // Ages change every day. They are not a reason to reopen a finding.
      basis:details.join(' ').replace(/\b\d+ days\b/g, 'days'), waits:[] });
  }

  // May an open task be marked finished because its step is no longer listed?
  function settled(task) {
    // An export can be filtered, so an order it leaves out proves nothing.
    if (task.kind === 'handoff') return !!exported?.has(task.refs[0]) && !unsent.has(exported.get(task.refs[0]).stage);
    if (task.source === 'step') {
      // A site can run without Shipping. Purchasing alone then settles a late delivery.
      const read = m => verified(m) || (task.kind === 'chase' && m === 'shipping' && feeds.shipping?.state === 'missing');
      return kinds[task.kind].reads.every(read) && !unclear.has(task.key) &&
        (task.kind !== 'bill' || has('ledger','vendor_invoice'));
    }
    const check = report?.checks.find(c => c.code === task.kind);
    return !!check && check.state !== 'unavailable' && report.today >= task.seen &&
      task.refs.every(id => report.feeds[ownerOf(id) ?? 'purchasing']?.state === 'verified');
  }
  return { steps, settled, sales:progress() };

  function progress() {
    const dispatched = new Map(outbound.map(s => [s.id, s]));
    return rows('demand_signal').filter(s => s.kind === 'sale' && s.status !== 'draft').map(s => {
      const parts = needs.filter(m => m.sources.includes(s.id) && m.status !== 'cancelled');
      const linked = type => rows(type).filter(r => r.lines.some(l => parts.some(m => m.id === l.mr)));
      const asked = linked('requisition').filter(r => !['withdrawn','rejected'].includes(r.status));
      const bought = linked('purchase_order').filter(o => !['cancelled','rejected'].includes(o.status));
      const forPart = (list, m, ok) => m.status === 'covered' || list.some(r => ok(r) && r.lines.some(l => l.mr === m.id));
      const count = test => ({ done:parts.filter(test).length, total:parts.length });
      const poIds = new Set(bought.map(o => o.id));
      const out = dispatched.get(s.id);
      const known = verified('purchasing');
      const docs = [...parts, ...asked, ...bought,
        ...arrivals.filter(a => poIds.has(a.purchase_order)), ...receipts.filter(r => poIds.has(r.purchase_order)),
        ...bills.filter(b => b.lines.some(l => poIds.has(l.purchase_order))),
        ...rows('shipment').filter(x => x.lines.some(l => l.demand_signal === s.id)),
        ...arrivals.filter(a => a.kind === 'customer_return' && trace.sales([a.id]).includes(s.id))];
      return { id:s.id, item:s.item, label:s.description || s.item, qty:s.qty, due:s.due_date, status:s.status,
        reference:s.order_reference ?? null, customer:customerName.get(s.customer) ?? null,
        stages:{
          requested:known ? count(m => forPart([...asked, ...bought], m, () => true)) : null,
          ordered:known ? count(m => forPart(bought, m, o => active.has(o.status) || arrivedAll.has(o.status))) : null,
          received:known ? count(m => forPart(bought, m, o => arrivedAll.has(o.status))) : null,
          shipped:s.status === 'fulfilled' ? { done:s.qty, total:s.qty }
            : out && Number.isSafeInteger(out.shipped) && Number.isSafeInteger(out.returned ?? 0)
              ? { done:Math.min(s.qty, Math.max(0, out.shipped - (out.returned ?? 0), s.fulfilled_qty ?? 0)), total:s.qty } : null
        },
        documents:docs.map(d => ({ id:d.id, status:d.status, app:ownerOf(d.id),
          what:d.item ? units(d.qty, d.item) : list(d.lines.some(l => l.item !== undefined) ? d : { lines:d.lines.map(l => ({ qty:l.qty, item:l.description })) }) })) };
    }).sort((a,b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
  }
}
