// Optional last step in suite-smoke.mjs. Use the running Workflow API rather
// than inspecting its SQLite tables. All accounts and tasks are disposable.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function checkWorkflow({ directory, root, reference, signal, need, request, shipment }) {
  const site = realpathSync(root);
  assert.ok(dirname(site) === realpathSync(tmpdir()) && basename(site).startsWith('sales-suite-'),
    'Workflow check requires a temporary Sales suite site.');
  assert.equal(JSON.parse(readFileSync(join(site,'site.json'),'utf8')).site, 'sales-smoke');
  const { buildServer } = await import(pathToFileURL(join(directory, 'server.mjs')));
  const server = buildServer({ root:site, home:mkdtempSync(join(site, 'workflow-')), links:{} });
  try {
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
  } finally {
    await new Promise(done => server.close(done));
  }
}
