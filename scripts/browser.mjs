// Walks through the portal in a real browser: the server sample, then docs/demo.html.
// Needs Playwright: npm install --no-save playwright && npx playwright install chromium
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { serve } from '../server.mjs';
import { openStore } from '../store.mjs';
import { createEngine } from '../public/engine.js';
import { seed } from '../public/sample.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const store = openStore();
store.write(() => seed(createEngine(store.tables), store.tables));
const server = serve({ store, demo: true });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch(), problems = [];
async function walk(name, url) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  page.on('pageerror', e => problems.push(name + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/401/.test(m.text())) problems.push(name + ': ' + m.text()); });
  const go = async hash => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(80); };
  const as = async login => { await page.selectOption('[data-demo]', login); await page.waitForFunction(l => document.querySelector('[data-demo]').value === l, login); await page.waitForTimeout(150); };
  const notice = text => page.waitForFunction(t => document.querySelector('#notice').textContent.includes(t), text);
  page.setDefaultTimeout(6000);
  await page.goto(url);
  await page.waitForSelector('.home');

  await as('luis');
  assert.equal(await page.locator('.rail a[href="#setup-look"]').count(), 0);
  await page.locator('.wait button', { hasText: 'Ladders' }).click();
  await page.locator('#sheet [data-do=confirm]').click(); await notice('recorded'); await page.locator('.shut').click();
  assert.equal(await page.locator('.wait button', { hasText: 'Ladders' }).count(), 0);
  await go('s-polls'); await page.locator('[data-do=vote]').first().click(); await page.waitForSelector('.options button[aria-pressed=true]');
  await go('s-speakup'); await page.locator('.page [data-do=new]').click(); await page.fill('[name="d.title"]', 'Blocked exit'); await page.fill('[name="d.body"]', 'Every day'); await page.locator('#sheet button.main').click();
  const code = (await page.locator('.bigcode').textContent()).trim(); await page.locator('.shut').click(); await page.fill('#code', code); await page.locator('form.track button').click(); await page.waitForSelector('#sheet h2:has-text("Blocked exit")'); await page.locator('.shut').click();
  await go('s-events'); await page.locator('.title', { hasText: 'potluck' }).click(); await page.fill('#comment', '<img src=x onerror=alert(1)>'); await page.locator('#sheet [data-form=comment] button').click(); await page.waitForSelector('.talk >> text=<img src=x'); assert.equal(await page.locator('.talk img[src=x]').count(), 0); await page.locator('.shut').click();
  await go('search'); await page.fill('#find', 'spanish'); await page.waitForSelector('.human:has-text("Chloe")');

  // Hours: an employee sends a week, a handler approves it, and the file has it.
  await go('s-timesheets'); await page.locator('.page [data-do=new]').click(); await page.fill('[data-day="0"][data-key=work]', '7.5'); await page.locator('#sheet button.main').click(); await notice('Sent');
  await as('grace'); await go('s-timesheets');
  for (const name of ['Luis', 'Luis', 'Sam']) { await page.locator('.entry:has-text("' + name + '") .title').first().click(); await page.selectOption('[name=status]', 'Approved'); await page.locator('[data-form=reply] button.main').click(); await notice('Saved'); await page.locator('.shut').click(); }
  await page.locator('[data-do=hours-file]').click(); await page.locator('[data-form=hours-file] button.main').click(); assert.match(await page.locator('#handover').inputValue(), /"Luis Herrera","[-\d]+","8.00","Regular"/); await page.locator('.shut').click();

  await as('ana'); await go('setup-look');
  await page.locator('input[name=look][value=plum]').check({ force: true }); await notice('Saved'); assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--rail')), '#4a2454');
  await go('setup-sections'); await page.locator('.toggle:has([data-toggle=pets])').click(); await page.waitForSelector('.rail a[href="#s-pets"]');
  await page.locator('[data-do=gallery]').click(); await page.locator('.own-section').click(); await page.fill('#sheet [name=name]', 'Parking spots'); await page.locator('[data-do=field-add]').click(); await page.fill('.fieldrow [data-part=label]', 'Lot'); await page.locator('.fieldrow [data-part=type]').selectOption('select'); await page.fill('.fieldrow [data-part=options]', 'A\nB'); await page.locator('#sheet button.main').click(); await page.waitForSelector('.rail a:has-text("Parking spots")');
  await page.locator('.rail a', { hasText: 'Parking spots' }).click(); await page.locator('.page [data-do=new]').click(); await page.fill('[name="d.title"]', 'Spot 7'); await page.locator('#sheet button.main').click(); await page.waitForSelector('main >> text=Spot 7');
  await go('setup-people'); await page.locator('[data-do=people-import]').click(); await page.fill('[name=csv]', 'Name,Team\n"Zoë Nguyen",Office'); await page.locator('#sheet button.main').click(); await page.waitForSelector('td:has-text("zoe.nguyen")'); await page.locator('.shut').click();
  for (const h of ['handle', 'setup-home', 'setup-places', 'setup-transfer', 'setup-log']) { await go(h); assert.ok(await page.locator('main h1').count(), h); }
  await go('setup-screen'); await page.locator('[data-do=screen-open]').click(); await page.waitForSelector('.tv .slide');
  for (let n = 0; n < 16; n++) { await page.keyboard.press('ArrowRight'); assert.ok(await page.evaluate(() => { const s = document.querySelector('.slide'); return s.scrollHeight <= s.clientHeight + 4; }), 'screen page fits'); }
  await page.locator('[data-screen=close]').click();
  await page.locator('[data-do=preview]').click(); await page.waitForSelector('text=End preview'); await page.locator('[data-do=preview-end]').click(); await page.waitForSelector('.rail a[href="#setup-look"]');

  // Every page, at phone width and in the dark, without sideways scrolling.
  await page.setViewportSize({ width: 360, height: 740 }); await page.emulateMedia({ colorScheme: 'dark' });
  for (const h of ['home', 'search', 'handle', ...['look', 'sections', 'home', 'people', 'places', 'screen', 'suite', 'transfer', 'log'].map(t => 'setup-' + t), ...await page.evaluate(() => [...document.querySelectorAll('.rail a[href^="#s-"]')].map(a => a.getAttribute('href').slice(1)))]) { await go(h); const w = await page.evaluate(() => document.documentElement.scrollWidth); assert.ok(w <= 360, name + ' ' + h + ' is ' + w + ' wide'); }
  await page.close();
  console.log(name + ': ok');
}
try { await Promise.all([walk('server', 'http://127.0.0.1:' + server.address().port), walk('demo.html', pathToFileURL(resolve(import.meta.dirname, '../docs/demo.html')).href)]); }
finally { await browser.close(); server.closeAllConnections(); server.close(); store.close(); }
assert.deepEqual(problems, []);
