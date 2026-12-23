// The shared contract is copied from the other apps. Fail when a file differs.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { duties, kinds } from '../lib/steps.mjs';

const dir = new URL('../docs/alignment/', import.meta.url);
const text = name => readFileSync(new URL(name, dir), 'utf8').replaceAll('\r\n', '\n');
const json = name => JSON.parse(text(name));

test('contract files match their published checksums', () => {
  const sums = json('CHECKSUMS.json');
  const names = readdirSync(dir).filter(n => n !== 'CHECKSUMS.json').sort();
  assert.deepEqual(names, Object.keys(sums.files).sort());
  for (const n of names) assert.equal(hash('sha256', text(n)), sums.files[n], n);
  assert.equal(hash('sha256', names.map(n => n + ' ' + sums.files[n] + '\n').join('')), sums.set);
});

test('duties and source apps use the names in the contract', () => {
  const { roles } = json('roles.json'), { modules } = json('ownership.json');
  for (const duty of Object.keys(duties)) assert.ok(Object.hasOwn(roles, duty), duty);
  for (const [name, k] of Object.entries(kinds)) {
    assert.ok(Object.hasOwn(duties, k.duty) && (name === 'handoff' ? k.app === 'sales' : modules.includes(k.app)) && k.reads.every(m => modules.includes(m)), name);
  }
  for (const { resolver } of Object.values(json('reconciliation.json').checks)) assert.ok(Object.hasOwn(duties, resolver), resolver);
});
