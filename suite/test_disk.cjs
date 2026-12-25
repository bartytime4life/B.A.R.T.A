// Only launched by test_restarts.py in a disposable copy with an empty profile.
const [, , playwright, url, app] = process.argv;
const {chromium} = require(playwright);
const onlineLedger = process.argv[5] === 'src/online.py';
let company;
const assert = require('node:assert/strict');
const profile = require('node:path').resolve('chrome-test');
const fs = require('node:fs'), path = require('node:path');
const home = path.resolve('..','Central Storage Backups');
const local = path.join(home,'Drafts');
const offline = path.join(home,'offline.json');
const value = 'Draft ' + app;
const safety = app==='Compliance & Safety', training = app==='Continuing Education & Training';
const selector = {
  'Compliance & Safety':'#new [name=title]',
  'Continuing Education & Training':'dialog form[data-draft=person] [name=name]',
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
  if (onlineLedger) {
    await page.goto(url+'/login');
    company = await page.evaluate(async existing=>{
      async function post(route,data) {
        const reply = await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        if (!reply.ok) throw Error(route+' returned '+reply.status);
        return reply.json();
      }
      const actor={email:'draft@example.com',password:'Disposable example 123!'};
      if (existing) {
        await post('/auth/login',actor);
        return existing;
      }
      await post('/auth/signup',{...actor,name:'Draft tester'});
      return post('/companies',{name:'Draft company',kind:'sole',sells:'both'});
    },company);
    await page.goto(url+'/c/'+company+'/');
  } else await page.goto(url);
}
async function signIn(name='draftuser') {
  if (safety) {
    // The first person to open the register creates its owner account.
    await page.waitForFunction(()=>document.querySelector('#gate').open||document.querySelector('#account').textContent);
    if (await page.locator('#gate').isVisible()) {
      for (const field of await page.locator('#gate input[type=password]').all()) await field.fill('Disposable example 123!');
      await page.fill('#gate [name=login]',name);
      await page.click('#gate button');
      await page.waitForFunction(name=>document.querySelector('#account').textContent===name,name);
    }
    return;
  }
  if (training) {
    await page.locator('main input[name=login],nav button').first().waitFor();
    if (await page.locator('main input[name=login]').isVisible()) {
      await page.fill('main input[name=login]',name);
      await page.fill('main input[type=password]','Disposable example 123!');
      await page.click('main form button');
      await page.locator('nav button').first().waitFor();
    }
    return;
  }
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
  if (safety) {
    assert.ok(await page.locator('#repeat').isVisible());
    assert.equal(await page.inputValue('#repeat select'),'30');
  }
  if (app==='Sales') assert.equal(await page.locator('[name=item]').nth(1).inputValue(),'Second item');
  if (app==='Workflow') assert.ok(await page.locator('[name=urgent]').isChecked());
  if (app==='Accounting') assert.equal(await page.locator('#lines .line').count(),3);
}
(async()=>{
  try {
    await launch();
    await signIn();
    if (training) {
      await page.click('[data-action=account]');
      await page.click('[data-action=invite]');
      await page.fill('dialog [name=login]','seconduser');
      await page.fill('dialog [type=password]','Disposable example 123!');
      await page.selectOption('dialog [name=role]','member');
      await page.click('dialog form button.primary');
      await page.locator('dialog [data-action=invite]').waitFor();
      await page.click('dialog [data-action=close]');
      await page.click('[data-action=person]');
    }
    if (safety) {
      await page.click('#account');
      await page.getByText('Add someone',{exact:true}).click();
      const invite = page.locator('form[data-account=invite]');
      await invite.locator('[name=login]').fill('seconduser');
      await invite.locator('[type=password]').fill('Disposable example 123!');
      await invite.locator('button').click();
      await page.locator('dialog article').filter({hasText:'seconduser'}).waitFor();
      await page.click('#dismiss');
      await page.click('#add');
      await page.selectOption('#new [name=kind]','Inspection');
      await page.selectOption('#new [name=repeat]','30');
    }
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
    if (fs.existsSync(offline)) {
      assert.ok(fs.readdirSync(local).some(f=>f.endsWith('.json')), 'Missing local draft before Drive setup');
      fs.renameSync(offline,path.join(home,'draft-sync.json'));
    }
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
    if (training || safety || app==='Maintenance') {
      await launch(profile+'-other');
      await signIn('seconduser');
      await page.waitForTimeout(450);
      assert.equal(await page.locator('#drafts option').count(),1);
      await context.close();
    }
    // Every app must recover from Drive without either browser or host copies.
    fs.renameSync(local,local+'-saved');
    await launch(profile+'-fresh');
    await verify();
    if (training || safety) {
      await page.click(safety?'#dismiss':'dialog [data-action=close]');
      // Advance the register in another request before reopening this edit.
      assert.equal(await page.evaluate(async safety=>{
        const {version,today}=await (await fetch('/api')).json();
        const change=safety?{action:'create',kind:'Inspection',priority:'High',area:'Dock',
          owner:'Jo',title:'Other inspection',description:'Other',repeat:7,occurred:today,due:today}
          :{action:'person',name:'Other',role:'Tech',goal:2};
        return (await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...change,version})})).status;
      },safety),200);
      await page.reload();
      await signIn();
      await page.locator('#drafts textarea').waitFor();
      assert.ok((await page.locator('#drafts textarea').inputValue()).includes(value));
      assert.equal(await page.locator(selector).count(),0);
      page.once('dialog', d=>d.accept());
      await page.click('#drafts button');
      await page.reload();
      await signIn();
      await page.locator('#drafts option').first().waitFor({state:'attached'});
      assert.equal(await page.locator('#drafts option').count(),1);
      assert.equal(await page.locator(selector).count(),0);
    }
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
    console.log('PASS',onlineLedger?'Accounting online':app,'refresh, relaunch and recovery into a fresh Chrome profile');
  } catch (error) {
    console.log(app,await page.locator('body').innerText().then(t=>t.slice(0,260)).catch(()=>''),error.message);
    process.exitCode=1;
  } finally { await context?.close(); }
})();
