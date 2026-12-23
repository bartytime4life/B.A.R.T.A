import { randomUUID } from 'node:crypto';
import { demandPayloads, sendSale } from './demand.mjs';

export class Problem extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export function requireThat(ok, message, status) {
  if (!ok) throw new Problem(message, status);
}

function field(value = '', max, name, required = false) {
  requireThat(typeof value === 'string' && value.trim().length <= max && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value),
    'Check ' + name + ' (up to ' + max + ' characters).');
  requireThat(!required || value.trim(), 'Enter ' + name + '.');
  return value.trim();
}

export function details(input) {
  const customer = field(input.customer, 120, 'customer name', true);
  const customerId = field(input.customerId, 13, 'Ledger number');
  const dueDate = field(input.dueDate, 10, 'due date', true);
  const shipTo = field(input.shipTo, 300, 'delivery address');
  const po = field(input.po, 60, 'customer PO');
  const notes = field(input.notes, 1200, 'internal notes');
  requireThat(!customerId || /^CUS-\d{4,9}$/.test(customerId), 'Choose a valid Ledger customer.');
  requireThat(/^\d{4}-\d{2}-\d{2}$/.test(dueDate) && Number.isFinite(Date.parse(dueDate)) &&
    new Date(dueDate).toISOString().startsWith(dueDate), 'Enter a real due date.');
  requireThat(Array.isArray(input.lines) && input.lines.length >= 1 && input.lines.length <= 50, 'Use 1 to 50 product lines.');
  const products = new Set();
  let total = 0;
  const lines = input.lines.map((line, i) => {
    const item = field(line?.item, 120, 'a finished product', true);
    requireThat(!products.has(item), 'Combine quantities for the same finished product.');
    products.add(item);
    const { qty, price } = line;
    requireThat(Number.isInteger(qty) && qty > 0 && qty <= 1e9, 'Enter a positive whole quantity on line ' + (i+1) + '.');
    requireThat(Number.isInteger(price) && price >= 0 && price <= 1e9, 'Check the unit price on line ' + (i+1) + '.');
    total += qty * price;
    requireThat(Number.isSafeInteger(total) && total <= 999999999999, 'Order total exceeds $9,999,999,999.99.');
    return { item, qty, price };
  });
  return { customer, customerId, dueDate, shipTo, po, notes, lines, total };
}

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}

function checkCustomer(order, feed) {
  if (!order.customerId) return;
  requireThat(feed.customers.some(c => c.id === order.customerId && c.name === order.customer),
    'Verify the active customer and name in Ledger. Refresh its shared list before continuing.', 409);
}

export class Orders {
  constructor(db) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS orders (
      number INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, version INTEGER NOT NULL,
      request TEXT UNIQUE NOT NULL, record TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS history (
      id TEXT REFERENCES orders(id), version INTEGER, at TEXT NOT NULL,
      actor TEXT NOT NULL, event TEXT NOT NULL, PRIMARY KEY(id, version)
    )`);
    // A restart during delivery leaves the same immutable line IDs for retry.
    for (const order of this.list()) if (order.stage === 'sending') {
      order.stage = 'retry';
      order.issue = 'Sales restarted before all lines were acknowledged. Retry with the original IDs.';
      this.write(order, 'System', 'Handoff interrupted');
    }
  }
  list() {
    return this.db.prepare('SELECT record FROM orders ORDER BY number DESC').all().map(r => JSON.parse(r.record));
  }
  history(id) {
    return this.db.prepare('SELECT version, at, actor, event FROM history WHERE id = ? ORDER BY version DESC').all(id);
  }
  get({ id, version }) {
    requireThat(typeof id === 'string', 'Choose an order.');
    const row = this.db.prepare('SELECT * FROM orders WHERE id=?').get(id);
    requireThat(row, 'Order not found.', 404);
    requireThat(row.version === version, 'This order changed. Refresh and check it before trying again.', 409);
    return JSON.parse(row.record);
  }
  write(order, actor, event) {
    return transaction(this.db, () => {
      const current = order.version;
      order.version++;
      order.updated = new Date().toISOString();
      const result = this.db.prepare('UPDATE orders SET version=?, record=? WHERE id=? AND version=?')
        .run(order.version, JSON.stringify(order), order.id, current);
      requireThat(result.changes, 'Order changed. Refresh and review it.', 409);
      this.db.prepare('INSERT INTO history VALUES (?,?,?,?,?)').run(order.id, order.version, order.updated, actor, event);
      return order;
    });
  }
  create(input, actor, feed) {
    const request = field(input.request, 64, 'request ID', true);
    const data = details(input);
    checkCustomer(data, feed);
    return transaction(this.db, () => {
      const previous = this.db.prepare('SELECT record FROM orders WHERE request=?').get(request);
      if (previous) {
        const order = JSON.parse(previous.record);
        requireThat(JSON.stringify(details(order)) === JSON.stringify(data), 'This request ID is already in use.', 409);
        return order;
      }
      const number = this.db.prepare('SELECT COALESCE(MAX(number),1000)+1 AS n FROM orders').get().n;
      const id = 'SO-' + number;
      const key = randomUUID();
      const now = new Date().toISOString();
      const order = { ...data, id, key, reference: id + '-' + key.slice(0,8), version: 1,
        stage: 'quote', created: now, updated: now, owner: actor, accepted: 0, issue: '' };
      this.db.prepare('INSERT INTO orders VALUES (?,?,?,?,?)').run(number, id, 1, request, JSON.stringify(order));
      this.db.prepare('INSERT INTO history VALUES (?,?,?,?,?)').run(id, 1, now, actor, 'Quote created');
      return order;
    });
  }
  change(input, actor, feed) {
    const order = this.get(input);
    const allowed = { quote: ['edit','confirm','cancel'], confirmed: ['revise','cancel'] };
    requireThat(allowed[order.stage]?.includes(input.action), 'This change is unavailable at this stage.', 409);
    switch (input.action) {
      case 'edit':
        Object.assign(order, details(input));
        checkCustomer(order, feed);
        return this.write(order, actor, 'Quote updated');
      case 'confirm':
        checkCustomer(order, feed);
        order.stage = 'confirmed';
        return this.write(order, actor, 'Order confirmed');
      case 'revise':
        order.issue = '';
        order.stage = 'quote';
        return this.write(order, actor, 'Reopened for revision');
      case 'cancel':
        order.stage = 'cancelled';
        return this.write(order, actor, 'Cancelled before handoff');
    }
  }
  async send(input, actor, feed, config, deliver = sendSale) {
    const o = this.get(input);
    requireThat(['confirmed','retry'].includes(o.stage), 'Confirm the order first or check its current status.', 409);
    requireThat(config?.deskId && config.token, 'Connect Production Demand Desk first.', 409);
    const target = JSON.stringify([feed.site?.site ?? null, config.deskId, config.port]);
    requireThat(!o.target || o.target === target, 'Restore the original site, desk ID and port before retrying.', 409);
    if (!o.target) checkCustomer(o, feed);
    const messages = demandPayloads({ ...o, id: o.reference }, config.deskId);
    const firstAttempt = !o.target;
    o.target = target;
    o.stage = 'sending';
    o.issue = '';
    this.write(o, actor, 'Sending to Demand Desk');
    for (let i = o.accepted; i < messages.length; i++) {
      let result;
      try {
        result = await deliver(messages[i], config);
      } catch (error) {
        // A lost response is ambiguous. Never edit a possibly booked line.
        if (firstAttempt && i === 0 && error.rejected) {
          delete o.target;
          o.stage = 'confirmed';
        } else o.stage = 'retry';
        o.issue = 'Line ' + (i + 1) + ' · ' + error.message;
        return this.write(o, actor, o.issue);
      }
      o.accepted++;
      if (o.accepted === messages.length) o.stage = 'sent';
      this.write(o, actor, 'Line ' + (i+1) + (result.duplicate ? ' already recorded by Desk' : ' accepted by Desk'));
    }
    return o;
  }
}

// Match only the unique order reference and exact product. Desk fulfillment
// can already include dock shipments, so never add the two counts together.
export function tracked(order, feed) {
  const { key, target, ...view } = order;
  const sales = feed.sales.filter(s => s.orderReference === order.reference);
  const signals = [];
  let review = false;
  for (const l of order.lines) {
    const matches = sales.filter(s => s.description === l.item);
    if (matches.length > 1) review = true;
    if (matches.length !== 1) continue;
    const s = matches[0];
    if ((s.customer || '') !== order.customerId || s.qty !== l.qty || s.price !== l.price ||
        s.currency !== 'USD' || s.dueDate !== order.dueDate || !['confirmed','fulfilled'].includes(s.status)) review = true;
    if (s.fulfilledQty > s.qty || (s.status === 'fulfilled' && s.fulfilledQty !== s.qty) || s.returns?.length) review = true;
    signals.push(s);
  }
  if (sales.length !== signals.length) review = true;
  const shipments = feed.shipments.flatMap(s => {
    const lines = s.lines.filter(l => signals.some(v => v.id === l.demandSignal));
    if (!lines.length) return [];
    if (s.status === 'cancelled' || order.customerId !== (s.customer || '')) review = true;
    for (const line of lines) {
      const signal = signals.find(v => v.id === line.demandSignal);
      if (line.item !== signal.item || line.stockModule !== 'desk') review = true;
    }
    return [{ ...s, lines }];
  });
  // Count dispatched units once. When Desk identifies the exact shipments
  // already included in fulfillment, only the remaining dispatches are extra.
  for (const signal of signals) {
    let dispatched = 0, counted = 0, packed = 0;
    const seen = new Set();
    for (const s of shipments) {
      const units = s.lines.filter(l => l.demandSignal === signal.id).reduce((n,l) => n + l.qty, 0);
      if (!units) continue;
      if (s.status === 'packed') packed += units;
      if (!['shipped','delivered'].includes(s.status)) continue;
      dispatched += units;
      seen.add(s.id);
      if (signal.shipments?.includes(s.id)) counted += units;
    }
    if (packed + dispatched > signal.qty) review = true;
    if (signal.shipmentsKnown) {
      if (signal.shipments.some(id => !seen.has(id)) ||
          (signal.fulfilledQty != null && (counted > signal.fulfilledQty ||
            signal.fulfilledQty + dispatched - counted + packed > signal.qty))) review = true;
    } else if (signal.fulfilledQty && dispatched) review = true;
  }
  const filled = !review && signals.length === order.lines.length && signals.every(s => s.status === 'fulfilled');
  // A net requirement can cover several orders and a forecast. Show it once,
  // and never attribute its whole quantity to each of the contributing sales.
  const materials = (feed.requirements ?? []).flatMap(({ sources, ...mr }) => {
    if (!signals.some(s => sources.includes(s.id))) return [];
    const documents = (feed.purchases ?? []).filter(doc =>
      doc.lines.some(l => l.mr === mr.id && l.item === mr.item)).map(({ id,status }) => ({ id,status }));
    return [{ ...mr, shared:sources.length > 1, documents }];
  });
  return { ...view, signals, shipments, materials, review, filled };
}
