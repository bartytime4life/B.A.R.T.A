// Take the screenshots from the sample register, so nothing real is touched.
//   node .github/art/capture.mjs     (needs Playwright with Chromium)
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {serve} from '../../server.mjs'
import {images} from './kit.mjs'
import {sample} from './story.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
const store=await sample(), server=serve(store,true)
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const browser=await chromium.launch()
const page=await browser.newPage({viewport:{width:1240,height:860},deviceScaleFactor:2})
page.setDefaultTimeout(8000)
await page.goto('http://127.0.0.1:'+server.address().port)
await page.locator('button.row').first().waitFor()
const save=async(name,target=page)=>{await target.screenshot({path:join(images,name+'.png')});console.log('Saved',name)}
// A dialog scrolls inside itself, so give the window enough height to show all of it.
const dialog=async(name,open)=>{
  await page.setViewportSize({width:1240,height:2400})
  await open()
  await page.evaluate(()=>{document.querySelector('dialog').style.maxHeight='none';document.activeElement.blur()})
  await save(name,page.locator('dialog:not(#gate)'))
  await page.click('#dismiss')
  await page.setViewportSize({width:1240,height:860})
}
await dialog('record',()=>page.click('button.row[data-id=CS-0002]'))
await page.click('nav [data-page=injuries]')
await dialog('injury',()=>page.click('#page [data-id=CS-0011]'))
await page.click('nav [data-page=chemicals]')
await page.setViewportSize({width:1240,height:560})
await save('chemicals')
await browser.close()
server.close()
store.close()
