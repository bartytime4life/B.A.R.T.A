// Opt in with trusted Purchasing Manager and Operations checkouts.
// Only Purchasing writes outboxes. Workflow receives the temporary site path.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { sourceFor } from '../lib/source.mjs';
import { integrate } from '../lib/integration.mjs';
import { buildReport } from '../src/report.mjs';

const parent = resolve(process.argv[2] ?? join(import.meta.dirname, '../..'));
const operations = join(parent, 'Operations');
const purchasingFolder = existsSync(join(parent, 'purchasing-manager', 'workflow.mjs')) ? 'purchasing-manager' : 'Purchasing Manager';
const purchasing = file => import(pathToFileURL(join(parent, purchasingFolder, file)));
const { initial, apply, reconcile } = await purchasing('workflow.mjs');
const { createOutbox, numberSuppliers } = await purchasing('outbox.mjs');
const { day } = await purchasing('model.mjs');
const { readSnapshot } = await import(pathToFileURL(join(operations, 'src/reader.mjs')));

const site = {
  site: 'purchasing-smoke', name: 'Synthetic workshop', spec: '0.2.3', currency: 'USD',
  time_zone: 'America/Chicago', level: 1, suite: null,
  dropbox: { intake: false, exports: false, backup: false, bridge: false }
};
const buyer = { id: 1, name: 'Test buyer', role: 'Buyer' };
const first = { id: 2, name: 'First reviewer', role: 'Approver' };
const second = { id: 3, name: 'Second reviewer', role: 'Approver' };
const receiver = { id: 4, name: 'Test receiver', role: 'Receiver' };

async function run(root, sql) {
  writeFileSync(join(root, 'site.json'), JSON.stringify(site), { flag: 'wx' });
  const read = await sourceFor({ root, operations });
  const db = initial('blank');
  const outbox = createOutbox(sql, join(root, 'outbox', 'purchasing'), site);
  function publish(actor, command) {
    apply(db, actor, command);
    reconcile(db);
    numberSuppliers(db);
    assert.deepEqual(outbox.stage(db, actor), []);
    outbox.flush();
  }

  const supplier = 'Test Parts';
  const due = day(14);
  publish({ id: 5, name: 'Test admin', role: 'Admin' }, {
    type: 'policy', data: { second: 50, maximum: null, solo: false }
  });
  publish(buyer, { type: 'inventory', data: {
    id: 'VALVE', name: 'Valve', supplier, unit: 'ea', price: 7.5, auto: false,
    lead: 1, multiple: 1, point: 0, target: 10, safety: 0, onHand: 0
  } });
  publish(buyer, { type: 'document', kind: 'PO', data: {
    category: 'Materials', supplier, due, requester: 'Test workshop',
    lines: [{ sku: 'VALVE', item: 'Valve', unit: 'ea', qty: 10, price: 7.5 }]
  } });
  const [order] = db.orders;
  const { id } = order;
  const transition = (actor, status) => publish(actor, { type: 'transition', id, status });
  const receive = qty => publish(receiver, { type: 'receive', id, data: { q0: qty } });

  function verify(internal, published, approvals, received, handoff) {
    assert.equal(order.status, internal);
    const { events } = readSnapshot(root);
    const vendor = events.find(e => e.type === 'vendor' && e.record.name === supplier);
    assert.match(vendor.id, /^VEN-\d{4,9}$/);
    const po = events.filter(e => e.type === 'purchase_order' && e.id === id)
      .sort((a, b) => b.rev - a.rev)[0].record;
    assert.equal(po.vendor, vendor.id);
    assert.equal(po.status, published);
    assert.deepEqual(po.approvers, ['u-2', 'u-3'].slice(0, approvals));
    const [line] = po.lines;
    assert.deepEqual([line.item, line.qty, line.received_qty], ['VALVE', 10, received]);
    const receipts = events.filter(e => e.type === 'receipt' && e.record.purchase_order === id);
    assert.equal(receipts.reduce((n, e) => n + e.record.lines[0].qty, 0), received);

    const { feeds, tasks, outcomes } = read();
    if (handoff === 'approval') assert.equal(outcomes.has('approval:' + id), false);
    if (internal === 'Issued') assert.match(outcomes.get('approval:' + id), /as issued/);
    if (internal === 'Received') assert.match(outcomes.get('inbound:' + id), /as received/);
    assert.equal(feeds.purchasing.state, 'verified');
    const matches = tasks.filter(t => t.id === 'approval:' + id || t.id === 'inbound:' + id);
    assert.deepEqual(matches.map(t => t.id), handoff ? [handoff + ':' + id] : [], internal);
    if (handoff) {
      const [task] = matches;
      assert.equal(task.app, 'purchasing');
      assert.ok(task.refs.includes(id));
      assert.equal(task.due, due);
      const evidence = Object.fromEntries(task.evidence.map(e => [e.label, e.value]));
      assert.equal(evidence['Order status'], published.replaceAll('_', ' '));
      if (handoff === 'approval') assert.equal(evidence['Published approvals'], String(approvals));
      assert.equal(evidence['Line 1 · VALVE'], handoff === 'approval' ? '10 requested' : received + ' of 10 received');
    }
  }

  // What the team sees. An older Purchasing does not say how many approvals are needed.
  function step(title, detail) {
    const snapshot = readSnapshot(root), live = buildReport(snapshot);
    const po = snapshot.events.findLast(e => e.id === id).record;
    if (!Object.hasOwn(po, 'approvals_required')) return;
    const steps = integrate(snapshot, live, { today:live.today, since:'2000-01-01' }).steps
      .filter(s => ['approve','issue'].includes(s.kind) && s.refs.includes(id));
    assert.deepEqual(steps.map(s => s.title), [title]);
    assert.match(steps[0].detail, detail);
  }

  verify('Draft', 'draft', 0, 0, 'approval');
  transition(buyer, 'Pending approval');
  verify('Pending approval', 'pending_approval', 0, 0, 'approval');
  step('Review purchase order', /0 of 2 approvals/);
  transition(first, 'Approved');
  verify('Pending approval', 'pending_approval', 1, 0, 'approval');
  step('Give the next approval', /1 of 2 approvals/);
  assert.throws(() => transition(first, 'Approved'), { status: 403 });
  transition(second, 'Approved');
  // The published status stays the same until issue. Newer files also say that it is approved.
  verify('Approved', 'pending_approval', 2, 0, 'approval');
  step('Issue approved order', /not issued/);
  transition(buyer, 'Issued');
  verify('Issued', 'issued', 2, 0, 'inbound');
  receive(4);
  verify('Partial', 'partially_received', 2, 4, 'inbound');
  receive(6);
  verify('Received', 'received', 2, 10, null);
  console.log('PASS • ' + id + ' • Two reviews, issue, 4 of 10 received, all 10 received. No inbound task remains.');
}

const root = mkdtempSync(join(realpathSync(tmpdir()), 'workflow-purchasing-'));
const sql = new DatabaseSync(':memory:');
try {
  await run(root, sql);
} finally {
  sql.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 4 });
}
