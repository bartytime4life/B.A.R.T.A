// Starts every app in apps/ with sample data, checks each page, then stops them all.
// Set MAINSPRING_PYTHON to a Python that has Accounting's requirements.
import assert from 'node:assert/strict';
import { Supervisor } from '../lib/supervisor.mjs';

const supervisor = new Supervisor({ demo: true });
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
    console.log('✓', app.name, app.url);
  }
} finally { await supervisor.close(); }
for (const app of (await supervisor.status()).filter(app => app.state !== 'absent')) assert.equal(app.state, 'stopped', app.name);
console.log(`PASS • ${wanted.length} apps started and stopped.`);
