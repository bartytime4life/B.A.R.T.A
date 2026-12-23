// Run through test_restarts.py against temporary profiles and loopback servers.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const [, , playwright, url, control] = process.argv;
const {chromium} = require(playwright);
(async () => {
  const browser = await chromium.launch({channel:'chrome', headless:true});
  try {
    const state = JSON.parse(fs.readFileSync(control, 'utf8'));
    const [app] = Object.keys(state.apps);
    const sales = app === 'Sales';
    const context = await browser.newContext();
    const edited = await context.newPage(), idle = await context.newPage();
    edited.setDefaultTimeout(12000);
    edited.on('pageerror', e => console.error(e.message));
    await Promise.all([edited.goto(url), idle.goto(url)]);
    if (!sales && app !== 'Workflow') {
      // Exercise the injected client against each real server without touching a ledger,
      // running a job or needing a business account. Clear controls while locked to
      // prove that the draft is restored even if an app resets the original values.
      await edited.evaluate(() => {
        const text = document.createElement('textarea');
        const check = document.createElement('input');
        check.type = 'checkbox';
        document.body.append(text, check);
        window.testFields = {text, check, count:0};
        new MutationObserver(() => {
          if ([...document.querySelectorAll('dialog[open]')].some(d => d.textContent.startsWith('Applying update'))) {
            text.value = '';
            check.checked = false;
          }
        }).observe(document.body, {childList:true});
        window.addEventListener('suite-reconnected', () => window.testFields.count++);
      });
      for (const [count, letter] of [[1,'b'],[2,'c']]) {
        await edited.evaluate(value => {
          const {text, check} = window.testFields;
          text.value = value;
          check.checked = true;
          text.dispatchEvent(new Event('input', {bubbles:true}));
        }, letter);
        state.apps[app].version = letter.repeat(40);
        fs.writeFileSync(control, JSON.stringify(state));
        await edited.waitForFunction(n => window.testFields?.count === n, count, {timeout:18000});
        assert.deepEqual(await edited.evaluate(() => [window.testFields.text.value, window.testFields.check.checked]), [letter,true]);
      }
      console.log('PASS', app, url, 'two automatic draft restores');
      return;
    }
    async function authenticate(id) {
      const form = edited.locator('#' + id);
      await form.locator('[name=login]').fill('draft-test');
      await form.locator('[type=password]').fill('Fictional profile 123!');
      await form.locator('button').click();
    }
    await authenticate('setup');
    const create = edited.locator('[data-action=new]').first();
    await create.or(edited.locator('#login')).first().waitFor();
    if (!await create.isVisible()) await authenticate('login');
    await create.click();
    const field = edited.locator(sales ? '[name=customer]' : '[name=title]');
    await field.fill('example draft');
    if (sales) {
      await edited.locator('[data-action=add]').click();
      await edited.locator('[name=item]').nth(1).fill('Extra line');
    } else await edited.locator('[name=urgent]').check();
    const reload = idle.waitForEvent('load',{timeout:20000});
    state.apps[app].version = 'b'.repeat(40);
    fs.writeFileSync(control, JSON.stringify(state));
    await reload;
    assert.equal(fs.readFileSync('starts','utf8').trim().split('\n').length, 2);
    await authenticate('login');
    await field.waitFor();
    assert.equal(await field.inputValue(), 'example draft');
    if (sales) assert.equal(await edited.locator('[name=item]').nth(1).inputValue(), 'Extra line');
    else assert.ok(await edited.locator('[name=urgent]').isChecked());
    console.log('PASS', app, 'restored unsaved editor and reloaded idle tab without approval');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
