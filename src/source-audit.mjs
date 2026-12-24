// Optional, local-only review of a closed company snapshot. The HTTP reader
// never opens private databases or accepts coverage assertions from exports.
import { DatabaseSync } from 'node:sqlite';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { readExport, readSnapshot } from './reader.mjs';
import { latest } from './reconcile.mjs';
import { buildReport, siteDate } from './report.mjs';

function readSources(root) {
  const dbs = [];
  function open(name) {
    const dir = join(root, name);
    const file = join(dir, name + (name === 'ledger' ? '.sqlite3' : '.sqlite'));
    if (!lstatSync(dir).isDirectory() || !lstatSync(file).isFile())
      throw Error('Expected local company databases.');
    const db = new DatabaseSync(file, { readOnly: true });
    dbs.push(db);
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; BEGIN');
    if (
      db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
      db.prepare('PRAGMA foreign_key_check').get()
    )
      throw Error('Database integrity check failed.');
    return (sql) => db.prepare(sql).all();
  }
  try {
    const p = open('purchasing'),
      s = open('shipping'),
      d = open('desk'),
      l = open('ledger');
    const one = (rows) => {
      if (rows.length !== 1) throw Error('One workspace and one Desk are required.');
      return JSON.parse(rows[0].data);
    };
    const file = join(root, 'ledger', 'test-approval.json');
    const approval = lstatSync(file, { throwIfNoEntry: false })?.isFile()
      ? JSON.parse(readFileSync(file, 'utf8'))
      : null;
    return {
      workspace: one(p('SELECT data FROM workspace')),
      desk: one(d('SELECT data FROM desk')),
      users: p('SELECT id, active, role FROM users'),
      arrivals: s('SELECT data FROM arrival').map((r) => JSON.parse(r.data)),
      shipments: s('SELECT data FROM shipment').map((r) => JSON.parse(r.data)),
      accounts: l('SELECT code FROM accounts'),
      lines: l('SELECT entry, code, cents FROM lines'),
      bills: l("SELECT id, number, party, total, void_entry FROM documents WHERE kind='bill'"),
      billLines: l(`SELECT i.document, i.quantity, i.per, i.price, i.code, o.purchase_order, o.line
        FROM document_items i JOIN documents d ON d.id=i.document
        LEFT JOIN bill_orders o ON i.document=o.document AND o.item=(
          SELECT count(*) FROM document_items x WHERE x.document=i.document AND x.rowid<i.rowid)
        WHERE d.kind='bill' ORDER BY i.rowid`),
      payments: l('SELECT p.*, j.request_id FROM payments p JOIN journal j ON p.id=j.id'),
      credits: l('SELECT document FROM credits'),
      undone: l('SELECT count(*) AS n FROM undone_payments')[0].n,
      approval,
      published: Object.fromEntries(
        [
          ['desk', d],
          ['purchasing', p],
          ['shipping', s],
        ].map(([name, query]) => [name, query('SELECT type, seq, sha256 FROM outbox_file')]),
      ),
    };
  } finally {
    for (const db of dbs) db.close();
  }
}

export function reviewCompany(root, folder, now = new Date()) {
  const local = readSnapshot(root);
  const snapshot = readExport(root, folder);
  if (!equal(local.events, snapshot.events) || !equal(local.feeds, snapshot.feeds))
    throw Error('Export and local site must contain the same verified history.');
  const source = readSources(root);
  for (const [name, rows] of Object.entries(source.published)) {
    const manifest = JSON.parse(readFileSync(join(root, 'outbox', name, 'manifest.json'), 'utf8'));
    const digests = new Map(manifest.files.map((f) => [f.name, f.sha256]));
    if (
      rows.length !== digests.size ||
      rows.some(
        (r) => digests.get([name, r.type, String(r.seq).padStart(6, '0'), 'jsonl'].join('.')) !== r.sha256,
      )
    )
      throw Error('The source journal and published batches differ for ' + name);
  }
  if (!equal(snapshot, readExport(root, folder)) || !equal(local, readSnapshot(root)))
    throw Error('Files changed during the review.');
  const audit = assess(snapshot, source, siteDate(snapshot.site.time_zone, now));
  return buildReport(snapshot, { now, audit });
}

const byId = (rows) => new Map(rows.map((r) => [r.id, r]));
const sameIds = (a, b) => equal(a.map((r) => r.id).sort(), b.map((r) => r.id).sort());
const total = (rows, fn) => rows.reduce((sum, r) => sum + fn(r), 0);
const lineKey = (id, line) => JSON.stringify([id, line]);

export function assess(snapshot, source, today) {
  const { events, site, controls } = snapshot;
  const { workspace: w, desk, arrivals, shipments } = source;
  const {
    purchase_order: orders = [],
    requisition: requests = [],
    receipt: receipts = [],
    vendor_invoice: bills = [],
    payment: payments = [],
    shipment: sent = [],
    arrival: dock = [],
    demand_signal: sales = [],
    vendor: vendors = [],
    item: items = [],
  } = latest(events);
  const checks = {},
    issued = new Map(),
    findings = [];
  const cover = (code, complete, note, limit) => {
    checks[code] = { complete: !!complete, note: complete ? note : limit };
  };
  const flag = (code, title, detail, ...refs) =>
    findings.push({
      code,
      title,
      detail,
      refs,
      severity: 'high',
      action: 'Compare the source records and correct the discrepancy in the owning app.',
    });
  const orderMap = byId(orders),
    localOrders = byId(w.orders),
    lines = new Map();
  let timing = sameIds(orders, w.orders);
  for (const o of orders) {
    for (const line of o.lines) lines.set(lineKey(o.id, line.line), line);
    const purchase = localOrders.get(o.id);
    const first = events
      .filter(
        (e) =>
          e.type === 'purchase_order' &&
          e.id === o.id &&
          ['issued', 'in_transit', 'partially_received', 'received', 'closed_short'].includes(
            e.record.status,
          ),
      )
      .sort((a, b) => a.rev - b.rev)[0];
    if (!first) continue;
    const at = purchase?.issuedAt;
    if (
      typeof at !== 'string' ||
      !Number.isFinite(Date.parse(at)) ||
      new Date(at).toISOString() !== at ||
      at.slice(0, 19) !== first.at.slice(0, 19)
    ) {
      timing = false;
      continue;
    }
    issued.set(o.id, at);
    for (const line of o.lines.filter((l) => l.mr)) {
      const history = events.filter((e) => e.id === line.mr && e.type === 'material_requirement');
      if (
        !history.some((e) => Date.parse(e.at) <= Date.parse(at)) ||
        !first.record.lines.some((l) => l.mr === line.mr && l.item === line.item)
      )
        timing = false;
    }
  }
  cover(
    'R03',
    timing && issued.size,
    'Compared Desk revision history with exact Purchasing issue times.',
    'Missing order-time requirement or precise issue timestamp.',
  );
  const posted = receipts.filter((r) => r.status === 'posted');
  const receiptMatch =
    sameIds(posted, w.receipts) &&
    posted.every((r) => {
      const local = w.receipts.find((x) => x.id === r.id);
      return (
        local.po === r.purchase_order &&
        local.lines.length === r.lines.length &&
        r.lines.every(
          (l, i) =>
            local.lines[i].sku === l.item &&
            local.lines[i].qty === l.qty &&
            lines.get(lineKey(r.purchase_order, l.po_line))?.item === l.item,
        )
      );
    });
  const closed = orders.filter((o) => ['received', 'closed_short'].includes(o.status));
  const orderMatch =
    sameIds(w.orders, orders) &&
    orders.every((o) => {
      const local = localOrders.get(o.id);
      return (
        local.lines.length === o.lines.length &&
        o.lines.every((l) => {
          const x = local.lines[l.line - 1];
          return (
            x &&
            x.sku === l.item &&
            x.qty === l.qty &&
            x.received === l.received_qty &&
            Math.round(x.price * 100) === l.price &&
            x.unit === l.unit
          );
        })
      );
    });
  cover(
    'R04',
    receiptMatch &&
      orderMatch &&
      closed.every((o) =>
        o.lines.every((l) =>
          posted.some((r) => r.purchase_order === o.id && r.lines.some((x) => x.po_line === l.line)),
        ),
      ),
    'Reconciled closed order lines with the complete receipt register.',
    'Receipt or closed-line history is incomplete.',
  );

  const active = source.bills.filter((b) => b.void_entry == null);
  const billMap = new Map();
  let completeBills = true;
  for (const b of active) {
    const vendor = w.suppliers.find((v) => v.name === b.party);
    const matches = bills.filter((x) => x.vendor_number === b.number && x.vendor === vendor?.id);
    const links = source.billLines.filter((l) => l.document === b.id);
    if (!links.length || links.some((l) => !orderMap.has(l.purchase_order)))
      flag(
        'R06',
        'Ledger bill has no matching order',
        'Review Ledger document ' + b.id + ' and its order lines.',
      );
    if (
      matches.length !== 1 ||
      matches[0].total !== b.total ||
      links.length !== matches[0].lines.length ||
      !links.every((l, i) => {
        const x = matches[0].lines[i];
        return (
          l.purchase_order === x.purchase_order &&
          l.line === x.po_line &&
          l.code === x.account &&
          l.quantity === x.qty &&
          l.per === 1 &&
          l.price === x.price
        );
      })
    )
      completeBills = false;
    else billMap.set(b.id, matches[0]);
  }
  completeBills &&= new Set(billMap.values()).size === bills.length;
  cover(
    'R06',
    completeBills,
    'Matched every active Ledger bill and its lines to the published register.',
    'Ledger includes bills or charges outside the published register.',
  );
  const billed = new Map(),
    received = new Map();
  function add(map, k, n) {
    map.set(k, (map.get(k) ?? 0) + n);
  }
  for (const b of bills) for (const l of b.lines) add(billed, lineKey(l.purchase_order, l.po_line), l.qty);
  for (const r of posted) for (const l of r.lines) add(received, lineKey(r.purchase_order, l.po_line), l.qty);
  cover(
    'R05',
    completeBills && receiptMatch && [...received].every(([k, n]) => billed.get(k) === n),
    'Matched every posted receipt unit to billed units by order line.',
    'Receipt units are not fully allocated to active bills.',
  );
  const matched =
    completeBills &&
    receiptMatch &&
    orderMatch &&
    [...billed].every(([k]) => lines.has(k) && received.has(k)) &&
    orders.every((o) => o.lines.every((l) => l.received_qty === (received.get(lineKey(o.id, l.line)) ?? 0)));
  cover(
    'R07',
    matched,
    'Compared billed quantities and prices with orders and all posted receipts using the suite tolerances.',
    'A bill line lacks a verified order or receipt quantity.',
  );

  const approval = source.approval;
  const current = controls?.asOf === today;
  const authorized = new Set();
  let history =
    matched && source.undone === 0 && !source.credits.length && source.payments.length === payments.length;
  let identities = current && sameIds(w.requests, requests) && w.policy?.solo !== true;
  if (w.policy?.solo === true) flag('R14', 'Sole-operator mode enabled', 'Purchasing permits self-review.');
  for (const row of source.payments) {
    const bill = billMap.get(row.document);
    const payment = payments.find(
      (p) => p.vendor_invoice === bill?.id && p.amount === row.cents && p.account === row.code,
    );
    const po = localOrders.get(approval?.order);
    const valid =
      payment &&
      current &&
      approval &&
      approval.reference === row.request_id &&
      approval.amount === row.cents &&
      approval.approver === controls.approvers?.[payment.id] &&
      bill.lines.every((l) => l.purchase_order === po?.id);
    if (!valid || !po) {
      history = false;
      identities = false;
      continue;
    }
    authorized.add(payment.id);
    const prior = events.filter(
      (e) =>
        e.type === 'vendor_invoice' && e.id === bill.id && Date.parse(e.at) <= Date.parse(payment.updated_at),
    );
    history &&=
      prior.some((e) => e.record.status === 'approved' && e.record.total === bill.total) &&
      po.reviews.some((r) => r.decision === 'Approved' && r.time <= po.issuedAt) &&
      source.lines.some((l) => l.entry === row.id && l.code === row.code && l.cents === -row.cents) &&
      source.lines.some((l) => l.entry === row.id && l.code === '2000' && l.cents === row.cents);
    const request = w.requests.find((r) => r.id === po.request);
    const user = (id) => source.users.find((u) => 'u-' + u.id === id && u.active);
    identities &&=
      !!request &&
      !!user('u-' + request.author) &&
      ['Approver', 'Admin'].includes(user(approval.approver)?.role) &&
      requests.some((r) => r.id === request.id && r.requester === 'u-' + request.author) &&
      orderMap.get(po.id)?.requisition === request.id;
  }
  const allPaid =
    authorized.size === payments.length && payments.length > 0 && source.payments.length === payments.length;
  cover(
    'R08',
    history && allPaid,
    'Verified payment approvals, earlier bill approvals, matches, bank postings and absence of credits or reversals.',
    'Missing payment authorization, matched bill history or reversal evidence.',
  );
  cover(
    'R14',
    identities && allPaid,
    'Resolved requesters and payment approvers in the same user register and checked self-review settings.',
    'Missing linked approval, user identity or self-review evidence.',
  );

  const accounts = new Set(source.accounts.map((a) => a.code));
  const accountRefs = [
    ...payments,
    ...bills.flatMap((b) => b.lines),
    ...source.lines.map((l) => ({ account: l.code })),
  ];
  for (const code of new Set(accountRefs.map((r) => r.account)))
    if (!accounts.has(code))
      flag('R09', 'Unknown Ledger account', 'A posting references an account outside the chart.');
  const catalog =
    sameIds(w.inventory, items) &&
    sameIds(w.suppliers, vendors) &&
    items.every((i) => w.inventory.some((x) => x.id === i.id && x.unit === i.base_unit)) &&
    w.suppliers.every((v) => vendors.some((x) => x.id === v.id && x.name === v.name));
  cover(
    'R09',
    catalog && accounts.size && accountRefs.every((x) => x.account),
    'Checked vendor and material IDs with Purchasing and account references with the Ledger chart.',
    'Missing or inconsistent source catalog.',
  );
  const units = [...w.requests, ...w.orders].every((o) =>
    o.lines.every((l) => l.unit && items.some((i) => i.id === l.sku && i.base_unit === l.unit)),
  );
  if (!units) flag('R10', 'Source unit mismatch', 'A Purchasing line lacks a matching catalog unit.');
  if (w.currency !== site.currency || desk.config.currency !== site.currency)
    flag(
      'R10',
      'Source currency mismatch',
      'Check the Desk and Purchasing currencies against site settings.',
    );
  cover(
    'R10',
    catalog &&
      units &&
      orderMatch &&
      desk.config.currency === site.currency &&
      w.currency === site.currency &&
      [...bills, ...payments, ...sales].every((x) => x.currency === site.currency) &&
      completeBills &&
      receiptMatch,
    'Compared source currencies, record identifiers and item units through linked order lines.',
    'Source currency, item unit or document linkage is incomplete.',
  );

  const movement = (a, b) =>
    sameIds(a, b) &&
    a.every((r) => {
      const x = b.find((x) => x.id === r.id);
      return (
        x.kind === r.kind &&
        x.status === r.status &&
        equal(x.lines, r.lines) &&
        x.purchase_order === r.purchase_order &&
        x.customer === r.customer &&
        x.ship_to === r.ship_to
      );
    });
  const inbound = movement(arrivals, dock),
    outbound = movement(shipments, sent);
  const linked =
    inbound &&
    receiptMatch &&
    arrivals
      .filter((a) => a.kind === 'purchase' && a.status === 'recorded')
      .every((a) =>
        posted.some(
          (r) =>
            r.purchase_order === a.purchase_order &&
            r.arrival === a.id &&
            (!a.receipt || a.receipt === r.id) &&
            w.receipts.some((x) => x.id === r.id && x.arrival === a.id),
        ),
      );
  cover(
    'R15',
    linked,
    'Verified arrival links against Shipping and the original posted receipts.',
    'An arrival lacks a direct, consistent receipt link.',
  );
  const returns = arrivals.filter((a) => a.kind === 'customer_return');
  const vendorReturns = shipments.filter((s) => s.kind === 'vendor_return');
  const dispatches = shipments.filter(
    (s) => s.kind === 'sale' && ['shipped', 'delivered'].includes(s.status),
  );
  const acknowledged =
    sameIds(desk.shipments ?? [], dispatches) &&
    dispatches.every((s) =>
      s.lines.every(
        (l) =>
          desk.shipments?.some(
            (x) =>
              x.id === s.id &&
              x.lines.some(
                (y) =>
                  y.signal === l.demand_signal && y.qty === l.qty && y.item === l.item && y.line === l.line,
              ),
          ) &&
          sales.some((d) => d.id === l.demand_signal && d.item === l.item && d.shipments?.includes(s.id)),
      ),
    );
  const noReturns = inbound && outbound && !returns.length && !desk.returns?.length && !source.credits.length;
  cover(
    'R18',
    noReturns && acknowledged,
    'All departures match Desk acknowledgments. No return adjustments were needed.',
    'Unconfirmed departures or return adjustments require review.',
  );
  const noCancellations = outbound && !shipments.some((s) => s.kind === 'sale' && s.status === 'cancelled');
  cover(
    'OPS01',
    noCancellations,
    'Checked shipment history. No cancelled sale departures.',
    'Check cancelled departures against Ledger credits and invoices.',
  );
  cover(
    'OPS02',
    noReturns && !vendorReturns.length && !w.returns?.length,
    'No returns in Shipping, Desk or Purchasing and no Ledger credits.',
    'Return dispositions need owner confirmation.',
  );
  cover(
    'OPS03',
    inbound && !returns.length,
    'No customer returns to cancel in the arrival register.',
    'Review customer return cancellations and credits.',
  );
  cover(
    'OPS04',
    outbound && !vendorReturns.length,
    'No vendor returns to cancel in the shipment register.',
    'Review vendor return cancellations and stock reversals.',
  );
  const packed = shipments.filter((s) => s.kind === 'sale' && s.status === 'packed');
  const destinations = packed.every((s) =>
    s.lines.every((l) =>
      sales.some(
        (d) =>
          d.id === l.demand_signal &&
          d.order_reference &&
          d.order_reference === s.reference &&
          d.ship_to &&
          d.ship_to === s.ship_to,
      ),
    ),
  );
  for (const shipment of packed) {
    if (
      shipment.lines.some((l) =>
        sales.some(
          (d) =>
            d.id === l.demand_signal &&
            ((d.order_reference && d.order_reference !== shipment.reference) ||
              (d.ship_to && d.ship_to !== shipment.ship_to)),
        ),
      )
    )
      flag(
        'OPS05',
        'Packed destination or order reference differs',
        'Check the original sale before dispatch.',
        shipment.id,
      );
  }
  cover(
    'OPS05',
    outbound && destinations,
    packed.length
      ? 'Compared packed shipment destinations and order references with Desk.'
      : 'No packed shipments awaiting dispatch in Shipping.',
    'Confirm packed destinations and order references.',
  );
  return { checks, issued, findings, snapshot, today };
}
