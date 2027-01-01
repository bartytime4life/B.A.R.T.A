// Customers brought in with the Switch to B.A.R.T.A guide. They fill in quotes in Sales only.
// Accounting still owns customer numbers: where it shares a customer with the same name, its record comes first.
import { requireThat, transaction } from './orders.mjs';

// An address fills in a quote's delivery address, so it has the same limit.
const limits = { name:100, email:254, phone:60, address:300, terms:100 };
const words = { email:'email', phone:'phone', address:'address', terms:'payment terms' };
const details = Object.keys(words);
const key = name => String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

function clean(row, label) {
  requireThat(row && typeof row === 'object' && !Array.isArray(row), label + ' is not a customer.');
  const result = {};
  for (const [f, max] of Object.entries(limits)) {
    const value = row[f] ?? '';
    requireThat(typeof value === 'string' && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value), label + ' has ' + f + ' text that can’t be read.');
    result[f] = value.trim().replace(/\s+/g, ' ');
    requireThat(result[f].length <= max, label + '’s ' + f + ' is longer than ' + max + ' characters.');
  }
  requireThat(result.name, label + ' has no name.');
  return result;
}

export class Customers {
  constructor(db, orders) {
    this.db = db;
    this.orders = orders;
    db.exec(`CREATE TABLE IF NOT EXISTS customers (
      key TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL, record TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS customer_imports (number INTEGER PRIMARY KEY, record TEXT NOT NULL)`);
  }
  list() {
    return this.db.prepare('SELECT id, record FROM customers ORDER BY key').all().map(r => ({ id:r.id, ...JSON.parse(r.record) }));
  }
  imports() {
    return this.db.prepare('SELECT number, record FROM customer_imports ORDER BY number').all().map(r => ({ number:r.number, ...JSON.parse(r.record) }));
  }
  last() { return this.imports().findLast(i => !i.undone) ?? null; }
  put(customer) {
    const { id, ...record } = customer;
    this.db.prepare('INSERT INTO customers VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET record=excluded.record').run(key(record.name), id, JSON.stringify(record));
  }
  // What an import would do. The review shows it, and the import works it out again.
  plan(input) {
    requireThat(Array.isArray(input.customers) && input.customers.length, 'There are no customers to import.');
    requireThat(input.customers.length <= 5000, 'One import can hold 5,000 customers.');
    const here = new Map(this.list().map(c => [key(c.name), c])), before = new Map(), seen = new Set();
    for (const past of this.imports()) if (!past.undone)
      for (const { name, now } of [...past.added, ...past.changed]) before.set(key(name), { ...before.get(key(name)), ...now });
    const plan = { add:[], change:[], same:0, kept:[] };
    input.customers.forEach((row, i) => {
      const next = clean(row, 'Row ' + (i + 1)), k = key(next.name), old = here.get(k);
      requireThat(!seen.has(k), next.name + ' is in the list twice.');
      seen.add(k);
      if (!old) return plan.add.push(next);
      const now = {}, last = before.get(k) ?? {};
      let kept = false;
      // A blank says nothing. A detail corrected or cleared in Sales since the last import stays.
      for (const f of details) if (next[f] && next[f] !== old[f]) {
        if (old[f] === (last[f] ?? '')) now[f] = next[f];
        else if (next[f] !== last[f]) kept = true;
      }
      if (kept) plan.kept.push(old.name);
      if (Object.keys(now).length) plan.change.push({ name:old.name, was:Object.fromEntries(Object.keys(now).map(f => [f, old[f]])), now });
      else plan.same++;
    });
    return plan;
  }
  bring(input, actor) {
    requireThat(typeof input.source === 'string', 'Say where the list comes from.');
    return transaction(this.db, () => {
      const plan = this.plan(input);
      // Someone else may have imported or corrected something while the review was open.
      requireThat(input.expect === signature(plan), 'The customers here changed. Check the list again before importing.', 409);
      if (!plan.add.length && !plan.change.length) return plan;
      const number = this.db.prepare('SELECT COALESCE(MAX(number),0)+1 AS n FROM customer_imports').get().n;
      plan.add.forEach((c, i) => this.put({ id:'own-' + number + '-' + (i + 1), ...c }));
      const here = new Map(this.list().map(c => [key(c.name), c]));
      for (const { name, now } of plan.change) this.put({ ...here.get(key(name)), ...now });
      this.db.prepare('INSERT INTO customer_imports VALUES (?,?)').run(number, JSON.stringify({
        source:input.source.trim().slice(0,60) || 'your files', at:new Date().toISOString(), by:actor,
        added:plan.add.map(({ name, ...now }) => ({ name, now })), changed:plan.change }));
      return plan;
    });
  }
  // One customer typed in by hand. It isn't part of any import, so undoing an import leaves it.
  add(input, known = []) {
    return transaction(this.db, () => {
      const next = clean(input, 'The customer');
      requireThat(![...this.list(), ...known].some(c => key(c.name) === key(next.name)), next.name + ' is already a customer.', 409);
      const made = this.db.prepare("SELECT COALESCE(MAX(CAST(substr(id,7) AS INTEGER)),0)+1 AS n FROM customers WHERE id LIKE 'own-0-%'").get().n;
      this.put({ id:'own-0-' + made, ...next });
      return { id:'own-0-' + made };
    });
  }
  correct(input) {
    return transaction(this.db, () => {
      const old = this.list().find(c => c.id === input.id);
      requireThat(old, 'Customer not found.', 404);
      requireThat(details.every(f => input.was?.[f] === old[f]), 'This customer changed. Close this and open it again.', 409);
      this.put({ ...clean({ ...input, name:old.name }, old.name), id:old.id });
    });
  }
  // Takes back the newest import. A customer with an order, or corrected since, stays and is named.
  undo(input) {
    return transaction(this.db, () => {
      const last = this.last();
      requireThat(last && last.number === input.number, 'There is no such import to undo. Refresh and check again.', 409);
      const here = new Map(this.list().map(c => [key(c.name), c])), kept = new Set();
      const used = new Set(this.orders.list().filter(o => o.stage !== 'cancelled').map(o => key(o.customer)));
      let removed = 0;
      for (const { name, was, now } of last.changed) {
        const c = here.get(key(name));
        if (!c) continue;
        for (const f of Object.keys(was)) if (c[f] === now[f]) c[f] = was[f]; else kept.add(c.name);
        this.put(c);
      }
      for (const { name, now } of last.added) {
        const c = here.get(key(name));
        if (!c) continue;
        if (used.has(key(name)) || details.some(f => c[f] !== now[f])) kept.add(c.name);
        else { this.db.prepare('DELETE FROM customers WHERE key=?').run(key(name)); removed++; }
      }
      const { number, ...record } = last;
      this.db.prepare('UPDATE customer_imports SET record=? WHERE number=?').run(JSON.stringify({ ...record, undone:new Date().toISOString() }), number);
      return { removed, kept:[...kept] };
    });
  }
}

export const signature = plan => JSON.stringify([plan.add.map(c => c.name), plan.change, plan.kept]);
export const changeText = ({ name, was, now }) => name + ': ' +
  Object.keys(now).map(f => words[f] + ' ' + (was[f] || 'blank') + ' becomes ' + now[f]).join(', ');

// Accounting's shared customers first, with the contact details only Sales has. Then the ones only Sales has.
export function together(shared, own) {
  const mine = new Map(own.map(c => [key(c.name), c])), matched = new Set();
  const rows = shared.map(c => {
    const { id, name, ...own } = mine.get(key(c.name)) ?? {};
    if (id) matched.add(id);
    return id ? { ...own, ...c, address:c.address || own.address, ownId:id, own } : c;
  });
  return [...rows, ...own.filter(c => !matched.has(c.id)).map(({ id, name, ...own }) => ({ id, name, ...own, termsDays:null, ownId:id, own }))];
}
