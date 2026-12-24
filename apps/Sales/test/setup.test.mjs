import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configuration, salesHome } from '../lib/config.mjs';
import { readFeeds } from '../lib/feeds.mjs';
import { setupSummary } from '../lib/setup.mjs';

const script = fileURLToPath(new URL('../scripts/check-site.mjs', import.meta.url));
const metadata = { site: 'private-site', spec: '0.2.3', currency: 'USD', name: 'Hidden Company', time_zone: 'UTC',
  level: 1, suite: null, dropbox: { backup: false, intake: false, exports: false, bridge: false } };
function site(t) {
  const root = mkdtempSync(join(tmpdir(), 'sales-site-check-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'site.json'), JSON.stringify(metadata));
  return root;
}

function check(env, status = 0, json = true) {
  const result = spawnSync(process.execPath, [script, ...(json ? ['--json'] : [])], { env, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.stderr, '');
  assert.equal(result.status, status, result.stdout);
  assert.doesNotMatch(result.stdout, /sales-site-check-|private-|Hidden Company|987654|https?:\/\/|127\.0\.0\.1/);
  return json ? JSON.parse(result.stdout) : result.stdout;
}

test('an older Sales folder with orders stays in use and new installs get .sales', t => {
  const user = mkdtempSync(join(tmpdir(), 'sales-user-'));
  t.after(() => rmSync(user, { recursive: true, force: true }));
  const add = (name, file = 'sales.sqlite') => {
    mkdirSync(join(user, name), { recursive: true });
    writeFileSync(join(user, name, file), '');
  };
  assert.equal(salesHome(join(user, 'missing')), join(user, 'missing', '.sales'));
  assert.equal(salesHome(user), join(user, '.sales'));
  add('.company-sales', 'notes.txt');
  add('.company-sales-old');
  assert.equal(salesHome(user), join(user, '.sales'));
  add('.company-sales');
  assert.equal(salesHome(user), join(user, '.company-sales'));
  mkdirSync(join(user, '.sales'));
  assert.equal(salesHome(user), join(user, '.company-sales'));
  add('.sales');
  assert.throws(() => salesHome(user), /More than one Sales folder/);
  const report = check({ HOME: user, USERPROFILE: user }, 2);
  assert.match(report.checks[0].note, /More than one Sales folder/);
});

test('standalone and demo modes distinguish optional settings from errors', () => {
  const standalone = check({});
  assert.equal(standalone.mode, 'local');
  assert.equal(standalone.ok, true);
  assert.ok(standalone.checks.some(row => row.state === 'advice' && row.note.includes('SALES_DATA_ROOT')));
  const demo = setupSummary(configuration({ SALES_HOME: 'invalid' }, true), readFeeds());
  assert.equal(demo.mode, 'demo');
  assert.equal(demo.ok, true);
  assert.deepEqual(demo.checks.map(row => row.state), ['sample']);
});

test('an empty site gives publication guidance and creates no files', t => {
  const root = site(t);
  const env = { SALES_DATA_ROOT: root, SALES_HOME: join(root, 'private-home') };
  const report = check(env);
  assert.equal(report.ok, true);
  const pending = report.checks.filter(row => row.source && row.state === 'advice');
  assert.equal(pending.length, 5);
  assert.match(check(env, 0, false), /Publish now/);
  assert.deepEqual(readdirSync(root), ['site.json']);
});

test('the CLI counts verified records separately from the saved Operations summary and redacts private inputs', t => {
  const root = site(t);
  const env = { SALES_DATA_ROOT: root, SALES_HOME: join(root, 'private-home'), SALES_ORIGIN: 'https://private-sales.internal',
    SALES_WORKFLOW_URL: 'https://private-work.internal', SALES_DESK_ID: 'private-desk', DESK_POS_TOKEN: 'private-token' };
  const dir = join(root, 'outbox', 'ledger');
  mkdirSync(dir, { recursive: true });
  const { site: id, spec } = metadata;
  const header = { site: id, spec, module: 'ledger' };
  const record = { id: 'CUS-0001', name: 'private-customer', address: 'private-address', status: 'active',
    updated_by: 'private-user', updated_at: '2026-12-01T01:02:03Z', terms_days: 30, balance: 987654 };
  const body = JSON.stringify({ ...header, id: record.id, type: 'customer', rev: 1, at: record.updated_at,
    by: record.updated_by, record }) + '\n';
  const file = { name: 'ledger.customer.000001.jsonl', records: 1, bytes: Buffer.byteLength(body), sha256: hash('sha256', body) };
  writeFileSync(join(dir, file.name), body);
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ ...header, files: [file] }));
  const today = '2026-12-01', digest = 'a'.repeat(64);
  mkdirSync(join(root, 'reconcile'));
  const summary = join(root, 'reconcile', 'operations-' + today + '-' + digest + '.json');
  writeFileSync(summary, JSON.stringify({ schema: 'operations.report/1', demo: false, site: metadata, today, digest,
    findings: [{ severity: 'high', message: 'private-detail' }, { severity: 'low' }] }));
  const report = check(env);
  assert.equal(report.mode, 'proxy');
  assert.equal(report.ok, true);
  assert.equal(report.checks.find(row => row.source === 'ledger').count, 1);
  assert.match(report.checks.find(row => row.source === 'ledger').note, /1 active customer\./);
  assert.equal(report.checks.find(row => row.source === 'operations').count, 2);
  assert.match(check(env, 0, false), /Saved summary loaded with 2 findings/);
  writeFileSync(join(dir, file.name), 'private-invalid');
  const broken = check(env, 2);
  assert.equal(broken.ok, false);
  assert.equal(broken.checks.find(row => row.source === 'ledger').state, 'error');
  assert.equal(broken.checks.find(row => row.source === 'operations').state, 'ok');
  writeFileSync(summary, 'private-invalid');
  assert.equal(check(env, 2).checks.find(row => row.source === 'operations').state, 'error');
  assert.equal(existsSync(env.SALES_HOME), false);
});

test('invalid configuration and unreadable or malformed inputs fail with safe guidance', t => {
  const root = site(t);
  const tls = { SALES_ORIGIN: 'https://private-sales.internal:4360', SALES_CERT: join(root, 'site.json') };
  for (const env of [
    { SALES_HOME: 'private-home' }, { SALES_ORIGIN: 'private-invalid' }, { SALES_DESK_ID: 'private-id' },
    { SALES_PORT: '0' }, { SALES_DATA_ROOT: join(root, 'private-missing') },
    { ...tls, SALES_KEY: join(root, 'private-missing') }, { ...tls, SALES_KEY: tls.SALES_CERT }
  ]) {
    const failure = check(env, 2);
    assert.equal(failure.ok, false);
    assert.equal(failure.checks[0].state, 'error');
  }
  writeFileSync(join(root, 'site.json'), 'private-invalid');
  assert.match(check({ SALES_DATA_ROOT: root }, 2, false), /SALES_DATA_ROOT/);
});
