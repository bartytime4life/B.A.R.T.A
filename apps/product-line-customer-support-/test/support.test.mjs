import test from 'node:test'
import assert from 'node:assert/strict'
import {openStore} from '../lib/store.mjs'
import {seed} from '../lib/demo.mjs'
import {addMonths,dueAt,csv,parseCsv,alike} from '../public/domain.js'

const week={opens:'08:00',closes:'17:00',days:[1,2,3,4,5],closed:[]}
const local=(...a)=>new Date(...a)
function shop() {
  const store=openStore()
  let now=local(2026,5,1,9,0) // Monday, June 1, 9:00
  store.clock=()=>now
  const act=(action,data={},actor='ann')=>store.write({action,...data},actor,['ann','bob'])
  const rev=(table,id)=>store.db.prepare('SELECT rev FROM '+table+' WHERE id=?').get(id).rev
  const line=act('line',{name:'Lamps'}).id
  const lamp=act('product',{line,sku:'L-1',name:'Desk lamp',stage:'active',warranty:12}).id
  const base={customer:'Kim Doe',subject:'Lamp flickers',body:'It flickers.',kind:'problem',channel:'email',priority:'normal',product:lamp}
  return {store,act,rev,line,lamp,base,at:(...a)=>{ now=local(...a) },open:(more={})=>act('case',{...base,...more}).id,on:(id,action,data={},actor)=>act(action,{id,rev:rev('cases',id),...data},actor)}
}

test('reply times count working hours only',()=>{
  const due=(from,hours,s=week)=>dueAt(from,hours,s).getTime()
  assert.equal(due(local(2026,5,1,9,0),4),local(2026,5,1,13,0).getTime())
  assert.equal(due(local(2026,5,1,16,0),4),local(2026,5,2,11,0).getTime(),'the rest moves to the next morning')
  assert.equal(due(local(2026,5,5,16,0),2),local(2026,5,8,9,0).getTime(),'a weekend is skipped')
  assert.equal(due(local(2026,5,6,12,0),1),local(2026,5,8,9,0).getTime(),'a Saturday case starts on Monday')
  assert.equal(due(local(2026,5,1,6,0),1),local(2026,5,1,9,0).getTime(),'an early case starts when you open')
  assert.equal(due(local(2026,5,1,16,0),2,{...week,closed:['2026-06-02']}),local(2026,5,3,9,0).getTime(),'closed days are skipped')
  assert.equal(due(local(2026,5,1,8,0),9),local(2026,5,1,17,0).getTime(),'a full day ends at closing time')
})
test('months end where the month ends',()=>{
  assert.equal(addMonths('2027-01-31',1),'2027-02-28')
  assert.equal(addMonths('2028-02-29',12),'2029-02-28')
  assert.equal(addMonths('2026-06-15',24),'2028-06-15')
})
test('a promised warranty stays when the product’s warranty changes',()=>{
  const {store,act,lamp,line,rev}=shop()
  act('customer',{name:'Kim Doe'})
  const unit=act('unit',{product:lamp,serial:'A1',customer:'kim doe',sold:'2026-01-15'}).id
  assert.equal(store.units()[0].covered,'2027-01-15')
  act('product',{id:lamp,rev:1,line,sku:'L-1',name:'Desk lamp',stage:'active',warranty:3})
  assert.equal(store.units()[0].covered,'2027-01-15')
  act('unit',{id:unit,rev:rev('units',unit),product:lamp,serial:'A1',sold:'2026-01-15',covered:'2030-01-01'})
  assert.equal(store.units()[0].covered,'2030-01-01')
  assert.throws(()=>act('unit',{product:lamp,serial:'a1'}),/already registered/)
  assert.throws(()=>act('unit',{product:lamp,serial:'A2',customer:'Nobody'}),/no customer/)
})
test('a case finds its product by serial number, also when that is registered later',()=>{
  const {store,act,open,lamp,rev}=shop()
  act('unit',{product:lamp,serial:'A1',sold:'2026-05-01'})
  const known=store.oneCase(open({product:'',serial:'a1'}))
  assert.deepEqual([known.product,known.serial,known.covered],[lamp,'A1','2027-05-01'])
  const id=open({serial:'B2'})
  assert.equal(store.oneCase(id).unit,null)
  const unit=act('unit',{product:lamp,serial:'b2',sold:'2026-05-02'}).id
  assert.equal(store.oneCase(id).unit,unit)
  act('unit',{id:unit,rev:rev('units',unit),product:lamp,serial:'C3'})
  assert.equal(store.oneCase(id).unit,null,'a corrected serial number lets go of the case')
})
test('a case moves from reply to answer to solved, and a new message reopens it',()=>{
  const {store,on,open,at}=shop()
  const id=open()
  let c=store.oneCase(id)
  assert.equal(c.id,1001)
  assert.equal(c.due,local(2026,5,2,9,0).toISOString())
  at(2026,5,1,10,0)
  on(id,'entry',{kind:'reply',body:'Try another bulb.',status:'customer',followup:'2026-06-04'},'bob')
  c=store.oneCase(id)
  assert.deepEqual([c.status,c.due,c.owner,c.followup,c.first_reply],['customer',null,'bob','2026-06-04',local(2026,5,1,10,0).toISOString()])
  on(id,'entry',{kind:'customer',body:'Still flickers.'})
  c=store.oneCase(id)
  assert.deepEqual([c.status,c.followup],['open',null])
  assert.ok(c.due)
  assert.throws(()=>on(id,'solve',{resolution:'replaced',body:'',cost:'12.5'}),/what you told/)
  on(id,'solve',{resolution:'replaced',body:'A new lamp is coming.',cost:'1,012.5'})
  c=store.oneCase(id)
  assert.deepEqual([c.status,c.cost,c.due],['solved',101250,null])
  assert.throws(()=>on(id,'entry',{kind:'reply',body:'x',status:'open'}),/Reopen/)
  on(id,'entry',{kind:'customer',body:'Broken again.'})
  c=store.oneCase(id)
  assert.deepEqual([c.status,c.solved,c.resolution],['open',null,null])
  assert.ok(c.entries.some(e=>/Reopened/.test(e.body)))
})
test('nobody overwrites a change they have not seen',()=>{
  const {store,act,open,lamp,line}=shop()
  const id=open(), rev=store.oneCase(id).rev
  act('entry',{id,rev,kind:'reply',body:'First',status:'customer'})
  assert.throws(()=>act('entry',{id,rev,kind:'reply',body:'Second',status:'customer'}),e=>e.status===409)
  act('entry',{id,kind:'note',body:'Notes never collide.'})
  const p={id:lamp,rev:1,line,sku:'L-1',name:'Lamp',stage:'active'}
  act('product',p)
  assert.throws(()=>act('product',p),e=>e.status===409)
  assert.throws(()=>act('product',{...p,rev:undefined}),e=>e.status===409)
})
test('when a problem is fixed, everyone who had it goes on the list to tell',()=>{
  const {store,act,rev,open,on,lamp,line}=shop()
  const fields={product:lamp,title:'Flicker',symptom:'It flickers',severity:'major',status:'open'}
  const issue=act('issue',fields).id
  const a=open({issue}), b=open({issue,customer:'Lee Roe'})
  on(b,'solve',{resolution:'adjusted',body:'Use another bulb for now.'})
  const tell=()=>store.read().cases.filter(c=>c.tell).map(c=>c.id).sort()
  const change=more=>act('issue',{...fields,id:issue,rev:rev('issues',issue),...more})
  assert.deepEqual(tell(),[])
  assert.throws(()=>change({status:'fixed'}),/Describe the fix/)
  change({status:'fixed',fix:'New driver board'})
  assert.deepEqual(tell(),[a,b])
  on(a,'entry',{kind:'reply',body:'There is a fix.',status:'customer'})
  act('told',{id:b})
  assert.deepEqual(tell(),[])
  change({status:'open'})
  change({status:'fixed',fix:'Better board'})
  assert.deepEqual(tell(),[a,b],'an issue that came back has to be explained again')
  const other=act('product',{line,sku:'L-2',name:'Floor lamp',stage:'active'}).id
  assert.throws(()=>open({product:other,issue}),/another product/)
})
test('a safety report is urgent and waits for a review',()=>{
  const {store,open,on}=shop()
  const id=open({safety:'on',priority:'low'})
  assert.equal(store.oneCase(id).priority,'urgent')
  assert.throws(()=>on(id,'solve',{resolution:'replaced',body:'Sent a new one.'}),/safety review/)
  on(id,'safety',{decision:'One bad solder joint. Not reportable, because …'})
  on(id,'solve',{resolution:'replaced',body:'Sent a new one.'})
  assert.equal(store.oneCase(id).decider,'ann')
  const late=open(), c=store.oneCase(late)
  on(late,'edit',{...c,safety:'on'})
  assert.deepEqual([store.oneCase(late).safety,store.oneCase(late).priority],[1,'urgent'])
})
test('changed answers need approval again',()=>{
  const {store,act}=shop()
  const {id}=act('answer',{title:'Which bulb?',body:'E26'}), one=()=>store.read().answers[0]
  act('approve',{id,rev:1})
  assert.equal(one().status,'approved')
  act('answer',{id,rev:2,title:'Which bulb?',body:'E12'})
  assert.deepEqual([one().status,one().checker],['draft',null])
})
test('erasing a customer removes what identifies them and keeps the counts',()=>{
  const {store,act,open,on,lamp}=shop()
  const id=open({serial:'A1',email:'kim@example.com',reference:'SO-9',body:'Kim Doe lives at 5 Elm St.'}), customer=store.oneCase(id).customer
  act('unit',{product:lamp,serial:'A1',customer:'Kim Doe',reference:'SO-9'})
  assert.throws(()=>act('erase',{id:customer,confirm:'Kim Doe'}),/open cases/)
  on(id,'solve',{resolution:'answered',body:'Bye Kim'})
  assert.throws(()=>act('erase',{id:customer,confirm:'kim'}),/exactly/)
  act('erase',{id:customer,confirm:'Kim Doe'})
  const everything=JSON.stringify([store.read(),store.oneCase(id),store.units(),store.cases(),store.activity(),store.export('cases').text])
  assert.doesNotMatch(everything,/Kim|kim@|Elm|SO-9/)
  assert.equal(store.report(90).opened,1)
})
test('imports take the whole file or nothing',()=>{
  const {store,act}=shop()
  act('import',{type:'products',csv:'SKU,Name,Line,Stage,Warranty\nX-1,"Lamp, small",Lamps,On sale,24\nX-2,Shade,Shades,,'})
  assert.deepEqual(store.read().products.map(p=>[p.sku,p.stage,p.warranty]),[['L-1','active',12],['X-1','active',24],['X-2','active',0]])
  act('import',{type:'customers',csv:'name,email\nZoë,zoe@example.com'})
  act('import',{type:'serial numbers',csv:'sku,serial,customer,sold\nx-1,S1,Zoë,2026-02-01'})
  assert.equal(store.units()[0].covered,'2028-02-01')
  assert.throws(()=>act('import',{type:'customers',csv:'name\nNew\nZoë'}),/Line 3.*Nothing was imported/)
  assert.equal(store.read().customers.length,1)
  assert.throws(()=>act('import',{type:'products',csv:'name\nx'}),/column called “line”/)
})
test('search reads messages and treats wildcards as text',()=>{
  const {store,open}=shop()
  const a=open({body:'It hums at 100% brightness'}); open({customer:'Lee Roe'})
  const find=q=>store.cases({q}).map(c=>c.id)
  assert.deepEqual(find('100%'),[a])
  assert.deepEqual(find('%'),[a])
  assert.deepEqual(find('cs-1002'),[1002])
  assert.deepEqual(find('roe'),[1002])
})
test('the on-time figure counts unanswered late cases and skips the ones not due yet',()=>{
  const {store,open,on,at}=shop()
  const a=open(), b=open()
  at(2026,5,1,10,0); on(a,'entry',{kind:'reply',body:'Hi',status:'customer'})
  assert.deepEqual([store.report(30).onTime,store.report(30).judged],[1,1])
  at(2026,5,3,10,0)
  assert.deepEqual([store.report(30).onTime,store.report(30).judged],[1,2])
  on(b,'solve',{resolution:'duplicate',body:'Same as the other'})
  assert.deepEqual([store.report(30).onTime,store.report(30).judged],[1,1])
})
test('downloads keep spreadsheet formulas as text and read back',()=>{
  assert.equal(csv([['=1+1','a,b','-5',3]]),"'=1+1,\"a,b\",-5,3\r\n")
  assert.deepEqual(parseCsv('\uFEFFa,"b ""c"""\r\n\r\n1,'),[['a','b "c"'],['1','']])
  const {store,open}=shop()
  open({customer:'=HYPERLINK("x")'})
  assert.match(store.export('customers').text,/"'=HYPERLINK/)
})
test('suggestions match on shared words',()=>{
  assert.ok(alike('The latch sticks in cold','Tilt latch sticking in the cold')>=3)
  assert.equal(alike('It is not on','that was not on'),0)
})
test('odd values are refused',()=>{
  const {act,open,lamp,line}=shop()
  for(const guide of ['javascript:alert(1)','ftp://x','https://']) assert.throws(()=>act('product',{line,sku:'Z',name:'Z',stage:'active',guide}),/guide/)
  assert.throws(()=>open({email:'a@b.com?bcc=x@y.com'}),/email/)
  assert.throws(()=>open({owner:'mallory'}),/team/)
  assert.throws(()=>open({kind:'constructor'}),/Choose/)
  assert.throws(()=>act('constructor'),/Unknown/)
  assert.throws(()=>act('unit',{product:lamp,serial:'Q',sold:'2026-02-30'}),/sale date/)
  assert.throws(()=>act('product',{line,sku:'Z',name:'Z',stage:'active',lastsale:'2027-01-01',ends:'2026-01-01'}),/Support/)
})
test('the sample builds on any day',()=>{
  for(const day of [[2026,11,26,7,0],[2027,1,28,12,0],[2028,1,29,23,30],[2027,0,4,0,5]]) {
    const store=openStore()
    store.clock=()=>new Date(...day)
    seed(store)
    const s=store.read()
    assert.equal(s.cases.filter(c=>c.tell).length,2)
    assert.ok(s.cases.every(c=>c.opened<=s.now))
  }
})
