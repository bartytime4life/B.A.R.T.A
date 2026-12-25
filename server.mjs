import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, rmSync, statSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, isAbsolute, extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { createEngine, Problem, need } from './public/engine.js';
import { openStore } from './store.mjs';
import { Accounts } from './accounts.mjs';
import { backUp, backups } from './backup.mjs';
import { suite } from './suite.mjs';
import { workflow, configuration as workflowSettings } from './workflow.mjs';
import { mail, configuration as mailSettings } from './mail.mjs';
import { seed } from './public/sample.js';
import watchUpdates from './suite-restart.cjs';
import requestStartupBackup from './central-backup.cjs';

const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const assets = new Map(readdirSync(new URL('./public/', import.meta.url)).filter(n => mime[extname(n)]).map(n =>
  ['/' + n, [readFileSync(new URL('./public/' + n, import.meta.url)), mime[extname(n)]]]));
assets.set('/', assets.get('/index.html'));
assets.set('/screen', assets.get('/screen.html'));

const maxFile = 15 * 1024 ** 2;
const starts = (b, ...bytes) => bytes.every((v, i) => b[i] === v);
/** Pictures are recognized by their content. Everything else is offered as a download and never opened by the portal. */
function kindOf(name, b) {
  if (starts(b, 0x89, 0x50, 0x4e, 0x47)) return ['image/png', true];
  if (starts(b, 0xff, 0xd8, 0xff)) return ['image/jpeg', true];
  if (starts(b, 0x47, 0x49, 0x46, 0x38)) return ['image/gif', true];
  if (starts(b, 0x52, 0x49, 0x46, 0x46) && b.subarray(8, 12).toString('latin1') === 'WEBP') return ['image/webp', true];
  need(/\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|csv|txt|rtf|zip|ics)$/i.test(name), 'Use a picture (PNG, JPEG, GIF, WebP) or an office, PDF, text, calendar or ZIP file.');
  return ['application/octet-stream', false];
}
async function readBody(req, limit) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    need(size <= limit, 'That is too large. The limit is ' + Math.round(limit / 1024 ** 2) + ' MB.', 413);
    parts.push(part);
  }
  return Buffer.concat(parts);
}

export function serve({ store, home, demo = false, origin, env = {} }) {
  // The engine says that something happened and to whom. Only the section is named, because e-mail is not private.
  const news = { request: ['New: ', 'Something new is waiting for you under '], message: ['New message: ', 'Somebody added a message under '], answer: ['Answered: ', 'There is an answer for you under '] };
  const notify = (what, { to, section }) => {
    if (!post.enabled || !engine.settings().mail.requests) return;
    for (const p of to.map(engine.person)) if (p?.active && !p.prefs?.noMail) post.add(p.email, news[what][0] + section, news[what][1] + '“' + section + '” in the portal.' + where);
  };
  const engine = createEngine(store.tables, { notify }), accounts = new Accounts(store, engine);
  // The sample company never writes to another program or to anybody.
  const post = mail(store, demo ? null : mailSettings(env)), tasks = workflow(store, engine, demo ? null : workflowSettings(env)), apps = suite(env, { demo, origin });
  const where = origin ? '\n\nOpen ' + origin : '\n\nOpen the portal to read it.';
  if (origin && (new URL(origin).origin !== origin || !origin.startsWith('https://') || !engine.ready()))
    throw Error('Finish the first setup on this computer, then set PORTAL_ORIGIN to a private https:// address without a slash at the end.');
  const memory = new Map(); // Sample uploads are never written to disk.
  const files = {
    write: (id, b) => demo ? memory.set(id, b) : writeFileSync(join(home, 'files', id), b, { mode: 0o600, flag: 'wx' }),
    read: id => demo ? memory.get(id) : readFileSync(join(home, 'files', id)),
    drop: id => demo ? memory.delete(id) : rmSync(join(home, 'files', id), { force: true }),
  };
  if (!demo) mkdirSync(join(home, 'files'), { recursive: true, mode: 0o700 });
  let backupError = '';
  const save = () => {
    try { backupError = ''; return backUp(store, home); }
    catch (e) { backupError = 'The last backup failed. Check free space and the data folder.'; console.error('Backup failed:', e.message); }
  };
  const daily = () => {
    if (!engine.ready()) return;
    const newest = backups(home)[0], day = engine.today();
    if (newest?.slice(0, 10) !== day) save();
    for (const id of engine.unusedFiles()) {
      let age = Infinity;
      try { age = Date.now() - statSync(join(home, 'files', id)).mtimeMs; } catch { /* Already gone. */ }
      if (age > 2 * 864e5) { store.write(() => engine.dropFile(id)); files.drop(id); }
    }
  };

  /** After every change and once a minute, because an alert can start on a later day. */
  const deliver = () => {
    if (demo || !engine.ready()) return;
    try {
      store.write(() => {
        for (const a of engine.alertsToSend()) if (post.enabled && engine.settings().mail.alerts) for (const p of a.to.map(engine.person))
          // An emergency also reaches people who switched e-mail off.
          if (!p.prefs?.noMail || a.level === 'Emergency') post.add(p.email, a.level + ': ' + a.title, [a.title, a.body, a.contact].filter(Boolean).join('\n\n') + where);
      });
    } catch (e) { console.error('E-mail could not be prepared:', e.message); }
    void post.send();
    void tasks.sync();
  };

  const server = createServer(async (req, res) => {
    const expected = origin || 'http://127.0.0.1:' + req.socket.localPort;
    const cookie = origin ? '__Host-portal' : 'portal_' + req.socket.localPort;
    const key = req.headers.cookie?.split(/; */).find(v => v.startsWith(cookie + '='))?.slice(cookie.length + 1);
    const send = (status, data, type = 'application/json', more = {}) => {
      res.writeHead(status, {
        'Content-Type': type + (type.startsWith('text/') || type.endsWith('json') ? '; charset=utf-8' : ''), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'", ...more,
      });
      res.end(Buffer.isBuffer(data) ? data : JSON.stringify(data));
    };
    const session = login => {
      accounts.sessions.delete(key);
      res.setHeader('Set-Cookie', cookie + '=' + (login ? accounts.open(login) : '') + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + (login ? 28800 : 0) + (origin ? '; Secure' : ''));
    };
    try {
      if (req.headers.host !== new URL(expected).host) return send(403, { error: 'Open the portal at ' + expected });
      const url = new URL(req.url, expected), path = url.pathname;
      if (req.method === 'GET' && assets.has(path)) return send(200, ...assets.get(path));
      if (req.headers['sec-fetch-site'] === 'cross-site' || (req.headers.origin && req.headers.origin !== expected)) return send(403, { error: 'Use the portal page.' });
      if (req.method === 'POST' && req.headers.origin !== expected) return send(403, { error: 'Use the portal page.' });

      const user = accounts.current(key);
      const view = login => {
        const me = engine.person(login), out = engine.state(me);
        if (me.role === 'admin') {
          out.accounts = Object.fromEntries(out.people.map(p => [p.login, demo || accounts.hasPassword(p.login)]));
          out.backup = demo ? { sample: true } : { list: backups(home), error: backupError, home };
          out.links = { workflow: tasks.summary(), mail: post.summary() };
        }
        const mine = me.workflow && tasks.tasksOf(me.workflow);
        if (mine) out.tasks = { url: tasks.summary().url, list: mine };
        return { ...out, demo };
      };
      if (path === '/api/screen' && req.method === 'GET') return send(200, engine.screen(String(req.headers['x-screen-key'] ?? '')));
      if (path === '/api/brand' && req.method === 'GET') {
        const { company, name, tagline, logo, cover, look, accent, font, corners, tone, density } = engine.settings();
        return send(200, engine.ready() ? { company, name, tagline, logo, cover, look, accent, font, corners, tone, density, demo } : { setup: !origin });
      }
      if (path.startsWith('/files/') && req.method === 'GET') {
        const id = path.slice(7), file = engine.file(id);
        need(file && engine.seesFile(user, id, url.searchParams.get('screen')), 'That file is not available.', 404);
        return send(200, files.read(id), file.type, { 'Content-Disposition': (file.image ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(file.name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16)),
          'Content-Security-Policy': "default-src 'none'; sandbox", ...(file.image ? { 'Cache-Control': 'private, max-age=600' } : {}) });
      }
      if (path === '/api/suite' && req.method === 'GET') {
        need(user, 'Sign in again.', 401);
        return send(200, await apps.list());
      }
      if (path === '/api/files' && req.method === 'POST') {
        need(user, 'Sign in again.', 401);
        const name = (url.searchParams.get('name') ?? '').replace(/[\\/\u0000-\u001f]/g, '').slice(-150), b = await readBody(req, maxFile);
        need(b.length, 'That file is empty.');
        const [type, image] = kindOf(name, b);
        const id = store.write(() => { const id = engine.addFile(user, { name, type, size: b.length, image }); files.write(id, b); return id; });
        return send(200, { id, name, image });
      }
      if (path !== '/api' || !['GET', 'POST'].includes(req.method)) return send(404, { error: 'There is nothing at this address.' });
      if (req.method === 'GET') {
        need(user, 'Sign in again.', 401);
        const p = url.searchParams;
        if (p.has('preview')) return send(200, { ...engine.state(user, { team: p.get('team') ?? '', site: p.get('site') ?? '' }), demo });
        return send(200, view(user.login));
      }
      need(req.headers['content-type'] === 'application/json', 'Use the portal page.', 403);
      const x = JSON.parse(await readBody(req, 1024 ** 2)) ?? {};
      if (x.action === 'begin') {
        need(!origin && !engine.ready(), 'Setup has already finished.', 409);
        const login = String(x.login ?? '').trim().toLowerCase();
        need(/^[a-z0-9_.-]{2,48}$/.test(login), 'Use 2 to 48 letters, digits, dots, underscores or hyphens for the username.');
        need(typeof x.password === 'string' && x.password.length >= 10, 'Choose a password with at least 10 characters.');
        // The password comes first. A setup that fails later leaves nobody locked out.
        await accounts.setPassword(login, x.password);
        store.write(() => engine.begin(x, login));
        session(login);
        return send(200, view(login));
      }
      if (x.action === 'login' || x.action === 'redeem' || (demo && x.action === 'demo-as')) {
        const login = x.action === 'demo-as' ? String(x.login) : x.action === 'login' ? await accounts.verify(x) : await accounts.redeem(x);
        need(engine.person(login)?.active, 'Choose a person.');
        session(login);
        return send(200, view(login));
      }
      if (x.action === 'track') accounts.throttle('~track');
      if (x.action === 'track' && !user) return send(200, { reply: store.write(() => engine.act({ login: '', role: 'member' }, x)) });
      need(user, 'Sign in again.', 401);
      if (x.action === 'logout') { session(null); return send(200, {}); }
      if (x.action === 'password') {
        need(!demo, 'The sample has no passwords.');
        await accounts.verify({ login: user.login, password: x.current });
        await accounts.setPassword(user.login, x.password);
        session(user.login);
        return send(200, { reply: {}, state: view(user.login) });
      }
      if (['code', 'backup', 'export'].includes(x.action)) {
        need(user.role === 'admin', 'Only administrators can do that.', 403);
        if (x.action === 'export') return send(200, engine.setup());
        if (x.action === 'backup') { need(!demo, 'The sample is never saved.'); need(save(), 'The backup failed. Check free space and the data folder.', 500); return send(200, { reply: {}, state: view(user.login) }); }
        const p = engine.person(String(x.login ?? ''));
        need(p?.active, 'Let this person back in first.');
        return send(200, { reply: { codes: [{ login: p.login, name: p.name, code: accounts.code(p.login) }] }, state: view(user.login) });
      }
      if (x.action === 'mail-test') {
        need(user.role === 'admin', 'Only administrators can do that.', 403);
        need(post.enabled, 'Connect a mail server first.');
        need(user.email, 'Add an e-mail address to your own profile first.');
        post.add(user.email, 'A test from ' + engine.settings().name, 'E-mail from the portal works.' + where);
        await post.send();
        return send(200, { reply: {}, state: view(user.login) });
      }
      const reply = store.write(() => engine.act(user, x));
      deliver();
      if (x.action === 'person' && x.person?.active === false) accounts.revoke(x.login);
      if (reply.added) reply.codes = reply.added.map(login => ({ login, name: engine.person(login).name, code: accounts.code(login) }));
      send(200, ['comments', 'track'].includes(x.action) ? { reply } : { reply, state: view(user.login) });
    } catch (e) {
      if (res.headersSent) return res.destroy();
      if (e instanceof Problem) return send(e.status, { error: e.message }, undefined, e.status === 413 ? { Connection: 'close' } : {});
      if (e instanceof SyntaxError) return send(400, { error: 'The request was not readable.' });
      console.error(e);
      send(500, { error: 'The portal could not finish that. Nothing was changed. Check the window it runs in.' });
    }
  });
  if (!demo) server.once('listening', () => {
    daily();
    deliver();
    const timers = [setInterval(daily, 3600e3), setInterval(deliver, 60e3)];
    for (const t of timers) t.unref();
    server.once('close', () => { timers.forEach(clearInterval); });
  });
  /** Lets work with other programs end before the records close. */
  server.finish = () => Promise.all([tasks.stop(), post.send()]);
  server.working = () => tasks.busy() || post.busy();
  return server;
}

/** The suite's updater lists the apps it installed. Any other copy looks after itself. */
function inSuite() {
  try {
    const state = JSON.parse(readFileSync(join(process.env.LOCALAPPDATA, 'Programs', 'Business Suite', 'Updates', 'installed.json'), 'utf8'));
    return resolve(state.apps['Employee Portal'].root).toLowerCase() === resolve(import.meta.dirname).toLowerCase();
  } catch { return false; }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const demo = process.argv.includes('--demo');
  const home = process.env.PORTAL_HOME || join(homedir(), 'Business Suite Data', 'Portal');
  process.umask(0o077);
  if (!demo) {
    if (!isAbsolute(home)) throw Error('Use a full path for PORTAL_HOME.');
    // A live database in a synced folder can be damaged or split into conflicting copies.
    if (home.split(/[\\/]/).some(p => /^(dropbox|google drive|googledrive|my drive)$/i.test(p) || /^(dropbox \(|onedrive|googledrive-)/i.test(p)))
      throw Error('Keep PORTAL_HOME outside Dropbox, OneDrive and Google Drive folders.');
    mkdirSync(home, { recursive: true, mode: 0o700 });
  }
  const store = openStore(demo ? ':memory:' : join(home, 'portal.sqlite'));
  if (demo) store.write(() => seed(createEngine(store.tables), store.tables));
  const port = Number(process.env.PORTAL_PORT || (demo ? 4431 : 4430)), origin = demo ? '' : process.env.PORTAL_ORIGIN;
  const server = serve({ store, home, demo, origin, env: process.env });
  // The suite restarts the portal after an update, once nobody has a form open.
  if (!demo) watchUpdates('Employee Portal', { busy: server.working })(server);
  server.once('close', async () => { await server.finish(); store.close(); });
  server.once('error', e => {
    console.error(e.code === 'EADDRINUSE' ? 'Port ' + port + ' is in use. The portal may already be running. Otherwise set PORTAL_PORT.' : e.message);
    process.exitCode = 1;
    store.close();
  });
  server.listen(port, '127.0.0.1', () => {
    // On its own, the portal never sets up unencrypted daily copies without being asked.
    if (!demo && inSuite()) requestStartupBackup();
    const url = origin || 'http://127.0.0.1:' + server.address().port;
    console.log((demo ? 'Sample company. Everything resets when this window closes.\n' : 'Records: ' + home + '\n') + 'Open ' + url);
    if (process.platform === 'win32' && process.argv.includes('--open')) spawn('explorer.exe', [url], { windowsHide: true }).unref();
  });
}
