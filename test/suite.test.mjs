// The portal inside B.A.R.T.A: app tiles, tasks in Workflow, e-mail, and restarts after an update.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createServer as createSocket } from 'node:net';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createEngine } from '../public/engine.js';
import { openStore } from '../store.mjs';
import { serve } from '../server.mjs';
import { addresses, inSuite, suite } from '../suite.mjs';
import { configuration as workflowSettings, workflow } from '../workflow.mjs';
import { configuration as mailSettings, mail } from '../mail.mjs';

const root = join(import.meta.dirname, '..'), password = 'correct horse battery';
const until = async (check, what) => { for (let n = 0; n < 100; n++) { if (await check()) return; await delay(100); } assert.fail('Timed out: ' + what); };
async function listen(t, server) {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => { server.close(r); server.closeAllConnections?.(); }));
  return server.address().port;
}
/** A portal without a page: Ada runs it, May asks for things. */
function company(options) {
  const store = openStore(), engine = createEngine(store.tables, options), as = login => engine.person(login);
  store.write(() => engine.begin({ company: 'Test', person: 'Ada', blueprint: 'floor' }, 'ada'));
  const act = (login, action, x = {}) => store.write(() => engine.act(as(login), { action, ...x }));
  act('ada', 'people-add', { people: [{ login: 'may', name: 'May Secret' }] });
  const ask = (section, title) => act('may', 'save', { section, data: Object.fromEntries([['title', title], ...engine.state(as('may')).sections.find(s => s.id === section).fields.filter(f => f.need).map(f => [f.key, f.type === 'date' ? '2030-01-02' : f.type === 'select' ? f.options[0] : f.type === 'number' ? 1 : 'secret words'])]) }).id;
  const request = engine.state(as('ada')).sections.find(s => s.mode === 'requests' && s.type !== 'speakup');
  act('ada', 'section', { id: request.id, section: { on: true, tasks: true } });
  return { store, engine, act, ask, request };
}

/** A mail server that keeps what it gets and has never heard of gone@. */
function postOffice(t, { auth = false } = {}) {
  const got = [], state = { down: false };
  const server = createSocket(socket => {
    if (state.down) return socket.end('421 Busy\r\n');
    let text = '', letter = null, to = '';
    socket.on('error', () => {});
    socket.write('220 test\r\n');
    socket.on('data', part => {
      text += part;
      for (let end; (end = text.indexOf('\r\n')) >= 0;) {
        const line = text.slice(0, end); text = text.slice(end + 2);
        if (letter) { if (line !== '.') { letter.push(line); continue; } got.push({ to, raw: letter.join('\r\n') }); letter = null; socket.write('250 kept\r\n'); continue; }
        state.lines = [...state.lines ?? [], line];
        if (/^EHLO/.test(line)) socket.write('250-test\r\n' + (auth ? '250-AUTH LOGIN PLAIN\r\n' : '') + '250 SIZE\r\n');
        else if (/^RCPT/.test(line)) { to = /<(.*)>/.exec(line)[1]; socket.write(to.startsWith('gone@') ? '550 Nobody here\r\n' : '250 ok\r\n'); }
        else if (line === 'DATA') { letter = []; socket.write('354 go\r\n'); }
        else if (/^AUTH/.test(line)) socket.write('235 in\r\n');
        else if (line === 'QUIT') socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  return listen(t, server).then(port => ({ got, state, port, env: { PORTAL_SMTP_URL: 'smtp://' + (auth ? 'portal:p%40ss@' : '') + '127.0.0.1:' + port, PORTAL_MAIL_FROM: 'portal@test.example' } }));
}
const read = m => { const [head, body] = m.raw.split('\r\n\r\n'); return { to: m.to, head, subject: [...head.matchAll(/=\?UTF-8\?B\?([^?]*)\?=/g)].map(x => Buffer.from(x[1], 'base64').toString()).join(''), text: Buffer.from(body, 'base64').toString() }; };

test('e-mail arrives once, a wrong address does not hold up the others, and an outage is retried', async t => {
  const office = await postOffice(t, { auth: true }), store = openStore(), post = mail(store, mailSettings(office.env));
  office.state.down = true;
  post.add('may@test.example', 'Tür zu', 'x'); await post.send();
  assert.equal(post.summary().waiting, 1); assert.match(post.summary().issue, /421/);
  office.state.down = false;
  store.write(() => { for (const m of store.tables.all('mail')) store.tables.put('mail', m.id, { ...m, next: 0 }); });
  const long = 'Überall ist es heute sehr glatt 🧊 '.repeat(5).trim();
  post.add('gone@test.example', 'x', 'x'); post.add('ada@test.example', long + '\r\nBcc: all@test.example', '.\r\nline\r\n.\r\n' + 'ä'.repeat(300));
  for (const bad of ['', undefined, 'a@b', 'a@b.example>\r\nRCPT TO:<x@y.example', 'A <a@b.example>']) post.add(bad, 'x', 'x');
  await post.send(); await post.send();
  const mails = office.got.map(read); assert.deepEqual(mails.map(m => m.to).sort(), ['ada@test.example', 'may@test.example']);
  const ada = mails.find(m => m.to.startsWith('ada')); assert.equal(ada.subject, long + ' Bcc: all@test.example'); assert.doesNotMatch(ada.head, /^Bcc/m); assert.equal(ada.text, '.\r\nline\r\n.\r\n' + 'ä'.repeat(300));
  assert.ok(ada.raw === undefined && ada.head.split('\r\n').every(l => l.length <= 78));
  assert.equal(post.summary().waiting, 0); assert.match(post.summary().issue, /550/);
  assert.ok(office.state.lines.includes('AUTH PLAIN ' + Buffer.from('\0portal\0p@ss').toString('base64')));
});

test('mail settings are complete, and a password is never repeated in an error', () => {
  assert.equal(mailSettings({}), null);
  for (const env of [{ PORTAL_MAIL_FROM: 'a@b.example' }, { PORTAL_SMTP_URL: 'http://u:hidden@x.example', PORTAL_MAIL_FROM: 'a@b.example' }, { PORTAL_SMTP_URL: 'smtps://u:hidden@x.example', PORTAL_MAIL_FROM: 'me' }])
    assert.throws(() => mailSettings(env), e => !e.message.includes('hidden'));
  assert.deepEqual([mailSettings({ PORTAL_SMTP_URL: 'smtps://x.example', PORTAL_MAIL_FROM: 'a@b.example' }).port, mailSettings({ PORTAL_SMTP_URL: 'smtp://x.example', PORTAL_MAIL_FROM: 'a@b.example' }).port], [465, 587]);
});

test('alerts and requests are mailed only when switched on, and private words stay in the portal', async t => {
  const office = await postOffice(t), home = mkdtempSync(join(tmpdir(), 'portal-mail-')), store = openStore(join(home, 'portal.sqlite')), server = serve({ store, home, env: office.env });
  const base = 'http://127.0.0.1:' + await listen(t, server);
  t.after(async () => { await server.finish(); store.close(); rmSync(home, { recursive: true, force: true }); });
  const user = () => { let cookie = ''; return async (action, x) => { const res = await fetch(base + '/api', { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ action, ...x }) }); cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie; const out = await res.json(); assert.equal(res.status, 200, out.error); return out; }; };
  const ada = user(), may = user();
  const { sections } = await ada('begin', { company: 'Test', person: 'Ada', login: 'ada', password, blueprint: 'floor' });
  await ada('me', { person: { email: 'ada@test.example' } });
  const { reply } = await ada('people-add', { people: [{ login: 'may', name: 'May', email: 'may@test.example' }, { login: 'bo', name: 'Bo' }] });
  await may('redeem', { login: 'may', code: reply.codes.find(c => c.login === 'may').code, password });
  const alert = (title, level, more) => ada('save', { section: 'alerts', data: { title, level, body: 'Use the north door' }, ...more });
  await alert('Before the switch', 'Warning'); await delay(200); assert.equal(office.got.length, 0);
  await ada('settings', { settings: { mail: { alerts: true, requests: true } } }); await delay(200); assert.equal(office.got.length, 0, 'older alerts are not sent late');
  await alert('Ice on the lot', 'Warning'); await until(() => office.got.length === 2, 'alert');
  assert.deepEqual(office.got.map(m => m.to).sort(), ['ada@test.example', 'may@test.example']); assert.match(read(office.got[0]).text, /north door/);
  await may('me', { person: {}, prefs: { noMail: true } }); await alert('Lights', 'Information'); await until(() => office.got.length === 3, 'one alert');
  await alert('Leave the building', 'Emergency'); await until(() => office.got.length === 5, 'an emergency reaches everyone');
  await may('me', { person: {}, prefs: {} });
  const asks = sections.find(s => s.mode === 'requests' && s.type !== 'speakup'); await ada('section', { id: asks.id, section: { on: true } });
  const data = Object.fromEntries([['title', 'Knee surgery'], ...asks.fields.filter(f => f.need).map(f => [f.key, f.type === 'date' ? '2030-01-02' : f.type === 'select' ? f.options[0] : f.type === 'number' ? 1 : 'Knee'])]);
  const sent = await may('save', { section: asks.id, data }); await until(() => office.got.length === 6, 'request');
  await ada('reply', { id: sent.reply.id, text: 'Get well, knee' }); await until(() => office.got.length === 7, 'answer');
  assert.deepEqual(office.got.slice(5).map(m => m.to), ['ada@test.example', 'may@test.example']);
  for (const m of office.got.slice(5).map(read)) { assert.doesNotMatch(m.subject + m.text, /knee|may\b/i); assert.ok(m.text.includes(asks.name)); }
  const report = await may('save', { section: 'speakup', data: { title: 'x', kind: 'Safety', body: 'y' } }); await may('track', { code: report.reply.code, text: 'more' }); await ada('reply', { id: (await ada('settings', { settings: {} })).state.items.find(i => i.section === 'speakup').id, text: 'thanks' });
  await delay(300); assert.equal(office.got.length, 7, 'reports without a name send nothing');
  await ada('mail-test'); assert.equal(office.got.length, 8);
});

test('the engine offers tasks without names, and never for a report without a name', () => {
  const { engine, act, ask, request } = company(), id = ask(request.id, 'secret title');
  act('may', 'save', { section: 'speakup', data: { title: 'x', kind: 'Safety', body: 'y' } });
  act('ada', 'section', { id: 'speakup', section: { tasks: true } });
  assert.deepEqual(engine.openRequests(), [{ id, section: request.name }]);
  act('ada', 'reply', { id, status: request.statuses.at(-1) }); assert.deepEqual(engine.openRequests(), []);
  assert.throws(() => act('may', 'suite-tiles', { apps: [] }), /administrators/);
  const tiles = [{ title: 'My tasks', link: 'http://127.0.0.1:4370', note: 'Workflow' }]; act('ada', 'suite-tiles', { apps: tiles }); act('ada', 'suite-tiles', { apps: tiles });
  assert.equal(engine.state(engine.person('ada')).items.filter(i => i.section === 'apps').length, 1);
  act('ada', 'person', { login: 'may', person: { workflow: 'May.S' } }); assert.equal(engine.person('may').workflow, 'may.s');
  assert.throws(() => act('ada', 'person', { login: 'ada', person: { workflow: 'may.s' } }), /already has/);
  act('may', 'me', { person: { workflow: 'ada' } }); assert.equal(engine.person('may').workflow, 'may.s', 'nobody links themselves to another person’s tasks');
});

test('Workflow problems are named, and a repeated request keeps its words', async t => {
  const seen = []; let broken = true, site = 'shop';
  const port = await listen(t, createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    if (req.url === '/api/login') res.setHeader('set-cookie', 's=1; HttpOnly');
    if (req.url === '/api/tasks') { seen.push(raw); if (broken) { broken = false; res.writeHead(500); return res.end('{}'); } }
    res.end(JSON.stringify(req.url === '/api/state' ? { site: { site }, duties: { site_admin: 1 }, tasks: [], user: { role: 'admin' } } : req.url === '/api/tasks' ? { id: 7, state: 'open', version: 1 } : {}));
  }));
  const { store, engine, act, ask, request } = company(), config = workflowSettings({ WF_URL: 'http://127.0.0.1:' + port, WF_LOGIN: 'Portal', WF_PASSWORD: 'x', WF_SITE: 'shop' });
  ask(request.id, 'secret title'); const tasks = workflow(store, engine, config);
  await tasks.sync(); assert.match(tasks.summary().issue, /returned 500/); assert.equal(tasks.summary().waiting, 1);
  act('ada', 'section', { id: request.id, section: { name: 'Another name' } });
  await tasks.sync(); assert.equal(tasks.summary().issue, ''); assert.equal(seen[0], seen[1]); assert.doesNotMatch(seen[0], /secret|may/i);
  const count = seen.length; await tasks.sync(); assert.equal(seen.length, count);
  const other = workflow(store, engine, { ...config, login: 'someone' }); ask(request.id, 'b'); await other.sync(); assert.match(other.summary().issue, /account portal/);
  site = 'elsewhere'; await tasks.sync(); assert.match(tasks.summary().issue, /different site/); assert.equal(seen.length, count);
  assert.throws(() => workflowSettings({ WF_URL: 'http://10.0.0.5:4370', WF_LOGIN: 'a', WF_PASSWORD: 'b', WF_SITE: 'c' }), /HTTPS/); assert.throws(() => workflowSettings({ WF_URL: 'https://x.example' }), /together/);
});

// In B.A.R.T.A the real Workflow app is next door. Elsewhere, set WORKFLOW_SOURCE to a checkout of it.
const source = process.env.WORKFLOW_SOURCE || join(root, '..', 'Workflow');
test('the real Workflow app gets a task, shows it to its person and sees it closed', { skip: !existsSync(join(source, 'server.mjs')) && 'WORKFLOW_SOURCE is not set', timeout: 60e3 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-workflow-'));
  mkdirSync(join(dir, 'site')); writeFileSync(join(dir, 'site', 'site.json'), JSON.stringify({ spec: '0.2.3', site: 'shop', name: 'Shop', currency: 'USD', time_zone: 'America/Chicago', level: 1, suite: null, dropbox: { intake: false, exports: false, backup: false, bridge: false } }));
  const free = createServer(), port = await new Promise(r => free.listen(0, '127.0.0.1', () => { const { port } = free.address(); free.close(() => r(port)); })), url = 'http://127.0.0.1:' + port;
  const child = spawn(process.execPath, ['server.mjs'], { cwd: source, stdio: 'ignore', env: { ...process.env, CENTRAL_BACKUP_ON_START: '0', WORKFLOW_PORT: port, WORKFLOW_HOME: join(dir, 'home'), WORKFLOW_DATA_ROOT: join(dir, 'site') } }), stopped = new Promise(r => child.once('exit', r));
  t.after(async () => { child.kill(); await stopped; rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); });
  await until(() => fetch(url + '/api/setup', { method: 'POST', headers: { Origin: url, 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'portal', password }) }).then(r => r.ok, () => false), 'Workflow start');
  const { store, engine, act, ask, request } = company(), tasks = workflow(store, engine, workflowSettings({ WF_URL: url, WF_LOGIN: 'portal', WF_PASSWORD: password, WF_SITE: 'shop' }));
  assert.equal(tasks.tasksOf('portal'), null);
  act('ada', 'person', { login: 'may', person: { workflow: 'portal' } });
  const id = ask(request.id, 'secret title'); await tasks.sync(); assert.equal(tasks.summary().issue, ''); assert.equal(tasks.summary().open, 1);
  const session = await fetch(url + '/api/login', { method: 'POST', headers: { Origin: url, 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'portal', password }) }).then(r => r.headers.get('set-cookie').split(';')[0]);
  const board = () => fetch(url + '/api/state', { headers: { Origin: url, Cookie: session } }).then(r => r.json()), made = (await board()).tasks.find(x => x.title.includes(request.name));
  assert.ok(made); assert.doesNotMatch(JSON.stringify(made), /secret/i);
  const taken = await fetch(url + '/api/tasks', { method: 'POST', headers: { Origin: url, Cookie: session, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'take', id: made.id, version: made.version }) }); assert.equal(taken.status, 200);
  await tasks.sync(); assert.deepEqual(tasks.tasksOf('portal').map(x => x.id), [made.id]);
  act('ada', 'reply', { id, status: request.statuses.at(-1) }); await tasks.sync(); assert.equal(tasks.summary().issue, ''); assert.equal(tasks.summary().open, 0);
  assert.equal((await board()).tasks.find(x => x.id === made.id)?.state ?? 'closed', 'closed');
  act('ada', 'reply', { id, status: request.statuses[0] }); await tasks.sync(); assert.equal(tasks.summary().open, 1, 'an opened request gets a new task');
  await tasks.stop();
});

test('tiles know which app is running, and other computers never get a link to 127.0.0.1', async t => {
  const port = await listen(t, createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<!doctype html><title>Acme · Workflow</title>'); }));
  const apps = await suite({ PORTAL_WORKFLOW_URL: 'http://127.0.0.1:' + port, PORTAL_SALES_URL: 'http://127.0.0.1:' + port, PORTAL_TRAINING_URL: 'https://learn.example' }).list(), by = id => apps.find(a => a.id === id);
  assert.deepEqual([by('workflow').open, by('sales').open, by('training').open], [true, false, undefined]);
  assert.deepEqual(addresses({ PORTAL_SALES_URL: 'https://sales.example' }, { origin: 'https://portal.example' }).map(a => a.url), ['https://sales.example']);
  for (const bad of ['http://10.0.0.5', 'https://x.example/', 'javascript:alert(1)', 'x']) assert.throws(() => addresses({ PORTAL_SALES_URL: bad }), /PORTAL_SALES_URL/);
  assert.equal(addresses({ LEDGER_DATA_ROOT: 'x' }).find(a => a.id === 'accounting').url, 'http://127.0.0.1:8766'); assert.match(addresses({}, { demo: true }).find(a => a.id === 'workflow').url, /4371$/);
  const base = 'http://127.0.0.1:' + await listen(t, serve({ store: openStore(), demo: true })); assert.equal((await fetch(base + '/api/suite')).status, 401);
});

test('after an update the portal waits for open forms, then restarts with its records', { timeout: 60e3 }, async t => {
  const home = mkdtempSync(join(tmpdir(), 'portal-restart-')), updates = join(home, 'Programs', 'Business Suite', 'Updates'), started = join(home, 'started');
  mkdirSync(updates, { recursive: true });
  const release = letter => writeFileSync(join(updates, 'installed.json'), JSON.stringify({ apps: { 'Employee Portal': { root, version: letter.repeat(40) } } })); release('a');
  assert.deepEqual([inSuite(root, { LOCALAPPDATA: home }), inSuite(home, { LOCALAPPDATA: home }), inSuite(root, {})], [true, false, false]);
  // Each start writes down its process, so that the test can stop the one the restart leaves behind.
  const preload = join(home, 'started.mjs'); writeFileSync(preload, "import { appendFileSync } from 'node:fs';\nappendFileSync(" + JSON.stringify(started) + ", process.pid + ' ');");
  const pids = () => existsSync(started) ? readFileSync(started, 'utf8').trim().split(' ').map(Number) : [];
  const free = createServer(), port = await new Promise(r => free.listen(0, '127.0.0.1', () => { const { port } = free.address(); free.close(() => r(port)); })), url = 'http://127.0.0.1:' + port;
  const env = { ...process.env, LOCALAPPDATA: home, PORTAL_HOME: join(home, 'records'), PORTAL_PORT: port, CENTRAL_BACKUP_ON_START: '0' }; for (const k of Object.keys(env)) if (/^(WF_|PORTAL_(ORIGIN|SMTP|MAIL))/.test(k)) delete env[k];
  spawn(process.execPath, ['--import', pathToFileURL(preload).href, 'server.mjs'], { cwd: root, stdio: 'ignore', env });
  t.after(async () => { for (const pid of pids()) try { process.kill(pid); } catch { /* Already stopped. */ } await delay(500); rmSync(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); });
  const up = () => fetch(url).then(r => r.ok, () => false), act = x => fetch(url + '/api', { method: 'POST', headers: { Origin: url, 'Content-Type': 'application/json' }, body: JSON.stringify(x) }).then(r => r.json());
  await until(up, 'first start'); await act({ action: 'begin', company: 'Kept', person: 'Ada', login: 'ada', password, blueprint: 'floor' });
  const page = await fetch(url, { headers: { Accept: 'text/html' } }).then(r => r.text()), base = url + /\/_suite\/[a-f0-9-]+\//.exec(page)[0], script = await fetch(base + 'client.js').then(r => r.text());
  assert.match(script, /suiteEditor/); assert.doesNotMatch(script, /localStorage|indexedDB/, 'unsent forms are never stored');
  const say = word => fetch(base + word, { method: 'POST', headers: { Origin: url } }).then(r => r.text());
  assert.equal(await say('editing'), 'running'); release('b'); await delay(5000);
  assert.equal(await say('editing'), 'waiting'); assert.equal(pids().length, 1, 'an open form holds up the restart');
  assert.equal(await say('idle'), 'prepare'); await say('locked');
  await until(async () => pids().length === 2 && await up(), 'restart'); assert.equal(await say('locked'), 'restarted');
  assert.equal((await act({ action: 'login', login: 'ada', password })).settings.company, 'Kept');
});
