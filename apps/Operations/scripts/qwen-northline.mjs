import {serverFor} from '../server.mjs';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const report = JSON.parse(readFileSync(process.argv[2], 'utf8'));
assert.equal(report.site.site, 'northline-test');
assert.equal(report.sourceReview, true);
const codes = (prefix, count) => Array.from({length:count}, (_,i)=>prefix+String(i+1).padStart(2,'0'));
assert.deepEqual(report.checks.map(c=>c.code).sort(), [...codes('R',18), ...codes('OPS',5)].sort());
assert.ok(report.checks.every(c=>c.state==='checked'));
assert.equal(report.findings.length, 0);
const browser = await chromium.launch({channel:'chrome'});
const server = serverFor(()=>report).listen(0,'127.0.0.1');
try {
  await once(server,'listening');
  const page = await browser.newPage();
  const origin = 'http://127.0.0.1:'+server.address().port;
  await page.route('**/*', route => route.request().url().startsWith(origin+'/') ? route.continue() : route.abort());
  await page.goto(origin+'/#checks');
  const assistant = page.locator('suite-qwen');
  for (const [index,c] of report.checks.entries()) {
    const row = page.locator('[data-act="check"][data-id="'+index+'"]');
    if (!(await row.count())) await page.locator('[data-act="next"]:enabled').click();
    await row.click();
    await page.locator('#drawer [data-ask-qwen]').click();
    assert.equal(await assistant.locator('#excerpt').inputValue(), c.code+'\nCoverage: checked\nFindings: 0\n'+c.note);
    const pending = page.waitForResponse(origin+'/api/qwen',{timeout:190000});
    await assistant.locator('#send').click();
    const response = await pending;
    const result = await response.json();
    assert.equal(response.status(), 200, result.error);
    assert.equal(result.truncated, false);
    assert.ok(result.answer.trim());
    await assistant.locator('article').waitFor();
    assert.ok(result.rule.startsWith(c.code+' · '));
    assert.equal(await assistant.locator('article').textContent(), 'Operations rule\n'+result.rule+'\n\nQwen\n'+result.answer);
    console.log(c.code, result.model, result.answer.replace(/\s+/g,' '));
    await assistant.locator('#close').click();
    await page.locator('#drawer [data-act="close"]').click();
  }
} finally {
  await browser.close();
  server.close();
}
