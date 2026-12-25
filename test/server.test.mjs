import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, rmSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../server.mjs';
import { openStore } from '../store.mjs';
import { backUp, backups } from '../backup.mjs';

async function site(t, options = {}) {
  const home = mkdtempSync(join(tmpdir(), 'portal-')), store = openStore(join(home, 'portal.sqlite')), server = serve({ store, home, ...options });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  t.after(async () => { server.closeAllConnections(); await new Promise(r => server.close(r)); try { store.close(); } catch { /* Closed by the test. */ } rmSync(home, { recursive: true, force: true }); });
  const user = () => {
    let cookie = '';
    const go = async (path, init = {}) => {
      const res = await fetch(base + path, { ...init, headers: { Origin: base, ...(cookie ? { Cookie: cookie } : {}), ...init.headers } });
      const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
      return res;
    };
    return { go, act: async (action, x = {}) => { const res = await go('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...x }) }); return { status: res.status, ...await res.json() }; }, set: c => { cookie = c; }, get cookie() { return cookie; } };
  };
  const ada = user();
  assert.equal((await ada.act('begin', { company: 'Test', person: 'Ada', login: 'ada', password: 'correct horse battery', blueprint: 'floor' })).status, 200);
  const join_ = async (login, more = {}) => { const { reply } = await ada.act('people-add', { people: [{ login, name: login, ...more }] }), u = user(); const r = await u.act('redeem', { login, code: reply.codes[0].code, password: 'a long password' }); assert.equal(r.status, 200); return Object.assign(u, { code: reply.codes[0].code }); };
  return { home, store, base, user, ada, invite: join_, server };
}
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('setup happens once, and nothing is readable without signing in', async t => {
  const { user, ada } = await site(t), stranger = user();
  assert.equal((await stranger.go('/api')).status, 401);
  assert.equal((await stranger.act('begin', { company: 'x', person: 'x', login: 'x2', password: 'long enough pw', blueprint: 'floor' })).status, 409);
  assert.equal((await stranger.act('settings', { settings: {} })).status, 401);
  assert.equal((await ada.go('/api')).status, 200);
});

test('start codes work once and passwords are checked', async t => {
  const { invite, user, ada } = await site(t), may = await invite('may'), other = user();
  assert.equal((await other.act('redeem', { login: 'may', code: may.code, password: 'stolen password' })).status, 401);
  assert.equal((await other.act('login', { login: 'may', password: 'wrong password' })).status, 401);
  assert.equal((await other.act('login', { login: 'nobody', password: 'wrong password' })).error, 'Check the username and password.');
  assert.equal((await other.act('login', { login: 'MAY', password: 'a long password' })).status, 200);
  assert.equal((await may.act('settings', { settings: {} })).status, 403); assert.equal((await may.act('export')).status, 403); assert.equal((await may.act('code', { login: 'ada' })).status, 403);
  assert.equal((await ada.act('person', { login: 'may', person: { active: false } })).status, 200);
  assert.equal((await other.go('/api')).status, 401, 'closing an account ends its sessions');
});

test('a new start code replaces the password only when it is used', async t => {
  const { invite, user, ada } = await site(t); await invite('may');
  const { reply } = await ada.act('code', { login: 'may' }), again = user();
  assert.equal((await user().act('login', { login: 'may', password: 'a long password' })).status, 200);
  assert.equal((await again.act('redeem', { login: 'may', code: reply.codes[0].code, password: 'another password' })).status, 200);
  assert.equal((await user().act('login', { login: 'may', password: 'a long password' })).status, 401);
});

test('guessing is slowed down', async t => {
  const { user } = await site(t), u = user(); let last;
  for (let n = 0; n < 9; n++) last = await u.act('login', { login: 'ada', password: 'guess ' + n });
  assert.equal(last.status, 429);
});

test('other origins, hosts and formats are refused', async t => {
  const { ada, base } = await site(t);
  for (const headers of [{ Origin: 'https://evil.example' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'Content-Type': 'text/plain' }])
    assert.equal((await ada.go('/api', { method: 'POST', body: '{"action":"logout"}', headers: { 'Content-Type': 'application/json', ...headers } })).status, 403);
  const status = await new Promise((ok, no) => request(base + '/', { headers: { Host: 'evil.example' } }, r => { r.resume(); ok(r.statusCode); }).on('error', no).end());
  assert.equal(status, 403);
  assert.equal((await ada.go('/api', { method: 'POST', body: '{', headers: { 'Content-Type': 'application/json' } })).status, 400);
  for (const path of ['/../server.mjs', '/engine.mjs', '/files/..%2Fportal.sqlite', '/portal.sqlite']) assert.equal((await ada.go(path)).status, 404, path);
  const page = await ada.go('/'); assert.match(page.headers.get('content-security-policy'), /default-src 'self'/); assert.doesNotMatch(page.headers.get('content-security-policy'), /unsafe/);
});

test('files follow the entry they belong to', async t => {
  const { ada, invite, user } = await site(t); await ada.act('settings', { settings: { sites: [{ id: 'n', name: 'N' }, { id: 's', name: 'S' }] } });
  const north = await invite('north', { site: 'n' }), south = await invite('south', { site: 's' });
  const put = async (u, name, body) => { const r = await u.go('/api/files?name=' + encodeURIComponent(name), { method: 'POST', body }); return { status: r.status, ...await r.json() }; };
  const { id } = await put(ada, 'press "4".png', png);
  assert.equal((await north.go('/files/' + id)).status, 404);
  assert.equal((await ada.act('save', { section: 'news', data: { title: 'x', body: 'x', image: id }, audience: { sites: ['n'], teams: [] } })).status, 200);
  const seen = await north.go('/files/' + id); assert.equal(seen.status, 200); assert.equal(seen.headers.get('content-type'), 'image/png'); assert.match(seen.headers.get('content-security-policy'), /sandbox/);
  assert.equal((await south.go('/files/' + id)).status, 404); assert.equal((await user().go('/files/' + id)).status, 404);
  assert.equal((await put(north, 'page.html', '<script>alert(1)</script>')).status, 400); assert.equal((await put(north, 'fake.png', '<svg onload=alert(1)>')).status, 400);
  const pdf = await put(ada, 'a.pdf', '%PDF-1.4'); assert.match((await ada.go('/files/' + pdf.id)).headers.get('content-disposition'), /^attachment/);
  assert.equal((await put(user(), 'x.png', png)).status, 401);
});

test('records survive a restart, a failed action changes nothing, and a backup opens', async t => {
  const { ada, home, store } = await site(t);
  const { reply } = await ada.act('save', { section: 'news', data: { title: 'Kept', body: 'x' } });
  assert.throws(() => store.write(() => { store.tables.put('item', reply.id, { broken: true }); throw Error('stop'); }), /stop/);
  assert.equal(store.tables.get('item', reply.id).data.title, 'Kept');
  writeFileSync(join(home, 'files', 'abc'), 'x');
  const name = backUp(store, home); assert.ok(backups(home).includes(name)); assert.ok(existsSync(join(home, 'backups', name, 'files', 'abc')));
  for (const file of [join(home, 'portal.sqlite'), join(home, 'backups', name, 'portal.sqlite')]) { const copy = openStore(file); assert.equal(copy.tables.get('item', reply.id).data.title, 'Kept'); copy.close(); }
  assert.doesNotMatch(readFileSync(join(home, 'portal.sqlite'), 'latin1'), /correct horse/);
  for (let n = 0; n < 16; n++) backUp(store, home, new Date(2030, 0, n + 1)); assert.equal(backups(home).length, 14);
});

test('a report can be followed up without an account', async t => {
  const { invite, user } = await site(t), may = await invite('may');
  const { reply } = await may.act('save', { section: 'speakup', data: { title: 'x', kind: 'Safety', body: 'y' } });
  const r = await user().act('track', { code: reply.code }); assert.equal(r.status, 200); assert.equal(r.reply.report.status, 'Received'); assert.equal(r.state, undefined);
});

test('the screen link works without an account and only with its key', async t => {
  const { ada, user } = await site(t), { state } = await ada.act('screen-link'), key = state.settings.screen.key;
  assert.equal((await user().go('/api/screen', { headers: { 'X-Screen-Key': key } })).status, 200); assert.equal((await user().go('/api/screen')).status, 403); assert.equal((await user().go('/screen')).status, 200);
});

test('a recovery code lets the only administrator back in, once, and nobody without it', async t => {
  const { invite, user, ada, store } = await site(t), may = await invite('may'), stranger = user(), desk = user();
  const old = 'correct horse battery', next = 'a new battery staple', state = async u => (await u.go('/api')).json();
  assert.equal((await may.act('recovery', { current: 'a long password' })).status, 403);
  assert.equal((await stranger.act('recovery', { current: old })).status, 401);
  assert.equal((await ada.act('recovery', { current: 'wrong password' })).status, 401, 'an open screen is not enough');
  assert.equal((await state(ada)).recovery, null);
  const first = (await ada.act('recovery', { current: old })).reply.recovery, code = (await ada.act('recovery', { current: old })).reply.recovery;
  assert.ok(Date.parse((await state(ada)).recovery)); assert.equal((await state(may)).recovery, undefined);
  assert.ok(!JSON.stringify([await state(ada), store.tables.get('credential', 'ada')]).includes(code));
  for (const x of [{ code: first }, { code: '' }, {}, { login: 'may' }, { login: 'nobody' }]) assert.equal((await stranger.act('redeem', { login: 'ada', code: 'code' in x ? x.code : x.login ? code : undefined, password: next, ...x })).status, 401);
  assert.equal((await ada.act('password', { current: old, password: 'changed in between' })).status, 200);
  assert.ok((await state(ada)).recovery, 'changing the password keeps the code');
  assert.equal((await desk.act('redeem', { login: 'ADA', code: code.toUpperCase(), password: next })).status, 200);
  assert.equal((await state(desk)).recovery, null);
  assert.equal((await ada.go('/api')).status, 401);
  assert.equal((await stranger.act('redeem', { login: 'ada', code, password: next })).status, 401);
  assert.equal((await stranger.act('login', { login: 'ada', password: next })).status, 200);
});

test('closing an account or losing the role cancels a recovery code', async t => {
  const { invite, user, ada } = await site(t), bo = await invite('bo', { role: 'admin' }), stranger = user();
  if ((await (await bo.go('/api')).json()).me.role !== 'admin') assert.equal((await ada.act('person', { login: 'bo', person: { role: 'admin' } })).status, 200);
  const make = async () => (await bo.act('recovery', { current: 'a long password' })).reply.recovery, tryIt = async code => (await stranger.act('redeem', { login: 'bo', code, password: 'a stolen password' })).status;
  let code = await make();
  assert.equal((await ada.act('person', { login: 'bo', person: { role: 'member' } })).status, 200);
  assert.equal(await tryIt(code), 401);
  assert.equal((await ada.act('person', { login: 'bo', person: { role: 'admin' } })).status, 200);
  code = await make();
  assert.equal((await ada.act('person', { login: 'bo', person: { active: false } })).status, 200);
  assert.equal((await ada.act('person', { login: 'bo', person: { active: true } })).status, 200);
  assert.equal(await tryIt(code), 401);
});
