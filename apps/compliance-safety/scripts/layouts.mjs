// Walks the sample app in a real browser at three widths. Needs Playwright.
// node scripts/layouts.mjs            checks only
// node scripts/layouts.mjs --screens  also renews the pictures in docs
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {execSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {openStore} from '../store.mjs'
import {serve} from '../server.mjs'
import {seed} from '../demo.mjs'

let playwright
const require=createRequire(import.meta.url)
try {playwright=require('playwright')}
catch {playwright=require(execSync('npm root -g').toString().trim()+'/playwright')}
const screens=process.argv.includes('--screens')
const docs=name=>fileURLToPath(new URL('../docs/'+name,import.meta.url))
const browser=await playwright.chromium.launch()
try {
  for(const width of [390,820,1420]) {
    const store=openStore(':memory:')
    await seed(store)
    const server=serve(store,true)
    await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
    const page=await browser.newPage({viewport:{width,height:width===390?850:920}})
    page.setDefaultTimeout(5000)
    const problems=[]
    page.on('pageerror',e=>problems.push(e.message))
    page.on('console',m=>m.type()==='error'&&problems.push(m.text()))
    await page.goto('http://127.0.0.1:'+server.address().port)
    const fits=async where=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth)),width+' px overflows on '+where)
    const go=name=>page.click(`nav [data-page=${name}]`)
    const submit=action=>page.click(`dialog button[value=${action}]`)
    const shot=async name=>{
      if(process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/'+width+'-'+name+'.png'})
    }
    await page.locator('button.row').first().waitFor()
    if(screens&&width===390) await page.screenshot({path:docs('mobile.png')})
    if(screens&&width===1420) {
      await page.screenshot({path:docs('workspace.png')})
      await page.setViewportSize({width:1280,height:850})
      await page.screenshot({path:docs('register.png')})
      await page.setViewportSize({width,height:920})
    }
    for(const name of ['register','injuries','training','chemicals','log']) {
      await go(name)
      await fits(name)
      await shot(name)
      if(screens&&width===1420&&['injuries','training'].includes(name)) await page.screenshot({path:docs(name+'.png')})
    }
    // Report an incident, add a person, record the injury and settle the OSHA report.
    await go('training')
    await page.click('[data-form=person]')
    await page.fill('dialog [name=name]','Casey Walk')
    await page.fill('dialog [name=job]','Packer')
    await page.fill('dialog [name=department]','Warehouse')
    await fits('person form')
    await submit('person')
    await page.getByText('Casey Walk').waitFor()
    await page.locator('dialog:not(#gate)').waitFor({state:'hidden'})
    await go('injuries')
    await page.click('#add')
    assert.equal(await page.inputValue('#new [name=kind]'),'Incident')
    for(const [name,value] of Object.entries({title:'Fell from a step',area:'Dock',owner:'Sam Rivera',due:'2030-01-01',description:'Loose tread'}))
      await page.fill('#new [name='+name+']',value)
    await page.click('#new .primary')
    await page.click('dialog [data-form=case]')
    assert.ok(await page.locator('dialog [name=outcome]').isHidden())
    await page.selectOption('dialog [name=hurt]','yes')
    assert.ok(await page.locator('dialog [name=category]').isHidden())
    await page.selectOption('dialog [name=person]',{label:'Casey Walk'})
    await page.selectOption('dialog [name=work_related]','yes')
    await page.selectOption('dialog [name=new_case]','yes')
    await page.selectOption('dialog [name=outcome]','medical')
    await page.fill('dialog [name=log_text]','Sprained wrist from fall')
    await fits('injury form')
    await shot('case')
    await submit('case')
    await page.getByText('On the log').waitFor()
    await page.click('dialog [data-form=severe]')
    await page.selectOption('dialog [name=severe]','hospital')
    const now=await page.evaluate(()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16))
    await page.fill('dialog [name=happened]',now)
    await page.fill('dialog [name=learned]',now)
    await submit('severe')
    await page.getByText('Report to OSHA by').waitFor()
    await fits('incident record')
    await shot('incident')
    await page.click('dialog [data-form=told]')
    await page.fill('dialog [name=reported]',now)
    await page.fill('dialog [name=reference]','Area office')
    await submit('told')
    await page.getByText('Area office').first().waitFor()
    await page.click('dialog [data-source]')
    assert.equal(await page.inputValue('#new [name=kind]'),'Action')
    await page.click('#dismiss')
    await go('injuries')
    await page.locator('#page').getByText('Sprained wrist from fall').waitFor()
    const [file]=await Promise.all([page.waitForEvent('download'),page.click('#logCsv')])
    assert.match(file.suggestedFilename(),/^injury-log-\d{4}\.csv$/)
    // Training, then a chemical, with one refused save on the way.
    await go('training')
    await page.click('[data-form=certificate]')
    await page.fill('dialog [name=trainer]','Maya Chen')
    await submit('certificate')
    await page.getByText('Choose who was trained.').waitFor()
    await page.getByLabel('Casey Walk').check()
    await submit('certificate')
    await page.locator('dialog:not(#gate)').waitFor({state:'hidden'})
    await go('chemicals')
    await page.click('#page .link >> text=Citrus degreaser')
    await page.fill('dialog [name=sheet]','Binder 1, tab 3')
    await submit('chemical')
    await page.locator('dialog:not(#gate)').waitFor({state:'hidden'})
    assert.equal(await page.locator('#notices button').count(),0)
    await go('log')
    await page.locator('#events button',{hasText:'CHEM-0003'}).first().click()
    assert.equal(await page.textContent('h1'),'Chemicals')
    // The browser reports the one refused save. Nothing else may go wrong.
    assert.deepEqual(problems.filter(p=>!p.includes('400')),[])
    assert.equal(problems.length,1)
    await page.close()
    server.closeAllConnections()
    server.close()
    store.close()
    console.log(width+' px: every page and form works')
    await accounts(width)
  }
} finally {await browser.close()}

// Signs in to a register with records, as an owner and as someone without injury access.
async function accounts(width) {
  const store=openStore(':memory:'), password='correct horse battery'
  await seed(store)
  const server=serve(store,false)
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  const context=await browser.newContext({viewport:{width,height:width===390?850:920}}), page=await context.newPage()
  page.setDefaultTimeout(5000)
  const problems=[]
  page.on('pageerror',e=>problems.push(e.message))
  const fits=async where=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
    [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth)),width+' px overflows on '+where)
  const shot=async name=>{
    if(process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/'+width+'-'+name+'.png'})
  }
  const signIn=async(login,button)=>{
    await page.fill('#gate [name=login]',login)
    await page.fill('#gate [name=password]',password)
    if(button==='setup') await page.fill('#gate [name=again]',password)
    await page.click('#gate button[value='+button+']')
  }
  await page.goto('http://127.0.0.1:'+server.address().port)
  await page.locator('#gate').waitFor()
  assert.ok(await page.locator('main').isHidden())
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  assert.ok(await page.locator('#gate').isVisible())
  await fits('setup')
  await shot('setup')
  await signIn('pat','setup')
  await page.click('#account')
  await page.click('dialog summary:text("Add someone")')
  await page.fill('dialog [data-account=invite] [name=login]','sam')
  await page.fill('dialog [data-account=invite] [name=password]',password)
  await fits('account')
  await page.click('dialog [data-account=invite] button')
  await page.click('dialog summary:text("Change sam")')
  await fits('one account')
  await shot('account')
  await page.click('dialog [data-account=logout]')
  await page.locator('#gate button[value=login]').waitFor()
  await signIn('sam','login')
  await page.locator('button.row').first().waitFor()
  await fits('signed in')
  assert.ok(await page.locator('nav [data-page=injuries]').isHidden())
  await page.click('button.row[data-id=CS-0011]')
  await page.getByText('Only people an owner chose can see').waitFor()
  await shot('no-injury-access')
  // A session that ends while someone types must not cost them their words.
  await page.fill('dialog [name=note]','Guard measured')
  await context.clearCookies()
  await page.click('dialog button[value=note]')
  await page.locator('#gate').waitFor()
  await signIn('sam','login')
  await page.getByText('Signed in. Save again.').waitFor()
  assert.equal(await page.inputValue('dialog [name=note]'),'Guard measured')
  await page.click('dialog button[value=note]')
  await page.locator('dialog article',{hasText:'Guard measured'}).getByText('sam').waitFor()
  assert.deepEqual(problems,[])
  await context.close()
  server.closeAllConnections()
  server.close()
  store.close()
  console.log(width+' px: sign-in and accounts work')
}
