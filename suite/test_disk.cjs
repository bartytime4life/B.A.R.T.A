// Only launched by test_restarts.py in a disposable copy with an empty profile.
const [, , playwright, url, app] = process.argv;
const {chromium} = require(playwright);
const assert = require('node:assert/strict');
const profile = require('node:path').resolve('chrome-test');
const value = 'Draft ' + app;
const selector = {
  'Sales':'#quote [name=customer]', 'Workflow':'#create [name=title]',
  'Purchasing Manager':'dialog [name=project]', 'Shipping & Receiving':'input[type=search]',
  'Operations':'#query', 'Production-demand-desk':'input[aria-label="Business name"]',
  'Maintenance':'form[data-action=asset] input[name=name]',
  'Accounting':'#editor [name=description]'
}[app];
let context, page;
async function launch(folder=profile) {
  context = await chromium.launchPersistentContext(folder,{channel:'chrome',headless:true});
  page = context.pages()[0];
  page.setDefaultTimeout(5500);
  page.on('pageerror', e=>console.error(app,e.message));
  page.on('response', r=>{if(r.url().endsWith('/api/suite-drafts')&&!r.ok())console.error(app,'draft status',r.status())});
  await page.goto(url);
}
async function signIn(name='draftuser') {
  if (app==='Maintenance') {
    const user = page.locator('input[name=user]');
    await page.locator('input[name=user],nav a').first().waitFor();
    if (await user.isVisible()) {
      await user.fill(name);
      await page.locator('input[type=password]').fill('Disposable example 123!');
      await page.locator('form[data-action=login] button').click();
      await user.waitFor({state:'hidden'});
    }
    return;
  }
  const login = page.locator('input[name=login]');
  if (!['Sales','Workflow','Purchasing Manager','Shipping & Receiving'].includes(app)) return;
  await page.locator('input[name=login],'+selector+',#network,[data-action=new]').first().waitFor({state:'attached'});
  if (!await login.isVisible()) return;
  for (const name of ['name','company']) {
    const field = page.locator('input[name='+name+']');
    if (await field.isVisible()) await field.fill('Example');
  }
  await login.fill(name);
  await page.locator('input[type=password]').fill('Disposable example 123!');
  await page.locator('form button').first().click();
  await login.waitFor({state:'hidden'});
}
async function verify() {
  await signIn();
  await page.waitForFunction(([s,v])=>document.querySelector(s)?.value===v,[selector,value]);
  if (app==='Sales') assert.equal(await page.locator('[name=item]').nth(1).inputValue(),'Second item');
  if (app==='Workflow') assert.ok(await page.locator('[name=urgent]').isChecked());
  if (app==='Accounting') assert.equal(await page.locator('#lines .line').count(),3);
}
(async()=>{
  try {
    await launch();
    await signIn();
    if (app==='Maintenance') {
      await page.locator('nav a[href="#assets"]').click();
      await page.locator('summary').first().click();
    }
    if (app==='Sales') {
      await page.locator('[data-page=team]').click();
      await page.locator('[data-action=addMember]').click();
      await page.locator('#team input[name=login]').fill('seconduser');
      await page.locator('#team input[type=password]').fill('Disposable example 123!');
      await page.locator('#team select[name=role]').selectOption('manager');
      await page.locator('#team button.primary').click();
      await page.locator('#team').waitFor({state:'hidden'});
      await page.locator('[data-page=orders]').click();
    }
    if (['Sales','Workflow'].includes(app)) await page.locator('[data-action=new]').first().click();
    if (app==='Purchasing Manager') {
      await page.getByText('Purchase orders',{exact:true}).first().click();
      await page.getByText('New purchase order',{exact:true}).first().click();
    }
    if (app==='Accounting') {
      await page.locator('nav [data-page="1"]').click();
      await page.locator('#post').click();
      await page.locator('#add').click();
    }
    if (app==='Sales') {
      await page.locator('[data-action=add]').click();
      await page.locator('[name=item]').nth(1).fill('Second item');
    }
    if (app==='Workflow') await page.locator('[name=urgent]').check();
    await page.locator(selector).fill(value);
    await page.reload();
    await verify();
    await context.close();
    await launch();
    await verify();
    await context.close();
    if (app==='Sales') {
      await launch(profile+'-other');
      await signIn('seconduser');
      await page.locator('[data-action=new]').first().waitFor();
      await page.waitForTimeout(450);
      assert.equal(await page.locator(selector).count(),0,'Different account saw the first draft');
      await context.close();
    }
    if (app==='Maintenance') {
      await launch(profile+'-other');
      await signIn('seconduser');
      await page.waitForTimeout(450);
      assert.equal(await page.locator('#drafts option').count(),1);
      await context.close();
      // Remove the disposable host cache from discovery to force Drive recovery.
      const fs = require('node:fs'), path = require('node:path');
      const local = path.resolve('..','Central Storage Backups','Drafts');
      fs.renameSync(local,local+'-saved');
    }
    await launch(profile+'-fresh');
    await verify();
    if (app==='Maintenance') {
      const other = await context.newPage();
      await other.goto(url);
      await other.locator('#drafts option').first().waitFor({state:'attached'});
      assert.equal(await other.locator(selector).count(),0,'Second tab stole an active draft');
      await other.close();
      // A posted change advances the plant revision. Never refill a stale form silently.
      await page.locator('nav a[href="#parts"]').click();
      await page.locator('summary').first().click();
      const part=page.locator('form[data-action=part]');
      for (const [field,answer] of Object.entries({id:'BR1',name:'Bearing',qty:'5',min:'2',price:'200'})) {
        await part.locator('[name='+field+']').fill(answer);
      }
      await part.locator('button').click();
      await page.getByRole('heading',{name:'Bearing'}).waitFor();
      await page.locator('#drafts select').selectOption({index:1});
      assert.ok((await page.locator('#drafts textarea').inputValue()).includes(value));
      assert.equal(await page.locator(selector).count(),0);
      page.once('dialog', dialog=>dialog.accept());
      await page.locator('#drafts button').click();
      await page.reload();
      await page.locator('#drafts option').first().waitFor({state:'attached'});
      assert.equal(await page.locator('#drafts option').count(),1,'Discarded draft returned');
    }
    if (app === 'Sales' || app === 'Workflow') {
      // Same account in a second tab must not steal an active editor.
      const other = await context.newPage();
      await other.goto(url);
      await other.locator('[data-action=new]').first().waitFor({timeout:5000});
      await other.waitForTimeout(350);
      assert.equal(await other.locator(selector).count(),0,'Second tab stole a draft');
      await other.close();
      page.once('dialog', dialog => dialog.accept());
      await page.locator('#drawer [data-action=close]').first().click();
      await page.locator('#drawer').waitFor({state:'hidden'});
      await page.reload();
      await page.locator('[data-action=new]').first().waitFor();
      await page.waitForTimeout(350);
      assert.equal(await page.locator(selector).count(),0,'Discarded draft came back');
    }
    if (app==='Accounting') {
      await page.locator('#close').click();
      await page.locator('nav [data-page="7"]').click();
      await page.locator('#newDoc').click();
      await page.locator('#billForm [name=party]').fill('Sample Customer');
      await page.locator('#addItem').click();
      await page.reload();
      await page.waitForFunction(()=>document.querySelector('#billForm [name=party]')?.value==='Sample Customer');
      assert.equal(await page.locator('.docItem').count(),2);
    }
    console.log('PASS',app,'refresh, relaunch and recovery into a fresh Chrome profile');
  } catch (error) {
    console.log(app,await page.locator('body').innerText().then(t=>t.slice(0,260)).catch(()=>''),error.message);
    process.exitCode=1;
  } finally { await context?.close(); }
})();
