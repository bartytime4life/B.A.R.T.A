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
  count:        { duty:'purchase_approver', app:'purchasing', page:'Counts', reads:['purchasing'], title:'Review stock count' },
  chase:        { duty:'buyer', app:'purchasing', page:'Purchase orders', reads:['purchasing','shipping'], title:'Chase late delivery' },
  receive:      { duty:'receiver', app:'purchasing', page:'Receiving', reads:['purchasing','shipping'], title:'Match a dock arrival' },
  bill:         { duty:'payables_clerk', app:'ledger', reads:['purchasing','ledger'], title:'Check for a missing bill link' },
  bill_hold:    { duty:'payables_clerk', app:'ledger', reads:['ledger'], title:'Resolve bill on hold' },
  bill_approve: { duty:'payment_approver', app:'ledger', reads:['ledger'], title:'Review the vendor bill match' },
  pay:          { duty:'payment_approver', app:'ledger', reads:['ledger'], title:'Verify the vendor bill balance' },
  build:        { duty:'planner', app:'desk', reads:['desk'], title:'Build finished goods' },
  ship:         { duty:'shipper', app:'shipping', reads:['desk','shipping'], title:'Pack and ship sale' },
  send:         { duty:'shipper', app:'shipping', reads:['shipping'], title:'Send packed shipment' },
  invoice:      { duty:'payables_clerk', app:'ledger', reads:['shipping'], confirm:true, title:'Verify customer billing' },
  returned:     { duty:'planner', app:'desk', reads:['desk','shipping'], title:'Review customer return' },
  credit:       { duty:'payables_clerk', app:'ledger', reads:['shipping','desk'], confirm:true, title:'Check the customer credit decision' },
  damaged:      { duty:'buyer', app:'shipping', reads:['shipping'], confirm:true, title:'Decide what to do with damaged goods' }
};
// Operations reports these three as findings. They are already steps here, with
// the same time limits, so they would only appear twice.
const covered = new Set(['R02','R05','R15']);
// A verified manifest can still be missing a previously published record type.
const requiredTypes = {
  request:['material_requirement'], review:['requisition'], order:['requisition'],
  submit:['purchase_order'], approve:['purchase_order'], issue:['purchase_order'], count:['item'], chase:['purchase_order'],
  receive:['arrival','receipt'], bill:['receipt','vendor_invoice'], bill_hold:['vendor_invoice'],
  bill_approve:['vendor_invoice'], pay:['vendor_invoice'], build:['demand_signal'], ship:['demand_signal','shipment'],
  send:['shipment'], invoice:['shipment'], returned:['arrival','shipment','demand_signal'],
  credit:['arrival','shipment','demand_signal'], damaged:['arrival']
};
// Demand Desk plans many weeks ahead. Ask for parts this many days before the
// order has to go out, so that work nobody can use yet stays off the list.
// Builds appear this long before they should start, for the same reason.
const requestWindow = 14;

const active = new Set(['issued','in_transit','partially_received']);
const arrivedAll = new Set(['received','closed_short']);
const left = s => ['shipped','delivered'].includes(s.status);
const unique = list => [...new Set(list.filter(Boolean))];
const isoDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d).toJSON()?.slice(0,10) === d;
const units = (n, item) => `${n} × ${item || 'unlisted item'}`;
const earliest = days => days.filter(Boolean).sort()[0] ?? null;
const matches = (line, need) => need && line.mr === need.id && line.item === need.item;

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
    PO:index('purchase_order'), AV:index('arrival'), GR:index('receipt'), VI:index('vendor_invoice'),
    PAY:index('payment'), SH:index('shipment') };
  function up(id, seen = new Set()) {
    if (!id || seen.has(id)) return [];
    seen.add(id);
    const prefix = id.split('-')[0], r = at[prefix]?.get(id);
    if (!r) return [];
    if (prefix === 'DS') return r.kind === 'sale' ? [id] : [];
    const parents = prefix === 'MR' ? r.sources
      : [r.purchase_order, r.shipment, r.arrival, r.vendor_invoice, ...(r.lines ?? []).flatMap(l =>
        [matches(l, at.MR.get(l.mr)) && l.mr, l.demand_signal, l.purchase_order])];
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
  const published = type => has(ownership.records[type].owner, type) && rows(type).length > 0;
  const trace = tracer(data);
  const vendorName = new Map(rows('vendor').map(v => [v.id, v.name]));
  const customerName = new Map(rows('customer').map(c => [c.id, c.name]));
  const steps = [], unclear = new Set();
  const findings = (report?.findings ?? []).filter(f => !covered.has(f.code) && !(f.code === 'R17' && billing(f.refs[0])));
  // Saved summaries may predate newer checks. Keep their finding history
  // separate, but respect holds found in the current verified records too.
  const holds = live === report ? findings : [...findings, ...(live?.findings ?? []).filter(f => !covered.has(f.code))];

  // Ledger can say which shipments it has finished invoicing. The bundled check
  // decides whether that answer is recent enough to use.
  const current = live?.checks?.some(c => c.code === 'R17' && c.state !== 'unavailable');
  const invoiced = (current && snapshot.books?.shipments?.settled) || {};
  const uninvoiced = new Set((report?.findings ?? []).filter(f => f.code === 'R17').map(f => f.refs[0]));

  // `basis` is what the step depends on. A step somebody closed by hand comes
  // back only when it changes.
  function add(kind, id, { detail, action, due = null, refs = [], basis = '', waits = [], severity = 'medium', title = kinds[kind].title, early = false,
    confirm = kinds[kind].confirm }) {
    const { duty, app } = kinds[kind];
    const all = unique([id, ...refs]);
    steps.push({ key:kind + ':' + id, source:'step', kind, title, detail, action, app, duty, due, severity,
      confirm:!!confirm, refs:all, sales:trace.sales(all), basis:String(basis), waits, early });
  }

  const requests = rows('requisition'), orders = rows('purchase_order'), needs = rows('material_requirement');
  const receipts = rows('receipt').filter(r => r.status === 'posted');
  const arrivals = rows('arrival').filter(a => a.status === 'recorded');
  const linkedNeed = l => matches(l, trace.at.MR.get(l.mr));
  const release = r => earliest(r.lines.filter(linkedNeed).map(l => trace.at.MR.get(l.mr).release_date));
  // An order without a planned need still has a delivery date to work toward.
  const orderDue = o => release(o) ?? o.due_date;
  const requestCoverage = published('requisition') && published('purchase_order');
  const asked = new Set(), wrongItem = new Set();
  for (const r of [...requests, ...orders]) {
    if (['withdrawn','rejected','cancelled'].includes(r.status)) continue;
    for (const l of r.lines) if (l.mr) (linkedNeed(l) ? asked : wrongItem).add(l.mr);
  }

  if (verified('desk') && verified('purchasing')) {
    for (const r of needs) if (r.status === 'open' && r.qty > 0 && !asked.has(r.id)) {
      const conflict = wrongItem.has(r.id);
      const note = conflict ? 'A purchasing line names this requirement for a different item.'
        : requestCoverage ? 'No matching request or order link is visible.' : 'The request or order history is incomplete.';
      add('request', r.id, { title:conflict || !requestCoverage ? 'Review parts coverage' : kinds.request.title,
        detail:`${units(r.qty, r.item)} needed by ${r.need_date}. ${note}`,
        action:'Check the item, stock and existing orders in Purchasing Manager before requesting parts.',
        due:r.release_date, refs:r.sources, basis:[r.qty,r.item,conflict].join(' '),
        early:!conflict && r.release_date > addDays(today, requestWindow) });
    }
  }
  const list = r => r.lines.map(l => units(l.qty, l.item)).join(', ');
  for (const r of requests) {
    const more = { due:release(r), refs:r.lines.filter(linkedNeed).map(l => l.mr), basis:list(r) };
    const needed = r.approvals_required, given = r.approvers?.length ?? 0;
    const second = Number.isSafeInteger(needed) && given > 0 && given < needed;
    if (r.status === 'requested') add('review', r.id, { ...more, basis:more.basis + (second ? ' ' + given : ''),
      detail:list(r) + ' requested.' + (second ? ` It has ${given} of ${needed} approvals. A different person has to give the next one.` : ''),
      action:'Approve or reject the request in Purchasing Manager. The requester cannot approve it.' });
    if (['approved','sourcing'].includes(r.status)) add('order', r.id, { ...more, detail:list(r) + ' approved for purchase.',
      action:'Choose the vendor and create the order in Purchasing Manager.' });
  }

  const stocked = new Set(receipts.map(r => r.arrival).filter(Boolean));
  const manual = new Set(receipts.filter(r => !r.arrival).map(r => r.id));
  const unposted = arrivals.filter(a => a.kind === 'purchase' && !stocked.has(a.id) && !manual.has(a.receipt));
  // The order already includes posted units. Only offset its balance with
  // undamaged arrivals that can be distinguished from those receipts.
  const dock = new Map(), dockKnown = published('arrival') && published('receipt');
  function delivery(order, line, item) {
    const key = JSON.stringify([order, line, item]);
    if (!dock.has(key)) dock.set(key, { posted:0n, intact:0n, damaged:0n, unlinked:false });
    return dock.get(key);
  }
  const matchedReceipts = new Set(arrivals.filter(a => a.kind === 'purchase').map(a => a.receipt));
  for (const r of receipts) for (const l of r.lines) {
    const d = delivery(r.purchase_order, l.po_line, l.item);
    d.posted += BigInt(l.qty);
    if (!r.arrival && !matchedReceipts.has(r.id)) d.unlinked = true;
  }
  for (const a of unposted) for (const l of a.lines) {
    const d = delivery(a.purchase_order, l.po_line, l.item);
    d.intact += BigInt(l.qty) - BigInt(l.damaged_qty);
    d.damaged += BigInt(l.damaged_qty);
  }
  const mismatched = new Set(holds.filter(f => f.code === 'R16').flatMap(f => f.refs));
  for (const id of mismatched) if (id.startsWith('AV-')) unclear.add('receive:' + id);
  for (const o of orders) {
    const from = vendorName.get(o.vendor) ?? o.vendor;
    const more = { refs:[o.requisition, ...o.lines.filter(linkedNeed).map(l => l.mr)], basis:list(o) };
    if (o.status === 'draft') add('submit', o.id, { ...more, due:orderDue(o), detail:`${list(o)} from ${from}.`,
      action:'Finish the draft and submit it for approval in Purchasing Manager.' });
    // Pending covers both an incomplete review and an approved order that was
    // not issued. Purchasing says which one it is. Before it did, only the
    // number of reviews was known, and those records are still read.
    if (o.status === 'pending_approval') {
      const reviews = o.approvers.length, needed = o.approvals_required;
      const known = typeof o.approved === 'boolean' && Number.isSafeInteger(needed) && needed > 0;
      const what = `${list(o)} from ${from}.`, due = orderDue(o), basis = more.basis + ' ' + reviews;
      if (known && o.approved) add('issue', o.id, { ...more, due, basis:basis + ' approved', title:'Issue approved order',
        detail:what + ' Approved, but not issued to the vendor yet.', action:'Issue the order in Purchasing Manager and send it to the vendor.' });
      else if (known) add('approve', o.id, { ...more, due, basis, title:reviews ? 'Give the next approval' : kinds.approve.title,
        detail:`${what} It has ${reviews} of ${needed} ${needed === 1 ? 'approval' : 'approvals'}.` + (reviews ? ' A different person has to give the next one.' : ''),
        action:'Approve or reject the order in Purchasing Manager. The person who submitted it cannot approve it.' });
      else add(reviews ? 'issue' : 'approve', o.id, { ...more, due, basis,
        detail:`${what} Purchasing shows ${reviews} ${reviews === 1 ? 'review' : 'reviews'}. Final approval is unconfirmed.`,
        action:'Check the required approvals and current order status in Purchasing Manager before any issue or vendor contact.' });
    }
    if (!active.has(o.status) || o.due_date >= today || !(verified('shipping') || feeds.shipping?.state === 'missing')) continue;
    if (mismatched.has(o.id)) {
      unclear.add('chase:' + o.id);
      continue;
    }
    const short = o.lines.map(l => {
      const d = delivery(o.id, l.line, l.item);
      const known = dockKnown && !d.unlinked && d.posted === BigInt(l.received_qty);
      const qty = BigInt(l.qty) - BigInt(l.received_qty) - (known ? d.intact : 0n);
      return { item:l.item, qty, known, damaged:d.damaged };
    }).filter(l => l.qty > 0n);
    if (!short.length) continue;
    const balance = list({ lines:short });
    const incomplete = short.some(l => !l.known), damage = short.some(l => l.damaged > 0n);
    const note = incomplete ? 'Receipt or dock coverage is incomplete. The unverified lines show the Purchasing balance.'
      : damage ? 'The dock reported damage. Verify accepted quantities and any replacements.' : '';
    add('chase', o.id, { ...more, due:o.due_date, severity:'high', basis:[o.due_date,balance,incomplete,damage].join(' '),
      title:note ? 'Review the delivery balance' : kinds.chase.title,
      detail:note ? `${balance} for review. ${note}` : `${balance} still to come from ${from}.`,
      action:'Check dock arrivals and manual receipts before following up with the vendor on outstanding quantities.' });
  }

  // Purchasing names a waiting count on each item whose quantity differs.
  const counts = new Map();
  for (const x of rows('item')) if (x.status === 'active' && Array.isArray(x.counts_to_approve)) {
    for (const id of x.counts_to_approve) if (typeof id === 'string' && /^CNT-\d{1,9}$/.test(id)) counts.set(id, [...counts.get(id) ?? [], x.id]);
  }
  for (const [id, items] of counts) add('count', id, { basis:items.sort().join(' '),
    detail:`The count differs from the records for ${items.slice(0, 5).join(', ')}${items.length > 5 ? ` and ${items.length - 5} more` : ''}. Stock stays as it was until someone decides.`,
    action:'Approve or reject the count in Purchasing Manager. The person who counted cannot approve it.' });

  if (published('receipt')) for (const a of unposted) {
    const damaged = a.lines.filter(l => l.damaged_qty).map(l => units(l.damaged_qty, l.item)).join(', ');
    add('receive', a.id, { due:addDays(a.arrived_date, limits.arrival_without_receipt_days), refs:[a.purchase_order], basis:list(a) + damaged,
      detail:`${list(a)} arrived ${a.arrived_date} for ${a.purchase_order}.` + (damaged ? ` The dock reported damage to ${damaged}.` : ''),
      action:'Check manual matches, damage and existing receipts in Purchasing Manager before posting this arrival.' });
  }

  // A receipt settles the good units. Somebody still has to return, claim or
  // write off the rest. Units on their way back to the vendor are settled.
  for (const a of arrivals) if (a.kind === 'purchase' && a.arrived_date >= since) {
    const back = rows('shipment').filter(s => s.kind === 'vendor_return' && s.arrival === a.id && s.status !== 'cancelled').flatMap(s => s.lines);
    const lines = a.lines.filter(l => l.damaged_qty).map(l => ({ item:l.item, damaged:l.damaged_qty,
      qty:BigInt(l.damaged_qty) - back.filter(b => b.po_line === l.po_line && b.item === l.item).reduce((n, b) => n + BigInt(b.qty), 0n) }));
    const waiting = lines.filter(l => l.qty > 0n);
    // The basis holds what arrived damaged, so a partial return does not undo a decision.
    if (waiting.length) add('damaged', a.id, { refs:[a.purchase_order], basis:lines.map(l => units(l.damaged, l.item)).join(', '),
      detail:`${list({ lines:waiting })} arrived damaged on ${a.arrived_date} for ${a.purchase_order}, with no return to the vendor recorded.`,
      action:'Agree with the vendor on a return, credit or replacement. Record a return in Shipping & Receiving. If the goods stay, write down the decision here.' });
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
  // Demand Desk lists what is left to build for each sale and forecast. Units
  // without dates did not fit in its plan, so nobody would start them.
  const building = new Map();
  for (const s of rows('demand_signal')) {
    if (!['draft','confirmed'].includes(s.status) || !Array.isArray(s.builds)) continue;
    const runs = s.builds.filter(b => Number.isSafeInteger(b?.qty) && b.qty > 0 &&
      [b.start_date, b.finish_date].every(d => d === null || isoDate(d)));
    if (runs.length !== s.builds.length || !runs.length) { if (s.builds.length) unclear.add('build:' + s.id); continue; }
    const total = runs.reduce((n, b) => n + BigInt(b.qty), 0n), start = earliest(runs.map(b => b.start_date));
    const homeless = runs.filter(b => !b.start_date).reduce((n, b) => n + BigInt(b.qty), 0n);
    building.set(s.id, total);
    // A forecast without room in the plan is not a promise to anybody.
    if (homeless && s.kind !== 'sale' && !start) { unclear.add('build:' + s.id); continue; }
    const finish = runs.map(b => b.finish_date).filter(Boolean).sort().at(-1);
    const overdue = homeless > 0n && s.kind === 'sale' || !!finish && finish > s.due_date && s.kind === 'sale';
    add('build', s.id, { due:start ?? s.due_date, severity:overdue ? 'high' : 'medium',
      title:homeless && s.kind === 'sale' ? 'Find room in the production plan' : kinds.build.title,
      basis:runs.map(b => [b.qty, b.start_date, b.finish_date].join(' ')).join(', '),
      waits:needs.filter(m => m.sources.includes(s.id) && ['open','requisitioned','ordered'].includes(m.status)).map(m => m.id),
      detail:`${units(total, s.item)} left to build for ${s.kind === 'sale' ? 'a sale' : 'the forecast'} due ${s.due_date}.` +
        (finish ? ` The plan has them ready in the week of ${finish}.` : '') +
        (homeless && s.kind === 'sale' ? ` ${homeless} of them ${homeless === 1n ? 'has' : 'have'} no place in the plan.` : ''),
      action:homeless && s.kind === 'sale' ? 'Check capacity, parts and any engineering hold in Demand Desk, then agree on a new date with Sales if it cannot be done.'
        : 'Build the units, then record the build in Demand Desk under Inventory. The task finishes when the stock covers the demand.',
      early:!(homeless && s.kind === 'sale') && !!start && start > addDays(today, requestWindow) });
  }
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
        (customerName.has(sale.customer) ? ` for ${customerName.get(sale.customer)}.` : '.') +
        (building.has(s.id) ? ` ${building.get(s.id)} still to be built.` : ''),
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
    if (!billing(s.id)) continue;
    const late = uninvoiced.has(s.id), more = {
      due:addDays(s.shipped_date, limits.shipment_without_invoice_days), refs:signals };
    if (late || invoiced[s.id] === false) add('invoice', s.id, { ...more, title:'Invoice the shipment', confirm:false,
      // Once it is late, Ledger outweighs an earlier decision to close this.
      severity:late ? 'high' : 'medium', basis:list(s) + (late ? ' not invoiced' : ''),
      detail:`${list(s)} shipped ${s.shipped_date}. Ledger still has units on it to invoice.`,
      action:'In Ledger, open Invoices, then Shipments. Invoice what is left, or close the shipment there with a reason.' });
    else if (invoiced[s.id] !== true) add('invoice', s.id, { ...more, basis:list(s),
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

  // Billing has a step of its own for every sale shipped since Workflow began.
  function billing(id) {
    const s = trace.at.SH.get(id);
    return s?.kind === 'sale' && left(s) && s.shipped_date >= since;
  }

  // May an open task be marked finished because its step is no longer listed?
  function settled(task) {
    if (task.source === 'step') {
      // Losing an entire record in an otherwise verified stream is not a
      // status change. Keep its work pending until the owner republishes it.
      const id = task.refs?.[0] ?? task.key.slice(task.kind.length + 1);
      // A count has no record of its own. Its items stop naming it once it is decided.
      if (task.kind === 'count') return published('item');
      const record = trace.at[id.split('-')[0]]?.get(id);
      if (!record) return false;
      // A direct decision from the owning app can end the task even if
      // unrelated streams have gone quiet.
      if (task.kind === 'request' && ['cancelled','covered'].includes(record.status)) return true;
      if (task.kind === 'chase' && (record.due_date >= today ||
          arrivedAll.has(record.status) || record.status === 'cancelled')) return true;
      if (task.kind === 'request' && !requestCoverage && !asked.has(id)) return false;
      if (task.kind === 'chase' && (!published('receipt') ||
          (verified('shipping') && !published('arrival')))) return false;
      // A site can run without Shipping. Purchasing alone then settles a late delivery.
      const read = m => verified(m) || (task.kind === 'chase' && m === 'shipping' && feeds.shipping?.state === 'missing');
      if (task.refs?.some(id => id.startsWith('PAY-')) && !published('payment')) return false;
      return kinds[task.kind].reads.every(read) && !unclear.has(task.key) &&
        requiredTypes[task.kind].every(published);
    }
    // Ledger leaves out a shipment that somebody has to look at first.
    if (task.kind === 'R17' && snapshot.books?.shipments) {
      const s = trace.at.SH.get(task.refs[0]);
      if (!s || (left(s) && invoiced[s.id] === undefined)) return false;
    }
    const evidence = report && task.kind === 'OPS05' ? live : report;
    const check = evidence?.checks?.find(c => c.code === task.kind);
    return !!check && check.state !== 'unavailable' && evidence.today >= task.seen &&
      task.refs.every(id => evidence.feeds[ownerOf(id) ?? 'purchasing']?.state === 'verified');
  }
  return { steps, settled, sales:progress() };

  function progress() {
    const dispatched = new Map(outbound.map(s => [s.id, s]));
    const payments = rows('payment').filter(p => ['recorded','reconciled'].includes(p.status));
    return rows('demand_signal').filter(s => s.kind === 'sale' && s.status !== 'draft').map(s => {
      const parts = needs.filter(m => m.sources.includes(s.id) && m.status !== 'cancelled');
      const linked = type => rows(type).filter(r => r.lines.some(l => parts.some(m => matches(l, m))));
      const asked = linked('requisition').filter(r => !['withdrawn','rejected'].includes(r.status));
      const bought = linked('purchase_order').filter(o => !['cancelled','rejected'].includes(o.status));
      const forPart = (list, m, ok) => list.some(r => ok(r) && r.lines.some(l => matches(l, m)));
      const count = test => ({ done:parts.filter(test).length, total:parts.length });
      // An order can supply several sales. Follow the actual PO line, including
      // its item or requirement where published, before attaching a document.
      const purchaseLines = new Map();
      let receiptsAgree = true;
      for (const o of bought) for (const l of o.lines) {
        if (!parts.some(m => matches(l, m))) continue;
        purchaseLines.set(o.id + ':' + l.line, l);
        if (delivery(o.id, l.line, l.item).posted !== BigInt(l.received_qty)) receiptsAgree = false;
      }
      const onOrder = r => r.lines.some(l => {
        const line = purchaseLines.get((l.purchase_order ?? r.purchase_order) + ':' + l.po_line);
        return line && (!l.item || l.item === line.item) && (!l.mr || l.mr === line.mr);
      });
      const invoices = bills.filter(onOrder);
      const invoiceIds = new Set(invoices.map(b => b.id));
      const out = dispatched.get(s.id);
      const known = published('material_requirement') && published('purchase_order');
      // A new site may have requested every part before its first PO exists.
      // Missing history can hide an additional request, never undo a verified one.
      const requested = count(m => forPart([...asked, ...bought], m, () => true));
      const allRequested = requested.total > 0 && requested.done === requested.total;
      const docs = [...parts, ...asked, ...bought,
        ...arrivals.filter(a => a.kind === 'purchase' && onOrder(a)), ...receipts.filter(onOrder),
        ...invoices, ...payments.filter(p => invoiceIds.has(p.vendor_invoice)),
        ...rows('shipment').filter(x => x.lines.some(l => l.demand_signal === s.id)),
        ...arrivals.filter(a => a.kind === 'customer_return' && trace.sales([a.id]).includes(s.id))];
      return { id:s.id, item:s.item, label:s.description || s.item, qty:s.qty, due:s.due_date, status:s.status,
        reference:s.order_reference ?? null, customer:customerName.get(s.customer) ?? null,
        stages:{
          requested:allRequested || (known && published('requisition')) ? requested : null,
          ordered:known ? count(m => forPart(bought, m, o => active.has(o.status) || arrivedAll.has(o.status))) : null,
          received:known && published('receipt') && receiptsAgree ? count(m => forPart(bought, m, o => o.status === 'received')) : null,
          shipped:s.status === 'fulfilled' ? { done:s.qty, total:s.qty }
            : out && Number.isSafeInteger(out.shipped) && Number.isSafeInteger(out.returned ?? 0)
              ? { done:Math.min(s.qty, Math.max(0, out.shipped - (out.returned ?? 0), s.fulfilled_qty ?? 0)), total:s.qty } : null
        },
        documents:docs.map(d => ({ id:d.id, status:d.status, app:ownerOf(d.id),
          what:d.item ? units(d.qty, d.item) : d.id.startsWith('VI-') ? 'Vendor bill'
            : d.id.startsWith('PAY-') ? 'Vendor payment' : list(d) })) };
    }).sort((a,b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
  }
}
