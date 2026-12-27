// Takes the pictures in the guides and prints docs/brief.pdf, all from the sample.
// Needs Playwright: npm install --no-save playwright && npx playwright install chromium
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {openStore} from '../lib/store.mjs'
import {seed} from '../lib/demo.mjs'
import {serve} from '../server.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')

const store=openStore(':memory:',{today:()=>'2026-12-18'})
seed(store)
const server=serve(store,true)
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const url='http://127.0.0.1:'+server.address().port, browser=await chromium.launch()
const docs=name=>fileURLToPath(new URL('../docs/'+name,import.meta.url))
const open=async(width,height,scale=1)=>{
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:scale})
  await page.goto(url)
  await page.waitForSelector('main table')
  return page
}
const page=await open(1420,920)
await page.screenshot({path:docs('images/overview.png')})
await page.click('main [data-action="open 4"]')
await page.waitForSelector('.steps')
await page.screenshot({path:docs('workspace.png')})
await page.screenshot({path:docs('images/payroll.png')})
const desk=await page.screenshot()
await page.click('main [data-action="stub 4 1"]')
await page.locator('dialog').screenshot({path:docs('images/pay-stub.png')})
const phone=await open(390,844,2)
await phone.click('main [data-action="open 4"]')
await phone.waitForSelector('.steps')
const small=await phone.screenshot()
const picture=(png,alt)=>`<img alt="${alt}" src="data:image/png;base64,${png.toString('base64')}">`
const step=(name,text)=>`<div><h2>${name}</h2><p>${text}</p></div>`
// A new page, because Payroll's own page refuses inline styles.
const sheet=await browser.newPage()
await sheet.setContent(`<!doctype html><html lang="en"><title>Payroll · Customer brief</title><style>
*{box-sizing:border-box}body{margin:0;color:#103c34;font:13.5px/1.5 "Segoe UI","Noto Sans",system-ui,sans-serif}
header,footer{display:flex;justify-content:space-between;align-items:center;padding-bottom:12px;border-bottom:1.5px solid #10674f;font-weight:700;font-size:16px}
small{font-size:10px;letter-spacing:1.6px;text-transform:uppercase;color:#10674f}
h1{font-size:32px;letter-spacing:-1px;line-height:1.15;margin:18px 0 6px}h2{font-size:14.5px;margin:0 0 6px}p{margin:0}.lead{font-size:15px}
.shots{display:flex;gap:12px;justify-content:center;background:#e3f4e4;border-radius:12px;padding:14px;margin:18px 0}.shots img{height:290px;border-radius:6px;border:1px solid #c9dfd2}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.steps div{border-top:2px solid #10674f;padding-top:10px}
.try{background:#e3f4e4;border-radius:12px;padding:14px 16px;margin:20px 0 14px}
footer{border:0;border-top:1px solid #b9cdc6;padding:12px 0 0;margin-top:14px;font-weight:400;font-size:12px}a{color:#10674f;font-weight:700}
</style><header>Payroll <small>Business Suite &nbsp;/&nbsp; Pay day</small></header>
<h1>Who may approve Friday’s payroll?</h1><p class="lead">Jordan entered the hours and a raise for Theo Grant. Payroll works out the pay and the federal taxes, shows Morgan what changed, and refuses Jordan’s own approval.</p>
<div class="shots">${picture(desk,'A payroll waiting for approval')}${picture(small,'The same payroll on a phone')}</div>
<div class="steps">${step('1. Bring in the hours','Import approved time sheets from Employee Portal or a time clock. Hours over 40 in a week become overtime.')}${step('2. Check what changed','Each raise, new person and changed deduction is listed with who entered it. Someone else approves.')}${step('3. Pay and post','Pay people through your bank or your payroll service. Ledger fills in the journal entry from one file.')}</div>
<div class="try"><h2>Try it with your team</h2><p>Open the sample. Ask one person to change a pay rate and submit the payroll, and another to say what is different before approving it.</p></div>
<p>Version 0.1. Federal tables for 2026 and 2027. It moves no money, files no tax forms and holds no state tax tables. Run it beside your current payroll for at least two paydays.</p>
<footer><span>Fictional demo data · Desktop and phone layouts</span><a href="https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Payroll/docs/user-guide.md">Open the user guide →</a></footer></html>`)
await sheet.pdf({path:docs('brief.pdf'),format:'Letter',printBackground:true,margin:{top:'0.45in',bottom:'0.45in',left:'0.45in',right:'0.45in'}})
await browser.close()
server.closeAllConnections()
server.close()
store.close()
