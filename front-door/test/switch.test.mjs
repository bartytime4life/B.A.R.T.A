import assert from 'node:assert/strict';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { apply, initial } from '../../apps/purchasing-manager/workflow.mjs';
import { apply as maintain, empty } from '../../apps/Maintenance/model.mjs';
import { openStore } from '../../apps/compliance-safety/store.mjs';
import { Customers, signature } from '../../apps/Sales/lib/customers.mjs';
import { practiceApps } from '../lib/practice.mjs';
import { csv as parse, readFile } from '../public/switch-files.js';
import { asOf, batches, cents, check, compare, dateStyle, day, match, recognize } from '../public/switch-model.js';
import { systems } from '../public/switch-systems.js';
import { buildServer } from '../server.mjs';
import { answers, csv, date, files, mistakes, truth, workbook, zip } from './fixtures/workshop.mjs';
import * as duties from './fixtures/duties.mjs';
import * as plant from './fixtures/plant.mjs';
import * as riverbend from './fixtures/riverbend.mjs';

async function load(given = files()) {
  const found = [];
  for (const [name, bytes] of Object.entries(given)) for (const f of await readFile(name, new Uint8Array(bytes))) {
    const { kind, head } = recognize(f);
    found.push({ ...f, kind, head, map: kind && kind !== 'private' ? match(kind, f.rows, head) : {} });
  }
  return found;
}
const sheet = (name, rows) => load({ [name]: csv(rows) });
// Answers one problem at a time, as a person would.
function settle(list, options, known = answers) {
  const given = {};
  for (let turn = 0; turn < 50; turn++) {
    const result = check(list, given, options);
    if (!result.open.length) return { result, given };
    const [q] = result.open;
    assert.ok(known[q.group], `No answer for ${q.group}: ${q.title}`);
    given[q.id] = known[q.group];
  }
  assert.fail('The answers never end.');
}

test('the workshop’s files are recognized, and the pay file is set aside', async () => {
  const list = await load();
  assert.deepEqual(Object.fromEntries(list.map(f => [f.name, f.kind])), { 'Trial balance.csv': 'accounts', 'Customers.csv': 'customers', 'Vendors.csv': 'suppliers', 'Products.xlsx': 'items', 'Open invoices.csv': 'invoices', 'Unpaid bills.csv': 'bills', 'Employee pay.csv': 'private' });
  assert.deepEqual(dateStyle(list.filter(f => f.kind !== 'private')), { style: 'MDY', sure: true });
  const { result } = settle(list, { date });
  assert.ok(!JSON.stringify([result.lists, batches(result, 'x', date)]).includes('000-00-0000'));
});

test('all ten planted mistakes are caught, and nothing else is', async () => {
  const { open } = check(await load(), {}, { date });
  const about = open.filter(q => !q.group.startsWith('accounts:')).map(q => q.group).sort();
  assert.deepEqual(about, [...mistakes].sort());
  for (const q of open) assert.ok(q.title && q.why && (q.choices.length || q.entry), q.group);
});

test('with the answers in, every count and total equals the old books', async () => {
  const { result, given } = settle(await load(), { date });
  assert.equal(Object.keys(given).length, 10);
  assert.deepEqual([result.lists.customers.length, result.lists.suppliers.length, result.lists.items.length], [truth.customers, truth.suppliers, truth.items]);
  assert.deepEqual([result.sums.invoices, result.sums.bills, result.sums.stock, result.sums.units, result.sums.bank, result.sums.out], [truth.receivable, truth.payable, truth.stock, truth.units, truth.bank, 0]);
  assert.equal(result.lists.items[0].sku, '000417');
  assert.equal(result.notes.services, 1);
});

test('Sales takes the customers, a second import adds nothing, and undo leaves it empty', async () => {
  const { result } = settle(await load(), { date });
  const batch = batches(result, 'QuickBooks Online', date).sales, sales = new Customers(new DatabaseSync(':memory:'), { list: () => [] });
  const bring = () => sales.bring({ ...batch, expect: signature(sales.plan(batch)) }, 'Pat');
  assert.equal(bring().add.length, truth.customers);
  const held = sales.list().map(c => c.name), [row] = compare(result, { sales: { customers: held } });
  assert.deepEqual([row.name, row.now, row.good], ['Customers in Sales', String(truth.customers), true]);
  assert.equal(compare(result, { sales: { customers: held.slice(1) } })[0].good, false);
  assert.deepEqual([bring().add.length, sales.imports().length], [0, 1]);
  assert.deepEqual(sales.undo({ number: 1 }), { removed: truth.customers, kept: [] });
  assert.deepEqual(sales.list(), []);
});

test('customer details that are too long for Sales are asked about first', async () => {
  const list = await sheet('Customers.csv', [['Name', 'Address', 'Terms'], ['Ash', 'x'.repeat(301), 'y'.repeat(101)]]);
  assert.deepEqual(check(list).open.map(q => q.group), ['customers:long-address', 'customers:long-terms']);
  const { lists: { customers: [ash] }, open } = check(list, { 'customers:long-address': { choice: 'cut' }, 'customers:long-terms': { choice: 'cut' } });
  assert.deepEqual([ash.address.length, ash.terms.length, open.length], [300, 100, 0]);
});

test('Purchasing takes the lists, a second import adds nothing, and undo leaves it as before', async () => {
  const { result } = settle(await load(), { date });
  const batch = batches(result, 'QuickBooks Online', date).purchasing, buyer = { id: 2, name: 'Pat', role: 'Buyer' };
  const db = initial('empty'), before = structuredClone(db);
  assert.match(apply(db, buyer, { type: 'switchImport', ...batch }), /12 suppliers and 120 items added/);
  const held = { suppliers: db.suppliers.map(s => s.name), items: db.inventory.map(x => ({ id: x.id, onHand: x.onHand, cents: Math.round(x.price * 100) * x.onHand })) };
  const rows = compare(result, { purchasing: held });
  assert.deepEqual(rows.map(r => [r.name, r.old, r.now, r.good]), [
    ['Suppliers in Purchasing', '12', '12', true], ['Items', '120', '120', true], ['Units in stock', truth.units.toLocaleString('en-US'), truth.units.toLocaleString('en-US'), true],
    ['Stock value', rows[3].old, rows[3].old, true]]);
  held.items[3].cents--;
  assert.equal(compare(result, { purchasing: held })[3].good, false);
  assert.match(apply(db, buyer, { type: 'switchImport', ...batch }), /already here/);
  apply(db, buyer, { type: 'switchUndo', id: 'SW-1' });
  delete db.switches;
  assert.deepEqual(db, before);
});

test('an answer stays with what the row says, not where it is', async () => {
  const items = rows => sheet('Items.csv', [['SKU', 'Name', 'Supplier', 'Cost', 'On hand'], ...rows]);
  const bad = ['A1', 'Hinge', 'Oak', '1', '-4'], other = ['A2', 'Panel', 'Oak', '1', '-9'];
  const [q] = check(await items([bad]), { 'items:supplier': { choice: 'add' } }).open;
  const later = check(await items([other, bad]), { 'items:supplier': { choice: 'add' }, [q.id]: { choice: 'zero' } });
  assert.deepEqual(later.open.map(o => o.title), ['Panel has less than nothing in stock']);
});

test('a wrong answer is asked again instead of being let through', async () => {
  const list = await sheet('Items.csv', [['SKU', 'Name', 'Supplier', 'Cost', 'On hand'], ['A1', 'Hinge', 'Oak', '1', '2.5']]);
  const base = { 'items:supplier': { choice: 'add' } }, [q] = check(list, base).open;
  for (const value of ['', '-1', '1.5', 'many']) assert.ok(check(list, { ...base, [q.id]: { choice: 'enter', value } }).open[0].wrong, value);
  assert.equal(check(list, { ...base, [q.id]: { choice: 'enter', value: '3' } }).lists.items[0].onHand, '3');
});

test('balances that disagree are pointed out', async () => {
  const list = [...await sheet('Trial balance.csv', [['Account', 'Debit', 'Credit'], ['Checking', '100', ''], ['Accounts receivable', '50', ''], ['Equity', '', '149']]),
    ...await sheet('Open invoices.csv', [['Customer', 'Number', 'Date', 'Open balance'], ['Ash', '1', '11/01/2026', '30']])];
  assert.deepEqual(check(list, { 'invoices:party': { choice: 'add' } }, { date }).open.map(q => q.group), ['accounts:balance', 'accounts:invoices']);
});

test('QuickBooks Desktop layouts and plain spreadsheets', async () => {
  const [balance] = await sheet('tb.csv', [['', '', 'Nov 30, 26', ''], ['', '', 'Debit', 'Credit'], ['', '1000 · Checking', '5.00', ''], ['', '3000 · Equity', '', '5.00'], ['TOTAL', '', '5.00', '5.00']]);
  assert.deepEqual(check([balance]).lists.accounts.map(a => [a.code, a.name, a.cents]), [['1000', 'Checking', 500], ['3000', 'Equity', -500]]);
  const [list] = await sheet('vendor list.csv', [['Active Status', 'Vendor', 'Company', 'Main Phone', 'Main Email', 'Bill from 1', 'Bill from 2', 'Terms'], ['Active', 'Oak Yard', 'Oak LLC', '555-0150', 'o@example.com', 'Oak Yard', '1 Oak St', 'Net 30'], ['Not-active', 'Old Mill', '', '', '', '', '', '']]);
  const read = check([list]);
  assert.deepEqual([list.kind, read.lists.suppliers.map(s => s.name), read.notes.inactive], ['suppliers', ['Oak Yard'], 1]);
  const [plain] = await sheet('Clients.csv', [['Company', 'Name', 'Email'], ['Birch LLC', 'Ana', 'a@example.com']]);
  assert.equal(check([{ ...plain, kind: 'customers', map: match('customers', plain.rows, 0) }]).lists.customers[0].name, 'Birch LLC');
});

test('files: Excel dates, zeros and long numbers, ZIPs, and files that can’t be used', async () => {
  const [{ rows }] = await readFile('a.xlsx', new Uint8Array(workbook([['When', 'Code', 'Cost', 'R & D'], [{ v: 46356, s: 1 }, { v: 417, s: 2 }, 27540.090000000001, 'x']])));
  assert.deepEqual(rows, [['When', 'Code', 'Cost', 'R & D'], ['2026-11-30', '000417', '27540.09', 'x']]);
  const inside = await readFile('all.zip', new Uint8Array(zip({ 'lists/Customers.csv': 'Name\nAsh', 'lists/Items.xlsx': workbook([['SKU'], ['A']]), 'readme.pdf': 'x' })));
  assert.deepEqual(inside.map(f => f.name), ['Customers.csv', 'Items.xlsx']);
  assert.deepEqual(parse('a;"b;""c"""\r\n1;2'), [['a', 'b;"c"'], ['1', '2']]);
  const bytes = text => new Uint8Array(Buffer.from(text, 'latin1'));
  assert.equal((await readFile('x.csv', bytes('Name\nCaf\xe9')))[0].rows[1][0], 'Café');
  for (const [text, why] of [['%PDF-1', /is a PDF/], ['\xd0\xcf\x11\xe0', /older Excel/], ['a,"b', /never closed/], ['', /empty/], ['PK\x03\x04', /damaged/], ['a\0b', /isn’t a CSV/]]) await assert.rejects(readFile('x', bytes(text)), why);
});

test('amounts and dates', () => {
  assert.deepEqual(['1,234.50', '$5', '(12.00)', '-3', '', '0.335', '$ -2.10'].map(cents), [123450, 500, -1200, -300, 0, 34, -210]);
  assert.ok(Number.isNaN(cents('about 5')) && Number.isNaN(cents('1e9')));
  assert.deepEqual([day('11/30/26'), day('30/11/2026', 'DMY'), day('30/11/2026'), day('2026-02-30'), day('Nov 3, 2026'), day('3 November 2026')], ['2026-11-30', '2026-11-30', null, null, '2026-11-03', '2026-11-03']);
});

test('only QuickBooks Online is called tested, and it says with what', () => {
  assert.deepEqual(systems.filter(s => s.tested).map(s => s.id), ['qbo']);
  assert.match(systems[0].tested, /sample company.*CSV files.*not been tried/);
});

// The layout of the real Excel exports from QuickBooks Online, tried on December 29, 2026. These records are our own.
const made = [[], [], [' Tuesday, December 29, 2026 07:00 PM GMTZ']];
test('QuickBooks Online’s own layout: sub-customers, a TOTAL line for stock and the moment the report was made', async () => {
  const list = [
    ...await sheet('Customer Contact List.csv', [['Ash & Sons'], ['Customer Contact List'], [], ['Customer full name', 'Phone numbers', 'Email', 'Full name', 'Bill address'], ['Birch', 'Phone:(555) 555-0101 Fax:(555) 555-0102', 'b@example.com', 'Bo  Birch', '1 Elm St'],
      ['Birch:Kitchen', '', 'b@example.com', '', ''], ['Birch:Yard', '', 'b@example.com', '', ''], ['Cedar', '', 'c@example.com', '', ''], ...made]),
    ...await sheet('Open Invoices Report.csv', [['Ash & Sons'], ['Open Invoices Report'], ['As of Dec 29, 2026'], [], ['', 'Date', 'Transaction type', 'Num', 'Term', 'Due date', 'Open balance'],
      ['Birch'], ['', '12/01/2026', 'Invoice', '1', '', '12/31/2026', '10'], ['Kitchen'], ['', '12/02/2026', 'Invoice', '2', '', '12/31/2026', '20'], ['Total for Kitchen', '', '', '', '', '', '20'], ['Yard'], ['', '12/02/2026', 'Invoice', '3', '', '12/31/2026', '30'], ['Total for Yard', '', '', '', '', '', '30'],
      ['Total for Birch with sub-customers', '', '', '', '', '', '60'], ['Cedar'], ['', '12/03/2026', 'Invoice', '4', '', '12/31/2026', '40'], ['Total for Cedar', '', '', '', '', '', '40'], ['TOTAL', '', '', '', '', '', '100'], ...made]),
    ...await sheet('Product_Service List.csv', [['Ash & Sons'], ['Product/Service List'], [], ['Product/Service full name', 'Type', 'Memo/Description', 'Sales price', 'Purchase price', 'Quantity on hand'],
      ['Garden:Water:Pump', 'Inventory', 'A pump', '15', '10', '25'], ['Garden:Planning', 'Service', '', '50', '', ''], ['TOTAL', '', '', '', '', '25'], ...made])];
  assert.deepEqual(list.map(f => [f.kind, asOf(f)]), [['customers', null], ['invoices', '2026-12-29'], ['items', null]]);
  const { lists, open } = check(list, {}, { date: '2026-12-29' });
  assert.deepEqual(lists.customers.map(c => c.name), ['Birch', 'Birch:Kitchen', 'Birch:Yard', 'Cedar']);
  assert.deepEqual(lists.invoices.map(i => [i.party, i.number]), [['Birch', '1'], ['Birch:Kitchen', '2'], ['Birch:Yard', '3'], ['Cedar', '4']]);
  assert.deepEqual(open.map(q => [q.group, q.choices[0].label]), [['items:nocode', 'Use PUMP'], ['items:nosupplier', 'Use “Supplier not known”']]);
});

test('the day of a report is read only when it can mean one thing', () => {
  const read = text => asOf({ rows: [['Ash & Sons'], [text], ['Name']], head: 2 });
  assert.deepEqual(['As of Apr 3, 2026', 'as of 04/30/2026', 'As of 30/04/2026', 'As of 04/04/2026', 'As of 03/04/2026', 'All Dates'].map(read), ['2026-04-03', '2026-04-30', '2026-04-30', '2026-04-04', null, null]);
});

test('names above unpaid invoices without a total line replace each other', async () => {
  const [list] = await sheet('Open invoices.csv', [['', 'Date', 'Num', 'Open balance'], ['Birch'], ['Cedar'], ['', '12/01/2026', '1', '10'], ['Dogwood'], ['', '12/01/2026', '2', '10']]);
  assert.deepEqual(check([list], {}, { date: '2026-12-29' }).all.invoices.map(i => i.party), ['Cedar', 'Dogwood']);
});

test('the server gives out the guide and starts only the practice copies', async t => {
  const calls = [], copies = { status: async () => [{ id: 'purchasing' }], startAll: async () => calls.push('start'), stopAll: async () => calls.push('stop'), close: async () => {} };
  const server = buildServer({ demo: true, status: async () => [] }, { copies }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const at = `http://127.0.0.1:${server.address().port}`;
  const page = await fetch(at + '/switch.html');
  assert.equal(page.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
  assert.equal((await fetch(at + '/')).headers.get('cross-origin-opener-policy'), 'same-origin');
  for (const name of ['switch.js', 'switch-model.js', 'switch-files.js', 'switch-systems.js', 'switch.css']) assert.equal((await fetch(`${at}/${name}`)).status, 200, name);
  assert.equal((await fetch(at + '/api/practice/start', { method: 'POST', headers: { Origin: 'http://evil.example' } })).status, 403);
  assert.equal((await fetch(at + '/api/practice', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  assert.deepEqual(calls, []);
  assert.equal((await fetch(at + '/api/practice/start', { method: 'POST', headers: { Origin: at } })).status, 200);
  assert.deepEqual(calls, ['start']);
  assert.deepEqual(practiceApps.map(a => a.sample.port), [4363, 4322, 8771, 4391, 4413]);
});

test('an account called Payroll or Wages does not make a file private, and pay files still are', () => {
  const kind = rows => recognize({ name: 'report.csv', sheet: '', rows }).kind;
  assert.equal(kind([['Trial Balance'], [], ['', 'Debit', 'Credit'], ['Checking', '100', ''], ['Payroll Expenses', '50', ''], ['Rent', '10', ''], ['Sales', '', '160']]), 'accounts');
  assert.equal(kind([['', 'Debit', 'Credit'], ['Checking', '100', ''], ['Wages', '50', ''], ['Sales', '', '150']]), 'accounts');
  assert.equal(kind([['Account', 'Type', 'Debit', 'Credit'], ['Wages', 'Expense', '50', ''], ['Sales', 'Income', '', '50']]), 'accounts');
  assert.equal(kind([['Payroll summary'], ['Name', 'Hours', 'Total'], ['A', '4', '9']]), 'private');
  assert.equal(kind([['Name', 'Email', 'Hourly rate'], ['A', 'a@example.com', '9']]), 'private');
});

test('past transactions are named as such, not taken for balances or pay', () => {
  const kind = rows => recognize({ name: 'export.csv', sheet: '', rows }).kind;
  assert.equal(kind([['Date', 'Transaction Type', 'Num', 'Posting', 'Name', 'Memo/Description', 'Account', 'Split', 'Amount', 'Balance'],
    ['12/01/2026', 'Deposit', '', 'Yes', 'Harbor Street Cafe', 'Retainer', 'Checking', 'Accounts Receivable', '450.00', '1825.00'],
    ['12/15/2026', 'Payroll Check', 'DD-9', 'Yes', 'Payroll Clearing', 'Payroll run', 'Payroll Expenses', 'Checking', '-412.00', '1413.00'],
    ['12/18/2026', 'Payment', '', 'Yes', 'Juniper Street Cafe', 'Part payment', 'Checking', 'Accounts Receivable', '160.00', '1573.00']]), 'history');
  assert.equal(kind([['Journal'], ['Date', 'Transaction type', 'Num', 'Name', 'Account', 'Debit', 'Credit'], ['12/01/2026', 'Invoice', '1', 'A', 'Sales', '', '5']]), 'history');
});

test('a second business, in Excel files with the column names of Intuit’s help and amounts nobody has worked out', async () => {
  const list = await load(riverbend.files()), given = {}, { truth: t, date } = riverbend;
  assert.deepEqual(list.map(f => f.kind), ['accounts', 'customers', 'suppliers', 'items', 'invoices', 'bills']);
  const first = check(list, given, { date });
  assert.deepEqual(first.open.map(q => q.group).sort(), ['customers:twice', 'items:negative', 'items:nocost']);
  const reply = { 'customers:twice': { choice: 'join' }, 'items:negative': { choice: 'enter', value: '12' }, 'items:nocost': { choice: 'enter', value: '5.00' } };
  for (const q of first.open) given[q.id] = reply[q.group];
  const { open, lists, sums } = check(list, given, { date });
  assert.deepEqual(open, []);
  assert.deepEqual([lists.customers.length, lists.suppliers.length, lists.items.length, lists.invoices.length, lists.bills.length], [t.customers, t.suppliers, t.items, t.invoices, t.bills]);
  assert.deepEqual([sums.invoices, sums.bills, sums.bank, sums.stock, sums.out], [t.receivable, t.payable, t.bank, 255630, 0]);
  assert.match(JSON.stringify(lists.customers[0]), /12 Creek Rd.*Salem.*OR.*97301/);
});

test('formulas that Excel has not worked out never read as zero', async () => {
  const read = async rows => (await readFile('a.xlsx', new Uint8Array(workbook(rows))))[0].rows;
  assert.deepEqual(await read([['A', { f: '1200.50' }], ['B', { f: '-(B1)+3' }], ['All', { f: 'SUM(B1:B2)' }]]), [['A', '1200.5'], ['B', '-1197.5'], ['All', '3']]);
  await assert.rejects(read([['A', { f: 'VLOOKUP(1,C1:D9,2)' }]]), /Enable Editing/);
  await assert.rejects(read([['A', { f: 'B1+1' }]]), /Enable Editing/);
});

test('a newer list without costs or stock says nothing about them', async () => {
  const db = initial('empty'), buyer = { id: 2, name: 'Pat', role: 'Buyer' };
  const bring = async rows => {
    const list = await sheet('Items.csv', rows), first = check(list, {}, { date });
    const given = Object.fromEntries(first.open.map(q => [q.id, { choice: q.choices[0].id }]));
    return apply(db, buyer, { type: 'switchImport', ...batches(check(list, given, { date }), 'x', date).purchasing });
  };
  await bring([['SKU', 'Name', 'Supplier', 'Unit cost', 'On hand'], ['HINGE', 'Hinge', 'Keystone', '4.20', '40']]);
  await bring([['SKU', 'Name', 'Supplier'], ['HINGE', 'Hinge', 'Keystone']]);
  await bring([['SKU', 'Name', 'Supplier', 'On hand'], ['HINGE', 'Hinge', 'Keystone', '40']]);
  assert.deepEqual([db.inventory[0].price, db.inventory[0].onHand], [4.2, 40]);
  await bring([['SKU', 'Name', 'Supplier', 'Unit cost', 'On hand'], ['HINGE', 'Hinge', 'Keystone', '4.50', '40'], ['NEW', 'New', 'Keystone', '', '']]);
  assert.deepEqual(db.inventory.map(x => [x.price, x.onHand]), [[4.5, 40], [0, 0]]);
});

test('files with the same name in different folders of a ZIP are all kept', async () => {
  const pack = zip({ 'customers/Contacts.csv': csv([['Customer', 'Email'], ['Ash', 'a@example.com']]), 'vendors/Contacts.csv': csv([['Vendor', 'Email'], ['Oak', 'o@example.com']]), 'x/Items.csv': csv([['SKU', 'Name'], ['A', 'B']]) });
  assert.deepEqual((await load({ 'all.zip': pack })).map(f => [f.name, f.kind]), [['customers/Contacts.csv', 'customers'], ['vendors/Contacts.csv', 'suppliers'], ['Items.csv', 'items']]);
});

test('supplier links pick up new answers and never leak into another review', async () => {
  const rows = await sheet('Items.csv', [
    ['SKU', 'Name', 'Supplier', 'Cost', 'On hand'],
    ['A', 'Axle', 'New Mill', '3', '1'],
    ['B', 'Bolt', 'new mill', '2', '2'],
  ]);
  const first = check(rows);
  const q = first.open.find(q => q.group === 'items:supplier');
  const reviewed = check(rows, { [q.id]: { choice: 'add' } });
  assert.deepEqual(reviewed.lists.suppliers.map(p => p.name), ['New Mill']);
  assert.deepEqual(reviewed.lists.items.map(p => p.supplier), ['New Mill', 'New Mill']);
  assert.deepEqual(check(rows), first);
});

test('ambiguous branches need a decision and a combined supplier keeps its alias', async () => {
  const vendors = await sheet('Vendors.csv', [
    ['Name', 'Email'], ['North:Shop', 'north@example.org'], ['South:Shop', 'south@example.org'],
    ['Mill', 'office@example.org'], ['Mill Company', 'office@example.org'],
  ]);
  const items = await sheet('Items.csv', [
    ['SKU', 'Name', 'Supplier', 'Cost', 'On hand'],
    ['A', 'Axle', 'Shop', '3', '1'], ['B', 'Bolt', 'Mill Company', '2', '2'],
  ]);
  const result = check([...vendors, ...items], { 'suppliers:alike': { choice: 'join' } });
  assert.equal(result.lists.items[1].supplier, 'Mill');
  const questions = result.open.filter(q => q.group === 'items:supplier');
  assert.equal(questions.length, 1);
  assert.ok(!questions[0].choices.some(c => c.id === 'close'));
});

test('machines and spare parts are recognized, and every planted mistake is asked about', async () => {
  const list = await load(plant.files());
  assert.deepEqual(list.map(f => f.kind), ['machines', 'spares']);
  assert.deepEqual(dateStyle(list), { style: 'MDY', sure: true });
  const { open } = check(list, {}, { date: plant.date });
  assert.deepEqual(open.map(q => q.group).sort(), Object.keys(plant.answers).sort());
  // Stock to sell or build with still goes to Purchasing, and a trial balance with “Equipment” in it stays one.
  const kind = (name, rows) => recognize({ name, sheet: '', rows }).kind;
  assert.equal(kind('Items.csv', [['SKU', 'Name', 'Qty on hand', 'Unit cost'], ['A', 'Part', '1', '2']]), 'items');
  assert.equal(kind('Trial balance.csv', [['Account', 'Debit', 'Credit'], ['Machines', '1', ''], ['Equipment', '', '1']]), 'accounts');
});

test('how often a machine is serviced is read in the words people use, and unclear ones are asked', async () => {
  const every = async (value, heading = 'Frequency') => {
    const { lists, open } = check(await sheet('Machines.csv', [['Asset tag', 'Machine', 'Area', 'Task', heading, 'Next service'], ['M-1', 'Lathe', 'Shop', 'Oil', value, '2027-01-04']]), {}, { date: plant.date });
    return open.length ? 'asked' : Number(lists.machines[0].interval);
  };
  for (const [value, days] of [['90', 90], ['90 days', 90], ['Every 3 months', 90], ['Quarterly', 90], ['every year', 365], ['Semi-annual', 182], ['250 hours', 'asked'], ['Bimonthly', 'asked'], ['days', 'asked'], ['0', 'asked'], ['', 'asked']]) assert.equal(await every(value), days, value);
  assert.equal(await every('6', 'Interval (months)'), 180);
});

test('Maintenance takes the lists, a second import adds nothing, newer files keep corrections, and undo keeps what was used', async () => {
  const list = await load(plant.files()), result = check(list, plant.answers, { date: plant.date }), batch = batches(result, 'Spreadsheets', plant.date);
  assert.deepEqual(result.open, []);
  assert.deepEqual(Object.keys(batch).filter(app => batch[app]), ['maintenance']);
  const s = empty(), before = structuredClone(s), today = '2026-12-01', act = p => maintain(s, p, 'Pat', today);
  const held = () => ({ maintenance: { machines: s.assets.map(a => ({ id: a.id, next: a.next })), parts: s.parts.map(b => ({ id: b.id, qty: b.qty, cents: b.qty * b.price })) } });
  act({ action: 'switchImport', ...batch.maintenance });
  const rows = compare(result, held());
  assert.deepEqual(rows.map(r => [r.name, r.now, r.good]), [['Machines', '5', true], ['Next service dates', '5', true], ['Spare parts', '4', true], ['Spare parts in stock', '27', true], ['Value of spare parts', '$512.10', true]]);
  assert.equal(new Set(s.assets.map(a => `${a.x},${a.y}`)).size, 5);
  assert.deepEqual(s.jobs.map(j => [j.asset, j.kind, j.due]), [['PRESS-1', 'PM', '2026-11-20'], ['VAN', 'PM', '2026-12-04']]);
  act({ action: 'switchImport', ...batch.maintenance });
  assert.deepEqual([s.assets.length, s.parts.length, s.jobs.length, s.switches.length], [5, 4, 2, 1]);

  // Newer files: one date moved on in the old system, one part was used here in the meantime.
  act({ action: 'receive', part: 'BR-6205', qty: 2, ref: 'R1' });
  const newer = structuredClone(batch.maintenance);
  newer.machines.find(m => m.id === 'PRESS-1').next = '2027-02-18';
  act({ action: 'switchImport', ...newer });
  assert.equal(s.assets.find(a => a.id === 'PRESS-1').next, '2027-02-18');
  assert.deepEqual(s.jobs.map(j => j.asset), ['VAN']);
  assert.equal(s.parts.find(b => b.id === 'BR-6205').qty, 8);
  assert.throws(() => act({ action: 'switchUndo', id: 1 }), /no such import/);
  act({ action: 'switchUndo', id: 2 });
  assert.equal(s.assets.find(a => a.id === 'PRESS-1').next, '2026-11-20');
  assert.deepEqual(s.jobs.map(j => j.id), ['WO-0002', 'WO-0003']);
  act({ action: 'update', job: 'WO-0002', tech: 'Lee', status: 'In progress', ref: '' });
  act({ action: 'switchUndo', id: 1 });
  assert.deepEqual([s.assets.map(a => a.id), s.parts.map(b => b.id), s.jobs.map(j => j.id)], [['VAN'], ['BR-6205'], ['WO-0002']]);
  assert.deepEqual(s.switches[0].kept, ['VAN', 'BR-6205']);

  const clean = structuredClone(before);
  maintain(clean, { action: 'switchImport', ...batch.maintenance }, 'Pat', today);
  maintain(clean, { action: 'switchUndo', id: 1 }, 'Pat', today);
  assert.deepEqual([clean.assets, clean.jobs, clean.parts], [[], [], []]);
  for (const wrong of [{ machines: [{ ...batch.maintenance.machines[0], next: '2026-02-30' }] }, { parts: [{ ...batch.maintenance.parts[0], qty: -1 }] }, { parts: [batch.maintenance.parts[0], batch.maintenance.parts[0]] }])
    assert.throws(() => maintain(structuredClone(before), { action: 'switchImport', ...wrong }, 'Pat', today));
});

test('open inspections and duties are recognized and asked about, and incidents never leave the file', async () => {
  const list = await load(duties.files()), { open, notes } = check(list, {}, { date: duties.date });
  assert.deepEqual(list.map(f => f.kind), ['duties']);
  assert.deepEqual(open.map(q => q.group).sort(), Object.keys(duties.answers).sort());
  assert.deepEqual([notes.incidents, notes.inactive], [1, 1]);
  const { result } = settle(list, { date: duties.date }, duties.answers), batch = batches(result, 'Spreadsheets', duties.date);
  assert.deepEqual(Object.keys(batch).filter(app => batch[app]), ['safety']);
  assert.ok(!/hurt|injury|ladder/i.test(JSON.stringify([result.lists, batch])));
  const once = async (often, kind = 'Inspection') => check(await sheet('Inspections.csv', [['Type', 'Title', 'Location', 'Owner', 'Due date', 'Repeats'], [kind, 'A', 'B', 'C', '2027-01-04', often]]), {}, { date: duties.date });
  for (const [often, months, repeat] of [['Quarterly', 3, 0], ['every 6 months', 6, 0], ['Weekly', 0, 7], ['90 days', 0, 90], ['Every year', 12, 0], ['Once', 0, 0], ['', 0, 0]]) {
    const { lists: { duties: [r] }, open } = await once(often);
    assert.deepEqual([r.months, r.repeat, open.length], [months, repeat, 0], often);
  }
  for (const often of ['Bimonthly', '45 days', 'every shift']) assert.equal((await once(often)).open[0].group, 'duties:often');
  assert.equal((await once('Monthly', 'Hazard')).open[0].group, 'duties:repeats');
});

test('Compliance & Safety takes the records, a second import adds nothing, and undo keeps what was worked on', async () => {
  const { result } = settle(await load(duties.files()), { date: duties.date }, duties.answers), batch = batches(result, 'Spreadsheets', duties.date).safety;
  const store = openStore(':memory:'), act = (p, user) => store.write({ ...p, version: store.read().version }, user);
  try {
    await act({ action: 'switchImport', ...batch });
    let s = store.read();
    const rows = compare(result, { safety: { records: s.rows } });
    assert.deepEqual(rows.map(r => [r.name, r.now, r.good]), [['Inspections and obligations', '6', true], ['Their due dates', '6', true]]);
    assert.equal(rows[0].note, 'Matches your answers: 1 left out');
    assert.deepEqual(s.rows.map(r => [r.id, r.kind, r.repeat, r.months]).slice(0, 2), [['CS-0001', 'Inspection', 30, 1], ['CS-0002', 'Obligation', 365, 12]]);
    await act({ action: 'switchImport', ...batch });
    s = store.read();
    assert.deepEqual([s.rows.length, s.imports.length], [6, 1]);

    // The press inspection is closed here, which books the next. An older file must not bring it back or move it.
    await act({ action: 'close', id: 'CS-0001', note: 'Done' });
    await act({ action: 'revise', id: 'CS-0003', owner: 'Sam Example', due: '2026-12-15', note: 'Takes it on' });
    const newer = structuredClone(batch);
    newer.records.find(r => r.title === 'Air permit renewal').due = '2027-04-30';
    newer.records.find(r => r.title === 'Faded aisle markings').owner = 'Maya Example';
    await act({ action: 'switchImport', ...newer });
    s = store.read();
    assert.equal(s.rows.length, 7);
    assert.deepEqual([s.rows[1].due, s.rows[1].day, s.rows[2].owner], ['2027-04-30', 30, 'Sam Example']);
    await assert.rejects(act({ action: 'switchUndo', number: 1 }), /no such import/);
    await act({ action: 'switchUndo', number: 2 });
    assert.deepEqual([store.read().rows[1].due, store.read().rows[1].day], ['2027-03-31', 31]);
    await act({ action: 'switchUndo', number: 1 });
    s = store.read();
    // The permit has a line in its history from the second import, so it stays too.
    assert.deepEqual(s.rows.map(r => r.id), ['CS-0001', 'CS-0002', 'CS-0003', 'CS-0007']);
    assert.ok(s.events.every(e => !e.id || s.rows.some(r => r.id === e.id)));
    await act({ action: 'switchImport', source: 'x', records: [{ ...batch.records[5], title: 'New' }] });
    assert.equal(store.read().rows.at(-1).id, 'CS-0008');
    await assert.rejects(act({ action: 'switchImport', ...batch }, { login: 'sam', role: 'member' }), /Ask an owner/);
    for (const wrong of [{ kind: 'Incident' }, { due: '2026-02-30' }, { owner: '' }, { repeat: 5 }, { kind: 'Hazard', months: 1 }]) await assert.rejects(act({ action: 'switchImport', records: [{ ...batch.records[0], title: 'W', ...wrong }] }));
  } finally { store.close(); }
});

test('a machine without a name or a tag gets both from one answer', async () => {
  const list = await sheet('Machines.csv', [['Asset tag', 'Machine', 'Area', 'Service task', 'Interval', 'Next service'], ['M-1', 'Press', 'Shop', 'Grease', '30 days', '2027-01-04'], ['', '', 'Dock', 'Oil', '30 days', '2027-01-05']]);
  const { lists: { machines }, open } = check(list, { 'machines:nocode': { choice: 'idea' } }, { date });
  assert.equal(check(list, {}, { date }).open[0].title, 'The machine on row 3 has no tag');
  assert.deepEqual([machines.map(m => m.name), open.length], [['Press', 'MACHINE'], 0]);
});

test('a record without a title is asked about, not sent', async () => {
  const list = await sheet('Inspections.csv', [['Type', 'Title', 'Location', 'Owner', 'Due date', 'Repeats'], ['Inspection', 'Ladders', 'Dock', 'Pat', '2027-01-04', 'Monthly'], ['Hazard', '', 'Shop', 'Pat', '2027-01-05', '']]);
  const { open } = check(list, {}, { date });
  assert.deepEqual(open.map(q => q.group), ['duties:title']);
  assert.equal(check(list, { [open[0].id]: { choice: 'enter', value: 'Loose rail' } }, { date }).lists.duties[1].title, 'Loose rail');
});
