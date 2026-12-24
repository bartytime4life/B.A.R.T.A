import {status,earned,csv} from './domain.js'
const $=s=>document.querySelector(s)
const dialog=$('dialog')
let sessionTimer
let data,page='Overview',filter='',query='',timer
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=(s,long=false)=>s?new Date(s+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',...(long||!s.startsWith(year())?{year:'numeric'}:{})}):'—'
const year=()=>data.today.slice(0,4)
const person=id=>data.people.find(x=>x.id===id)
const course=id=>data.courses.find(x=>x.id===id)
const paths={
  Overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  Assignments:'M9 5H5v16h14V5h-4M9 3h6v4H9zM8 14l3 3 5-6',
  People:'M15 21v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4q5 3 0 7M17 15q5 1 4 6',
  Courses:'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  History:'M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v6l4 2',
  Overdue:'M12 3 2 21h20zM12 10v4m0 3v.2',
  'Due soon':'M3 6h18v15H3zM7 3v5m10-5v5M3 11h18',
  Current:'M21 12a9 9 0 1 1-9-9q3 0 5 1M8 11l4 4 9-10',
  plus:'M12 5v14M5 12h14',export:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'
}
const icon=k=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const btn=(action,label,cls='')=>data?.user?.role==='viewer' && ['record','assign','person','course'].includes(action.split(':')[0])?'':`<button type="button" class="${cls}" data-action="${action}">${label}</button>`
const name=p=>`<span class="identity"><i>${esc(p.name.split(/\s+/).slice(0,2).map(s=>s[0]).join(''))}</i><span>${esc(p.name)}<small>${esc(p.role)} · #${p.id}</small></span></span>`
const table=(heads,rows,empty='No matching records.')=>rows.length?`<div class="scroll"><table><thead><tr>${heads.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map((cell,index)=>'<td data-label="'+heads[index]+'">'+cell+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:`<p class="empty">${empty}</p>`
const states=['Overdue','Due soon','Assigned','Current']
const badge=a=>`<span class="badge s${states.indexOf(status(a,data.today))}">${status(a,data.today)}</span>`
const progress=p=>{
  const h=earned(data.records,p.id,year())
  return `<span>${h}${p.goal?' / '+p.goal:''} h</span> ${p.goal?`<progress max="${p.goal}" value="${h}"></progress>`:'<small>No goal</small>'}`
}
function rows(){
  const set={Overview:'assignments',Assignments:'assignments',Courses:'courses',People:'people',History:'records'}[page]
  return data[set].filter(r=>{
    if(page==='Overview') return states.indexOf(status(r,data.today))<2
    if(filter && status(r,data.today)!==filter) return false
    return [r.name,r.role,r.company,r.evidence,r.instructor,r.outcome,person(r.person)?.name,person(r.person)?.company,course(r.course)?.name,'#'+(r.person||r.id)].join(' ').toLowerCase().includes(query.toLowerCase().trim())
  })
}
function taskLabel(id){
  const task=data.workflow.tasks?.find(t=>t.assignment===id)
  return task?'Workflow #'+task.task:''
}
function assignments(list){
  return table(['Learner','Course','Due date','Status','Action'],list.map(a=>[
    btn('profile:'+a.person,name(person(a.person)),'plain'),esc(course(a.course).name)+'<small>'+(a.passed?'Renewal':'Initial training')+'</small>',
    fmt(a.due),badge(a)+(data.workflow.enabled?`<small data-task="${a.id}" aria-live="polite">${taskLabel(a.id)}</small>`:''),btn('record:'+a.id,'Record','outline')
  ]),!data.people.length?'Add a person and a course to start assigning training.':page==='Overview'?'No deadlines in the next 30 days or earlier.':'No assignments in this view.')
}
function history(list){
  return table(['Date','Learner','Course','Result','CE hours','Instructor','Evidence','Renew by'],list.map(r=>[
    fmt(r.day,true),esc(person(r.person).name)+' #'+r.person,esc(course(r.course).name),r.outcome,r.hours,esc(r.instructor),esc(r.evidence),fmt(r.renewal,true)
  ]),'No assessments in this view.')
}
function results(){
  const list=rows()
  if(page==='People') return table(['Learner','Company',year()+' CE hours','Courses',''],list.map(p=>[name(p),esc(p.company)||'Employee',progress(p),data.assignments.filter(a=>a.person===p.id).length,btn('profile:'+p.id,'Transcript','outline')]))
  if(page==='Courses') return table(['Course','CE hours','Renewal','Learners',''],list.map(c=>[esc(c.name),c.hours,c.days?'Every '+c.days+' days':'One time',data.assignments.filter(a=>a.course===c.id).length,btn('assign:'+c.id,'Assign','outline')]))
  if(page==='History') return history(list)
  return assignments(list)
}
function overview(){
  const cards=states.map((s,i)=>btn('filter:'+s,`<span class="s${i}">${icon(s==='Assigned'?'Assignments':s)}</span><span>${s}<strong>${data.assignments.filter(a=>status(a,data.today)===s).length}</strong></span>`,'metric')).join('')
  return `<div id="integration-warning" role="alert" ${data.integrationWarning?'':'hidden'}>
    <div><strong>Automatic Workflow test failed</strong>
    <p>Training tasks may be out of sync with Workflow.${data.integration?'':' Ask a Training manager to check the connection.'}</p></div>
    ${data.integration?btn('account','Review test result','outline'):''}
  </div>
  <section class="metrics">${cards}</section>
  <section class="panel"><header><div><h2>Needs attention</h2><small>Overdue or due within 30 days</small></div>${btn('Assignments','All assignments →','link')}</header>${results()}</section>
  <div class="pair"><section class="panel"><header><h2>Education hours · ${year()}</h2>${btn('People','People →','link')}</header>
  ${data.people.slice(0,4).map(p=>btn('profile:'+p.id,name(p)+'<span>'+progress(p)+'</span>','line')).join('')||'<p class="empty">No learners yet.</p>'}</section>
  <section class="panel"><header><h2>Recent assessments</h2>${btn('History','History →','link')}</header>
  ${data.records.slice(0,4).map(r=>`<div class="line"><span>${esc(course(r.course).name)}<small>${esc(person(r.person).name)} · ${fmt(r.day)}</small></span>${r.outcome==='Passed'?r.hours+' h':r.outcome}</div>`).join('')||'<p class="empty">No assessments yet.</p>'}</section></div>`
}
function credentials(action){
  const login=action==='login'
  const username='<label>Username<input autocomplete="username" name="login" required maxlength="48"></label>'
  const current='<label>Current password<input type="password" name="current" autocomplete="current-password" required></label>'
  const roles='<label>Role<select name="role"><option>viewer</option><option>member</option><option>manager</option></select></label>'
  return `<form><input type="hidden" name="action" value="${action}">
    ${action==='password'?current:username}
    <label>${login?'Password':'New password'}<input type="password" name="password" autocomplete="${login?'current':'new'}-password" minlength="12" maxlength="256" required></label>
    ${action==='invite'?roles+'<small>Members edit all records. Managers also control access.</small>':''}
    ${login?'':'<small>Use 12–256 characters.</small>'}
    <div role="alert"></div><button class="primary">${login?'Sign in':'Save'}</button></form>`
}
function checkText(report){
  if(!report) return 'No integration test recorded yet. Tests use temporary records and remove them automatically.'
  const source=report.retry?'Automatic retry':report.release?'Automatic · Suite update '+report.release:'Manual'
  const when=report.at?' · '+new Date(report.at).toLocaleString():''
  const outcome=report.error?'Failed. '+report.error:
    `Passed. Test task #${report.initial} stayed open on retry and closed on completion. Training credited ${report.hours} hours and linked renewal #${report.next} for ${fmt(report.renewal,true)}. Test records removed.`
  return source+when+' — '+outcome
}
function showCheck(){
  const result=$('#check-result')
  if(!result || !data.integration) return
  const {running,last,retryAt}=data.integration
  const button=$('[data-action="integration-check"]')
  if(button) button.disabled=running
  const next=retryAt?' Next automatic retry at '+new Date(retryAt).toLocaleString()+'.':''
  const text=(running?'Checking Workflow… ':'')+checkText(last)+next
  if(result.textContent!==text) result.textContent=text
}
function account(){
  const {user,team,workflow:w}=data
  dialog.classList.add('wide')
  show('Account &amp; suite',`<div class="account"><p>${esc(user.login)} · ${user.role}</p>
    <div class="actions">${btn('password','Change password','outline')}${btn('logout','Sign out','outline')}</div>
    <h3>Workflow</h3>${w.enabled?`<p>${esc(w.duty)} · ${w.pending} pending · ${esc(w.issue || (w.last?'Last connected '+new Date(w.last).toLocaleString():'Connecting…'))}</p>
    <div class="actions"><a href="${esc(w.url)}" target="_blank" rel="noreferrer">Open Workflow ↗</a>${team.length?btn('sync','Sync now','outline'):''}</div>`:'<p>Manual handoffs. Configure the WF settings on the server for automatic delivery.</p>'}
    ${team.length && (w.enabled || data.integration?.last)?`<h3>Last integration test</h3><div class="integration">
      ${w.enabled?btn('integration-check','Run integration test','outline'):''}
      <p id="check-result" role="status"></p>
    </div>`:''}
    ${data.backup?'<h3>Central Storage Backup</h3><p>'+esc(data.backup)+'</p>':''}
    <h3>Business Suite</h3><div class="actions">${Object.entries(data.links).filter(([name])=>name!=='Workflow'||!w.enabled)
      .map(([name,url])=>`<a target="_blank" rel="noreferrer" href="${esc(url)}">${name} ↗</a>`).join('')}</div>
    ${team.length?`<header><h3>Training users</h3>${btn('invite','Add account','primary')}</header>
    ${table(['Username','Role','Access',''],team.map(u=>[esc(u.login),u.role,u.active?'Active':'Disabled',
      u.login===user.login?'You':btn('toggle:'+u.login,u.active?'Disable':'Enable','outline')]))}`:''}
    <div role="alert"></div></div>`)
  showCheck()
  scheduleSessionCheck()
}
function render(){
  if(!data.user){
    window.suiteDrafts?.stop()
    dialog.close()
    dialog.innerHTML=''
    $('nav').innerHTML=''
    $('#mode').textContent='Private workspace'
    $('main').innerHTML=`<section class="panel signin"><div class="eyebrow">Continuing education &amp; training</div>
      <h1>${data.setup?'Create first manager':'Sign in'}</h1><p>Use your Training account.</p>
      ${credentials(data.setup?'setup':'login')}</section>`
    return
  }
  $('nav').innerHTML=Object.keys(paths).slice(0,5).map(k=>btn(k,icon(k)+k,k===page?'active':'')).join('')
  $('#mode').textContent=data.demo?'Sample data · resets on exit':'Signed in as '+data.user.login
  if(!data.demo) $('nav').innerHTML+=btn('account','Account')
  const primary=!data.people.length||page==='People'?['person','Add person']:!data.courses.length||page==='Courses'?['course','Add course']:['assign','Assign training']
  $('main').innerHTML=`<header><div><div class="eyebrow">Continuing education &amp; training</div><h1>${page}</h1><small>${fmt(data.today,true)}</small></div>
  <div class="actions">${page==='Overview'?'':btn('export',icon('export')+'CSV','outline')}${btn(primary[0],icon('plus')+primary[1],'primary')}</div></header>
  ${page==='Overview'?overview():`<section class="panel"><header><input type="search" placeholder="Search ${page.toLowerCase()}…" aria-label="Search" value="${esc(query)}">
  ${page==='Assignments'?'<select aria-label="Filter status"><option value="">All statuses</option>'+states.map(s=>'<option '+(filter===s?'selected':'')+'>'+s+'</option>').join('')+'</select>':''}</header><div id="results">${results()}</div></section>`}`
  if(!data.demo && data.user.role!=='viewer'){
    window.suiteDrafts?.start(['Continuing Education & Training',data.user.login,data.user.role,data.workspace],data.version,{
      actions:['person','course','assign','record'],
      open({action,record}){
        if(action==='record' && !data.assignments.some(a=>String(a.id)===record)) return false
        if(action==='assign' && (!data.courses.length || !data.people.length)) return false
        dialog.classList.remove('wide')
        form(action,Number(record))
        return true
      },
      after(editor){
        if(editor.dataset.draft==='record') editor.elements.hours.disabled=editor.elements.outcome.value!=='Passed'
      }
    })
  }else window.suiteDrafts?.stop()
}
function show(title,html){
  dialog.innerHTML=`<header><h2>${title}</h2>${btn('close','Close','link')}</header>${html}`
  if(!dialog.open) dialog.showModal()
}
function form(action,id){
  const field=(label,key,type='text',attrs='')=>`<label>${label}<input name="${key}" type="${type}" ${attrs} ${key==='company'?'':'required'}></label>`
  const hours=(v)=>field('CE hours','hours','number',`min="0" max="8760" step=".01" value="${v}"`)
  const select=(label,key,list,selected)=>`<label>${label}<select name="${key}" required><option value="">Choose…</option>${list.map(x=>`<option value="${x.id}" ${selected===x.id?'selected':''}>${esc(x.name)}${key==='person'?' #'+x.id:''}</option>`).join('')}</select></label>`
  let html='',title=''
  if(action==='person'){
    title='Add person'
    html=field('Full name','name')+field('Role','role')+field('Contractor company (optional)','company')+field('Annual CE goal in hours (0 for none)','goal','number','value="0" min="0" step=".01"')
  }else if(action==='course'){
    title='Add course'
    html=field('Course title','name')+hours(1)+field('Renew after days (0 for one time)','days','number','min="0" max="3650" value="0"')
  }else if(action==='assign'){
    if(!data.people.length) return form('person')
    title='Assign training'
    html=select('Learner','person',data.people)+select('Course','course',data.courses,id)+field('Due date','due','date')
  }else{
    title='Record assessment'
    const a=data.assignments.find(x=>x.id===id), c=course(a.course)
    html=`<b>${esc(person(a.person).name)} · ${esc(c.name)}</b>
    <input type="hidden" name="assignment" value="${id}">${field('Assessment date','day','date',`value="${data.today}" max="${data.today}"`)}
    <label>Result<select name="outcome"><option>Passed</option><option>Needs retry</option></select></label>
    ${hours(c.hours)}${field('Instructor or provider','instructor')}${field('Certificate ID or evidence reference','evidence')}
    <small>Retries earn no hours and keep the existing deadline. Saved assessments are permanent.</small>
    ${data.workflow.enabled?'<small>Workflow handoffs are automatic.</small>':btn('draft:'+id,'Prepare Workflow task','outline')}`
  }
  show(title,`<form data-draft="${action}" data-record="${action==='record'?id:''}"><input type="hidden" name="action" value="${action}">${html}<div role="alert"></div><button class="primary">Save</button></form>`)
}
function download(){
  const list=rows()
  const lines={
    Assignments:[['Learner ID','Name','Course','Due','Last pass','Status'],r=>[r.person,person(r.person).name,course(r.course).name,r.due,r.passed,status(r,data.today)]],
    People:[['ID','Name','Role','Contractor','Annual goal',year()+' hours'],p=>[p.id,p.name,p.role,p.company,p.goal,earned(data.records,p.id,year())]],
    Courses:[['ID','Course','Hours','Renewal days'],c=>[c.id,c.name,c.hours,c.days]],
    History:[['Date','Learner ID','Name','Course','Result','Hours','Instructor','Evidence','Renew by'],r=>[r.day,r.person,person(r.person).name,course(r.course).name,r.outcome,r.hours,r.instructor,r.evidence,r.renewal]]
  }[page]
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\uFEFF',csv([lines[0],...list.map(lines[1])])],{type:'text/csv'}))
  a.download='Training-'+page+'-'+data.today+'.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
document.addEventListener('click',async e=>{
  const command=e.target.closest('[data-action]')?.dataset.action
  if(!command) return
  const [action,key]=command.split(':'),id=Number(key)
  if(action==='account'){
    try{await request();render();if(data.user) account()}
    catch{$('#notice').textContent='Could not refresh the account. Reload and try again.'}
    return
  }
  if(action==='integration-check'){
    const button=e.target.closest('button')
    const result=$('#check-result')
    button.disabled=true
    result.textContent='Checking the connected Workflow server…'
    try {
      const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action})})
      const report=await response.json()
      if(!response.ok) throw Error(report.error)
      if(!report.cleaned) throw Error('Cleanup could not be confirmed.')
      result.textContent=checkText(report)
    }catch(err){result.textContent=err.message}
    finally{button.disabled=false;await checkSession()}
    return
  }
  if(['sync','toggle','logout'].includes(action)){
    e.target.disabled=true
    try{
      await request({action,login:key,active:key?!data.team.find(u=>u.login===key).active:undefined})
      render()
      if(data.user) account()
    }catch(err){if(dialog.open) dialog.querySelector('[role=alert]').textContent=err.message}
    finally{e.target.disabled=false}
    return
  }
  if(action==='invite'||action==='password'){
    dialog.classList.remove('wide')
    return show(action==='invite'?'Add account':'Change password',credentials(action))
  }
  if(action==='close') return dialog.close()
  if(action==='export') return download()
  if(action==='print'){
    const copy=document.createElement('article')
    copy.innerHTML=dialog.innerHTML
    document.body.append(copy)
    try{window.print()}finally{copy.remove()}
    return
  }
  if(action==='profile'){
    const p=person(id)
    dialog.classList.add('wide')
    show(esc(p.name)+' · #'+id,`<p>${esc(p.role)} · ${esc(p.company)||'Employee'}</p><h3>${year()} education hours</h3>${progress(p)}
      <h3>Assignments</h3>${assignments(data.assignments.filter(a=>a.person===id))}
      <h3>Assessment history</h3>${history(data.records.filter(r=>r.person===id))}${btn('print','Print transcript','primary')}`)
    return
  }
  if(action==='draft'){
    const a=data.assignments.find(r=>r.id===id)
    const draft='Review training #'+id+' — '+course(a.course).name+'\nLearner #'+a.person+' · '+(a.due?'Due '+a.due:'No deadline')+'\nConfirm attendance and return evidence to the training coordinator.'
    const button=e.target.closest('button')
    button.outerHTML=`<label>Copy into a new Workflow task. Nothing is sent.<textarea rows="5" readonly>${esc(draft)}</textarea></label>`
    $('textarea').select()
    return
  }
  dialog.classList.remove('wide')
  if(['assign','record','person','course'].includes(action)) return form(action,id)
  page=action==='filter'?'Assignments':action
  filter=key||''
  query=''
  render()
  window.scrollTo(0,0)
})
document.addEventListener('input',e=>{
  if(e.target.closest('#drafts')) return
  if(e.target.matches('main input[type=search]')) query=e.target.value
  else if(e.target.matches('main select')) filter=e.target.value
  else if(e.target.name==='outcome') {
    $('input[name=hours]').disabled=e.target.value!=='Passed'
    return
  } else return
  $('#results').innerHTML=results()
})
async function request(payload){
  const response=await fetch('/api',payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})
  const result=await response.json()
  if(!response.ok){
    if(response.status===401 && data?.user){data={user:null};render()}
    throw Error(result.error)
  }
  data=result
  scheduleSessionCheck()
}
document.addEventListener('submit',async e=>{
  e.preventDefault()
  const form=e.target
  const save=form.querySelector('.primary')
  save.disabled=true
  try{
    const payload=Object.fromEntries(new FormData(form))
    await request({...payload,version:data.version})
    window.suiteDrafts?.discard(form)
    dialog.close()
    page={assign:'Assignments',person:'People',course:'Courses',record:'History'}[payload.action]||'Overview'
    query=filter=''
    render()
    if(payload.action==='invite') account()
    $('#notice').textContent='Saved'
    clearTimeout(timer)
    timer=setTimeout(()=>$('#notice').textContent='',2400)
  }catch(err){
    if(form.isConnected) form.querySelector('[role=alert]').textContent=err.message
  }finally{save.disabled=false}
})
window.suiteEditor={busy:()=>!!document.querySelector('button:disabled.primary')}
window.addEventListener('suite-reconnected',()=>location.reload())
try{await request();render()}catch(e){$('main').textContent='Unable to load records. Check the server and reload.'}

// Keep the session heartbeat, checking sooner while a handoff is in flight.
// Update status in place so searches, scroll position and open forms survive.
function scheduleSessionCheck(){
  clearTimeout(sessionTimer)
  if(!data?.user || data.demo) return
  const w=data.workflow
  const watching=page==='Overview' || (dialog.open && $('#check-result'))
  sessionTimer=setTimeout(checkSession,w.syncing?500:data.integration?.running?1000:w.pending || watching?5000:30000)
}
async function checkSession(){
  const snapshot=data
  try{
    const response=await fetch('/session',{signal:AbortSignal.timeout(8000)})
    if(!response.ok) return
    const session=await response.json()
    if(snapshot!==data) return
    if(session.user?.login!==data.user.login) return location.reload()
    if(!session.workflow) return
    data.workflow=session.workflow
    data.integration=session.integration
    data.integrationWarning=session.integrationWarning
    const warning=$('#integration-warning')
    if(warning) warning.hidden=!data.integrationWarning
    showCheck()
    for(const label of document.querySelectorAll('[data-task]')){
      const text=taskLabel(Number(label.dataset.task))
      if(label.textContent!==text) label.textContent=text
    }
  }catch{ /* Retry when the local server returns. */ }
  finally{if(snapshot===data) scheduleSessionCheck()}
}
