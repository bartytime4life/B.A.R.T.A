// Optional browser check of the sample workspace at phone, tablet and desktop
// widths. Needs Playwright and Chrome: npm install --no-save playwright
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildServer } from '../server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = new URL('../dist/layouts/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
mkdirSync(out, { recursive:true });
const browser = await chromium.launch(process.env.CI ? { channel:'chrome' } : {});

async function exercise(width, height) {
  const server = buildServer({ demo:true, links:{ purchasing:'http://127.0.0.1:4320' } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const page = await browser.newPage({ viewport:{ width, height } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  page.setDefaultTimeout(7000);
  const click = action => page.locator(`[data-action="${action}"]`).click();
  const view = async name => {
    await page.locator(`[data-page="${name}"].nav`).click();
    await page.waitForSelector(`[data-page="${name}"].active`);
  };
  async function capture(name) {
    await page.screenshot({ path:`${out}${name}-${width}.png` });
    const wide = await page.evaluate(() => ['html','main','dialog[open]','.panel'].flatMap(s =>
      [...document.querySelectorAll(s)].filter(el => el.scrollWidth > el.clientWidth + 1).map(el => [s, el.scrollWidth, el.clientWidth])));
    assert.deepEqual(wide, [], `${name} is wider than the ${width} pixel screen`);
  }
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForSelector('.task');
    await capture('mine');
    // Take a step, leave a note and hand it to someone else.
    await page.getByRole('button', { name:'Request parts' }).click();
    await page.waitForSelector('#history li');
    await capture('task');
    await click('take');
    await page.locator('#history', { hasText:'Took this task' }).waitFor();
    await page.locator('#note textarea').fill('Called the vendor. Quote due tomorrow.');
    await page.getByRole('button', { name:'Add note' }).click();
    await page.getByText('Called the vendor. Quote due tomorrow.').waitFor();
    await page.locator('#assign select').selectOption('casey');
    await page.getByRole('button', { name:'Hand over' }).click();
    await page.getByText('Gave this task to casey').waitFor();
    // Confirm a customer invoice, which no app can report.
    await click('close');
    await view('all');
    await capture('all');
    await page.locator('#search').fill('SH-8005');
    await page.getByRole('button', { name:'Invoice shipped goods' }).click();
    await click('take');
    await page.locator('#history', { hasText:'Took this task' }).waitFor();
    await page.locator('#note textarea').fill('Invoice posted.');
    await page.getByRole('button', { name:'Mark done' }).click();
    await page.getByText('Marked done').first().waitFor();
    await click('close');
    // Block a task, find it again and export what the filter shows.
    await page.locator('#search').fill('');
    await page.getByRole('button', { name:'Send order to Demand Desk' }).click();
    await click('take');
    await page.locator('#history', { hasText:'Took this task' }).waitFor();
    await page.locator('#note textarea').fill('=1+1 waiting on the customer');
    await page.getByRole('button', { name:'Mark blocked' }).click();
    await page.locator('#history', { hasText:'Marked blocked' }).waitFor();
    await capture('blocked');
    await click('close');
    await page.locator('[data-filter="blocked"]').click();
    assert.equal(await page.locator('.task').count(), 1);
    const saved = page.waitForEvent('download');
    await click('export');
    const file = await saved;
    assert.equal(file.suggestedFilename(), 'Sample-Workflow-2026-12-22.csv');
    const lines = readFileSync(await file.path(), 'utf8').trim().split('\r\n');
    assert.equal(lines.length, 2);
    assert.match(lines[1], /"Blocked","medium","SO-1006-5e1f0a06","Sales","'=1\+1 waiting on the customer"$/);
    await click('new');
    await page.locator('[name=title]').fill('Count finished bikes');
    await page.locator('[name=duty]').selectOption('shipper');
    await page.locator('[name=ref]').fill('DS-2002');
    await capture('new');
    await page.getByRole('button', { name:'Add task' }).click();
    await page.locator('#notice', { hasText:'Task added' }).waitFor();
    await view('orders');
    assert.equal(await page.locator('.sale').count(), 4);
    await capture('orders');
    await page.locator('[data-sale="DS-2002"]').click();
    await page.getByText('Linked records').waitFor();
    await page.getByRole('button', { name:'Count finished bikes' }).waitFor();
    await capture('sale');
    await click('close');
    await view('connections');
    await capture('connections');
    assert.deepEqual(errors, []);
  } finally { await page.close(); server.close(); server.closeAllConnections(); }
}
try { for (const [w, h] of [[1440,900],[1024,768],[768,1024],[390,844]]) await exercise(w, h); }
finally { await browser.close(); }
console.log('Layouts passed. Screenshots are in dist/layouts.');
