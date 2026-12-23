import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { Accounts } from '../lib/accounts.mjs';
import { configuration } from '../lib/config.mjs';
import { buildServer } from '../server.mjs';

const local = {WORKFLOW_DATA_ROOT:tmpdir()};
const direct = {
  ...local, WORKFLOW_ORIGIN:'https://workflow.example.test:4370', WORKFLOW_BIND:'192.168.1.30',
  WORKFLOW_CERT:join(tmpdir(), 'chain.pem'), WORKFLOW_KEY:join(tmpdir(), 'key.pem')
};

test('direct HTTPS serves the configured origin with an isolated site and a temporary certificate', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'workflow-tls-'));
  t.after(() => rmSync(dir, {recursive:true, force:true, maxRetries:4}));
  const env = {
    ...direct, WORKFLOW_BIND:'127.0.0.1', WORKFLOW_DATA_ROOT:join(dir, 'site'), WORKFLOW_HOME:join(dir, 'home'),
    WORKFLOW_KEY:join(dir, 'key.pem'), WORKFLOW_CERT:join(dir, 'cert.pem')
  };
  const origin = new URL(env.WORKFLOW_ORIGIN);
  const generated = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=' + origin.hostname, '-addext', 'subjectAltName=DNS:' + origin.hostname,
    '-keyout', env.WORKFLOW_KEY, '-out', env.WORKFLOW_CERT], {encoding:'utf8'});
  if (generated.error?.code === 'ENOENT') return t.skip('OpenSSL CLI unavailable for temporary certificate.');
  assert.equal(generated.status, 0, generated.stderr);
  const config = configuration(env);
  mkdirSync(config.root);
  writeFileSync(join(config.root, 'site.json'), JSON.stringify({
    spec:'0.2.0', site:'test', name:'Test', currency:'USD', time_zone:'UTC', level:1, suite:null,
    dropbox:{intake:false, exports:false, backup:false, bridge:false}
  }));
  assert.throws(()=>buildServer(config), /first manager/);
  const db = new DatabaseSync(join(config.home, 'workflow.sqlite'));
  try {
    await new Accounts(db).create({login:'owner', password:randomUUID()}, true);
  } finally { db.close(); }
  const server = buildServer(config);
  await once(server.listen(0, config.host), 'listening');
  try {
    const req = get({
      host:config.host, port:server.address().port, path:'/api/session', agent:false,
      servername:origin.hostname, headers:{host:origin.host}, ca:readFileSync(env.WORKFLOW_CERT)
    });
    const [res] = await once(req, 'response');
    assert.equal(res.socket.authorized, true);
    assert.equal(res.statusCode, 200);
    let body = '';
    for await (const chunk of res) body += chunk;
    assert.equal(JSON.parse(body).setup, false);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
