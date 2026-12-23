// Work out who has to do what next from the records the other apps publish.
// Nothing is stored here. Each step has a key that stays the same for as long
// as the same record needs the same action, so the board can follow it.
import rules from '../docs/alignment/reconciliation.json' with { type:'json' };
import ids from '../docs/alignment/ids.json' with { type:'json' };
import ownership from '../docs/alignment/ownership.json' with { type:'json' };
import { planDispatch } from '../src/dispatch.mjs';
import { reviewReturns } from '../src/returns.mjs';
import { after as addDays, payables } from './payables.mjs';

const limits = rules.defaults;
export const duties = {
  planner:'Planner', requester:'Sales / requester', buyer:'Buyer', purchase_approver:'Purchase approver', receiver:'Receiver',
  shipper:'Shipper', payables_clerk:'Payables clerk', payment_approver:'Payment approver', site_admin:'Site admin'
};

// `reads` lists the feeds that prove a step is needed or finished. While one is
// missing or damaged the step stays on the board. `confirm` marks steps whose
// result no app publishes, so a person has to say they are done.
export const kinds = {
  request:      { duty:'buyer', app:'purchasing', page:'Demand', reads:['desk','purchasing'], title:'Request parts' },
  review:       { duty:'purchase_approver', app:'purchasing', page:'Approvals', reads:['purchasing'], title:'Review purchase request' },
  order:        { duty:'buyer', app:'purchasing', page:'Requisitions', reads:['purchasing'], title:'Create purchase order' },
  submit:       { duty:'buyer', app:'purchasing', page:'Purchase orders', reads:['purchasing'], title:'Submit draft order' },
  approve:      { duty:'purchase_approver', app:'purchasing', page:'Approvals', reads:['purchasing'], title:'Review purchase order' },
  issue:        { duty:'buyer', app:'purchasing', page:'Purchase orders', reads:['purchasing'], title:'Check order approval and issue status' },
  chase:        { duty:'buyer', app:'purchasing', page:'Purchase orders', reads:['purchasing','shipping'], title:'Chase late delivery' },
  receive:      { duty:'receiver', app:'purchasing', page:'Receiving', reads:['purchasing','shipping'], title:'Match a dock arrival' },
  bill:         { duty:'payables_clerk', app:'ledger', reads:['purchasing','ledger'], title:'Check for a missing bill link' },
  bill_hold:    { duty:'payables_clerk', app:'ledger', reads:['ledger'], title:'Resolve bill on hold' },
  bill_approve: { duty:'payment_approver', app:'ledger', reads:['ledger'], title:'Review the vendor bill match' },
  pay:          { duty:'payment_approver', app:'ledger', reads:['ledger'], title:'Verify the vendor bill balance' },
  ship:         { duty:'shipper', app:'shipping', reads:['desk','shipping'], title:'Pack and ship sale' },
  send:         { duty:'shipper', app:'shipping', reads:['shipping'], title:'Send packed shipment' },
  invoice:      { duty:'payables_clerk', app:'ledger', reads:['shipping'], confirm:true, title:'Verify customer billing' },
  returned:     { duty:'planner', app:'desk', reads:['desk','shipping'], title:'Review customer return' },
  credit:       { duty:'payables_clerk', app:'ledger', reads:['shipping','desk'], confirm:true, title:'Check the customer credit decision' }
};
// Operations reports these three as findings. They are already steps here, with
// the same time limits, so they would only appear twice.
const covered = new Set(['R02','R05','R15']);
// A verified manifest can still be missing a previously published record type.
const requiredTypes = {
  request:['material_requirement'], review:['requisition'], order:['requisition'],
  submit:['purchase_order'], approve:['purchase_order'], issue:['purchase_order'], chase:['purchase_order'],
  receive:['arrival','receipt'], bill:['receipt','vendor_invoice'], bill_hold:['vendor_invoice'],
  bill_approve:['vendor_invoice'], pay:['vendor_invoice'], ship:['demand_signal','shipment'],
  send:['shipment'], invoice:['shipment'], returned:['arrival','shipment','demand_signal'],
  credit:['arrival','shipment','demand_signal']
};

const active = new Set(['issued','in_transit','partially_received']);
const arrivedAll = new Set(['received','closed_short']);
const left = s => ['shipped','delivered'].includes(s.status);
const unique = list => [...new Set(list.filter(Boolean))];
const units = (n, item) => `${n} × ${item || 'unlisted item'}`;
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

export function readWork(snapshot, report, { today, since, live = report }) {
  const { feeds } = snapshot;
  const verified = m => feeds[m]?.state === 'verified';
  const has = (m, type) => verified(m) && feeds[m].types.includes(type);
  const data = latest(snapshot.events.filter(e => has(e.module, e.type)));
  const rows = type => data[type] ?? [];
  const trace = tracer(data);
  const vendorName = new Map(rows('vendor').map(v => [v.id, v.name]));
  const customerName = new Map(rows('customer').map(c => [c.id, c.name]));
  const steps = [], unclear = new Set();
  const findings = (report?.findings ?? []).filter(f => !covered.has(f.code));
  // Saved summaries may predate newer checks. Keep their finding history
  // separate, but respect holds found in the current verified records too.
  const holds = live === report ? findings : [...findings, ...(live?.findings ?? []).filter(f => !covered.has(f.code))];

  // `basis` is what the step depends on. A step somebody closed by hand comes
  // back only when it changes.
  function add(kind, id, { detail, action, due = null, refs = [], basis = '', waits = [], severity = 'medium', title = kinds[kind].title }) {
    const { duty, app, confirm } = kinds[kind];
    const all = unique([id, ...refs]);
    steps.push({ key:kind + ':' + id, source:'step', kind, title, detail, action, app, duty, due, severity,
      confirm:!!confirm, refs:all, sales:trace.sales(all), basis:String(basis), waits });
  }

  const requests = rows('requisition'), orders = rows('purchase_order'), needs = rows('material_requirement');
  const receipts = rows('receipt').filter(r => r.status === 'posted');
  const arrivals = rows('arrival').filter(a => a.status === 'recorded');
  const release = r => earliest(r.lines.map(l => trace.at.MR.get(l.mr)?.release_date));

  if (verified('desk') && verified('purchasing')) {
    const asked = new Set([...requests.filter(r => !['withdrawn','rejected'].includes(r.status)),
      ...orders.filter(o => !['rejected','cancelled'].includes(o.status))].flatMap(r => r.lines.map(l => l.mr)));
    for (const r of needs) if (r.status === 'open' && r.qty > 0 && !asked.has(r.id)) {
      add('request', r.id, { detail:`${units(r.qty, r.item)} needed by ${r.need_date}. No request or order link is visible.`,
        action:'Check stock and existing orders in Purchasing Manager before requesting parts.', due:r.release_date, refs:r.sources, basis:r.qty });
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
  // One partial delivery does not cover the rest of the line. Count each
  // unposted unit once, alongside the order's cumulative received quantity.
  const lineKey = (order, line, item) => JSON.stringify([order, line, item]);
  const dock = new Map();
  for (const a of unposted) for (const l of a.lines) {
    const key = lineKey(a.purchase_order, l.po_line, l.item);
    dock.set(key, (dock.get(key) ?? 0n) + BigInt(l.qty));
  }
  const mismatched = new Set(holds.filter(f => f.code === 'R16').flatMap(f => f.refs));
  for (const o of orders) {
    const from = vendorName.get(o.vendor) ?? o.vendor;
    const more = { refs:[o.requisition, ...o.lines.map(l => l.mr)], basis:list(o) };
    if (o.status === 'draft') add('submit', o.id, { ...more, due:release(o), detail:`${list(o)} from ${from}.`,
      action:'Finish the draft and submit it for approval in Purchasing Manager.' });
    // Legacy keys route the first review and the buyer's follow-up. Pending
    // covers both an incomplete review and a fully approved, unissued order.
    if (o.status === 'pending_approval') {
      const reviews = o.approvers.length;
      add(reviews ? 'issue' : 'approve', o.id, { ...more, due:release(o), basis:more.basis + ' ' + reviews,
        detail:`${list(o)} from ${from}. Purchasing shows ${reviews} ${reviews === 1 ? 'review' : 'reviews'}. Final approval is unconfirmed.`,
        action:'Check the required approvals and current order status in Purchasing Manager before any issue or vendor contact.' });
    }
    if (!active.has(o.status) || o.due_date >= today || !(verified('shipping') || feeds.shipping?.state === 'missing')) continue;
    if (mismatched.has(o.id)) {
      unclear.add('chase:' + o.id);
      continue;
    }
    const short = o.lines.map(l => ({ item:l.item, qty:BigInt(l.qty) - BigInt(l.received_qty) -
      (dock.get(lineKey(o.id, l.line, l.item)) ?? 0n) })).filter(l => l.qty > 0n);
    if (short.length) add('chase', o.id, { ...more, due:o.due_date, severity:'high', basis:o.due_date + ' ' + list({ lines:short }),
      detail:has('shipping','arrival') ? `${list({ lines:short })} still to come from ${from}.`
        : `${list({ lines:short })} outstanding in Purchasing. Dock arrivals are unknown.`,
      action:'Check dock arrivals and manual receipts before following up with the vendor on outstanding quantities.' });
  }

  if (has('purchasing','receipt')) for (const a of unposted) {
    add('receive', a.id, { due:addDays(a.arrived_date, limits.arrival_without_receipt_days), refs:[a.purchase_order], basis:list(a),
      detail:`${list(a)} arrived ${a.arrived_date} for ${a.purchase_order}.`,
      action:'Check manual matches, damage and existing receipts in Purchasing Manager before posting this arrival.' });
  }

  // Evaluate the current records even when an older saved summary predates
  // OPS05. A conflicting packed line holds the whole pickup for review.
  const returns = reviewReturns(data, has);
  const { rows:outbound, issues } = planDispatch(data, has, holds, returns);
  const blocked = new Set(holds.filter(f => ['OPS05','R18'].includes(f.code)).flatMap(f => f.refs));
  const pickup = findings.filter(f => f.code === 'OPS05');
  for (const issue of issues) {
    for (const id of issue.refs) blocked.add(id);
    if (!report || pickup.some(f => f.detail === issue.detail && issue.refs.every(id => f.refs.includes(id)))) continue;
    findings.push({ ...issue, code:'OPS05', title:'Review packed goods before pickup', resolver:'shipper',
      severity:'high', action:'Compare the sale, quantities and destination in Demand Desk and Shipping before pickup.' });
  }
  // A cancelled sale can disappear from the outbound list while a conflicting
  // pack for it is still at the dock.
  for (const id of blocked) if (id.startsWith('DS-')) unclear.add('ship:' + id);
  const cancelled = new Set(holds.filter(f => ['OPS01','OPS03'].includes(f.code)).flatMap(f => f.refs));
  for (const s of outbound) {
    if (s.remaining === null || blocked.has(s.id)) {
      unclear.add('ship:' + s.id);
      continue;
    }
    if (!s.remaining) continue;
    const waits = needs.filter(m => m.sources.includes(s.id) && ['open','requisitioned','ordered'].includes(m.status)).map(m => m.id);
    const sale = trace.at.DS.get(s.id);
    const review = cancelled.has(s.id) || returns.bySale.has(s.id);
    add('ship', s.id, { due:s.due, refs:s.refs, waits, basis:`${s.remaining} ${s.due}`,
      title:review ? 'Review the fulfillment decision' : kinds.ship.title,
      detail:`${units(s.remaining, s.item)} of ${s.qty} left to pack` +
        (customerName.has(sale.customer) ? ` for ${customerName.get(sale.customer)}.` : '.'),
      action:review
        ? 'Review cancellations, returns and the customer’s decision before packing any replacement.'
        : 'Check finished stock and any holds before packing in Shipping & Receiving.' });
  }
  for (const s of rows('shipment')) {
    const signals = s.lines.map(l => l.demand_signal);
    if (s.status === 'packed') {
      if (s.kind === 'sale' && (!has('desk','demand_signal') || blocked.has(s.id) ||
          signals.some(id => blocked.has(id) || unclear.has('ship:' + id)))) {
        unclear.add('send:' + s.id);
        continue;
      }
      add('send', s.id, { due:earliest(signals.map(id => trace.at.DS.get(id)?.due_date)), refs:signals, basis:list(s),
        detail:`${list(s)} packed and waiting at the dock.`,
        action:'Verify the order, destination and quantities in Shipping & Receiving before releasing the goods.' });
    }
    if (s.kind === 'sale' && left(s) && s.shipped_date >= since) add('invoice', s.id, {
      due:addDays(s.shipped_date, limits.shipment_without_invoice_days), refs:signals, basis:list(s),
      detail:`${list(s)} shipped ${s.shipped_date}.`,
      action:'Check the shipment, returns and existing invoices in Ledger, then confirm the review here. Customer invoices are private.' });
  }
  for (const r of returns.rows) if (['review','unknown'].includes(r.state)) {
    unclear.add('returned:' + r.id);
    unclear.add('credit:' + r.id);
  }
  const pending = Map.groupBy(returns.rows.filter(r => r.kind === 'customer' && r.state === 'pending' &&
    !unclear.has('returned:' + r.id)), r => r.id);
  for (const [id, group] of pending) add('returned', id, { due:group[0].date, refs:group.flatMap(r => r.refs), basis:list({ lines:group }),
    detail:`${list({ lines:group })} came back on ${group[0].date}. Demand Desk has not counted it.`,
    action:'Check the return and stock in Demand Desk. Confirm the customer’s decision before arranging a replacement.' });

  // Keep the board's durable keys and billing confirmations. The shared
  // payables rules already compare recorded allocations and remove duplicate
  // R06/R07/R08 reviews. R05 is represented by the receipt step at every age.
  const bills = rows('vendor_invoice').filter(b => !['draft','void'].includes(b.status));
  payables({ site:snapshot.site, findings:holds, returns:returns.rows, records:live?.records }, { rows }, { upstream:unique }, has, card => {
    const [type, id] = card.id.split(':');
    const more = { ...card, severity:card.priority };
    if (type === 'credit') {
      const a = trace.at.AV.get(id);
      if (a.arrived_date >= since) add('credit', id, { ...more, basis:list(a) });
    } else if (type === 'receipt-bill') {
      const evidence = card.evidence.map(e => e.label + ' ' + e.value + '.').join(' ');
      add('bill', id, { ...more, basis:evidence + ' ' + list(trace.at.GR.get(id)), detail:card.detail + ' ' + evidence });
    } else {
      const b = trace.at.VI.get(id);
      const kind = card.duty === 'payables_clerk' ? 'bill_hold' : b.status === 'matched' ? 'bill_approve' : 'pay';
      add(kind, id, { ...more, basis:JSON.stringify([card.evidence,card.refs,card.detail,b.due_date]) });
    }
  });

  const same = Map.groupBy(findings, f => 'finding:' + f.code + ':' + ([...f.refs].sort().join(',') || f.detail.split(' • ')[0]));
  for (const [key, group] of same) {
    const [f] = group, details = unique(group.map(g => g.detail));
    steps.push({ key, source:'finding', kind:f.code, title:f.title, detail:details.join(' '), action:f.action, app:'operations',
      duty:Object.hasOwn(duties, f.resolver) ? f.resolver : 'site_admin', due:null, severity:f.severity, confirm:false, seen:report?.today ?? today,
      refs:unique(f.refs), sales:trace.sales(f.refs),
      // Ages change every day. They are not a reason to reopen a finding.
      basis:details.join(' ').replace(/\b\d+ days\b/g, 'days'), waits:[] });
  }

  // May an open task be marked finished because its step is no longer listed?
  function settled(task) {
    if (task.source === 'step') {
      // A site can run without Shipping. Purchasing alone then settles a late delivery.
      const read = m => verified(m) || (task.kind === 'chase' && m === 'shipping' && feeds.shipping?.state === 'missing');
      if (task.refs?.some(id => id.startsWith('PAY-')) && !has('ledger','payment')) return false;
      return kinds[task.kind].reads.every(read) && !unclear.has(task.key) &&
        requiredTypes[task.kind].every(type => has(ownership.records[type].owner, type));
    }
    const evidence = report && task.kind === 'OPS05' ? live : report;
    const check = evidence?.checks?.find(c => c.code === task.kind);
    return !!check && check.state !== 'unavailable' && evidence.today >= task.seen &&
      task.refs.every(id => evidence.feeds[ownerOf(id) ?? 'purchasing']?.state === 'verified');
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
          what:d.item ? units(d.qty, d.item) : d.id.startsWith('VI-') ? 'Vendor bill' : list(d) })) };
    }).sort((a,b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
  }
}
