import {kinds,priorities,shift} from './domain.js'

const $=s=>document.querySelector(s)
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const options=values=>values.map(v=>`<option>${esc(v)}</option>`).join('')
const fmt=(d,full=false)=>new Date(d+'T12:00:00').toLocaleDateString('en-US',
  {month:full?'long':'short',day:'numeric',year:'numeric',weekday:full?'long':undefined})
let state,filter=0,visible=[],history=false,busy=false
const modal=$('dialog')
$('#kind').innerHTML='<option value="">All types</option>'+options(kinds)

async function api(change) {
  const res=await fetch('/api',change?{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...change,version:state.version})}:{})
  const data=await res.json()
  if(!res.ok) throw Error(data.error)
  state=data
}

const stats=[
  ['Active records','M5 4h14v17H5Z M9 2h6v4H9Z M9 11h6 M9 15h4',r=>r.status!=='Closed'],
  ['Overdue','M12 3 2 21h20Z M12 10v4 M12 17v.2',r=>r.status!=='Closed'&&r.due<state.today],
  ['Due within 7 days','M3 5h18v16H3Z M7 3v4 M17 3v4 M3 10h18 M8 15l3 3 5-5',
    r=>r.status!=='Closed'&&r.due>=state.today&&r.due<=shift(state.today,7)],
  ['Closed','M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7 12l4 4 6-8',r=>r.status==='Closed']
]
function timeline(events) {
  return events.map(e=>`<article><button data-id="${e.id}">${e.id}</button> <b>${esc(e.label)}</b>
    <small>${new Date(e.at).toLocaleString()}</small><p>${esc(e.note)}</p></article>`).join('')||'<p>No activity yet.</p>'
}
function render(){
  $('#mode').textContent=state.demo?'Demo · resets on exit':'Local workspace'
  $('#today').textContent=fmt(state.today,true)
  $('h1').textContent=history?'Activity log':'Safety register'
  $('#log').setAttribute('aria-pressed',history)
  $('#register').setAttribute('aria-pressed',!history)
  $('#list').hidden=$('#stats').hidden=history
  $('#events').hidden=!history
  if(history) {
    $('#events').innerHTML=timeline(state.events)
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
$('#register').onclick=()=>{history=false;render()}
$('#log').onclick=()=>{history=true;render()}
function panel(html){
  $('#panel').innerHTML=html
  $('#warning').textContent=''
  if(!modal.open) modal.showModal()
  modal.scrollTop=0
  $('#dialogTitle').focus()
}
$('#dismiss').onclick=()=>modal.close()
function newRecord(){
  panel(`<h2 tabindex="-1" id="dialogTitle">New record</h2>
  <form id="new" data-draft="new">
  <label>Type<select name="kind">${options(kinds)}</select></label>
  <label>Priority<select name="priority">${options(priorities)}</select></label>
  <label class="wide">Title<input required name="title" maxlength="110"></label>
  <label>Location<input name="area" required maxlength="80"></label>
  <label>Owner<input name="owner" required maxlength="80"></label>
  <label>Record date<input required type="date" name="occurred" value="${state.today}" max="${state.today}"></label>
  <label>Due date<input required type="date" name="due"></label>
  <label class="wide" hidden id="repeat">Repeat after closure<select name="repeat">
  <option value="0">Once</option>${[7,30,90,365].map(n=>`<option value="${n}">Every ${n} days</option>`).join('')}</select></label>
  <label class="wide">Related reference (optional)<input name="ref" placeholder="Equipment, order or document ID" maxlength="80"></label>
  <label class="wide">Details and follow-up<textarea name="description" required maxlength="1200"></textarea></label>
  <button class="wide primary">Save record</button></form>`)
  $('#new select').onchange=e=>{
    $('#repeat').hidden=!['Obligation','Inspection'].includes(e.target.value)
    $('#repeat select').value='0'
  }
}
$('#add').onclick=newRecord
function detail(id){
  const r=state.rows.find(r=>r.id===id)
  const active=r.status!=='Closed'
  panel(`<small>${id} · ${r.kind} · ${r.status}</small><h2 tabindex="-1" id="dialogTitle">${esc(r.title)}</h2>
    <dl>${Object.entries({Owner:r.owner,Location:r.area,Priority:r.priority,Recorded:fmt(r.occurred),
    Due:fmt(r.due),Reference:r.ref,Repeat:r.repeat?'After '+r.repeat+' days':'',Workflow:r.task?'Task #'+r.task:''})
    .filter(([,v])=>v).map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${[r.previous,r.next].filter(Boolean).map(n=>`<button data-id="${n}">Related · ${n}</button>`).join('')}
    <p>${esc(r.description)}</p>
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
    ${state.connected&&!r.task?`<button id="send">Send review to Workflow</button>`:''}`:''}
    <h3>Activity</h3>${timeline(state.events.filter(e=>e.id===id))}`)
  if($('#send')) $('#send').onclick=()=>{
    if(confirm('Send '+id+', due date and urgency to the site admin at '+state.site+'?')) save({action:'handoff',id})
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(b?.dataset.id) detail(b.dataset.id)
  if(b?.dataset.filter!==undefined) reset(+b.dataset.filter)
})
modal.onsubmit=e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.target))
  if(e.target.id==='new') save({...data,repeat:+data.repeat,action:'create'},e.target)
  else save({...data,id:e.target.dataset.idRecord,action:e.submitter.value},e.target)
}
async function save(change,form){
  if(busy) return
  busy=true
  $('#warning').textContent='Saving…'
  try{
    await api(change)
    if(form) window.suiteDrafts?.discard(form)
    startDrafts()
    if(change.action==='create'){history=false;reset();detail(state.rows.at(-1).id)}
    else {render();detail(change.id)}
  }catch(e){$('#warning').textContent=e.message}
  finally{busy=false}
}
$('#export').onclick=()=>{
  const rows=history?state.events:visible
  const fields=history?['id','at','label','note']:['id','kind','title','area','priority','owner','occurred','due','status','closed','ref','description','repeat','task']
  const cell=v=>'"'+String(v??'').replace(/^(?=\s*[=+@-]|[\t\r\n])/,"'").replaceAll('"','""')+'"'
  const csv=[fields.join(','),...rows.map(r=>fields.map(k=>cell(r[k])).join(','))].join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv'}))
  a.download='safety-'+(history?'activity':'register')+'-'+state.today+'.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
window.suiteEditor={busy:()=>busy}
function startDrafts(){
  if(state.demo) return
  window.suiteDrafts?.start(['Compliance & Safety','local',state.workspace],state.version,{
    actions:['new','note','revise'],
    open({action,record}){
      if(action==='new') newRecord()
      else {
        if(!state.rows.some(r=>r.id===record && r.status!=='Closed')) return false
        detail(record)
      }
      return true
    },
    after(form){
      if(form.id==='new') $('#repeat').hidden=!['Obligation','Inspection'].includes(form.elements.kind.value)
    }
  })
}
try{await api();render();startDrafts()}catch(e){$('#error').textContent=e.message}
