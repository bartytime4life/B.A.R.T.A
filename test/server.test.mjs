import { test } from 'node:test';
import { once } from 'node:events';
import { strict as assert } from 'node:assert';
import { get } from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, readFileSync, readdirSync, rmSync, appendFileSync } from 'node:fs';
import { serverFor, selectRoot } from '../server.mjs';
import { writeDemo } from '../src/demo.mjs';
import { readSnapshot } from '../src/reader.mjs';
import { buildReport } from '../src/report.mjs';
import { isDue, saveReport } from '../src/watch.mjs';

function site(t) {
  const root = mkdtempSync(join(tmpdir(), 'operations-http-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeDemo(root);
  return root;
}
async function listen(t, report) {
  const server=serverFor(report).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  return 'http://127.0.0.1:'+server.address().port;
}

test('installation setting selects the site without overriding explicit roots or demo',t=>{
  const root=site(t);
  const file=join(root,'operations-root.txt');
  assert.equal(selectRoot({}, {}, file),null);
  appendFileSync(file,'\r\n');
  assert.throws(()=>selectRoot({}, {}, file),/Empty data root/);
  appendFileSync(file,root+'\r\n');
  assert.equal(selectRoot({}, {}, file),root);
  assert.equal(selectRoot({}, {OPERATIONS_DATA_ROOT:'env'},file),'env');
  assert.equal(selectRoot({root:'explicit'}, {}, file),'explicit');
  assert.equal(selectRoot({demo:true}, {}, file),null);
});

test('explicit root wins, implicit demo never masks broken settings',()=>{
  assert.equal(selectRoot({}, {}),null);
  assert.equal(selectRoot({demo:true},{OPERATIONS_DATA_ROOT:'from-env'}),null);
  assert.equal(selectRoot({}, {OPERATIONS_DATA_ROOT:'from-env'}),'from-env');
  assert.equal(selectRoot({root:'selected'},{OPERATIONS_DATA_ROOT:'from-env'}),'selected');
  assert.throws(()=>selectRoot({root:'selected',demo:true},{}));
  assert.throws(()=>selectRoot({}, {OPERATIONS_DATA_ROOT:''}));
});

test('HTTP serves the app, its help and the report only, and refuses remote origins and writes',async t=>{
  const root=site(t);
  const url=await listen(t,()=>buildReport(readSnapshot(root)));
  for(const path of ['/','/app.js','/style.css','/mark.svg','/help','/help.css','/api/report']){
    const response=await fetch(url+path);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/);
    assert.ok((await response.text()).length>100);
  }
  for(const path of ['/site.json','/src/demo.mjs','/help.html','/docs/README.md','/api/report?root=other','/outbox/ledger/manifest.json']){
    assert.equal((await fetch(url+path)).status,404);
  }
  assert.equal((await fetch(url+'/api/report',{method:'POST'})).status,405);
  assert.equal((await fetch(url+'/api/report',{headers:{origin:'https://unrelated.example'}})).status,403);
  const response=await new Promise((resolve,reject)=>get(url,{headers:{host:'unrelated.example'}},resolve).on('error',reject));
  assert.equal(response.statusCode,403);
  response.resume();
  assert.deepEqual(readdirSync(root).sort(),['outbox','site.json']);
});

test('the help page has no script or inline style, and every section it lists exists',()=>{
  const html=readFileSync(new URL('../public/help.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/<script|<style|\sstyle=|\son\w+=/);
  const ids=new Set([...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]));
  const sections=[...html.matchAll(/ href="#([^"]+)"/g)].map(m=>m[1]);
  assert.ok(sections.length>10);
  for(const id of sections) assert.ok(ids.has(id),'missing section '+id);
  const app=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  for(const [,view] of html.matchAll(/ href="\/#([^"]+)"/g)) assert.ok(app.includes('href="#'+view+'"'),'missing view '+view);
});

test('--help describes every option and starts nothing',()=>{
  const server=new URL('../server.mjs',import.meta.url);
  const text=execFileSync(process.execPath,[fileURLToPath(server),'--help'],{encoding:'utf8'});
  const options=readFileSync(server,'utf8').match(/parseArgs\(\{ options: \{([\s\S]*?)\n  \}\}\);/)[1];
  const names=[...options.matchAll(/(\w+): \{ type:/g)].map(m=>m[1]);
  assert.ok(names.includes('watch') && names.includes('help'));
  for(const name of names) assert.match(text,new RegExp('\\n  --'+name+'\\b'));
});

test('next report rechecks bytes and withdraws invalid balances without touching sibling modules',async t=>{
  const root=site(t);
  const url=await listen(t,()=>buildReport(readSnapshot(root)));
  const report=async()=> (await fetch(url+'/api/report')).json();
  const before=await report();
  appendFileSync(join(root,'outbox','ledger','ledger.vendor_invoice.000001.jsonl'),' ');
  const after=await report();
  assert.equal(after.feeds.ledger.state,'invalid');
  assert.equal(after.metrics.balance,null);
  assert.deepEqual(after.metrics.orders,before.metrics.orders);
  assert.ok(after.findings.some(f=>f.code==='R11'));
  assert.ok(!after.findings.some(f=>['R05','R07'].includes(f.code)));
  assert.notEqual(after.digest,before.digest);
});

test('optional report archive keeps only summaries, does not overwrite or accept demo data', t=>{
  const root=site(t), snapshot=readSnapshot(root);
  const report=buildReport(snapshot);
  assert.throws(()=>saveReport(root,buildReport(snapshot,{demo:true})));
  assert.equal(saveReport(root,report),true);
  assert.equal(saveReport(root,report),false);
  const [file]=readdirSync(join(root,'reconcile'));
  const summary=JSON.parse(readFileSync(join(root,'reconcile',file),'utf8'));
  assert.equal(summary.digest,report.digest);
  assert.deepEqual(summary.findings,report.findings);
  assert.equal(summary.records,undefined);
  assert.equal(summary.orders,undefined);
  assert.equal(summary.dispatch,undefined);
  assert.equal(summary.returns,undefined);
});

test('02:00 follows site time and catches up on the spring-forward gap',()=>{
  const due=(iso,last)=>isDue(new Date(iso),'America/Chicago',last);
  assert.equal(due('2026-12-22T07:59Z'),false);
  assert.equal(due('2026-12-22T08:00Z'),true);
  assert.equal(due('2026-12-22T20:00Z','2026-12-22'),false);
  assert.equal(due('2026-03-08T08:00Z','2026-03-07'),true);
  assert.equal(due('2026-11-01T07:30Z'),false);
  assert.equal(due('2026-11-01T08:00Z'),true);
});
