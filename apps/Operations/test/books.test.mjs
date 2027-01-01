// Ledger's summary of its books, beside its batches, and what each check makes of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { demoSnapshot, writeDemo } from '../src/demo.mjs';
import { readSnapshot } from '../src/reader.mjs';
import { buildReport } from '../src/report.mjs';

const now = new Date('2026-12-22T18:00:00Z');
function review(change) {
  const snapshot = demoSnapshot();
  change?.(snapshot.books, snapshot);
  const report = buildReport(snapshot, { now });
  return { report, check: code => report.checks.find(c => c.code === code),
    found: code => report.findings.filter(f => f.code === code) };
}
function site(t) {
  const root = mkdtempSync(join(tmpdir(), 'operations-books-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeDemo(root);
  return { root, path: join(root, 'outbox', 'ledger', 'books.json') };
}

test('three checks run from the summary and agree on the sample', () => {
  const { check, found } = review();
  assert.deepEqual(['R12', 'R13', 'R17'].map(code => [check(code).state, found(code).length]),
    [['checked', 0], ['partial', 0], ['checked', 0]]);
  assert.match(check('R12').note, /2026-12-22/);
});

test('without a summary, or from an older Ledger, the checks say what to do and nothing is flagged', () => {
  const { check, report } = review((_, snapshot) => { delete snapshot.books; });
  for (const code of ['R12', 'R13', 'R17']) {
    assert.equal(check(code).state, 'unavailable');
    assert.match(check(code).note, /Ledger has not shared/);
  }
  assert.equal(report.booksDigest, undefined);
  assert.equal(report.findings.length, 6);
});

test('R12 names the gap in either direction, and not what is owed', () => {
  assert.match(review(b => { b.payables.difference = 2500; }).found('R12')[0].detail, /is \$25\.00 more than/);
  assert.match(review(b => { b.payables.difference = -1; }).found('R12')[0].detail, /is \$0\.01 less than/);
});

test('R13 allows for small differences and never guesses a missing cost', () => {
  const balance = cents => review(b => { b.inventory.balance = cents; });
  assert.equal(balance(454400 + 4500).found('R13').length, 0);
  // A small gap raises nothing, but the check says how big it is.
  assert.match(balance(454400 + 4500).check('R13').note, /^Stock and the books differ by \$45\.00, which is inside the allowed difference\. /);
  assert.doesNotMatch(balance(454400).check('R13').note, /differ by/);
  const [f] = balance(400000).found('R13');
  assert.deepEqual([f.severity, f.resolver], ['medium', 'payables_clerk']);
  assert.match(f.detail, /worth \$4,544\.00 .*account 1200 holds \$4,000\.00/);
  assert.match(balance(-454400).found('R13')[0].detail, /holds -\$4,544\.00/);
  const uncosted = review((b, { events }) => {
    b.inventory.balance = 1;
    events.find(e => e.type === 'item' && e.id === 'GEAR-8').record.standard_cost = 0;
  });
  assert.equal(uncosted.found('R13').length, 0);
  assert.equal(uncosted.check('R13').state, 'unavailable');
  assert.match(uncosted.check('R13').note, /Not compared\. 1 stocked item has no cost/);
  assert.equal(review(b => { delete b.inventory; }).check('R13').state, 'unavailable');
});

test('R17 waits five days, trusts Ledger on what is settled and admits what it left out', () => {
  const ship = (values, day) => review((b, { events }) => {
    b.shipments.settled = values;
    for (const e of events) if (e.id === 'SH-8001') e.record.shipped_date = day;
  });
  const all = { 'SH-8001': false, 'SH-8002': true, 'SH-8005': true };
  assert.equal(ship(all, '2026-12-17').found('R17').length, 0);
  assert.deepEqual(ship(all, '2026-12-16').found('R17')[0].refs, ['SH-8001']);
  assert.equal(ship({ ...all, 'SH-8001': true }, '2026-12-01').found('R17').length, 0);
  const missing = ship({ 'SH-8001': true }, '2026-12-01');
  assert.equal(missing.check('R17').state, 'partial');
  assert.match(missing.check('R17').note, /not answered for every shipment/);
  assert.equal(ship({}, '2026-12-01').check('R17').state, 'unavailable');
});

test('an old summary is not used', () => {
  const at = day => review(b => { for (const part of Object.values(b)) part.as_of = day; });
  assert.equal(at('2026-12-15').check('R12').state, 'checked');
  for (const day of ['2026-12-14', '2026-12-25']) {
    const { check } = at(day);
    for (const code of ['R12', 'R13', 'R17']) assert.equal(check(code).state, 'unavailable', code + day);
    assert.match(check('R12').note, /Open Ledger, then refresh/);
  }
});

test('the summary is read from disk, and a bad one leaves the Ledger feed alone', t => {
  const { root, path } = site(t);
  const good = JSON.parse(readFileSync(path));
  assert.deepEqual(readSnapshot(root), demoSnapshot());
  const old = buildReport(readSnapshot(root), { now });
  for (const bad of ['{"half', JSON.stringify([]), ...[{ site: 'other' }, { currency: 'EUR' }, { spec: '9.0.0' }, { module: 'desk' },
    { payables: { difference: 1.5, as_of: '2026-12-22' } }, { payables: { difference: 0, as_of: 'today' } },
    { inventory: { balance: 1, as_of: '2026-12-22' } }, { shipments: { as_of: '2026-12-22', settled: { 'SH-8001': 'yes' } } },
    { shipments: { as_of: '2026-12-22', settled: { '<b>': true } } }].map(change => JSON.stringify({ ...good, ...change }))]) {
    writeFileSync(path, bad);
    const report = buildReport(readSnapshot(root), { now });
    assert.equal(report.feeds.ledger.state, 'verified');
    assert.match(report.checks.find(c => c.code === 'R12').note, /could not be used/);
    assert.equal(report.findings.length, old.findings.length);
  }
  // Extra fields from a newer Ledger are ignored. New answers change the report, and no record did.
  writeFileSync(path, JSON.stringify({ ...good, later: 1, payables: { ...good.payables, difference: 5 } }));
  const next = buildReport(readSnapshot(root), { now });
  assert.equal(next.sourceDigest, old.sourceDigest);
  assert.notEqual(next.digest, old.digest);
  assert.notEqual(next.booksDigest, old.booksDigest);
  // A rejected Ledger feed answers nothing.
  writeFileSync(join(root, 'outbox', 'ledger', 'manifest.json'), '{}');
  assert.equal(readSnapshot(root).books, undefined);
});
