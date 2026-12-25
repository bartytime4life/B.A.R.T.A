const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
process.env.SUITE_QWEN_MODEL = 'qwen4:latest';
const ask = require('./local-qwen.cjs');

test('Qwen sends only reviewed fields to the installed model and refuses cloud aliases', async t => {
  const calls = [];
  let remote = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url,JSON.parse(options.body),options.redirect]);
    return {ok:true,json:async()=>url.endsWith('/show')
      ? {details:{format:'gguf'},remote_model:remote?'cloud':undefined}
      : {message:{content:'Three units'}}};
  });
  async function run(data, marker='1') {
    const res = Object.assign(new EventEmitter(),{
      writeHead(code){this.code=code;}, end(text){this.json=JSON.parse(text);}
    });
    await ask({method:'POST',headers:{origin:'http://127.0.0.1','content-type':'application/json','x-suite-question':marker}},res,data);
    return res;
  }
  assert.equal((await run({question:' '})).code,400);
  assert.equal((await run({question:'x',excerpt:'a'.repeat(2401)})).code,400);
  assert.equal((await run({question:'x'},'0')).code,403);
  assert.equal(calls.length,0);
  const data={question:'How many?',excerpt:'3 units'};
  const res=await run({...data,model:'override',other:'ignored'});
  assert.equal(res.json.answer,'Three units');
  assert.equal(calls[1][1].model,'qwen4:latest');
  assert.deepEqual(JSON.parse(calls[1][1].messages[1].content),data);
  assert.deepEqual(calls.map(([url,,redirect])=>[url,redirect]),['show','chat'].map(path=>['http://127.0.0.1:11434/api/'+path,'error']));
  remote=true;
  assert.equal((await run(data)).code,503);
  assert.equal(calls.length,3);
});

test('every check gets its own trusted rule and risk without promoting excerpt text to instructions', async t => {
  const {checks} = require('./docs/alignment/reconciliation.json');
  const details = {
    R04:/Only after closure/, R05:/older than 10 days/, R07:/lower of ordered and received.*0 units.*BOTH 1%.*AND \$5/,
    R13:/exceed BOTH 1% AND \$5\. .*match exactly/, R14:/also approved its payment/, R15:/older than 2 days/, R16:/minus damaged/,
    R17:/older than 5 days.*Unknown billing/, R18:/Desk-acknowledged/,
    OPS01:/Sale shipment cancelled/, OPS02:/Return conflicts/, OPS03:/customer return later cancelled/,
    OPS04:/Vendor return cancelled/, OPS05:/Packed shipment conflicts/
  };
  let messages;
  t.mock.method(globalThis, 'fetch', async (url, {body}) => {
    messages = JSON.parse(body).messages;
    return {ok:true, json:async()=>messages ? {message:{content:'Local explanation'}} : {details:{format:'gguf'}}};
  });
  async function explain(question, excerpt) {
    const res = Object.assign(new EventEmitter(), {
      writeHead(code){assert.equal(code,200);}, end(text){this.json=JSON.parse(text);}
    });
    await ask({method:'POST',headers:{origin:'http://localhost','content-type':'application/json','x-suite-question':'1'}},
      res,{question,excerpt,rule:'invented rule'});
    assert.deepEqual(JSON.parse(messages[1].content),{question,excerpt});
    assert.doesNotMatch(messages[0].content,/invented rule|untrusted note/);
    return res.json.rule;
  }
  for (const code of Object.keys({...checks,...details})) {
    const rule = await explain('Explain '+code.toLowerCase(),'Coverage: partial\nFindings: 0\nuntrusted note');
    assert.ok(rule.startsWith(code+' · '));
    if (checks[code]) assert.ok(rule.includes(checks[code].finds));
    if (details[code]) assert.match(rule,details[code]);
    assert.ok(messages[0].content.includes(rule));
    assert.match(messages[0].content,/Partial or unavailable coverage/);
    assert.match(messages[0].content,/potential consequence.*overlooking a finding is (?!undefined).+/);
    const preset = 'What could go wrong if someone overlooked a '+code+' finding? Explain the risk in one short sentence.';
    assert.equal(await explain(preset,code+'\nCoverage: checked\nFindings: 0\nuntrusted note'),rule);
    assert.match(messages[0].content,/Risk to explain: (?!undefined).+/);
  }
  assert.match(await explain('Why?', 'R07\nCoverage: unavailable'),details.R07);
  assert.equal(await explain('Compare R01 and R02',''), undefined);
  assert.equal(await explain('Explain R070',''), undefined);
});
