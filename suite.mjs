// The other B.A.R.T.A apps on this computer: their addresses, whether they are running, and whether the suite looks after this copy.
import { get } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { suiteApps } from './public/catalog.js';

/** Visitors from other computers cannot use 127.0.0.1, so with an outside address only apps that have one are offered. */
export function addresses(env, { demo = false, origin = '' } = {}) {
  return suiteApps.flatMap(({ id, name, do: title, page, port, sample, samplePath = '' }) => {
    const key = 'PORTAL_' + id.toUpperCase() + '_URL', own = demo ? '' : env[key];
    if (own) {
      const url = URL.parse(own);
      if (url?.origin !== own || !(url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1')))
        throw Error('Use an https:// address without a slash at the end for ' + key + '.');
    }
    if (!own && origin) return [];
    // Accounting has two editions. The one for a single user has its own port.
    const at = demo ? sample : id === 'accounting' && !env.LEDGER_DATA_ROOT ? 8765 : port;
    return [{ id, name, title, page, url: own || 'http://127.0.0.1:' + at + (demo ? samplePath : '') }];
  });
}

/** Whether this very app answers there. Without "text/html" in Accept, no app takes the question for an open page. */
export function running(url, page) {
  return new Promise(done => {
    let text = '';
    const judge = () => done(!!/<title>([^<]*)/i.exec(text)?.[1].replaceAll('&amp;', '&').includes(page));
    const req = get(url, { agent: false, timeout: 2000, headers: { Accept: '*/*' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400) { res.resume(); return done(true); }
      res.setEncoding('utf8');
      res.on('data', part => { text += part; if (/<\/title>/i.test(text) || text.length > 65536) { judge(); req.destroy(); } });
      res.on('end', judge);
      res.on('error', judge);
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => done(false));
  });
}

export function suite(env, options) {
  const all = addresses(env, options);
  let seen = 0, found = null;
  const look = () => Promise.all(all.map(async ({ page, ...app }) => ({ ...app, ...(app.url.startsWith('http://127.0.0.1:') ? { open: await running(app.url, page) } : {}) })));
  return { list: () => { if (!found || Date.now() - seen > 30e3) { seen = Date.now(); found = look(); } return found; } };
}

/** The suite's updater lists the apps it installed. Any other copy looks after itself. */
export function inSuite(folder, env = process.env) {
  try {
    const state = JSON.parse(readFileSync(join(env.LOCALAPPDATA, 'Programs', 'Business Suite', 'Updates', 'installed.json'), 'utf8'));
    return resolve(state.apps['Employee Portal'].root).toLowerCase() === resolve(folder).toLowerCase();
  } catch { return false; }
}
