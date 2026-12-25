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
    if (['Compliance & Safety','Continuing Education & Training'].includes(app)) {
      const safety = app==='Compliance & Safety';
      async function login() {
        if (safety) {
          for (const field of await edited.locator('#gate input[type=password]').all()) await field.fill('Disposable example 123!');
          await edited.fill('#gate [name=login]','draftuser');
          await edited.click('#gate button');
          await edited.locator('#gate').waitFor({state:'hidden'});
          return;
        }
        await edited.fill('main input[name=login]','draftuser');
        await edited.fill('main input[type=password]','Disposable example 123!');
        await edited.click('main form button');
        await edited.locator('nav button').first().waitFor();
      }
      if (safety) await edited.locator('#gate button').waitFor();
      await login();
      if (safety) await edited.waitForFunction(()=>document.querySelector('#account').textContent==='draftuser');
      await edited.click(safety?'#add':'[data-action=person]');
      const selector=safety?'#new [name=title]':'dialog [name=name]';
      await edited.evaluate(()=>{window.reconnections=0; window.addEventListener('suite-reconnected',()=>window.reconnections++);});
      for (const [count,letter] of [[1,'b'],[2,'c']]) {
        const draft='Unposted entry '+letter;
        await edited.fill(selector,draft);
        state.apps[app].version=letter.repeat(40);
        fs.writeFileSync(control, JSON.stringify(state));
        if (safety) await edited.waitForFunction(n=>window.reconnections===n,count,{timeout:18000});
        else await login();
        await edited.waitForFunction(([s,v])=>document.querySelector(s)?.value===v,[selector,draft]);
      }
      const fields=safety?{owner:'Jo',area:'Dock',description:'Inspection',due:'2030-12-31'}:{role:'Technician'};
      for (const [key,value] of Object.entries(fields)) await edited.fill('dialog [name='+key+']',value);
      await edited.click('dialog form button.primary');
      if (safety) {
        // The restart ended the session. Signing in again keeps the open form.
        await edited.locator('#gate button').waitFor();
        await login();
        await edited.click('#new button.primary');
      }
      await edited.locator(safety?'dialog #dialogTitle':'main h1').filter({hasText:safety?'Unposted entry c':'People'}).waitFor();
      await edited.reload();
      await edited.locator('#drafts option').first().waitFor({state:'attached'});
      assert.equal(await edited.locator('#drafts option').count(),1);
      console.log('PASS',app,'two restarts and save');
      return;
    }
    if (app==='Maintenance') {
      async function login() {
        await edited.locator('input[name=user]').fill('draftuser');
        await edited.locator('input[type=password]').fill('Disposable example 123!');
        await edited.locator('form[data-action=login] button').click();
        await edited.locator('nav a').first().waitFor();
      }
      await login();
      await edited.locator('nav a[href="#assets"]').click();
      await edited.locator('summary').first().click();
      const field = edited.locator('[name=name]');
      for (const letter of ['b','c']) {
        const value = 'Press '+letter;
        await field.fill(value);
        state.apps[app].version = letter.repeat(40);
        fs.writeFileSync(control, JSON.stringify(state));
        await edited.locator('input[name=user]').waitFor({timeout:18000});
        await login();
        await edited.waitForFunction(v=>document.querySelector('[name=name]')?.value===v,value);
      }
      await edited.fill('[name=id]','HP-01');
      await edited.fill('[name=zone]','Forming');
      await edited.fill('[name=plan]','Test inspection');
      await edited.fill('[name=limit]','8');
      await edited.locator('form[data-action=asset] button').click();
      await edited.locator('a[href="#asset/HP-01"]').last().waitFor();
      await edited.reload();
      await edited.waitForSelector('#drafts option',{state:'attached'});
      assert.equal(await edited.locator('#drafts option').count(),1);
      console.log('PASS Maintenance two restarts, authenticated recovery and save');
      return;
    }
    if (app==='Payroll') {
      async function login() {
        await edited.fill('main input[name=login]','draftuser');
        await edited.fill('main input[type=password]','Disposable example 123!');
        await edited.click('main form button');
        await edited.locator('nav button').first().waitFor();
      }
      await login();
      for (const letter of ['b','c']) {
        await edited.click('nav button:has-text("People")');
        await edited.click('[data-action="form employee"]');
        await edited.fill('dialog [name=name]','Person '+letter);
        const before = fs.readFileSync('starts','utf8');
        state.apps[app].version = letter.repeat(40);
        fs.writeFileSync(control, JSON.stringify(state));
        await edited.waitForTimeout(5000);
        // Wages are never stored as drafts, so the open form holds up the restart.
        assert.equal(fs.readFileSync('starts','utf8'), before);
        await edited.click('dialog form button.primary');
        await edited.locator('dialog h2').filter({hasText:'Person '+letter}).waitFor();
        await edited.locator('main input[name=login]').waitFor({timeout:18000});
        await login();
      }
      console.log('PASS Payroll two restarts, each after its form was saved');
      return;
    }
    if (app==='Employee Portal') {
      await edited.fill('main [name=company]','Example company');
      await edited.fill('main [name=person]','Draft User');
      await edited.fill('main [name=login]','draftuser');
      await edited.fill('main [name=password]','Disposable example 123!');
      await edited.click('main button.main');
      for (const letter of ['b','c']) {
        await edited.locator('[data-do=me]').first().click();
        await edited.fill('dialog [name=askme]','Example '+letter);
        const before = fs.readFileSync('starts','utf8');
        state.apps[app].version = letter.repeat(40);
        fs.writeFileSync(control, JSON.stringify(state));
        await edited.waitForTimeout(5000);
        // The portal stores no drafts, so the open form holds up the restart.
        assert.equal(fs.readFileSync('starts','utf8'), before);
        await edited.click('dialog form button.main');
        await edited.locator('main.gate [name=login]').waitFor({timeout:18000});
        await edited.fill('main [name=login]','draftuser');
        await edited.fill('main [name=password]','Disposable example 123!');
        await edited.click('main button.main');
        await edited.locator('.rail').waitFor();
      }
      console.log('PASS Employee Portal two restarts, each after its form was saved');
      return;
    }
    if (app==='Product Support') {
      async function login() {
        await edited.fill('main input[name=login]','draftuser');
        await edited.fill('main input[type=password]','Disposable example 123!');
        await edited.click('main form button');
        await edited.locator('nav a').first().waitFor();
      }
      await login();
      for (const letter of ['b','c']) {
        await edited.click('nav a:has-text("Customers")');
        await edited.click('main [data-form=customer]');
        await edited.fill('dialog [name=name]','Person '+letter);
        const before = fs.readFileSync('starts','utf8');
        state.apps[app].version = letter.repeat(40);
        fs.writeFileSync(control, JSON.stringify(state));
        await edited.waitForTimeout(5000);
        // Unsaved customer details are never stored, so the open form holds up the restart.
        assert.equal(fs.readFileSync('starts','utf8'), before);
        await edited.click('dialog form button.primary');
        await edited.locator('main input[name=login]').waitFor({timeout:18000});
        await login();
        await edited.click('nav a:has-text("Customers")');
        await edited.locator('td').filter({hasText:'Person '+letter}).waitFor();
      }
      console.log('PASS Product Support two restarts, each after its form was saved');
      return;
    }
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
