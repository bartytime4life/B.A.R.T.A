import { pulseDemo } from './pulse-demo.mjs';
// Optional browser check of the sample workspace at phone, tablet and desktop
// widths. Needs Playwright and Chrome: npm install --no-save playwright
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { twinDemo } from './twin-demo.mjs';
import { decisionDemo } from './decision-demo.mjs';
import { buildServer } from '../server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = fileURLToPath(new URL('../dist/layouts/', import.meta.url));
mkdirSync(out, { recursive:true });
const browser = await chromium.launch(process.env.BROWSER_EXE ? { executablePath:process.env.BROWSER_EXE }
  : process.env.CI ? { channel:'chrome' } : {});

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
    const wide = await page.evaluate(() => ['html','main','dialog[open]','.panel','.help table'].flatMap(s =>
      [...document.querySelectorAll(s)].filter(el => el.scrollWidth > el.clientWidth + 1).map(el => [s, el.scrollWidth, el.clientWidth])));
    assert.deepEqual(wide, [], `${name} is wider than the ${width} pixel screen`);
    // The Ask Qwen button floats above the page. At the end of a page it must not cover anything.
    const covered = await page.evaluate(() => {
      const button = document.querySelector('suite-qwen')?.shadowRoot.querySelector('.launch'), before = scrollY;
      if (!button || document.querySelector('dialog[open]')) return [];
      scrollTo({ top:document.documentElement.scrollHeight, behavior:'instant' });
      const a = button.getBoundingClientRect();
      const under = [...document.querySelectorAll('main *')].filter(el => {
        const b = el.getBoundingClientRect();
        return !el.children.length && b.width && b.right > a.left && b.left < a.right && b.bottom > a.top && b.top < a.bottom;
      }).map(el => el.textContent.trim().slice(0, 40));
      scrollTo({ top:before, behavior:'instant' });
      return under;
    });
    assert.deepEqual(covered, [], `Ask Qwen covers part of ${name} on the ${width} pixel screen`);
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
    // The calendar shows the same tasks. A square explains itself and opens its task.
    await page.locator('[data-view=calendar]').click();
    const squares = page.locator('.calendar .square'), cell = (row, column) =>
      page.locator('.calendar tbody tr', { hasText:row }).locator('td').nth(column).locator('.square');
    assert.equal(await squares.count(), 22);
    assert.deepEqual(await page.locator('.legend b').allInnerTexts(), ['5','7','4','6']);
    assert.deepEqual(await page.locator('.calendar thead b').allInnerTexts(), ['22','23','24','25','26','27','28','29']);
    assert.deepEqual(await Promise.all([0,1,5,10].map(n => cell('Payables clerk', n).count())), [1,0,1,3]);
    await capture('calendar');
    await cell('Buyer', 0).first().hover();
    assert.match(await page.locator('#tip').innerText(), /Chase late delivery[^]*4 days late[^]*PO-4002[^]*Nobody yet/);
    await page.locator('[data-rows=person]').click();
    assert.deepEqual(await page.locator('.calendar tbody th small').allInnerTexts(), ['21','1']);
    await page.getByRole('button', { name:'Request parts, MR-1004, 8 days late, casey' }).click();
    await page.locator('dialog h2', { hasText:'Request parts' }).waitFor();
    assert.equal(await page.locator('#tip').isVisible(), false);
    await click('close');
    await page.locator('[data-filter=late]').first().click();
    assert.equal(await squares.count(), 5);
    await page.locator('[data-view=list]').click();
    assert.equal(await page.locator('.task').count(), 5);
    await page.locator('[data-filter=open]').click();
    await page.locator('#search').fill('SH-8005');
    const [download] = await Promise.all([page.waitForEvent('download'), click('export')]);
    assert.equal(download.suggestedFilename(), 'Sample-Workflow-2026-12-22.csv');
    const csv = readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/, '');
    assert.equal(csv.split(/\r?\n/)[0].replaceAll('"', ''), 'Task,Department,Duty,Owner,Due,Status,References,Blocked because');
    assert.match(csv, /SH-8005/);
    assert.doesNotMatch(csv, /Called the vendor|Request parts/);
    await page.getByRole('button', { name:'Verify customer billing' }).click();
    await click('take');
    await page.locator('#history', { hasText:'Took this task' }).waitFor();
    await page.locator('#note textarea').fill('Invoice posted.');
    await page.getByRole('button', { name:'Mark done' }).click();
    await page.getByText('Marked done').first().waitFor();
    await click('close');
    // Block a task, find it again and export the reason as text, not a formula.
    await page.locator('#search').fill('');
    await page.getByRole('button', { name:'Chase late delivery' }).click();
    await click('take');
    await page.locator('#history', { hasText:'Took this task' }).waitFor();
    await page.locator('#note textarea').fill('=1+1 waiting on the vendor');
    await page.getByRole('button', { name:'Mark blocked' }).click();
    await page.locator('#history', { hasText:'Marked blocked' }).waitFor();
    await capture('blocked');
    await click('close');
    await page.locator('[data-filter="blocked"]').click();
    assert.equal(await page.locator('.task').count(), 1);
    const [blocked] = await Promise.all([page.waitForEvent('download'), click('export')]);
    assert.match(readFileSync(await blocked.path(), 'utf8'), /"blocked","[^"]*PO-4002[^"]*","'=1\+1 waiting on the vendor"\r\n$/);
    await click('new');
    await page.locator('[name=title]').fill('Count finished bikes');
    await page.locator('[name=duty]').selectOption('shipper');
    await page.locator('[name=ref]').fill('DS-2002');
    // A repeating task asks for its first due date, and can stop.
    await page.locator('[name=repeat]').selectOption('monthly');
    assert.equal(await page.locator('[name=due]').evaluate(field => field.required), true);
    await page.locator('[name=due]').fill('2026-12-31');
    await capture('new');
    await page.getByRole('button', { name:'Add task' }).click();
    await page.locator('#notice', { hasText:'Task added' }).waitFor();
    await page.locator('[data-filter="open"]').click();
    await page.getByRole('button', { name:'Count finished bikes' }).click();
    await page.getByText('When this one is done, the next is due Jan 31, 2027').waitFor();
    await capture('repeat');
    await click('stop');
    await page.locator('#history', { hasText:'Stopped repeating' }).waitFor();
    await click('close');
    // A review sheet from a template, signed by a manager and filed.
    await view('paperwork');
    await click('addTemplate');
    await page.locator('[name=name]').fill('Supplier follow-up');
    await capture('template');
    await page.getByRole('button', { name:'Save template' }).click();
    await page.getByRole('button', { name:'Supplier follow-up' }).waitFor();
    await view('all');
    await page.getByRole('button', { name:'Chase late delivery' }).click();
    await page.getByText('Prepare a review sheet').click();
    await page.locator('#prepare select').selectOption({ label:'Supplier follow-up' });
    await page.locator('#prepare [name=evidence]').fill('Called the vendor about PO-4002.');
    await page.locator('#prepare [name=outcome]').fill('Accept the later date.');
    await capture('prepare');
    await page.getByRole('button', { name:'Send to managers' }).click();
    await page.locator('#notice', { hasText:'Sent for manager review' }).waitFor();
    await click('close');
    await view('paperwork');
    await capture('paperwork');
    await page.locator('main [data-action="paper"]').click();
    await page.locator('.document-copy', { hasText:'Accept the later date.' }).waitFor();
    await page.locator('#review [name=feedback]').fill('Agreed.');
    await page.locator('#review [name=signature]').fill('Alex Sample');
    await page.locator('#review [name=consent]').check();
    await capture('review');
    await page.getByRole('button', { name:'Sign and file' }).click();
    await page.getByText('Alex Sample · I agree to sign').waitFor();
    await capture('signed');
    await click('close');
    await view('orders');
    assert.equal(await page.locator('.sale').count(), 4);
    await capture('orders');
    await click('pulse');
    const pulse=page.locator('.ops-pulse');
    await pulse.getByText('Report outage',{exact:true}).click();
    await pulse.getByText('SLN-A unavailable',{exact:true}).waitFor();
    assert.match(await pulse.innerText(),/2,000 illustrative exposure/);
    await capture('pulse-down');
    await pulse.getByText('Supplier +3 days',{exact:true}).click();
    assert.match(await pulse.innerText(),/10 units short/);
    assert.equal(await pulse.locator('progress').last().getAttribute('value'),'22');
    assert.match(await pulse.locator('.fc-deadline').innerText(),/17 h 28 min/);
    await pulse.getByLabel('Forecast window').selectOption('72 hours');
    assert.match(await pulse.locator('.fc-window').innerText(),/Partial coverage/);
    await pulse.getByLabel('Expedite lead').fill('0');
    assert.match(await pulse.locator('.fc-deadline').innerText(),/25 h 28 min/);
    await pulse.getByLabel('Expedite lead').fill('480');
    await capture('pulse-supplier');
    await pulse.getByText('Delay + outage',{exact:true}).click();
    assert.equal(await pulse.locator('progress').last().getAttribute('value'),'8');
    await pulse.getByText('Return after 1 hour',{exact:true}).click();
    assert.equal(await pulse.locator('progress').last().getAttribute('value'),'32');
    await click('close');
    await click('facility');
    const network = page.locator('.facility-twin');
    const score = network.locator('.ft-summary h3');
    assert.match(await score.innerText(), /^32 on time/);
    await capture('facility-twin');
    await network.getByLabel('Allow other sites').uncheck();
    assert.match(await score.innerText(), /^6 on time/);
    await network.getByLabel('Allow other sites').check();
    await network.getByLabel('Count confirmed arrivals').uncheck();
    assert.match(await score.innerText(), /^22 on time/);
    await network.getByLabel('Count confirmed arrivals').check();
    await network.getByRole('combobox',{name:/What if renewed/}).selectOption('E106/Quality');
    assert.match(await score.innerText(), /^38 on time/);
    await network.getByRole('button',{name:'Reset scenario'}).click();
    await network.getByRole('combobox',{name:/Employee unavailable/}).selectOption('E103');
    assert.match(await score.innerText(), /^10 on time/);
    await network.getByRole('slider').press('End');
    assert.match(await network.locator('.ft-replay p').innerText(), /16 arrived/);
    await capture('facility-absence');
    await click('close');
    await click('exercise');
    const center = page.locator('.decision-center');
    assert.match(await center.locator('.dc-brief').innerText(), /\$130/);
    await capture('decision-center');
    await center.getByRole('combobox',{name:/Disruption/}).selectOption('7');
    assert.match(await center.locator('.dc-brief').innerText(), /Recommendation withheld/);
    await click('close');
    await click('window');
    const shift = page.locator('.shift-window');
    await shift.getByLabel('Minutes after breaks').fill('100');
    await shift.getByLabel('Shift date').fill('2026-12-30');
    const cards = shift.locator('section');
    for (const card of await cards.all()) {
      const id = await card.innerText();
      await card.getByLabel('Min per unit').fill(id.includes('DS-2002') ? '5' : '10');
      await card.getByLabel('Ready units').fill(id.includes('DS-2002') ? '18' : id.includes('DS-2003') ? '8' : '0');
      await card.getByLabel('USD per late unit').fill(id.includes('DS-2002') ? '10' : '30');
    }
    const totals = shift.locator('.window-total');
    assert.match(await totals.innerText(), /100 min used/);
    await shift.locator('select').selectOption('DS-2002');
    assert.match(await totals.innerText(), /DS-2002 \+14.*DS-2003 -7/);
    assert.match(await totals.innerText(), /Cost vs earliest due · \$70/);
    await shift.getByLabel('Equipment downtime').fill('20');
    assert.match(await totals.innerText(), /Cost vs no downtime · \$50/);
    const trail = cards.filter({hasText:'DS-2002'});
    await trail.getByLabel('Ready units').fill('12');
    assert.match(await trail.innerText(), /6 not ready · 0 short on time/);
    assert.match(await totals.innerText(), /Estimated shortfall cost · \$240/);
    await capture('shared-shift');
    await trail.getByLabel('USD per late unit').fill('');
    assert.match(await totals.innerText(), /Estimate incomplete/);
    await shift.getByLabel('Equipment downtime').fill('101');
    assert.equal(await shift.locator('progress').count(), 0);
    await shift.getByLabel('Minutes after breaks').fill('');
    assert.equal(await shift.locator('progress').count(), 0);
    await click('close');
    await click('window');
    assert.equal(await shift.getByLabel('Minutes after breaks').inputValue(), '');
    await shift.getByLabel('Minutes after breaks').fill('120');
    for (const card of await cards.all()) await card.getByLabel('Ready units').fill('0');
    await shift.getByRole('button',{name:'Compare recovery plans'}).click();
    assert.match(await center.locator('.dc-brief').innerText(), /Recommendation withheld/);
    await capture('decision-review');
    await click('close');
    await page.locator('[data-sale="DS-2002"]').click();
    await page.getByText('Linked records').waitFor();
    await page.getByRole('button', { name:'Count finished bikes' }).waitFor();
    await capture('sale');
    const planner = page.locator('.packing');
    await planner.locator('summary').click();
    assert.match(await planner.innerText(), /18 left/);
    assert.match(await planner.innerText(), /Some parts still need a receipt.*Open tasks/);
    const inputs = planner.locator('input');
    for (const [i, value] of ['10','8','240','6','120'].entries()) await inputs.nth(i).fill(value);
    assert.match(await planner.locator('strong').innerText(), /Extra shift at \$240/);
    await planner.locator('strong').scrollIntoViewIfNeeded();
    await capture('packing');
    await inputs.nth(3).fill('8');
    assert.match(await planner.locator('strong').innerText(), /Outside help at \$120/);
    await inputs.nth(4).fill('');
    assert.equal(await planner.locator('progress').count(), 0);
    await click('close');
    await page.locator('[data-sale="DS-2002"]').click();
    assert.equal(await inputs.first().inputValue(), '');
    await click('close');
    await view('connections');
    assert.equal(await page.locator('.connect .info-card').count(), 6);
    await page.locator('.connect .info-card h3').filter({ hasText:'Sales' }).waitFor();
    await capture('connections');
    // The question mark opens the help at the topic of the page, in one tab.
    const [help] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name:'Help' }).click()]);
    await help.waitForLoadState();
    assert.match(help.url(), /\/help#connections$/);
    await help.close();
    await page.goto(`http://127.0.0.1:${server.address().port}/help`);
    await page.getByRole('heading', { name:'Help', exact:true }).waitFor();
    await capture('help');
    const offline = await browser.newPage({viewport:{width,height}});
    try {
      offline.setDefaultTimeout(7000);
      offline.on('pageerror',e=>errors.push(String(e)));
      await offline.context().setOffline(true);
      await offline.setContent(decisionDemo());
      await offline.locator('.dc-brief').waitFor();
      assert.equal(await offline.evaluate(()=>document.documentElement.scrollWidth),width);
      await offline.screenshot({path:out+'offline-'+width+'.png',fullPage:true});
      await offline.getByRole('button',{name:'Save scenario for comparison'}).click();
      await offline.getByLabel('Actual total USD').fill('135');
      assert.match(await offline.locator('.dc-entry').innerText(), /Actual minus estimate · \$5/);
      await offline.getByLabel('Recovery budget').fill('0');
      assert.match(await offline.locator('.dc-brief h3').innerText(),/No intervention/);
      await offline.getByRole('button',{name:'Revisit assumptions'}).click();
      assert.equal(await offline.getByLabel('Recovery budget').inputValue(),'200');
      for (let i=0;i<8;i++) await offline.getByRole('combobox',{name:/Disruption/}).selectOption(String(i));
      assert.match(await offline.locator('.dc-brief').innerText(),/Recommendation withheld/);
    } finally { await offline.close(); }
    const twinPage = await browser.newPage({viewport:{width,height}});
    try {
      twinPage.on('pageerror',e=>errors.push(String(e)));
      twinPage.setDefaultTimeout(7000);
      await twinPage.context().setOffline(true);
      await twinPage.setContent(pulseDemo());
      await twinPage.getByText('Report outage',{exact:true}).click();
      assert.equal(await twinPage.locator('progress').last().getAttribute('value'),'16');
      assert.equal(await twinPage.evaluate(()=>document.documentElement.scrollWidth),width);
      await twinPage.screenshot({path:out+'pulse-offline-'+width+'.png',fullPage:true});
      await twinPage.getByText('Maintenance history and assumptions',{exact:true}).click();
      const review=twinPage.waitForEvent('download');
      await twinPage.getByText('Save review JSON').click();
      const receipt=JSON.parse(readFileSync(await (await review).path(),'utf8'));
      assert.equal(receipt.result.hold,18);
      assert.equal(receipt.projection.version,1);
      await twinPage.getByText('Supplier +3 days',{exact:true}).click();
      await twinPage.getByLabel('Forecast window').selectOption('72 hours');
      await twinPage.getByText('90-day inventory simulation · fictional').click();
      await twinPage.getByLabel('Simulation day').fill('18');
      await twinPage.getByText(/Day 18 ·/).waitFor();
      assert.equal(await twinPage.evaluate(()=>document.documentElement.scrollWidth),width);
      await twinPage.screenshot({path:out+'forecast-'+width+'.png',fullPage:true});
      await twinPage.setContent(twinDemo());
      await twinPage.locator('.ft-summary').waitFor();
      assert.equal(await twinPage.evaluate(()=>document.documentElement.scrollWidth),width);
      await twinPage.screenshot({path:out+'twin-offline-'+width+'.png',fullPage:true});
      const twinDownload=twinPage.waitForEvent('download');
      await twinPage.getByRole('button',{name:'Export plan JSON'}).click();
      const savedPlan=JSON.parse(readFileSync(await (await twinDownload).path(),'utf8'));
      assert.equal(savedPlan.hypothetical,true);
      assert.equal(savedPlan.plan.onTime,32);
      await twinPage.locator('input[type=file]').setInputFiles({
        name:'scenario.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(savedPlan.scenario))
      });
      await twinPage.locator('.ft-summary').waitFor();
      await twinPage.getByLabel('Delivery delay').fill('3000');
      assert.match(await twinPage.locator('.ft-summary h3').innerText(), /^22 on time/);
      await twinPage.getByLabel('Delivery delay').fill('-1');
      assert.equal(await twinPage.locator('.ft-summary').count(),0);
      await twinPage.locator('input[type=file]').setInputFiles({
        name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{}')
      });
      await twinPage.getByText(/Expected a version 1/).waitFor();
      assert.equal(await twinPage.locator('.ft-summary').count(),0);
    } finally { await twinPage.close(); }
    assert.deepEqual(errors, []);
  } finally { await page.close(); server.close(); server.closeAllConnections(); }
}
try { for (const [w, h] of [[1440,900],[1024,768],[768,1024],[390,844],[320,740]]) await exercise(w, h); }
finally { await browser.close(); }
console.log('Layouts passed. Screenshots are in dist/layouts.');
