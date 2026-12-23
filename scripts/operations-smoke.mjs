// Deliberately use a throwaway folder, even when WORKFLOW_DATA_ROOT is set.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sourceFor } from '../lib/source.mjs';

const upstream = resolve(process.argv[2] ?? join(import.meta.dirname, '../../Operations'));
const operations = join(import.meta.dirname, '..');
// Compare against the independent Operations checkout pinned by CI. Its demo
// writes the data, but the same bundled engine used by Workflow must read it.
const modules = ['dispatch.mjs', 'reader.mjs', 'reconcile.mjs', 'report.mjs', 'returns.mjs', 'sales.mjs'];
function verify(folder, names) {
  assert.deepEqual(readdirSync(join(operations, folder)).sort(), names, folder);
  for (const name of names) {
    const path = join(folder, name);
    const digest = dir => hash('sha256', readFileSync(join(dir, path), 'utf8').replaceAll('\r\n', '\n'));
    assert.equal(digest(operations), digest(upstream), 'Operations differs at ' + path);
  }
}
verify('src', modules);
verify('docs/alignment', readdirSync(join(upstream, 'docs/alignment')).sort());
console.log('PASS • Bundled Operations modules and alignment match the supplied checkout.');

const { writeDemo } = await import(pathToFileURL(join(upstream, 'src/demo.mjs')));
const root = mkdtempSync(join(tmpdir(),'workflow-operations-'));
function files() {
  return readdirSync(root,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())
    .map(e=>[e.name,hash('sha256',readFileSync(join(e.parentPath,e.name)))]).sort();
}
try {
  writeDemo(root);
  const original = files();
  const read = await sourceFor({root,operations});
  const first = read();
  const lines = first.orders.filter(o=>o.reference==='SO-1002-5e1f0a02');
  assert.deepEqual(lines.map(o=>o.id).sort(),['DS-2002','DS-2003']);
  assert.ok(!lines.find(o=>o.id==='DS-2003').refs.includes('SH-8001'));
  assert.equal(first.salesCount,3);
  const line = first.orders.find(o=>o.id==='DS-2002');
  assert.deepEqual([line.qty,line.shipped,line.packed,line.remaining],[30,10,2,18]);
  assert.ok(first.tasks.some(t=>t.app==='ledger' && t.refs.includes('VI-7002')));
  assert.ok(first.tasks.some(t=>t.app==='desk' && t.refs.includes('AV-5011')));
  assert.deepEqual(read().tasks,first.tasks);
  assert.deepEqual(files(),original);
  const shipping = join(root,'outbox','shipping');
  const batch = readdirSync(shipping).find(name=>name.endsWith('.jsonl'));
  appendFileSync(join(shipping,batch),'\n');
  const second = read();
  assert.equal(second.feeds.shipping.state,'invalid');
  assert.equal(second.feeds.purchasing.state,'verified');
  assert.ok(second.tasks.some(t=>t.id==='feed:shipping'));
  assert.ok(second.orders.every(o=>o.remaining===null && o.shipped===null));
  console.log('PASS • Operations quantities, returns, read-only refresh and damaged feed isolation.');
} finally {
  rmSync(root,{recursive:true,force:true,maxRetries:4});
}
