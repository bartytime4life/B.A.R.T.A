import test from 'node:test'
import assert from 'node:assert/strict'
import {openStore} from '../lib/store.mjs'
import {seed,sampleSuite} from '../lib/demo.mjs'
import {behind} from '../lib/feeds.mjs'
import {serve} from '../server.mjs'
import {caseFacts,listFacts} from '../public/facts.js'

function sample(t) {
  const store=openStore()
  store.clock=()=>new Date(2027,0,20,10,30)
  seed(store)
  t.after(()=>store.close())
  return {store,data:store.read()}
}
const base=(data,more)=>({id:1001,customerName:'Kim',customer:1,subject:'Zipper',kind:'question',status:'open',product:data.products[0].id,entries:[],opened:data.now,...more})

test('every sample case gives facts without contact details or private notes',t=>{
  const {store,data}=sample(t)
  const suite=sampleSuite(store)()
  let notes=0, orders=0, shipped=0
  for(const {id} of data.cases) {
    const one=store.oneCase(id), c={...one,suite:behind(suite,one)}, text=caseFacts(c,data), k=data.customers.find(k=>k.id===c.customer)
    assert.ok(text.includes('CS-'+id) && text.length<=12000)
    assert.doesNotMatch(text,/undefined|null|Invalid/)
    orders+=/^Order \S+: \d+ x .+, due /m.test(text)
    shipped+=/^Shipment \S+: \d+ x /m.test(text)
    for(const secret of [k.email,k.phone]) if(secret) assert.ok(!text.includes(secret))
    for(const e of c.entries.filter(e=>e.kind==='note')) { notes++; assert.ok(!text.includes(e.body)) }
  }
  assert.ok(notes)
  assert.ok(orders && shipped)
})
test('drafts, guesses, other people’s orders and open safety reports are marked or left out',t=>{
  const {data}=sample(t), product=data.products[0].id
  data.answers=[{id:1,product,title:'Zipper care',body:'Wax the zipper',status:'approved'},{id:2,product,title:'Zipper secret',body:'Unchecked zipper idea',status:'draft'}]
  data.issues=[{id:5,product,title:'Zipper splits',symptom:'The zipper opens.',status:'open',severity:'major'}]
  const c=base(data,{safety:1,suite:{orders:[],shipments:[{id:'SH-9',customer:'Somebody Else',status:'shipped',lines:[]}],returns:[]}})
  let text=caseFacts(c,data)
  assert.match(text,/Approved answer, Zipper care: Wax/)
  assert.match(text,/Possible known issue, NOT confirmed/)
  assert.match(text,/Safety report: NOT reviewed/)
  assert.doesNotMatch(text,/Unchecked|SH-9/)
  text=caseFacts({...c,issue:5,decision:'Stop using it.'},data)
  assert.match(text,/Known issue on this case: Zipper splits/)
  assert.match(text,/Decision: Stop using it/)
})
test('a long case keeps its newest messages, and a long list its most urgent cases',t=>{
  const {data}=sample(t)
  const text=caseFacts(base(data,{entries:Array.from({length:40},(_,i)=>({kind:'customer',at:data.now,body:'message '+i+' '+'x'.repeat(900)}))}),data)
  assert.ok(text.length<=12000)
  assert.match(text,/message 39 /)
  assert.match(text,/\d+ older messages left out/)
  assert.doesNotMatch(text,/message 0 /)
  const row=data.cases[0], list=listFacts([...Array.from({length:300},(_,i)=>({...row,id:2000+i,safety:0,due:null,followup:null})),{...row,id:1,safety:1,decision:null}],data)
  assert.ok(list.length<=12000)
  assert.ok(list.indexOf('CS-1 ')<list.indexOf('CS-2000'))
  assert.match(list,/Open cases: 301[^]*most urgent are listed/)
})
test('the assistant needs a sign-in and a request from the page itself',async t=>{
  const store=openStore(), server=serve(store)
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  t.after(()=>{ server.close(); store.close() })
  const url='http://127.0.0.1:'+server.address().port, post=headers=>fetch(url+'/api/assistant',{method:'POST',headers:{'content-type':'application/json',...headers},body:'{"question":"x"}'})
  assert.equal((await fetch(url+'/api/assistant')).status,401)
  assert.equal((await post({origin:url})).status,401)
  assert.equal((await post({origin:'https://evil.example'})).status,403)
  assert.equal((await post({})).status,403)
})
