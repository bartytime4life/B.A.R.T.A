// Exercise view generation and event handlers without a browser or network.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { buildReport } from '../src/report.mjs';
import { demoSnapshot } from '../src/demo.mjs';

const source = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
function screen(data = buildReport(demoSnapshot(),{demo:true})) {
  const elements = {}, listeners = {}, downloads = [];
  function el(id) {
    return elements[id] ??= {
      innerHTML:'', textContent:'', open:false,
      addEventListener(name,fn){listeners[name]=fn;},
      querySelector(){return {focus(){}};},
      showModal(){this.open=true;},
      close(){this.open=false;listeners.close();},
      scrollIntoView(){}
    };
  }
  const location={hash:''};
  const doc=el('document');
  doc.querySelectorAll=()=>[];
  doc.getElementById=el;
  doc.createElement=()=>({click(){}});
  const draftOwners=[];
  const window={operationsDemo:data,addEventListener:doc.addEventListener,scrollTo(){},
    suiteDrafts:{start(owner){draftOwners.push([...owner]);},discard(){}}};
  const URL={createObjectURL(blob){downloads.push(blob);return 'blob:demo';},revokeObjectURL(){}};
  const history={pushState(_s,_t,hash){location.hash=hash;}};
  runInNewContext(source,{document:doc,location,window,history,URL,Blob,setTimeout(){}});
  return {
    data,downloads,el,draftOwners,
    help(){listeners.click({target:{closest:s=>s==='#help'}});return el('drawer').innerHTML;},
    route(name){location.hash='#'+name;listeners.hashchange();},
    click(act,id=''){listeners.click({target:{closest:s=>s==='[data-act]'?{dataset:{act,id}}:null}});},
    input(id,value){listeners[id==='query'?'input':'change']({target:{id,value}});}
  };
}

test('draft storage uses the report site identifier even when operator status is identical',()=>{
  const report=buildReport(demoSnapshot());
  for (const site of ['north','south']) {
    const {draftOwners}=screen({...report,site:{...report.site,site}});
    assert.deepEqual(draftOwners,[['Operations',report.soleOperator,site]]);
  }
});

test('help distinguishes sample instructions from a live site with missing evidence',()=>{
  const sample=screen().help();
  assert.match(sample,/Try the sample order/);
  assert.match(sample,/4 of 4 feeds verified/);
  // The offline sample is one file and has no /help address to open.
  assert.match(sample,/href="https:\/\/github\.com\/bartytime4life\/B\.A\.R\.T\.A\/tree\/main\/apps\/Operations\/docs#readme"/);
  assert.doesNotMatch(sample,/href="\/help"/);
  const snap=demoSnapshot();
  snap.site.name='<Example>';
  Object.assign(snap.feeds.ledger,{state:'missing',types:[],records:0});
  const live=screen(buildReport(snap,{demo:false})).help();
  assert.match(live,/&lt;Example&gt;/);
  assert.match(live,/3 of 4 feeds verified/);
  assert.match(live,/Start a shift review/);
  assert.doesNotMatch(live,/PO-4002|Try the sample order|<Example>/);
});

test('queue filters, finding, linked order and record revision navigation',()=>{
  const {data,el,input,click}=screen();
  assert.match(el('page').innerHTML,/Shift overview/);
  assert.match(el('page').innerHTML,/\$4,278\.00/);
  input('filter','high');
  input('role','payables_clerk');
  assert.match(el('list').innerHTML,/three-way review/);
  assert.doesNotMatch(el('list').innerHTML,/Release date/);
  input('query','missing_id');
  assert.match(el('list').innerHTML,/No matches/);
  click('clear');
  click('finding',data.findings.findIndex(f=>f.code==='R07'));
  const drawer=el('drawer');
  assert.match(drawer.innerHTML,/\$98\.00/);
  click('order',data.orders.findIndex(l=>l.po==='PO-4002'));
  assert.match(drawer.innerHTML,/MR-1002/);
  click('record',data.records.findIndex(r=>r.id==='MR-1002'));
  assert.match(drawer.innerHTML,/Revision 2/);
  assert.match(drawer.innerHTML,/Revision 1/);
  click('back');
  assert.match(drawer.innerHTML,/Follow the order/);
});

test('filter orders by linked ID, paginate records and inspect coverage',()=>{
  const {el,input,click,route}=screen();
  route('orders');
  input('query','VI-7002');
  assert.match(el('list').innerHTML,/PO-4002/);
  assert.doesNotMatch(el('list').innerHTML,/PO-4001/);
  route('records');
  click('next');
  assert.match(el('list').innerHTML,/16–30/);
  input('role','ledger');
  assert.match(el('list').innerHTML,/VI-7002/);
  assert.doesNotMatch(el('list').innerHTML,/GR-6002/);
  route('checks');
  input('filter','unavailable');
  assert.match(el('list').innerHTML,/R14/);
  assert.doesNotMatch(el('list').innerHTML,/R11/);
  click('feed','shipping');
  assert.match(el('drawer').innerHTML,/outbox\/shipping\/manifest\.json/);
  click('browse','arrival');
  assert.match(el('list').innerHTML,/AV-5003/);
});

test('all drawers render and exported evidence is scoped to the right view',async()=>{
  const {data,el,click,input,downloads}=screen();
  for (const kind of ['record','finding','check','order']) {
    for (const i of data[kind+'s'].keys()) {
      click(kind,i);
      assert.ok(el('drawer').open);
      click('close');
    }
  }
  for(const id of ['needs','orders','balance','dock']) click('metric',id);
  click('clear');
  click('export');
  click('json');
  const result=JSON.parse(await downloads[0].text());
  assert.equal(result.records,undefined);
  assert.equal(result.dispatch,undefined);
  assert.equal(result.returns,undefined);
  assert.equal(result.sales,undefined);
  assert.equal(result.findings.length,6);
  assert.equal(result.digest,data.digest);
  input('query','PO-4002');
  click('csv');
  assert.match(await downloads[1].text(),/Sample/);
});

test('queue CSV respects filters and neutralizes spreadsheet formulas',async()=>{
  const {data,input,click,downloads}=screen();
  data.findings[0].title=' =example';
  input('query',' =example');
  click('csv');
  const csv=await downloads[0].text();
  assert.equal(csv.trim().split('\r\n').length,2);
  assert.match(csv,/"' =example"/);
  assert.doesNotMatch(csv,/three-way review/);
});

test('display values are text, and a site without sources never claims that all checks passed',()=>{
  const snap=demoSnapshot();
  snap.site.name='<unsafe title>';
  snap.events=[];
  for(const f of Object.values(snap.feeds)) Object.assign(f,{types:[],state:'missing',records:0});
  const {el,click}=screen(buildReport(snap,{demo:true}));
  assert.match(el('page').innerHTML,/&lt;unsafe title&gt;/);
  assert.doesNotMatch(el('page').innerHTML,/<unsafe title>/);
  assert.match(el('page').innerHTML,/Limited coverage/);
  assert.match(el('list').innerHTML,/available evidence/);
  click('metric','balance');
  assert.match(el('page').innerHTML,/All checks/);
});

test('outbound view links departures to a sale and excludes the forecast',()=>{
  const {el,route,click,data,input}=screen();
  route('dispatch');
  assert.match(el('list').innerHTML,/DS-2002/);
  assert.doesNotMatch(el('list').innerHTML,/DS-2005/);
  input('query','SH-8001');
  assert.match(el('list').innerHTML,/6 shipped units already counted/);
  assert.doesNotMatch(el('list').innerHTML,/DS-2003/);
  click('sale',data.dispatch.findIndex(row=>row.id==='DS-2002'));
  assert.match(el('drawer').innerHTML,/SH-8001/);
  assert.match(el('drawer').innerHTML,/Remaining<\/small><b>18/);
});

test('a cancelled departure stays searchable with its review and filtered queue total',()=>{
  const {data,el,input,click,route}=screen();
  input('query','SH-8004');
  assert.equal(el('queueCount').textContent,'1 of 6');
  input('query','absent');
  assert.equal(el('queueCount').textContent,'0 of 6');
  route('dispatch');
  input('query','SH-8004');
  assert.match(el('list').innerHTML,/DS-2003/);
  click('sale',data.dispatch.findIndex(r=>r.id==='DS-2003'));
  assert.match(el('drawer').innerHTML,/Check billing for a cancelled shipment/);
  assert.match(el('drawer').innerHTML,/Remaining<\/small><b>8/);
  assert.match(el('drawer').innerHTML,/SH-8004/);
});

test('return filters and both source paths work from the offline demo',()=>{
  const {el,route,input,click,data}=screen();
  route('returns');
  input('filter','pending');
  assert.match(el('list').innerHTML,/AV-5011/);
  assert.doesNotMatch(el('list').innerHTML,/AV-5010/);
  input('filter','vendor');
  input('query','PO-4001');
  assert.match(el('list').innerHTML,/SH-8006/);
  click('returned',data.returns.findIndex(x=>x.id==='SH-8006'));
  assert.match(el('drawer').innerHTML,/Linked order lines/);
  click('returned',data.returns.findIndex(x=>x.id==='AV-5010'));
  assert.match(el('drawer').innerHTML,/Undamaged<\/dt><dd>1/);
  assert.match(el('drawer').innerHTML,/DS-2004/);
  assert.match(el('drawer').innerHTML,/SH-8005/);
});

test('a Sales order number finds its lines, orders and findings and opens the full trace',()=>{
  const {data,el,input,click,route}=screen();
  input('query','so-1002');
  assert.match(el('list').innerHTML,/three-way review/);
  route('dispatch');
  input('query','SO-1002');
  assert.match(el('list').innerHTML,/DS-2002/);
  assert.match(el('list').innerHTML,/DS-2003/);
  assert.doesNotMatch(el('list').innerHTML,/DS-2004/);
  route('orders');
  input('query','SO-1002');
  assert.match(el('list').innerHTML,/PO-4002/);
  assert.doesNotMatch(el('list').innerHTML,/PO-4001/);
  click('order',data.orders.findIndex(l=>l.po==='PO-4002'));
  assert.match(el('drawer').innerHTML,/data-act="booking"[^>]*>SO-1002/);
  click('booking',data.sales.findIndex(o=>o.id==='SO-1002'));
  for(const text of ['DS-2002','DS-2003','PO-4002','VI-7002','three-way review']) assert.ok(el('drawer').innerHTML.includes(text),text);
  click('back');
  assert.match(el('drawer').innerHTML,/Follow the order/);
});

test('stock and pickup reminders remain reachable from a changed order and sale',()=>{
  const {data,el,route,click,input}=screen(buildReport(demoSnapshot({followUp:true}),{demo:true}));
  const drawer=el('drawer');
  route('orders');
  input('query','SH-8006');
  assert.match(el('list').innerHTML,/PO-4001/);
  click('order',data.orders.findIndex(o=>o.po==='PO-4001'));
  assert.match(drawer.innerHTML,/Check stock for a cancelled vendor return/);
  click('finding',data.findings.findIndex(f=>f.code==='OPS04'));
  assert.match(drawer.innerHTML,/Stock and credit reversals are unconfirmed/);
  assert.match(drawer.innerHTML,/Linked order lines/);
  route('dispatch');
  assert.match(el('page').innerHTML,/planning estimate/);
  click('sale',data.dispatch.findIndex(r=>r.id==='DS-2002'));
  assert.match(drawer.innerHTML,/Remaining<\/small><b>—/);
  assert.match(drawer.innerHTML,/Review packed goods before pickup/);
  click('finding',data.findings.findIndex(f=>f.code==='OPS05'));
  assert.match(drawer.innerHTML,/exceeds current demand by 1/);
  assert.match(drawer.innerHTML,/SH-8003/);
});

test('a bill opens its payment and the payment opens its bill',()=>{
  const {data,el,click}=screen();
  const index=id=>data.records.findIndex(r=>r.id===id);
  click('record',index('VI-7001'));
  assert.match(el('drawer').innerHTML,new RegExp(`data-id="${index('PAY-0001')}">PAY-0001`));
  click('record',index('PAY-0001'));
  assert.match(el('drawer').innerHTML,new RegExp(`data-id="${index('VI-7001')}">VI-7001`));
  assert.match(el('drawer').innerHTML,/\$672\.00/);
});

test('find a void payment in Orders and navigate between the payment, vendor bill and its reissue',()=>{
  const {data,el,route,input,click}=screen();
  const drawer=el('drawer');
  const record=id=>click('record',data.records.findIndex(r=>r.id===id));
  route('orders');
  input('query','PAY-9001');
  assert.match(el('list').innerHTML,/PO-4001/);
  assert.doesNotMatch(el('list').innerHTML,/PO-4006/);
  click('order',data.orders.findIndex(l=>l.po==='PO-4001'));
  assert.match(drawer.innerHTML,/PAY-9001.*?Vendor payment · \$672\.00.*?Void/s);
  record('PAY-9001');
  assert.match(drawer.innerHTML,/Vendor bill.*?VI-7001.*?PO-4001.*?Revision 2 · Void.*?Revision 1 · Recorded/s);
  record('VI-7001');
  assert.match(drawer.innerHTML,/Vendor payments/);
  for(const id of ['PAY-9001','PAY-0001']) assert.ok(drawer.innerHTML.includes(id));
  assert.doesNotMatch(drawer.innerHTML,/PAY-0002/);
  record('PAY-0001');
  click('back');
  assert.match(drawer.innerHTML,/Vendor payments/);
  record('VI-7002');
  assert.match(drawer.innerHTML,/No payment records published/);
});
