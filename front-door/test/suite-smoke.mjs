// Starts every app in apps/ with sample data, checks each page, then stops them all.
// Set BARTA_PYTHON to a Python that has Accounting's requirements.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {NetworkRuntime} from '../lib/network.mjs';
import {catalog} from '../lib/catalog.mjs';
import { Supervisor } from '../lib/supervisor.mjs';

const directory=process.env.BARTA_NETWORK_SMOKE ? mkdtempSync(join(tmpdir(),'barta-network-smoke-')) : null;
const network=directory ? await NetworkRuntime.open(directory,'practice',{barta:4301,...Object.fromEntries(catalog.map(a=>[a.id,a.sample.port+(process.env.BARTA_NETWORK_SMOKE==='defaults'?0:10000)]))}) : null;
const supervisor = new Supervisor({ demo: true, network });
const before = await supervisor.status();
const absent = before.filter(app => app.state === 'absent').map(app => app.name);
if (absent.length) console.log('Not found, so not tested:', absent.join(', '));
const wanted = before.filter(app => app.state !== 'absent');
assert.ok(wanted.length, 'No apps found.');
for (const app of wanted) assert.equal(app.state, 'stopped', `${app.name}: ${app.reason ?? app.state}`);
try {
  await supervisor.startAll();
  const end = Date.now() + 60_000;
  let now;
  do {
    await new Promise(done => setTimeout(done, 300));
    now = (await supervisor.status()).filter(app => app.state !== 'absent');
  } while (now.some(app => app.state === 'starting') && Date.now() < end);
  for (const app of now) {
    assert.equal(app.state, 'running', `${app.name}: ${app.reason ?? app.state}\n${app.output ?? ''}`);
    if(network) {
      const menu=await (await fetch(new URL('/api/suite-menu',app.url))).json();
      assert.equal(menu.installation,network.config.id,app.name+' identity');
      for(const link of menu.apps)assert.equal(new URL(link.url).origin,network.urls()[link.id],app.name+' -> '+link.id);
    }
    console.log('✓', app.name, app.url);
  }
} finally { await supervisor.close(); }
for (const app of (await supervisor.status()).filter(app => app.state !== 'absent')) assert.equal(app.state, 'stopped', app.name);
if(directory)rmSync(directory,{recursive:true});
console.log(`PASS • ${wanted.length} apps started and stopped.`);
