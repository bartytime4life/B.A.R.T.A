import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { configuration } from './lib/config.mjs';
import { Accounts, requireInput } from './lib/accounts.mjs';
import { Store } from './lib/store.mjs';
import { sourceFor } from './lib/source.mjs';
import { seed } from './lib/demo.mjs';

const assets = new Map([
  ['/', ['index.html','text/html']], ['/app.js',['app.js','text/javascript']],
  ['/style.css',['style.css','text/css']], ['/mark.svg',['mark.svg','image/svg+xml']]
]);
const headers = {
  'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer', 'X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Cross-Origin-Resource-Policy':'same-origin', 'X-Frame-Options':'DENY'
};

async function json(req) {
  requireInput(req.headers['content-type']?.split(';')[0] === 'application/json','JSON required.',415);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    requireInput(size <= 32768,'Request too large.',413);
    chunks.push(chunk);
  }
  let input;
  try { input = JSON.parse(Buffer.concat(chunks).toString()); }
  catch { requireInput(false,'Invalid JSON.'); }
  requireInput(input && typeof input === 'object' && !Array.isArray(input), 'Send a JSON object.');
  return input;
}

function database(config) {
  if (config.demo) return new DatabaseSync(':memory:');
  // Check the target before creating folders, including paths beneath an existing link.
  let parent = resolve(config.home);
  while (!existsSync(parent)) {
    if (dirname(parent) === parent) throw Error('Workflow storage drive is unavailable.');
    parent = dirname(parent);
  }
  const target = resolve(realpathSync(parent),relative(parent,config.home));
  const protectedDirs = [import.meta.dirname,config.root,config.operations].map(dir=>realpathSync(dir));
  function checkHome(home) {
    for (const dir of protectedDirs) {
      const rel = relative(dir, home);
      if (!isAbsolute(rel) && !rel.startsWith('..'+sep) && rel !== '..') {
        throw Error('Keep WORKFLOW_HOME outside application and site folders.');
      }
    }
  }
  checkHome(target);
  mkdirSync(config.home, {recursive:true, mode:0o700});
  const home = realpathSync(config.home);
  checkHome(home);
  return new DatabaseSync(join(home, 'workflow.sqlite'));
}

export async function buildServer(config) {
  const source = await sourceFor(config);
  const initial = source();
  const {demo,origin,links} = config;
  const db = database(config);
  let accounts, store;
  try {
    db.exec('PRAGMA busy_timeout = 3000; PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE; COMMIT');
    store = new Store(db,initial.site.site);
    accounts = new Accounts(db);
    if (origin && accounts.empty()) throw Error('Create the first admin locally before enabling WORKFLOW_ORIGIN.');
    if (demo) seed(store,initial.tasks,initial.today);
  } catch (err) { db.close(); throw err; }

  const cookieName = origin ? '__Host-workflow' : 'workflow_local_' + config.port;
  const cookie = id => cookieName + '=' + id + '; Path=/; HttpOnly; SameSite=Strict' +
    (origin ? '; Secure' : '') + (id ? '' : '; Max-Age=0');
  const server = createServer(async (req,res) => {
    const send = (data, code=200, type='application/json') => {
      res.writeHead(code, {...headers,'Content-Type':type + '; charset=utf-8'});
      res.end(type === 'application/json' ? JSON.stringify(data) : data);
    };
    try {
      const expected = origin || 'http://127.0.0.1:' + req.socket.localPort;
      const post = req.method === 'POST';
      requireInput(req.headers.host === new URL(expected).host && req.headers['sec-fetch-site'] !== 'cross-site' &&
        (!(post || req.headers.origin) || req.headers.origin === expected),'Open the configured Workflow address.',403);
      requireInput(post || req.method === 'GET','Unsupported method.',405);
      const path = req.url;
      if (!post && assets.has(path)) {
        const [file,type] = assets.get(path);
        return send(readFileSync(new URL('./public/' + file,import.meta.url)),200,type);
      }
      const input = post ? await json(req) : null;
      const key = (req.headers.cookie || '').split(/; */).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
      const user = demo ? {login:'alex', role:'operator'} : accounts.current(key);
      if (!post && path === '/api/session') return send({user,demo,setup:!demo && accounts.empty()});
      if (!demo && post && (path === '/api/setup' || path === '/api/login')) {
        const setup = path === '/api/setup';
        requireInput(!setup || (!origin && accounts.empty()),'Setup is closed.',403);
        const next = setup ? await accounts.create(input,true) : await accounts.verify(input);
        accounts.sessions.delete(key);
        res.setHeader('Set-Cookie',cookie(accounts.issue(next)));
        return send({user:next});
      }
      if (post && path === '/api/logout') {
        accounts.sessions.delete(key);
        res.setHeader('Set-Cookie',cookie(''));
        return send({ok:true});
      }
      requireInput(user, 'Please sign in.',401);
      if (!demo && post && path === '/api/password') {
        await accounts.password(input,key);
        res.setHeader('Set-Cookie',cookie(''));
        return send({ok:true});
      }
      if (!demo && post && path === '/api/team') {
        requireInput(user.role === 'admin','Only admins can manage accounts.',403);
        if (input.action === 'toggle') accounts.toggle(input,user.login);
        else {
          requireInput(input.action === 'add','Choose an account action.');
          await accounts.create(input,false,key);
        }
        return send({ok:true});
      }
      if (!post && path === '/api/board') {
        const snapshot = source();
        const team = demo ? ['alex','jordan','taylor'].map(login=>({login,role:'operator',active:1})) :
          accounts.list().filter(row=>row.active || user.role==='admin');
        return send({...snapshot,tasks:store.list(snapshot.tasks),links,user,demo,team});
      }
      if (post && path === '/api/history') return send(store.history(input.id));
      if (post && path === '/api/tasks') {
        requireInput(user.role !== 'viewer','Viewer accounts cannot change work.',403);
        // Check the latest evidence on every save, including between manual refreshes.
        return send(store.save(source().tasks,input,user.login));
      }
      send({error:'Not found.'},404);
    } catch (error) {
      if (error.status) return send({error:error.message},error.status);
      console.error('Workflow request failed.',error.code || error.name);
      send({error:'Could not read the workspace. Check the original site folder and host, then refresh.'},503);
    }
  });
  server.once('close',()=>db.close());
  return server;
}

async function main() {
  process.umask(0o077);
  const config = configuration(process.argv.slice(2),process.env);
  const server = await buildServer(config);
  const url = config.origin || 'http://127.0.0.1:' + config.port;
  server.on('error',err=>{
    console.error('Could not start Workflow.',err.code);
    process.exitCode = 1;
  });
  server.listen(config.port,'127.0.0.1',()=>{
    console.log(config.demo ? 'Workflow sample · resets on stop' : 'Workflow',url);
    if (config.open) {
      const cmd = {win32:['rundll32.exe','url.dll,FileProtocolHandler'],darwin:['open']}[process.platform] ?? ['xdg-open'];
      spawn(cmd[0],[...cmd.slice(1),url],{stdio:'ignore'}).on('error',()=>console.log('Open',url)).unref();
    }
  });
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>server.close());
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error=>{ console.error('Workflow:',error.message); process.exitCode = 1; });
}
