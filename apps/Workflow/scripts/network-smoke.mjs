import {runDemand} from '../lib/run-register.mjs';
// Opt in with trusted sibling checkouts. No live site or service is needed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openBoard } from '../lib/storage.mjs';
import { editTemplate, templates } from '../lib/paperwork.mjs';
import { pathToFileURL } from 'node:url';
import { sourceFor } from '../lib/source.mjs';
import { Accounts } from '../lib/accounts.mjs';
import { Board } from '../lib/board.mjs';
import { integrate } from '../lib/integration.mjs';
import { readSnapshot } from '../src/reader.mjs';
import { buildReport } from '../src/report.mjs';

const parent = resolve(process.argv[2] ?? join(import.meta.dirname, '../..'));
const operations = join(parent, 'Operations');
const purchasingFolder = existsSync(join(parent, 'purchasing-manager', 'workflow.mjs')) ? 'purchasing-manager' : 'Purchasing Manager';
const sales = join(parent, 'Sales', 'scripts', 'suite-smoke.mjs');
const dock = ['bartytime4life-Shipping---Receiving', 'Shipping---Receiving', 'Shipping & Receiving']
  .find(name => existsSync(join(parent, name, 'store.mjs')));
if (!dock) throw Error('A runnable Shipping checkout with store.mjs is required.');
if (!existsSync(sales)) throw Error('Expected Sales/scripts/suite-smoke.mjs in the checkout folder.');

// Sales removes its private test site immediately after verification. Point its
// checkout argument at a temporary layout so we can retain just the published
// inputs at the moment Operations saves its report. All producers, the reader,
// the report builder and the report writer are the original implementations.
function runCompanions(work) {
  for (const name of ['Accounting', 'production-demand-desk', purchasingFolder, dock]) {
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

  // The Sales test used the external Operations checkout. Run the Workflow
  // board on the same publications through its built-in reader and rules.
  const db = openBoard();
  try {
    const accounts = new Accounts(db);
    const manager = await accounts.create({ login:'lead', password:randomUUID() }, true);
    const receiver = await accounts.create({ login:'dock', role:'member', duties:['shipper'], password:randomUUID() });
    const board = new Board(db);
    function refresh() {
      const snapshot = readSnapshot(root);
      const actual=runDemand(snapshot).find(x=>x.sale===order.reference);
      assert.equal(actual?.units,3,'Run register recognizes the published Sales reference and quantity');
      const live = buildReport(snapshot);
      const work = integrate(snapshot, live, { today:live.today, since:'2000-01-01' });
      board.sync(work);
      return work;
    }
    const { sales } = refresh();
    assert.equal(sales.length, 1);
    const [sale] = sales;
    assert.deepEqual([sale.id, sale.reference], [order.id, order.reference]);
    assert.deepEqual(sale.stages.requested, { done:1, total:1 });
    assert.deepEqual(sale.stages.shipped, { done:2, total:3 });
    assert.deepEqual(sale.dispatch, { shipped:2, packed:0, remaining:1 });
    for (const id of [need, request, shipment]) assert.ok(sale.documents.some(d => d.id === id), id);

    function handoff(kind, app) {
      const rows = board.list().filter(t => t.state === 'open' && t.kind === kind);
      assert.equal(rows.length, 1, kind);
      const [task] = rows;
      assert.equal(task.app, app, kind);
      assert.ok(task.sales.includes(order.id), kind);
      return task;
    }
    const review = handoff('review', 'purchasing');
    assert.ok(review.refs.includes(request) && review.refs.includes(need));
    assert.match(review.detail, /5 × TUBE/);
    assert.ok(!board.list().some(t => t.kind === 'request' && t.refs.includes(need)));
    const promise = handoff('promise', 'sales');
    assert.ok(promise.refs.includes(order.reference));
    assert.equal(promise.duty, 'requester');
    assert.ok(handoff('invoice', 'ledger').refs.includes(shipment));
    const packing = handoff('ship', 'shipping');
    assert.match(packing.detail, /1 × KIT/);
    board.change({ action:'assign', id:packing.id, version:packing.version, assignee:receiver.login }, manager, accounts);
    assert.deepEqual(refresh().sales, sales);
    const saved = handoff('ship', 'shipping');
    assert.deepEqual([saved.id, saved.assignee, saved.version], [packing.id, receiver.login, packing.version + 1]);
    assert.equal(board.history(saved.id)[0].actor, manager.login);
    editTemplate(db,{ name:'Packing confirmation', body:'{{sales}} / {{refs}} / {{outcome}}' });
    const [template] = templates(db);
    const submitted = board.change({action:'submitPaper', id:saved.id, version:saved.version,
      template:template.id, revision:template.revision, evidence:'Checked the pick list', outcome:'Pack the last kit'}, receiver, accounts);
    refresh();
    const [sheet] = board.papers();
    board.change({action:'signPaper', id:saved.id, version:submitted.version, paper:sheet.id,
      feedback:'Checked', signature:'Test Lead', consent:true},manager,accounts);
    const [signed] = board.papers(sheet.id);
    assert.ok(signed.form.document.text.includes(order.id));
    assert.ok(signed.form.document.text.includes(saved.refs[0]));
    assert.equal(signed.signature.name,'Test Lead');
    assert.equal(handoff('ship','shipping').assignee,receiver.login);
    assert.deepEqual(read().orders, orders);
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
console.log('PASS • Workflow linked all six apps and signed the packing sheet without changing the assignment.');
