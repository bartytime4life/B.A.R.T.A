import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as tick } from 'node:timers/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

test('bulk controls wait for status and rapid refreshes share a single follow-up', async () => {
  const nodes = new Map();
  for (const [, id, attrs] of html.matchAll(/id="([^"]+)"([^>]*)>/g)) {
    nodes.set(id, { disabled: attrs.includes('disabled'), addEventListener() {} });
  }
  const get = id => nodes.get(id);
  const calls = [], delays = [];
  let visible;
  runInNewContext(script, {
    document: {
      getElementById: get,
      addEventListener(name, handler) { if (name === 'visibilitychange') visible = handler; },
    },
    location: { hash: '' }, addEventListener() {}, AbortSignal,
    setTimeout(fn, delay) { delays.push(delay); }, clearTimeout() {},
    fetch(url, options) {
      const call = Promise.withResolvers();
      calls.push({ ...call, url, options });
      return call.promise;
    },
  });
  assert.equal(get('start-all').disabled, true);
  assert.equal(get('stop-all').disabled, true);
  calls[0].reject(new Error('offline'));
  await tick();
  assert.match(get('summary').textContent, /isn’t answering/);
  assert.equal(get('start-all').disabled, true);
  visible();
  for (let i = 0; i < 5; i++) visible();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, '/api/status');
  assert.ok(calls[1].options.signal);
  const snapshot = state => ({ ok: true, json: async () => ({
    apps: [{ state, ours: state === 'running' }], groups: [], connection: {},
  }) });
  calls[1].resolve(snapshot('running'));
  await tick();
  assert.equal(calls.length, 3);
  assert.equal(get('stop-all').disabled, true);
  assert.match(get('summary').textContent, /isn’t answering/);
  // A launcher with no installed apps still recovers its connection.
  calls[2].resolve({ ok: true, json: async () => ({ apps: [], groups: [], connection: {} }) });
  await tick();
  assert.equal(get('summary').textContent, 'No apps running');
  assert.deepEqual(delays, [4000, 4000]);
  assert.equal(calls.length, 3);
});
