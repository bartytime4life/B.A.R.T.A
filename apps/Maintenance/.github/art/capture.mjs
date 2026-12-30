// Take the screenshots. Starts its own sample plant, so nothing real is touched.
//   node .github/art/capture.mjs     (needs Playwright with Chromium)
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {build} from '../../server.mjs';
import {images} from './kit.mjs';
import {repairs} from './story.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const server=build({},true);
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:1160,height:760},deviceScaleFactor:2});
const go=async hash=>{await page.goto(base+'#'+hash);await page.reload();await page.locator('h1').waitFor();};
const shot=async name=>{
  await page.evaluate(()=>scrollTo(0,0));
  const box=await page.locator('main').boundingBox();
  await page.screenshot({path:join(images,name+'.png'),fullPage:true,clip:{x:0,y:0,width:page.viewportSize().width,height:Math.ceil(box.y+box.height-34)}});
  console.log('Saved',name);
};
const saved=()=>page.getByText('Saved.',{exact:true}).waitFor();

await go('asset/CV-02');await shot('equipment');
await go('orders');await shot('work-orders');
for(const [i,r] of repairs.entries()) {
  await go('job/'+r.job);
  await page.selectOption('[data-action=issue] [name=part]',r.part);
  await page.click('[data-action=issue] button');await saved();
  for(const [key,value] of Object.entries({tech:r.tech,ref:r.ref,note:r.note,minutes:r.minutes,laborUsd:r.labor/100}))
    await page.fill(`[data-action=update] [name=${key}]`,String(value));
  await page.selectOption('[data-action=update] [name=status]','Complete');
  await page.evaluate(()=>{document.querySelector('[role=alert]').hidden=true;document.activeElement.blur();});
  if(!i) await shot('repair');
  await page.click('[data-action=update] button');await saved();
}
await go('parts');await shot('parts');
await page.click('[data-action=prepare] button');
await page.locator('text=Review stock').first().waitFor();
await page.evaluate(()=>{document.querySelector('[role=alert]').hidden=true;});
await shot('handoff');
await go('history');
await page.evaluate(()=>document.querySelector('main section:last-child').remove());
await shot('history');
await browser.close();
server.close();
