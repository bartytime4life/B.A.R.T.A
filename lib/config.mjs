import { homedir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { readFileSync } from 'node:fs';
import { isIPv4 } from 'node:net';

function port(value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 65535) throw Error('Use a port between 1 and 65535.');
  return number;
}
function https(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.origin !== value) throw Error('Use an HTTPS origin without a path or trailing slash.');
  return url.origin;
}

export function configuration(env = process.env, demo = false) {
  if (demo) return { demo, port: 4371, host: '127.0.0.1', links: {} };
  const home = env.WORKFLOW_HOME ?? join(homedir(), '.workflow');
  if (!isAbsolute(home)) throw Error('WORKFLOW_HOME must be an absolute local directory.');
  const root = env.WORKFLOW_DATA_ROOT;
  if (root !== undefined && !root.trim()) throw Error('WORKFLOW_DATA_ROOT cannot be blank.');
  const salesFile = env.WORKFLOW_SALES_CSV;
  if (salesFile !== undefined && !isAbsolute(salesFile)) throw Error('WORKFLOW_SALES_CSV must be an absolute path to the Sales export.');
  if (salesFile !== undefined && !root) throw Error('Set WORKFLOW_DATA_ROOT before WORKFLOW_SALES_CSV.');
  const origin = env.WORKFLOW_ORIGIN === undefined ? null : https(env.WORKFLOW_ORIGIN);
  const host = env.WORKFLOW_BIND ?? '127.0.0.1';
  let tls;
  if (env.WORKFLOW_CERT || env.WORKFLOW_KEY || host !== '127.0.0.1') {
    if (!origin || !env.WORKFLOW_CERT || !env.WORKFLOW_KEY || !isIPv4(host) ||
        !/^(127\.0\.0\.1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host))
      throw Error('Direct HTTPS requires a private IPv4 address, WORKFLOW_ORIGIN, WORKFLOW_CERT and WORKFLOW_KEY.');
    tls = { cert: readFileSync(env.WORKFLOW_CERT), key: readFileSync(env.WORKFLOW_KEY), minVersion: 'TLSv1.2' };
  }
  const listen = port(env.WORKFLOW_PORT ?? 4370);
  if (tls && Number(new URL(origin).port || 443) !== listen) throw Error('Use the listening port in WORKFLOW_ORIGIN.');
  const links = {};
  for (const name of ['purchasing','ledger','shipping','desk','sales','operations']) {
    const value = env['WORKFLOW_' + name.toUpperCase() + '_URL'];
    if (value) links[name] = https(value);
  }
  if (!origin) for (const [name, defaultPort] of Object.entries({ purchasing:4320, ledger:8766, shipping:4340,
    desk:4387, sales:4360, operations:4350 })) {
    links[name] ??= 'http://127.0.0.1:' + defaultPort;
  }
  return { home, root, salesFile, links, host, port: listen, tls, origin };
}
