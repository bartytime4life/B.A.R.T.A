import { createHash } from 'node:crypto';
import { latest, reconcile } from './reconcile.mjs';
import { salesOrder, salesOrders } from './sales.mjs';

export function siteDate(zone, now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now);
}

export const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const open = new Set(['issued', 'in_transit', 'partially_received']);
const liveBill = bill => !['draft', 'void'].includes(bill.status);
const string = value => typeof value === 'string' ? value : '';
const unique = list => [...new Set(list.filter(Boolean))];
const byId = rows => new Map(rows.map(row => [row.id, row]));
const severity = { high: 0, medium: 1, low: 2 };

function groupLines(rows, keyOf) {
  const index = new Map();
  for (const row of rows) {
    for (const line of row.lines) {
      const key = keyOf(row, line);
      if (!key) continue;
      if (!index.has(key)) index.set(key, []);
      index.get(key).push({ id: row.id, line });
    }
  }
  return index;
}

// Never turn missing credit/payment information into a zero. Sum once per document.
function openBalance(bills, currency) {
  let cents = 0n;
  for (const b of bills.filter(liveBill)) {
    if (b.currency !== currency || ![b.total, b.paid, b.credited].every(Number.isSafeInteger)) return null;
    const amount = BigInt(b.total) - BigInt(b.paid) - BigInt(b.credited);
    if (amount < 0n || (b.status === 'paid' && amount !== 0n)) return null;
    cents += amount;
  }
  return cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : null;
}

// Compare posted quantities and physical evidence separately. Never split a
// document-level credit across its lines or treat damage as an accounting loss.
function reviewLine(order, line, dock, posted, billed, documents, complete, returned) {
  const reasons = []
  if (!complete) return {reasons:['Check source coverage and item IDs'], usable:null, variance:null}
  const damaged = dock.reduce((n,r) => n + r.line.damaged_qty,0)
  const usable = dock.reduce((n,r) => n + r.line.qty,0) - damaged
  const receipts = posted.reduce((n,r) => n + r.line.qty,0)
  const charged = billed.reduce((n,r) => n + r.line.qty,0)
  if (![damaged,usable,receipts,charged].every(n => Number.isSafeInteger(n) && n>=0))
    return {reasons:['Check missing or invalid quantities'], usable:null, variance:null}
  if (damaged) reasons.push('Check '+damaged+' damaged units')
  if (returned) reasons.push('Review vendor returns separately')
  if (receipts!==line.received_qty) reasons.push('Posted receipts differ from the order record')
  if (receipts!==usable) reasons.push('Posted receipts differ from undamaged arrivals')
  if (charged>line.qty) reasons.push('Billed above ordered quantity')
  if (charged>receipts) reasons.push('Billed above posted receipts')
  if (charged>usable) reasons.push('Billed above undamaged arrivals')
  if (charged<receipts) reasons.push('Check remaining units to bill')
  const docs = [...new Set(billed.map(r=>documents.get(r.id)))]
  if (docs.some(d=>d.vendor!==order.vendor)) reasons.push('Verify bill vendor')
  if (docs.some(d=>d.credited!==0)) reasons.push('Check document credits before allocating cost')
  let variance = null
  if (billed.length && line.currency==='USD' && docs.every(d=>d.currency==='USD' && d.vendor===order.vendor)) {
    const delta = billed.reduce((n,r)=>n+BigInt(r.line.qty)*(BigInt(r.line.price)-BigInt(line.price)),0n)
    if (Number.isSafeInteger(Number(delta))) variance=Number(delta)
    if (billed.some(r=>r.line.price!==line.price)) reasons.push('Compare individual unit prices')
  }
  if (billed.length && variance===null) reasons.push('Price comparison unavailable')
  return {reasons,usable,variance}
}

// Match the R13 standard-cost scope. No stock adjustments or COGS postings.
function stockBreakdown(data,has,currency) {
  if (!has('purchasing','stock_balance') || !has('purchasing','item') || currency!=='USD') return null
  const items = byId(data.item ?? [])
  let total=0n, complete=true
  const rows=[]
  for (const b of data.stock_balance ?? []) {
    if (b.status!=='active' || b.qty<=0) continue
    const item=items.get(b.item)
    const cost=item?.currency==='USD' && item.standard_cost>0 ? item.standard_cost : null
    const value=cost===null ? null : BigInt(cost)*BigInt(b.qty)
    if (value===null || !Number.isSafeInteger(Number(value))) complete=false
    else total+=value
    rows.push({id:b.id,item:b.item,qty:b.qty,cost,value:value!==null && Number.isSafeInteger(Number(value)) ? Number(value) : null})
  }
  return {rows,total:complete && Number.isSafeInteger(Number(total)) ? Number(total) : null}
}

function orderLines(data, has, vendorLines) {
  const vendors = byId(data.vendor ?? []), items = byId(data.item ?? []);
  const needs = byId(data.material_requirement ?? []);
  const key = (id, n) => id && n ? JSON.stringify([id, n]) : null;
  const poLine = (row, line) => key(row.purchase_order, line.po_line);
  const receipts = groupLines((data.receipt ?? []).filter(r => r.status === 'posted'), poLine);
  const arrivals = groupLines((data.arrival ?? []).filter(a => a.status === 'recorded' && a.kind === 'purchase'), poLine);
  // Keep voids reachable from their original order without counting their units.
  const bills = (data.vendor_invoice ?? []).filter(b => b.status !== 'draft');
  const invoices = groupLines(bills, (_, l) => key(l.purchase_order, l.po_line));
  const documents = byId(bills);
  const activeBills = new Set(bills.filter(liveBill).map(b => b.id));
  const payments = Map.groupBy(data.payment ?? [], p => p.vendor_invoice);
  const total = rows => {
    const sum = rows.reduce((s, r) => s + r.line.qty, 0);
    return Number.isSafeInteger(sum) ? sum : null;
  };
  const lines = [];
  const outbound = new Map();
  for (const r of vendorLines) {
    const k = key(r.po, r.poLine);
    if (!outbound.has(k)) outbound.set(k, []);
    outbound.get(k).push(r.id);
  }
  for (const order of data.purchase_order ?? []) {
    for (const line of order.lines) {
      const k = key(order.id, line.line);
      const dock = arrivals.get(k) ?? [], posted = receipts.get(k) ?? [], charges = invoices.get(k) ?? [];
      const billed = charges.filter(r => activeBills.has(r.id));
      // A bill can span several lines and orders. Link documents, never allocate money.
      // Keep the typed links too, since an item code can look like a Ledger ID.
      const ledgerRefs = [], ledgerHistory = [];
      for (const id of unique(charges.map(r => r.id))) {
        const documents = activeBills.has(id) ? ledgerRefs : ledgerHistory;
        documents.push(id);
        for (const p of payments.get(id) ?? []) {
          if (p.status === 'void') ledgerHistory.push(p.id);
          else if (['recorded', 'reconciled'].includes(p.status)) documents.push(p.id);
        }
      }
      const need = needs.get(line.mr);
      const mismatch = [...dock, ...posted].some(r => r.line.item !== line.item);
      lines.push({
        po: order.id, line: line.line, vendor: vendors.get(order.vendor)?.name || order.vendor,
        status: order.status, active: open.has(order.status), due: order.due_date,
        item: line.item, label: items.get(line.item)?.name || string(line.description) || line.item || 'Uncatalogued line',
        unit: string(line.unit) || items.get(line.item)?.base_unit || '', mr: line.mr, qty: line.qty,
        received: line.received_qty, price: line.currency === 'USD' ? line.price : null,
        dock: has('shipping', 'arrival') && !mismatch ? total(dock) : null,
        receipts: has('purchasing', 'receipt') && !mismatch ? total(posted) : null,
        billed: has('ledger', 'vendor_invoice') ? total(billed) : null,
        mismatch, ledgerRefs, ledgerHistory,
        review: reviewLine(order,line,dock,posted,billed,documents,
          !mismatch && has('shipping','arrival') && has('purchasing','purchase_order') &&
          has('purchasing','receipt') && has('ledger','vendor_invoice'),outbound.has(k)),
        refs: unique([...(need?.sources ?? []), line.mr, order.requisition, order.id,
          ...dock.map(r => r.id), ...posted.map(r => r.id), ...ledgerRefs, ...(outbound.get(k) ?? []), order.vendor, line.item])
      });
    }
  }
  return lines.sort((a, b) => Number(b.active) - Number(a.active) ||
    String(a.due).localeCompare(String(b.due)) || a.po.localeCompare(b.po) || a.line - b.line);
}

// Display only an allowlist of operational fields. Outboxes may contain private extensions.
const fields = new Set(('status name item kind qty fulfilled_qty need_date release_date due_date stock_from ' +
  'base_unit available warehouse bin vendor purchase_order requisition arrived_date received_date ' +
  'arrival shipped_date invoice_date total credited paid currency unit price line po_line mr received_qty ' +
  'description damaged_qty demand_signal tracking_type standard_cost terms_days amount payment_date vendor_invoice').split(' '));
function select(record, type) {
  const values = Object.fromEntries(Object.entries(record).filter(([k, v]) =>
    fields.has(k) && ['string', 'number', 'boolean'].includes(typeof v)));
  if (type === 'arrival' && record.shipment) values.shipment = record.shipment;
  const order = type === 'demand_signal' && salesOrder(record.order_reference);
  if (order) values.sales_order = order;
  const links = type === 'demand_signal' ? ['shipments','returns'] : type === 'material_requirement' ? ['sources'] : [];
  for (const key of links) if (Array.isArray(record[key])) values[key] = record[key];
  return values;
}

function history(events) {
  const records = new Map();
  for (const e of events) {
    const k = JSON.stringify([e.type, e.id]);
    if (!records.has(k)) records.set(k, { id: e.id, type: e.type, module: e.module, versions: [] });
    const row = records.get(k);
    const values = select(e.record, e.type);
    if (e.type === 'customer') delete values.name;
    if (Array.isArray(e.record.lines)) values.lines = e.record.lines.filter(l => l && typeof l === 'object' && !Array.isArray(l)).map(l => select(l));
    row.versions.push({ rev: e.rev, at: e.at, batch: e.batch, values });
  }
  for (const row of records.values()) row.versions.sort((a, b) => b.rev - a.rev);
  return [...records.values()].sort((a, b) => b.versions[0].at.slice(0,-1).localeCompare(a.versions[0].at.slice(0,-1)) || a.id.localeCompare(b.id));
}

export function buildReport(snapshot, { demo = false, now = new Date(), audit } = {}) {
  const { site: { site, name, currency, time_zone, spec }, feeds, events } = snapshot;
  const today = demo ? '2026-12-22' : siteDate(time_zone, now);
  const data = latest(events);
  const has = (m, type) => feeds[m].state === 'verified' && feeds[m].types.includes(type);
  if (audit && (audit.snapshot !== snapshot || audit.today !== today)) throw Error('Source review does not match this snapshot.');
  const { checks, findings, returns, cancelledVendorLines, dispatch } = reconcile(snapshot, today, audit);
  const rows = findings.map(f => ({
    ...f, resolver: checks.find(c => c.code === f.code).resolver,
    key: fingerprint([site, f.code, [...f.refs].sort(), f.detail, f.title])
  })).sort((a, b) => severity[a.severity] - severity[b.severity] || a.code.localeCompare(b.code) || a.key.localeCompare(b.key));
  const orders = orderLines(data, has, [...returns.rows.filter(r => r.kind === 'vendor'), ...cancelledVendorLines]);
  const receipts = (data.receipt ?? []).filter(r => r.status === 'posted');
  const posted = new Set(receipts.map(r => r.arrival).filter(Boolean));
  const unlinked = new Set(receipts.filter(r => !r.arrival).map(r => r.id));
  const metrics = {
    needs: has('desk', 'material_requirement') ? data.material_requirement.filter(m => m.status === 'open').map(m => m.id) : null,
    orders: has('purchasing', 'purchase_order') ? unique(orders.filter(l => l.active).map(l => l.po)) : null,
    dock: has('shipping', 'arrival') && has('purchasing', 'receipt') ?
      data.arrival.filter(a => a.kind === 'purchase' && a.status === 'recorded' && !posted.has(a.id) && !unlinked.has(a.receipt)).map(a => a.id) : null,
    balance: has('ledger', 'vendor_invoice') ? openBalance(data.vendor_invoice, currency) : null
  };
  const soleOperator = events.some(e => e.record.sole_operator === true || e.record.sole_operator_mode === true)
    ? 'Sole-operator mode observed' : audit?.checks.R14?.complete
      ? 'Purchasing self-review disabled at review time' : 'Sole-operator status unverified';
  return {
    schema: 'operations.report/1', demo, today, site: { site, name, currency, time_zone, spec },
    stockBreakdown: stockBreakdown(data,has,currency),
    soleOperator, feeds, metrics, orders, dispatch, sales: salesOrders(data, dispatch, orders, events), returns: returns.rows,
    checks, findings: rows, records: history(events),
    // Workflow can independently reproduce this part without the optional
    // financial evidence or access to this machine's Drive configuration.
    ...((snapshot.drive || snapshot.controls || snapshot.books || audit) && { sourceDigest: fingerprint([site, today, feeds, events]) }),
    // Readers can tell when Ledger's answers changed but no record did.
    ...(snapshot.books && { booksDigest: fingerprint(snapshot.books) }),
    ...(audit && { sourceReview: true }),
    ...(snapshot.drive && { drive: snapshot.drive }),
    ...(snapshot.exportId && { exportId: snapshot.exportId, controlsAsOf: snapshot.controls?.asOf ?? null }),
    digest: fingerprint([site, today, feeds, events, ...(snapshot.drive ? [snapshot.drive] : []),
      ...(snapshot.controls ? [snapshot.controls] : []), ...(snapshot.books ? [snapshot.books] : []), ...(audit ? [checks, rows] : [])])
  };
}
