import {openStore} from './store.mjs'
import {workflow,workflowClient,saveTraining} from './workflow.mjs'
import {localDay,shift,earned} from './public/domain.js'
import {Problem,requireThat} from './problem.mjs'

export async function checkIntegration(config){
  requireThat(config,'Connect Workflow before running this test.',409)
  const remote=workflowClient(config,true)
  const store=openStore(':memory:')
  let stage='connecting to Workflow', opened=false
  try {
    await remote.openTest()
    opened=true
    const bridge=workflow(store.db,config,remote)
    const today=localDay(), due=shift(today,3), renewal=shift(today,30)
    const title='[TEST] Dock orientation'
    const save=async fields=>{
      await saveTraining(store,bridge,{...fields,version:store.read().version},'integration-check')
      const {issue,pending}=bridge.summary()
      requireThat(!issue && !pending,'Workflow delivery failed while '+stage+'. Check the service account and duty.',502)
    }
    const verify=ok=>requireThat(ok,'Integration check failed while '+stage+'.',502)
    const visible=()=>{
      const tasks=bridge.summary().tasks
      verify(tasks.length===1 && tasks[0].assignment===1)
      return tasks[0].task
    }
    verify((await remote.state()).tasks.length===0)
    stage='creating the assignment'
    await save({action:'person',name:'[TEST] Learner',role:'Technician',goal:2})
    await save({action:'course',name:title,hours:2,days:30})
    await save({action:'assign',person:1,course:1,due})
    const initial=visible()
    const tasks=(await remote.state()).tasks
    verify(tasks.length===1 && tasks[0].id===initial && tasks[0].state==='open' &&
      tasks[0].title.endsWith(title) && tasks[0].due===due && tasks[0].duty===config.duty)

    stage='checking a retry'
    const assessment={action:'record',assignment:1,day:today,hours:2,instructor:'[TEST]',evidence:'[TEST]'}
    await save({...assessment,outcome:'Needs retry'})
    verify(visible()===initial && store.read().records[0].hours===0)
    const retry=(await remote.state()).tasks
    verify(retry.length===1 && retry[0].id===initial && retry[0].state==='open')

    stage='closing the task and scheduling its renewal'
    await save({...assessment,outcome:'Passed'})
    const next=visible()
    const {records,assignments}=store.read()
    verify(next!==initial && assignments[0].due===renewal && assignments[0].passed===today &&
      earned(records,1,today.slice(0,4))===2)
    await bridge.sync()
    const final=(await remote.state()).tasks
    verify(final.length===2 && final.some(t=>t.id===initial && t.state==='closed') &&
      final.some(t=>t.id===next && t.state==='open' && t.due===renewal &&
        t.duty===config.duty && t.detail.includes('Renewal')))
    return {initial,next,renewal,hours:2}
  } catch(error) {
    if(error instanceof Problem) throw error
    if(error.message==='Workflow update required')
      throw new Problem('Update Workflow to a version that supports the integration test.',409)
    const failure=new Problem('Failed while '+stage+'. Check the Workflow server, site and account.',502)
    failure.retryConnection=stage==='connecting to Workflow' && error.cause?.code==='ECONNREFUSED'
    throw failure
  } finally {
    store.close()
    try {
      if(opened) await remote.closeTest()
      else await remote.logout()
    } catch {
      throw new Problem('Workflow cleanup could not be confirmed. Temporary boards expire after two minutes.',502)
    }
  }
}
