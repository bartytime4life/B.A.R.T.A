import suiteMenu from '../suite-menu.cjs';
import { mailConfig } from './paperwork.mjs';
import { homedir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { readFileSync } from 'node:fs';
import { isIPv4 } from 'node:net';

// Every app that B.A.R.T.A can start, and B.A.R.T.A's own front door.
const ports = { purchasing:4320, ledger:8766, shipping:4340, desk:4387, sales:4360, operations:4350,
  maintenance:4388, safety:4410, training:4400, payroll:4420, portal:4430, barta:4300 };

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
  if (demo) return { demo, port: port(env.BARTA_NETWORK_ID ? env.WORKFLOW_PORT ?? 4371 : 4371), host: '127.0.0.1', links: {} };
  const home = env.WORKFLOW_HOME ?? join(homedir(), '.workflow');
  if (!isAbsolute(home)) throw Error('WORKFLOW_HOME must be an absolute local directory.');
  const root = env.WORKFLOW_DATA_ROOT;
  if (root !== undefined && !root.trim()) throw Error('WORKFLOW_DATA_ROOT cannot be blank.');
  const salesFile = env.WORKFLOW_SALES_CSV;
  if (salesFile !== undefined && (!root || !isAbsolute(salesFile))) {
    throw Error('Use an absolute WORKFLOW_SALES_CSV path with WORKFLOW_DATA_ROOT.');
  }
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
  for (const name of Object.keys(ports)) {
    const value = env['WORKFLOW_' + name.toUpperCase() + '_URL'];
    if(suiteMenu.networkURL(env,name))links[name]=suiteMenu.networkURL(env,name);
    else if (value) links[name] = https(value);
  }
  if (!origin) for (const [name, defaultPort] of Object.entries(ports)) {
    links[name] ??= suiteMenu.networkURL(env,name) ?? 'http://127.0.0.1:' + defaultPort;
  }
  return { compactObserver:env.WORKFLOW_COMPACT_OBSERVER==='1', adaptiveObserver:env.WORKFLOW_ADAPTIVE_OBSERVER==='1', reportAhead:env.WORKFLOW_REPORT_AHEAD==='1', orderRecovery:env.WORKFLOW_ORDER_RECOVERY==='1',crew:env.WORKFLOW_CREW_POLICY===undefined?null:env.WORKFLOW_CREW_POLICY||'invalid', pulse:env.WORKFLOW_PULSE, supply:env.WORKFLOW_SUPPLY==='1', home, root, salesFile, links, mail:mailConfig(env), host, port: listen, tls, origin };
}
