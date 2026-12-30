import {kinds,priorities,shift} from './domain.js'
import {account,alone,caseSection,checklistSection,chemicals,esc,fmt,forms,injuries,logCsv,recover,recoveryCode,signIn,training} from './pages.js'
import {notices,results} from './rules.js'
import {changeText,lastSwitch,planSwitch} from './switching.js'

const $=s=>document.querySelector(s)
const options=values=>values.map(v=>`<option>${esc(v)}</option>`).join('')
let state,filter=0,visible=[],page='register',year,busy=false
const modal=$('dialog'), gate=$('#gate')
const titles={register:'Safety register',injuries:'Injury log',training:'Training',chemicals:'Chemicals',log:'Activity log'}
$('#kind').innerHTML='<option value="">All types</option>'+options(kinds)

async function api(change) {
  const res=await fetch('/api',change?{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...change,version:state.version})}:{})
  const data=await res.json()
  if(data.signedOut) askSignIn()
  if(!res.ok) throw Error(data.error)
  state={...data,outside:state?.outside}
}
// The Training app may be slow or closed, so the register never waits for it.
async function readTraining(){
  if(!state.linked) return
  try {state.outside=await (await fetch('/api/training')).json()}
  catch {state.outside={issue:'Training could not be read. Refresh to try again.'}}
  render()
}

const stats=[
  ['Active records','M5 4h14v17H5Z M9 2h6v4H9Z M9 11h6 M9 15h4',r=>r.status!=='Closed'],
  ['Overdue','M12 3 2 21h20Z M12 10v4 M12 17v.2',r=>r.status!=='Closed'&&r.due<state.today],
  ['Due within 7 days','M3 5h18v16H3Z M7 3v4 M17 3v4 M3 10h18 M8 15l3 3 5-5',
    r=>r.status!=='Closed'&&r.due>=state.today&&r.due<=shift(state.today,7)],
  ['Closed','M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7 12l4 4 6-8',r=>r.status==='Closed']
]
function timeline(events) {
  return events.map(e=>`<article>${e.id?`<button data-id="${e.id}">${e.id}</button> `:''}<b>${esc(e.label)}</b>
    <small>${new Date(e.at).toLocaleString()}${e.by?' · '+esc(e.by):''}</small><p>${esc(e.note)}</p></article>`).join('')||'<p>No activity yet.</p>'
}
function render(){
  $('#mode').textContent=state.practice?'Practice copy · empty again when it stops':'Demo · resets on exit'
  $('#mode').hidden=!state.demo
  $('#account').textContent=state.user.login
  $('#account').hidden=state.demo
  $('nav [data-page=injuries]').hidden=!state.user.injuries
  $('#today').textContent=fmt(state.today,true)
  $('h1').textContent=titles[page]
  for(const button of document.querySelectorAll('nav button')) button.setAttribute('aria-pressed',button.dataset.page===page)
  $('#list').hidden=$('#stats').hidden=page!=='register'
  $('#events').hidden=page!=='log'
  $('#add').hidden=['training','chemicals'].includes(page)
  $('#page').hidden=!['injuries','training','chemicals'].includes(page)
  $('#export').hidden=!['register','log'].includes(page)
  $('#notices').innerHTML=(alone(state)?'<button data-recovery>You are the only owner. Make a recovery code, in case you forget your password</button>':'')+notices(state).filter(n=>page==='register'||n.page===page).map(n=>
    `<button class="${n.level}" ${n.id?`data-id="${n.id}"`:`data-page="${n.page}"`}>${esc(n.text)}</button>`).join('')
  if(page==='log') {
    $('#events').innerHTML=(state.user.role==='owner' && lastSwitch(state.imports)?'<p><button data-undo-import>Undo the last import</button></p>':'')+timeline(state.events)
    return
  }
  if(page!=='register') {
    year??=state.today.slice(0,4)
    $('#page').innerHTML={injuries:()=>injuries(state,year),training:()=>training(state),chemicals:()=>chemicals(state)}[page]()
    return
  }
  $('#stats').innerHTML=stats.map(([label,path,test],i)=>`<button data-filter="${i}" aria-pressed="${filter===i}">
    <svg viewBox="0 0 24 24"><path d="${path}"/></svg><span>${label}<b>${state.rows.filter(test).length}</b></span></button>`).join('')
  const q=$('#search').value.trim().toLowerCase()
  const kind=$('#kind').value,status=$('#status').value
  visible=state.rows.filter(r=>(filter===null||stats[filter][2](r))&&(!kind||kind===r.kind)&&
    (!status||status===r.status)&&[r.title,r.owner,r.area,r.id,r.ref,r.description].join(' ').toLowerCase().includes(q))
    .sort((a,b)=>a.due.localeCompare(b.due))
  $('#records').innerHTML=visible.length?`<div class="row labels"><span>Record</span><span>Type</span><span>Priority</span><span>Owner</span><span>Due date ↑</span><span>Status</span></div>`+
    visible.map(r=>`<button class="row" data-id="${r.id}">
      <span>${esc(r.title)}<small>${r.id} &nbsp;·&nbsp; ${esc(r.area)}</small></span>
      <span>${r.kind}</span><span class="${r.priority}">● &nbsp;${r.priority}</span>
      <span>${esc(r.owner)}</span><span class="${stats[1][2](r)?'late':''}">${fmt(r.due)}${stats[1][2](r)?'<small>Overdue</small>':''}</span>
      <span><em class="${r.status.split(' ')[0]}">${r.status}</em></span><i>›</i></button>`).join(''):
    '<p class="empty">'+(state.rows.length?'No matching records. Reset filters to see all records.':'Add your first record with New record.')+'</p>'
}
function reset(value=null){
  filter=value
  $('#kind').value=$('#status').value=$('#search').value=''
  render()
}
$('#clear').onclick=()=>reset()
$('#kind').onchange=$('#search').oninput=render
$('#status').onchange=()=>{filter=null;render()}
function show(next){
  page=next
  render()
  if(next==='training') readTraining()
}
function panel(html){
  $('#panel').innerHTML=html
  $('#warning').textContent=''
  if(!modal.open) modal.showModal()
  modal.scrollTop=0
  $('#dialogTitle').focus()
}
$('#dismiss').onclick=()=>modal.close()
const repeats={7:'7 days after closing',30:'30 days after closing',90:'90 days after closing',365:'365 days after closing',
  m1:'Every month',m3:'Every 3 months',m6:'Every 6 months',m12:'Every year'}
function newRecord(source='',title=''){
  const from=state.rows.find(r=>r.id===source)
  panel(`<h2 tabindex="-1" id="dialogTitle">${from?'Action from '+source:'New record'}</h2>
  <form id="new" data-draft="new" data-record="${source}">
  <label>Type<select name="kind">${options(kinds)}</select></label>
  <label>Priority<select name="priority">${options(priorities)}</select></label>
  <label class="wide">Title<input required name="title" maxlength="110"></label>
  <label>Location<input name="area" required maxlength="80"></label>
  <label>Owner<input name="owner" required maxlength="80"></label>
  <label>Record date<input required type="date" name="occurred" value="${state.today}" max="${state.today}"></label>
  <label>Due date<input required type="date" name="due"></label>
  <label class="wide" hidden id="repeat">Repeat<select name="repeat">
  <option value="0">Once</option>${Object.entries(repeats).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><small>Monthly and yearly reviews keep to the day of the due date.</small></label>
  <label class="wide">Related reference (optional)<input name="ref" placeholder="Equipment, order or document ID" maxlength="80"></label>
  <label class="wide">Details and follow-up<textarea name="description" required maxlength="1200"></textarea></label>
  <small class="wide" data-when="kind=Incident">Everyone who signs in can read this. Leave out who was hurt and how. That goes in the injury check.</small>
  <label class="wide" data-when="kind=Inspection">Checklist (optional), one item per line<textarea name="items" maxlength="5000"></textarea></label>
  <button class="wide primary">Save record</button></form>`)
  if(from) {
    $('#new [name=kind]').value='Action'
    $('#new [name=area]').value=from.area
    $('#new [name=title]').value=title.slice(0,110)
  }
  else if(page==='injuries') $('#new [name=kind]').value='Incident'
  $('#new select').onchange=e=>{
    $('#repeat').hidden=!['Obligation','Inspection'].includes(e.target.value)
    $('#repeat select').value='0'
  }
  conditions()
}
$('#add').onclick=()=>newRecord()
function detail(id){
  const r=state.rows.find(r=>r.id===id)
  const active=r.status!=='Closed'
  panel(`<small>${id} · ${r.kind} · ${r.status}</small><h2 tabindex="-1" id="dialogTitle">${esc(r.title)}</h2>
    <dl>${Object.entries({Owner:r.owner,Location:r.area,Priority:r.priority,Recorded:fmt(r.occurred),
    Due:fmt(r.due),Reference:r.ref,Repeat:r.months?repeats['m'+r.months]:r.repeat?r.repeat+' days after closing':'',Workflow:r.task?'Task #'+r.task:''})
    .filter(([,v])=>v).map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${[r.previous,r.next,r.source].filter(Boolean).map(n=>`<button data-id="${n}">Related · ${n}</button>`).join('')}
    ${state.rows.filter(a=>a.source===id).map(a=>`<button data-id="${a.id}">Action · ${a.id} · ${a.status}</button>`).join('')}
    <p>${esc(r.description)}</p>
    ${checklistSection(r)}
    ${r.kind==='Incident'?caseSection(r,state)+'<h3>Follow-up</h3>':''}
    ${active?`<form data-draft="note" data-record="${id}" data-id-record="${id}">
    <label class="wide">Progress note or closure evidence<textarea name="note" maxlength="1200" required></textarea></label>
    <div class="wide actions"><button value="note">Add note</button>
    ${r.status==='Open'?'<button value="start">Start work</button>':''}
    <button class="primary" value="close">Close record</button></div></form>
    <details><summary>Change owner or due date</summary><form data-draft="revise" data-record="${id}" data-id-record="${id}">
    <label>Owner<input name="owner" maxlength="80" value="${esc(r.owner)}" required></label>
    <label>Due date<input name="due" type="date" value="${r.due}" required></label>
    <label class="wide">Reason<input name="note" maxlength="1200" required></label>
    ${r.task?'<small class="wide">Update the Workflow task separately.</small>':''}
    <button class="wide" value="revise">Save changes</button></form></details>
    <button data-source="${id}">Add action</button>
    ${state.connected&&!r.task?`<button id="send">Send review to Workflow</button>`:''}`:''}
    <h3>Activity</h3>${timeline(state.events.filter(e=>e.id===id))}`)
  if($('#send')) $('#send').onclick=()=>{
    if(confirm('Send '+id+', due date and urgency to the site admin at '+state.site+'?')) save({action:'handoff',id})
  }
}
// Activity entries can also point at people, training, chemicals and hours.
const home={EMP:'training',TRN:'training',CERT:'training',CHEM:'chemicals',YEAR:'injuries'}
function openForm(name,record,extra){
  panel(forms[name](state,record,extra))
  conditions()
}
// Shows only the questions that follow from the answers so far.
function conditions(){
  for(const part of document.querySelectorAll('#panel [data-when]')) {
    const [name,value]=part.dataset.when.split('=')
    part.hidden=part.closest('form').elements[name].value!==value
  }
}
modal.onchange=conditions
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b) return
  if(b.dataset.page) return show(b.dataset.page)
  if(b.dataset.gate) return $('#gate').innerHTML=(b.dataset.gate==='forgot'?recover:signIn.bind(null,false))($('#gate [name=login]').value)
  if(b.id==='written') return modal.close()
  if(b.id==='account' || b.dataset.recovery!==undefined) return panel(account(state))
  if(b.dataset.account) return manage({action:b.dataset.account,login:b.dataset.login,active:b.dataset.active==='yes'})
  if(b.dataset.source) return newRecord(b.dataset.source,b.dataset.title)
  if(b.dataset.form) return openForm(b.dataset.form,b.dataset.form==='year'?year:b.dataset.record,b.dataset.severe)
  if(b.dataset.id) {
    const target=home[b.dataset.id.split('-')[0]]
    if(target) show(target)
    else detail(b.dataset.id)
  }
  if(b.dataset.filter!==undefined) reset(+b.dataset.filter)
  if(b.id==='print') print()
  if(b.id==='logCsv') download('injury-log-'+year+'.csv',logCsv(state,year))
})
$('#page').onchange=e=>{
  if(e.target.id==='year'){year=e.target.value;render()}
}
modal.onsubmit=e=>{
  e.preventDefault()
  const fields=new FormData(e.target), data=Object.fromEntries(fields)
  if(e.target.dataset.account) return manage({login:e.target.dataset.login,...data,action:e.target.dataset.account})
  if(e.target.id==='new') {
    const months=data.repeat.startsWith('m')?+data.repeat.slice(1):0
    save({...data,months,repeat:months?0:+data.repeat,items:data.kind==='Inspection'?data.items:'',
      source:e.target.dataset.record,action:'create'},e.target)
  }
  else {
    if(fields.has('people')) data.people=fields.getAll('people')
    if(e.submitter.value==='marks') {
      const marks=[...e.target.querySelectorAll('.check')].map((_,i)=>({result:data['result-'+i],note:data['note-'+i]}))
      return save({id:e.target.dataset.idRecord,action:'marks',marks},e.target)
    }
    save({...data,id:e.target.dataset.idRecord,action:e.submitter.value},e.target)
  }
}
// Opens over whatever is on the page, so that a form someone is filling in survives.
function askSignIn(setup=false){
  if(gate.open) return
  gate.innerHTML=signIn(setup,state?.user?.login)
  gate.showModal()
}
// Browsers let a second Escape close any dialog, so open it again until someone signs in.
gate.onclose=()=>{if(gate.innerHTML) gate.showModal()}
gate.onsubmit=async e=>{
  e.preventDefault()
  if(busy) return
  const {login,password,again,code}=Object.fromEntries(new FormData(e.target)), action=e.submitter.value
  const alert=gate.querySelector('[role=alert]')
  if(action==='setup' && password!==again) return alert.textContent='The two passwords differ.'
  busy=true
  alert.textContent='Signing in…'
  try{
    const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,login,password,code})})
    const data=await res.json()
    if(!res.ok) throw Error(data.error)
    // Keep the old version number, so a save still notices changes made meanwhile.
    if(data.user.login!==state.user?.login || data.user.role!==state.user.role) return location.reload()
    gate.innerHTML=''
    gate.close()
    $('#warning').textContent='Signed in. Save again.'
  }catch(e){alert.textContent=e.message}
  finally{busy=false}
}
async function manage(change){
  if(busy) return
  busy=true
  $('#warning').textContent='Saving…'
  try{
    await api(change)
    if(!state.user) {
      window.suiteDrafts?.stop()
      return location.reload()
    }
    render()
    if(state.code) {
      panel(recoveryCode(state.code,state.user.login))
      delete state.code
      return
    }
    panel(account(state))
    $('#warning').textContent='Saved.'
  }catch(e){$('#warning').textContent=e.message}
  finally{busy=false}
}
async function save(change,form){
  if(busy) return
  busy=true
  $('#warning').textContent='Saving…'
  try{
    await api(change)
    if(form) window.suiteDrafts?.discard(form)
    startDrafts()
    if(change.action==='create'){page='register';reset();detail(state.rows.at(-1).id)}
    else {
      render()
      if(change.id?.startsWith('CS-')) detail(change.id)
      else modal.close()
    }
  }catch(e){$('#warning').textContent=e.message}
  finally{busy=false}
}
function download(name,rows){
  const cell=v=>'"'+String(v??'').replace(/^(?=\s*[=+@-]|[\t\r\n])/,"'").replaceAll('"','""')+'"'
  const csv=rows.map(r=>r.map(cell).join(',')).join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv'}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('#export').onclick=()=>{
  const log=page==='log', rows=log?state.events:visible
  const fields=log?['id','at','by','label','note']:['id','kind','title','area','priority','owner','occurred','due','status','closed','ref','description','repeat','months','checklist','task','source']
  download('safety-'+(log?'activity':'register')+'-'+state.today+'.csv',[fields,...rows.map(r=>fields.map(k=>k==='checklist'?r.items?.map(i=>i.text+': '+(results[i.result]??'Not answered')+(i.note?' ('+i.note+')':'')).join('; '):r[k]))])
}
window.suiteEditor={busy:()=>busy}
function startDrafts(){
  if(state.demo) return
  window.suiteDrafts?.start(state.drafts,state.version,{
    actions:['new','note','revise','marks','items','person','course','chemical'],
    open({action,record}){
      const lists={person:'people',course:'courses',chemical:'chemicals'}
      if(action==='new') {
        if(record && !state.rows.some(r=>r.id===record)) return false
        newRecord(record)
      } else if(lists[action]) {
        if(record && !state.library[lists[action]].some(i=>i.id===record)) return false
        openForm(action,record)
      } else {
        if(!state.rows.some(r=>r.id===record && r.status!=='Closed')) return false
        detail(record)
      }
      return true
    },
    after(form){
      if(form.id==='new') $('#repeat').hidden=!['Obligation','Inspection'].includes(form.elements.kind.value)
      conditions()
    }
  })
}
// The Switch to B.A.R.T.A guide opens this page and hands over the records it checked. Both pages are on this
// computer. It can only fill in this review: the owner signed in here decides.
let guide,given
const visit=String(Math.random())
const tell=message=>guide?.source.postMessage({barta:'switch',app:'safety',...message},guide.origin)
window.addEventListener('message',event=>{
  if(!window.opener || event.source!==window.opener || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(event.origin) || event.data?.barta!=='switch') return
  guide=event
  if(event.data.hello) tell({ready:!!state?.user && !gate.open,page:visit})
  else if(event.data.batch && state?.user) {given=event.data.batch;given.undo?reviewUndo():reviewImport()}
})
const count=(n,one)=>n+' '+one+(n===1?'':'s')
const some=rows=>'<p>'+rows.slice(0,12).map(esc).join('<br>')+(rows.length>12?'<br>and '+(rows.length-12)+' more':'')+'</p>'
function reviewImport(){
  if(state.user.role!=='owner') {
    tell({refused:'Only an owner can import records in Compliance & Safety. Ask an owner to sign in.'})
    return panel('<h2 tabindex="-1" id="dialogTitle">You can’t import here</h2><p>Only an owner can import records.</p>')
  }
  let plan
  try{plan=planSwitch(state,given)}
  catch(e){return panel('<h2 tabindex="-1" id="dialogTitle">These records can’t be read</h2><p>'+esc(e.message)+'</p>')}
  const late=plan.add.filter(r=>r.due<state.today).length, work=plan.add.length||plan.change.length
  panel(`<h2 tabindex="-1" id="dialogTitle">Check before importing</h2>
    <p>From <b>${esc(given.source)}</b>: ${count(plan.add.length,'new record')}${plan.change.length?', '+plan.change.length+' changed':''}${plan.same?', '+plan.same+' already here':''}.${late?' '+late+(late===1?' is':' are')+' overdue.':''}</p>
    ${plan.change.length?'<h3>Will be updated</h3>'+some(plan.change.map(changeText)):''}
    ${plan.kept.length?'<h3>Changed in both places, so yours is kept</h3>'+some(plan.kept):''}
    ${work?'<button class="primary" data-do-import>Import these records</button>':'<p>Everything is already here.</p><button class="primary" data-send-totals>Send the totals to the guide</button>'}`)
}
function reviewUndo(){
  const last=lastSwitch(state.imports)
  if(!last) {
    tell({refused:'Compliance & Safety has no import to undo.'})
    return panel('<h2 tabindex="-1" id="dialogTitle">Nothing to undo</h2><p>There is no import to undo.</p>')
  }
  panel(`<h2 tabindex="-1" id="dialogTitle">Undo the last import</h2><p>From <b>${esc(last.source)}</b>, ${new Date(last.at).toLocaleString()}, by ${esc(last.by)}: ${last.added.length} added, ${last.changed.length} updated.</p>
    <p>This removes the records it added and puts back what it changed. Any record with a note, a change or an action since stays, and the activity log names it.</p>
    <button class="primary" data-do-undo="${last.number}">Undo this import</button>`)
}
function imported(){
  tell({done:true,records:state.rows.map(({kind,title,area,due,status})=>({kind,title,area,due,status}))})
  panel('<h2 tabindex="-1" id="dialogTitle">Imported</h2><p>Go back to the guide to compare the totals with your old system.</p>')
}
async function bulk(change,then,review){
  if(busy) return
  busy=true
  $('#warning').textContent='Saving…'
  try{await api(change);render();startDrafts();then()}
  catch(e){
    // Someone else saved something first, so show what would happen now.
    try{await api();render();review()}catch{/* The first reason is shown. */}
    $('#warning').textContent=e.message
  }finally{busy=false}
}
document.addEventListener('click',e=>{
  const t=e.target.closest('button')?.dataset
  if(!t) return
  if('undoImport' in t) reviewUndo()
  if('sendTotals' in t) imported()
  if('doImport' in t) bulk({action:'switchImport',source:given.source,records:given.records},imported,reviewImport)
  if('doUndo' in t) bulk({action:'switchUndo',number:+t.doUndo},()=>{
    const last=state.imports.findLast(i=>i.undone)
    tell({undone:true})
    panel(`<h2 tabindex="-1" id="dialogTitle">Import undone</h2><p>${count(last.removed,'record')} removed.</p>${last.kept.length?'<h3>Used or changed since, so kept</h3>'+some(last.kept):''}`)
  },reviewUndo)
})
try{
  await api()
  $('main').hidden=$('nav').hidden=!state.user
  if(state.user){render();startDrafts();readTraining()}
  else askSignIn(state.setup)
}catch(e){$('#error').textContent=e.message}
