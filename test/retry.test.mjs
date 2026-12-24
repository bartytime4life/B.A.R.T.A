import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as settle} from 'node:timers/promises'
import {openStore} from '../store.mjs'
import {integrationMonitor} from '../integration-monitor.mjs'

function fixture(t){
  const store=openStore()
  t.after(()=>store.close())
  const clock=t.mock.timers
  clock.enable({apis:['Date','setTimeout'],now:Date.UTC(2026,0,1)})
  let calls=0,fail=true
  const update={release:11,training:'a',workflow:'b',complete:true}
  function start(config={}){
    const monitor=integrationMonitor(store.db,config,()=>update,async()=>{
      calls++
      if(fail) throw Error('offline')
      return {initial:1,next:2,hours:2,renewal:'2026-01-31'}
    })
    monitor.start()
    t.after(monitor.stop)
    return monitor
  }
  return {clock,start,calls:()=>calls,recover(){fail=false}}
}

test('automatic failures retry at five minutes across restarts until a pass clears the warning',async t=>{
  const {start,clock,calls,recover}=fixture(t)
  const first=start()
  await first.poll()
  await first.poll()
  assert.equal(first.warning(),true)
  assert.equal(first.status().retryAt,Date.now()+300000)
  clock.tick(120000)
  first.stop()
  const resumed=start()
  clock.tick(179999)
  assert.equal(calls(),1)
  clock.tick(1)
  await settle()
  assert.equal(calls(),2)
  assert.equal(resumed.warning(),true)
  assert.equal(resumed.status().last.retry,true)
  recover()
  clock.tick(300000)
  await settle()
  assert.equal(calls(),3)
  assert.equal(resumed.status().last.cleaned,true)
  assert.equal(resumed.warning(),false)
  assert.equal(resumed.status().retryAt,null)
  await resumed.poll()
  await resumed.poll()
  clock.tick(600000)
  assert.equal(calls(),3)
})

test('manual failures retry, but an earlier pass cancels the timer',async t=>{
  const {start,clock,calls,recover}=fixture(t)
  const monitor=start()
  await assert.rejects(monitor.run())
  assert.equal(monitor.warning(),false)
  clock.tick(300000)
  await settle()
  assert.equal(calls(),2)
  assert.equal(monitor.warning(),true)
  recover()
  await monitor.run()
  assert.equal(monitor.warning(),false)
  clock.tick(600000)
  assert.equal(calls(),3)
})

test('overdue tests wait for a configured server and never overlap',async t=>{
  const {start,clock,calls,recover}=fixture(t)
  const initial=start()
  await assert.rejects(initial.run())
  initial.stop()
  const offline=start(null)
  clock.tick(600000)
  assert.equal(calls(),1)
  offline.stop()
  recover()
  const connected=start()
  clock.tick(1)
  assert.equal(connected.status().running,true)
  await assert.rejects(connected.run(),/already running/)
  await settle()
  assert.equal(calls(),2)
  assert.equal(connected.status().last.cleaned,true)
})
