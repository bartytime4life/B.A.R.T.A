import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../server.mjs';
import { configuration } from '../lib/config.mjs';

const site = { site:'sales-fixture', spec:'0.2.3', name:'Fixture company', currency:'USD', time_zone:'UTC', level:1, suite:null,
  dropbox:{ intake:false, exports:false, backup:false, bridge:false } };

async function workspace(t, block = false) {
  const root = mkdtempSync(join(tmpdir(), 'sales-waiting-'));
  writeFileSync(join(root, 'site.json'), JSON.stringify(site));
  // A file where the folder belongs stands in for a folder Sales may not write to.
  if (block) writeFileSync(join(root, 'sales'), '');
  const server = buildServer(configuration({ SALES_HOME:join(root, 'home'), SALES_DATA_ROOT:root }));
  t.after(async () => { server.closeAllConnections(); await new Promise(done => server.close(done)); rmSync(root, { recursive:true, force:true }); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  let cookie = '';
  async function call(path, input) {
    const res = await fetch(origin + path, { headers:{ cookie, ...(input && { origin, 'content-type':'application/json' }) },
      ...(input && { method:'POST', body:JSON.stringify(input) }) });
    cookie = res.headers.getSetCookie()[0]?.split(';')[0] ?? cookie;
    assert.equal(res.status, 200, path);
    return res.json();
  }
  await call('/api/setup', { login:'manager', password:'synthetic manager password' });
  const create = request => call('/api/orders', { action:'create', request, customer:'Private buyer', shipTo:'Private street', notes:'Private note',
    dueDate:'2027-01-20', lines:[{ item:'Private product', qty:3, price:1250 }] });
  return { root, call, create, read:() => JSON.parse(readFileSync(join(root, 'sales', 'waiting.json'), 'utf8')) };
}

test('confirmed orders are listed for Workflow until they are sent, reopened or cancelled', async t => {
  const { root, call, create, read } = await workspace(t);
  assert.deepEqual(read(), { spec:'0.2.3', site:'sales-fixture', app:'sales', orders:[] });
  let order = await create('waiting-1');
  assert.deepEqual(read().orders, [], 'a quote is not waiting');
  const act = async action => { order = await call('/api/orders', { action, id:order.id, version:order.version }); };
  await act('confirm');
  const [row] = read().orders;
  assert.match(row.reference, /^SO-1001-[a-f0-9]{8}$/);
  assert.deepEqual(row, { reference:row.reference, stage:'confirmed', due_date:'2027-01-20', lines:1, accepted:0 });
  assert.doesNotMatch(readFileSync(join(root, 'sales', 'waiting.json'), 'utf8'), /private|1250/i);
  await act('revise');
  assert.deepEqual(read().orders, []);
  await act('confirm');
  await act('cancel');
  assert.deepEqual(read().orders, []);
  assert.deepEqual(readdirSync(join(root, 'sales')), ['waiting.json']);
  assert.ok(!existsSync(join(root, 'outbox')));
  assert.equal((await call('/api/state')).sharingIssue, null);
});

test('a folder Sales cannot write to is reported and never blocks an order', async t => {
  t.mock.method(console, 'error', () => {});
  const { call, create } = await workspace(t, true);
  const order = await create('waiting-2');
  assert.equal((await call('/api/orders', { action:'confirm', id:order.id, version:order.version })).stage, 'confirmed');
  assert.match((await call('/api/state')).sharingIssue, /Workflow cannot see orders/);
});
