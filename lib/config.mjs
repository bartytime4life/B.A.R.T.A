import { homedir } from 'node:os';
import { join, isAbsolute, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const local = {sales:4360, desk:4387, purchasing:4320, shipping:4340, ledger:8766, operations:4350};

function httpsOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.origin !== value) throw Error('Use an HTTPS origin without a path, credentials or trailing slash.');
  return value;
}

export function configuration(args, env) {
  const {values:v} = parseArgs({args, options:{
    demo:{type:'boolean'}, open:{type:'boolean'}, port:{type:'string'},
    root:{type:'string'}, operations:{type:'string'}
  }});
  const demo = !!v.demo;
  const port = Number(v.port ?? (demo ? 4371 : env.WORKFLOW_PORT ?? 4370));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid port.');
  if (demo) {
    if (v.root !== undefined || v.operations !== undefined) throw Error('Demo cannot use site settings.');
    return {demo, port, open:v.open, links:{}};
  }
  const root = v.root ?? env.WORKFLOW_DATA_ROOT;
  if (!root || !isAbsolute(root)) throw Error('Set WORKFLOW_DATA_ROOT to your absolute site folder, or use node server.mjs --demo.');
  const home = env.WORKFLOW_HOME ?? join(homedir(), '.barta-workflow');
  const salesFile = env.WORKFLOW_SALES_CSV;
  if (!isAbsolute(home) || (salesFile !== undefined && !isAbsolute(salesFile))) throw Error('Use absolute paths for Workflow home and Sales CSV.');
  const operations = v.operations ?? env.WORKFLOW_OPERATIONS ?? resolve(import.meta.dirname, '../../Operations');
  if (!operations.trim()) throw Error('Choose the trusted Operations app folder.');
  const origin = env.WORKFLOW_ORIGIN === undefined ? null : httpsOrigin(env.WORKFLOW_ORIGIN);
  const links = {};
  for (const [app,p] of Object.entries(local)) {
    const url = env['WORKFLOW_' + app.toUpperCase() + '_URL'];
    if (url) links[app] = httpsOrigin(url);
    else if (!origin) links[app] = 'http://127.0.0.1:' + p;
  }
  return {demo, port, open:v.open, root, home, operations:resolve(operations), origin, salesFile, links};
}
