import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,unlinkSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openStore} from '../store.mjs'
import {seed} from '../demo.mjs'
import {serve} from '../server.mjs'
import {status,earned,csv,shift,localDay} from '../public/domain.js'

function fixture(t,days=365) {
  const db=openStore()
  t.after(()=>db.close())
  db.write({action:'person',version:0,name:'Jess',role:'Sales',goal:10})
  db.write({action:'course',version:1,name:'Orientation',hours:2,days})
  db.write({action:'assign',version:2,course:1,person:1,due:'2024-01-01'})
  return db
}
const pass={action:'record',version:3,assignment:1,day:'2024-02-29',outcome:'Passed',hours:1.25,instructor:'Ali',evidence:'ABC'}

test('calendar cutoffs include today and day 30',()=>{
  const today='2024-02-29'
  assert.deepEqual([-1,0,30,31].map(d=>status({due:shift(today,d)},today)),['Overdue','Due soon','Due soon','Assigned'])
  assert.equal(status({passed:today,due:shift(today,31)},today),'Current')
})
test('retry gives no credit, pass renews from assessment date',t=>{
  const db=fixture(t)
  db.write({...pass,outcome:'Needs retry'})
  assert.equal(db.read().assignments[0].due,'2024-01-01')
  db.write({...pass,version:4})
  assert.equal(db.read().assignments[0].due,'2025-02-28')
  assert.equal(earned(db.read().records,1,'2024'),1.25)
  assert.equal(earned(db.read().records,1,'2025'),0)
  assert.throws(()=>db.write({...pass,version:5}),/already/)
  assert.throws(()=>db.write({...pass,day:'2024-02-01',version:5}),/chronological/)
})
test('one-time courses stay current',t=>{
  const db=fixture(t,0)
  db.write(pass)
  assert.equal(status(db.read().assignments[0],localDay()),'Current')
})
test('invalid and stale changes roll back',t=>{
  const db=fixture(t)
  for(const change of [{version:1},{hours:-1},{day:'2024-02-30'},{day:shift(localDay(),1)},{instructor:''},{evidence:''},{outcome:'OK'},{assignment:999}]){
    assert.throws(()=>db.write({...pass,...change}))
  }
  assert.throws(()=>db.write({action:'assign',version:3,person:1,course:1,due:'2024-02-29'}),/already/)
  assert.equal(db.read().version,3)
  assert.equal(db.read().records.length,0)
})
test('CSV quotes fields and escapes spreadsheet formulas',()=>{
  assert.equal(csv([['a,"b',' =SUM(1)']]),'"a,""b","\' =SUM(1)"')
})
test('SQLite survives reopening with full history',()=>{
  const dir=mkdtempSync(join(tmpdir(),'training-test-')),file=join(dir,'test.sqlite')
  const db=openStore(file)
  seed(db)
  const snapshot=db.read()
  db.close()
  const again=openStore(file)
  try{assert.deepEqual(again.read(),snapshot)} finally{again.close();unlinkSync(file);rmdirSync(dir)}
})
test('HTTP app serves local pages and requires matching origin for changes',async t=>{
  const db=fixture(t),server=serve(db,true)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const origin='http://127.0.0.1:'+server.address().port
  const post=o=>fetch(origin+'/api',{method:'POST',headers:{origin:o,'Content-Type':'application/json'},body:JSON.stringify(pass)})
  assert.equal((await fetch(origin)).status,200)
  assert.equal((await post('https://example.org')).status,403)
  assert.equal((await post(origin)).status,200)
  assert.equal((await post(origin)).status,400)
  assert.equal(db.read().records.length,1)
})
