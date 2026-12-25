import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildServer } from '../server.mjs';
import { configuration } from '../lib/config.mjs';

const password = 'synthetic manager password', next = 'synthetic replacement password';
async function open({ home, stops }, demo = false) {
  const server = buildServer(configuration({ WORKFLOW_HOME: home }, demo));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  let stopped;
  const stop = () => stopped ??= new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  stops.push(stop);
  const client = () => {
    let cookie = '';
    return async (path, input, status = 200) => {
      const res = await fetch(url + '/api/' + path, { method:input ? 'POST' : 'GET', body:input && JSON.stringify(input),
        headers:{ cookie, ...(input && { origin:url, 'content-type':'application/json' }) } });
      const body = await res.json();
      assert.equal(res.status, status, path + ': ' + body.error);
      cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      return body;
    };
  };
  return { client, stop };
}
function folder(t) {
  const home = mkdtempSync(join(tmpdir(), 'recovery-')), stops = [];
  // Windows won't delete a database that is still open, so stop the servers first.
  t.after(async () => {
    await Promise.all(stops.map(stop => stop()));
    rmSync(home, { recursive:true, force:true, maxRetries:5 });
  });
  return { home, stops };
}

test('a recovery code lets the only manager back in, once, and nobody without it', async t => {
  const site = await open(folder(t));
  const [lead, desk, helper, stranger] = Array.from({ length:4 }, site.client);
  await lead('setup', { login:'Lead', password });
  await lead('team', { login:'helper', password, role:'member' });
  await helper('login', { login:'helper', password });
  await helper('recovery', { current:password }, 403);
  await stranger('recovery', { current:password }, 401);
  // A screen left open is not enough to make a code.
  await lead('recovery', { current:'a wrong password' }, 401);
  assert.equal((await lead('state')).recovery, null);
  const { code:first } = await lead('recovery', { current:password });
  const { code } = await lead('recovery', { current:password });
  assert.match(code, /^([0-9a-f]{4}-){4}[0-9a-f]{4}$/);
  assert.ok(Date.parse((await lead('state')).recovery));
  assert.equal((await helper('state')).recovery, null);
  assert.ok(!JSON.stringify(await lead('state')).includes(code));
  for (const x of [{ code:first }, { code:'' }, {}, { code, login:'helper' }, { code, login:'nobody' }])
    await stranger('recover', { login:'lead', password:next, ...x }, 401);
  await stranger('recover', { login:'lead', code, password:'short' }, 400);
  await stranger('state', undefined, 401);
  await desk('recover', { login:'LEAD', code:' ' + code.toUpperCase().replaceAll('-', ' '), password:next });
  const state = await desk('state');
  assert.equal(state.user.role, 'manager');
  assert.equal(state.recovery, null);
  await lead('state', undefined, 401);
  await stranger('login', { login:'lead', password }, 401);
  await stranger('recover', { login:'lead', code, password:'yet another password' }, 401);
  await stranger('login', { login:'lead', password:next });
});

test('a code survives a restart as a fingerprint, and disabling the manager cancels it', async t => {
  const place = folder(t), first = await open(place), lead = first.client();
  await lead('setup', { login:'lead', password });
  await lead('team', { login:'second', password, role:'manager' });
  const { code } = await lead('recovery', { current:password });
  const second = first.client();
  await second('login', { login:'second', password });
  const { code:other } = await second('recovery', { current:password });
  await lead('team', { action:'toggle', login:'second', active:false });
  await lead('team', { action:'toggle', login:'second', active:true });
  await first.stop();
  const db = new DatabaseSync(join(place.home, 'workflow.sqlite'));
  const tables = db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all().map(x => x.name);
  const kept = JSON.stringify(db.prepare('SELECT * FROM settings').all());
  db.close();
  assert.ok(!kept.includes(code) && !kept.includes(code.replaceAll('-', '')));
  // Earlier releases refuse a database with a table they don't know, so a rollback has to find only these.
  assert.deepEqual(tables.sort(), ['events','settings','tasks','users']);
  const later = await open(place), client = later.client();
  await client('recover', { login:'second', code:other, password:next }, 401);
  await client('recover', { login:'lead', code, password:next });
});

test('the sample has no recovery', async t => {
  const site = await open(folder(t), true), call = site.client();
  await call('recovery', { current:password }, 404);
  await call('recover', { login:'alex', code:'0', password }, 404);
});
