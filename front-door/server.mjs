import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { attention } from './lib/attention.mjs';
import { groups } from './lib/catalog.mjs';
import { connection } from './lib/connection.mjs';
import { setting } from './lib/find.mjs';
import { Refused, Supervisor } from './lib/supervisor.mjs';

import { helpdesk, marketing } from './lib/helpdesk.mjs';
import { practice } from './lib/practice.mjs';

const files = new Map([
  ['/switch.html',['switch.html','text/html; charset=utf-8']], ['/switch.css',['switch.css','text/css']],
  ...['switch.js','switch-model.js','switch-files.js','switch-systems.js'].map(name => ['/'+name,[name,'text/javascript']]),
  ['/marketing.html',['marketing.html','text/html; charset=utf-8']],
  ['/marketing.css',['marketing.css','text/css']], ['/marketing.js',['marketing.js','text/javascript']],
  ['/campaign-model.js',['campaign-model.js','text/javascript']],
  ['/it.html', ['it.html','text/html; charset=utf-8']], ['/it.css',['it.css','text/css']],
  ['/it.js',['it.js','text/javascript']], ['/it-model.js',['it-model.js','text/javascript']],
  ['/', ['index.html', 'text/html; charset=utf-8']], ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']], ['/mark.svg', ['mark.svg', 'image/svg+xml']],
].map(([path, [name, type]]) => [path, { type, body: readFileSync(join(import.meta.dirname, 'public', name)) }]));

const headers = {
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
};

export function buildServer(supervisor, { env = process.env, copies = practice(supervisor) } = {}) {
  const look = attention();
  const stores = new Map([['/api/it', helpdesk(supervisor.demo)], ['/api/marketing', marketing(supervisor.demo)]]);
  const server = createServer(async (req, res) => {
    const send = (code, value, type = 'application/json') => {
      for (const [name, value] of Object.entries(headers)) if (!res.hasHeader(name)) res.setHeader(name, value);
      res.writeHead(code, { 'Content-Type': type });
      res.end(type === 'application/json' ? JSON.stringify(value) : value);
    };
    try {
      // Only pages opened from this computer, at this address, may ask or act.
      const { port } = req.socket.address();
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) return send(421, { error: 'Open B.A.R.T.A at 127.0.0.1.' });
      const site = req.headers['sec-fetch-site'];
      if (req.method === 'GET' && stores.has(req.url)) {
        if(site && site !== 'same-origin') return send(403,{error:'Open this page from the launcher.'});
        return await stores.get(req.url).handle(req,send);
      }
      if (req.method === 'GET') {
        if (req.url === '/api/status') {
          if (site && site !== 'same-origin' && site !== 'none') return send(403, { error: 'Not allowed from another page.' });
          const apps = await supervisor.status();
          return send(200, {
            demo: supervisor.demo, groups, apps, attention: await look(apps, supervisor.demo),
            connection: supervisor.demo ? { state: 'sample' } : connection(env),
          });
        }
        if (req.url === '/api/practice') {
          if (site && site !== 'same-origin') return send(403, { error: 'Not allowed from another page.' });
          return send(200, await copies.status());
        }
        const file = files.get(req.url);
        // The guide hands lists to an app's own window. Keeping that link needs a looser rule, for this page alone.
        if (req.url === '/switch.html') res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        return file ? send(200, file.body, file.type) : send(404, { error: 'Not found.' });
      }
      if (req.method !== 'POST') return send(405, { error: 'Not allowed.' });
      if (req.headers.origin !== `http://${req.headers.host}` || (site && site !== 'same-origin'))
        return send(403, { error: 'Not allowed from another page.' });
      if(stores.has(req.url)) return await stores.get(req.url).handle(req,send);
      if (req.url === '/api/practice/start' || req.url === '/api/practice/stop') {
        await (req.url.endsWith('start') ? copies.startAll() : copies.stopAll());
        return send(200, { ok: true });
      }
      const [, action, id] = /^\/api\/(start|stop)\/([a-z]+)$/.exec(req.url) ?? [];
      if (!action) return send(404, { error: 'Not found.' });
      if (id === 'all') await (action === 'start' ? supervisor.startAll() : supervisor.stopAll());
      else await supervisor[action](id);
      send(200, { ok: true });
    } catch (error) {
      if (error instanceof Refused) return send(409, { error: error.message });
      console.error(error);
      if (!res.headersSent) send(500, { error: 'Something went wrong in B.A.R.T.A. Its window has the details.' });
    }
  });
  server.once('close',()=>stores.forEach(store=>store.close()));
  server.copies = copies;
  return server;
}

function show(url) {
  const [program, ...args] = { win32: ['rundll32.exe', 'url.dll,FileProtocolHandler'], darwin: ['open'] }[process.platform] ?? ['xdg-open'];
  spawn(program, [...args, url], { stdio: 'ignore' }).on('error', () => console.log('Open', url)).unref();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { demo: { type: 'boolean' }, open: { type: 'boolean' } } });
  const demo = values.demo ?? false;
  const port = Number(setting('PORT') ?? (demo ? 4301 : 4300));
  const url = `http://127.0.0.1:${port}`;
  const supervisor = new Supervisor({ demo });
  const server = buildServer(supervisor);
  server.on('error', async error => {
    if (error.code !== 'EADDRINUSE') throw error;
    const { probe } = await import('./lib/probe.mjs');
    if (await probe(port, /^(B\.A\.R\.T\.A|Mainspring)$/) === 'app') {
      console.log('B.A.R.T.A is already open at', url);
      if (values.open) show(url);
      return;
    }
    console.error(`Port ${port} is in use by another program. Close it, or set BARTA_PORT to another number.`);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`B.A.R.T.A${demo ? ' with sample data' : ''} is open at ${url}`);
    console.log('Keep this window open. Closing it also closes the apps started from B.A.R.T.A.');
    if (values.open) show(url);
  });
  let leaving = false;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, async () => {
    if (leaving) return;
    leaving = true;
    server.close();
    server.closeAllConnections();
    await Promise.all([supervisor.close(), server.copies.close()]);
    process.exit();
  });
}
