import { pulseView } from './pulse-view.js';
import {orderFit} from './order-fit-view.js';
import { facilityTwin } from './twin-view.js';
import { decisionCenter } from './decisions.js';
import { packingPanel, connectPacking, connectWindow } from './packing.js';
const $ = (s, root = document) => root.querySelector(s);
const app = $('#app'), drawer = $('#drawer'), notice = $('#notice'), tip = $('#tip');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const icons = {
  mine:'M9 11l3 3 8-8M20 12v8H4V4h11',
  all:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  paperwork:'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
  orders:'M3 12h4l3-7 4 14 3-7h4',
  connections:'M3 4h6v6H3zM15 14h6v6h-6zM6 10v4q0 3 3 3h6M18 14v-4q0-3-3-3H9',
  team:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM9 12l2 2 4-5',
  plus:'M12 5v14M5 12h14', close:'M6 6l12 12M6 18 18 6',
  arrow:'M5 12h14m-6-6 6 6-6 6', launch:'M7 17 17 7M7 7h10v10',
  calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h1m4 0h1m4 0h1M7 17h1',
  people:'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M17 4a4 4 0 0 1 0 7m1 4q4 1 3 6',
  refresh:'M20 4v6h-6m6 0a8 8 0 1 0-1 7',
  search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0M15.5 15.5 21 21',
  logout:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.5',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9.4a3 3 0 1 1 4.6 2.5q-1.6 1-1.6 2.3M12 17v.5'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
const brand = '<div class="brand"><suite-menu></suite-menu><img src="/mark.svg" alt="">Workflow</div>';
const button = (action, label, kind = '', symbol = '') =>
  `<button type="button" class="button ${kind}" data-action="${action}">${symbol ? icon(symbol) : ''}${label}</button>`;
const tool = (action, symbol, label, kind = '') =>
  `<button type="button" class="icon ${kind}" data-action="${action}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`;
// Reuse one help tab, so that reading help does not fill the browser with them.
const help = (topic, content, kind = 'icon') =>
  `<a class="${kind}" href="/help#${topic}" target="workflow-help" ${kind === 'icon' ? 'title="Help" aria-label="Help"' : ''}>${content}</a>`;
const badge = (kind, label) => `<span class="badge ${kind}">${esc(label)}</span>`;
const date = value => new Date(value + 'T12:00:00').toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
// Details from the records carry dates as YYYY-MM-DD.
const prose = text => esc(text).replace(/\b\d{4}-\d\d-\d\d\b/g, d => Number.isNaN(Date.parse(d)) ? d : date(d));
const timestamp = value => new Date(value).toLocaleString('en-US', { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const words = value => String(value).replaceAll('_', ' ');
const avatar = name => `<span class="avatar tone${name.charCodeAt(0) % 5}" aria-hidden="true">${esc(name.slice(0,2).toUpperCase())}</span>`;

const pages = { mine:'My work', all:'All work', orders:'Order progress', paperwork:'Paperwork', connections:'Connections', team:'Team' };
const apps = { desk:'Production Demand Desk', purchasing:'Purchasing Manager', shipping:'Shipping & Receiving',
  ledger:'Ledger', operations:'Operations', sales:'Sales', maintenance:'Maintenance', safety:'Compliance & Safety',
  training:'Continuing Education & Training', payroll:'Payroll', portal:'Employee Portal', barta:'B.A.R.T.A' };
const access = { manager:'Manager', member:'Member', viewer:'Read only' };
let data, page = 'mine', filter = 'open', query = '', duty = '', view = 'list', rowsBy = 'duty', active, busy = false, editing = false, timer;
const canWrite = () => data.user.role !== 'viewer';


// Keep the original controls and edit version while the new process authenticates
// the owner. Never send a draft to the server or replay an interrupted submit.
let parked;
window.suiteEditor = {busy: () => busy};
function requireLogin() {
  invalidateTasks();
  windows.clear();
  if (!data) return;
  if (drawer.open) {
    parked = {
      owner:data.user.login, role:data.user.role, active, editing, page, query, filter, duty,
      focus:document.activeElement, scroll:drawer.scrollTop, nodes:[...drawer.childNodes]
    };
    drawer.close();
    drawer.replaceChildren();
  }
  data = active = null;
  editing = false;
  page = 'mine';
  query = '';
  filter = 'open';
  duty = '';
  auth(false);
}
window.addEventListener('suite-reconnected', async () => {
  if (!data) return;
  const owner = data;
  try {
    const {user} = await api('session');
    if (data === owner && (user?.login !== owner.user.login || user.role !== owner.user.role)) requireLogin();
  } catch { /* The next authenticated request also checks the account. */ }
});
function resumeEditor() {
  if (!parked || parked.owner !== data.user.login || parked.role !== data.user.role) return;
  const draft = parked;
  parked = null;
  ({active, editing, page, query, filter, duty} = draft);
  render();
  drawer.replaceChildren(...draft.nodes);
  drawer.showModal();
  draft.focus?.focus({preventScroll:true});
  drawer.scrollTop = draft.scroll;
}

// One in-memory copy. No storage, service worker or shared HTTP cache.
let taskCopy, stateGeneration=0;
function invalidateTasks() { taskCopy=undefined; stateGeneration++; }
async function api(path, body) {
  if(body || path==='refresh') invalidateTasks();
  const conditional=path==='state' && !body && location.hash==='#compact-reads';
  const prior=conditional ? taskCopy : undefined;
  const generation=conditional ? ++stateGeneration : stateGeneration;
  const res = await fetch('/api/' + path, body ? {
    method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body)
  } : conditional ? {headers:{'X-Workflow-Tasks':prior?.tag || 'initial'}} : path==='pulse' ? {signal:AbortSignal.timeout(10000)} : {});
  const reply = await res.json();
  if (!res.ok) {
    if (res.status === 401 && !['login','password','recover','recovery'].includes(path)) {
      requireLogin();
    }
    throw Error(reply.error || 'Check the Workflow server.');
  }
  if(conditional) {
    if(generation!==stateGeneration) throw Error('State request superseded.');
    const tag=res.headers.get('X-Workflow-Tasks');
    if(reply.tasksUnchanged===true) {
      if(!prior || tag!==prior.tag || reply.user.login!==prior.login || reply.user.role!==prior.role) {
        invalidateTasks();
        throw Error('Refresh the task list.');
      }
      // Other views may edit local objects. Recover a clean array every time.
      const copy=JSON.parse(prior.text);
      reply.tasks=copy.tasks;
      if(reply.salesUnchanged===true) reply.sales=copy.sales;
      delete reply.salesUnchanged;
      delete reply.tasksUnchanged;
    } else {
      taskCopy=tag && Array.isArray(reply.tasks)
        ? {tag,text:JSON.stringify({tasks:reply.tasks,sales:reply.sales}),login:reply.user.login,role:reply.user.role}
        : undefined;
    }
  }
  return reply;
}
function toast(message) {
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => notice.hidden = true, 3600);
}
function fail(error) {
  const box = $('.error', drawer.open ? drawer : app);
  if (!box) return toast(error.message);
  box.textContent = error.message;
  box.scrollIntoView({ block:'nearest' });
}

function credentials(first = false) {
  return `<label>Username<input name="login" required minlength="2" maxlength="48" autocomplete="username"></label>
    <label>${first ? 'New password · at least 12 characters' : 'Password'}<input name="password" type="password"
    minlength="12" maxlength="256" autocomplete="${first ? 'new' : 'current'}-password" required></label>`;
}
function auth(setup) {
  tip.hidden = true;
  app.innerHTML = `<section class="auth"><div>${brand}<div class="card">
    <h2>${setup ? 'Create your manager account' : 'Sign in to Workflow'}</h2>
    <p class="muted">${setup ? 'Set up the first account on this computer. You can add colleagues under Team.' : 'Use the account from your Workflow manager.'}</p>
    <form class="stack" id="${setup ? 'setup' : 'login'}">${credentials(setup)}
    <div class="error" role="alert"></div><button class="button primary">${setup ? 'Create account' : 'Sign in'}${icon('arrow')}</button></form>
    ${setup ? '' : '<button class="link" data-action="forgot">Forgot your password?</button>'}</div>${help(setup ? 'start' : 'sign-in', setup ? 'What is Workflow?' : 'Help with signing in', 'link')}</div></section>`;
}
function forgot() {
  app.innerHTML = `<section class="auth"><div>${brand}<div class="card">
    <h2>Forgot your password?</h2>
    <p class="muted">Another manager can disable your account and add a new one. A manager with a recovery code can choose a new password here.</p>
    <form class="stack" id="recover"><label>Username<input name="login" required minlength="2" maxlength="48" autocomplete="username"></label>
    <label>Recovery code<input name="code" required maxlength="40" autocomplete="off" spellcheck="false"></label>
    <label>New password · at least 12 characters<input name="password" type="password" minlength="12" maxlength="256" autocomplete="new-password" required></label>
    <div class="error" role="alert"></div><button class="button primary">Save and sign in${icon('arrow')}</button></form>
    <button class="link" data-action="signin">Back to sign-in</button></div></div></section>`;
}
async function start() {
  const session = await api('session');
  if (!session.user) return auth(session.setup);
  await refresh();
}

function startDrafts() {
  const owner = data.user.login;
  window.suiteDrafts?.start(['Workflow', owner, data.user.role, data.site?.id], {
    active: () => data?.user.login === owner,
    root: () => drawer.open ? drawer : null,
    context() {
      const kind = $('#create', drawer) ? 'create' : $('#note', drawer) ? 'note' : '';
      if (!kind) return null;
      return {kind, id:active?.id, version:active?.version,
        count:drawer.querySelectorAll('.line-block').length};
    },
    open(d) {
      if (!canWrite() || drawer.open || parked?.owner === owner) return false;
      if (d.kind === 'create') taskForm();
      else if (d.kind === 'note' && data.tasks.some(t => t.id === d.id && t.version === d.version))
        detail(d.id).catch(fail);
      else return false;
      return true;
    },
    after() {
      editing = true;
    }
  });
}
if (window.suiteDrafts) new MutationObserver(() => {
  if (data && !drawer.open && !parked) window.suiteDrafts.discard();
}).observe(drawer, {attributes:true,attributeFilter:['open']});

async function refresh(force = false) {
  data = await api(force ? 'refresh' : 'state');
  snapshotNumber++;
  render();
  startDrafts();
}

function render() {
  tip.hidden = true;
  const { user, site, demo } = data;
  const manager = user.role === 'manager';
  if (page === 'team' && (!manager || demo)) page = 'mine';
  const loaded = Object.values(data.feeds).filter(f => ['verified','shared','exported','linked'].includes(f.state) || f.computed).length;
  const nav = Object.entries(pages).filter(([id]) => id !== 'team' || (manager && !demo)).map(([id, label]) =>
    `${id === 'connections' ? '<span class="eyebrow extra">Settings</span>' : ''}
    <button data-page="${id}" class="nav ${id === page ? 'active' : ''}" ${id === page ? 'aria-current="page"' : ''}>${icon(id)}${label}</button>`).join('');
  document.title = pages[page] + ' · Workflow';
  app.innerHTML = `<div class="shell"><aside>${brand}
    <nav aria-label="Workspace"><span class="eyebrow">Workspace</span>${nav}</nav>
    <div class="bottom">
      <div class="site-switch"><b>${esc(site?.name || 'Local workspace')}</b><small>${demo ? 'Sample workspace' : loaded + ' of 6 sources available'}</small></div>
      <div class="profile">${avatar(user.login)}
        <div class="grow">${demo ? 'alex' : `<button data-action="password" title="Change password">${esc(user.login)}</button>`}
        <br><small>${access[user.role]}</small></div>
        ${demo ? '' : tool('logout', 'logout', 'Sign out', 'ghost')}
      </div></div></aside>
    <main>
      ${demo ? `<div class="demo-note">${icon('info')}Sample workspace · Fictional records from December 22, 2026. Changes reset on restart.</div>` : ''}
      <div class="between heading"><div><h1>${pages[page]}</h1><p class="muted">${esc(site?.name || 'Local workspace')} · ${date(data.today)}</p></div>
        <div class="row">${help(page, icon('help'))}${tool('refresh', 'refresh', 'Refresh records')}
        ${canWrite() && ['mine','all'].includes(page) ? button('new', 'New task', 'primary', 'plus') : ''}
        ${page === 'team' ? button('addMember', 'Add member', 'primary', 'plus') : ''}</div>
      </div>
      <div class="error" role="alert"></div>
      ${manager && page==='mine'?'<p><a class="button primary" href="/executive">Executive Command Center →</a></p>':''}
      ${trouble()}
      ${page !== 'team' && alone() ? `<div class="demo-note">${icon('info')}<button data-page="team">You are the only manager. Make a recovery code, in case you forget your password.</button></div>` : ''}
      ${{ mine, all, orders, paperwork, connections, team }[page]()}
    </main></div>`;
  if ($('#results')) showResults();
}
// A quiet list must never be mistaken for finished work when a feed is down.
function trouble() {
  if (page === 'connections') return '';
  const bad = Object.entries(data.feeds).filter(([, f]) => f.state === 'invalid').map(([m]) => apps[m]);
  if (bad.length) return `<div class="demo-note message warn">${icon('info')}<button data-page="connections">${esc(bad.join(' and '))} files could not be verified. Its tasks may be out of date.</button></div>`;
  if (!data.site) return `<div class="demo-note">${icon('info')}<button data-page="connections">Not connected to the other apps yet. You can still add tasks by hand.</button></div>`;
  return '';
}

const days = day => (Date.parse(day) - Date.parse(data.today)) / 86400000;
const open = t => t.state === 'open';
const late = t => open(t) && t.due && t.due < data.today;
const soon = t => open(t) && t.due && days(t.due) >= 0 && days(t.due) <= 7;
const isMine = t => open(t) && t.assignee === data.user.login;
const forMe = t => open(t) && !t.assignee && data.user.duties.includes(t.duty);
const order = (a, b) => Number(!!late(b)) - Number(!!late(a)) || Number(b.severity === 'high') - Number(a.severity === 'high') ||
  (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.id - b.id;

function dueBadge(t) {
  if (!open(t)) return badge(t.state === 'done' ? 'good' : '', t.state === 'done' ? 'Finished' : t.confirm ? 'Marked done' : 'Closed');
  if (!t.due) return t.severity === 'high' ? badge('late', 'High priority') : '';
  const n = days(t.due);
  return n < 0 ? badge('late', plural(-n, 'day') + ' late') : n === 0 ? badge('soon', 'Due today') : badge(n <= 7 ? 'soon' : '', 'Due ' + date(t.due));
}
function row(t) {
  return `<li class="task" data-task="${t.id}"><div>
    <h4><button data-task="${t.id}">${esc(t.title)}</button></h4><p>${prose(t.detail)}</p>
    <div class="meta">${dueBadge(t)}${t.refs[0] ? badge('id', t.refs[0]) : ''}${badge('plain', data.duties[t.duty])}
      ${open(t) && t.blocked ? badge('late', 'Blocked') : ''}
      ${open(t) && t.waits.length ? badge('soon', 'Parts still open · ' + t.waits.join(', ')) : ''}
      ${open(t) && !t.listed ? badge('late', 'Cannot be checked now') : ''}</div></div>
    <div class="side"><span class="who">${esc(t.assignee ? t.assignee === data.user.login ? 'You' : t.assignee : open(t) ? 'Nobody yet' : '')}</span>
      ${canWrite() && open(t) && !t.assignee ? `<button class="button slim" data-take="${t.id}">Take</button>` : ''}</div></li>`;
}
const taskList = list => `<ul class="tasks">${list.map(row).join('')}</ul>`;
function empty(title, note, action = '') {
  return `<div class="empty"><h3>${title}</h3><p>${note}</p>${action}</div>`;
}

function mine() {
  const own = data.tasks.filter(isMine).sort(order), next = data.tasks.filter(forMe).sort(order);
  const kpi = (go, name, figure, note, symbol, style = '') => `<button class="card kpi ${style}" data-filter="${go}">
    <span class="between">${name}${icon(symbol)}</span><span class="amount">${figure}</span><span class="label">${note}</span></button>`;
  const lates = data.tasks.filter(late), week = data.tasks.filter(soon);
  return `<section class="kpis" aria-label="Team summary">
    ${kpi('late', 'Late', lates.length, `<b>${lates.filter(t => !t.assignee).length}</b> with nobody on them`, 'calendar', 'highlight')}
    ${kpi('soon', 'Due in 7 days', week.length, 'across the whole team', 'calendar')}
    ${kpi('free', 'Nobody yet', data.tasks.filter(t => open(t) && !t.assignee).length, 'open tasks to hand out', 'people')}</section>
    <section class="stack"><div class="card panel"><div class="section-title"><h3>Assigned to me<span>${own.length}</span></h3></div>
      ${own.length ? windowed('assigned',own,taskList) : `<p class="muted foot">Nothing assigned to you.${next.length ? ' Take a task below to let the team know you are on it.' : ''}</p>`}</div>
    <div class="card panel"><div class="section-title"><h3>Ready for someone with your duties<span>${next.length}</span></h3>
      <p class="muted">${esc(data.user.duties.map(d => data.duties[d]).join(', ') || 'A manager can give you duties under Team.')}</p></div>
      ${next.length ? windowed('ready',next,taskList) : '<p class="muted foot">No open tasks match your duties.</p>'}</div></section>`;
}

const filters = { open:['All open', open], late:['Late', late], soon:['Due in 7 days', soon], free:['Nobody yet', t => open(t) && !t.assignee],
  blocked:['Blocked', t => open(t) && t.blocked], check:['Problems', t => open(t) && (t.source === 'finding' || ['publication','coverage'].includes(t.kind))], unavailable:['Unavailable', t=>open(t)&&!t.listed], finished:['Finished', t => !open(t)] };
function all() {
  return `<section class="card panel"><div class="between toolbar">
    <div class="filters" aria-label="Task filters">${Object.entries(filters).map(([id, [label, test]]) =>
      `<button class="chip ${id === filter ? 'active' : ''}" data-filter="${id}" aria-pressed="${id === filter}">${label}<span>${data.tasks.filter(test).length}</span></button>`).join('')}</div>
    <div class="row tools"><select id="duty" aria-label="Duty"><option value="">All duties</option>${Object.entries(data.duties).map(([id, label]) =>
      `<option value="${id}" ${id === duty ? 'selected' : ''}>${label}</option>`).join('')}</select>${search('Search tasks or records…')}</div></div>
    <div class="export-row"><small id="matchCount"></small>
      ${filter === 'finished' ? '' : choice('view', { list:icon('all') + 'List', calendar:icon('calendar') + 'Calendar' }, view, 'Show the tasks as')}
      ${button('export','Export CSV','slim')}</div>
    <div id="results"></div></section>`;
}
const choice = (name, options, current, label) => `<div class="switch" role="group" aria-label="${label}">${Object.entries(options).map(([id, text]) =>
  `<button type="button" data-${name}="${id}" aria-pressed="${id === current}">${text}</button>`).join('')}</div>`;
const search = prompt => `<label class="search">${icon('search')}<input id="search" type="search" value="${esc(query)}" placeholder="${prompt}" aria-label="${prompt}"></label>`;
const includes = text => text.toLowerCase().includes(query.toLowerCase().trim());
function matchingTasks() {
  const rows = data.tasks.filter(t => filters[filter][1](t) && (!duty || t.duty === duty) &&
    includes([t.id, t.title, t.detail, t.assignee, apps[t.app], data.duties[t.duty], ...t.refs, ...t.sales].join(' ')));
  if (filter !== 'finished') rows.sort(order);
  return rows;
}
function exportTasks() {
  const quote = value => {
    const raw = String(value ?? '');
    const text = /^[\s\uFEFF]*[=+@-]/.test(raw) ? "'" + raw : raw;
    return '"' + text.replaceAll('"','""') + '"';
  };
  const rows = [['Task','Department','Duty','Owner','Due','Status','References','Blocked because'],
    ...matchingTasks().map(t => [t.title,apps[t.app] ?? 'Manual',data.duties[t.duty],t.assignee,t.due,
      open(t) && !t.listed ? 'unavailable' : t.blocked ? 'blocked' : t.state,t.refs.join(' '),t.blocked])];
  const body = rows.map(r=>r.map(quote).join(',')).join('\r\n') + '\r\n';
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF',body],{type:'text/csv;charset=utf-8'}));
  a.download=(data.demo?'Sample-':'')+'Workflow-'+data.today+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
// Limit DOM work, never trim the underlying snapshot, counts or CSV export.
// Each section keeps a stable first visible ID across a refresh when possible.
const windows=new Map();
const sizes=[25,50,100,250,500];
let pageSize=50,snapshotNumber=1;
function windowed(name,list,draw) {
  const key=JSON.stringify([page,query,duty,filter,data.user.login,data.user.role]);
  let w=windows.get(name);
  if(!w || w.key!==key) w={key,offset:0};
  const refreshed=w.snapshot && w.snapshot!==snapshotNumber;
  if(refreshed) {
    const at=list.findIndex(v=>v.id===w.anchor);
    if(at>=0) w.offset=Math.floor(at/pageSize)*pageSize;
  }
  w.offset=Math.max(0,Math.min(w.offset,Math.max(0,Math.floor((list.length-1)/pageSize)*pageSize)));
  const start=w.offset,end=Math.min(list.length,start+pageSize);
  const rows=JSON.stringify(list.slice(start,end));
  const changed=refreshed && w.rows!==rows;
  w.rows=rows;
  w.anchor=list[start]?.id;
  w.snapshot=snapshotNumber;
  windows.set(name,w);
  const suffix=changed?' · Snapshot refreshed. Check for changed rows.':'';
  if(list.length<=25) return draw(list);
  return `<div class="between toolbar" role="group" aria-label="${name} pages">
    <small role="status">${start+1}–${end} of ${list.length}${suffix}</small>
    <div class="row"><button class="button slim" data-step="-1" data-section="${name}" ${start?'':'disabled'}>Previous</button>
    <button class="button slim" data-step="1" data-section="${name}" ${end===list.length?'disabled':''}>Next</button>
    <label>Rows <select data-limit="${name}">${sizes.map(n=>`<option ${n===pageSize?'selected':''}>${n}</option>`).join('')}</select></label></div>
  </div>`+draw(list.slice(start,end));
}
function showResults() {
  const target = $('#results');
  if (page === 'orders') { target.innerHTML = saleRows(); return paint(target); }
  const rows=matchingTasks();
  $('#matchCount').textContent=plural(rows.length, 'matching task');
  $('[data-action="export"]').disabled=!rows.length;
  target.innerHTML = rows.length ? view === 'calendar' && filter !== 'finished' ? calendar(rows)
      : windowed('tasks',rows,taskList) + `<div class="foot">${plural(rows.length, 'task')}</div>`
    : empty(data.tasks.some(open) || query || filter !== 'open' ? 'No matching tasks' : 'All clear',
      data.site ? 'New steps appear here when the other apps publish them.' : 'Connect the other apps, or add a task by hand.',
      query || duty || filter !== 'open' ? button('clear', 'Show all open tasks') : '');
}

// The open tasks as a calendar, with one square for each task.
const urgencies = { late:'Late', soon:'Due in 7 days', later:'Due later', undated:'No due date' };
const urgency = t => !t.due ? 'undated' : late(t) ? 'late' : soon(t) ? 'soon' : 'later';
const owner = t => t.assignee ? t.assignee === data.user.login ? 'You' : t.assignee : 'Nobody yet';
function square(t) {
  const when = !t.due ? 'no date' : late(t) ? plural(-days(t.due), 'day') + ' late' : 'due ' + date(t.due);
  return `<button class="square ${urgency(t)} ${t.blocked ? 'blocked' : ''} ${t.listed ? '' : 'unsure'}" data-task="${t.id}"
    aria-label="${esc([t.title, t.refs[0], when, owner(t), t.blocked && 'blocked', !t.listed && 'cannot be checked now'].filter(Boolean).join(', '))}">${esc((t.refs[0] ?? '').split('-')[0])}</button>`;
}
function calendar(tasks) {
  const columns = [{ name:'Late', holds:late }, ...Array.from({ length:8 }, (_, n) => {
    const day = new Date(Date.parse(data.today) + n * 86400000).toISOString().slice(0, 10);
    return { day, weekend:[0, 6].includes(new Date(day).getUTCDay()), holds:t => t.due === day };
  }), { name:'Later', holds:t => urgency(t) === 'later' }, { name:'No date', holds:t => !t.due }];
  const head = c => c.day ? `<th scope="col" ${c.day === data.today ? 'class="today"' : ''}><small>${new Date(c.day + 'T12:00:00').toLocaleDateString('en-US', { weekday:'short' })}</small>
    <b>${Number(c.day.slice(8))}</b></th>` : `<th scope="col">${c.name}</th>`;
  const rows = rowsBy === 'duty' ? Object.entries(data.duties).map(([id, name]) => [esc(name), tasks.filter(t => t.duty === id)])
    : [...new Set(tasks.map(t => t.assignee ?? ''))].sort().map(who => [who ? avatar(who) + esc(who) : 'Nobody yet', tasks.filter(t => (t.assignee ?? '') === who)]);
  const legend = [...Object.entries(urgencies).map(([id, label]) => [id, label, t => urgency(t) === id]),
    ['blocked', 'Blocked', t => t.blocked], ['unsure', 'Cannot be checked now', t => !t.listed]].map(([id, label, test]) => [id, label, tasks.filter(test).length]);
  return `<div class="calendar"><table aria-label="Open tasks by ${rowsBy} and by day"><thead><tr><th>${choice('rows', { duty:'Duty', person:'Person' }, rowsBy, 'One row for each')}</th>${columns.map(head).join('')}</tr></thead>
    <tbody>${rows.filter(([, own]) => own.length).map(([name, own]) => `<tr><th scope="row"><span class="between"><span class="row">${name}</span><small>${own.length}</small></span></th>
      ${columns.map(c => `<td${c.weekend ? ' class="weekend"' : ''}><div class="squares">${own.filter(c.holds).map(square).join('')}</div></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="legend foot">${legend.filter(([,, n]) => n).map(([id, label, n]) => `<span><i class="square ${id}"></i><b>${n}</b>${label}</span>`).join('')}</div>`;
}
// A few words about the square under the pointer or the keyboard. Selecting it opens the task.
function describe(e) {
  const at = data && e.pointerType !== 'touch' && e.target.closest?.('.square[data-task]' + (e.type === 'focusin' ? ':focus-visible' : ''));
  tip.hidden = !at;
  if (!at) return;
  const t = data.tasks.find(x => x.id === Number(at.dataset.task));
  tip.innerHTML = `<h4>${esc(t.title)}</h4><p>${prose(t.detail)}</p><div class="row wrap">${dueBadge(t)}${t.refs[0] ? badge('id', t.refs[0]) : ''}${badge('plain', data.duties[t.duty])}${badge('plain', owner(t))}</div>`;
  const box = at.getBoundingClientRect(), above = box.top - tip.offsetHeight - 9;
  tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, box.left + (box.width - tip.offsetWidth) / 2)) + 'px';
  tip.style.top = (above > 8 ? above : box.bottom + 9) + 'px';
}

function orders() {
  return `<section class="card panel"><div class="between toolbar"><div><h3>Sales from Demand Desk</h3>
    <p class="muted">Follow each sale from its parts to the shipping dock.</p></div><button class="button primary" data-action="window">Plan a shared shift</button><button class="button" data-action="facility">Facility twin</button><button class="button" data-action="quote-lab">Order strategy lab</button>${data.user.role==='manager'?'<button class="button" data-action="pulse">Operations Pulse</button>':''}${data.demo ? '<button class="button" data-action="exercise">Decision Center demo</button>' : ''}${search('Search sales or records…')}</div><div id="results"></div></section>`;
}
const stages = { requested:'Parts requested', ordered:'Parts ordered', received:'Parts received', shipped:'Shipped' };
function track(s) {
  return `<ol class="track">${Object.entries(stages).map(([id, label]) => {
    const step = s.stages[id];
    const known = step && step.total;
    return `<li class="${known ? '' : 'unknown'}" ${known ? `data-part="${Math.round(step.done / step.total * 100)}"` : ''}><b>${known ? `${step.done} of ${step.total}` : step ? 'None listed' : 'Unknown'}</b>${label}</li>`;
  }).join('')}</ol>`;
}
// The page's security policy blocks inline styles, so set the bars here.
function paint(root) {
  for (const li of root.querySelectorAll('[data-part]')) li.style.setProperty('--part', li.getAttribute('data-part') + '%');
}
const openFor = id => data.tasks.filter(t => open(t) && (t.sales.includes(id) || t.refs.includes(id))).sort(order);
function saleStatus(s) {
  if (s.status !== 'confirmed') return badge('good', words(s.status).replace(/^./, c => c.toUpperCase()));
  if (s.due < data.today) return badge('late', 'Late');
  const n = openFor(s.id).length;
  if (n) return badge('soon', plural(n, 'open task'));
  if (s.dispatch?.remaining == null || Object.values(s.stages).includes(null)) return badge('soon', 'Check data');
  return badge('good', 'On track');
}
function saleRows() {
  const rows = data.sales.filter(s => includes([s.id, s.label, s.item, s.reference, s.customer, ...s.documents.map(d => d.id)].join(' ')))
    .sort((a, b) => Number(a.status !== 'confirmed') - Number(b.status !== 'confirmed'));
  if (!rows.length) return empty(data.sales.length ? 'No matching sales' : 'No sales shared yet',
    data.sales.length ? 'Check the spelling or clear the search.' : 'Turn on Export files in Demand Desk to follow its sales here.');
  return windowed('sales',rows,items=>items.map(s => {
    return `<article class="sale"><div><h4><button class="link" data-sale="${s.id}">${s.id}</button> ${esc(s.qty)} × ${esc(s.label)}</h4>
      <small>${esc([s.customer, s.reference, 'due ' + date(s.due)].filter(Boolean).join(' · '))}</small></div>${track(s)}
      <div>${saleStatus(s)}</div></article>`;
   }).join(''));
}

function connections() {
  const about = {
    sales:`${data.feeds.sales?.references ?? 0} distinct order references in Demand Desk. ${data.feeds.sales?.waiting != null ? data.feeds.sales.waiting + ' confirmed in Sales and waiting to be sent.' : data.feeds.sales?.records != null ? data.feeds.sales.records + ' rows in the optional export. Check its site and date in Sales.' : 'Orders that were not sent yet appear when Sales shares its list or you add an export.'}`,
    desk:'Sales, returns and the parts each sale needs.', purchasing:'Purchase requests, orders, receipts and vendors.',
    shipping:'Arrivals at the dock and shipments that left.', ledger:'Vendor bills for shared orders. Customer invoices and credits stay private to Ledger. It can say whether a shipment still needs an invoice. Otherwise people confirm that here.',
    operations:data.feeds.operations?.computed ? 'Workflow ran the included Operations checks on the latest shared files. No summary was written.' : 'Problems from the latest saved Operations check. Run Operations with --watch to save one each night.'
  };
  const more = { maintenance:'Machines, repairs and spare parts. Sends a task when somebody hands over a work order.',
    safety:'Inspections, incidents and hazards. Sends a task when somebody asks for a review.',
    training:'Courses and certificates. Sends a task for each training that is due.',
    payroll:'Hours, pay and taxes. Keeps its records to itself.', portal:'News, forms and questions for the whole team.',
    barta:'One page that starts every app and shows which ones are running.' };
  const others = Object.keys(more).some(m => data.links[m]) ? `<h3 class="more">More apps in B.A.R.T.A</h3>
    <p class="muted">These do not publish files for Workflow to read.</p>
    <section class="grid connect">${Object.entries(more).filter(([m]) => data.links[m]).map(([m, note]) =>
      `<div class="card info-card"><div class="between"><h3>${esc(apps[m])}</h3>${link(m, 'Open')}</div><p class="muted status">${note}</p></div>`).join('')}</section>` : '';
  const label = { linked:'Linked via Desk', shared:'List shared', exported:'Export loaded', missing:'No files', verified:'Files verified', invalid:'Check files', sample:'Sample' };
  return `<p class="muted">Workflow reads the files each app publishes and never changes them. A verified feed describes saved files, not a live server check.</p>
    <section class="grid connect">${Object.entries(about).map(([m, note]) => {
      const f = data.feeds[m] ?? { state:'missing' };
      const bills = m === 'ledger' && f.state === 'verified' && !f.types.includes('vendor_invoice');
      return `<div class="card info-card"><div class="between"><h3>${apps[m]}</h3>${link(m, 'Open')}</div>
        <div class="row wrap status">${badge(f.computed ? 'verified' : f.state, data.site ? f.computed ? 'Computed here' : label[f.state] : 'Not connected')}<small>${f.latestAt ? date(f.latestAt.slice(0,10)) : ''}</small></div>
        <p class="muted">${note}</p>
        ${f.issue ? `<div class="message warn">${esc(f.issue)}</div>` : ''}
        ${bills ? '<div class="message">Ledger has not shared any vendor bills yet, so missing bills are not listed.</div>' : ''}
        ${f.stale ? '<div class="message">The saved Operations summary is out of date. This queue uses a fresh check.</div>' : ''}</div>`;
    }).join('')}</section>
    ${others}
    ${data.since ? `<p class="muted foot">Customer invoices and credits are listed for goods that moved on or after ${date(data.since)}.</p>` : ''}`;
}
function link(m, label, hash = '') {
  const url = data.links[m];
  return url ? `<a class="link" href="${esc(url + (hash ? '/#' + encodeURIComponent(hash) : ''))}" target="_blank" rel="noopener noreferrer">${label} ${icon('launch')}</a>` : '';
}
function team() {
  return `<section class="card panel"><div class="toolbar"><h3>Workspace access</h3>
    <p class="muted">Members take and finish tasks. Managers can also hand out and close anyone's tasks, and manage accounts. Everyone can see all tasks and sales.</p></div>
    <table class="directory"><thead><tr><th>Username</th><th>Access</th><th>Duties</th><th></th></tr></thead>
    <tbody>${data.team.map(u => `<tr><td><strong>${esc(u.login)}</strong></td><td>${access[u.role]}${u.active ? '' : ' · disabled'}</td>
      <td>${esc(u.duties.map(d => data.duties[d]).join(', ') || '—')}</td><td><div class="row">
      ${u.active && u.role !== 'viewer' ? `<button class="link" data-duties="${esc(u.login)}">Duties</button>` : ''}
      ${u.login === data.user.login ? '<small>You</small>' : `<button class="link" data-toggle="${esc(u.login)}">${u.active ? 'Disable' : 'Enable'}</button>`}</div></td></tr>`).join('')}</tbody></table></section>
      ${recoveryNote()}
      <p class="muted foot">Duties decide what appears under My work. They do not grant access in the other apps.</p>`;
}

// Only a second manager or a recovery code helps a manager who forgets the password.
const alone = () => data.user.role === 'manager' && !data.demo && !data.recovery &&
  data.team.filter(u => u.active && u.role === 'manager').length === 1;
const made = () => date(data.recovery.slice(0,10));
function recoveryForm() {
  panel('Recovery code', `<p>This code lets you choose a new password if you forget yours. ${data.recovery ? `The new one replaces the code from ${made()}.` : ''}</p>
    <label>Your password<input type="password" name="current" required autocomplete="current-password"></label>`,
  `${button('close', 'Cancel', 'ghost')}<button class="button primary">Make a code</button>`, 'recovery');
}
const recoveryNote = () => data.demo ? '' : `<section class="card panel"><div class="toolbar between"><div><h3>Your recovery code</h3>
    <p class="muted">${data.recovery ? `Made ${made()}. It works once.` : 'You have none yet. It lets you back in if you forget your password.'}</p></div>
    ${button('recovery', data.recovery ? 'Make a new code' : 'Make a code')}</div></section>`;
function showCode(code) {
  panel('Your recovery code', `<p class="recovery-code">${esc(code)}</p>
    <p>Write it down with your username, <b>${esc(data.user.login)}</b>, and lock it away. Anyone who has both can open Workflow as you.</p>
    <p>It works once and is not shown again. Don’t keep it on this computer.</p>`, button('close', 'I wrote it down', 'primary'));
}
function panel(title, inner, footer = '', form = '') {
  editing = false;
  drawer.innerHTML = `<div class="between drawer-head"><h2 id="dialogTitle">${title}</h2>${tool('close', 'close', 'Close', 'ghost')}</div>
    ${form ? `<form id="${form}">` : ''}<div class="drawer-body"><div class="error" role="alert"></div>${inner}</div>
    ${footer ? `<div class="drawer-foot between">${footer}</div>` : ''}${form ? '</form>' : ''}`;
  if (!drawer.open) drawer.showModal();
  drawer.scrollTop = 0;
}
function paperRows(entries) {
  return entries.map(p => `<button class="paper-row" data-action="paper" data-id="${p.id}">
    <span class="stack small"><small>#${p.id} · Task ${p.task} · ${esc(p.actor)} · ${timestamp(p.at)}</small>
    ${esc(p.title)}<small>${esc(p.refs.join(' · '))}</small></span>
    ${badge(p.status === 'Awaiting review' ? 'late' : 'plain', p.status)}</button>`).join('');
}
function templateTools() {
  const n = data.notifications;
  if (!n) return '';
  return `<section class="stack segment"><div class="between"><h2>Document templates</h2>
    ${button('addTemplate','New template','primary','plus')}</div>
    ${data.templates.map(t => `<button class="paper-row" data-action="editTemplate" data-id="${t.id}">${esc(t.name)}<small>Edit template</small></button>`).join('')}
    <div class="stack small"><h3>Email notifications</h3>
    <p>${n.enabled ? 'Recipients: '+esc(n.mapped.join(', ') || 'None configured')+' · '+n.pending+' queued · '+n.failed+' with delivery errors' :
      data.demo ? 'Sample workspace. No email is sent.' : 'Off. Configure Workflow SMTP and recipients on the server.'}</p>
    ${n.failed && n.enabled ? button('retryMail','Retry queued email') : ''}
    <small>External signing is ${data.external ? 'enabled for signed custom documents' : 'off'}.</small></div></section>`;
}
function templateEditor(id) {
  const t = data.templates.find(t => t.id === id);
  panel(t ? 'Edit template' : 'New document template',`
    <div class="stack"><label>Document name<input required name="name" maxlength="80" value="${esc(t?.name)}"></label>
    <label>Document text<textarea name="body" maxlength="6000" rows="11" required>${esc(t?.body ?? '{{title}}\nRecords: {{refs}}\n\n{{evidence}}\n\nNext step: {{outcome}}')}</textarea></label>
    <small>Insert a field at the cursor. Missing values appear as (none). Only the document name and filled text are shared if you later invite a signer.</small>
    <div class="row wrap">${data.tokens.map(k => button('insertToken','{{'+k+'}}','slim')).join('')}</div>
    <input type="hidden" name="templateId" value="${esc(t?.id)}"><input type="hidden" name="revision" value="${esc(t?.revision)}"></div>`,
    `<button class="button primary">Save template</button>
      ${t ? '<button class="button danger" value="remove" formnovalidate>Delete template</button>' : ''}`,'templates');
}
function inviteControls(p) {
  const x = p.external;
  if (x?.signed) return `<section class="stack small"><strong>Signed externally by ${esc(x.signed.name)}</strong>
    <p>${esc(x.to)} · ${esc(x.signed.at)}</p><p>${esc(x.signed.consent)}</p><small>SHA-256 · ${esc(x.signed.digest)}</small></section>`;
  if (!data.external || !p.signature || !p.form.document || data.user.role !== 'manager') return '';
  return `<form id="invite" class="segment stack" data-id="${p.id}">
    <h3>Request an external signature</h3>
    ${x ? `<p>Invited ${esc(x.to)} · Expires ${new Date(x.expires).toLocaleString()}. Sending again replaces that link.</p><button type="button" class="button" data-action="revoke" data-id="${p.id}">Revoke link</button>` : ''}
    <label>Signer email<input type="email" required name="to" maxlength="254"></label>
    <label class="row"><input type="checkbox" required name="share">Share only the document name and filled text above with this recipient.</label>
    <small>Anyone with this private link can sign once within 72 hours.</small>
    <button class="button">Email signing link</button></form>`;
}
function paperwork() {
  const pending = data.papers.filter(p => p.status === 'Awaiting review');
  const filed = data.papers.filter(p => p.status !== 'Awaiting review');
  return `<div class="stack">${templateTools()}<h2>Awaiting manager review · ${pending.length}</h2>
    ${paperRows(pending) || '<p class="muted">Nothing waiting. Open a task to prepare paperwork.</p>'}
    <h2 class="segment">Archive · ${filed.length}</h2>${paperRows(filed) || '<p class="muted">Reviewed and superseded copies appear here.</p>'}</div>`;
}
function taskPapers(t, prepare) {
  const copies = data.papers.filter(p => p.task === t.id);
  if (!prepare && !copies.length) return '';
  return `<section class="segment stack"><h3>Paperwork</h3>${paperRows(copies)}
    ${prepare && !copies.some(p => p.status === 'Awaiting review') ? `<details>
      <summary>Prepare a review sheet</summary>
      <form id="prepare" class="stack">
        <small>Workflow includes the task details, owner, due date and linked records shown above. Everyone on the team can read this sheet.</small>
        <label>Document template<select name="template"><option value="">Standard review sheet</option>
          ${data.templates.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label>
        <p class="muted" id="templateText" hidden></p>
        <label>What did you check?<textarea name="evidence" required maxlength="1200"></textarea></label>
        <label>Proposed next step<textarea name="outcome" required maxlength="1200"></textarea></label>
        <button class="button primary">Send to managers</button>
      </form></details>` : ''}</section>`;
}
async function showPaper(id) {
  const p = await api('papers/' + id);
  const f = p.form;
  const task = data.tasks.find(t => t.id === p.task);
  const fields = [
    ['Source', apps[f.app] || (f.source === 'finding' ? 'Operations' : 'Workflow task')],
    ['Duty', data.duties[f.duty]], ['Assigned to', f.assignee || 'Unassigned'], ['Due', f.due],
    ['Records', f.refs.join(', ')], ['Sales', f.sales.join(', ')], ['Details', f.detail],
    ['Requested action', f.action], ['Blocked', f.blocked], ['Checked', f.evidence],
    ['Proposed next step', f.outcome], ['Submitted', p.actor + ' · ' + p.at],
    ['Electronic signature',p.signature && p.signature.name+' · '+p.signature.consent+'\nSHA-256 · '+p.signature.digest],
    ['Reviewed', p.reviewer && p.reviewer + ' · ' + p.reviewed], ['Review note', p.feedback]
  ];
  panel('Review sheet #' + p.id, `<article class="stack">
    <small>${esc(data.site?.name || 'Workflow')} · Task ${p.task} · ${esc(p.status)}</small>
    ${f.document ? `<section class="stack document-copy"><h2>${esc(f.document.name)}</h2><p>${esc(f.document.text)}</p></section>` : ''}
    <h2>${esc(f.title)}</h2>
    ${fields.filter(([,v]) => v).map(([k,v]) => `<div><strong>${k}</strong><p>${esc(v)}</p></div>`).join('')}
    <small>Internal review only. Complete business transactions in the source app.</small></article>
    ${inviteControls(p)}
    ${p.status === 'Awaiting review' && data.user.role === 'manager' ? `
      <form id="review" class="stack segment" data-id="${p.id}" data-origin-id="${p.task}" data-version="${f.version}">
      <label>Review note<textarea name="feedback" required maxlength="1200"></textarea></label>
      <label>Full name for signature<input name="signature" maxlength="100" autocomplete="off"></label>
      <label class="row"><input type="checkbox" name="consent">I agree to sign this document electronically.</label>
      <small>Signing records your account, typed name and time. Returning requires only a review note.</small>
      <div class="row wrap"><button class="button primary" value="signPaper">Sign and file</button>
      <button class="button" value="returnPaper">Return for changes</button></div></form>` : ''}`,
    `${task ? `<button class="button" data-task="${task.id}">Open task</button>` : ''}${button('printPaper','Print / Save PDF')}`);
}

async function detail(id) {
  const t = active = data.tasks.find(x => x.id === id);
  if (!t) throw Error('Refresh to find this task.');
  const manager = data.user.role === 'manager', own = t.assignee === data.user.login;
  const sales = t.sales.filter(s => data.sales.some(x => x.id === s));
  const act = canWrite() && open(t);
  panel(esc(t.title), `
    <div class="row wrap">${dueBadge(t)}${t.severity === 'high' ? badge('late', 'High priority') : ''}${badge('plain', data.duties[t.duty])}<small>Task ${t.id}</small></div>
    <p>${prose(t.detail) || 'No description.'}</p>
    ${t.action && t.listed ? `<div class="message">${icon('arrow')}<div>${esc(t.action)}</div></div>` : ''}
    ${t.blocked && open(t) ? `<div class="message warn"><div><b>Blocked.</b> ${esc(t.blocked)}</div></div>` : ''}
    ${t.waits.length && open(t) ? `<div class="message warn">Parts for this sale are still open: ${esc(t.waits.join(', '))}.</div>` : ''}
    ${open(t) && !t.listed ? '<div class="message warn">The records behind this task are missing or damaged right now. Check the source app before you act.</div>' : ''}
    ${t.app ? link(t.app, 'Open ' + apps[t.app], data.pages[t.kind]) : ''}
    <div class="grid"><div><small>Who has it</small><h4>${esc(t.assignee ?? 'Nobody yet')}</h4></div><div><small>Due</small><h4>${t.due ? date(t.due) : 'No date'}</h4></div></div>
    ${t.repeat ? `<div class="between"><small>Repeats ${t.repeat}. ${open(t) ? 'When this one is done, the next is' : 'The next one is'} due ${date(t.next)}. It appears 14 days before.</small>${canWrite() && (manager || own) ? button('stop', 'Stop repeating', 'ghost') : ''}</div>` : ''}
    ${t.reason ? `<div class="stack small"><small>Reason for closing</small><p>${esc(t.reason)}</p></div>` : ''}
    ${t.refs.length ? `<section class="stack small segment"><h3>Records</h3><div class="row wrap">${t.refs.map(r => badge('id', r)).join('')}</div>
      ${sales.map(s => `<button class="link" data-sale="${s}">Follow sale ${s} ${icon('arrow')}</button>`).join('')}</section>` : ''}
    ${taskPapers(t, act && t.listed && (manager || own))}
    ${act && (manager || own) ? `<form id="assign" class="segment row"><label class="grow">Hand over to<select name="assignee" required><option value="">Choose a person</option>
      ${data.people.filter(p => p.login !== t.assignee).map(p => `<option value="${esc(p.login)}">${esc(p.login)}${p.duties.includes(t.duty) ? ' · ' + data.duties[t.duty] : ''}</option>`).join('')}</select></label>
      <button class="button">Hand over</button></form>` : ''}
    ${canWrite() ? `<form id="note" class="segment stack"><label>${act && (manager || own) ? t.confirm ? 'Note, why it is blocked, or how it was done' : 'Note, or why it is blocked or closed' : 'Note'}<textarea name="note" rows="2" maxlength="1200" required></textarea></label>
      <div class="row wrap"><button class="button">Add note</button>
      ${act && !t.blocked && (manager || own) ? '<button class="button" name="block" value="1">Mark blocked</button>' : ''}
      ${act && t.listed && (manager || own) ? `<button class="button ${t.confirm ? 'primary' : 'ghost danger'}" name="close" value="1">${t.confirm ? 'Mark done' : 'Close anyway'}</button>` : ''}</div>
      ${act && !t.confirm ? `<small>This task finishes by itself once ${esc(t.source === 'finding' ? 'a new Operations check no longer finds the problem' : apps[t.app] + ' publishes the change')}. Closing it here changes nothing in the other apps.</small>` : ''}</form>` : ''}
    <section class="stack segment"><h3>Activity</h3><ul class="history" id="history"></ul></section>`,
  canWrite() ? [act && !own && (!t.assignee || manager) ? button('take', 'Take this task', 'primary') : '',
    act && t.assignee && (own || manager) ? button('release', 'Release') : '',
    act && t.blocked && (own || manager) ? button('unblock', 'No longer blocked') : '',
    t.state === 'closed' ? button('reopen', 'Reopen') : ''].join('') : '');
  const rows = await api('history/' + t.id);
  if (active === t && $('#history')) $('#history').innerHTML = rows.map(h =>
    `<li>${esc(h.event)}${h.note ? `<br>${h.actor ? esc(h.note) : prose(h.note)}` : ''}<small>${esc(h.actor ?? 'Workflow')} · ${timestamp(h.at)}</small></li>`).join('');
}
function saleDetail(id) {
  const s = data.sales.find(x => x.id === id);
  if (!s) throw Error('Refresh to find this sale.');
  active = null;
  const tasks = openFor(id);
  panel(s.id, `<div><h3>${s.qty} × ${esc(s.label)}</h3><p class="muted">${esc([s.customer, s.reference, 'Due ' + date(s.due)].filter(Boolean).join(' · '))}</p></div>
    ${track(s)}
    ${s.dispatch ? `<section class="counts" aria-label="Dispatch quantities">${[['Shipped',s.dispatch.shipped],['Packed',s.dispatch.packed],['Left to pack',s.dispatch.remaining]].map(([name,n])=>
      `<div><small>${name}</small><b>${n==null?'Unknown':esc(n)}</b></div>`).join('')}</section>` : ''}
    ${packingPanel(s, tasks.length)}
    <section class="stack segment"><h3>What happens next</h3>${tasks.length ? taskList(tasks) : '<p class="muted">No open tasks for this sale.</p>'}</section>
    <section class="stack segment"><h3>Linked records</h3>${s.documents.length ? `<ul class="docs">${s.documents.map(d =>
      `<li><div><b>${esc(d.id)}</b> · ${esc(d.what)}<br><small>${esc(apps[d.app])}</small></div>${badge('', words(d.status))}</li>`).join('')}</ul>`
      : '<p class="muted">Nothing else is linked to this sale yet.</p>'}
    <p class="muted">Parts can be shared with other sales.</p></section>`);
  connectPacking(drawer, s);
  paint(drawer);
}
const dutyChecks = (chosen = []) => `<fieldset class="checks"><legend>Duties</legend>${Object.entries(data.duties).map(([id, label]) =>
  `<label><input type="checkbox" name="duties" value="${id}" ${chosen.includes(id) ? 'checked' : ''}>${label}</label>`).join('')}</fieldset>`;
function taskForm() {
  panel('New task', `<label>What needs doing<input name="title" required maxlength="120"></label>
    <label>Details<textarea name="detail" rows="3" maxlength="1200" placeholder="Optional"></textarea></label>
    <div class="grid"><label>Who should do it<select name="duty" required><option value="">Choose a duty</option>${Object.entries(data.duties).map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <label>Due date<input type="date" name="due"></label></div>
    <label>Repeat<select name="repeat"><option value="">Does not repeat</option><option value="weekly">Every week</option><option value="monthly">Every month</option><option value="yearly">Every year</option></select></label>
    <label>Record number<input name="ref" maxlength="20" placeholder="Optional, for example PO-4002"></label>
    <label class="check"><input type="checkbox" name="urgent" value="1">High priority</label>
    <input type="hidden" name="request" value="${crypto.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2)}">`,
  `${button('close', 'Cancel', 'ghost')}<button class="button primary">Add task</button>`, 'create');
}
function accountForm(kind, member) {
  const forms = {
    team:['Add team member', `${credentials(true)}<label>Access<select name="role"><option value="member">Member · take and finish tasks</option>
      <option value="viewer">Read only</option><option value="manager">Manager · full access</option></select></label>${dutyChecks()}
      <p class="muted">Share the temporary password privately. Ask the new member to change it after signing in.</p>`, 'Add member'],
    duties:['Duties for ' + esc(member?.login), `<input type="hidden" name="login" value="${esc(member?.login)}">${dutyChecks(member?.duties)}`, 'Save duties'],
    password:['Change password', `<label>Current password<input type="password" name="current" required autocomplete="current-password"></label>
      <label>New password · at least 12 characters<input type="password" name="password" required minlength="12" maxlength="256" autocomplete="new-password"></label>
      <small>Changing your password signs you out on all devices.</small>`, 'Save password']
  };
  const [title, inner, save] = forms[kind];
  panel(title, inner, `${button('close', 'Cancel', 'ghost')}<button class="button primary">${save}</button>`, kind);
}

async function change(task, fields, message) {
  let failure;
  try { await api('tasks', { id:task.id, version:task.version, ...fields }); } catch (error) { failure = error; }
  if (!failure) window.suiteDrafts?.discard();
  if (!data) throw failure;
  editing = false;
  await refresh();
  if (drawer.open) await detail(task.id);
  if (failure) throw failure;
  toast(message);
}
async function execute(target) {
  const d = target.dataset;
  if (d.step) {
    const w=windows.get(d.section);
    if(!w) return;
    w.offset=Math.max(0,w.offset+Number(d.step)*pageSize);
    render();
    const first=$(`[data-section="${d.section}"]:not(:disabled)`);
    first?.focus();
    first?.scrollIntoView({block:'nearest'});
    return;
  }
  if (d.take) return change(data.tasks.find(t => t.id === Number(d.take)), { action:'take' }, 'This task is yours');
  if (d.task) return detail(Number(d.task));
  if (d.sale) return saleDetail(d.sale);
  if (d.page) {
    windows.clear();
    drawer.close();
    page = d.page; filter = 'open'; query = ''; duty = '';
    await refresh();
    window.scrollTo(0,0);
    return;
  }
  if (d.filter) { page = 'all'; filter = d.filter; return render(); }
  if (d.view) { view = d.view; render(); return $(`[data-view=${view}]`).focus(); }
  if (d.rows) { rowsBy = d.rows; showResults(); return $(`[data-rows=${rowsBy}]`).focus(); }
  if (d.duties) return accountForm('duties', data.team.find(u => u.login === d.duties));
  if (d.toggle) {
    const u = data.team.find(x => x.login === d.toggle);
    if (confirm(u.active ? `Disable access for ${u.login}? Their open tasks go back to the team.` : `Enable access for ${u.login}?`)) {
      await api('team', { action:'toggle', login:u.login, active:!u.active });
      await refresh();
    }
    return;
  }
  switch (d.action) {
    case 'pulse':
      active = null;
      panel('Operations Pulse','<div id="pulse"></div>');
      return pulseView($('#pulse',drawer),data,()=>api('pulse'),body=>api('pulse-supply',body));
    case 'quote-lab':
      active = null;
      panel('Order strategy lab','<div id="fit-panel"></div>');
      return orderFit($('#fit-panel',drawer));
    case 'facility':
      active = null;
      panel('Network planning', '<div id="facilities"></div>');
      return facilityTwin($('#facilities',drawer),data);
    case 'exercise':
      if (!data.demo) return;
      active = null;
      panel('Recovery exercise', '<div id="responses"></div>');
      return decisionCenter($('#responses',drawer));
    case 'window':
      active = null;
      panel('Plan a shared shift', `<p>All confirmed sales, regardless of search. Plan one station for one day. Subtract breaks first. Enter only downtime inside the remaining window.</p>
        <div class="shift-window"></div>
        <p class="muted">Snapshot at opening. Estimates cover listed lines only. No booked losses or shipping guarantees. Check pickup times and open work before promising delivery. Closing clears the plan. Nothing is reserved.</p>`);
      return connectWindow($('.shift-window', drawer), data.sales, data.today, data.tasks, data.feeds, snapshot => {
        panel('Recovery review', '<div id="responses"></div>');
        decisionCenter($('#responses', drawer), snapshot);
      });
    case 'addTemplate': return templateEditor();
    case 'editTemplate': return templateEditor(d.id);
    case 'insertToken': {
      const field = $('#templates textarea');
      field.setRangeText(target.textContent,field.selectionStart,field.selectionEnd,'end');
      field.focus(); editing = true; return;
    }
    case 'revoke':
      if (!confirm('Revoke the current signing link?')) return;
      await api('revoke',{paper:Number(d.id)});
      return showPaper(Number(d.id));
    case 'retryMail': await api('retry-mail',{}); return refresh();
    case 'paper': return showPaper(Number(d.id));
    case 'printPaper': return window.print();
    case 'export': return exportTasks();
    case 'clear': query = ''; filter = 'open'; duty = ''; return render();
    case 'refresh': await refresh(true); return toast('Records refreshed');
    case 'new': return taskForm();
    case 'close': if (!editing || confirm('Discard what you typed?')) drawer.close(); return;
    case 'logout': windows.clear(); window.suiteDrafts?.stop(); await api('logout', {}); data = null; page = 'mine'; return auth(false);
    case 'addMember': return accountForm('team');
    case 'recovery': return recoveryForm();
    case 'forgot': return forgot();
    case 'signin': return auth(false);
    case 'password': return accountForm('password');
    case 'take': return change(active, { action:'take' }, 'This task is yours');
    case 'release': return change(active, { action:'release' }, 'Task released');
    case 'unblock': return change(active, { action:'unblock' }, 'Task unblocked');
    case 'stop': return change(active, { action:'stop' }, 'This task no longer repeats');
    case 'reopen': return change(active, { action:'reopen' }, 'Task reopened');
  }
}
async function guarded(run) {
  if (busy) return;
  busy = true;
  const box = $('.error', drawer.open ? drawer : app);
  if (box) box.textContent = '';
  try { await run(); } catch (error) { fail(error); } finally { busy = false; }
}
document.addEventListener('click', e => {
  const target = e.target.closest('[data-step],[data-take],[data-action],[data-task],[data-sale],[data-page],[data-filter],[data-view],[data-rows],[data-toggle],[data-duties]');
  if (target) guarded(() => execute(target));
});
drawer.addEventListener('cancel', e => {
  if (busy || (editing && !confirm('Discard what you typed?'))) e.preventDefault();
});
document.addEventListener('input', e => {
  if (e.target.id === 'search') { query = e.target.value; showResults(); }
  else if (e.target.closest('dialog form')) editing = true;
  // A repeating task needs a first due date.
  if (e.target.name === 'repeat') e.target.form.due.required = !!e.target.value;
});
document.addEventListener('change', e => {
  if(e.target.dataset.limit && sizes.includes(Number(e.target.value))) {
    const section=e.target.dataset.limit;
    pageSize=Number(e.target.value);
    for(const w of windows.values()) w.offset=0;
    render(); $(`[data-limit="${section}"]`)?.focus();
    return;
  }
  if (e.target.name === 'template') {
    const text = $('#templateText');
    text.textContent = data.templates.find(t => t.id === e.target.value)?.body || '';
    text.hidden = !text.textContent;
  }
  if (e.target.id === 'duty') { duty = e.target.value; showResults(); }
});
for (const event of ['pointerover', 'pointerleave', 'focusin']) document.documentElement.addEventListener(event, describe);
document.addEventListener('scroll', () => tip.hidden = true, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') tip.hidden = true; });
document.addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target, values = new FormData(form), input = Object.fromEntries(values);
  guarded(async () => {
    if (form.id === 'templates') input.id = input.templateId;
    if (form.id === 'templates' && e.submitter?.value === 'remove') {
      if (!confirm('Delete this template? Filed copies will remain.')) return;
      input.remove = true;
    }
    if (form.id === 'invite') {
      if (!confirm('Send this document link to '+input.to+'?')) return;
      const paper = Number(form.dataset.id);
      await api('invite',{paper,to:input.to,share:!!input.share});
      await showPaper(paper);
      return toast('Invitation sent');
    }
    if (form.id === 'prepare') input.revision = data.templates.find(t => t.id === input.template)?.revision;
    if (form.id === 'review') input.consent = !!input.consent;
    if (form.id === 'prepare' || form.id === 'review') {
      const review = form.id === 'review';
      const fields = review ? { id:Number(form.dataset.originId), version:Number(form.dataset.version),
        paper:Number(form.dataset.id), action:e.submitter?.value } :
        { id:active.id, version:active.version, action:'submitPaper' };
      await api('tasks', { ...fields, ...input });
      editing = false;
      window.suiteDrafts?.discard();
      await refresh();
      if (review) await showPaper(fields.paper);
      else await detail(fields.id);
      toast(review ? 'Review filed' : 'Sent for manager review');
      return;
    }
    if (form.id === 'assign') return change(active, { action:'assign', assignee:input.assignee }, 'Handed to ' + input.assignee);
    if (form.id === 'note') {
      const action = ['close','block'].includes(e.submitter?.name) ? e.submitter.name : 'note';
      return change(active, { action, note:input.note }, { close:'Task closed', block:'Marked blocked', note:'Note added' }[action]);
    }
    let reply;
    if (form.id === 'create') await api('tasks', { ...input, urgent:!!input.urgent, action:'create' });
    else if (['team','duties'].includes(form.id)) await api('team', { ...input, duties:values.getAll('duties'), action:form.id === 'duties' ? 'duties' : 'create' });
    else reply = await api(form.id, input);
    editing = false;
    drawer.close();
    if (form.id === 'password') { data = null; auth(false); return toast('Sign in with your new password.'); }
    await refresh();
    if (form.id === 'recovery') showCode(reply.code);
    if (form.id === 'recover') toast('Your password is changed. That recovery code no longer works.');
    if (['login','recover'].includes(form.id)) resumeEditor();
    if (form.id === 'create') toast('Task added');
  });
});
// Keep a page that is left open up to date, without disturbing anyone's typing.
setInterval(() => {
  if (!data || busy || drawer.open || document.hidden || document.activeElement?.id === 'search') return;
  api('state').then(next => { if (data && !busy && !drawer.open) { data = next; snapshotNumber++; render(); } }).catch(() => {});
}, 60_000);
start().catch(error => {
  app.innerHTML = `<div class="loading"><h3>Unable to open Workflow</h3><p>${esc(error.message)}</p></div>`;
});
