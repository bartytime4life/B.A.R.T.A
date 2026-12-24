// Uses the real Shipping store with its own temporary, fictional four-app site.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sourceFor } from '../lib/source.mjs';
import { integrate } from '../lib/integration.mjs';
import { readSnapshot } from '../src/reader.mjs';
import { buildReport } from '../src/report.mjs';

const parent = resolve(process.argv[2] ?? join(import.meta.dirname, '../..'));
const dock = ['bartytime4life-Shipping---Receiving', 'Shipping---Receiving', 'Shipping & Receiving']
  .find(name => existsSync(join(parent, name, 'test/site.mjs')));
if (!dock) throw Error('Use the runnable Shipping checkout with its test/site.mjs helper.');
const load = path => import(pathToFileURL(join(parent, dock, path)));
const { makeSite } = await load('test/site.mjs');
const { createStore } = await load('store.mjs');
const { place } = await load('snapshot.mjs');

for (const mode of ['vendor', 'customer', 'pickup']) {
  const site = makeSite();
  let store;
  try {
    store = createStore(place(site.env));
    const session = store.first({ name:'Test receiver', login:'receiver', password:randomUUID() });
    const user = store.who(session);
    const act = (command, input) => store.act(user, command, { key:randomUUID(), ...input }, session);
    const state = store.state(user);
    const date = state.today;
    const read = await sourceFor({ root:site.root, operations:join(parent, 'Operations') });
    function view() {
      const snapshot = readSnapshot(site.root);
      const live = buildReport(snapshot);
      const { steps } = integrate(snapshot, live, { today:live.today, since:'2000-01-01' });
      const data = { ...read(), steps };
      for (const app of ['purchasing', 'shipping', 'desk', 'ledger']) {
        assert.equal(data.feeds[app].state, 'verified', app);
      }
      assert.doesNotMatch(JSON.stringify(data), /Topeka|Main St|New Lane|Rim Road|PO 7781/);
      return data;
    }
    function finding(tasks, code, app, refs) {
      const found = tasks.filter(task => task.id.startsWith('finding:' + code + ':'));
      assert.equal(found.length, 1, code);
      assert.equal(found[0].app, app);
      for (const ref of refs) assert.ok(found[0].refs.includes(ref), ref);
    }

    if (mode === 'vendor') {
      const arrival = act('arrival', {
        order:'PO-1001', date, lines:[{ po_line:1, qty:12, damaged_qty:2 }]
      }).id;
      const damaged = work => work.steps.some(t => t.kind === 'damaged' && t.refs[0] === arrival);
      assert.ok(damaged(view()));
      const id = act('vendorReturn', {
        arrival, ship_to:'1 Rim Road', sent:true, date, lines:[{ line:1, qty:2 }]
      }).id;
      const key = 'return:' + id + ':1';
      const sent = view();
      assert.equal(sent.tasks.find(t => t.id === key)?.app, 'purchasing');
      assert.deepEqual(sent.steps.filter(t => ['vendor_return','vendor_credit'].includes(t.kind) && t.refs.includes(id))
        .map(t => t.duty).sort(), ['payables_clerk','receiver']);
      assert.ok(!damaged(sent));
      act('unship', { id, reason:'Vendor retained the stock.' });
      const { tasks, steps } = view();
      assert.ok(damaged({ steps }));
      assert.ok(!tasks.some(t => t.id === key));
      finding(tasks, 'OPS04', 'purchasing', [id, arrival, 'PO-1001']);
      assert.equal(steps.filter(t => t.kind === 'OPS04' && t.refs.includes(id)).length, 1);
      assert.ok(!steps.some(t => ['vendor_return','vendor_credit'].includes(t.kind) && t.refs.includes(id)));
      console.log('PASS • Cancelled vendor return requires one Purchasing review.');
      continue;
    }

    const sale = state.shipping.sales[0], ds = 'DS-0002';
    const shipment = act('shipment', {
      sale:sale.id, ship_to:sale.ship_to, sent:mode === 'customer', date,
      lines:[{ demand_signal:ds, qty:4 }]
    }).id;
    const line = data => data.orders.find(o => o.id === ds);
    if (mode === 'pickup') {
      // Only Shipping checks the actual address. Operations can independently
      // detect the quantity conflict, even though the pack hasn't left yet.
      site.add('demand_signal', ds, r => { r.ship_to = '2 New Lane'; });
      assert.throws(() => act('send', { id:shipment, date }), { status:409 });
      const held = line(view());
      assert.deepEqual([held.packed, held.shipped], [4, 0]);
      site.add('demand_signal', ds, r => { r.qty = 3; });
      const conflict = view();
      finding(conflict.tasks, 'OPS05', 'shipping', [shipment, ds]);
      assert.equal(line(conflict).remaining, null);
      assert.ok(!conflict.tasks.some(t => t.id === 'dispatch:' + ds));
      assert.equal(conflict.steps.filter(t => t.kind === 'OPS05' && t.refs.includes(ds)).length, 1);
      assert.ok(!conflict.steps.some(t => t.key === 'ship:' + ds || t.key === 'send:' + shipment));
      console.log('PASS • Address change held at pickup. One overpack review replaces normal dispatch.');
    } else {
      const arrival = act('customerReturn', {
        shipment, date, lines:[{ line:1, qty:3, damaged_qty:1 }]
      }).id;
      const key = 'return:' + arrival + ':1';
      const before = view();
      assert.equal(before.tasks.find(t => t.id === key)?.app, 'desk');
      assert.ok(before.steps.some(t => t.kind === 'returned' && t.refs.includes(arrival)));
      assert.equal(line(before).remaining, 6);
      site.add('demand_signal', ds, r => {
        r.fulfilled_qty = 1;
        r.shipments = [shipment];
        r.returns = [arrival];
      });
      const after = view();
      assert.equal(after.tasks.find(t => t.id === key)?.app, 'sales');
      assert.ok(after.steps.some(t => t.kind === 'customer_return' && t.refs.includes(arrival)));
      assert.ok(!after.steps.some(t => t.kind === 'returned' && t.refs.includes(arrival)));
      assert.equal(line(after).remaining, 9);
      console.log('PASS • Customer return requires Desk acknowledgment and a Sales decision.');
    }
  } finally {
    store?.close();
    site.remove();
  }
}
