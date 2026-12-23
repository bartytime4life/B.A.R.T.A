const $ = s => document.querySelector(s);
const root = $('#app'), drawer = $('#drawer');
const apps = {sales:'Sales',desk:'Demand Desk',purchasing:'Purchasing',shipping:'Shipping',ledger:'Accounting',operations:'Operations'};
const statuses = {todo:'To do',doing:'In progress',blocked:'Blocked',done:'Done'};
const priorities = {high:'High',medium:'Medium',low:'Low'};
const paths = {
  queue:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  board:'M3 4h7v16H3zM14 4h7v10h-7z',
  orders:'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10M8 5l9 4',
  feeds:'M3 12h4l3-8 4 16 3-8h4',
  account:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
  sales:'M3 17l6-6 4 4 8-10m-7 0h7v7',
  desk:'M4 19V5m0 14h17M8 15v-4m5 4V6m5 9V9',
  purchasing:'M2 4h3l3 11h10l3-8H6M10 19a1 1 0 1 1-2 0 1 1 0 0 1 2 0m9 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  shipping:'M3 6h11v11H8m-4 0H3V6m11 4h4l3 4v3h-2m-4 0h-1m-6 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0m11 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  ledger:'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6m-6 4h6',
  operations:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v5H3zM14 15h7v5h-7z',
  refresh:'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
  add:'M5 12h14M12 5v14',more:'M9 5l7 7-7 7',close:'M5 5l14 14M5 19 19 5',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  open:'M6 5H4v16h16V5h-2M8 3h8v4H8zM8 12h8M8 16h5',
  late:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  blocked:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M8 12h8',
  done:'M20 6 9 17l-5-5',
  external:'M14 4h6v6m0-6-10 10M10 5H4v15h15v-6',
  site:'M4 21V4h11v17M15 11h5v10M2 21h20M8 8h3M8 12h3M8 16h3'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const options = (dict,sel) => Object.entries(dict).map(([k,v])=>`<option value="${esc(k)}" ${k===sel?'selected':''}>${esc(v)}</option>`).join('');
const badge = (app) => `<span class="app-icon ${app}">${icon(app)}</span>`;
const brand = '<div class="brand"><img src="/mark.svg" width="33" height="33" alt="">Workflow</div>';
const initial = name => `<span class="avatar">${esc(name.slice(0,2).toUpperCase())}</span>`;
const stamp = iso => new Date(iso).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:data.site.time_zone});
const date = iso => !iso ? 'No date' : new Date(iso+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:iso.slice(0,4)!==data.today.slice(0,4)?'numeric':undefined,timeZone:'UTC'});
const dueLabel = t => t.due === data.today ? 'Today' : date(t.due);
const number = value => value == null ? 'Unknown' : value.toLocaleString('en-US');
const isOpen = t => !t.inactive && t.status !== 'done';
const late = t => isOpen(t) && t.due && t.due < data.today;
const taskStatus = t => t.inactive ? 'Inactive' : statuses[t.status];
const status = t => `<span class="status ${t.inactive?'inactive':t.status}">${taskStatus(t)}</span>`;
const priority = t => `<span class="priority ${t.priority}"><i></i>${priorities[t.priority]}</span>`;
const due = t => `<span class="due ${late(t)?'late':''}">${dueLabel(t)}</span>`;
const owner = t => t.owner ? `${initial(t.owner)}<span>${esc(t.owner)}</span>` : '<span class="unassigned">Unassigned</span>';
const refs = arr => arr.map(r=>`<button class="ref" data-search="${esc(r)}">${esc(r)}</button>`).join('');
const writable = () => data.user.role !== 'viewer';
const pages = {queue:'Work queue',orders:'Order flow',feeds:'Connections',account:'My account'};
let data, page='queue', scope='open', layout='list', query='', app='', who='', state='', sort='priority', limit=60;
let noticeTimeout, busy=false, activeTask, stale=false;
const filters = {
  open:['Open tasks',isOpen], late:['Overdue',late],
  blocked:['Blocked',t=>isOpen(t)&&t.status==='blocked'], done:['Completed',t=>!t.inactive&&t.status==='done'],
  inactive:['Inactive',t=>t.inactive], all:['All work',()=>true]
};

async function api(route,body) {
  const response = await fetch('/api/'+route,body===undefined?{}:{
    method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status===401 && data) { data=null; drawer.close(); signIn(false); }
    throw Error(result.error || 'Request failed. Try again.');
  }
  return result;
}

function tell(message) {
  const n=$('#notice');
  n.textContent=message;
  n.hidden=false;
  clearTimeout(noticeTimeout);
  noticeTimeout=setTimeout(()=>n.hidden=true,5000);
}
function failure(error) {
  const node = drawer.open ? drawer.querySelector('[role="alert"]') : $('#app [role="alert"]');
  if (node) { node.textContent=error.message; node.hidden=false; node.scrollIntoView({block:'nearest'}); }
  else tell(error.message);
}
function signIn(setup) {
  root.innerHTML=`<main class="gate"><section>${brand}<h1>${setup?'Set up Workflow':'Welcome back'}</h1>
    <p>${setup?'Create the first administrator on this computer.':'Sign in to open the shared work queue.'}</p>
    <form id="${setup?'setup':'login'}"><label>Login<input required name="login" maxlength="40" autocomplete="username"></label>
    <label>Password<input required type="password" name="password" minlength="12" maxlength="256" autocomplete="${setup?'new':'current'}-password"></label>
    ${setup?'<small>Use at least 12 characters.</small>':''}
    <p hidden role="alert"></p><button class="primary">${setup?'Create administrator':'Sign in'}</button></form></section></main>`;
}
async function init() {
  const {user,setup} = await api('session');
  if (!user) return signIn(setup);
  await refresh();
}
async function refresh() {
  try {
    data=await api('board');
    stale=false;
    render();
  } catch (error) {
    if (data) { stale=true; render(); }
    else if (!$('#login') && !$('#setup')) root.innerHTML='<main class="gate"><section>'+brand+'<p role="alert"></p><button data-act="retry">Retry</button></section></main>';
    throw error;
  }
}
function reset(next='open') {
  query=app=who=state=''; scope=next; limit=60;
}
function navigate(next) {
  page=next; reset(); drawer.close(); render(); window.scrollTo(0,0);
}
function nav() {
  const main = Object.entries(pages).filter(([key])=>key!=='account').map(([key,name])=>
    `<button data-page="${key}" ${page===key?'aria-current="page"':''}>${icon(key)}<span>${name}</span></button>`).join('');
  return `<aside>${brand}
    <nav>${main}<button data-page="account" class="mobile">${icon('account')}Account</button></nav>
    <div class="departments"><h3>Departments</h3>${Object.entries(apps).map(([key,name])=>
      `<button data-app="${key}" class="${page==='queue'&&app===key?'chosen':''}">${icon(key)}${name}
      <span>${data.tasks.filter(t=>t.app===key&&isOpen(t)).length}</span></button>`).join('')}</div>
    <button class="profile" data-page="account">${initial(data.user.login)}<span>${esc(data.user.login)}<small>${esc(data.user.role)}</small></span>${icon('more')}</button>
  </aside>`;
}

function render() {
  const failed=Object.values(data.feeds).some(f=>f.state!=='verified') || data.salesExport?.state==='invalid';
  root.innerHTML=`${nav()}<main class="workspace">
    <div class="site"><span>${icon('site')}${esc(data.site.name)}</span>
      ${data.demo?'<b class="sample" title="Fictional records reset on restart">Sample workspace</b>':''}
      <button data-act="refresh" aria-label="Refresh sources" title="Refresh sources">${icon('refresh')}<span>Updated ${stamp(data.readAt)}</span></button>
    </div>
    <div class="content"><header><div><h1>${pages[page]}</h1>
      <p>${({queue:'Assign handoffs and follow up across departments.',orders:'Trace each demand signal from the sales order to the dock.',feeds:'Check the data behind the queue and see what is missing.',account:'Manage access to this workspace.'})[page]}</p></div>
      ${page==='queue'?`<div class="actions"><button data-act="export" title="Export filtered tasks" aria-label="Export CSV">${icon('download')}<span>Export</span></button>
        ${writable()?`<button class="primary" data-act="create">${icon('add')} New task</button>`:''}</div>`:''}
    </header>
    <p role="alert" hidden></p>
    ${stale?'<div class="warn">Refresh failed. The displayed records may be out of date.</div>':''}
    ${failed&&page!=='feeds'?'<div class="warn">Source data is incomplete. <button data-page="feeds">Check connections</button></div>':''}
    <div id="view"></div>
    <footer>${data.demo?'Sample data resets when the server stops.':'Workflow saves assignments and notes only.'} · ${esc(data.site.time_zone)}</footer></div></main>`;
  if (page==='queue') queue();
  if (page==='orders') orders();
  if (page==='feeds') feeds();
  if (page==='account') account();
}

function stats() {
  return `<div class="stats">${['open','late','blocked','done'].map(k=>
    `<button data-scope="${k}" class="${k}" aria-pressed="${k===scope}"><span class="tile">${icon(k)}</span>
    <span>${filters[k][0]}<strong>${number(data.tasks.filter(filters[k][1]).length)}</strong></span></button>`).join('')}</div>`;
}
const search = hint => `<label class="search">${icon('search')}<input id="search" type="search" value="${esc(query)}" placeholder="${hint}" aria-label="Search"></label>`;
function queue() {
  const owners = [...new Set(data.tasks.map(t=>t.owner).filter(Boolean))].sort();
  $('#view').innerHTML=`${stats()}<section class="work">
    <div class="toolbar">
      ${search('Search tasks or references')}
      <select id="appFilter" aria-label="Department">${options({'':'All departments',...apps},app)}</select>
      <select id="who" aria-label="Owner">${options({'':'All owners',none:'Unassigned',...Object.fromEntries(owners.map(v=>['user:'+v,v]))},who)}</select>
      <select id="state" aria-label="Status">${options({'':'Any status',...statuses,inactive:'Inactive'},state)}</select>
      <div class="toggle">${['list','board'].map(k=>`<button data-layout="${k}" aria-pressed="${layout===k}" aria-label="${k==='list'?'List view':'Board view'}">${icon(k==='list'?'queue':'board')}</button>`).join('')}</div>
    </div>
    <div id="results"></div></section>`;
  results();
}
function matches(values) {
  const haystack=values.join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(q=>haystack.includes(q));
}
function selected() {
  const rank={high:0,medium:1,low:2};
  const byDue=(a,b)=>(a.due||'9999').localeCompare(b.due||'9999');
  const byPriority=(a,b)=>rank[a.priority]-rank[b.priority];
  return data.tasks.filter(t=>filters[scope][1](t) && (!app||t.app===app) &&
    (!who || (who==='none'?!t.owner:who==='user:'+t.owner)) &&
    (!state || (state==='inactive'?t.inactive:!t.inactive && t.status===state)) &&
    matches([t.title,t.detail,t.action,t.note,t.owner,apps[t.app],taskStatus(t),t.priority,...t.refs,...t.evidence.map(e=>e.value)]))
    .sort((a,b)=>(sort==='due'?byDue(a,b)||byPriority(a,b):byPriority(a,b)||byDue(a,b))||a.title.localeCompare(b.title));
}
function taskRow(t) {
  return `<button class="task row" data-task="${esc(t.id)}"><span class="taskname">${badge(t.app)}
    <span><strong>${esc(t.title)}</strong><small>${apps[t.app]}${t.refs[0]?' · '+esc(t.refs[0]):''}${t.changed?' · Updated':''}</small></span></span>
    ${priority(t)}<span class="by">${owner(t)}</span>${due(t)}${status(t)}${icon('more')}</button>`;
}
function board(tasks) {
  const groups={...statuses,...(tasks.some(t=>t.inactive)?{inactive:'Inactive'}:{})};
  return `<div class="board">${Object.entries(groups).map(([k,name])=>{
    const group=tasks.filter(t=>(t.inactive?'inactive':t.status)===k);
    return `<section><h3>${name} · ${group.length}</h3>${group.map(t=>`<button class="ticket" data-task="${esc(t.id)}">
      <span>${badge(t.app)} ${apps[t.app]} ${priority(t)}</span>
      <strong>${esc(t.title)}</strong><small>${esc(t.refs[0]||'Manual task')}</small>
      <span class="by">${owner(t)} ${due(t)}</span></button>`).join('')}</section>`;
  }).join('')}</div>`;
}
const empty = text => `<div class="empty">${icon('search')}<strong>${esc(text)}</strong><button data-act="reset">Clear filters</button></div>`;
function results() {
  const tasks=selected(), rows=tasks.slice(0,limit);
  $('#results').innerHTML=`<div class="context"><b>${state?statuses[state]||'Inactive':filters[scope][0]} · ${tasks.length}</b>
    <button data-act="reset">Show all</button>
    <select id="sort" aria-label="Sort tasks">${options({priority:'Priority first',due:'Due date first'},sort)}</select></div>
    ${!tasks.length?empty('No tasks in this view'):layout==='list'?
      `<div class="head row"><span>Task</span><span>Priority</span><span>Owner</span><span>Due</span><span>Status</span></div>
      ${rows.map(taskRow).join('')}`:board(rows)}
    ${more(tasks)}`;
}
const more = rows => rows.length>limit?`<button class="more" data-act="more">Show more · ${limit} of ${rows.length}</button>`:'';

const openApp = app => data.links[app] ? `<a class="button" href="${esc(data.links[app])}/" target="_blank" rel="noopener noreferrer">Open ${apps[app]} ${icon('external')}</a>` : '';
function orders() {
  $('#view').innerHTML=`<section class="work"><div class="toolbar">${search('Find a product, order or document')}</div><div id="results"></div></section>`;
  orderResults();
}
function orderResults() {
  const rows=data.orders.filter(o=>matches([o.item,...o.refs]));
  $('#results').innerHTML=`<div class="context"><b>${rows.length} demand line${rows.length===1?'':'s'}</b>Counts come from Operations</div>
    ${rows.length?rows.slice(0,limit).map(o=>`<button class="order" data-order="${esc(o.id)}">
      <span><strong>${esc(o.item)}</strong><small>${esc(o.reference||'No Sales link')} · ${esc(o.id)}</small></span>
      <span>Due<b>${date(o.due)}</b></span><span>Ordered<b>${number(o.qty)}</b></span>
      <span>Shipped<b>${number(o.shipped)}</b></span><span>Packed<b>${number(o.packed)}</b></span>
      <span>Left to pack<b>${number(o.remaining)}</b></span>${icon('more')}</button>`).join(''):
      empty(data.orders.length?'No matching orders':'No published sales lines to display')}
      ${more(rows)}`;
}
function openDrawer(title,inside) {
  drawer.innerHTML=`<div class="drawer-head"><h2 id="drawerTitle">${esc(title)}</h2>
    <button aria-label="Close" data-act="close">${icon('close')}</button></div>
    <div class="inside"><p role="alert" hidden></p>${inside}</div>`;
  if (!drawer.open) drawer.showModal();
  drawer.scrollTop=0;
}
function orderDetail(id) {
  const row=data.orders.find(o=>o.id===id);
  const related=data.tasks.filter(t=>!t.inactive && t.refs.some(r=>row.refs.includes(r)));
  const groups=[
    ['sales','Sales order',/^SO-/],['desk','Demand & materials',/^(DS|MR)-/],
    ['purchasing','Requests & orders',/^(PR|PO)-/],['shipping','Arrivals & shipments',/^(AV|SH)-/],
    ['purchasing','Receipts',/^GR-/],['ledger','Vendor bills',/^VI-/]
  ];
  const siblings=data.orders.filter(o=>o.id!==id && row.reference && row.reference===o.reference);
  openDrawer(row.item,`<p>${esc(row.note)}</p><div class="facts">
    ${[['Ordered',row.qty],['Shipped',row.shipped],['Packed',row.packed],['Left to pack',row.remaining]].map(([k,v])=>`<span>${k}<b>${number(v)}</b></span>`).join('')}</div>
    ${siblings.length?'<h3>Other lines on this order</h3>':''}
    ${siblings.map(o=>`<button class="linked" data-order="${esc(o.id)}">${esc(o.item)} · ${o.id} ${icon('more')}</button>`).join('')}
    <h3>Linked records</h3><p>Shared documents can cover multiple lines. Select a reference to find related tasks.</p>
    <div class="trace">${groups.map(([a,label,re])=>{
      const list=row.refs.filter(r=>re.test(r));
      return `<div>${badge(a)}<span><strong>${label}</strong>${list.length?refs(list):'<small>No published link</small>'}</span></div>`;
    }).join('')}</div><p>Customer invoices and credits require a separate check in Ledger.</p>
    <h3>Related tasks · ${related.length}</h3>${related.map(t=>`<button class="linked" data-task="${esc(t.id)}">${esc(t.title)} ${status(t)}</button>`).join('')}
    ${writable()?`<button class="primary" data-create="${esc(row.id)}">New task for this line</button>`:''}`);
}
function feeds() {
  const {feeds,checks,salesCount,salesExport}=data;
  const rows={
    sales:{state:salesCount?'Linked':'No links',note:`${salesCount} unique order references in Demand Desk. `+
      (salesExport?salesExport.state==='loaded'?`${salesExport.count} rows in the optional Sales export. Check the site and export date in Sales.`:'Sales export unavailable.':'No optional Sales CSV configured.')},
    operations:{state:'Loaded',note:`${data.findings} findings from ${checks.length} checks. Uses the Operations report engine on this host.`}
  };
  $('#view').innerHTML=`<div class="feed-grid">${Object.entries(apps).map(([k,title])=>{
    const f=feeds[k]||rows[k];
    const good=['verified','Loaded','Linked'].includes(f.state) && !(k==='sales'&&salesExport?.state==='invalid');
    return `<section><div>${badge(k)}<h2>${title}</h2><span class="status ${good?'done':'blocked'}">${esc(data.demo?'Sample':f.state)}</span></div>
      <p>${esc(f.note || (f.state==='verified'?`${f.records} published records. ${f.latestAt?'Latest update '+stamp(f.latestAt)+'.':''}`:
        f.issues[0]||'No published manifest. Check the site folder and publisher.'))}</p>
      ${f.types?.length?`<small>${esc(f.types.map(t=>t.replaceAll('_',' ')).join(' · '))}</small>`:''}
      <div><button data-app="${k}">View tasks</button>${openApp(k)}</div></section>`;
  }).join('')}</div>
  <section class="panel"><h2>Reconciliation coverage</h2><p>${data.demo?'The sample shows two fictional checks.':'A verified feed may cover only some record types. Check what Operations could compare.'}</p>
  ${checks.map(c=>`<details><summary>${esc(c.code)} · ${esc(c.title)} <small>${esc(c.state)}</small></summary><p>${esc(c.note)}</p></details>`).join('')}</section>`;
}
function account() {
  $('#view').innerHTML=`<section class="panel"><h2>${esc(data.user.login)} · ${esc(data.user.role)}</h2>
    ${data.demo?'<p>The sample account is local to this demo. Real accounts are available after site setup.</p>':
      `<p>Changing your password signs you out on all devices.</p>
      <form id="password"><label>Current password<input name="current" type="password" autocomplete="current-password" required></label>
      <label>New password<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="256" required></label>
      <div class="actions"><button class="primary">Change password</button><button type="button" data-act="logout">Sign out</button></div></form>`}
    </section>
    ${data.user.role==='admin'?`<section class="panel"><h2>Team access</h2>
      <p>Everyone can see this site's queue, notes and reports. Operators can edit tasks. Admins can manage logins.</p>
      <form id="team"><label>Login<input required name="login" maxlength="40" autocomplete="off"></label>
      <label>Starting password<input name="password" type="password" minlength="12" maxlength="256" autocomplete="new-password" required></label>
      <label>Role<select name="role">${options({viewer:'Viewer',operator:'Operator',admin:'Admin'},'viewer')}</select></label>
      <button class="primary">Add account</button></form>
      ${data.team.map(u=>`<div class="member">${esc(u.login)} · ${esc(u.role)} ${u.login!==data.user.login?
        `<button data-member="${esc(u.login)}">${u.active?'Disable':'Enable'}</button>`:'(you)'}</div>`).join('')}</section>`:''}`;
}

function assignment(t={}) {
  return `<div class="pair"><label>Owner<input name="owner" maxlength="80" list="owners" placeholder="Unassigned" value="${esc(t.owner)}" autocomplete="off"></label>
    <datalist id="owners">${data.team.filter(u=>u.active).map(u=>`<option value="${esc(u.login)}"></option>`).join('')}</datalist>
    <label>Due date<input type="date" name="due" value="${esc(t.due)}"></label></div>`;
}
function createTask(ref='') {
  activeTask=null;
  openDrawer('New task',`<form id="create"><label>Task title<input name="title" required maxlength="140" placeholder="What needs to happen?" autofocus></label>
    <div class="pair"><label>Department<select name="app">${options(apps,app||'operations')}</select></label>
    <label>Priority<select name="priority">${options(priorities,'medium')}</select></label></div>
    ${assignment()}<label>Document references<input name="refs" value="${esc(ref)}" placeholder="PO-4001, MR-1201"></label>
    <label>Details<textarea name="detail" maxlength="2000" rows="4"></textarea></label>
    <small>Separate references with commas. Everyone in this workspace can read the task.</small>
    <button class="primary">Create task</button></form>`);
  $('#create input').focus();
}
async function taskDetail(id) {
  const t=data.tasks.find(task=>task.id===id);
  activeTask=t;
  const related=data.orders.filter(o=>t.refs.some(r=>o.refs.includes(r)));
  openDrawer(t.title,`<div class="bar">${badge(t.app)}${apps[t.app]} ${priority(t)} ${status(t)}</div>
    ${t.inactive?'<div class="warn">This task is absent from the latest source. Its outcome is unknown. History is read-only.</div>':''}
    ${t.changed?`<div class="warn">${t.reopened?'Reopened for review. ':''}The evidence changed since the last update.</div>`:''}
    <p class="text">${esc(t.detail)}</p>
    ${t.note?`<p class="text"><b>Last note</b> · ${esc(t.note)}</p>`:''}
    ${t.refs.length?`<div class="refs">${refs(t.refs)}</div>`:''}
    ${t.evidence.length?`<div class="facts">${t.evidence.map(e=>`<span>${esc(e.label)}<b>${esc(e.value)}</b></span>`).join('')}</div>`:''}
    <div class="next"><strong>Next step</strong><p>${esc(t.action)}</p>${openApp(t.app)}</div>
    ${!t.inactive&&writable()?`<form id="edit">${assignment(t)}
      ${t.sourceDue?`<small>Clear the date to use the source date of ${date(t.sourceDue)}.</small>`:''}
      <label>Status<select name="status" id="taskStatus">${options(statuses,t.status)}</select></label>
      <label>Update note<textarea name="note" rows="3" maxlength="2000" placeholder="Required for blocked and completed work" ${['blocked','done'].includes(t.status)?'required':''}></textarea></label>
      <small>Completing this task only updates Workflow.</small><button class="primary">Save changes</button></form>`:
      `<p>${esc(t.owner||'Unassigned')} · ${dueLabel(t)}</p>`}
    ${related.map(o=>`<button class="linked" data-order="${esc(o.id)}">Trace ${esc(o.item)} · ${o.id} ${icon('more')}</button>`).join('')}
    <h3>Task history</h3><div id="history">Loading…</div>`);
  const history=await api('history',{id});
  if (activeTask!==t || !$('#history')) return;
  $('#history').innerHTML=history.map(h=>`<article><small>${stamp(h.at)} · ${esc(h.actor)}</small>
    <strong>${statuses[h.status]} · ${esc(h.owner||'Unassigned')} · ${date(h.due)}</strong>
    <p class="text">${esc(h.note)}</p></article>`).join('')||'<p>No updates yet.</p>';
}

function download() {
  const rows=[['Department','Task','Priority','Owner','Due','Status','References','Last note','Updated UTC'],
    ...selected().map(t=>[apps[t.app],t.title,t.priority,t.owner,t.due,taskStatus(t),t.refs.join(' '),t.note,t.updatedAt])];
  const quote = value => {
    const s=String(value??'');
    return '"' + (/^[\s\uFEFF]*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"','""') + '"';
  };
  const blob=new Blob(['\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=(data.demo?'Sample-':'')+'Workflow-'+data.today+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}

async function click(button) {
  const d=button.dataset;
  if (d.page) return navigate(d.page);
  if (d.task) return taskDetail(d.task);
  if (d.order) return orderDetail(d.order);
  if (d.create) return createTask(d.create);
  if (d.member) {
    const u=data.team.find(row=>row.login===d.member);
    if (u.active && !confirm('Disable '+u.login+' and end their sessions?')) return;
    await api('team',{action:'toggle',login:d.member,active:!u.active});
    return refresh();
  }
  if (d.app) { page='queue'; reset(); app=d.app; return render(); }
  if (d.scope) { reset(d.scope); return render(); }
  if (d.search) { drawer.close(); page='queue'; reset('all'); query=d.search; return render(); }
  if (d.layout) {
    layout=d.layout;
    if (layout==='board' && scope==='open' && !state) scope='all';
    return queue();
  }
  switch (d.act) {
    case 'reset': reset('all'); return render();
    case 'create': return createTask();
    case 'close': return drawer.close();
    case 'refresh': await refresh(); return tell('Sources refreshed.');
    case 'more': limit+=60; return page==='queue'?results():orderResults();
    case 'export': return download();
    case 'retry': return init();
    case 'logout': await api('logout',{}); data=null; reset(); page='queue'; return signIn(false);
  }
}

async function submit(form) {
  const input=Object.fromEntries(new FormData(form));
  switch(form.id) {
    case 'login': case 'setup':
      await api(form.id,input); reset(); page='queue'; return refresh();
    case 'password':
      await api('password',input); data=null; signIn(false); return tell('Password changed. Sign in again.');
    case 'team':
      await api('team',{action:'add',...input}); await refresh(); return tell('Account created.');
    case 'create': case 'edit': {
      input.due ||= null;
      if (form.id==='create') input.refs=input.refs.split(',').map(r=>r.trim()).filter(Boolean);
      else {
        const {id,version,fingerprint}=activeTask;
        Object.assign(input,{id,version,fingerprint});
      }
      const saved=await api('tasks',input);
      drawer.close();
      if (form.id==='create') { reset(); page='queue'; }
      await refresh();
      return tell(form.id==='create'?'Task created.':'Saved · '+taskStatus(saved));
    }
  }
}

async function perform(action) {
  if (busy) return;
  busy=true;
  try { await action(); }
  catch (error) { failure(error); }
  finally { busy=false; }
}
document.addEventListener('submit',event=>{
  event.preventDefault();
  perform(()=>submit(event.target));
});
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if (!button || (button.form && button.type==='submit')) return;
  event.preventDefault();
  perform(()=>click(button));
});
document.addEventListener('input',({target:t})=>{
  if (t.id==='search') { query=t.value; limit=60; page==='queue'?results():orderResults(); }
});
document.addEventListener('change',({target:t})=>{
  if (t.id==='taskStatus') { $('#edit textarea').required=['done','blocked'].includes(t.value); return; }
  switch(t.id) {
    case 'appFilter': app=t.value; break;
    case 'who': who=t.value; break;
    case 'state': state=t.value; scope=state==='done'?'done':state==='inactive'?'inactive':state==='blocked'?'blocked':state?'open':'all'; break;
    case 'sort': sort=t.value; break;
    default: return;
  }
  limit=60;
  render();
  document.getElementById(t.id)?.focus({preventScroll:true});
});
perform(init);
