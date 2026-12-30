const test = require('node:test')
const assert = require('node:assert/strict')
const {buildReport, presetDates, monthlyIncome} = require('../src/app.js')

function post(day, debit, credit, cents) {
  return {day, lines:[{code:debit, cents:String(cents)}, {code:credit, cents:String(-cents)}]}
}

const books = {
  accounts:['Asset','Liability','Equity','Revenue','Expense','Equity'].map((kind,i) => ({kind, code:String(i)})),
  entries:[
    post('2025-01-01','0','2',10000),
    post('2025-12-31','0','3',501),
    post('2026-01-01','0','3',2000),
    post('2026-01-15','5','0',300),
    post('2026-01-31','4','1',501),
    post('2026-02-01','4','0',3000)
  ]
}

test('balance sheet carries earnings and deducts draws without future postings', () => {
  const r = buildReport(books,'','2026-01-31')
  assert.equal(r.income,2000n)
  assert.equal(r.totals.Asset,12201n)
  assert.equal(r.totals.Liability,501n)
  assert.equal(r.totals.Equity,11700n)
  assert.equal(r.accounts[5].amount,-300n)
  assert.equal(r.difference,0n)
  assert.equal(r.accounts.reduce((sum,a) => sum+a.balance,0n),0n)
})

test('income includes both boundaries and excludes equity movements', () => {
  const r = buildReport(books,'2026-01-01','2026-01-31')
  assert.equal(r.entries.length,3)
  assert.equal(r.income,1499n)
  assert.equal(r.totals.Revenue,2000n)
  assert.equal(r.totals.Expense,501n)
})

test('loss, open ranges, empty dates and invalid periods', () => {
  assert.equal(buildReport(books,'2026-02-01').income,-3000n)
  assert.equal(buildReport(books).totals.Equity,8700n)
  assert.equal(buildReport(books,'2026-01-31','2026-01-31').income,-501n)
  assert.equal(buildReport(books,'','2024-12-31').entries.length,0)
  assert.throws(() => buildReport(books,'2026-02-01','2026-01-31'), RangeError)
})

test('presets use local calendar dates including leap days and year transitions', () => {
  const jan = new Date(2026,0,1,23,45)
  assert.equal(presetDates('Last month',jan).start,'2025-12-01')
  assert.equal(presetDates('Last year end',jan).end,'2025-12-31')
  assert.equal(presetDates('Year to date',jan).end,'2026-01-01')
  assert.equal(presetDates('Last month end',new Date(2024,2,1)).end,'2024-02-29')
})

test('large balances preserve cents and an imbalance stays visible', () => {
  const r = buildReport({...books, entries:[{day:'2026-01-01',lines:[
    {code:'0',cents:'9007199254740993'}, {code:'1',cents:'-9007199254740992'}
  ]}]})
  assert.equal(r.difference,1n)
})

test('income by month adds up to the income statement', () => {
  const {months,rows} = monthlyIncome(books,'2025-12-15','2026-03-10')
  assert.deepEqual(months,['2025-12','2026-01','2026-02','2026-03'])
  const row = label => rows.find(r => r.label === label).amounts
  assert.deepEqual(row('Total revenue'),[501n,2000n,0n,0n,2501n])
  assert.deepEqual(row('Total expenses'),[0n,501n,3000n,0n,3501n])
  assert.deepEqual(row('Net income'),[501n,1499n,-3000n,0n,-1000n])
  assert.equal(row('Net income').at(-1),buildReport(books,'2025-12-15','2026-03-10').income)
})

test('income by month uses the entries when a date is open, and refuses too many months', () => {
  assert.deepEqual(monthlyIncome(books).months.length,14)
  assert.deepEqual(monthlyIncome(books,'2027-01-01','2027-02-01').months,[])
  assert.equal(monthlyIncome(books,'0001-01-01').rows,null)
})

const {sourceIndex,incomeTrail} = require('../src/app.js')

test('profit contributions include corrections, skip transfers and respect the period',()=>{
  const data={...books, entries:[...books.entries,post('2026-01-30','3','0',125)]}
  const r=buildReport(data,'2026-01-01','2026-01-31')
  const {total,effects}=incomeTrail(r)
  assert.deepEqual([...effects.values()],[2000n,-501n,-125n])
  assert.equal(total,1374n)
  assert.equal(total,r.income)
})

test('same-number documents stay distinct through split and reversed payments',()=>{
  const doc={kind:'invoice',number:'R1',party:'Sample',total:'450',credits:[],payments:[{id:3,cents:'200'}]}
  const data={entries:[],jobs:[{id:1,name:'Build'}],receipts:[],estimates:[],
    documents:[{...doc,id:1,credits:[{id:4,cents:'350',refund_entry:5,refund:'100'}]},
      {...doc,id:2,kind:'bill',payments:[],void_entry:10},{...doc,id:6,number:'R2'}],
    invoice_shipments:[{document:1,item:0,shipment:'SH-0001',line:4}],
    bill_orders:[{document:2,item:1,purchase_order:'PO-1001',line:2}],
    return_credits:[{credit:4,item:0,quantity:2}],
    bank_matches:[{entry:3,statement:1,row:2,code:'1000',finished:0}],
    undone:[{document:6,id:7,reversal:8,cents:'50'}],reversals:[{id:8,entry:7}]}
  const index=sourceIndex(data,new Map([[1,1]]))
  const text=id=>index.get(id).flat().join(' ')
  assert.match(text(1),/Job #1 · Build/)
  assert.match(text(3),/matched, still open.*invoice R1.*SH-0001 line 4.*invoice R2/)
  assert.doesNotMatch(text(3),/PO-1001/)
  assert.match(text(4),/Returned 2/)
  assert.match(text(5),/Refund \$1.00.*SH-0001/)
  assert.match(text(8),/Reverses #7.*Reversed allocation \$0.50.*invoice R2/)
  assert.match(text(10),/Void for bill R1.*PO-1001/)
  assert.equal(index.has(9),false)
})

test('all-date controls preserve missing accounts and unassigned offsetting costs',()=>{
  const {reviewBooks}=require('../src/app.js')
  const data={accounts:[{code:'1100',balance:'125'},{kind:'Expense',code:'6000'}],
    documents:[{kind:'invoice',balance:100n}],entries:[40,-40,20].map((cents,id)=>({id,lines:[{code:'6000',cents}]}))}
  const r=reviewBooks(data,d=>d,new Map([[2,1]]))
  assert.deepEqual(r.controls.map(c=>c.gap),[25n,null])
  assert.equal(r.net,0n)
  assert.deepEqual([...r.unassigned],[0,1])
})

test('local questions report dated evidence or explicitly decline incomplete answers',()=>{
  const {bookAnswer}=require('../src/app.js')
  const ask=(topic,aging)=>bookAnswer(books,topic,aging,new Map(),new Date(2026,1,10))
  assert.match(ask('profit'),/net income change 9.98 USD/)
  assert.match(ask('invoice',()=>({difference:5n,code:'1100'})),/^ABSTAIN/)
  assert.match(ask('bill',()=>({difference:0n,code:'2000',groups:[{items:[{id:3,due:'2026-01-29',days:12,balance:456n}]}]})),/4.56 USD.*#3/)
  assert.match(ask('post'),/^DENY/)
  assert.match(ask('bill',()=>{throw Error()}),/^ERROR/)
})

test('job preview conserves exact cents for signed totals, ties and large values',()=>{
  const {previewShares}=require('../src/app.js')
  const w=[3,1,2].map(id=>({id,units:'1'}))
  for (const n of [0n,1n,-1n,194172n,123456789123456789n]) {
    const shares=previewShares(n,w)
    assert.equal(shares.reduce((v,p)=>v+p.cents,0n),n)
    assert.deepEqual(shares,previewShares(n,[...w].reverse()).reverse())
  }
  assert.equal(previewShares(-1n,w)[1].cents,-1n)
  for (const bad of [[],[w[0],w[0]],[{id:1,units:'1.5'}],[{id:1,units:0}]])
    assert.throws(()=>previewShares(1n,bad))
})

test('journal movement and job questions include corrections and respect the cutoff',()=>{
  const {costEvidence,bookAnswer}=require('../src/app.js')
  const b={accounts:[{code:'1000',kind:'Asset'},{code:'6',kind:'Expense'}],
    entries:[100,20,-20,450].map((n,i)=>({...post(i===3?'2027-02-01':'2026-01-05','6','1000',n),id:i+1})),
    reversals:[{entry:2,id:3}],payroll_sources:[{entry:1},{entry:2},{entry:4}]}
  const assigned=new Map([[1,7]])
  assert.deepEqual(costEvidence(b,b.entries,assigned).rows.filter(r=>r.eligible).map(r=>r.id),[4])
  const ask=t=>bookAnswer(b,t,null,assigned,new Date(2026,0,10))
  assert.match(ask('movement'),/-1.00 USD/)
  assert.match(ask('losses'),/Job #7 -1.00 USD/)
  assert.match(bookAnswer(b,'losses',null,new Map()),/^ABSTAIN/)
})

test('payroll coverage follows the reversal date, job and source integrity',()=>{
  const {bookAnswer}=require('../src/app.js')
  const b={accounts:books.accounts,entries:[1,2,3].map(id=>({...post('2026-01-01','4','1',125),id})),
    payroll_sources:[1,2].map(entry=>({entry,file_sha256:String(entry).repeat(64),remapped:entry===1?1:0})),
    reversals:[{entry:1,id:3}]}
  b.entries[2].day='2026-03-01'
  const ask=()=>bookAnswer(b,'payroll',null,new Map([[2,9]]),new Date(2026,1,2))
  assert.match(ask(),/Whole-job expense 1.25 USD. Unassigned 1.25 USD.*1 flagged.*#1/)
  b.entries[2].day='2026-02-02'
  assert.match(ask(),/Unassigned 0.00 USD/)
  b.entries.pop()
  assert.match(ask(),/^ABSTAIN/)
  b.reversals=[]
  b.payroll_sources.push(b.payroll_sources[0])
  assert.match(ask(),/^ABSTAIN/)
  b.payroll_sources=[]
  assert.match(ask(),/^ABSTAIN/)
})
