import { chromium } from 'playwright';
import { copyFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import './guide-art.mjs';

for (const [source, name] of Object.entries({
  '1024-overview':'overview','1440-history':'history','1440-checks-&-feeds':'coverage',
  '390-finding':'finding','390-outbound-detail':'sale','390-customer-return':'return'
})) copyFileSync('dist/layouts/'+source+'.png','docs/images/'+name+'.png');

const browser=await chromium.launch({channel:'chrome'});
try {
  const page=await browser.newPage();
  await page.emulateMedia({media:'print'});
  await page.goto(new URL('../docs/brief.html', import.meta.url).href);
  assert.equal(await page.locator('article').count(),2);
  assert(await page.evaluate(()=>Array.from(document.images).every(img=>img.naturalWidth>0)));
  assert(await page.evaluate(()=>Array.from(document.querySelectorAll('footer')).every(f=>
    f.getBoundingClientRect().top>f.previousElementSibling.getBoundingClientRect().bottom)));
  await page.pdf({path:'docs/Operations-brief.pdf',preferCSSPageSize:true,printBackground:true,tagged:true});
} finally {await browser.close();}
