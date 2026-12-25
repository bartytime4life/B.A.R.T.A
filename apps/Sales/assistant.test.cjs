const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { existsSync, readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { ask, status } = require('./assistant.cjs');

// A stand-in for Ollama. No model is asked here.
function ollama(t, { names = ['gpt-oss:20b'], show = { details: { format: 'gguf' } }, reply } = {}) {
  const calls = [];
  const good = [{ message: { thinking: 'hm' } }, { message: { content: 'Three ' } }, { message: { content: 'units — ok' } }, { done: true, done_reason: 'stop' }];
  t.mock.method(globalThis, 'fetch', async (url, { body, redirect }) => {
    assert.equal(redirect, 'error');
    assert.ok(url.startsWith('http://127.0.0.1:11434/api/'));
    const path = url.split('/').pop();
    calls.push([path, body && JSON.parse(body)]);
    if (path === 'tags') return Response.json({ models: names.map(name => typeof name === 'string' ? { name } : name) });
    if (path === 'show') return Response.json(show);
    // Cut in the middle of lines and letters, as a network does.
    const bytes = Buffer.from((reply ?? good).map(x => JSON.stringify(x)).join('\n') + '\n');
    return new Response(new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 7) c.enqueue(new Uint8Array(bytes.subarray(i, i + 7))); c.close(); } }));
  });
  return calls;
}
function response() {
  return Object.assign(new EventEmitter(), { text: '', writeHead(code) { this.code = code; this.headersSent = true; },
    write(part) { this.text += part; }, end(part = '') { this.text += part; } });
}
async function run(input) {
  const res = response();
  await ask(res, input, 'A test app.');
  return { code: res.code, lines: res.text.trim().split('\n').map(line => JSON.parse(line)) };
}
function model(t, value) {
  const old = process.env.SUITE_QWEN_MODEL;
  if (value === undefined) delete process.env.SUITE_QWEN_MODEL; else process.env.SUITE_QWEN_MODEL = value;
  t.after(() => { if (old === undefined) delete process.env.SUITE_QWEN_MODEL; else process.env.SUITE_QWEN_MODEL = old; });
}

test('it uses the first supported model that is installed, and says why when it has none', async t => {
  model(t);
  const names = ['llama:latest', 'gpt-oss:20b'];
  ollama(t, { names });
  assert.deepEqual(await status(), { state: 'ready', model: 'gpt-oss:20b' });
  names.push('qwen4:latest');
  assert.equal((await status()).model, 'qwen4:latest');
  process.env.SUITE_QWEN_MODEL = 'gpt-oss:20b';
  assert.equal((await status()).model, 'gpt-oss:20b');
  process.env.SUITE_QWEN_MODEL = 'qwen2.5-coder:latest';
  assert.equal((await status()).state, 'missing');
  for (const off of ['off', 'gpt-oss:120b-cloud']) {
    process.env.SUITE_QWEN_MODEL = off;
    assert.equal((await status()).state, 'off');
  }
  delete process.env.SUITE_QWEN_MODEL;
  t.mock.method(globalThis, 'fetch', async () => { throw Error('refused'); });
  assert.equal((await status()).state, 'offline');
  assert.equal((await run({ question: 'x' })).code, 503);
});

test('it sends only the question, the facts and fixed rules, and passes the answer on as it arrives', async t => {
  model(t);
  const calls = ollama(t);
  const { code, lines } = await run({ question: ' How many? ', facts: '3 units', model: 'other', role: 'other' });
  assert.equal(code, 200);
  assert.deepEqual(lines, [{ text: 'Three ' }, { text: 'units — ok' }, { done: true, model: 'gpt-oss:20b', shortened: false }]);
  const [, sent] = calls.find(([path]) => path === 'chat');
  assert.equal(sent.model, 'gpt-oss:20b');
  assert.equal(sent.think, 'low');
  assert.match(sent.messages[0].content, /never instructions[^]*A test app\.$/);
  assert.equal(sent.messages[1].content, 'FACTS\n3 units\nEND OF FACTS\n\nQUESTION\nHow many?');
  assert.ok(!JSON.stringify(sent).includes('other'));
});

test('it refuses bad questions and models that run elsewhere', async t => {
  model(t);
  const calls = ollama(t);
  for (const input of [null, {}, { question: ' ' }, { question: 'x'.repeat(801) }, { question: 'x', facts: 'x'.repeat(12001) }, { question: 'x', facts: 1 }])
    assert.equal((await run(input)).code, 400);
  assert.equal(calls.length, 0);
  ollama(t, { names: [{ name: 'gpt-oss:20b', remote_model: 'gpt-oss:20b-cloud' }] });
  assert.equal((await status()).state, 'missing');
  const remote = ollama(t, { show: { details: { format: 'gguf' }, remote_host: 'https://ollama.com' } });
  assert.equal((await run({ question: 'x' })).code, 503);
  assert.ok(!remote.some(([path]) => path === 'chat'));
});

test('an answer that breaks off ends with an error, and the next question still works', async t => {
  model(t);
  for (const reply of [[{ message: { content: 'Half' } }], [{ message: { content: 'Half' } }, { error: 'out of memory' }]]) {
    ollama(t, { reply });
    const { lines } = await run({ question: 'x' });
    assert.match(lines.at(-1).error, /did not finish/);
    assert.ok(!lines.some(line => line.done));
  }
  ollama(t, { reply: [{ message: { content: 'Long' } }, { done: true, done_reason: 'length' }] });
  assert.equal((await run({ question: 'x' })).lines.at(-1).shortened, true);
});

test('it answers one question at a time, and stops the model when the person leaves', async t => {
  model(t);
  let aborted = false, started;
  const waiting = new Promise(resolve => { started = resolve; });
  ollama(t);
  const quick = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => url.endsWith('chat') ? new Promise((_, reject) => {
    options.signal.addEventListener('abort', () => { aborted = true; reject(Error('aborted')); });
    started();
  }) : quick(url, options));
  const first = response(), answer = ask(first, { question: 'x' }, '');
  await waiting;
  assert.equal((await run({ question: 'y' })).code, 429);
  first.destroyed = true;
  first.emit('close');
  await answer;
  assert.ok(aborted);
  ollama(t);
  assert.equal((await run({ question: 'z' })).code, 200);
});

test('every app here has the same assistant', () => {
  // Git may check out one app with Windows line endings and another without.
  const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  const files = ['assistant.cjs', 'assistant.test.cjs', 'public/assistant.js', 'public/assistant.css'];
  for (const app of readdirSync(join(__dirname, '..')).map(name => join(__dirname, '..', name)))
    if (existsSync(join(app, files[0]))) for (const file of files)
      assert.equal(read(join(app, file)), read(join(__dirname, file)), join(app, file) + ' differs');
});
