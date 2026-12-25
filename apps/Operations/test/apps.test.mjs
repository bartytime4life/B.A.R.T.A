import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { addresses, openNow, running } from '../src/apps.mjs';
import { serverFor } from '../server.mjs';

test('apps open at their usual ports unless a safe address is set', () => {
  const urls = Object.fromEntries(addresses().map(a => [a.app, a.url]));
  assert.deepEqual(Object.values(urls).map(url => Number(new URL(url).port)),
    [4300, 4360, 4387, 4320, 4340, 8766, 4440, 4370, 4388, 4410, 4400, 4420, 4430]);
  const set = value => addresses({ OPERATIONS_LEDGER_URL: value }).find(a => a.app === 'ledger');
  for (const good of ['https://books.example.internal', 'http://127.0.0.1:9000']) assert.equal(set(good).url, good);
  for (const bad of ['https://books.example.internal/', 'http://books.example.internal', 'http://127.0.0.1.example.com', 'javascript:alert(1)', 'ledger']) {
    assert.equal(set(bad).url, null, bad);
    assert.match(set(bad).problem, /OPERATIONS_LEDGER_URL must be/);
  }
});

test('the server says which apps are open, and the sample links to none', async t => {
  const app = createServer().listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => app.close());
  const url = 'http://127.0.0.1:' + app.address().port;
  const links = [{ app: 'sales', url }, { app: 'desk', url: 'https://desk.example.internal' }];
  assert.deepEqual((await openNow(links)).map(a => a.running), [true, null]);
  for (const [given, expected] of [[links, 2], [undefined, 0]]) {
    const server = serverFor(() => ({}), given).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const reply = await fetch('http://127.0.0.1:' + server.address().port + '/api/apps');
    assert.equal((await reply.json()).length, expected);
    server.close();
  }
  app.close();
  await once(app, 'close');
  assert.equal(await running(url), false);
});
