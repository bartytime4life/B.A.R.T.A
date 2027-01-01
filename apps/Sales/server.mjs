import watchUpdates from "./suite-restart.cjs";
import assistant from './assistant.cjs';
import { enableBackup, requestStartupBackup } from './lib/central-backup.mjs';
import { createServer } from 'node:http';
import { createServer as createTLS } from 'node:https';
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { Accounts } from './lib/accounts.mjs';
import { Orders, Problem, requireThat, tracked } from './lib/orders.mjs';
import { configuration } from './lib/config.mjs';
import { setupSummary } from './lib/setup.mjs';
import { readFeeds, readSite } from './lib/feeds.mjs';
import { empty, seed } from './lib/demo.mjs';
import { Customers, changeText, signature, together } from './lib/customers.mjs';
import { shareWaiting } from './lib/waiting.mjs';
import suiteMenu from './suite-menu.cjs';

const files = new Map([['/', ['index.html','text/html']], ['/style.css',['style.css','text/css']],
  ['/insights.js',['insights.js','text/javascript']], ['/help.js',['help.js','text/javascript']],
  ['/orders-csv.js',['orders-csv.js','text/javascript']],
  ['/facts.js',['facts.js','text/javascript']],
  ['/assistant.js',['assistant.js','text/javascript']], ['/assistant.css',['assistant.css','text/css']],
  ['/app.js',['app.js','text/javascript']], ['/mark.svg',['mark.svg','image/svg+xml']]]);
const guideFiles = {
  'Quick-Reference':'quick-help','User-Guide':'user-guide',Troubleshooting:'troubleshooting',
  'Order-Review':'order-review',Installation:'install','Connect-the-Apps':'companions',
  'Backup-and-Restore':'backup',Uninstall:'uninstall',Settings:'configuration',
  'Ask-AI':'assistant','Security-and-Privacy':'security','Pilot-Checklist':'pilot'
};
let guides;
function localGuides() {
  if (guides) return guides;
  const result = {};
  for (const [id,file] of Object.entries(guideFiles)) {
    try { result[id] = readFileSync(new URL('./docs/'+file+'.md', import.meta.url),'utf8'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return guides = result;
}
const headers = {
  'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer',
  'Cross-Origin-Resource-Policy':'same-origin', 'X-Frame-Options':'DENY',
  'Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};

async function body(req) {
  requireThat(req.headers['content-type']?.split(';')[0] === 'application/json', 'JSON required.', 415);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    requireThat(size <= (({ '/api/suite-drafts':1048576, '/api/customers':8388608 })[req.url] ?? 64 * 1024), 'Request too large.', 413);
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString()); } catch { throw new Problem('Invalid JSON.'); }
  requireThat(value && typeof value === 'object' && !Array.isArray(value), 'Expected a JSON object.');
  return value;
}

export function buildServer(config) {
  const { demo, practice, origin, home, root, desk } = config;
  const site = root ? readSite(root) : null;
  if (home) mkdirSync(home, { recursive:true, mode:0o700 });
  const db = new DatabaseSync(home ? join(home, 'sales.sqlite') : ':memory:');
  let orders, accounts, customers, sample;
  try {
    // A single Sales process owns this file. Do not allow another instance
    // to recover its in-flight orders or keep revoked sessions alive.
    db.exec(`PRAGMA locking_mode=EXCLUSIVE; BEGIN EXCLUSIVE;
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY,value TEXT NOT NULL); COMMIT;`);
    accounts = new Accounts(db);
    if (origin && accounts.empty()) throw Error('Start locally without SALES_ORIGIN and create the first manager first.');
    const pinned = db.prepare("SELECT value FROM settings WHERE key='site'").get();
    if (pinned && pinned.value !== site?.site) throw Error('Restore the original SALES_DATA_ROOT for this Sales database.');
    if (!pinned && site) db.prepare("INSERT INTO settings VALUES('site',?)").run(site.site);
    orders = new Orders(db);
    customers = new Customers(db, orders);
    if (demo) sample = practice ? empty() : seed(orders);
  } catch (error) { db.close(); throw error; }

  const share = () => site && !demo ? shareWaiting(root, site, orders.list()) : null;
  share();

  let cache, cachedAt = 0;
  function snapshot(fresh = false) {
    if (sample) return sample;
    if (!fresh && cache && Date.now() - cachedAt < 5000) return cache;
    cache = null;
    let next;
    try { next = readFeeds(root); } catch { throw new Problem('Check the shared site folder and site.json.', 503); }
    requireThat(next.site?.site === site?.site, 'The shared site changed. Restore the original site.', 503);
    cache = next;
    cachedAt = Date.now();
    return cache;
  }
  const cookieName = origin ? '__Host-sales' : 'sales_local';
  const cookie = id => cookieName + '=' + id + '; HttpOnly; SameSite=Strict; Path=/' +
    (origin ? '; Secure' : '') + (id ? '' : '; Max-Age=0');

  async function handle(req,res) {
    const expected = origin || 'http://127.0.0.1:' + req.socket.localPort;
    const send = (value, status = 200, type = 'application/json') => {
      res.writeHead(status, { ...headers, 'Content-Type':type + '; charset=utf-8' });
      res.end(type === 'application/json' ? JSON.stringify(value) : value);
    };
    try {
      requireThat(req.headers.host === new URL(expected).host && (!req.headers.origin || req.headers.origin === expected) &&
        req.headers['sec-fetch-site'] !== 'cross-site', 'Open the configured Sales address.', 403);
      if (suiteMenu(req,res,'sales',{ demo, origin })) return;
      const route = req.url;
      const post = req.method === 'POST';
      if (demo && req.method === 'GET' && ['/tour.js','/tour.css','/insights-tour.js'].includes(route)) {
        const type = route === '/tour.css' ? 'text/css' : 'text/javascript';
        return send(readFileSync(new URL('./public'+route, import.meta.url)), 200, type);
      }
      requireThat(post || req.method === 'GET', 'Unsupported method.', 405);
      if (post) requireThat(req.headers.origin === expected, 'Use the Sales page for changes.', 403);
      if (!post && files.has(route)) {
        const [file,type] = files.get(route);
        return send(readFileSync(new URL('./public/' + file, import.meta.url)), 200, type);
      }
      const input = post ? await body(req) : null;
      const key = (req.headers.cookie || '').split(/; */).find(s => s.startsWith(cookieName + '='))?.slice(cookieName.length+1);
      const user = demo ? { login:'alex', role:'sales' } : accounts.current(key);
      if (!post && route === '/api/session') return send({ demo:!!demo, setup:!demo && accounts.empty(), user });
      if (!demo && post && (route === '/api/setup' || route === '/api/login')) {
        const setup = route === '/api/setup';
        if (setup) requireThat(!origin && accounts.empty(), 'Setup is available on the host only, before first sign-in.', 403);
        const next = setup ? await accounts.create(input,true) : await accounts.verify(input);
        accounts.sessions.delete(key);
        res.setHeader('Set-Cookie', cookie(accounts.session(next)));
        return send({ user:next });
      }
      if (!demo && post && route === '/api/recover') {
        const next = await accounts.recover(input);
        accounts.sessions.delete(key);
        res.setHeader('Set-Cookie', cookie(accounts.session(next)));
        return send({ user:next });
      }
      if (post && route === '/api/logout') {
        accounts.sessions.delete(key);
        res.setHeader('Set-Cookie',cookie(''));
        return send({ ok:true });
      }
      requireThat(user, 'Sign in again.', 401);
      if (route === '/api/assistant') return post ? await assistant.ask(res,input,
        'The app is Sales. Orders are followed by the numbers of units dispatched, packed and remaining. Keep promised, dispatched and returned apart.') :
        send(await assistant.status());
      if (!post && route === '/api/guides') return send(localGuides());
      if (post && !demo && route === '/api/suite-drafts')
        return (await import('./suite-drafts.cjs')).default(req,res,'Sales',user,input);
      if (!post && ['/api/state','/api/refresh'].includes(route)) {
        const data = snapshot(route === '/api/refresh');
        const { sales, shipments, customerReturns, requirements, purchases, ...publicData } = data;
        return send({ ...publicData, customers:together(data.customers, customers.list()), user, demo:!!demo, practice:!!practice,
          undoable:(practice || user.role === 'manager') && !!customers.last(), links:config.links ?? {}, setup:setupSummary(config,data),
          sharingIssue:share(), deskId: desk?.deskId || null, orders:orders.list().map(o => tracked(o,data)),
          team:user.role === 'manager' ? accounts.list() : [],
          recovery:user.role === 'manager' && !demo ? accounts.recovery(user.login) : null });
      }
      if (!post && /^\/api\/history\/SO-\d+$/.test(route)) return send(orders.history(route.split('/').pop()));
      if (post && route === '/api/password' && !demo) {
        await accounts.password(input, user);
        res.setHeader('Set-Cookie', cookie(''));
        return send({ ok:true });
      }
      if (post && route === '/api/recovery' && !demo) {
        requireThat(user.role === 'manager', 'Manager access required.', 403);
        return send({ code:await accounts.recoveryCode(input, user) });
      }
      if (post && route === '/api/team') {
        requireThat(user.role === 'manager', 'Manager access required.', 403);
        if (input.action === 'toggle') accounts.toggle(input,user);
        else await accounts.create(input);
        return send({ ok:true });
      }
      if (post && route === '/api/customers') {
        requireThat(user.role !== 'viewer', 'Read-only access.', 403);
        if (input.action === 'correct') { customers.correct(input); return send({ ok:true }); }
        if (input.action === 'add') return send(customers.add(input, snapshot(false).customers));
        requireThat(practice || user.role === 'manager', 'Only a manager can import customers.', 403);
        if (input.action === 'plan') {
          const plan = customers.plan(input);
          return send({ add:plan.add.length, same:plan.same, kept:plan.kept, change:plan.change.map(changeText), expect:signature(plan) });
        }
        if (input.action === 'import') customers.bring(input, user.login);
        else if (input.action === 'undo') return send(customers.undo(input));
        else requireThat(input.action === 'last', 'Unknown action.');
        const last = customers.last();
        return send({ names:customers.list().map(c => c.name),
          last:last && { number:last.number, source:last.source, at:last.at, by:last.by, added:last.added.length, changed:last.changed.length } });
      }
      if (post && route === '/api/orders') {
        requireThat(user.role !== 'viewer', 'Read-only access.', 403);
        const data = snapshot(true);
        let order;
        try {
          if (input.action === 'create') order = orders.create(input, user.login, data);
          else if (input.action === 'send') order = await orders.send(input, user.login, data, desk);
          else order = orders.change(input, user.login, data);
        } finally { share(); }
        return send({ id:order.id, version:order.version, stage:order.stage, issue:order.issue });
      }
      throw new Problem('Not found.', 404);
    } catch (error) {
      if (error instanceof Problem) return send({ error:error.message }, error.status);
      console.error('Sales request failed:', error.code ?? error.name);
      return send({ error:'Sales could not complete the request. Refresh and check the server.' }, 500);
    }
  }
  const server = config.tls ? createTLS(config.tls,handle) : createServer(handle);
  if (!demo) enableBackup(db, home, server);
  server.once('close', () => db.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  const { values } = parseArgs({ options:{ demo:{type:'boolean'},open:{type:'boolean'},practice:{type:'boolean'},tied:{type:'boolean'} } });
  const config = configuration(process.env, values.demo || values.practice, values.practice);
  const url = config.origin || 'http://127.0.0.1:' + config.port;
  const server = buildServer(config);
  if (!config.demo) watchUpdates('Sales', {busy: () => server.backupBusy?.()})(server);
  server.listen(config.port, config.host, () => {
    if (!config.demo) requestStartupBackup();
    console.log(config.practice ? 'Sales practice copy · empty again when stopped' : config.demo ? 'Sales demo · resets when stopped' : 'Sales', url);
    if (values.open) {
      const launch = { win32:['rundll32.exe','url.dll,FileProtocolHandler'], darwin:['open'] }[process.platform] ?? ['xdg-open'];
      spawn(launch[0], [...launch.slice(1),url], { stdio:'ignore' }).on('error',()=>console.log('Open',url)).unref();
    }
  });
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal, () => server.close());
  // B.A.R.T.A holds the other end of a practice copy. Once it is gone, the copy goes too.
  if (values.tied) process.stdin.on('close', () => process.exit()).resume();
}
