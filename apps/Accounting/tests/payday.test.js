const test = require('node:test')
const assert = require('node:assert/strict')
const {documentSums} = require('../src/billing.js')
const {dayLabel} = require('../src/charts.js')
Object.assign(globalThis,{documentSums,dayLabel}) // On the page these are shared by every script.
const {payHabit,nextPayroll,fewestMoves,paydayPlan,paydayJobs} = require('../src/payday.js')

const entry = (id,day,...lines) => ({id,day,lines:lines.map(([code,cents]) => ({code,cents:String(cents)}))})
const doc = (id,kind,due,total,extra={}) => ({id,kind,due,number:'N'+id,party:'P'+(extra.contact ?? 1),contact:1,total:String(total),payments:[],credits:[],void_entry:null,...extra})
const paid = (id,due,day,contact=1) => doc(id,'invoice',due,100,{contact,payments:[{day,cents:'100'}]})
const books = change => ({accounts:[['1000','Asset','Cash'],['1100','Asset'],['2100','Liability'],['6000','Expense']].map(([code,kind,role]) => ({code,kind,role})),
  entries:[entry(1,'2027-01-02',['1000',2130000],['1100',-2130000])],documents:[],reversals:[],payroll_sources:[],...change})
const order = (id,due,terms,lines) => ({id,party:'Steel Co',due,terms,lines:lines.map(([price,limit,received,billed]) => ({price:String(price),limit,received,billed}))})
const shipped = change => ({id:'SH-0001',party:'Shop',date:'2027-01-08',terms:30,to_invoice:2,closed:null,cancelled:false,problem:null,
  lines:[{price:'156000',sent:3,returned:1,invoiced:0,credited:0}],...change})
const plan = (b,more={}) => paydayPlan(b,{today:'2027-01-19',payday:'2027-01-22',payroll:3184000n,...more})

test('adds up the gap and covers it with the fewest moves', () => {
  const b = books({documents:[
    paid(10,'2026-10-01','2026-10-01',2),paid(11,'2026-11-01','2026-11-02',2),paid(12,'2026-12-01','2026-12-01',2),
    doc(20,'invoice','2027-01-21',645000,{contact:2}), // Pays on time, so it is expected.
    doc(21,'invoice','2027-01-07',527500,{contact:3}),doc(22,'invoice','2026-10-01',990000,{contact:4}), // 110 days late.
    doc(23,'invoice','2027-02-01',70000),doc(30,'bill','2027-01-22',501000),doc(31,'bill','2027-02-05',231000)]})
  const p = plan(b,{purchasing:{orders:[order('PO-1184','2027-01-22',0,[[4900,100,0,0]]),order('PO-1','2027-01-22',30,[[100,1,0,0]]),order('PO-2',null,0,[[100,1,0,0]]),order('PO-3','2027-01-20',0,[[100,5,5,5]])]},
    shipping:{waiting:[{id:'SH-0002',party:'Farm',terms:0,units:6,value:'860000'},{id:'SH-0003',party:null,terms:30,units:1,value:null}],shipments:[shipped(),shipped({id:'SH-0004',closed:'Sample'})]}})
  assert.deepEqual([p.cash,p.totals.expected,p.totals.bills,p.totals.arriving,p.gap],[2130000n,645000n,501000n,490000n,1400000n])
  assert.deepEqual(p.moves.map(m => [m.id,m.cents]),[['pack-SH-0002',860000n],['invoice-21',527500n],['bill-30',501000n],['order-PO-1184',490000n],['invoice-22',990000n]])
  assert.deepEqual(p.best,['pack-SH-0002','invoice-21','order-PO-1184']) // The last one is the smallest that is enough.
  assert.deepEqual(p.later.map(m => [m.id,m.cents]),[['pack-SH-0003',null],['ship-SH-0001',312000n]])
  assert.deepEqual(p.unknown,['PO-2'])
})

test('money counts once, whatever the same goods are called elsewhere', () => {
  const p = plan(books({documents:[doc(30,'bill','2027-01-20',9000)]}),{purchasing:{orders:[order('PO-5','2027-01-20',0,[[1000,10,6,9]])]}})
  assert.deepEqual([p.totals.bills,p.totals.arriving],[9000n,1000n])
  assert.deepEqual(p.moves.map(m => [m.id,m.cents]),[['bill-30',9000n],['order-PO-5',1000n]])
  // What already arrived has to be paid for, so it can't be put off.
  const here = plan(books(),{purchasing:{orders:[order('PO-6','2027-01-20',0,[[1000,10,10,0]])]}})
  assert.deepEqual([here.totals.arriving,here.moves],[10000n,[]])
})

test('a late bill counts, but nobody is asked to wait longer for it', () => {
  const p = plan(books({documents:[doc(30,'bill','2027-01-10',5000)]}))
  assert.deepEqual([p.totals.bills,p.moves],[5000n,[]])
})

test('only expects money from customers whose habit says so', () => {
  const late = [paid(1,'2026-10-01','2026-10-21'),paid(2,'2026-11-01','2026-11-21'),paid(3,'2026-12-01','2026-12-21')]
  const b = books({documents:[...late,doc(9,'invoice','2027-01-20',800)]})
  assert.deepEqual(payHabit(b,1),{count:3,days:20})
  assert.equal(payHabit(books({documents:late.slice(1)}),1),null)
  const p = plan(b)
  assert.deepEqual([p.expected.length,p.moves[0].id],[0,'invoice-9'])
  assert.match(p.moves[0].why,/usually pay 20 days late/)
})

test('ignores shipments when Shipping can’t be trusted, and cash dated later', () => {
  const b = books({entries:[entry(1,'2027-01-02',['1000',100]),entry(2,'2027-01-20',['1000',900])]})
  const p = plan(b,{shipping:{blocked:true,waiting:[{id:'SH-1',terms:0,units:1,value:'5'}],shipments:[shipped()]}})
  assert.deepEqual([p.cash,p.moves,p.later],[100n,[],[]])
})

test('never counts a packed order that Shipping would not let leave', () => {
  const p = plan(books(),{shipping:{waiting:[{id:'SH-1',party:'Farm',terms:0,units:4,value:null,problem:'More is packed than sale DS-1 allows.'}],shipments:[]}})
  assert.deepEqual([p.moves,p.best,p.later[0].risk],[[],[],'More is packed than sale DS-1 allows.'])
})

test('a covered payday needs no moves, and a gap too big takes every likely one', () => {
  assert.deepEqual(plan(books(),{payroll:100n}).best,[])
  const m = (id,cents,favor=false,hard=false) => ({id,cents,favor,hard})
  assert.deepEqual(fewestMoves([m('a',5n),m('b',3n),m('c',9n,false,true)],20n),['a','b'])
  assert.deepEqual(fewestMoves([m('a',5n,true),m('b',7n),m('c',1n)],5n),['b']) // Our own money before a favor.
})

test('suggests the next payroll from the last ones posted', () => {
  const pay = (id,day) => entry(id,day,['6000',3184000],['1000',-2500000],['2100',-684000])
  const b = books({entries:[pay(1,'2026-12-25'),pay(2,'2027-01-08'),pay(3,'2027-01-09')],payroll_sources:[{entry:1},{entry:2},{entry:3}],reversals:[{id:4,entry:3}]})
  assert.deepEqual(nextPayroll(b,'2027-01-19'),{payday:'2027-01-22',last:'2027-01-08',cents:3184000n})
  assert.deepEqual(nextPayroll(books(),'2027-01-19'),{payday:'2027-01-22',last:undefined,cents:0n})
  assert.equal(nextPayroll(books(),'2027-01-22').payday,'2027-01-22')
  assert.equal(nextPayroll(books(),'2027-01-23').payday,'2027-01-29')
  // An approved payroll posted ahead of its payday is the real figure. A bonus paid the same day counts with it.
  const bonus = entry(6,'2027-01-21',['6000',50000],['1000',-50000])
  const ahead = books({entries:[pay(1,'2026-12-25'),pay(2,'2027-01-08'),pay(5,'2027-01-21'),bonus,pay(7,'2027-02-04'),pay(8,'2027-06-01')],
    payroll_sources:[1,2,5,6,7,8].map(entry => ({entry}))})
  assert.deepEqual(nextPayroll(ahead,'2027-01-19'),{payday:'2027-01-21',last:'2027-01-08',cents:3234000n,posted:true})
  assert.deepEqual(nextPayroll(ahead,'2027-01-21'),{payday:'2027-02-04',last:'2027-01-21',cents:3184000n,posted:true})
  assert.equal(nextPayroll(ahead,'2027-02-05').posted,undefined) // One more than 60 days away is not this payday.
  // A reversal that came from Payroll's file for an earlier day is not a payday. The replacement after it is.
  const undo = entry(9,'2027-01-20',['6000',-3184000],['1000',2500000],['2100',684000])
  const replaced = books({entries:[pay(1,'2026-12-25'),pay(2,'2027-01-08'),undo,pay(5,'2027-01-21')],payroll_sources:[1,2,9,5].map(entry => ({entry}))})
  assert.deepEqual(nextPayroll(replaced,'2027-01-19'),{payday:'2027-01-21',last:'2027-01-08',cents:3184000n,posted:true})
})

test('the list for other people leaves out the money', () => {
  const p = plan(books({documents:[doc(21,'invoice','2027-01-07',527500)]}),{shipping:{waiting:[{id:'SH-0002',party:'Farm',terms:0,units:6,value:'860000'}],shipments:[]}})
  const text = paydayJobs(p.moves)
  assert.match(text,/^- Send packed order SH-0002 to Farm\. 6 units are packed and still here\.\n- Call P1 about invoice N21$/)
  assert.doesNotMatch(text,/\$|8,?600|5,?275/)
})
