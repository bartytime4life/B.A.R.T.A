import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { readSales } from '../lib/sales.mjs';

const header = '"Order","Customer","Ledger ID","Customer PO","Due","Stage","USD before tax and freight","Desk reference","Demand signals","Dispatches","Material needs","Purchasing records","Review"';
function row(n, stage, review = 'No') {
  return `"SO-${n}","Private, ""Co""\r\nOffice","CUS-4501","Private PO","2028-02-29","${stage}","647.50","SO-${n}-abcd0001","","","","","${review}"`;
}
const csv = (...rows) => '\uFEFF' + [header, ...rows, ''].join('\r\n');
function fixture(t, data, name = 'Sales-orders.csv') {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'workflow-export-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, name);
  writeFileSync(file, data);
  return { file, dir };
}

test('Sales import keeps the handoff facts and no customer, PO, amount or Ledger data', t => {
  const data = csv(row(1001, 'quote'), row(1002, 'confirmed'), row(1003, 'retry', 'Yes'),
    row(1004, 'sending'), row(1005, 'sent'), row(1006, 'cancelled'), row(1007, 'confirmed', 'Yes'));
  const { file } = fixture(t, data);
  const { orders, savedAt } = readSales(file);
  assert.ok(Date.parse(savedAt));
  assert.deepEqual([...orders.values()].map(o => [o.id, o.stage, o.review, o.started]), [
    ['SO-1001', 'quote', false, false], ['SO-1002', 'confirmed', false, false], ['SO-1003', 'retry', true, true],
    ['SO-1004', 'sending', false, true], ['SO-1005', 'sent', false, false], ['SO-1006', 'cancelled', false, false],
    ['SO-1007', 'confirmed', true, false]
  ]);
  assert.deepEqual(orders.get('SO-1002-abcd0001'),
    { id: 'SO-1002', ref: 'SO-1002-abcd0001', stage: 'confirmed', due: '2028-02-29', review: false, started: false });
  assert.doesNotMatch(JSON.stringify([...orders]), /Private|Office|CUS-|647\.50/);
  assert.equal(readFileSync(file, 'utf8'), data);
});

test('Sales supports header alone, LF, linked multi-line IDs, no BOM and no final newline', t => {
  const { file } = fixture(t, csv());
  assert.equal(readSales(file).orders.size, 0);
  const linked = row(1001, 'confirmed').replace('"","","",""', '"DS-1001 DS-1002","SH-0001","MR-1001","PR-1200 PO-6000"');
  writeFileSync(file, header + '\n' + linked);
  assert.equal(readSales(file).orders.get('SO-1001-abcd0001').started, true);
});

test('Sales rejects duplicate orders even across stages or different reference suffixes', t => {
  const { file } = fixture(t, csv(row(1001, 'confirmed'), row(1001, 'sent')));
  assert.throws(() => readSales(file), /Duplicate/);
  writeFileSync(file, csv(row(1001, 'confirmed'), row(1001, 'quote').replace('abcd0001', 'ffff2222')));
  assert.throws(() => readSales(file), /Duplicate/);
});

test('Sales rejects the entire file for malformed CSV or invalid values in any row', t => {
  const good = row(1001, 'confirmed'), other = row(1002, 'sent');
  const { file } = fixture(t, '');
  for (const bad of [
    '', csv(good).replace('"Customer"', '"Company"'), csv(good) + '\r\n',
    csv(good, other.slice(0, -1)), csv(good, other + ',"overflow"'), csv(good, other.slice(0, -5)),
    csv(good, other.replace('""Co', '"Co')), csv(good, other.replace('Private', 'Private\u0000')),
    csv(good, other.replace('abcd0001', 'unknown!')), csv(good, other.replace('1002-abcd', '1001-abcd')),
    csv(good, other.replace('2028', '2027')), csv(good, other.replace('sent', 'done')),
    csv(good, other.replace('"No"', '"True"')), csv(good, other.replace('647.50', '647,50')),
    csv(good, other.replace('CUS-', 'ID-')), csv(good, other.replace('""', 'x'.repeat(16_385))),
    Buffer.concat([Buffer.from(csv(good)), Buffer.from([0xff])])
  ]) {
    writeFileSync(file, bad);
    assert.throws(() => readSales(file), /Sales/);
  }
});

test('Sales hides filesystem errors and refuses samples, relative paths and non-files', t => {
  const { dir, file } = fixture(t, csv(row(1001, 'confirmed')), 'Sample-Sales-orders.csv');
  assert.throws(() => readSales(file), /Sample/);
  assert.throws(() => readSales('Sales-orders.csv'), /absolute/);
  assert.throws(() => readSales(join(dir, 'CustomerSecret.csv')), error =>
    /Sales/.test(error.message) && !error.message.includes('CustomerSecret') && !error.message.includes(dir));
  const directory = join(dir, 'folder.csv');
  mkdirSync(directory);
  assert.throws(() => readSales(directory), /regular/);
});

test('Sales refuses file and directory symlinks', t => {
  const { dir, file } = fixture(t, csv(row(1001, 'confirmed')));
  const link = join(dir, 'link.csv');
  const folder = join(dir, 'folder');
  try {
    symlinkSync(file, link, 'file');
    symlinkSync(dir, folder, 'dir');
  } catch (error) {
    if (error.code === 'EPERM') return t.skip('Cannot create symlinks on this host.');
    throw error;
  }
  assert.throws(() => readSales(link), /symbolic links/);
  assert.throws(() => readSales(join(folder, 'Sales-orders.csv')), /symbolic links/);
});

test('Sales bounds file size and number of orders', t => {
  const { file } = fixture(t, '');
  truncateSync(file, 8 * 1024 * 1024 + 1);
  assert.throws(() => readSales(file), /8 MiB/);
  writeFileSync(file, csv(...Array.from({ length: 10001 }, (_, i) => row(1001 + i, 'sent'))));
  assert.throws(() => readSales(file), /10,000/);
});
