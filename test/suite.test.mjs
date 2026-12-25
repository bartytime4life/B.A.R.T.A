import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

test('after a suite update the portal waits for open forms, then restarts with its records', { timeout: 60000 }, async t => {
  const home = mkdtempSync(join(tmpdir(), 'portal-restart-')), root = join(import.meta.dirname, '..');
  const updates = join(home, 'Programs', 'Business Suite', 'Updates'), started = join(home, 'started');
  mkdirSync(updates, { recursive: true });
  const release = letter => writeFileSync(join(updates, 'installed.json'), JSON.stringify({ apps: { 'Employee Portal': { root, version: letter.repeat(40) } } }));
  release('a');
  // Each start writes down its process, so that the test can stop the one the restart leaves behind.
  const preload = join(home, 'started.mjs');
  writeFileSync(preload, `import { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(started)}, process.pid + ' ');`);
  const pids = () => existsSync(started) ? readFileSync(started, 'utf8').trim().split(' ').map(Number) : [];
  const free = createServer();
  await new Promise(r => free.listen(0, '127.0.0.1', r));
  const { port } = free.address(), url = 'http://127.0.0.1:' + port;
  await new Promise(r => free.close(r));
  spawn(process.execPath, ['--import', pathToFileURL(preload).href, 'server.mjs'], { cwd: root, stdio: 'ignore',
    env: { ...process.env, LOCALAPPDATA: home, PORTAL_HOME: join(home, 'records'), PORTAL_PORT: String(port), PORTAL_ORIGIN: '', CENTRAL_BACKUP_ON_START: '0' } });
  t.after(async () => {
    for (const pid of pids()) try { process.kill(pid); } catch { /* Already stopped. */ }
    await delay(500);
    rmSync(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
  });
  const until = async (check, what) => {
    for (let i = 0; i < 100; i++) { if (await check().catch(() => false)) return; await delay(200); }
    assert.fail('Timed out: ' + what);
  };
  const act = x => fetch(url + '/api', { method: 'POST', headers: { Origin: url, 'Content-Type': 'application/json' }, body: JSON.stringify(x) });
  await until(async () => (await fetch(url)).ok, 'first start');
  assert.equal((await act({ action: 'begin', company: 'Test', person: 'Ada', login: 'ada', password: 'correct horse battery', blueprint: 'floor' })).status, 200);
  const page = await (await fetch(url, { headers: { accept: 'text/html' } })).text();
  const base = url + /\/_suite\/[a-f0-9-]+\//.exec(page)[0];
  const script = await (await fetch(base + 'client.js')).text();
  assert.match(script, /suiteEditor/);
  assert.doesNotMatch(script, /localStorage|indexedDB/, 'an unsent report is never stored');
  const tell = async word => (await fetch(base + word, { method: 'POST', headers: { origin: url } })).text();
  assert.equal(await tell('editing'), 'running');
  release('b');
  await delay(5000);
  assert.equal(await tell('editing'), 'waiting');
  assert.equal(pids().length, 1, 'an open form holds up the restart');
  assert.equal(await tell('idle'), 'prepare');
  await tell('locked');
  await until(async () => pids().length === 2 && (await fetch(url)).ok, 'restart');
  assert.equal(await tell('locked'), 'restarted');
  assert.equal((await act({ action: 'login', login: 'ada', password: 'correct horse battery' })).status, 200);
});
