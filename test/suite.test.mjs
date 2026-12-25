import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { inSuite, name } from '../suite.mjs';

const root = join(import.meta.dirname, '..');

test('the bundled backup app matches the fingerprint that setup expects', () => {
  const setup = readFileSync(join(root, 'Install-Backup.ps1'), 'utf8');
  assert.ok(setup.includes(createHash('sha256').update(readFileSync(join(root, 'CentralStorage.zip'))).digest('hex')));
  assert.ok(setup.includes("$app = '" + name + "'"));
});

test('after a suite update the portal waits for open forms, then restarts with its records', { timeout: 60000 }, async t => {
  const home = mkdtempSync(join(tmpdir(), 'portal-restart-')), updates = join(home, 'Programs', 'Business Suite', 'Updates'), started = join(home, 'started');
  mkdirSync(updates, { recursive: true });
  const release = letter => writeFileSync(join(updates, 'installed.json'), JSON.stringify({ apps: { [name]: { root, version: letter.repeat(40) } } }));
  release('a');
  assert.equal(inSuite(root, { LOCALAPPDATA: home }), true);
  assert.equal(inSuite(home, { LOCALAPPDATA: home }), false);
  assert.equal(inSuite(root, {}), false);
  // Each start writes down its process, so that the test can stop the one the restart leaves behind.
  const preload = join(home, 'started.mjs');
  writeFileSync(preload, `import { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(started)}, process.pid + ' ');`);
  const pids = () => existsSync(started) ? readFileSync(started, 'utf8').trim().split(' ').map(Number) : [];
  const free = createServer();
  await new Promise(r => free.listen(0, '127.0.0.1', r));
  const { port } = free.address(), url = 'http://127.0.0.1:' + port;
  await new Promise(r => free.close(r));
  spawn(process.execPath, ['--import', pathToFileURL(preload).href, 'server.mjs'], { cwd: root, stdio: 'ignore',
    env: { ...process.env, LOCALAPPDATA: home, PORTAL_HOME: join(home, 'records'), PORTAL_PORT: port, PORTAL_ORIGIN: '', CENTRAL_BACKUP_ON_START: '0' } });
  t.after(async () => {
    for (const pid of pids()) try { process.kill(pid); } catch { /* Already stopped. */ }
    await delay(500);
    rmSync(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
  });
  const until = async (check, what) => {
    for (let n = 0; n < 100; n++) { if (await check().catch(() => false)) return; await delay(200); }
    assert.fail('Timed out: ' + what);
  };
  await until(async () => (await fetch(url)).ok, 'first start');
  const act = async (action, x) => { const res = await fetch(url + '/api', { method: 'POST', headers: { Origin: url, 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...x }) }); return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0], ...await res.json() }; };
  const owner = { login: 'ada', password: 'correct horse battery' }, first = await act('begin', { ...owner, company: 'Test', person: 'Ada', blueprint: 'floor' });
  assert.equal(first.status, 200);
  const page = await (await fetch(url, { headers: { Accept: 'text/html' } })).text(), base = url + /\/_suite\/[a-f0-9-]+\//.exec(page)[0];
  const script = await (await fetch(base + 'client.js')).text();
  assert.match(script, /suiteEditor/);
  assert.doesNotMatch(script, /localStorage|indexedDB|suite-drafts/, 'unsaved forms are never stored');
  const tell = async word => (await fetch(base + word, { method: 'POST', headers: { Origin: url } })).text();
  assert.equal(await tell('editing'), 'running');
  release('b');
  await delay(5000);
  assert.equal(await tell('editing'), 'waiting');
  assert.equal(pids().length, 1, 'an open form holds up the restart');
  assert.equal(await tell('idle'), 'prepare');
  await tell('locked');
  await until(async () => pids().length === 2 && (await fetch(url)).ok, 'restart');
  assert.equal(await tell('locked'), 'restarted');
  assert.equal((await fetch(url + '/api', { headers: { Cookie: first.cookie } })).status, 401, 'everyone signs in again');
  assert.equal((await act('login', owner)).settings.company, 'Test');
});
