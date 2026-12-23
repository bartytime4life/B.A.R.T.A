// Run through test_restarts.py --browser, which provides an isolated Sales profile.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const [, , playwright, url, control] = process.argv;
const {chromium} = require(playwright);
(async () => {
  const browser = await chromium.launch({channel:'chrome', headless:true});
  try {
    const context = await browser.newContext();
    const edited = await context.newPage(), idle = await context.newPage();
    await Promise.all([edited.goto(url), idle.goto(url)]);
    const field = edited.locator('form input').first();
    await field.fill('example');
    const state = JSON.parse(fs.readFileSync(control, 'utf8'));
    state.apps.Sales.version = 'b'.repeat(40);
    fs.writeFileSync(control, JSON.stringify(state));
    await edited.getByRole('button', {name:'I saved my work'}).waitFor({timeout:12000});
    await edited.waitForTimeout(3500);
    assert.equal(await field.inputValue(), 'example');
    assert.equal(fs.readFileSync('starts','utf8').trim().split('\n').length, 1);
    // The user clears their synthetic edit, then confirms. Both tabs reconnect.
    await field.fill('');
    await Promise.all([edited.waitForEvent('load',{timeout:18000}), idle.waitForEvent('load',{timeout:18000}),
                       edited.getByRole('button', {name:'I saved my work'}).click()]);
    await field.waitFor({timeout:4000});
    console.log('PASS: browser preserved the edited field and both tabs reconnected after approval.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
