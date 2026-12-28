// Read only site.json and complete, manifested outbox batches. A damaged feed
// contributes no events. Independent modules can still be inspected.
import { hash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readFileSync, realpathSync,
} from 'node:fs';
import { isAbsolute, join, resolve, sep } from 'node:path';
import conventions from '../docs/alignment/conventions.json' with { type: 'json' };
import ids from '../docs/alignment/ids.json' with { type: 'json' };
import ownership from '../docs/alignment/ownership.json' with { type: 'json' };
import fields from '../docs/alignment/records.json' with { type: 'json' };
import statuses from '../docs/alignment/statuses.json' with { type: 'json' };

class Refusal extends Error {}
function check(ok, reason) {
  if (!ok) throw new Refusal(reason);
}
// Never put raw file contents, absolute paths or JSON parser errors in a report.
function reason(error) {
  return error instanceof Refusal ? error.message : 'File could not be read.';
}
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && v.trim().length > 0;
const whole = v => Number.isSafeInteger(v) && v >= 0;
const positive = v => whole(v) && v > 0;
const compatible = v => text(v) && /^0\.2\.\d+$/.test(v);
const stat = path => lstatSync(path, { throwIfNoEntry: false });

function readFile(path) {
  const before = stat(path);
  check(before?.isFile(), 'Missing file, link or non-regular file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const now = fstatSync(fd);
    check(now.isFile() && before.dev === now.dev && before.ino === now.ino,
      'File changed during read. Refresh after publication.');
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

function decode(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Refusal('Invalid UTF-8.'); }
}
function parse(source) {
  try { return JSON.parse(source); }
  catch { throw new Refusal('Invalid JSON.'); }
}

function dataRoot(path) {
  check(text(path) && isAbsolute(path), 'Choose an absolute data root.');
  const dir = resolve(path);
  check(stat(dir)?.isDirectory(), 'The data root must be an existing directory, not a link.');
  const root = realpathSync(dir);
  const synced = /^(?:(?:dropbox|google drive|googledrive|my drive)$|dropbox \(|onedrive|googledrive-)/i;
  check(![root, dir].some(p => p.split(/[\\/]/).some(part => synced.test(part))),
    'Choose a local data root outside synced folders.');
  return root;
}

function siteSettings(root) {
  const s = parse(decode(readFile(join(root, 'site.json'))));
  check(object(s) && compatible(s.spec), 'Expected a 0.2.x site definition.');
  check(text(s.site) && s.site.length <= 40 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.site), 'Invalid site ID.');
  check(text(s.name) && s.name.length <= 80, 'Invalid site name.');
  check(conventions.money.supported_now.includes(s.currency), 'Unsupported site currency.');
  check(text(s.time_zone) && /^(UTC|[A-Za-z_]+(\/[A-Za-z0-9_+-]+){1,2})$/.test(s.time_zone),
    'Expected UTC or an IANA time zone.');
  try { new Intl.DateTimeFormat('en', { timeZone: s.time_zone }); }
  catch { throw new Refusal('Unknown site time zone.'); }
  check([1, 2, 3].includes(s.level) &&
    (s.level === 1 ? s.suite === null : ['microsoft', 'google'].includes(s.suite)),
    'Invalid level or suite.');
  check(object(s.dropbox) && Object.keys(s.dropbox).length === 4 &&
    ['intake', 'exports', 'backup', 'bridge'].every(k => typeof s.dropbox[k] === 'boolean'),
    'Invalid Dropbox switches.');
  return s;
}

function openSite(root) {
  try {
    const path = dataRoot(root);
    return { path, site: siteSettings(path) };
  }
  catch (error) { throw new Error('site.json — ' + reason(error)); }
}
export function readSite(root) {
  return openSite(root).site;
}

const idPatterns = new Map(Object.entries(ids.prefixes).map(([prefix, { record }]) =>
  [record, new RegExp('^' + prefix + '-[0-9]{4,9}$')]));
for (const [type, format] of Object.entries(ids.other_formats)) {
  idPatterns.set(type, new RegExp(format.pattern));
}
const validId = (type, id) => text(id) && idPatterns.get(type)?.test(id);
const validDate = v => text(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  new Date(v).toJSON()?.slice(0, 10) === v;
const timestamp = v => text(v) && /^\d{4}-\d\d-\d\dT[0-2]\d:[0-5]\d:[0-5]\d(?:\.\d+)?Z$/.test(v)
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 19) === v.slice(0, 19);

// Use only the fields defined for this type. 0.2.x producers may add private
// extensions, including fields that mean something else on another record.
const numbers = new Set(['qty', 'fulfilled_qty', 'received_qty', 'damaged_qty', 'price', 'standard_cost', 'available',
  'total', 'tax', 'paid', 'credited', 'amount', 'ordered_qty', 'invoiced_qty', 'ordered_price', 'invoiced_price']);
const references = new Map(Object.entries({
  item: 'item', mr: 'material_requirement', default_vendor: 'vendor', vendor: 'vendor',
  requisition: 'requisition', purchase_order: 'purchase_order', arrival: 'arrival',
  shipment: 'shipment', demand_signal: 'demand_signal', vendor_invoice: 'vendor_invoice', customer: 'customer',
}));
const extensions = {
  ...fields.optional,
  vendor_invoice: ['tax', 'paid', 'credited'],
};

function validateFields(type, r, currency) {
  const required = fields.records[type];
  check(object(r) && required.every(f => Object.hasOwn(r, f)), 'Missing required ' + type + ' fields.');
  for (const key of [...required, ...(extensions[type] ?? [])]) {
    if (!Object.hasOwn(r, key)) continue;
    if (key.endsWith('_date')) {
      if (type === 'shipment' && r[key] === null && !['shipped', 'delivered'].includes(r.status)) continue;
      check(validDate(r[key]), 'Invalid ' + key + '.');
    }
    if (numbers.has(key)) check(whole(r[key]), 'Invalid whole number for ' + key + '.');
    if (key === 'currency') check(r.currency === currency, 'Currency differs from site.');
    if (key === 'line') check(positive(r.line), 'Invalid line number.');
    if (key === 'po_line' && !(type === 'vendor_invoice_line' && r.po_line === null)) {
      check(positive(r.po_line), 'Invalid purchase order line number.');
    }
    if (references.has(key) && r[key] !== null) {
      check(validId(references.get(key), r[key]), 'Invalid reference for ' + key + '.');
    }
  }
  if (['demand_signal', 'material_requirement', 'stock_balance'].includes(type)) {
    check(validId('item', r.item), 'Invalid item ID.');
  }
  if (type === 'demand_signal' && Object.hasOwn(r, 'shipments')) {
    check(Array.isArray(r.shipments) && r.shipments.every(id => validId('shipment', id)) &&
      new Set(r.shipments).size === r.shipments.length, 'Invalid counted shipments.');
  }
  if (type === 'demand_signal' && Object.hasOwn(r, 'returns')) {
    check(Array.isArray(r.returns) && r.returns.every(id => validId('arrival', id)) &&
      new Set(r.returns).size === r.returns.length, 'Invalid counted returns.');
  }
  if (type === 'arrival' && r.kind === 'customer_return') {
    check(r.purchase_order === null && validId('shipment', r.shipment), 'Invalid original customer shipment.');
  }
  if (type === 'shipment' && r.kind === 'vendor_return') {
    check(validId('arrival', r.arrival), 'Missing vendor return arrival.');
  }
  if (type === 'stock_balance') {
    check(text(r.warehouse) && text(r.bin) && r.id === r.item + '@' + r.warehouse + '/' + r.bin,
      'Invalid stock location.');
    check(r.available <= r.qty, 'Available quantity exceeds stock.');
  }
  if (type === 'material_requirement') {
    check(Array.isArray(r.sources) && r.sources.every(id => validId('demand_signal', id)),
      'Invalid requirement sources.');
    if (Object.hasOwn(r, 'stock_from')) check(['purchasing', 'desk'].includes(r.stock_from), 'Unknown stock source.');
  }
  if (required.includes('kind')) check(text(r.kind), 'Missing record kind.');
  if (type === 'payment') check(validId('vendor_invoice', r.vendor_invoice), 'Missing vendor invoice ID.');
  if (type === 'vendor_invoice') check(text(r.vendor_number), 'Missing vendor invoice number.');
  if (type === 'vendor_invoice_line') {
    check(typeof r.description === 'string', 'Invalid bill description.');
    check((r.purchase_order === null) === (r.po_line === null), 'Incomplete order line reference.');
  }
  if (type === 'purchase_order') {
    check(validId('vendor', r.vendor) && Array.isArray(r.approvers), 'Invalid vendor or approvers.');
  }
  if (type === 'receipt' || (type === 'arrival' && r.kind === 'purchase')) {
    check(validId('purchase_order', r.purchase_order), 'Missing purchase order ID.');
  }
  if (type === 'arrival_line') {
    check(r.damaged_qty <= r.qty && Array.isArray(r.serials) && r.serials.every(text)
      && (!r.serials.length || r.serials.length === r.qty),
      'Invalid damage count or serial numbers.');
  }
  if (['vendor', 'item'].includes(type)) check(text(r.name), 'Missing display name.');
  if (type === 'item') check(text(r.base_unit), 'Missing base unit.');
  if (required.includes('lines')) {
    check(Array.isArray(r.lines) && r.lines.length > 0, 'Missing document lines.');
    const lineNumbers = new Set();
    const arrivalLines = new Set();
    for (const line of r.lines) {
      if (fields.records[type + '_line']) validateFields(type + '_line', line, currency);
      else check(object(line), 'Invalid document line.');
      if (line.line != null) {
        check(!lineNumbers.has(line.line), 'Duplicate line number.');
        lineNumbers.add(line.line);
      }
      if (type === 'arrival') {
        check(!arrivalLines.has(line.po_line), 'Duplicate order line on arrival.');
        arrivalLines.add(line.po_line);
      }
      if (type === 'shipment' && r.kind === 'sale') {
        check(positive(line.qty) && validId('item', line.item) && validId('demand_signal', line.demand_signal),
          'Invalid sale shipment item, quantity or demand signal.');
      }
      if ((type === 'arrival' && r.kind === 'customer_return') || (type === 'shipment' && r.kind === 'vendor_return')) {
        check(positive(line.qty) && validId('item', line.item), 'Invalid return item or quantity.');
        if (type === 'shipment') {
          check(line.demand_signal === null && validId('purchase_order', line.purchase_order) &&
            positive(line.po_line), 'Invalid vendor return order line.');
          check(line.serials === undefined || (Array.isArray(line.serials) &&
            line.serials.every(s => text(s) && s.length <= 200) &&
            (!line.serials.length || line.serials.length === line.qty)), 'Invalid vendor return serial numbers.');
        }
      }
    }
  }
}

function validateEvent(event, site, module, type, revisions) {
  check(object(event) && compatible(event.spec) && event.site === site.site &&
    event.module === module && event.type === type, 'Wrong site, module, record type or version.');
  const { id, rev, at, by, record } = event;
  check(object(record) && fields.common.every(k => Object.hasOwn(record, k)) &&
    text(id) && record.id === id, 'Missing or inconsistent record identity.');
  if (idPatterns.has(type)) check(validId(type, id), 'Invalid ' + type + ' ID.');
  check(timestamp(at) && text(by) && at === record.updated_at && by === record.updated_by,
    'Invalid or inconsistent update time or actor.');
  const allowed = type === 'stock_balance' ? ['active', 'inactive'] : statuses.records[type];
  check(text(record.status) && (allowed ? allowed.includes(record.status) : /^[a-z]+(_[a-z]+)*$/.test(record.status)),
    'Invalid record status.');
  const key = type + ':' + id;
  check(positive(rev) && rev === (revisions.get(key) ?? 0) + 1, 'Missing, repeated or out-of-order revision.');
  validateFields(type, record, site.currency);
  revisions.set(key, rev);
}

function listBatches(manifest, site, module, present) {
  check(object(manifest) && compatible(manifest.spec) && manifest.module === module &&
    manifest.site === site.site && Array.isArray(manifest.files), 'Invalid manifest, site, module or version.');
  const batches = manifest.files.map(f => {
    check(object(f) && text(f.name) && positive(f.bytes) && positive(f.records) &&
      text(f.sha256) && /^[a-f0-9]{64}$/.test(f.sha256), 'Invalid manifest entry.');
    const match = /^([a-z]+)\.([a-z]+(?:_[a-z]+)*)\.(\d{6})\.jsonl$/.exec(f.name);
    check(match && match[1] === module, 'Invalid batch filename.');
    const type = match[2];
    check(ownership.records[type]?.owner === module && Array.isArray(fields.records[type]),
      'Unsupported or misassigned record type.');
    return { ...f, type, sequence: Number(match[3]) };
  }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const last = new Map();
  for (const f of batches) {
    check(f.sequence === (last.get(f.type) ?? 0) + 1, f.name + ' — missing or repeated batch number.');
    last.set(f.type, f.sequence);
    check(present.delete(f.name), f.name + ' — listed batch is missing.');
  }
  check(!present.size, 'Unlisted JSONL batch. Refresh after publication.');
  return batches;
}

// Ledger answers three questions about its books beside its batches, without
// sharing the records behind them. The file is replaced and never listed, so a
// problem here withholds those answers and leaves the verified feed alone.
function readBooks(root, site) {
  const path = join(root, 'outbox', 'ledger', 'books.json');
  if (!stat(path)) return null;
  try {
    const b = parse(decode(readFile(path)));
    check(object(b) && compatible(b.spec) && b.site === site.site && b.module === 'ledger' &&
      b.currency === site.currency, 'Wrong site, module, currency or version.');
    const books = {};
    for (const [name, valid] of [
      ['payables', s => Number.isSafeInteger(s.difference)],
      ['inventory', s => Number.isSafeInteger(s.balance) && text(s.account)],
      ['shipments', s => object(s.settled) &&
        Object.entries(s.settled).every(([id, v]) => validId('shipment', id) && typeof v === 'boolean')],
    ]) {
      if (b[name] == null) continue;
      check(object(b[name]) && validDate(b[name].as_of) && valid(b[name]), 'Invalid ' + name + ' summary.');
      books[name] = b[name];
    }
    return books;
  } catch (error) { return { issue: reason(error) }; }
}

const empty = state => ({ state, batches: 0, records: 0, latestAt: null, issues: [], types: [] });

function readModule(root, site, module, capture) {
  const dir = join(root, 'outbox', module);
  const missing = { feed: empty('missing'), events: [] };
  for (const folder of [join(root, 'outbox'), dir]) {
    const info = stat(folder);
    if (!info) return missing;
    check(info.isDirectory(), 'Outbox must be a directory, not a link.');
  }
  const names = readdirSync(dir);
  const present = new Set(names.filter(name => name.endsWith('.jsonl')));
  if (!names.includes('manifest.json')) {
    check(!present.size, 'Missing manifest.json for existing batches.');
    return missing;
  }
  const path = join(dir, 'manifest.json');
  const raw = readFile(path);
  const batches = listBatches(parse(decode(raw)), site, module, present);
  const events = [];
  const revisions = new Map();
  let latestAt = null;
  for (const batch of batches) {
    let row = 0;
    try {
      const body = readFile(join(dir, batch.name));
      check(body.length === batch.bytes, 'Byte count mismatch.');
      check(hash('sha256', body) === batch.sha256, 'SHA-256 mismatch.');
      capture?.set(batch.name, body);
      const source = decode(body);
      check(!source.includes('\r'), 'Expected LF line endings.');
      const lines = source.replace(/\n$/, '').split('\n');
      check(lines.length === batch.records, 'Record count mismatch.');
      for (const line of lines) {
        row++;
        const event = parse(line);
        validateEvent(event, site, module, batch.type, revisions);
        events.push({ ...event, batch: batch.name });
        // Preserve the sub-millisecond precision of Ledger's UTC timestamps.
        if (!latestAt || event.at.slice(0, -1) > latestAt.slice(0, -1)) latestAt = event.at;
      }
    } catch (error) {
      throw new Refusal(batch.name + (row ? ' line ' + row : '') + ' — ' + reason(error));
    }
  }
  check(raw.equals(readFile(path)), 'Manifest changed during read. Refresh after publication.');
  capture?.set('manifest.json', raw);
  return {
    feed: { state: 'verified', batches: batches.length, records: revisions.size, latestAt, issues: [],
      types: [...new Set(batches.map(f => f.type))] },
    events,
  };
}

// Return only bytes that passed the normal report reader, in publish order.
export function captureOutbox(root, expectedSite, module) {
  const { site, path } = openSite(root);
  check(site.site === expectedSite && ownership.modules.includes(module), 'Unexpected export site or publisher.');
  const files = new Map();
  const { feed } = readModule(path, site, module, files);
  check(feed.state === 'verified', 'Missing local outbox.');
  return { files, records: feed.records };
}

export function readSnapshot(root) {
  const { site, path } = openSite(root);
  return readFeeds(path, site);
}

// A portable export contains only outboxes. The local installation supplies
// the trusted site identity. Never use a synced folder as a live data root.
export function readExport(root, folder, localFeeds = {}) {
  const site = readSite(root);
  check(isAbsolute(folder) && stat(folder)?.isDirectory(), 'Choose an existing absolute export folder, not a link.');
  const snapshot = readFeeds(folder, site);
  const incomplete = Object.entries(snapshot.feeds)
    .filter(([name, f]) => f.state !== 'verified' || (!f.records &&
      !(localFeeds[name]?.state === 'verified' && localFeeds[name].records === 0)))
    .map(([name, f]) => name + ' (' + (f.state === 'verified' ? 'empty' : f.state) + ')');
  check(!incomplete.length, 'Export incomplete: ' + incomplete.join(', '));
  const exportId = hash('sha256', JSON.stringify(snapshot.events));
  const path = join(folder, 'controls.json');
  if (!stat(path)) return { ...snapshot, exportId };
  const c = parse(decode(readFile(path)));
  check(object(c) && c.site === site.site && c.currency === site.currency &&
    c.exportId === exportId && validDate(c.asOf), 'Control evidence does not match this export.');
  for (const field of ['payables', 'inventory']) {
    if (!Object.hasOwn(c, field)) continue;
    const pair = c[field];
    check(object(pair) && Number.isSafeInteger(pair.ledger) && Number.isSafeInteger(pair.source),
      'Control totals must be integer minor units.');
  }
  const ids = type => new Set(snapshot.events.filter(e => e.type === type).map(e => e.id));
  for (const [field, type, acceptable] of [
    ['approvers', 'payment', v => text(v) && v === v.trim()],
    ['invoiced', 'shipment', v => typeof v === 'boolean'],
  ]) {
    if (!Object.hasOwn(c, field)) continue;
    const known = ids(type);
    check(object(c[field]) && Object.entries(c[field]).every(([id, value]) => known.has(id) && acceptable(value)),
      'Unknown record or invalid control evidence.');
  }
  for (const e of snapshot.events) {
    if (e.type === 'payment' && e.record.approved_by && c.approvers?.[e.id]) {
      check(e.record.approved_by === c.approvers[e.id], 'Approval evidence conflicts with Ledger.');
    }
  }
  return { ...snapshot, exportId, controls: c };
}

// Select one complete snapshot. A synced copy must never supersede newer
// local revisions, hide local verification failures or combine two histories.
export function readProduction(root, folder) {
  const local = readSnapshot(root);
  if (!folder) return local;
  try {
    check(!Object.values(local.feeds).some(f => f.state === 'invalid'), 'Local feed failed verification.');
    const remote = readExport(root, folder, local.feeds);
    check(isDeepStrictEqual(local.site, remote.site), 'Local site changed during refresh.');
    const key = e => JSON.stringify([e.module, e.type, e.id, e.rev]);
    const revisions = new Map(remote.events.map(e => [key(e), e]));
    check(local.events.every(e => isDeepStrictEqual(e, revisions.get(key(e)))),
      'Drive is behind or conflicts with local records.');
    const empty = Object.keys(remote.feeds).filter(name => !remote.feeds[name].records);
    // Exports carry batches only. Ledger's summary comes from this site.
    if (local.books) remote.books = local.books;
    else delete remote.books;
    const message = 'Reading all four feeds from Google Drive.' +
      (empty.length ? ' No records published by ' + empty.join(', ') + '.' : '');
    return { ...remote, drive: { active: true, message } };
  } catch (error) {
    return { ...local, drive: { active: false, message: 'Using local feeds. ' + reason(error) } };
  }
}

function readFeeds(path, site) {
  const feeds = {};
  const events = [];
  for (const module of ownership.modules) {
    try {
      const result = readModule(path, site, module);
      feeds[module] = result.feed;
      for (const event of result.events) events.push(event);
    } catch (error) {
      feeds[module] = { ...empty('invalid'), issues: [reason(error)] };
    }
  }
  const books = feeds.ledger.state === 'verified' ? readBooks(path, site) : null;
  return { site, feeds, events, ...(books && { books }) };
}

// Observation only. Reuse the full reader's path, manifest, identity and
// schema rules. A cursor is never permission to approve cached records.
// A private token limits reuse to one observer feed. Never cache file stamps.
const indexes=new WeakMap();
export function observePublisher(root,expected,module,token) {
  const {path,site}=openSite(root);
  check(isDeepStrictEqual(site,expected)&&ownership.modules.includes(module),'Publisher or site changed.');
  const out=join(path,'outbox'),dir=join(out,module);
  check(stat(out)?.isDirectory()&&stat(dir)?.isDirectory(),'Publisher directory unavailable.');
  const pathOfManifest=join(dir,'manifest.json');
  const stamp=(file,bytes)=>{
    const s=lstatSync(file,{bigint:true});
    check(s.isFile(),'Publisher file unavailable.');
    if(file===pathOfManifest) check(s.size<=4194304n,'Manifest exceeds observer budget.');
    if(bytes!==undefined) check(s.size===BigInt(bytes),'Check batch size or split publication.');
    return s.dev+':'+s.ino+':'+s.size+':'+s.mtimeNs+':'+s.ctimeNs;
  };
  const before=stamp(pathOfManifest);
  const raw=readFile(pathOfManifest);
  const present=new Set();
  for(const name of readdirSync(dir)) if(name.endsWith('.jsonl')) present.add(name);
  let index=token&&indexes.get(token);
  if(!index||index.dir!==dir||index.site!==site.site||index.before!==before||!raw.equals(index.raw)) {
    const batches=listBatches(parse(decode(raw)),site,module,present);
    // Only fully validated single-component names enter this path index.
    index={dir,site:site.site,before,raw,batches,paths:batches.map(b=>dir+sep+b.name)};
    if(token) indexes.set(token,index);
  } else {
    // Even if manifest bytes are unchanged, reject missing or unlisted files.
    for(const b of index.batches) check(present.delete(b.name),'Listed batch is missing.');
    check(!present.size,'Unlisted JSONL batch.');
  }
  const entries=index.batches.map((b,i)=>{
    check(b.bytes<=8388608&&b.records<=10000,'Check batch size or split publication.');
    const {name,type,sequence,sha256,bytes,records}=b;
    return {name,type,sequence,sha256,bytes,records,stamp:stamp(index.paths[i],bytes)};
  });
  function stable() {
    check(stamp(pathOfManifest)===before,'Publisher changed during observation.');
  }
  stable();
  return {entries,stable,visit(batch,revisions,accept) {
    check(entries.includes(batch),'Unexpected batch.');
    const file=join(dir,batch.name),body=readFile(file);
    check(body.length===batch.bytes&&hash('sha256',body)===batch.sha256,'Batch checksum mismatch.');
    const source=decode(body),lines=source.replace(/\n$/,'').split('\n');
    check(!source.includes('\r')&&lines.length===batch.records,'Batch framing mismatch.');
    for(const line of lines) {
      const event=parse(line);
      validateEvent(event,site,module,batch.type,revisions);
      accept(event);
    }
    check(stamp(file)===batch.stamp,'Batch changed during observation.');
    stable();
  }};
}
