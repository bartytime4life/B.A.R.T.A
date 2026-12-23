// Exercise the real sign-in and task board in three isolated browser sessions.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { configuration } from '../lib/config.mjs';
import { writeDemo } from '../lib/demo.mjs';
import { buildServer } from '../server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const temp = mkdtempSync(join(tmpdir(), 'workflow-team-'));
const root = join(temp, 'site');
const mobile = { width:390, height:844 };
const errors = [];
let browser, server;

async function credentials(form, login, password) {
  await form.locator('[name=login]').fill(login);
  await form.locator('[name=password]').fill(password);
}
async function signIn(login, password, setup = false) {
  const page = await browser.newPage({ viewport:setup ? { width:1280, height:900 } : mobile });
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + server.address().port);
  const form = page.locator(setup ? '#setup' : '#login');
  await credentials(form, login, password);
  await form.locator('button').click();
  await page.locator('.profile', { hasText:login }).waitFor();
  return page;
}
async function fits(page) {
  const overflow = await page.locator('html, main, .panel, .directory, dialog[open], .drawer-body')
    .evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.className || e.tagName));
  assert.deepEqual(overflow, [], 'Mobile view overflows');
}

try {
  writeDemo(root);
  server = buildServer(configuration({ WORKFLOW_DATA_ROOT:root, WORKFLOW_HOME:join(temp, 'home') }));
  await once(server.listen(0, '127.0.0.1'), 'listening');
  browser = await chromium.launch(process.env.BROWSER_EXE ? { executablePath:process.env.BROWSER_EXE }
    : process.env.CI ? { channel:'chrome' } : {});
  const lead = await signIn('lead', randomUUID(), true);
  await lead.locator('.nav[data-page=team]').click();
  async function create(login, role) {
    const password = randomUUID();
    await lead.locator('[data-action=addMember]').click();
    const form = lead.locator('#team');
    await credentials(form, login, password);
    await form.locator('[name=role]').selectOption(role);
    if (role === 'member') await form.locator('[value=buyer]').check();
    await form.locator('.drawer-foot .primary').click();
    const row = lead.locator('.directory tr', { hasText:login });
    await row.waitFor();
    assert.match(await row.innerText(), role === 'member' ? /Buyer/ : /Read only/);
    return password;
  }
  const buyer = await create('sam', 'member');
  const viewer = await create('jo', 'viewer');
  await lead.setViewportSize(mobile);
  await fits(lead);

  const all = page => page.locator('.nav[data-page=all]').click();
  const request = page => page.getByRole('button', { name:'Request parts', exact:true });
  await all(lead);
  await request(lead).click();
  await lead.locator('#assign select').selectOption('sam');
  await lead.locator('#assign button').click();
  await lead.locator('#history', { hasText:'Gave this task to sam' }).waitFor();
  await lead.locator('[data-action=close]').click();

  const member = await signIn('sam', buyer);
  await member.locator('.task', { has:request(member) }).getByText('You', { exact:true }).waitFor();
  await request(member).click();
  await fits(member);
  const note = 'I will confirm the parts count before placing the request.';
  await member.locator('#note textarea').fill(note);
  await member.getByRole('button', { name:'Add note' }).click();
  await member.locator('#history', { hasText:note }).waitFor();

  await lead.locator('[data-action=refresh]').click();
  await lead.locator('#notice', { hasText:'Records refreshed' }).waitFor();
  await request(lead).click();
  const entry = lead.locator('#history li', { hasText:note });
  assert.match(await entry.innerText(), /sam/);
  const reader = await signIn('jo', viewer);
  await all(reader);
  await request(reader).click();
  await reader.locator('#history', { hasText:note }).waitFor();
  assert.equal(await reader.locator('.nav[data-page=team], [data-action=new], #note, #assign, [data-action=take], [data-action=release]').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS • Manager assigned a purchase request. The mobile buyer added a note visible to the manager and read-only viewer.');
} finally {
  await browser?.close();
  if (server?.listening) await new Promise(done => server.close(done));
  rmSync(temp, { recursive:true, force:true, maxRetries:4 });
}
