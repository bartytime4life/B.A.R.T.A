// Goes through the Switch to B.A.R.T.A guide in a browser with the made-up workshop and the practice copies of the apps.
// Needs playwright-core or playwright, and BARTA_PYTHON as in suite-smoke.mjs. SHOTS=folder saves pictures.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Supervisor } from '../lib/supervisor.mjs';
import { buildServer } from '../server.mjs';
import * as duties from './fixtures/duties.mjs';
import * as plant from './fixtures/plant.mjs';
import { answers, date, files } from './fixtures/workshop.mjs';

const need = createRequire(import.meta.url);
const { chromium } = (() => { try { return need('playwright-core'); } catch { return need('playwright'); } })();
const supervisor = new Supervisor({ demo: true }), server = buildServer(supervisor).listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch(process.env.CI ? { channel: 'chrome' } : {});
const errors = [], leftovers = () => readdirSync(tmpdir()).filter(f => /^(ledger-demo-8771|purchasing-sample)-/.test(f)), already = leftovers();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await context.newPage();
  context.setDefaultTimeout(12_000);
  const watch = p => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/favicon|401/.test(m.text() + m.location().url) && errors.push(`${m.text()} ${m.location().url}`)); };
  context.on('page', watch);
  watch(page);
  const shot = async (name, p = page) => process.env.SHOTS && p.screenshot({ path: join(process.env.SHOTS, name + '.png'), fullPage: true });
  const next = () => page.locator('[data-do=next]').click();
  await page.goto(`http://127.0.0.1:${server.address().port}/switch.html`);
  await shot('1-pick');
  await next();
  await page.locator('#pick').setInputFiles(Object.entries(files()).map(([name, buffer]) => ({ name, buffer, mimeType: '' })));
  await page.getByText('Employee pay.csv was set aside').waitFor();
  await page.locator('[data-do=date]').fill(date);
  await page.locator('[data-do=date]').dispatchEvent('change');
  await shot('2-files');
  await next();
  await shot('3-columns');
  await next();
  await page.getByText('10 things need your answer').waitFor();
  await shot('4-preview');
  // The cards are answered by their own words, as a person sees them.
  const about = { 'is in the list twice': 'customers:twice', 'email address isn’t right': 'customers:email', 'may have lost its zeros': 'items:zeros', 'has no supplier': 'items:nosupplier', 'less than nothing': 'items:negative',
    'Two items have the code': 'items:twice', 'has stock but no cost': 'items:nocost', 'has a date that can’t be right': 'invoices:date', 'for someone who isn’t on the list': 'invoices:party', 'is in the file twice': 'bills:twice' };
  for (let left = 10; left; left--) {
    const card = page.locator('.card').first(), title = await card.locator('h3').textContent();
    const answer = answers[about[Object.keys(about).find(words => title.includes(words))]];
    if (answer.choice === 'enter') { await card.locator('form input').fill(answer.value); await card.locator('form button').click(); }
    else await card.locator(`[data-c=${answer.choice}]`).first().click();
    await page.waitForFunction(n => document.querySelectorAll('.card').length < n, left);
  }
  await page.getByText('Everything is ready to practice').waitFor();
  await shot('4-ready');
  await next();
  await page.locator('[data-do=practice]').click();

  const open = async app => {
    const waiting = context.waitForEvent('page');
    await page.locator(`[data-do=send][data-app=${app}]`).click({ timeout: 60_000 });
    return waiting;
  };
  const buying = await open('purchasing');
  await buying.locator('.seat').click();
  await buying.getByText('12 new suppliers').waitFor();
  await shot('5-purchasing', buying);
  // Someone else saves something while the review is open: nothing is imported, and the review opens again.
  const change = (body, p = buying) => p.evaluate(async body => {
    const s = await (await fetch('/api/state')).json();
    return (await fetch('/api/change', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: s.user.id, revision: s.revision, ...body }) })).status;
  }, body);
  assert.equal(await change({ type: 'policy', data: { second: null, maximum: null, solo: false } }), 200);
  const refused = buying.waitForResponse(r => r.url().endsWith('/api/change'));
  await buying.getByRole('button', { name: 'Copy my records, then import' }).click();
  assert.equal((await refused).status(), 409);
  await buying.getByText('Check before importing').waitFor();
  assert.equal(await page.getByText('Imported', { exact: true }).count(), 0);
  console.log('✓ an import that another change got in the way of is not called done');
  await buying.getByRole('button', { name: 'Copy my records, then import' }).click();
  await buying.getByText('Go back to the guide').waitFor();
  const selling = await open('sales');
  await selling.getByText('Check before importing').waitFor();
  await shot('5-sales', selling);
  await selling.getByRole('button', { name: 'Import these customers' }).click();
  await selling.getByText('Go back to the guide').waitFor();
  await selling.getByRole('button', { name: 'Look at the customers' }).click();
  await shot('5-sales-customers', selling);
  await selling.locator('[data-customer]').first().click();
  assert.equal(await selling.locator('#quote [name=customer]').inputValue(), await selling.locator('#quote [name=customerId] option:checked').textContent());
  await selling.locator('#quote [name=dueDate]').fill('2027-03-01');
  await selling.locator('#quote [name=item]').fill('Made-up kit');
  await selling.locator('#quote [name=price]').fill('12.50');
  await selling.getByRole('button', { name: 'Save quote' }).click();
  await selling.getByText('Quote created').waitFor();
  console.log('✓ an imported customer fills in a quote');
  const books = await open('accounting');
  await books.getByText('Check before importing').waitFor();
  await shot('5-accounting', books);
  await books.getByRole('button', { name: 'Save and review balances' }).click();
  await books.getByText('Balanced').waitFor();
  await books.getByRole('button', { name: 'Post opening balances' }).click();
  await books.getByText('Go back to the guide').waitFor();
  await page.getByText('How it came out').waitFor();
  await shot('5-practice');
  const read = () => page.locator('#step table tbody tr').evaluateAll(rows => rows.map(r => [...r.cells].map(c => c.textContent)));
  const first = await read();
  console.table(first);
  assert.equal(first.length, 11);
  assert.equal(await page.locator('#step td.bad').count(), 0);

  const totals = page.getByRole('table', { name: 'Imported records and totals' });
  assert.equal(await totals.getByRole('rowheader').count(), first.length);
  await page.getByText('All 11 comparisons matched.', { exact: false }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('region', { name: 'Import comparison' }).focus();
  assert.deepEqual(await read(), first);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await shot('5-practice-phone');
  await page.setViewportSize({ width: 1280, height: 900 });

  // The same lists again.
  await selling.evaluate(() => document.querySelector('#drawer').close());
  for (const [app, words, go] of [['sales', 'Everything is already here', 'Send the totals to the guide'], ['purchasing', 'Everything is already here', 'Send the totals to the guide'], ['accounting', 'Opening balances are already entered', 'Save']]) {
    const again = context.pages().find(p => p.url().includes({ sales: ':4363', purchasing: ':4322', accounting: ':8771' }[app]));
    await page.locator(`[data-do=send][data-app=${app}]`).click();
    await again.getByText(words).waitFor();
    await again.getByRole('button', { name: go, exact: true }).click();
    await again.getByText('Go back to the guide').waitFor();
  }
  await page.getByText('How it came out').waitFor();
  assert.deepEqual(await read(), first);
  console.log('✓ importing twice adds nothing');

  // Undo in each app.
  await books.reload();
  await books.locator('#import').evaluate(b => b.click());
  await books.locator('#undoImport').click();
  await books.getByRole('button', { name: 'Undo this import' }).click();
  await books.getByText('Everything it added is gone').waitFor();
  const left = await books.evaluate(() => fetch('books').then(r => r.json()));
  assert.deepEqual([left.contacts, left.documents, left.entries, left.opening], [[], [], [], null]);
  await buying.reload();
  await buying.evaluate(() => { location.hash = 'Suppliers'; });
  await buying.reload();
  await buying.getByRole('button', { name: 'Import list' }).click();
  await buying.getByRole('button', { name: 'Undo the last guided import' }).click();
  await buying.getByRole('button', { name: 'Undo this import' }).click();
  await buying.waitForFunction(() => fetch('/api/state').then(r => r.json()).then(s => !s.db.suppliers.length && !s.db.inventory.length));
  await selling.reload();
  await selling.locator('[data-page=customers]').click();
  await selling.getByRole('button', { name: 'Undo the last import' }).click();
  await selling.getByRole('button', { name: 'Undo this import' }).click();
  await selling.getByText('Used or changed since, so kept').waitFor();
  assert.equal(await selling.evaluate(() => fetch('/api/state').then(r => r.json()).then(s => s.customers.length)), 1);
  console.log('✓ undo leaves the apps empty again, except for the customer with a quote');

  // Files change in the guide while an app still shows the old lists: what that window then does no longer counts.
  await page.locator('[data-do=send][data-app=purchasing]').click();
  await buying.getByText('Check before importing').waitFor();
  await page.locator('[data-step="2"]').click();
  await page.locator('[data-do=style]').dispatchEvent('change');
  await buying.getByRole('button', { name: 'Copy my records, then import' }).click();
  await buying.getByText('Go back to the guide').waitFor();
  for (let i = 0; i < 3; i++) await next();
  await page.getByText('Practice first').waitFor();
  assert.equal(await page.getByText('Imported', { exact: true }).count(), 0);
  console.log('✓ a window with the old lists can’t report for the new ones');

  // Machines and spare parts, on their own.
  await page.goto(`http://127.0.0.1:${server.address().port}/switch.html`);
  await page.locator('[data-id=sheets]').click();
  await next();
  await page.locator('#pick').setInputFiles(Object.entries(plant.files()).map(([name, buffer]) => ({ name, buffer, mimeType: '' })));
  await page.getByText('Spare parts.csv').waitFor();
  await page.locator('[data-do=date]').fill(plant.date);
  await page.locator('[data-do=date]').dispatchEvent('change');
  await next();
  await next();
  await page.getByText('6 things need your answer').waitFor();
  await shot('6-machines-preview');
  for (let left = 6; left; left--) {
    await page.locator('.card .answers button').first().click();
    await page.waitForFunction(n => document.querySelectorAll('.card').length < n, left);
  }
  await next();
  await page.locator('[data-do=practice]').click();
  const works = await open('maintenance');
  await works.getByText('Check before importing').waitFor();
  await shot('6-maintenance', works);
  await works.getByRole('button', { name: 'Import these' }).click();
  await page.getByText('How it came out').waitFor();
  await works.getByText('Imported. Go back to the guide').waitFor();
  await shot('6-machines', works);
  await page.getByText('All 5 comparisons matched.', { exact: false }).waitFor();
  await page.locator('[data-do=send][data-app=maintenance]').click();
  await works.getByText('Everything is already here').waitFor();
  await works.getByRole('button', { name: 'Send the totals to the guide' }).click();
  await works.getByText('Go back to the guide').waitFor();
  await page.getByText('All 5 comparisons matched.', { exact: false }).waitFor();
  await works.goto(works.url().replace(/#.*/, '#parts'));
  await works.getByRole('link', { name: 'Undo the last import' }).click();
  await works.getByRole('button', { name: 'Undo this import' }).click();
  await works.getByText('Import undone. 9 records removed.').waitFor();
  assert.deepEqual(await works.evaluate(() => fetch('/state').then(r => r.json()).then(s => [s.assets, s.jobs, s.parts])), [[], [], []]);
  console.log('✓ machines and spare parts go into Maintenance and out again');

  // Inspections and obligations, on their own.
  await page.goto(`http://127.0.0.1:${server.address().port}/switch.html`);
  await page.locator('[data-id=sheets]').click();
  await next();
  await page.locator('#pick').setInputFiles(Object.entries(duties.files()).map(([name, buffer]) => ({ name, buffer, mimeType: '' })));
  await page.getByText('Compliance calendar.csv').waitFor();
  await page.locator('[data-do=date]').fill(duties.date);
  await page.locator('[data-do=date]').dispatchEvent('change');
  await next();
  await next();
  await page.getByText('5 things need your answer').waitFor();
  await page.getByText('1 incident to enter by hand', { exact: false }).waitFor();
  for (let left = 5; left; left--) {
    const card = page.locator('.card').first();
    if (/When is/.test(await card.locator('h3').textContent())) { await card.locator('form input').fill('12/18/2026'); await card.locator('form button').click(); }
    else await card.locator('.answers button').first().click();
    await page.waitForFunction(n => document.querySelectorAll('.card').length < n, left);
  }
  await next();
  await page.locator('[data-do=practice]').click();
  const register = await open('safety');
  await register.getByText('Check before importing').waitFor();
  await shot('7-safety', register);
  await register.getByRole('button', { name: 'Import these records' }).click();
  await register.getByText('Go back to the guide').waitFor();
  await page.getByText('All 2 comparisons matched.', { exact: false }).waitFor();
  await page.locator('[data-do=send][data-app=safety]').click();
  await register.getByText('Everything is already here').waitFor();
  await register.getByRole('button', { name: 'Send the totals to the guide' }).click();
  await register.locator('#dismiss').click();
  await shot('7-register', register);
  await register.locator('nav [data-page=log]').click();
  await register.getByRole('button', { name: 'Undo the last import' }).click();
  await register.getByRole('button', { name: 'Undo this import' }).click();
  await register.getByText('6 records removed.').waitFor();
  assert.equal(await register.evaluate(() => fetch('/api').then(r => r.json()).then(s => s.rows.length)), 0);
  console.log('✓ inspections and obligations go into Compliance & Safety and out again');
  assert.deepEqual(errors.filter(e => !/409/.test(e)), []);
  console.log('PASS • The workshop went through the guide and the practice copies.');
} finally {
  await browser.close();
  await Promise.all([supervisor.close(), server.copies.close()]);
  server.close();
  server.closeAllConnections();
}
assert.deepEqual(leftovers().filter(f => !already.includes(f)), []);
console.log('✓ the practice copies left no records behind');
