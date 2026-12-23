// Cooperative restart for the Windows suite. A lost page is never assumed saved.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');

function version(app, root) {
  try {
    const dir = path.join(process.env.LOCALAPPDATA, 'Programs', 'Business Suite', 'Updates');
    if (fs.existsSync(path.join(dir, 'pending.json'))) return;
    const state = JSON.parse(fs.readFileSync(path.join(dir, 'installed.json'), 'utf8'));
    const entry = state.apps[app];
    if (path.resolve(entry.root).toLowerCase() === path.resolve(root).toLowerCase() &&
        /^[a-f0-9]{40}$/.test(entry.version)) return entry.version;
  } catch { /* Standalone installation or an update still being committed. */ }
}

function watch(app, { busy = () => false, closeStreams = () => {} } = {}) {
  const initial = version(app, __dirname);
  const store = path.join(process.env.USERPROFILE || require('node:os').homedir(), 'Central Storage Backups');
  if (process.argv.includes('--demo') || (!initial && !fs.existsSync(path.join(store, 'draft-sync.json'))))
    return server => server;
  const client = (initial ? ['disk-drafts.js','restart-client.js'] : ['disk-drafts.js']).map(name =>
    fs.readFileSync(path.join(__dirname, name), 'utf8')).join('\n');
  const pages = new Map(), servers = new Set(), active = new Set();
  let pending = false, stopping = false;
  const ready = () => [...pages.values()].every(v => v === 'locked' || v === 'idle');

  function route(req, res, next) {
    // Requests already queued on keep-alive sockets can arrive after close().
    if (stopping) {
      res.writeHead(503, {Connection:'close', 'Retry-After':'2', 'Cache-Control':'no-store'});
      return res.end();
    }
    const match = /^\/_suite\/([a-f0-9-]{36})\/(client\.js|idle|editing|locked|closed|resume)$/.exec(req.url);
    if (match) {
      const [, id, action] = match;
      const script = action === 'client.js';
      if (req.method !== (script ? 'GET' : 'POST') ||
          (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
          (req.headers.origin && !['http://', 'https://'].some(p => p + req.headers.host === req.headers.origin))) {
        res.writeHead(403); res.end(); return;
      }
      res.writeHead(200, {'Cache-Control':'no-store', 'Cross-Origin-Resource-Policy':'same-origin',
        'Content-Type':script ? 'text/javascript' : 'text/plain'});
      if (script) return res.end(client);
      if (!initial) return res.end('running');
      if (action === 'resume' && req.headers['x-suite-page'] === id) {
        pages.set(id, 'editing');
        return res.end('resumed');
      }
      if (!pages.has(id)) return res.end('restarted');
      if (action === 'closed') pages.delete(id);
      else pages.set(id, action);
      return res.end(!pending ? 'running' : ready() ? 'prepare' : 'waiting');
    }
    active.add(res);
    const done = () => active.delete(res);
    res.once('close', done);
    res.once('finish', done);
    // These servers send HTML in a single end() call without compression.
    const head = res.writeHead, end = res.end;
    let html = false;
    res.writeHead = function(code, ...args) {
      const headers = args.at(-1);
      const type = headers?.['Content-Type'] || headers?.['content-type'] || '';
      html = code === 200 && req.method === 'GET' && type.startsWith('text/html') &&
        (req.headers['sec-fetch-dest'] === 'document' || req.headers.accept?.includes('text/html'));
      if (type.startsWith('text/event-stream')) done();
      return head.call(this, code, ...args);
    };
    res.end = function(body, ...args) {
      if (html && body) {
        const id = randomUUID();
        if (initial) pages.set(id, 'loading');
        const tag = '<script src="/_suite/' + id + '/client.js"></script>';
        body = body.toString().replace(/<meta\s+charset=[^>]+>/i, match => match + tag);
        if (!body.includes(tag)) body = body.replace(/<html\b[^>]*>/i, match => match + tag);
      }
      return end.call(this, body, ...args);
    };
    return next(req, res);
  }
  const timer = setInterval(() => {
    if (!initial) return;
    const current = version(app, __dirname);
    if (!current || current === initial || stopping) return;
    pending = true;
    if (active.size || busy() || [...pages.values()].some(v => v !== 'locked')) return;
    stopping = true;
    clearInterval(timer);
    // Let server close listeners release SQLite locks and background work finish.
    process.once('beforeExit', () => {
      const args = process.argv.slice(1).filter(a => a !== '--open');
      const child = spawn(process.execPath, [...process.execArgv, ...args], {
        cwd: process.cwd(), windowsHide: true, stdio: 'ignore', detached: true
      });
      child.on('error', error => console.error('Restart failed:', error.message));
      child.unref();
    });
    for (const server of servers) server.close();
    closeStreams();
  }, 2000);
  timer.unref();
  return server => {
    servers.add(server);
    server.once('close', () => {
      servers.delete(server);
      if (!servers.size) clearInterval(timer);
    });
    const handlers = server.listeners('request');
    for (const handler of handlers) server.removeListener('request', handler);
    server.on('request', (req, res) => route(req, res, () => {
      for (const handler of handlers) handler.call(server, req, res);
    }));
    return server;
  };
}
module.exports = watch;
