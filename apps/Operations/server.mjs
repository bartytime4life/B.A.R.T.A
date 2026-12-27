import watchUpdates from "./suite-restart.cjs";
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { readProduction } from './src/reader.mjs';
import { demoSnapshot } from './src/demo.mjs';
import { buildReport } from './src/report.mjs';
import { addresses, openNow } from './src/apps.mjs';

const assets = new Map([
  ['/', ['index.html', 'text/html']], ['/style.css', ['style.css', 'text/css']],
  ['/qwen.js',['qwen.js','text/javascript']], ['/qwen.css',['qwen.css','text/css']],
  ['/app.js', ['app.js', 'text/javascript']], ['/mark.svg', ['mark.svg', 'image/svg+xml']],
  ['/help', ['help.html', 'text/html']], ['/help.css', ['help.css', 'text/css']]
]);

export function serverFor(getReport, links = [], { demo = false } = {}) {
  return createServer((req, res) => {
    const host = '127.0.0.1:' + req.socket.localPort;
    function send(code, mime, body) {
      res.writeHead(code, {
        'Content-Type': mime + '; charset=utf-8', 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        'Cross-Origin-Resource-Policy': 'same-origin'
      });
      res.end(body);
    }
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host) ||
        req.headers['sec-fetch-site'] === 'cross-site') return send(403, 'text/plain', 'Local access only.');
    if (suiteMenu(req, res, 'operations', { demo })) return;
    if (req.url === '/api/qwen' && req.method === 'POST')
      return import('./local-qwen.cjs').then(m => m.default(req,res));
    if (req.url === '/api/suite-drafts' && req.method === 'POST' && !process.argv.includes('--demo'))
      return import('./suite-drafts.cjs').then(m => m.default(req,res,'Operations',true));
    if (req.method !== 'GET') return send(405, 'text/plain', 'Read only.');
    try {
      if (req.url === '/api/report') return send(200, 'application/json', JSON.stringify(getReport()));
      if (req.url === '/api/apps') {
        openNow(links).then(apps => send(200, 'application/json', JSON.stringify(apps)));
        return;
      }
      if (!assets.has(req.url)) return send(404, 'text/plain', 'Not found.');
      const [name, type] = assets.get(req.url);
      send(200, type, readFileSync(new URL('./public/' + name, import.meta.url)));
    } catch (error) {
      console.error(error.message);
      send(503, 'text/plain', 'Report unavailable. Check the site folder and the terminal, then refresh.');
    }
  });
}

export function selectRoot(values, env, settingsFile) {
  if (values.demo && values.root !== undefined) throw Error('Choose either --demo or --root.');
  if (values.demo) return null;
  let root = values.root ?? env.OPERATIONS_DATA_ROOT;
  if (root === undefined && settingsFile) {
    try {
      root = readFileSync(settingsFile, 'utf8').trim();
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  if (root !== undefined && !root.trim()) throw Error('Empty data root. Use --demo for sample data.');
  return root ?? null;
}

import requestStartupBackup from "./central-backup.cjs";
import suiteMenu from './suite-menu.cjs';

const usage = `Operations: a read-only review of what your business apps disagree about.

Usage: node server.mjs [options]

  --demo         Show the built-in sample data and read no site folder.
  --root <path>  Read this site folder.
  --port <n>     Listen on this port. The default is 4350.
  --open         Open the page in a browser (Windows).
  --watch        Save one summary a day to the site folder, after 2 AM site time.
  --report       Print the report as JSON and exit. Exit code 2 means a feed was rejected.
  --help         Show this text.

Without --root, Operations reads the folder named by OPERATIONS_DATA_ROOT, then
the one in operations-root.txt beside server.mjs. With neither, it shows the
sample data. OPERATIONS_PORT also sets the port.

Guides: https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Operations/docs/README.md`;

async function main() {
  const { values } = parseArgs({ options: {
    demo: { type: 'boolean' }, open: { type: 'boolean' }, report: { type: 'boolean' },
    root: { type: 'string' }, port: { type: 'string' }, watch: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' }
  }});
  if (values.help) return console.log(usage);
  const root = selectRoot(values, process.env, new URL('./operations-root.txt', import.meta.url));
  if (!root && values.watch) throw Error('Choose a real data root before using --watch.');
  if (!root && values.report && !values.demo) throw Error('Use --demo or configure an Operations data root.');
  const port = Number(values.port ?? process.env.OPERATIONS_PORT ?? 4350);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid port.');
  // An explicit --root always addresses that local site alone.
  const drive = root && !values.root ? selectRoot({}, {
    OPERATIONS_DATA_ROOT: process.env.OPERATIONS_DRIVE_INTAKE
  }, new URL('./operations-drive.txt', import.meta.url)) : null;
  let siteID;
  function report() {
    const snapshot = root ? readProduction(root, drive) : demoSnapshot();
    siteID ??= snapshot.site.site;
    if (snapshot.site.site !== siteID) throw Error('Site changed. Restart Operations to switch sites.');
    return buildReport(snapshot, { demo: !root });
  }
  const first = report();
  const watcher = values.watch ? await import('./src/watch.mjs') : null;
  if (values.report) {
    if (watcher) watcher.saveReport(root, first);
    console.log(JSON.stringify(first, null, 2));
    if (first.drive?.active === false || Object.values(first.feeds).some(f => f.state === 'invalid')) process.exitCode = 2;
    return;
  }
  // The sample apps open at other ports, so the sample links to none.
  const server = serverFor(report, root ? addresses(process.env) : [], { demo: !root });
  if (!values.demo) watchUpdates('Operations')(server);
  server.on('error', error => { console.error(error.message); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => {
    if (!values.demo) requestStartupBackup();
    const url = 'http://127.0.0.1:' + port + '/';
    console.log('Operations • ' + (root ? 'local outboxes' : 'SAMPLE DATA') + ' • ' + url);
    if (watcher) watcher.schedule(root, first, report);
    if (values.open && process.platform === 'win32') {
      const child = spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' });
      child.on('error', () => console.error('Open ' + url + ' in a browser.'));
      child.unref();
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
