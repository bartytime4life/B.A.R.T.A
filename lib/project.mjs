// The Operations reader validates whole feeds. Use the report from that same
// snapshot for reconciliation and quantities; the raw events stay on the host.
import { createHash } from 'node:crypto';
import { after, payables } from './payables.mjs';

const names = { desk: 'Demand Desk', purchasing: 'Purchasing', shipping: 'Shipping', ledger: 'Ledger' };
const resolver = {
  buyer: 'purchasing', planner: 'desk', receiver: 'shipping', shipper: 'shipping',
  payables_clerk: 'ledger', payment_approver: 'ledger', site_admin: 'operations'
};
const documentId = /^(?:DS|MR|PR|PO|GR|VI|PAY|AV|SH|JE|BUD)-\d{4,9}$/;
const salesId = /^SO-\d{4,9}-[a-f0-9]{8}$/;
const ids = values => [...new Set(values.filter(id => typeof id === 'string' && (documentId.test(id) || salesId.test(id))))];
const quantity = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
const facts = values => Object.entries(values).map(([label, value]) => ({ label, value: String(value ?? 'Unknown') }));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function index(events, has) {
  const latest = new Map();
  for (const event of events) {
    if (!has(event.module, event.type)) continue;
    const key = event.type + ':' + event.id;
    if (!latest.has(key) || latest.get(key).rev < event.rev) latest.set(key, event);
  }
  const rows = type => [...latest.values()].filter(e => e.type === type).map(e => e.record);
  const needs = new Map(rows('material_requirement').map(r => [r.id, r]));
  const references = new Map(), sales = new Map();
  for (const sale of rows('demand_signal')) {
    if (sale.kind !== 'sale') continue;
    sales.set(sale.id, sale);
    const ref = sale.order_reference;
    if (typeof ref === 'string' && salesId.test(ref)) references.set(sale.id, ref);
  }
  return { rows, needs, sales, references };
}

// Keep the graph directional. A shared requirement may link two sales, but
// following it must never pull the other sale's shipments into this one.
function lineage(source, orderLines) {
  const { rows, needs, references } = source;
  const bySignal = new Map(), byNeed = new Map(), byPO = new Map();
  const covered = new Set();
  for (const need of needs.values()) {
    byNeed.set(need.id, [need.id]);
    for (const id of new Set(need.sources)) {
      if (!bySignal.has(id)) bySignal.set(id, []);
      bySignal.get(id).push(need.id);
    }
  }
  for (const request of rows('requisition')) {
    if (['withdrawn', 'rejected'].includes(request.status)) continue;
    for (const line of request.lines) {
      if (needs.has(line.mr) && needs.get(line.mr).item === line.item) {
        byNeed.get(line.mr).push(request.id);
        covered.add(line.mr);
      }
    }
  }
  for (const line of orderLines) {
    // A PO reference alone cannot identify one of several lines.
    byPO.set(line.po, byPO.has(line.po) ? null : line);
    const matches = needs.has(line.mr) && line.item === needs.get(line.mr).item;
    if (!matches || ['rejected', 'cancelled'].includes(line.status)) continue;
    covered.add(line.mr);
    const docs = line.refs.filter(id => id !== line.item && /^(?:PR|GR|AV|VI|PAY|SH)-/.test(id));
    byNeed.get(line.mr).push(line.po, ...(line.mismatch ? [] : docs));
  }
  function upstream(refs) {
    const requirementIds = refs.map(id => {
      const line = byPO.get(id);
      return line && needs.get(line.mr)?.item === line.item ? line.mr : id;
    }).filter(id => needs.has(id));
    const signals = requirementIds.flatMap(id => needs.get(id).sources);
    return ids([...refs, ...requirementIds, ...signals, ...[...refs, ...signals].map(id => references.get(id))]);
  }
  function purchasingFor(signal) {
    return (bySignal.get(signal) ?? []).flatMap(id => byNeed.get(id));
  }
  return { covered, byPO, upstream, purchasingFor };
}

function findingsFor(report, source, links, add) {
  const flagged = new Set();
  const deadlines = new Map([
    ...source.rows('receipt').map(r => [r.id, after(r.received_date, 10)]),
    ...source.rows('arrival').map(r => [r.id, after(r.arrived_date, 2)])
  ]);
  for (const f of report.findings ?? []) {
    if (f.code === 'R11') continue; // One task per damaged or missing feed below.
    const [first] = f.refs;
    if (['R02', 'R03', 'R15', 'R18'].includes(f.code)) flagged.add(first);
    if (['OPS01', 'OPS02', 'OPS03', 'OPS05'].includes(f.code)) {
      for (const id of f.refs) flagged.add(id);
    }
    const need = source.needs.get(first);
    const app = ['R04', 'R15'].includes(f.code) ? 'purchasing' : resolver[f.resolver] ?? 'operations';
    let detail = f.detail;
    // Neither a calendar tick nor a changed human-readable age is new evidence.
    if (f.code === 'R05') detail = detail.replace(/ is \d+ days? old\./, ' is posted.');
    if (f.code === 'R15') detail = first + ' has no published link to a posted receipt.';
    // Catalog and unit diagnostics can interpolate arbitrary producer extensions.
    if (['R09', 'R10'].includes(f.code)) detail = 'Review the affected record and catalog in Operations.';
    const raw = ['R01', 'R02', 'R09', 'R10'].includes(f.code) ? [first] : f.refs;
    const line = f.code === 'R07' && links.byPO.get(first);
    const match = line && !line.mismatch && f.refs.every(id => line.refs.includes(id));
    const related = match ? line.refs.filter(id => id !== line.item && /^(AV|GR|PR)-/.test(id)) : [];
    const refs = links.upstream([...raw, ...related]);
    // Operations emits R04/R07 once per order line. Preserve its assignment
    // across quantity or price revisions without collapsing different lines.
    const lineRef = ['R04', 'R07'].includes(f.code) && /^(PO-\d{4,9}) line (\d+)\b/.exec(f.detail);
    const key = lineRef && lineRef[1] === first ? first + ':' + lineRef[2]
      : ['R02', 'R03', 'R05', 'R15', 'R18', 'OPS01', 'OPS03'].includes(f.code)
        ? first : f.key ?? hash([f.refs, f.title, f.detail]);
    add({ id: 'finding:' + f.code + ':' + key, app, duty:f.resolver, priority: f.severity,
      title: f.title, detail, action: f.action, refs,
      due: f.code === 'R02' ? need?.release_date : f.code === 'R03' ? need?.need_date
        : ['R05', 'R15'].includes(f.code) ? deadlines.get(first) : null,
      evidence: facts({ 'Operations check': f.code, ...(need && { Item: need.item, 'Total need': need.qty }),
        ...(match && { Ordered: line.qty, 'At dock': line.dock, Received: line.received, Billed: line.billed }) }) });
  }
  return flagged;
}

function materials(report, source, links, flagged, has, add) {
  for (const r of source.needs.values()) {
    if (r.status !== 'open' || !r.qty || flagged.has(r.id) || links.covered.has(r.id)) continue;
    const ready = has('purchasing', 'requisition') && has('purchasing', 'purchase_order');
    add({ id: 'need:' + r.id, app: ready ? 'purchasing' : 'desk',
      title: 'Review supply for ' + r.item, due: r.release_date,
      priority: r.release_date <= report.today ? 'high' : 'medium',
      detail: r.id + ' calls for ' + r.qty + ' of ' + r.item + ' by ' + r.need_date + '.' +
        (r.sources.length > 1 ? ' This total covers several demand signals.' : ''),
      action: ready ? 'Check stock, existing requests and open orders in Purchasing before requesting parts.'
        : 'Purchasing coverage is incomplete. Verify supply and existing commitments before requesting parts.',
      refs: links.upstream([r.id]), evidence: facts({ 'Total need': r.qty, 'Need by': r.need_date }) });
  }
  for (const r of source.rows('requisition')) {
    if (!['requested', 'approved', 'sourcing'].includes(r.status)) continue;
    const needs = r.lines.map(l => source.needs.get(l.mr)).filter((need, i) => need && need.item === r.lines[i].item);
    const due = needs.map(n => n.need_date).sort()[0];
    add({ id: 'request:' + r.id, app: 'purchasing',
      duty:r.status === 'requested' ? 'purchase_approver' : 'buyer', title: r.status === 'requested'
      ? 'Review a purchase request' : 'Follow up on sourcing', due,
      priority: due && due <= report.today ? 'high' : 'medium',
      detail: r.id + ' is ' + r.status + ' with ' + r.lines.length + (r.lines.length === 1 ? ' line.' : ' lines.'),
      action: 'Check quantities, existing orders and required approvals in Purchasing.',
      refs: links.upstream([r.id, ...needs.map(n => n.id)]),
      evidence: r.lines.map(l => ({ label: 'Line ' + l.line, value: l.qty + ' × ' + (l.item ?? 'Unlisted item') })) });
  }
  if (!has('shipping', 'arrival')) return;
  const dock = new Set(report.metrics?.dock ?? []);
  for (const a of source.rows('arrival')) {
    if (flagged.has(a.id) || a.kind !== 'purchase' || a.status !== 'recorded') continue;
    if (!has('purchasing', 'receipt')) {
      if (report.feeds.purchasing?.state === 'verified') add({
        id: 'coverage:receipt', app: 'purchasing', priority: 'medium', title: 'Check receipt coverage',
        detail: 'The dock has recorded arrivals, but Purchasing has not published a receipt batch.',
        action: 'Check the arrivals against local receipts in Purchasing before posting any deliveries.',
        refs: [], evidence: facts({ 'Receipt status': 'Unknown' }) });
      break;
    }
    if (!dock.has(a.id)) continue;
    add({ id: 'arrival:' + a.id, app: 'purchasing', priority: 'medium', title: 'Match a dock arrival', due:after(a.arrived_date, 2),
      detail: a.id + ' arrived on ' + a.arrived_date + ' without a linked posted receipt.',
      action: 'Look for a manual match at the dock and an existing receipt in Purchasing before posting.',
      refs: links.upstream([a.id, a.purchase_order]), evidence: facts({ Arrived: a.arrived_date, Lines: a.lines.length }) });
  }
}

// Approval and physical delivery are separate duties. An approved PO continues
// to publish pending_approval until it is issued. A first review may be only
// one of two required decisions, so the count never grants authority.
function purchaseOrders(report, source, links, has, add) {
  const waiting = new Set(report.metrics?.dock ?? []);
  // Only units awaiting posting can cover a balance. Never infer delivery
  // from a shared PO number, damaged stock or a missing receipt stream.
  const atDock = new Map();
  const key = (po, line, item) => JSON.stringify([po, line, item]);
  if (has('purchasing', 'receipt')) {
    for (const a of source.rows('arrival')) {
      if (a.kind !== 'purchase' || a.status !== 'recorded' || !waiting.has(a.id)) continue;
      for (const line of a.lines) {
        const good = quantity(line.qty - (line.damaged_qty ?? 0));
        if (!line.item || !good) continue;
        const id = key(a.purchase_order, line.po_line, line.item);
        atDock.set(id, (atDock.get(id) ?? 0n) + BigInt(good));
      }
    }
  }
  for (const po of source.rows('purchase_order')) {
    const draft = po.status === 'draft';
    const approval = draft || po.status === 'pending_approval';
    if (!approval && !['issued','in_transit','partially_received'].includes(po.status)) continue;
    const due = po.due_date;
    const lines = approval ? po.lines : po.lines.filter(l =>
      l.qty !== l.received_qty && (atDock.get(key(po.id, l.line, l.item)) ?? 0n) !== BigInt(l.qty - l.received_qty));
    if (!lines.length) continue;
    const needs = lines.filter(l => l.mr && source.needs.get(l.mr)?.item === l.item).map(l => l.mr);
    const refs = links.upstream([po.id, po.requisition, ...needs]);
    const reviews = po.approvers?.length ?? 0;
    const title = draft ? 'Review the purchase order draft'
      : approval ? 'Check order approval and issue status'
      : lines.length === 1 && lines[0].item ? 'Confirm the ' + lines[0].item.toLowerCase() + ' delivery date'
      : 'Check the delivery schedule';
    add({
      id: (approval ? 'approval:' : 'inbound:') + po.id, app: 'purchasing', duty:approval && !draft ? 'purchase_approver' : 'buyer', title, refs, due,
      priority: due <= report.today ? 'high' : 'medium',
      detail: draft ? po.id + ' is a draft in Purchasing.'
        : approval ? po.id + ' has not been issued. The published approval count cannot establish final approval.'
        : po.id + ' still has open quantities in Purchasing. Items may already be at the dock.',
      action: draft ? 'Check quantities, costs and dates before submitting in Purchasing.'
        : approval ? 'Check the required reviews and current decision in Purchasing. Only an authorized buyer can issue the order there.'
        : 'Compare dock arrivals and posted receipts before contacting the vendor about outstanding lines.',
      evidence: [
        ...facts({ 'Order status': po.status.replaceAll('_',' '), ...(approval && { 'Published approvals':reviews }) }),
        ...lines.map(l => ({label:'Line ' + l.line + ' · ' + (l.item || 'Uncatalogued item'),
          value:approval ? l.qty + ' requested' : l.received_qty + ' of ' + l.qty + ' received'}))
      ]
    });
  }
}

function outbound(report, source, links, flagged, has, add) {
  const orders = [], split = new Map();
  const shipping = has('shipping', 'shipment');
  const dispatch = has('desk', 'demand_signal') ? report.dispatch ?? [] : [];
  if (dispatch.length && !shipping && report.feeds.shipping?.state === 'verified') {
    add({ id: 'coverage:shipment', app: 'shipping', priority: 'medium', title: 'Check shipment coverage',
      detail: 'Demand Desk has sales, but Shipping has not published a shipment batch.',
      action: 'Check the dock and existing shipments before planning any dispatches.',
      refs: [], evidence: facts({ 'Shipment status': 'Unknown' }) });
  }
  for (const row of dispatch) {
    const { id, item, due, note } = row;
    const reference = source.references.get(id) ?? null;
    const refs = ids([id, reference, ...row.refs, ...links.purchasingFor(id)]);
    // Operations already removes packed units and avoids double-counting
    // shipments acknowledged by Desk. Never recompute from gross shipments.
    const qty = quantity(row.qty), shipped = shipping ? quantity(row.shipped) : null;
    const packed = shipping ? quantity(row.packed) : null;
    const remaining = [qty, shipped, packed].includes(null) ? null : quantity(row.remaining);
    orders.push({ id, reference, item, due, qty, shipped, packed, remaining, refs, note });
    const atRisk = due <= report.today && (remaining !== 0 || packed > 0);
    if (reference && (flagged.has(id) || atRisk || (shipped > 0 && (remaining !== 0 || packed > 0)))) {
      if (!split.has(reference)) split.set(reference, []);
      split.get(reference).push({ id, item, due, atRisk, shipped, remaining, packed, exception: flagged.has(id) });
    }
    if (!shipping || flagged.has(id) || (remaining === 0 && packed === 0)) continue;
    add({ id: 'dispatch:' + id, app: remaining === null ? 'desk' : 'shipping',
      title: remaining === null ? 'Resolve dispatch quantities' : remaining ? 'Review packing for ' + item : 'Check packed units',
      due, priority: atRisk ? 'high' : 'medium', refs,
      detail: id + ' · ' + item + '. ' + note,
      action: remaining === null ? 'Reconcile fulfillment, shipments and returns before packing anything else.'
        : 'Check availability, returns and any holds in the source apps before releasing a shipment.',
      evidence: facts({ Ordered: qty, Shipped: shipped, Packed: packed, 'Left to pack': remaining }) });
  }
  for (const [ref, lines] of split) {
    const reason = lines.some(l => l.exception || l.remaining === null) ? 'needs a shipment or return review.'
      : lines.some(l => l.shipped > 0) ? 'has shipped in part. Confirm the plan for the balance.'
      : 'has a delivery due without confirmed completion.';
    add({ id: 'sales:' + ref, app: 'sales', priority: lines.some(l => l.atRisk) ? 'high' : 'medium',
      title: 'Check the delivery promise', due: lines.map(l => l.due).sort()[0],
      detail: ref + ' ' + reason,
      action: 'Compare the order in Sales with Desk and the dock before updating the customer.',
      refs: [ref, ...lines.map(l => l.id)],
      evidence: lines.map(l => ({ label: l.id, value: l.item + ' · ' + (l.shipped ?? '?') + ' shipped, ' +
        (l.packed ?? '?') + ' packed, ' + (l.remaining ?? '?') + ' left to pack' })) });
  }
  for (const s of source.rows('shipment')) {
    if (s.kind !== 'sale' || !['shipped', 'delivered'].includes(s.status)) continue;
    const matches = s.lines.filter(l => l.stock_module === 'desk' && l.item &&
      source.sales.get(l.demand_signal)?.item === l.item);
    add({ id: 'billing:' + s.id, app: 'ledger', title: 'Verify customer billing', priority: 'low', due:after(s.shipped_date, 5),
      detail: s.id + ' left the dock. Customer invoices and credits are private to Ledger.',
      action: 'Check the shipment, returns and existing invoices in Ledger. Billing status is unknown.',
      refs: links.upstream([s.id, ...matches.map(l => l.demand_signal)]),
      evidence: [...facts({ Status: s.status, Shipped: s.shipped_date }),
        ...s.lines.map(l => ({ label: 'Line ' + l.line, value: l.qty + ' × ' + (l.item ?? 'Unlisted item') }))] });
  }
  return orders;
}

// Provide an explanation for archived work only when a current, verified
// record explicitly states what happened. Never create a human decision.
function outcomesFor(source) {
  const outcomes = new Map();
  function record(type, key, states, app) {
    for (const row of source.rows(type)) {
      if (states.includes(row.status)) {
        outcomes.set(key + ':' + row.id, app + ' reports ' + row.id + ' as ' + row.status.replaceAll('_',' ') + '.');
      }
    }
  }
  record('material_requirement','need',['requisitioned','ordered','covered','cancelled'],'Demand Desk');
  record('requisition','request',['converted','rejected','withdrawn'],'Purchasing');
  record('purchase_order','approval',['issued','in_transit','partially_received','received','closed_short','rejected','cancelled'],'Purchasing');
  record('purchase_order','inbound',['received','closed_short','cancelled'],'Purchasing');
  record('demand_signal','dispatch',['fulfilled','cancelled'],'Demand Desk');
  const arrivals = new Map(source.rows('arrival').filter(a=>a.kind==='purchase' && a.status==='recorded').map(a=>[a.id,a]));
  for (const row of source.rows('receipt')) {
    if (row.status !== 'posted' || !row.arrival || arrivals.get(row.arrival)?.purchase_order !== row.purchase_order) continue;
    const note = 'Purchasing links posted receipt ' + row.id + ' to ' + row.arrival + '.';
    outcomes.set('arrival:' + row.arrival, note);
    outcomes.set('finding:R15:' + row.arrival, note);
  }
  return outcomes;
}

export function project(snapshot, report) {
  const { feeds } = report;
  const has = (app, type) => feeds[app]?.state === 'verified' && feeds[app].types.includes(type);
  const source = index(snapshot.events, has);
  const links = lineage(source, report.orders ?? []);
  const tasks = new Map();
  function add(task) {
    tasks.set(task.id, { ...task, due: task.due ?? null, refs: ids(task.refs) });
  }
  for (const [app, name] of Object.entries(names)) {
    const state = feeds[app]?.state ?? 'missing';
    if (state === 'verified') continue;
    add({ id: 'feed:' + app, app: 'operations', priority: state === 'invalid' ? 'high' : 'medium',
      title: name + ' feed ' + (state === 'invalid' ? 'failed verification' : 'unavailable'),
      detail: 'Operations cannot verify records from ' + name + '. Affected counts are unknown.',
      action: 'Check the site and publication in ' + name + ', then refresh Operations and Workflow.',
      refs: [], evidence: facts({ Source: name, State: state }) });
  }
  const flagged = findingsFor(report, source, links, add);
  materials(report, source, links, flagged, has, add);
  purchaseOrders(report, source, links, has, add);
  payables(report, source, links, has, add);
  const orders = outbound(report, source, links, flagged, has, add);
  for (const r of report.returns ?? []) {
    if (['review', 'unknown'].includes(r.state)) continue; // OPS02 or unavailable inputs
    const [app, title] = {
      sent: ['purchasing', 'Take returned goods out of stock'],
      pending: ['desk', 'Review a returned item'],
      applied: ['sales', 'Confirm the customer’s return decision']
    }[r.state];
    const card = { priority: 'medium', refs: links.upstream(r.refs),
      detail: r.id + ' line ' + r.line + ' · ' + r.qty + ' × ' + r.item + ' returned against ' + r.source + '.',
      evidence: facts({ Returned: r.date, Units: r.qty, ...(r.kind === 'customer' && { Damaged: r.damaged }) }) };
    const id = 'return:' + r.id + ':' + r.line;
    add({ ...card, id, app, title, action: r.state === 'sent'
      ? 'Open Vendor returns under Receiving in Purchasing. Take out only the units that went into stock. Enter 0 if none did.' : r.note });
    // Stock and money belong to different people and apps.
    if (r.state === 'sent') add({ ...card, id: 'return-credit:' + r.id + ':' + r.line, app: 'ledger', title: 'Check the vendor’s credit',
      action: 'Check the bill in Ledger and record the vendor’s credit there. If the vendor sends a replacement instead, write that down here.' });
  }
  return { tasks: [...tasks.values()], orders, outcomes:outcomesFor(source), salesCount: new Set(orders.map(o => o.reference).filter(Boolean)).size };
}
