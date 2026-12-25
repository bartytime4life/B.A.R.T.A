// Optional Workflow check through its HTTP API. All accounts, exports and
// tasks belong to this disposable run.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { waitingOrders } from '../lib/waiting.mjs';
import { ordersCsv } from '../public/orders-csv.js';

export async function checkWorkflow({ directory, root, reference, signal, need, request, shipment, pendingOrders, sentOrders }) {
  const site = realpathSync(root);
  assert.ok(dirname(site) === realpathSync(tmpdir()) && basename(site).startsWith('sales-suite-'),
    'Workflow check requires a temporary Sales suite site.');
  assert.equal(JSON.parse(readFileSync(join(site,'site.json'),'utf8')).site, 'sales-smoke');
  const { buildServer } = await import(pathToFileURL(join(directory, 'server.mjs')));
  // Use Workflow's in-memory board. Its private database must stay outside
  // both the shared data root and the application directory.
  const folder = mkdtempSync(join(realpathSync(tmpdir()), 'sales-export-'));
  const salesFile = join(folder, 'Sales-orders.csv');
  let server;
  try {
    // A confirmed export can be out of date by the time Workflow reads it.
    // Compare it to the same order's live Desk reference before clearing it.
    writeFileSync(salesFile, ordersCsv(pendingOrders), {flag:'wx', mode:0o600});
    server = buildServer({ root:site, links:{}, salesFile });
    await once(server.listen(0,'127.0.0.1'), 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    let cookie = '';
    async function api(route, body, status = 200) {
      const req = httpRequest(origin + '/api/' + route, {
        method:body ? 'POST' : 'GET', agent:false, signal:AbortSignal.timeout(10000),
        headers:{ origin, cookie, 'Content-Type':'application/json' }
      });
      req.end(JSON.stringify(body));
      const [res] = await once(req, 'response');
      if (res.headers['set-cookie']) cookie = res.headers['set-cookie'][0].split(';')[0];
      let raw = '';
      for await (const chunk of res.setEncoding('utf8')) raw += chunk;
      assert.equal(res.statusCode, status, 'Unexpected response to Workflow ' + route);
      return JSON.parse(raw);
    }
    await api('state', undefined, 401);
    await api('setup', { login:'test-coordinator', password:randomUUID() });
    const first = await api('refresh');
    assert.equal(first.site.site, 'sales-smoke');
    for (const app of ['purchasing','shipping','ledger','desk','operations']) {
      assert.equal(first.feeds[app].state, 'verified', 'Workflow feed ' + app);
    }
    assert.equal(first.feeds.operations.stale, false, 'Workflow and Operations disagree on the source files.');
    const sales = first.sales.filter(s => s.reference === reference);
    assert.equal(sales.length, 1, 'Expected exactly one line for this Sales reference.');
    const [sale] = sales;
    assert.equal(sale.id, signal);
    assert.deepEqual(sale.stages.requested, { done:1, total:1 });
    assert.deepEqual(sale.stages.shipped, { done:2, total:3 });
    for (const id of [need, request, shipment]) {
      assert.ok(sale.documents.some(doc => doc.id === id), 'Missing Workflow link to ' + id);
    }

    const step = kind => {
      const rows = first.tasks.filter(t => t.kind === kind && t.state === 'open' && t.sales.includes(signal));
      assert.equal(rows.length, 1, 'Expected one open Workflow task for ' + kind);
      return rows[0];
    };
    const review = step('review'), packing = step('ship'), billing = step('invoice');
    assert.ok(review.refs.includes(request) && review.refs.includes(need));
    assert.ok(packing.waits.includes(need));
    assert.ok(billing.refs.includes(shipment) && billing.confirm);
    assert.ok(!first.tasks.some(t => t.kind === 'request' && t.state === 'open' && t.refs.includes(need)),
      'The material was already requested.');
    const second = await api('refresh');
    assert.deepEqual(second.tasks.map(t => t.id), first.tasks.map(t => t.id), 'Workflow duplicated a task on refresh.');
    assert.ok(step('promise').refs.includes(reference));
    assert.deepEqual(sale.dispatch, { shipped:2, packed:0, remaining:1 });
    const booking = view => view.tasks.filter(t => t.kind === 'booking' && t.refs.includes(reference));
    // Sales removed the sent order from its own list, so the older export must not bring it back.
    assert.equal(first.feeds.sales.state, 'shared');
    assert.deepEqual([first.feeds.sales.references, first.feeds.sales.waiting], [1, 0]);
    assert.deepEqual(booking(first), []);

    // An order that is still on the list needs someone, until Sales takes it off.
    const list = join(site, 'sales', 'waiting.json'), sent = readFileSync(list, 'utf8');
    writeFileSync(list, JSON.stringify(waitingOrders(pendingOrders, { site:'sales-smoke' })));
    const waits = await api('refresh');
    assert.equal(waits.feeds.sales.waiting, 1);
    assert.deepEqual(booking(waits).map(t => t.state), ['open']);
    writeFileSync(list, sent);
    assert.deepEqual(booking(await api('refresh')).map(t => t.state), ['done']);

    // Without the list, Workflow reads the export that somebody saved by hand.
    rmSync(list);
    const manual = await api('refresh');
    assert.equal(manual.feeds.sales.state, 'exported');
    assert.equal(manual.feeds.sales.references, 1);
    assert.deepEqual(booking(manual).map(t => t.state), ['open']);
    writeFileSync(salesFile, ordersCsv(sentOrders));
    const current = await api('refresh');
    assert.equal(current.feeds.sales.state, 'exported');
    assert.deepEqual(booking(current).map(t => t.state), ['done']);
    assert.equal(current.sales.filter(s => s.reference === reference).length, 1);
    writeFileSync(list, sent);
  } finally {
    if (server?.listening) await new Promise(done => server.close(done));
    rmSync(folder, {recursive:true, force:true, maxRetries:4});
  }
}
