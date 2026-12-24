// Take the screenshots from the sample register, so nothing real is touched.
//   node .github/art/capture.mjs     (needs Playwright with Chromium)
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {serve} from '../../server.mjs'
import {images} from './kit.mjs'
import {sample} from './story.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
const store=sample(), server=serve(store,true)
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const browser=await chromium.launch()
const page=await browser.newPage({viewport:{width:1240,height:860},deviceScaleFactor:2})
await page.goto('http://127.0.0.1:'+server.address().port)
const go=name=>page.click(`nav [data-action="${name}"]`)
await page.locator('nav button').first().waitFor()
const save=async(name,target=page)=>{await target.screenshot({path:join(images,name+'.png')});console.log('Saved',name)}
// A dialog scrolls inside itself, so give the window enough height to show all of it.
const dialog=async(name,open)=>{
  await page.setViewportSize({width:1240,height:1500})
  await open()
  await page.evaluate(()=>{document.querySelector('dialog').style.maxHeight='none';document.activeElement.blur()})
  await save(name,page.locator('dialog'))
  await page.click('dialog [data-action=close]')
  await page.setViewportSize({width:1240,height:860})
}
await dialog('record',()=>page.click('main [data-action="record:1"]'))
await go('People')
await dialog('transcript',()=>page.click('main [data-action="profile:1"].outline'))
await go('Courses')
await dialog('class',async()=>{
  await page.click('main [data-action="roster:1"]')
  await page.click('dialog [data-action="class:1"]')
})
await page.setViewportSize({width:1240,height:1220})
await save('courses')
await browser.close()
server.close()
store.close()
