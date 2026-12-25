// Synthetic test site only. The browser runs on the test runner, not against a
// deployed server. Both phone profiles enable touch and a mobile viewport.
import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { serverFor } from '../server.mjs';
import { writeDemo } from '../src/demo.mjs';
import { readSnapshot } from '../src/reader.mjs';
import { buildReport } from '../src/report.mjs';
import { writeReplay } from './replay.mjs';

const root = mkdtempSync(join(tmpdir(), 'operations-layouts-'));
const shots = 'dist/layouts';
mkdirSync(shots, {recursive:true});
writeDemo(root);
const captured = writeReplay(join(root, 'captured'), 'payments');
const report = () => buildReport(readSnapshot(root), {demo:true});
const server = serverFor(report).listen(0, '127.0.0.1');
const links = [
  {app:'ledger',name:'Ledger',about:'Bills, invoices, payments and the books',url:null}, // Its address is set below.
  {app:'training',name:'Continuing Education & Training',about:'Courses and renewals',url:'http://127.0.0.1:1'},
  {app:'sales',name:'Sales',about:'Quotes and customer orders',url:null,problem:'OPERATIONS_SALES_URL must be an HTTPS address, or one on this computer, with no slash at the end.'}
];
const replay = serverFor(() => buildReport(readSnapshot(captured), {demo:true}), links);
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
replay.listen(0, '127.0.0.1');
await once(replay,'listening');
const replayUrl = 'http://127.0.0.1:' + replay.address().port;
links[0].url = replayUrl;
const failures = [];
const profiles = [[1440,900], [1024,768], [768,1024], [390,844], [320,640]];
let browser;

async function exercise(width, height) {
  const before = failures.length;
  const phone = width <= 430;
  const page = await browser.newPage({
    viewport:{width,height}, isMobile:phone, hasTouch:phone, reducedMotion:'reduce'
  });
  page.setDefaultTimeout(5000);
  const problem = message => {
    failures.push(width + 'px ' + message);
    console.error(failures.at(-1));
  };
  page.on('pageerror', error=>problem(error.message));
  page.on('console', msg=>{if(msg.type()==='error') problem(msg.text());});
  const shot = async name => {
    // Full-page capture distorts a fixed-height modal when the page is scrolled.
    const fullPage = !await drawer.isVisible();
    if (phone) await delay(250); // Allow Chrome's native tap highlight to fade.
    await page.screenshot({path:join(shots, width+'-'+name+'.png'), fullPage});
  };
  const click = async target => phone ? target.tap() : target.click();
  const button = (name, container=page) => container.getByRole('button',{name});
  const drawer = page.getByRole('dialog');
  const close = async () => {
    await click(button('Close panel',drawer));
    await drawer.waitFor({state:'hidden'});
  };
  async function fit(stage) {
    const issues = await page.evaluate(()=>{
      const problems = [];
      const shown = node => !!node.getClientRects().length;
      if (document.documentElement.scrollWidth > innerWidth+1) problems.push('page overflow');
      for (const node of document.querySelectorAll('nav, .bar, .row, .metric, .panel, .lineCard, .numbers, dialog, .tools, .scroll, .terms, .steps, details, footer')) {
        if (!shown(node)) continue;
        if (node.scrollWidth > node.clientWidth+2) problems.push((node.className || node.tagName)+' overflow '+(node.scrollWidth-node.clientWidth));
      }
      for(const node of document.querySelectorAll('button,nav a,select,input')) {
        if(!shown(node)) continue;
        const r = node.getBoundingClientRect();
        if(r.left < -1 || r.right > innerWidth + 1) problems.push('offscreen '+node.textContent.slice(0,40));
      }
      for (const symbol of document.querySelectorAll('.metric .symbol')) {
        const a=symbol.getBoundingClientRect(), b=symbol.parentElement.querySelector('strong').getBoundingClientRect();
        if (a.bottom>b.top && a.left<b.right && a.right>b.left) problems.push('metric icon overlaps value');
      }
      return [...new Set(problems)];
    });
    if(issues.length) problem(stage+' '+issues.join(', '));
    if(width===1440 || width===390 || issues.length || ['overview','outbound-detail','reversal'].includes(stage)) await shot(stage);
  }
  const go = async (name,heading,prefix='') => {
    await click(page.getByRole('link',{name,exact:true}));
    await page.getByRole('heading',{name:heading,exact:true}).waitFor();
    await fit(prefix+name.toLowerCase().replaceAll(' ','-'));
  };
  try {
    await page.goto(url);
    await page.getByRole('heading',{name:'Shift overview'}).waitFor();
    assert.equal(await page.locator('.finding').count(),6);
    await fit('overview');
    await click(button('How to use Operations'));
    await drawer.getByText('Using Operations').waitFor();
    assert.equal(await drawer.getByRole('link',{name:'Open full help'}).getAttribute('href'),'/help');
    await drawer.getByText('Why is a number missing?').click();
    await drawer.getByText('A dash means', {exact:false}).waitFor();
    await drawer.getByText('Connect a local site').click();
    await drawer.getByText('operations-root.txt',{exact:true}).waitFor();
    await fit('help');
    await close();
    await page.goto(url+'/help');
    await page.getByRole('heading',{name:'Using Operations'}).waitFor();
    for(const topic of await page.locator('summary').all()) await click(topic);
    await fit('help-page');
    await click(page.getByRole('navigation',{name:'Workspace'}).getByRole('link',{name:'Overview'}));
    await page.getByRole('heading',{name:'Shift overview'}).waitFor();
    await page.getByLabel('All priorities').selectOption('high');
    await page.getByLabel('Search queue').fill('VI-7002');
    assert.equal(await page.locator('.finding').count(),1);
    assert.equal(await page.locator('#queueCount').innerText(),'1 of 6');
    await fit('filtered');
    await click(button(/Bill needs a three-way review/));
    await drawer.getByText(/\$98\.00/).waitFor();
    await fit('finding');
    await click(drawer.locator('[data-ask-qwen]'));
    const assistant = page.getByRole('dialog', {name:'Ask Qwen'});
    await click(button('Close and clear',assistant));
    await assistant.waitFor({state:'detached'});
    assert.ok(await drawer.isVisible());
    await click(drawer.locator('.lineCard').first());
    await drawer.getByText('Follow the order').waitFor();
    await fit('trace');
    await click(button(/MR-1002/,drawer));
    await drawer.getByText(/Revision 2/).waitFor();
    await click(drawer.getByText(/Revision 1/));
    await fit('history');
    await click(button('Back',drawer));
    await drawer.getByText('Follow the order').waitFor();
    await close();
    const csvEvent = page.waitForEvent('download');
    await click(button('CSV'));
    const csv = readFileSync(await (await csvEvent).path(),'utf8');
    assert.equal(csv.trim().split(/\r?\n/).length,2);
    assert.match(csv,/VI-7002/);
    await go('Orders','Order tracker');
    await page.getByLabel('Search vendor, item or linked ID').fill('GR-6002');
    assert.equal(await page.locator('.orderRow').count(),1);
    await go('Outbound','Outbound sales');
    await click(button(/DS-2002/));
    assert.match(await drawer.locator('.numbers').filter({hasText:'Remaining'}).innerText(),/18/);
    await fit('outbound-detail');
    await close();
    await page.getByLabel('Search dispatch').fill('SO-1002');
    assert.equal(await page.locator('.orderRow').count(),2);
    await click(button(/DS-2002/));
    await click(button('SO-1002',drawer));
    await drawer.getByText('Linked records',{exact:true}).waitFor();
    await button('PO-4002',drawer).first().waitFor();
    await fit('sales-order');
    await close();
    await go('Returns','Returns');
    await page.getByLabel('All returns').selectOption('pending');
    assert.equal(await page.locator('.returnRow').count(),1);
    await page.getByLabel('All returns').selectOption('customer');
    await page.getByLabel('Search returns').fill('SH-8005');
    assert.equal(await page.locator('.returnRow').count(),2);
    await click(button(/AV-5010/));
    await drawer.getByText('Undamaged',{exact:true}).waitFor();
    await fit('customer-return');
    await click(button(/DS-2004/,drawer).and(drawer.locator('.lineCard')));
    await drawer.getByText(/10 shipped, 2 returned/).waitFor();
    await drawer.getByText(/Confirm the replacement/).waitFor();
    await fit('returned-sale');
    await close();
    await page.getByLabel('Search returns').fill('PO-4001');
    await page.getByLabel('All returns').selectOption('vendor');
    await click(button(/SH-8006/));
    await drawer.getByText('Vendor return',{exact:true}).waitFor();
    await fit('vendor-return');
    await click(drawer.locator('.lineCard').first());
    await drawer.getByText('Follow the order').waitFor();
    await button(/SH-8006/,drawer).waitFor();
    await close();
    await go('Records','Records');
    await click(button('Next'));
    await page.getByText(/16–30/).waitFor();
    assert.ok(await page.locator('.recordRow').first().evaluate(el => el===document.activeElement));
    await go('Checks & feeds','Checks & feeds');
    const firstCheck = report().checks[0];
    await click(page.locator('[data-act="check"][data-id="0"]'));
    await click(drawer.locator('[data-ask-qwen]'));
    assert.equal(await assistant.locator('#question').inputValue(),
      'What could go wrong if someone overlooked a '+firstCheck.code+' finding? Explain the risk in one short sentence.');
    const count = report().findings.filter(f=>f.code===firstCheck.code).length;
    assert.equal(await assistant.locator('#excerpt').inputValue(),
      [firstCheck.code, 'Coverage: '+firstCheck.state, 'Findings: '+count, firstCheck.note].join('\n'));
    await click(button('Close and clear',assistant));
    await assistant.waitFor({state:'detached'});
    await close();
    await click(button(/Shipping & Receiving/));
    await click(button('Shipment',drawer));
    await page.getByRole('heading',{name:'Records',exact:true}).waitFor();
    assert.equal(await page.locator('.recordRow').count(),6);
    await click(button('Export review'));
    await fit('export');
    const jsonEvent=page.waitForEvent('download');
    await click(button(/Review report/,drawer));
    const summary=JSON.parse(readFileSync(await (await jsonEvent).path(),'utf8'));
    assert.equal(summary.digest,report().digest);
    assert.equal(summary.records,undefined);
    assert.equal(summary.returns,undefined);
    await page.goto(new URL('../dist/Operations-Demo.html',import.meta.url).href);
    await page.getByRole('heading',{name:'Shift overview'}).waitFor();
    assert.equal(await page.locator('.finding').count(),6);
    await fit('offline');

    await page.goto(replayUrl);
    await page.getByRole('heading',{name:'Shift overview'}).waitFor();
    await click(button('All apps'));
    await page.getByRole('link',{name:/B\.A\.R\.T\.A home|Sales|Accounting/}).or(page.getByText('To start a closed app')).first().waitFor();
    await fit('all-apps');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.feeds .verified').count(),4);
    assert.equal(await page.locator('.balance strong').innerText(),'$0.00');
    await Promise.all([page.waitForResponse(response=>response.url()===replayUrl+'/api/report'), click(button('Refresh'))]);
    await page.locator('#status').waitFor({state:'hidden'});
    await click(button(/Check billing for a cancelled shipment/));
    await drawer.getByText(/6 × BIKE/).waitFor();
    await fit('reversal');
    await click(button('SH-0002',drawer));
    await drawer.getByText('Revision 2 · Cancelled').waitFor();
    await drawer.getByText('Revision 1 · Shipped').waitFor();
    await close();
    await go('Outbound','Outbound sales','replay-');
    await page.getByLabel('Search dispatch').fill('SH-0002');
    await click(button(/DS-0001/));
    assert.equal(await drawer.locator('.numbers span').filter({hasText:'Remaining'}).locator('b').innerText(),'6');
    await drawer.getByText('Check billing for a cancelled shipment').waitFor();
    await fit('reopened-sale');
    await close();
    await go('Orders','Order tracker','replay-');
    await page.getByLabel('Search vendor, item or linked ID').fill('PAY-0001');
    assert.equal(await page.locator('.orderRow').count(),1);
    await click(button(/PO-1002/));
    assert.deepEqual(await drawer.locator('.numbers b').allTextContents(),['40','40','40','40']);
    for(const id of ['DS-0002','MR-0001','AV-0001','GR-1003','VI-0001']) await button(new RegExp(id),drawer).waitFor();
    await fit('producer-trace');
    await click(button(/PAY-0001/,drawer));
    await drawer.getByText('Revision 2 · Void').waitFor();
    await drawer.getByText('Revision 1 · Recorded').waitFor();
    await fit('void-payment');
    await click(button(/VI-0001/,drawer));
    await drawer.getByText('Revision 4 · Void').waitFor();
    await click(drawer.locator('.lineCard').filter({hasText:'PO-1002'}));
    await click(button(/VI-0002/,drawer));
    await button(/PAY-0002/,drawer).waitFor();
    await button(/PAY-0003/,drawer).waitFor();
    await fit('vendor-payments');
    await click(button(/PAY-0003/,drawer));
    await drawer.getByText('$275.00',{exact:true}).waitFor();
    await click(button('Back',drawer));
    await drawer.getByText('Vendor payments',{exact:true}).waitFor();
    await close();
    await page.goto(new URL('../dist/Operations-Pickup-Review.html',import.meta.url).href);
    await click(button(/Check stock for a cancelled vendor return/));
    await drawer.getByText(/Stock and credit reversals are unconfirmed/).waitFor();
    await click(drawer.locator('.lineCard').filter({hasText:'PO-4001'}));
    await button(/Check stock for a cancelled vendor return/,drawer).waitFor();
    await fit('vendor-cancellation');
    await click(drawer.locator('.recordRow').filter({hasText:'SH-8006'}));
    await drawer.getByText('Revision 2 · Cancelled').waitFor();
    await close();
    await go('Outbound','Outbound sales','changed-');
    await click(button(/DS-2002/));
    assert.equal(await drawer.locator('.numbers span').filter({hasText:'Remaining'}).locator('b').innerText(),'—');
    await click(button(/Review packed goods before pickup/,drawer));
    await drawer.getByText(/exceeds current demand by 1/).waitFor();
    await fit('pickup-review');
    if (before===failures.length) console.log(width+'x'+height+': navigation, filters, exports, offline demo and four-source outbox replay passed.');
  } catch (error) {
    problem(error.stack);
    await shot('failure');
  } finally {
    await page.close();
  }
}

try {
  browser = await chromium.launch({channel:'chrome'});
  for (const profile of profiles) await exercise(...profile);
  assert.deepEqual(failures,[]);
} finally {
  await browser?.close();
  server.close();
  replay.close();
  rmSync(root,{recursive:true,force:true});
}
