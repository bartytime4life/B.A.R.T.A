import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {sample} from './model.mjs';
import {workflow,prepare,routes} from './bridge.mjs';

const source=process.env.WORKFLOW_SOURCE;
test('Workflow site, six feeds, role routing and idempotent retries',{skip:!source},async t=>{
  const {buildServer}=await import(pathToFileURL(join(source,'server.mjs')));
  const {writeDemo}=await import(pathToFileURL(join(source,'lib/demo.mjs')));
  const dir=mkdtempSync(join(tmpdir(),'plant-test-'));

  const root=join(dir,'site');
  writeDemo(root);
  const server=buildServer({root,home:join(dir,'board'),links:{}});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    rmSync(dir,{recursive:true,force:true,maxRetries:3});
  });
  const origin='http://127.0.0.1:'+server.address().port;
  const env={WF_URL:origin,WF_SITE:'smoky-hill-demo',WF_LOGIN:'tester',WF_PASSWORD:randomUUID()};
  const setup=await fetch(origin+'/api/setup',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:env.WF_LOGIN,password:env.WF_PASSWORD})});
  assert.equal(setup.status,200,await setup.text());
  const state=await workflow(env);
  assert.deepEqual(Object.keys(state.feeds).sort(),Object.keys(routes).sort());
  assert.ok(state.sales.some(x=>x.id==='DS-2002' && x.documents.length));
  const s=sample('2026-12-23');
  for(const app of Object.keys(routes)) {
    prepare(s,{app,job:'WO-0001'},'Jordan');
    const ticket=s.tickets.at(-1);
    await assert.rejects(workflow({...env,WF_SITE:'wrong'},ticket),/site identifier/);
    const id=await workflow(env,ticket);
    assert.equal(await workflow(env,ticket),id);
  }
  assert.equal((await workflow(env)).tasks.filter(x=>x.refs.includes('WO-0001')).length,6);
});
