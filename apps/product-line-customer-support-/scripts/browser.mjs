// Walks through the app in a real browser, on a desktop and at phone width.
// Needs Playwright: npm install --no-save playwright && npx playwright install chromium
// Add --pictures to redraw the pictures in docs/images.
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {serve} from '../server.mjs'
import {openStore} from '../lib/store.mjs'
import {seed,sampleSuite} from '../lib/demo.mjs'
import {addresses} from '../lib/apps.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')

// Stands in for Ollama, so that no model is needed. The server under test runs in this process.
let asked, ollama=true
const network=globalThis.fetch
globalThis.fetch=async(url,options)=>{
  if(!String(url).startsWith('http://127.0.0.1:11434/')) return network(url,options)
  if(!ollama) throw Error('refused')
  if(url.endsWith('tags')) return Response.json({models:[{name:'gpt-oss:20b'}]})
  if(url.endsWith('show')) return Response.json({details:{format:'gguf'}})
  asked=JSON.parse(options.body).messages[1].content
  return new Response('{"message":{"content":"Please send us <b>a photo</b> "}}\n{"message":{"content":"of the latch."}}\n{"done":true,"done_reason":"stop"}\n')
}

const problems=[], servers=[]
async function start(options,fill) {
  const store=openStore()
  // Fixed at a Wednesday morning, so the sample always looks the same here.
  if(fill) { store.clock=()=>new Date(2027,0,20,10,30); fill(store) }
  const server=serve(store,{...options,apps:addresses(),suite:fill?sampleSuite(store):undefined})
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  servers.push(server)
  return 'http://127.0.0.1:'+server.address().port
}
const browser=await chromium.launch()
async function open(url,options={}) {
  const page=await browser.newPage({viewport:{width:1360,height:900},...options})
  page.setDefaultTimeout(6000)
  page.on('pageerror',e=>problems.push(e.message))
  page.on('console',m=>{ if(m.type()==='error' && !m.location().url.includes('/api')) problems.push(m.text()) })
  await page.goto(url)
  return page
}
const heading=(page,text)=>page.waitForFunction(t=>document.querySelector('main h1')?.textContent.includes(t),text)
const notice=(page,text)=>page.waitForFunction(t=>document.querySelector('#notice').textContent.includes(t),text)
const go=async(page,hash)=>{ await page.evaluate(h=>{ location.hash=h },hash); await page.waitForTimeout(150) }
const submit=page=>page.click('dialog .primary')
try {
  if(process.argv.includes('--pictures')) {
    const url=await start({demo:true},seed)
    for(const [name,hash,viewport] of [['today','today',{width:1360,height:900}],['case','case/1008',{width:1360,height:980}],['product','product/1',{width:1360,height:900}],['phone','case/1011',{width:390,height:844}]]) {
      const page=await open(url+'/#'+hash,{viewport,deviceScaleFactor:2})
      await page.waitForSelector('main h1')
      await page.waitForTimeout(300)
      await page.screenshot({path:new URL('../docs/images/'+name+'.png',import.meta.url).pathname})
      await page.close()
    }
  }
  // The sample: a case from first message to solved.
  let url=await start({demo:true},seed), page=await open(url)
  await heading(page,'Today')
  assert.equal(await page.locator('.count').textContent(),'2')
  await page.waitForSelector('.line:has-text("Goods came back") >> text=Two racks')
  await page.click('text=I told them >> nth=0'); await notice(page,'Saved')
  await page.click('a.metric:has-text("Nobody has it")'); await heading(page,'Cases')
  assert.equal(await page.locator('tbody tr').count(),2)
  await page.click('main >> text=New case')
  await page.fill('[name=customer]','<img src=x onerror=alert(1)>'); await page.fill('[name=email]','new@example.com'); await page.fill('[name=serial]','r3-20458')
  await page.fill('[name=subject]','Latch will not move in the cold'); await page.fill('dialog [name=body]','The tilt latch sticks. <b>Help</b>'); await submit(page)
  await heading(page,'Latch will not move')
  assert.equal(await page.locator('main img, .talk b >> text=Help').count(),0)
  await page.waitForSelector('text=registered to Marcus Bell'); await page.waitForSelector('text=Covered to')
  await page.click('summary:has-text("Tilt latch")'); await page.click('text=This is it'); await notice(page,'Linked')
  await page.click('summary:has-text("free a tilt latch")'); await page.click('details[open]:has-text("grease, which") >> text=Put in reply')
  assert.match(await page.inputValue('.compose textarea'),/^Hi [\s\S]*dry lubricant[\s\S]*Prairie Rack Works support/)
  // A half-written reply is not lost by a wrong click.
  page.once('dialog',d=>d.dismiss()); await page.click('nav >> text=Products'); await page.waitForTimeout(200); await heading(page,'Latch will not move')
  assert.match(await page.inputValue('.compose textarea'),/lubricant/)
  await page.click('.compose .primary'); await notice(page,'Saved'); await page.waitForSelector('.talk .reply'); await page.waitForSelector('.sub >> text=Waiting for customer')
  await page.check('.seg [value=note]'); assert.equal(await page.locator('.compose [data-reply]:visible').count(),0)
  await page.fill('.compose textarea','Call them on Friday.'); await page.click('.compose .primary'); await page.waitForSelector('.talk .note')
  await page.click('header >> text=Solve'); await page.selectOption('[name=resolution]','duplicate'); assert.match(await page.textContent('[data-told]'),/note/)
  await page.selectOption('[name=resolution]','adjusted'); await page.fill('dialog [name=body]','Glad it works.'); await page.fill('[name=cost]','abc'); await submit(page)
  await page.waitForSelector('dialog [role=alert]:has-text("cost")'); await page.fill('[name=cost]','4.50'); await submit(page); await page.waitForSelector('.sub >> text=Solved'); await page.waitForSelector('text=$4.50')
  await page.click('text=Reopen'); await page.fill('[name=reason]','Stuck again'); await submit(page); await page.waitForSelector('.sub >> text=Needs us')

  // What the other apps know about the goods, and adding what they have.
  await go(page,'case/1008'); await page.waitForSelector('text=AV-6001 >> nth=0'); await page.waitForSelector('.panel:has-text("Order and delivery") >> text=1Z0000000000000015')
  await go(page,'case/1011'); await page.waitForSelector('text=Dana Whitlock'); assert.equal(await page.locator('text=Put in Workflow').count(),0)
  await go(page,'products'); await page.click('text=Choose'); await page.check('dialog .picks input'); await submit(page); await notice(page,'Added 1'); await page.waitForSelector('td:has-text("Roofline ski rack")')
  await go(page,'customers'); await page.click('text=Choose'); await submit(page); await notice(page,'Added 1'); await page.waitForSelector('td:has-text("Prairie Rose Rentals")'); assert.equal(await page.locator('text=New in your other apps').count(),0)
  await page.click('td a:has-text("Prairie Rose Rentals")'); await page.click('header >> text=New case'); await page.fill('[name=subject]','Which order?'); await page.fill('dialog [name=body]','It rattles.'); await submit(page); await heading(page,'Which order?')
  await page.click('.line:has-text("SO-2170") >> text=This one'); await notice(page,'Linked'); await page.click('text=Register a Haymaker'); assert.equal(await page.inputValue('[name=reference]'),'SO-2170'); assert.equal(await page.inputValue('[name=sold]'),'2027-01-16')
  await page.fill('dialog [name=serial]','H8-3412'); await submit(page); await notice(page,'Saved')
  await go(page,'settings'); await page.waitForSelector('.line:has-text("Shipping & Receiving") >> text=Connected'); await page.waitForSelector('a:has-text("B.A.R.T.A")')

  // The assistant reads the case, and its answer goes into the reply box for a person to check.
  await go(page,'case/1011'); ollama=false; await page.click('header >> text=Ask AI'); await page.waitForSelector('text=Ollama is not answering'); assert.ok(await page.isDisabled('#send'))
  ollama=true; await page.click('#again'); await page.waitForSelector('text=Ready. gpt-oss:20b'); assert.match(await page.inputValue('#facts'),/CS-1011[^]*Customer said/)
  await page.click('text=Draft a reply'); await page.click('#send'); await page.waitForSelector('article:has-text("a photo</b> of the latch.")'); assert.match(asked,/CS-1011[^]*QUESTION\nWrite a reply/)
  await page.click('#use'); assert.match(await page.inputValue('.compose textarea'),/^Hi Dana,\n\nPlease send us/)
  await page.fill('.compose textarea','')
  await go(page,'cases'); await page.click('header >> text=Ask AI'); assert.match(await page.inputValue('#facts'),/Open cases: \d/); await page.keyboard.press('Escape'); await page.waitForSelector('suite-assistant dialog',{state:'detached'})

  // A safety report can't be solved without its review, and gets no drafted reply.
  await go(page,'case/1010'); await page.click('header >> text=Ask AI'); assert.equal(await page.locator('text=Draft a reply').count(),0); await page.click('#close')
  await go(page,'case/1010'); await page.click('header >> text=Solve'); await page.fill('dialog [name=body]','Done'); await submit(page); await page.waitForSelector('dialog [role=alert]:has-text("safety")'); await page.click('dialog header button')
  await page.click('text=Record the review'); await page.fill('[name=decision]','Arm bolt was missing. Checking the batch.'); await submit(page); await page.waitForSelector('.box:has-text("Safety review")')

  // Fixing a known issue puts its customers on the list.
  await go(page,'product/1'); await page.click('.item summary:has-text("Tilt latch")'); await page.click('.item[open] >> text=Edit'); await page.selectOption('[name=status]','fixed'); await submit(page)
  await page.waitForSelector('dialog [role=alert]:has-text("Describe the fix")'); await page.fill('[name=fix]','New latch pin'); await submit(page); await notice(page,'Saved')
  await go(page,'today'); assert.ok(await page.locator('.panel:has-text("Tell these customers") .line').count()>=3)
  await go(page,'products'); await page.click('header >> text=Import'); await page.fill('[name=csv]','line,sku,name\nBags,BG-1,Pannier'); await submit(page); await notice(page,'Imported 1 line'); await page.waitForSelector('text=Pannier')
  await page.click('header >> text=Add product'); await page.fill('[name=name]','Mirror'); await page.fill('[name=sku]','hr-300'); await submit(page); await page.waitForSelector('dialog [role=alert]:has-text("already has that number")'); await page.fill('[name=sku]','MR-1'); await submit(page); await heading(page,'Mirror')
  await page.click('button:text-is("Register")'); await page.fill('[name=serial]','M1'); await page.fill('[name=customer]','Owen Tran'); await page.fill('[name=sold]','2027-01-05'); await submit(page); await page.waitForSelector('td:has-text("Jan 5, 2028")')
  await go(page,'answers'); await page.click('summary:has-text("wash")'); await page.click('.item[open] >> text=Approve'); await notice(page,'Approved')
  await go(page,'cases'); await page.fill('[name=q]','grinding'); await page.click('#search button'); await page.waitForSelector('text=Wheel bearing')
  const [file]=await Promise.all([page.waitForEvent('download'),page.click('header >> text=Download')]); assert.match(file.suggestedFilename(),/^cases-.*csv$/)
  await go(page,'customers'); await page.fill('[data-find]','tallgrass'); assert.equal(await page.locator('tbody tr:visible').count(),1)
  await go(page,'reports'); await page.selectOption('[data-period]','30'); await page.waitForTimeout(200); await heading(page,'Reports')
  await go(page,'settings'); await page.click('header >> text=Edit'); await page.fill('[name=closed]','2027-13-01'); await submit(page); await page.waitForSelector('dialog [role=alert]:has-text("closed days")'); await page.fill('[name=closed]','2027-07-05'); await submit(page); await page.waitForSelector('text=Jul 5, 2027')
  await go(page,'case/999999'); await page.waitForSelector('text=There is no case')

  // Every page fits a phone, and its controls have names.
  await page.setViewportSize({width:360,height:740})
  for(const h of ['today','cases','case/1008','case/1010','products','product/1','answers','customers','customer/2','reports','settings']) {
    await go(page,h); await page.waitForSelector('main h1')
    const w=await page.evaluate(()=>document.documentElement.scrollWidth); assert.ok(w<=360,h+' is '+w+' wide')
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('main input:not([type=hidden]),main select,main textarea')].filter(e=>!e.labels?.length).length),0,h+' has a field without a label')
  }
  await page.close()

  // A new installation: setup, a teammate, and a sign-in.
  url=await start({}); page=await open(url)
  await heading(page,'Set up'); await page.fill('[name=login]','olive'); await page.fill('[name=password]','correct horse battery'); await page.click('.primary'); await heading(page,'Today')
  await page.click('text=Open settings'); await page.fill('[name=name]','Test Shop'); await submit(page); await notice(page,'Saved')
  await go(page,'settings'); await page.click('text=Add person'); await page.fill('[name=login]','vic'); await page.fill('[name=password]','correct horse battery'); await page.selectOption('[name=role]','viewer'); await submit(page); await page.waitForSelector('td:has-text("vic")')
  await page.click('text=Sign out'); await heading(page,'Sign in'); await page.fill('[name=login]','vic'); await page.fill('[name=password]','correct horse battery'); await page.click('.primary'); await heading(page,'Today')
  for(const h of ['today','cases','products','answers','customers']) { await go(page,h); assert.equal(await page.locator('main [data-form]').count(),0,'a viewer sees no edit buttons on '+h) }
  console.log('Browser walk: ok')
} finally {
  await browser.close()
  for(const s of servers) { s.closeAllConnections(); s.close() }
}
assert.deepEqual(problems,[])
