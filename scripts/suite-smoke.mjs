// Opt in with trusted sibling checkouts. No live site or service is needed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { sourceFor } from '../lib/source.mjs';
import { Store } from '../lib/store.mjs';

const parent = resolve(process.argv[2] ?? join(import.meta.dirname, '../..'));
const operations = join(parent, 'Operations');
const sales = join(parent, 'Sales', 'scripts', 'suite-smoke.mjs');
const dock = ['bartytime4life-Shipping---Receiving', 'Shipping---Receiving']
  .find(name => existsSync(join(parent, name, 'store.mjs')));
if (!dock) throw Error('A runnable Shipping checkout with store.mjs is required.');
if (!existsSync(sales)) throw Error('Expected Sales/scripts/suite-smoke.mjs in the checkout folder.');

// Sales removes its private test site immediately after verification. Point its
// checkout argument at a temporary layout so we can retain just the published
// inputs at the moment Operations saves its report. All producers, the reader,
// the report builder and the report writer are the original implementations.
function runCompanions(work) {
  for (const name of ['Accounting', 'production-demand-desk', 'purchasing-manager', dock]) {
    const target = join(parent, name);
    if (!existsSync(target)) throw Error('Missing checkout: ' + name);
    symlinkSync(target, join(work, name), process.platform === 'win32' ? 'junction' : 'dir');
  }
  const src = join(work, 'Operations', 'src');
  mkdirSync(src, { recursive: true });
  const moduleURL = name => JSON.stringify(pathToFileURL(join(operations, 'src', name)).href);
  for (const name of ['reader.mjs', 'report.mjs']) {
    writeFileSync(join(src, name), 'export * from ' + moduleURL(name) + ';\n');
  }
  writeFileSync(join(src, 'watch.mjs'), `
    import { cpSync } from 'node:fs';
    import { join } from 'node:path';
    import { saveReport as save } from ${moduleURL('watch.mjs')};
    export function saveReport(root, report) {
      if (report.site.site !== 'sales-smoke') throw Error('Expected the synthetic Sales test site.');
      const result = save(root, report);
      for (const name of ['site.json', 'outbox']) {
        cpSync(join(root, name), new URL('../../capture/' + name, import.meta.url), { recursive: true });
      }
      return result;
    }
  `);
  execFileSync(process.execPath, [sales, work], {
    stdio: 'inherit', timeout: 120_000,
    env: { ...process.env, TMPDIR: work, TEMP: work, TMP: work }
  });
}

async function verify(root) {
  const read = await sourceFor({ root, operations });
  const { site, tasks, orders, feeds, salesCount } = read();
  assert.equal(site.site, 'sales-smoke');
  for (const app of ['desk', 'purchasing', 'shipping', 'ledger']) assert.equal(feeds[app].state, 'verified', app);
  assert.equal(salesCount, 1);
  assert.equal(orders.length, 1);
  const [order] = orders;
  assert.match(order.reference, /^SO-\d+-[0-9a-f]{8}$/);
  assert.deepEqual([order.item, order.qty, order.shipped, order.packed, order.remaining], ['KIT', 3, 2, 0, 1]);
  const related = prefix => {
    const refs = order.refs.filter(id => id.startsWith(prefix + '-'));
    assert.equal(refs.length, 1, 'Expected one linked ' + prefix);
    return refs[0];
  };
  const need = related('MR'), request = related('PR'), shipment = related('SH');
  const db = new DatabaseSync(':memory:');
  try {
    const store = new Store(db, site.site);
    const board = store.list(tasks);
    function handoff(id, app) {
      const task = board.find(row => row.id === id);
      assert.equal(task?.app, app, id);
      assert.ok(task.refs.includes(order.reference) && task.refs.includes(order.id), id);
      return task;
    }
    const purchase = handoff('request:' + request, 'purchasing');
    assert.ok(purchase.refs.includes(need));
    assert.equal(purchase.evidence[0].value, '5 × TUBE');
    assert.ok(!board.some(row => row.id === 'need:' + need), 'Already requested');
    handoff('sales:' + order.reference, 'sales');
    handoff('billing:' + shipment, 'ledger');
    const packing = handoff('dispatch:' + order.id, 'shipping');
    assert.ok(packing.refs.includes(shipment));
    store.save(tasks, { ...packing, owner: 'Dock', status: 'doing', note: 'Check the last kit.' }, 'Shift lead');
    const next = read();
    assert.deepEqual(next.orders, orders);
    const saved = store.list(next.tasks).find(row => row.id === packing.id);
    assert.deepEqual([saved.owner, saved.status, saved.version, saved.changed], ['Dock', 'doing', 1, false]);
    assert.equal(store.history(packing.id)[0].actor, 'Shift lead');
    assert.doesNotMatch(JSON.stringify({ tasks, orders }), /Prairie Bench|1 Test Lane|"(?:price|amount|customer|ship_to)":/);
  } finally {
    db.close();
  }
}

const work = mkdtempSync(join(realpathSync(tmpdir()), 'workflow-suite-'));
try {
  runCompanions(work);
  await verify(join(work, 'capture'));
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 4 });
}
console.log('PASS • Workflow linked all six apps and retained the assignment after refresh.');
