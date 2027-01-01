// Read-only projections of the suite's 0.2.x outboxes. A bad batch invalidates
// that producer's entire snapshot. Never substitute the last good records.
import { hash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

const types = {
  purchasing: ['item', 'stock_balance', 'vendor', 'requisition', 'purchase_order', 'receipt', 'stock_movement'],
  desk: ['demand_signal', 'material_requirement', 'stock_use'],
  ledger: ['customer', 'vendor_invoice', 'account', 'item_account', 'budget', 'match_result', 'payment', 'ledger_posting'],
  shipping: ['shipment', 'arrival']
};
const text = value => typeof value === 'string' && value.trim().length > 0;
const whole = value => Number.isSafeInteger(value) && value >= 0;
const matches = (value, pattern) => text(value) && pattern.test(value);
const specOK = value => matches(value, /^0\.2\.\d+$/);
const sku = value => matches(value, /^[A-Z0-9_-]{1,20}$/);
const customer = value => matches(value, /^CUS-\d{4,9}$/);
const shipment = value => matches(value, /^SH-\d{4,9}$/);
const arrival = value => matches(value, /^AV-\d{4,9}$/);
const signal = value => matches(value, /^DS-\d{4,9}$/);
const requirement = value => matches(value, /^MR-\d{4,9}$/);
const date = value => matches(value, /^\d{4}-\d\d-\d\d$/) && new Date(value).toJSON()?.slice(0,10) === value;
const timestamp = value => matches(value, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/) &&
  new Date(value).toJSON()?.slice(0,19) === value.slice(0,19);
const stat = path => lstatSync(path, { throwIfNoEntry: false });
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
class Invalid extends Error {}
function check(condition, message = 'Invalid shared record.') {
  if (!condition) throw new Invalid(message);
}
function optionalText(value) {
  check(value == null || typeof value === 'string');
  return value ?? null;
}
function references(ids, valid) {
  check(Array.isArray(ids) && ids.every(valid) && new Set(ids).size === ids.length);
  return ids;
}

// Only regular files beneath the configured local directory are eligible.
function bytes(path, limit) {
  const before = stat(path);
  check(before?.isFile(), 'Expected a regular file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd);
    check(opened.isFile() && opened.dev === before.dev && opened.ino === before.ino && opened.size <= limit,
      'File changed or exceeds the size limit.');
    const data = readFileSync(fd);
    check(data.length === opened.size, 'File changed during read.');
    return data;
  } finally {
    closeSync(fd);
  }
}
function directory(path) {
  const info = stat(path);
  if (!info) return false;
  check(info.isDirectory(), 'Expected a directory without links.');
  return true;
}
function openSite(root) {
  try {
    check(text(root) && isAbsolute(root) && directory(resolve(root)), 'Use an existing absolute site folder.');
    const path = realpathSync(resolve(root));
    const synced = /^(?:(?:dropbox|my drive|google ?drive)$|dropbox \(|onedrive|googledrive-)/i;
    check(![path, root].some(s => s.split(/[\\/]/).some(part => synced.test(part))), 'Move site data outside synced folders.');
    const { spec, site, name, currency, time_zone, level, suite, dropbox } =
      JSON.parse(decode(bytes(join(path, 'site.json'), 65536)));
    check(specOK(spec) && matches(site, /^[a-z0-9]+(-[a-z0-9]+)*$/) && site.length <= 40 &&
      text(name) && name.length <= 80 && currency === 'USD' &&
      matches(time_zone, /^(UTC|[A-Za-z_]+(\/[A-Za-z0-9_+-]+){1,2})$/) &&
      (level === 1 ? suite === null : [2,3].includes(level) && ['google','microsoft'].includes(suite)) &&
      dropbox && Object.keys(dropbox).length === 4 &&
      ['intake','exports','backup','bridge'].every(k => typeof dropbox[k] === 'boolean'), 'Expected a valid USD 0.2.x site.');
    new Intl.DateTimeFormat('en', { timeZone: time_zone });
    return { path, site: { spec, site, name, currency, time_zone } };
  } catch (error) {
    throw new Error('Cannot open Sales site. ' + (error instanceof Invalid ? error.message : 'Check the folder and site.json.'));
  }
}
export function readSite(root) {
  return openSite(root).site;
}

// Validate the fields Sales uses and return only the allowlisted projection.
// In particular, skip vendor invoices, costs, internal users and extensions.
function project(type, r) {
  const { id, status, item, qty } = r;
  if (['customer','item','stock_balance'].includes(type)) check(['active','inactive'].includes(status));
  switch (type) {
    case 'customer':
      check(customer(id) && text(r.name) && Object.hasOwn(r, 'address') &&
        (r.terms_days === null || whole(r.terms_days)));
      return { id, name: r.name, address: optionalText(r.address), termsDays: r.terms_days };
    case 'item':
      check(sku(id) && text(r.name) && text(r.base_unit) && r.currency === 'USD');
      return { id, name: r.name, unit: r.base_unit };
    case 'stock_balance':
      check(sku(item) && text(r.warehouse) && text(r.bin) && id === item + '@' + r.warehouse + '/' + r.bin &&
        whole(qty) && whole(r.available) && r.available <= qty);
      return { item, available: r.available };
    case 'material_requirement':
      check(requirement(id) && sku(item) && whole(qty) && date(r.need_date) &&
        ['open','requisitioned','ordered','covered','cancelled'].includes(status));
      return { id, item, qty, status, needDate: r.need_date, sources: references(r.sources, signal) };
    case 'requisition':
    case 'purchase_order': {
      const po = type === 'purchase_order';
      check(matches(id, po ? /^PO-\d{4,9}$/ : /^PR-\d{4,9}$/) && Array.isArray(r.lines));
      check((po ? ['draft','pending_approval','issued','in_transit','partially_received','received','closed_short','rejected','cancelled']
        : ['requested','approved','sourcing','converted','rejected','withdrawn']).includes(status));
      const lines = r.lines.filter(l => l.mr != null).map(l => {
        check(requirement(l.mr) && sku(l.item));
        return { mr:l.mr, item:l.item };
      });
      return lines.length ? { id, status, lines } : undefined;
    }
    case 'demand_signal': {
      check(signal(id) && ['sale','forecast'].includes(r.kind) && sku(item) && whole(qty) && date(r.due_date) &&
        ['draft','confirmed','fulfilled','cancelled'].includes(status));
      if (r.kind !== 'sale') return;
      check((r.customer == null || customer(r.customer)) && (r.price == null || whole(r.price)) &&
        (r.currency == null || r.currency === 'USD') && (r.fulfilled_qty == null || whole(r.fulfilled_qty)));
      const shipmentsKnown = Object.hasOwn(r, 'shipments');
      return { id, status, item, qty, dueDate: r.due_date, customer: r.customer ?? null,
        ...(Object.hasOwn(r, 'ship_to') ? { shipTo: optionalText(r.ship_to) } : {}),
        orderReference: optionalText(r.order_reference), description: optionalText(r.description),
        price: r.price ?? null, currency: r.currency ?? null, fulfilledQty: r.fulfilled_qty ?? null,
        shipments: shipmentsKnown ? references(r.shipments, shipment) : [], shipmentsKnown,
        returns: Object.hasOwn(r, 'returns') ? references(r.returns, arrival) : null };
    }
    case 'shipment': {
      check(shipment(id) && text(r.kind) && ['draft','packed','shipped','delivered','cancelled'].includes(status));
      if (r.kind !== 'sale') return;
      check((r.customer === null || customer(r.customer)) && Array.isArray(r.lines) && r.lines.length &&
        (date(r.shipped_date) || (r.shipped_date === null && !['shipped','delivered'].includes(status))));
      const seen = new Set();
      const lines = r.lines.map(line => {
        check(whole(line.line) && line.line > 0 && !seen.has(line.line) && signal(line.demand_signal) &&
          sku(line.item) && whole(line.qty) && line.qty > 0 && ['desk','purchasing'].includes(line.stock_module));
        seen.add(line.line);
        return { line: line.line, demandSignal: line.demand_signal, item: line.item, qty: line.qty, stockModule: line.stock_module };
      });
      return { id, status, customer: r.customer, shippedDate: r.shipped_date,
        carrier: optionalText(r.carrier), tracking: optionalText(r.tracking), lines };
    }
    case 'arrival': {
      if (r.kind !== 'customer_return') return;
      check(arrival(id) && shipment(r.shipment) && ['recorded','cancelled'].includes(status) &&
        date(r.arrived_date) && Array.isArray(r.lines) && r.lines.length);
      const seen = new Set();
      const lines = r.lines.map(l => {
        check(whole(l.line) && l.line > 0 && !seen.has(l.line) && whole(l.po_line) && l.po_line > 0 &&
          (l.demand_signal == null || signal(l.demand_signal)) && sku(l.item) &&
          whole(l.qty) && l.qty > 0 && whole(l.damaged_qty) && l.damaged_qty <= l.qty);
        seen.add(l.line);
        return { line:l.line, sourceLine:l.po_line, demandSignal:l.demand_signal ?? null,
          item:l.item, qty:l.qty, damaged:l.damaged_qty };
      });
      return { id, status, shipment:r.shipment, date:r.arrived_date, lines };
    }
  }
}

function loadProducer(path, site, module) {
  const dir = join(path, 'outbox', module);
  if (!directory(join(path, 'outbox')) || !directory(dir)) return;
  const names = readdirSync(dir);
  const present = new Set(names.filter(n => n.endsWith('.jsonl')));
  if (!names.includes('manifest.json') && !present.size) return;
  const manifest = () => bytes(join(dir, 'manifest.json'), 4 * 1024 ** 2);
  const original = manifest();
  const info = JSON.parse(decode(original));
  const belongs = row => row.site === site.site && row.module === module && specOK(row.spec);
  check(belongs(info) && Array.isArray(info.files) && info.files.length === present.size,
    'Check the manifest, batch list and site.');
  const counters = new Map(), records = new Map();
  let latestAt = null, budget = 64 * 1024 ** 2;
  for (const file of info.files.toSorted((a,b) => a.name.localeCompare(b.name))) {
    const match = /^([a-z]+)\.([a-z_]+)\.(\d{6})\.jsonl$/.exec(file.name);
    const type = match?.[2];
    check(match?.[1] === module && types[module].includes(type) && present.delete(file.name) &&
      Number(match[3]) === (counters.get(type) ?? 0) + 1, 'Unexpected batch name, owner or sequence.');
    counters.set(type, Number(match[3]));
    const data = bytes(join(dir, file.name), Math.min(16 * 1024 ** 2, budget));
    budget -= data.length;
    check(data.length === file.bytes && hash('sha256', data) === file.sha256, 'Batch size or checksum mismatch.');
    const lines = decode(data).replace(/\n$/, '').split('\n');
    check(!data.includes(13) && lines.length === file.records, 'Invalid batch encoding or record count.');
    for (const line of lines) {
      const event = JSON.parse(line);
      const { id, record, at, by, rev } = event;
      const key = type + ':' + id;
      check(belongs(event) && event.type === type && text(id) && record?.id === id && text(record.status) &&
        timestamp(at) && at === record.updated_at && text(by) && by === record.updated_by &&
        rev === (records.get(key)?.rev ?? 0) + 1, 'Inconsistent record or revision sequence.');
      records.set(key, { rev, type, status: record.status, row: project(type, record) });
      if (!latestAt || at.slice(0,-1) > latestAt.slice(0,-1)) latestAt = at;
    }
  }
  check(original.equals(manifest()), 'Manifest changed. Refresh after publishing.');
  const rows = type => [...records.values()].filter(v => v.type === type && v.row && v.status !== 'inactive').map(v => v.row);
  const result = { latestAt, count: records.size };
  if (module === 'desk') {
    result.sales = rows('demand_signal');
    result.requirements = rows('material_requirement');
  }
  if (module === 'ledger') result.customers = rows('customer');
  if (module === 'shipping') {
    result.shipments = rows('shipment');
    result.customerReturns = rows('arrival').filter(a => a.status === 'recorded');
  }
  if (module === 'purchasing') {
    result.purchases = [...rows('requisition'), ...rows('purchase_order')];
    const stock = new Map();
    for (const bin of rows('stock_balance')) {
      const total = (stock.get(bin.item) ?? 0) + bin.available;
      check(whole(total), 'Availability exceeds the supported range.');
      stock.set(bin.item, total);
    }
    result.items = rows('item').map(row => ({ ...row, available: stock.get(row.id) ?? null }));
  }
  return result;
}

// Operations --watch saves a summary without raw events. Verify its site,
// filename and shape only. The source fingerprint cannot be rebuilt from it.
function loadReport(path, site) {
  const dir = join(path, 'reconcile');
  if (!directory(dir)) return;
  const reports = readdirSync(dir).filter(name => /^operations-\d{4}-\d\d-\d\d-[a-f0-9]{64}\.json$/.test(name))
    .map(name => ({ name, time: stat(join(dir, name)).mtimeMs }));
  const newest = reports.sort((a,b) => b.name.slice(11,21).localeCompare(a.name.slice(11,21)) || b.time - a.time)[0];
  if (!newest) return;
  const data = JSON.parse(decode(bytes(join(dir, newest.name), 16 * 1024 ** 2)));
  const { today, digest, findings } = data;
  check(data.schema === 'operations.report/1' && data.demo === false && date(today) && data.site?.site === site.site &&
    data.site.currency === site.currency && newest.name === 'operations-' + today + '-' + digest + '.json' &&
    Array.isArray(findings) && findings.every(f => ['low','medium','high'].includes(f.severity)), 'Invalid Operations summary.');
  const high = findings.filter(f => f.severity === 'high').length;
  return { count: findings.length, latestAt: today, operations: { today, findings: findings.length, high } };
}

export function readFeeds(root) {
  const config = root == null || root === '' ? null : openSite(root);
  const feeds = {};
  const result = { site: config?.site ?? null, feeds, customers: [], items: [], sales: [], shipments: [],
    requirements: [], purchases: [], customerReturns: [], operations: null };
  for (const module of [...Object.keys(types), 'operations']) {
    const feed = feeds[module] = { state: config ? 'missing' : 'unconfigured', count: 0, latestAt: null, issue: null };
    if (!config) continue;
    try {
      const load = module === 'operations' ? loadReport : loadProducer;
      const snapshot = load(config.path, config.site, module);
      if (!snapshot) continue;
      const { count, latestAt, ...projection } = snapshot;
      Object.assign(feed, { state: 'verified', count, latestAt });
      Object.assign(result, projection);
    } catch (error) {
      feed.state = 'invalid';
      feed.issue = error instanceof Invalid ? error.message : 'Could not read the shared files. Check the source app.';
    }
  }
  return result;
}
