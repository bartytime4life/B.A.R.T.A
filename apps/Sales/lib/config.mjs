import suiteMenu from '../suite-menu.cjs';
import { homedir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { readFileSync, readdirSync, statSync } from 'node:fs';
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

// Earlier versions put a longer name before "-sales". A folder with orders in it stays in use.
export function salesHome(user = homedir()) {
  let names;
  try { names = readdirSync(user); }
  catch (error) { if (error.code !== 'ENOENT') throw error; names = []; }
  const found = names.filter(name => /^\.(.*-)?sales$/i.test(name) &&
    statSync(join(user, name, 'sales.sqlite'), { throwIfNoEntry:false })?.isFile());
  if (found.length > 1) throw Error('More than one Sales folder: ' + found.join(', ') + '. Set SALES_HOME to the one with your orders.');
  return join(user, found[0] ?? '.sales');
}

export function configuration(env = process.env, demo = false, practice = false) {
  // An empty copy, to try an import from the Switch to B.A.R.T.A guide. It keeps nothing.
  if (practice) return { demo:true, practice, port:4363, host:'127.0.0.1', links:{} };
  if (demo) return { demo, port: port(env.BARTA_NETWORK_ID ? env.SALES_PORT ?? 4361 : 4361), host: '127.0.0.1', links: {} };
  const home = env.SALES_HOME ?? salesHome();
  if (!isAbsolute(home)) throw Error('SALES_HOME must be an absolute local directory.');
  const root = env.SALES_DATA_ROOT;
  if (root !== undefined && !root.trim()) throw Error('SALES_DATA_ROOT cannot be blank.');
  const origin = env.SALES_ORIGIN === undefined ? null : https(env.SALES_ORIGIN);
  const host = env.SALES_BIND ?? '127.0.0.1';
  let tls;
  if (env.SALES_CERT || env.SALES_KEY || host !== '127.0.0.1') {
    if (!origin || !env.SALES_CERT || !env.SALES_KEY || !isIPv4(host) ||
        !/^(127\.0\.0\.1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host))
      throw Error('Direct HTTPS requires a private IPv4 address, SALES_ORIGIN, SALES_CERT and SALES_KEY.');
    tls = { cert: readFileSync(env.SALES_CERT), key: readFileSync(env.SALES_KEY), minVersion: 'TLSv1.2' };
  }
  const listen = port(env.SALES_PORT ?? 4360);
  if (tls && Number(new URL(origin).port || 443) !== listen) throw Error('Use the listening port in SALES_ORIGIN.');
  const links = {};
  for (const name of ['purchasing','ledger','shipping','desk','operations','workflow']) {
    const value = env['SALES_' + name.toUpperCase() + '_URL'];
    if(suiteMenu.networkURL(env,name))links[name]=suiteMenu.networkURL(env,name);
    else if (value) links[name] = https(value);
  }
  if (!origin) for (const [name, defaultPort] of Object.entries({ purchasing:4320, ledger:8766, shipping:4340,
    desk: port(env.SALES_DESK_PORT ?? 4387), operations:4350, workflow:4370 })) {
    links[name] ??= suiteMenu.networkURL(env,name) ?? 'http://127.0.0.1:' + defaultPort;
  }
  let desk;
  if (env.SALES_DESK_ID) {
    if (!/^[-a-z0-9_]{1,60}$/.test(env.SALES_DESK_ID) || !/^[!-~]+$/.test(env.DESK_POS_TOKEN || ''))
      throw Error('Check SALES_DESK_ID and DESK_POS_TOKEN.');
    desk = { deskId: env.SALES_DESK_ID, port: port(env.SALES_DESK_PORT ?? 4387), token: env.DESK_POS_TOKEN };
  }
  return { home, root, desk, links, host, port: listen, tls, origin };
}
