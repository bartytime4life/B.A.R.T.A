// A running Workflow with the sample company's files and a small made-up team,
// for the screenshots and the walkthrough. Needs Playwright.
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock } from 'node:test';
import { configuration } from '../../lib/config.mjs';
import { writeDemo } from '../../lib/demo.mjs';
import { buildServer } from '../../server.mjs';

// The sample ends on this day, so everyone's morning looks the same every time.
const morning = Date.parse('2026-12-22T14:40:00Z');
const team = { sam:['buyer', 'receiver'], lee:['receiver'], casey:['shipper', 'planner'], jordan:['payables_clerk'], riley:['purchase_approver', 'payment_approver'] };

export async function stage() {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const temp = mkdtempSync(join(tmpdir(), 'workflow-stage-')), root = join(temp, 'site'), password = randomUUID();
  let now = morning;
  mock.timers.enable({ apis:['Date'], now });
  writeDemo(root);
  const server = buildServer(configuration({ WORKFLOW_DATA_ROOT:root, WORKFLOW_HOME:join(temp, 'home') }));
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const browser = await chromium.launch(process.env.BROWSER_EXE ? { executablePath:process.env.BROWSER_EXE } : {});
  const pages = [];

  async function open(viewport, scale = 2) {
    const context = await browser.newContext({ viewport, deviceScaleFactor:scale, reducedMotion:'reduce', timezoneId:'America/Chicago' });
    const page = await context.newPage();
    pages.push(page);
    await page.clock.setFixedTime(now);
    page.setDefaultTimeout(9000);
    page.on('pageerror', error => { throw error; });
    await page.goto('http://127.0.0.1:' + server.address().port);
    return page;
  }
  async function signIn(page, login, form = '#login') {
    await page.locator(form + ' [name=login]').fill(login);
    await page.locator(form + ' [name=password]').fill(password);
    await page.locator(form + ' button').click();
    await page.locator('.profile', { hasText:login }).waitFor();
  }
  async function go(page, name) {
    await page.locator(`.nav[data-page=${name}]`).click();
    await page.locator(`.nav.active[data-page=${name}]`).waitFor();
  }
  const close = page => page.locator('.drawer-head [data-action=close]').click();
  async function openTask(page, title, ref) {
    await page.locator('.task', { hasText:title }).filter({ hasText:ref }).getByRole('button', { name:title }).first().click();
    await page.locator('#history li').first().waitFor();
  }
  // Move everyone's clock, such as to noon.
  async function at(time) {
    now = Date.parse(time);
    mock.timers.setTime(now);
    for (const page of pages) await page.clock.setFixedTime(now);
  }
  // Build the team the way a manager would.
  async function hire(manager) {
    await go(manager, 'team');
    for (const [login, duties] of Object.entries(team)) {
      await manager.locator('[data-action=addMember]').click();
      await manager.locator('#team [name=login]').fill(login);
      await manager.locator('#team [name=password]').fill(password);
      for (const duty of duties) await manager.locator(`#team [value=${duty}]`).check();
      await manager.locator('#team .drawer-foot .primary').click();
      await manager.locator('.directory tr', { hasText:login }).waitFor();
    }
    await manager.locator('.directory tr', { hasText:'dana' }).locator('[data-duties]').click();
    for (const duty of ['requester', 'purchase_approver', 'receiver', 'shipper', 'payables_clerk', 'payment_approver'])
      await manager.locator(`#duties [value=${duty}]`).uncheck();
    await manager.locator('#duties .drawer-foot .primary').click();
    await manager.locator('dialog[open]').waitFor({ state:'hidden' });
  }
  // Share out the first of the morning's work.
  async function shareOut(manager) {
    await go(manager, 'all');
    for (const [title, ref, who] of [['Match a dock arrival', 'AV-5003', 'lee'], ['Check the receipt for an unlinked bill', 'GR-6005', 'jordan'],
      ['Verify customer billing', 'SH-8005', 'jordan'], ['Pack and ship sale', 'DS-2002', 'casey'], ['Request parts', 'MR-1004', 'sam']]) {
      await openTask(manager, title, ref);
      await manager.locator('#assign select').selectOption(who);
      await manager.locator('#assign button').click();
      await manager.locator('#history', { hasText:'Gave this task to ' + who }).waitFor();
      await close(manager);
    }
  }
  async function stop() {
    await browser.close();
    server.closeAllConnections();
    await new Promise(done => server.close(done));
    rmSync(temp, { recursive:true, force:true, maxRetries:4 });
  }
  return { root, browser, open, signIn, go, close, openTask, at, hire, shareOut, stop };
}
