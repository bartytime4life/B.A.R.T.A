import { ordersCsv } from './orders-csv.js';
import { siteDay, dueSoon, booked, summarize, summaryCards, insights, lineProgress } from './insights.js';
import { openHelp } from './help.js';
import { openAssistant, isOpen } from './assistant.js';
import { orderFacts, listFacts } from './facts.js';

const $ = (s, root = document) => root.querySelector(s);
const app = $('#app'), drawer = $('#drawer'), notice = $('#notice');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const icons = {
  insights:'M3 20h18M5 16v-4m7 4V4m7 12V8',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.83Q12 12 12 14m0 3v.1',
  orders:'M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6M9 12h4',
  customers:'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M17 4a4 4 0 0 1 0 7m1 4q4 1 3 6',
  stock:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  connections:'M3 4h6v6H3zM15 14h6v6h-6zM6 10v4q0 3 3 3h6M18 14v-4q0-3-3-3H9',
  team:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM9 12l2 2 4-5',
  plus:'M12 5v14M5 12h14',close:'M6 6l12 12M6 18 18 6',right:'m9 6 6 6-6 6',
  arrow:'M5 12h14m-6-6 6 6-6 6',launch:'M7 17 17 7M7 7h10v10',
  calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h1m4 0h1m4 0h1M7 17h1',
  refresh:'M20 4v6h-6m6 0a8 8 0 1 0-1 7',export:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0M15.5 15.5 21 21',
  logout:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  send:'m3 3 19 9-19 9 3-9-3-9zm3 9h8',
  print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
  ask:'M4 4h16v12H11l-5 4v-4H4zM8 8.5h8M8 12h5',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.5',
  shipping:'M2 17V5h12v12H8m6-9h4l4 5v4h-2m-6 0h2M8 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M20 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  operations:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
const brand = '<div class="brand"><suite-menu></suite-menu><img src="/mark.svg" alt="">Sales</div>';
const button = (action, label, kind='', symbol='') =>
  `<button type="button" class="button ${kind}" data-action="${action}">${symbol?icon(symbol):''}${label}</button>`;
const tool = (action, symbol, label, kind='') =>
  `<button type="button" class="icon ${kind}" data-action="${action}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`;
const badge = (stage, label=stage) => `<span class="badge ${stage}">${esc(label)}</span>`;
const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const money = n => usd.format(n/100);
const sum = rows => rows.reduce((total,r) => total+r.total,0);
const date = value => new Date(value+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const timestamp = value => new Date(value).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
function avatar(name) {
  const initials = name.trim().split(/\s+/).slice(0,2).map(s => s[0]).join('').toUpperCase();
  return `<span class="avatar tone${name.charCodeAt(0)%5}" aria-hidden="true">${esc(initials)}</span>`;
}
const pages = {orders:'Orders',insights:'Insights',customers:'Customers',stock:'Inventory',connections:'Connections',team:'Team'};
const status = {quote:'Quote',confirmed:'Confirmed',sent:'Sent to Desk',retry:'Retry needed',sending:'Sending',cancelled:'Cancelled'};
let data, page='orders', filter='all', query='', active, busy=false, timer, editing=false;
const canWrite = () => data.user.role !== 'viewer';


// Keep the original controls and edit version while the new process authenticates
// the owner. Never send a draft to the server or replay an interrupted submit.
let parked;
window.suiteEditor = {busy: () => busy || isOpen()};
function requireLogin() {
  if (!data) return;
  if (drawer.open) {
    parked = {
      owner:data.user.login, role:data.user.role, active, editing, page, query, filter,
      focus:document.activeElement, scroll:drawer.scrollTop, nodes:[...drawer.childNodes]
    };
    drawer.close();
    drawer.replaceChildren();
  }
  data = active = null;
  editing = false;
  page = 'orders';
  query = '';
  filter = 'all';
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
  ({active, editing, page, query, filter} = draft);
  render();
  drawer.replaceChildren(...draft.nodes);
  drawer.showModal();
  draft.focus?.focus({preventScroll:true});
  drawer.scrollTop = draft.scroll;
}

async function api(path, body) {
  const res = await fetch('/api/'+path, body ? {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  } : {});
  const reply = await res.json();
  if (!res.ok) {
    if (res.status === 401 && !['login','password','recover','recovery'].includes(path)) {
      requireLogin();
    }
    throw Error(reply.error || 'Check the Sales server.');
  }
  return reply;
}

function toast(message) {
  notice.textContent=message;
  notice.hidden=false;
  clearTimeout(timer);
  timer=setTimeout(()=>notice.hidden=true,3600);
}
function fail(error) {
  const box = $('.error',drawer.open?drawer:app);
  if (!box) return toast(error.message);
  box.textContent=error.message;
  box.scrollIntoView({block:'nearest'});
}

function credentials(first=false) {
  return `<label>Username<input name="login" required minlength="2" maxlength="48" autocomplete="username"></label>
    <label>${first?'New password · at least 12 characters':'Password'}<input name="password" type="password"
    minlength="12" maxlength="256" autocomplete="${first?'new':'current'}-password" required></label>`;
}
function auth(setup) {
  app.innerHTML=`<section class="auth"><div>${brand}<div class="card">
    <h2>${setup?'Create your manager account':'Sign in to Sales'}</h2>
    <p class="muted">${setup?'Set up the first account on this computer. You can add colleagues under Team.':'Use the account from your Sales manager.'}</p>
    <form class="stack" id="${setup?'setup':'login'}">${credentials(setup)}
    <div class="error" role="alert"></div><button class="button primary">${setup?'Create account':'Sign in'}${icon('arrow')}</button></form>
    ${setup ? '' : '<button class="link" data-action="forgot">Forgot your password?</button>'}</div><a class="auth-link" target="_blank" rel="noopener noreferrer" href="https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/${setup?'install':'troubleshooting'}.md">${icon('help')} ${setup?'Setup guide':'Help signing in'} ${icon('launch')}</a></div></section>`;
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
  if(data.demo && !data.practice) await tourFromLink();
}

let tourStep=0;
function tourFromLink(){
  if(location.hash==='#insights-tour')return launchTour(true);
  if(location.hash==='#tour')return launchTour();
}
async function launchTour(insightsOnly=false) {
  if(!data?.demo || data.practice || drawer.open || $('#sales-tour')) return;
  const {present,insightsStart}=await import('./tour.js');
  const label=step=>{
    tourStep=step;
    const start=$('[data-action="walkthrough"]');
    if(start) start.innerHTML=(step?'Resume tour':'Start guided tour')+' '+icon('arrow');
  };
  const inspect=id=>guarded(()=>detail(id,true));
  await present(data,{esc,icon,date,money,inspect},insightsOnly?insightsStart:tourStep,(step,action,review)=>{
    label(step);
    if(['#tour','#insights-tour'].includes(location.hash))history.replaceState(null,'',location.pathname+location.search);
    if(action==='insights') {
      page='insights'; filter='all'; query=''; render();
      $(`input[name="measure"][value="${review.measure}"]`).checked=true;
      if(review.day!==undefined) $(`[data-day="${review.day}"]`)?.click();
      const {customers}=summarize(data.orders,today);
      document.querySelectorAll('.rank').forEach((el,i)=>{
        el.open=review.expanded.has(customers[i].id||customers[i].name);
      });
      window.scrollTo(0,0);
    } else if(action==='guide') guarded(()=>execute($('[data-action="tour"]')));
    else if(action) guarded(()=>detail(action));
  },insightsOnly);
}
window.addEventListener('hashchange',()=>{
  if(data?.demo) guarded(tourFromLink);
});

function startDrafts() {
  const owner = data.user.login;
  window.suiteDrafts?.start(['Sales', owner, data.user.role, data.site?.id], {
    active: () => data?.user.login === owner,
    root: () => drawer.open ? drawer : null,
    context() {
      const kind = $('#quote', drawer) ? 'quote' : '';
      if (!kind) return null;
      return {kind, id:active?.id, version:active?.version,
        count:drawer.querySelectorAll('.line-block').length};
    },
    open(d) {
      if (!canWrite() || drawer.open || parked?.owner === owner) return false;
      if (d.kind !== 'quote' || !Number.isInteger(d.count) || d.count < 0 || d.count > 50) return false;
      const record = data.orders.find(o => o.id === d.id);
      if (d.id && (!record || record.version !== d.version)) return false;
      editor(record || null);
      $('#lines').innerHTML = Array.from({length:d.count}, () => lineRow()).join('');
      return true;
    },
    after() {
      editing = true;
      $('input[name=customer]',drawer).readOnly = !!$('select[name=customerId]',drawer)?.value;
      totals();
    }
  });
}
if (window.suiteDrafts) new MutationObserver(() => {
  if (data && !drawer.open && !parked) window.suiteDrafts.discard();
}).observe(drawer, {attributes:true,attributeFilter:['open']});

async function refresh(force=false) {
  data = await api(force?'refresh':'state');
  render();
  startDrafts();
}

function render() {
  const { user, site, demo } = data;
  const manager = user.role === 'manager';
  if (page === 'team' && !manager) page='orders';
  const connected = Object.values(data.feeds).filter(f => f.state==='verified').length;
  const nav = Object.entries(pages).filter(([id])=>manager || id!=='team').map(([id,label])=>
    `${id==='connections'?'<span class="eyebrow extra">Settings</span>':''}
    <button data-page="${id}" class="nav ${id===page?'active':''}" ${id===page?'aria-current="page"':''}>${icon(id)}${label}</button>`).join('');
  const title = page==='orders'?'Sales orders':pages[page];
  document.title = title+' · Sales';
  app.innerHTML = `<div class="shell"><aside>${brand}
    <nav aria-label="Workspace"><span class="eyebrow">Workspace</span>${nav}
      <button class="nav help-nav" data-action="help">${icon('help')}Help center</button></nav>
    <div class="bottom">
      <div class="site-switch"><b>${esc(site?.name||'Local workspace')}</b><small>${data.practice?'Practice, nothing is kept':demo?'Sample workspace':connected+' of 5 sources loaded'}</small></div>
      <div class="profile">${tool('help','help','Help center','ghost mobile-help')}${avatar(user.login)}
        <div class="grow">${demo?(data.practice?'Practice':'Alex'):`<button data-action="password" title="Change password">${esc(user.login)}</button>`}
        <br><small>${user.role==='viewer'?'Read only':user.role==='manager'?'Manager':'Sales'}</small></div>
        ${demo?'':tool('logout','logout','Sign out','ghost')}
      </div></div></aside>
    <main>
      <div class="between wrap heading"><div><p class="muted">${esc(site?.name||'Local workspace')} · USD</p><h1>${title}</h1></div>
        <div class="row wrap">${tool('refresh','refresh','Refresh records')}
        ${['orders','insights'].includes(page)?button('ask-list','Ask AI','','ask'):''}
        ${canWrite() && page==='customers'?button('newCustomer','New customer','','plus'):''}
        ${canWrite() && ['orders','customers'].includes(page)?button('new','New quote','primary','plus'):''}
        ${page==='team'?button('addMember','Add member','primary','plus'):''}</div>
      </div>
      <div class="error" role="alert"></div>
      ${data.practice?`<div class="demo-note">${icon('info')}<span>This is a practice copy. Look around and change anything. It is empty again when it stops.</span></div>`:demo?`<div class="demo-note sample-tour">${icon('info')}<span>Fictional data resets on restart. Sending is off.</span><button data-action="tour">Demo guide</button>
        ${page==='insights'?`<button data-action="insight-tour">${icon('insights')} Tour Insights</button>`:''}
        <button data-action="walkthrough">${tourStep?'Resume tour':'Start guided tour'} ${icon('arrow')}</button></div>`:''}
      ${page!=='team' && alone()?`<div class="demo-note">${icon('info')}<button data-page="team">You are the only manager. Make a recovery code, in case you forget your password.</button></div>`:''}
      ${page==='orders'||page==='insights'?overview():page==='connections'?connections():page==='team'?team():directory()}
    </main></div>`;
  if ($('#results')) showResults();
}

let today, sortKey='id', ascending=false;
const sortOptions={id:'Order',customer:'Customer',dueDate:'Due date',total:'Value'};
function sortHead(key) {
  const current=sortKey===key;
  return `<th class="${key==='total'?'right':''}" ${current?'aria-sort="'+(ascending?'ascending':'descending')+'"':''}>
    <button data-sort="${key}">${sortOptions[key]} <span aria-hidden="true">${current?(ascending?'↑':'↓'):'↕'}</span></button></th>`;
}
function matches(o, mode) {
  if (mode==='all') return true;
  if (mode==='booked') return booked(o);
  if (mode==='due') return dueSoon(o,today);
  if (mode==='attention') return o.review || !!o.issue || o.stage==='retry';
  return o.stage===mode;
}
function overview() {
  today=siteDay(data.site);
  const model=summarize(data.orders,today);
  const ui={esc,icon,date,money};
  const cards=summaryCards(model,ui,filter);
  if(page==='insights') return cards+insights(model,ui);
  const rows = mode => data.orders.filter(o=>matches(o,mode));
  const review=rows('attention');
  return `${cards}
    ${review.length ? `<div class="demo-note">${icon('info')}<button data-filter="attention">Review ${review.length} flagged order(s) →</button></div>` : ''}
    <section class="card panel"><div class="between toolbar">
      <div class="filters" aria-label="Order filters">${[['all','All orders'],['quote','Quotes'],['confirmed','Confirmed'],['sent','Sent'],
      ...(['all','quote','confirmed','sent'].includes(filter)?[]:[[filter,({booked:'Booked',due:'Due soon',attention:'Review'})[filter]]])].map(([id,title])=>
        `<button class="chip ${id===filter?'active':''}" data-filter="${id}" aria-pressed="${id===filter}">${title}<span>${rows(id).length}</span></button>`).join('')}</div>
      ${search('Search orders…',true)}
      <label class="compact-sort">Sort by<select id="sort-orders">${Object.entries(sortOptions).map(([key,name])=>
        [true,false].map(up=>`<option value="${key}-${up}" ${key===sortKey&&up===ascending?'selected':''}>${name} ${up?'↑':'↓'}</option>`).join('')).join('')}</select></label>
      </div><div id="results"></div></section>`;
}

function search(prompt, csv=false) {
  return `<div class="row tools"><label class="search">${icon('search')}<input id="search" type="search" value="${esc(query)}"
    placeholder="${prompt}" aria-label="${prompt}"></label>${csv?tool('csv','export','Export filtered orders as CSV'):''}</div>`;
}
const includes = text => text.toLowerCase().includes(query.toLowerCase().trim());
const results = () => data.orders.filter(o => matches(o,filter) && includes([
  o.id,o.reference,o.po,o.customer,o.customerId,o.stage,...o.lines.map(l=>l.item),...o.signals.map(s=>s.id),
  ...o.shipments.flatMap(s=>[s.id,s.tracking]),...o.returns.map(r=>r.id),...o.signals.flatMap(s=>s.returns||[]),
  ...o.materials.flatMap(m=>[m.id,m.item,...m.documents.map(d=>d.id)])].join(' ')))
  .sort((a,b)=>(ascending?1:-1)*(sortKey==='total'?a.total-b.total:
    collator.compare(a[sortKey],b[sortKey])));
const collator=new Intl.Collator('en-US',{numeric:true,sensitivity:'base'});

function remaining(o) {
  if (o.stage!=='sent'||o.review||o.signals.length!==1||!o.signals[0].balance) return '';
  const signal=o.signals[0];
  return `<small class="row-progress">${lineProgress(signal)}${signal.balance.remaining} left</small>`;
}
function empty(title, note, action='') {
  return `<div class="empty"><h3>${title}</h3><p>${note}</p>${action}</div>`;
}
function stage(o) {
  if (o.review) return badge('retry','Check records');
  if (o.filled) return badge('fulfilled','Fulfilled');
  if (o.stage==='sent') {
    const returned = o.returns.filter(r=>r.state==='applied').reduce((n,r)=>n+r.qty,0);
    const dispatched = o.shipments.filter(s=>['shipped','delivered'].includes(s.status)).reduce((n,s)=>n+quantity(s),0);
    if (returned && returned===dispatched) return badge('confirmed','Returned');
    if (dispatched) return badge('shipped',dispatched-returned<quantity(o)?'Part shipped':'Dispatched');
  }
  return badge(o.stage,status[o.stage]);
}
function showResults() {
  const target=$('#results');
  if (page!=='orders') { target.innerHTML = directoryRows(); return; }
  const rows = results();
  if (!rows.length) {
    target.innerHTML = !data.orders.length ? empty('Your order book is empty','Start with a quote for a customer and a finished product.',
      canWrite()?button('new','Create first quote','primary','plus'):'') :
      empty('No matching orders','Try a different customer, reference or status.',button('clear','Show all orders'));
    return;
  }
  target.innerHTML=`<table class="orders"><thead><tr>${sortHead('id')}${sortHead('customer')}${sortHead('dueDate')}
      <th>Status</th>${sortHead('total')}<th aria-label="Details"></th></tr></thead>
    <tbody>${rows.map(o=>`<tr data-order="${o.id}">
      <td><button class="link" data-order="${o.id}">${o.id}</button></td>
      <td><div class="pair">${avatar(o.customer)}<div><strong>${esc(o.customer)}</strong>
        <small>${esc(o.lines[0].item)}${o.lines.length>1?' +'+(o.lines.length-1):' × '+o.lines[0].qty}</small></div></div></td>
      <td>${date(o.dueDate)}${dueSoon(o,today)&&Date.parse(o.dueDate)<today?'<small class="red">Overdue</small>':''}</td><td>${stage(o)}${remaining(o)}</td><td class="right money">${money(o.total)}</td>
      <td class="tight">${icon('right')}</td></tr>`).join('')}</tbody></table>
      <div class="between foot"><span>${rows.length} of ${data.orders.length} orders</span><span>${money(sum(rows.filter(o=>o.stage!=='cancelled')))} excluding cancelled</span></div>`;
}

function directory() {
  const ledger = page==='customers';
  return `<section class="card panel"><div class="between toolbar">
    <div><h3>${ledger?'Your customers':'Purchasing inventory'}</h3>
      <p class="muted">${ledger?'Active customers shared by Accounting, and any you brought in from other software.':'Available across bins. Finished products are managed in Demand Desk.'}</p></div>
    ${ledger&&data.undoable?button('review-undo','Undo the last import','slim'):''}
    ${search(ledger?'Find a customer…':'Search SKU or item…')}</div><div id="results"></div></section>`;
}
function directoryRows() {
  const ledger = page==='customers';
  const values=new Map();
  if(ledger) for(const o of data.orders) {
    const id=o.customerId||data.customers.find(c=>c.id===c.ownId&&c.name===o.customer)?.id;
    if(id&&booked(o))values.set(id,(values.get(id)??0)+o.total);
  }
  const rows = (ledger?data.customers:data.items).filter(r=>includes(r.id+' '+r.name+' '+(r.address||'')+' '+(r.email||'')+' '+(r.phone||'')));
  if (!rows.length) return query?empty('No matches','Check the spelling or clear the search.',button('clear','Clear search')):
    empty('No shared records yet',ledger?'Turn on customer sharing in Ledger to choose saved customers here, or bring in a list with Switch to B.A.R.T.A. You can also type a name on a quote.':'Check that Purchasing has published active items and stock balances.',button('connections','Check connections'));
  return `<table class="directory"><thead><tr>${(ledger?['Customer','Terms','Address','']:['Item','SKU','Unit','Available']).map((h,i)=>`<th class="${i===3?'right':''}">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>`<tr><td><div class="pair">${ledger?avatar(r.name):''}<div><strong>${esc(r.name)}</strong>
    ${ledger?`<small>${r.id===r.ownId?'Only in Sales':esc(r.id)}${values.has(r.id)?' · '+money(values.get(r.id))+' booked':''}</small>`:''}</div></div></td>
    ${ledger?`<td>${r.termsDays===null?esc(r.terms||'—'):r.termsDays+' days'}</td><td>${esc(r.address||'—')}${r.email||r.phone?`<small>${esc([r.email,r.phone].filter(Boolean).join(' · '))}</small>`:''}</td>
      <td class="right">${canWrite()?`${r.ownId?`<button class="link" data-details="${esc(r.ownId)}">Edit details</button> &ensp; `:''}<button class="link" data-customer="${esc(r.id)}">New quote ${icon('plus')}</button>`:''}</td>`:
      `<td>${esc(r.id)}</td><td>${esc(r.unit)}</td><td class="right money"><span class="stock-level ${r.available==null?'unknown':r.available<=0?'depleted':''}">${r.available??'Unknown'}</span></td>`}</tr>`).join('')}</tbody></table>`;
}

function openApp(key,label='Open') {
  return data.links[key] ? `<a class="link" href="${esc(data.links[key])}" target="_blank" rel="noopener noreferrer">${label} ${icon('launch')}</a>` : '';
}
function connections() {
  const apps = [
    ['desk','Production Demand Desk','send','Send confirmed lines through the local POS connector. Desk publishes sales and material needs.'],
    ['purchasing','Purchasing Manager','stock','View component availability. Buyers review material requests in Purchasing.'],
    ['shipping','Shipping & Receiving','shipping','Trace dispatches, tracking numbers and customer returns after Desk publishes a sale.'],
    ['ledger','Accounting · Ledger','customers','Choose shared customers. Invoices and payments stay in Ledger.'],
    ['operations','Operations','operations','Read the latest saved Operations summary. Run Operations with --watch to save reports.']
  ];
  const mode = {local:'This computer',proxy:'HTTPS proxy',https:'Direct HTTPS',demo:'Demo'}[data.setup.mode];
  const checks = data.setup.checks.filter(c=>!c.source);
  return `<p class="muted">Refresh after each app publishes. Sales checks saved files. Open each link to check the live app.</p>
    ${data.demo?'':`<details class="card setup" ${!data.setup.ok||!data.site?'open':''}>
      <summary>Host setup · ${mode}</summary>
      ${checks.map(c=>`<div><h4>${esc(c.name)}</h4><p class="muted">${esc(c.note)}</p></div>`).join('')}</details>`}
    <section class="grid connect">${apps.map(([key,name,symbol,desc])=>{
      const f=data.feeds[key], ops=data.operations;
      const check=data.setup.checks.find(c=>c.source===key);
      const state = {missing:'No files',unconfigured:'Not connected',verified:key==='operations'?'Summary loaded':'Files verified',invalid:'Check files',sample:'Sample'}[f.state];
      return `<div class="card info-card"><div class="between"><div class="pair"><span class="symbol">${icon(symbol)}</span><h3>${name}</h3></div>
        ${openApp(key)}</div>
        <div class="row wrap status">${badge(f.state,state)}<small>${f.latestAt?esc(f.latestAt.slice(0,10)):''}</small></div><p class="muted">${desc}</p>
        ${key==='desk'?`<div class="message">${data.deskId?'Sending configured for '+esc(data.deskId):'Sending is off. Configure a desk ID and POS token on the host.'}</div>`:''}
        ${key==='operations'&&ops?`<div class="message">${ops.findings} findings · ${ops.high} high priority · ${date(ops.today)}</div>`:''}
        ${!data.demo&&check?`<p class="check-note">${esc(check.note)}</p>`:''}
        ${f.issue?`<div class="message warn">${esc(f.issue)}</div>`:''}</div>`;
    }).join('')}
      <div class="card info-card"><div class="between"><div class="pair"><span class="symbol">${icon('connections')}</span><h3>Workflow</h3></div>
        ${openApp('workflow')}</div>
        <div class="row status">${badge('optional',data.links.workflow?'Launch link':'Optional')}</div>
        <p class="muted">Copy a sent order’s reference into Order progress in Workflow to follow tasks across the team. Workflow reads the same published files and reminds the team of confirmed orders that were not sent.</p>
        ${data.sharingIssue?`<div class="message warn">${esc(data.sharingIssue)}</div>`:''}
        ${!data.demo&&!data.links.workflow?'<p class="check-note">Set SALES_WORKFLOW_URL on the host to add a private link.</p>':''}</div>
    </section>`;
}
function team() {
  return `<section class="card panel"><div class="toolbar"><h3>Workspace access</h3>
    <p class="muted">Everyone can read orders, customer addresses and stock. Sales staff can confirm and send orders. Managers also manage accounts.</p></div>
    <table class="directory"><thead><tr><th>Username</th><th>Role</th><th>Access</th><th></th></tr></thead>
    <tbody>${data.team.map(u=>`<tr><td><strong>${esc(u.login)}</strong></td><td>${esc(u.role)}</td>
      <td>${u.active?'Active':'Disabled'}</td><td class="right">${u.login===data.user.login?'You':`<button class="link" data-toggle="${esc(u.login)}">${u.active?'Disable':'Enable'}</button>`}</td></tr>`).join('')}</tbody></table></section>
      ${recoveryNote()}
      <p class="muted foot">Select your username to change your password.</p>`;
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
    <p>Write it down with your username, <b>${esc(data.user.login)}</b>, and lock it away. Anyone who has both can open Sales as you.</p>
    <p>It works once and is not shown again. Don’t keep it on this computer.</p>`, button('close', 'I wrote it down', 'primary'));
}
function panel(title, inner, footer='', form='', extra='') {
  editing=false;
  drawer.innerHTML=`<div class="between drawer-head"><h2 id="dialogTitle">${title}</h2>
    <div class="row">${extra}${tool('close','close','Close','ghost')}</div></div>
    ${form?`<form id="${form}">`:''}
    <div class="drawer-body"><div class="error" role="alert"></div>${inner}</div>
    ${footer?`<div class="drawer-foot between">${footer}</div>`:''}
    ${form?'</form>':''}`;
  if (!drawer.open) drawer.showModal();
  drawer.scrollTop=0;
}
const quantity = row => row.lines.reduce((s,l)=>s+l.qty,0);
function materials(o) {
  if (!o.materials.length) return '';
  return `<section class="stack segment no-print"><h3>Materials & purchasing</h3>
    ${o.materials.map(m=>`<div class="stack small">
      <h4>${esc(m.id)} · ${esc(m.item)} × ${m.qty}</h4>
      <small>${m.shared?'Shared across demand signals · ':''}Needed ${date(m.needDate)} · ${esc(m.status)}</small>
      <div class="row wrap">${m.documents.map(doc=>`<span class="badge">${esc(doc.id)} · ${esc(doc.status.replaceAll('_',' '))}</span>`).join('')||
        '<small>No matching published purchasing document.</small>'}</div></div>`).join('')}
      <p class="muted">Quantities are net material needs from Desk. They can cover multiple sales and forecasts.</p></section>`;
}

function balance(s) {
  const b = s.balance;
  if (!b) return '<p class="muted">Remaining quantity unavailable until records agree.</p>';
  return `<div class="balance stack small">
    ${lineProgress(s)}
    <div class="between wrap"><span>${b.dispatched} dispatched · ${b.packed} packed</span><strong>${b.remaining} remaining</strong></div>
    <small>${b.counted} dispatched units counted by Desk · ${b.unconfirmed} awaiting Desk${b.applied?' · '+b.applied+' returned':''}</small></div>`;
}
function delivery(o) {
  if (!['sent','retry','sending'].includes(o.stage)) return '';
  const signal = o.signals.map(s=>`<div><h4>${esc(s.id)} · ${esc(s.description)}</h4>
      <small>Desk reports ${s.fulfilledQty??'unknown'} of ${s.qty} fulfilled</small>${balance(s)}</div>`).join('');
  const shipment = o.shipments.map(s=>`<div class="between wrap">
    <div><h4>${esc(s.id)} · ${quantity(s)} units</h4><small>${esc([s.carrier,s.tracking,s.shippedDate].filter(Boolean).join(' · '))}</small></div>
    ${badge(s.status)}</div>`).join('');
  const arrivals = o.returns.map(r=>`<div class="between wrap">
    <div><h4>${esc(r.id)} · ${r.qty} returned${r.damaged?' · '+r.damaged+' damaged':''}</h4>
    <small>${date(r.date)} · ${esc(r.shipment)} line ${r.sourceLine} · ${esc(r.signal)}</small></div>
    ${r.state==='applied'?badge('verified','Counted by Desk'):r.state==='pending'?badge('confirmed','Awaiting Desk'):badge('retry','Check return')}</div>`).join('');
  return `<section class="stack segment no-print" data-shipment><div class="between wrap"><h3>Demand & shipping</h3>
    <small>${o.accepted} of ${o.lines.length} lines accepted</small></div>
    ${o.review?`<div class="message warn"><ul class="review-notes">${o.reasons.map(reason=>`<li>${esc(reason)}</li>`).join('')}</ul></div>`:''}
    ${signal||(o.awaiting?'<p class="muted">Demand Desk accepted this order and is adding it to the plan. Refresh in a minute to follow it.</p>':'<p class="muted">No matching sale published yet. Check the Desk feed and refresh after publication.</p>')}
    ${shipment||'<p class="muted">No linked dispatch in the current feed.</p>'}
    ${arrivals?`<h3 data-return-heading>Customer returns</h3>${arrivals}<p class="muted">Confirm the customer’s choice in Desk and check Ledger for credits before replacing goods.</p>`:''}
    <p class="muted">Remaining excludes packed units and dispatches awaiting Desk. Check Operations before promising delivery.</p>
    ${o.signals.length&&data.links.workflow?`<div class="between wrap"><small>Find this reference in Order progress</small>${openApp('workflow','Open Workflow')}</div>`:''}</section>`;
}

async function detail(id,preview=false) {
  const o = active = data.orders.find(row=>row.id===id);
  if (!o) throw Error('Refresh to find this order.');
  const quote = o.stage==='quote', confirmed = o.stage==='confirmed';
  const edit = quote || confirmed;
  const send = (confirmed || o.stage==='retry') && data.deskId;
  const controls = preview?button('close','Return to Insights tour','primary','arrow'):canWrite() ? [
    edit?button('cancel','Cancel '+(quote?'quote':'order'),'ghost danger'):'',
    quote?button('edit','Edit quote'):'',
    quote?button('confirm','Confirm order','primary'):'',
    confirmed?button('revise','Revise'):'',
    send?button('send',confirmed?'Send to Desk':'Retry remaining','primary','send'):''
  ].join('') : '';
  panel(o.id,`<div class="print-only"><h2>${esc(data.site?.name||'Sales')} · ${quote?'Quote':'Sales order'} ${o.id}</h2>
    <p>${data.demo?'SAMPLE · ':''}${date(o.created.slice(0,10))}</p></div>
    ${preview?`<div class="i-preview no-print">${icon('insights')} Insights tour · Read only
      ${o.stage==='sent'?`<button class="link" data-action="evidence">${o.returns.length?'See return':'See shipment'} ${icon('arrow')}</button>`:''}</div>`:''}
    <div class="between wrap"><h2>${esc(o.customer)}</h2>${stage(o)}</div>
    <div class="no-print">${button('ask-order','Ask AI about this order','','ask')}</div>
    <div class="grid"><div><small>Due date</small><h4>${date(o.dueDate)}</h4></div><div><small>Customer PO</small><h4>${esc(o.po||'—')}</h4></div>
      <div><small>Ship to</small><p>${esc(o.shipTo||'—')}</p></div><div><small>Reference</small><p class="reference">${esc(o.reference)}</p>
        <div class="row wrap"><small>${esc(o.customerId)}</small><button type="button" class="link no-print" data-action="copy" aria-live="polite">Copy reference</button></div></div></div>
    <section class="stack segment"><h3>Products</h3>
      ${o.lines.map(l=>`<div class="order-line"><div><h4>${esc(l.item)}</h4><small>${l.qty} × ${money(l.price)}</small></div>
        <b class="money">${money(l.qty*l.price)}</b></div>`).join('')}
      <div class="between segment"><strong>Order value · USD</strong><span class="money total">${money(o.total)}</span></div>
      <small>Before tax and freight</small></section>
    ${o.issue?`<div class="message warn no-print">${esc(o.issue)}</div>`:''}
    ${confirmed&&!data.deskId?`<div class="message no-print">${icon('info')}${data.demo?'Sample orders stay in the demo.':'Sending is off. Connect Demand Desk on the host to send this order.'}</div>`:''}
    ${delivery(o)}
    ${materials(o)}
    ${o.notes?`<div class="stack small segment no-print"><h4>Internal notes</h4><p>${esc(o.notes)}</p></div>`:''}
    <div class="stack segment no-print"><h3>Activity</h3><ul class="history" id="history"></ul></div>`,
    controls,'',preview?'':tool('print','print','Print or save PDF'));
  const log = $('#history');
  const history = await api('history/'+o.id);
  log.innerHTML = history.map(h=>`<li>${esc(h.event)}<small>${esc(h.actor)} · ${timestamp(h.at)}</small></li>`).join('');
}

function lineRow(l={}) {
  return `<div class="line-block"><div class="line">
    <label>Finished product<input required name="item" list="products" maxlength="120" value="${esc(l.item)}" placeholder="Exact Desk name"></label>
    <label>Qty<input type="number" required min="1" max="1000000000" name="qty" value="${l.qty??1}" inputmode="numeric"></label>
    <label>Unit price ($)<input type="text" required name="price" inputmode="decimal" placeholder="0.00" value="${l.price!==undefined?(l.price/100).toFixed(2):''}"></label>
    ${tool('remove','close','Remove line','ghost danger')}</div>
    <div class="line-total"></div></div>`;
}
function cents(value) {
  if (!/^(?:\d{1,8}(?:\.\d{0,2})?|\.\d{1,2})$/.test(value.trim())) return NaN;
  const [whole,part=''] = value.trim().split('.');
  return Number(whole)*100+Number(part.padEnd(2,'0'));
}
function totals() {
  const blocks = [...drawer.querySelectorAll('.line-block')];
  let total=0;
  const lines = blocks.map(block=>{
    const qty = Number($('[name=qty]',block).value);
    const item = $('[name=item]',block).value.trim();
    const price = cents($('[name=price]',block).value);
    const value = price*qty;
    const valid = Number.isSafeInteger(value) && Number.isInteger(qty) && qty>0 && price<=1e9;
    $('.line-total',block).textContent = valid?money(value):'Enter a quantity and unit price';
    $('[data-action=remove]',block).disabled=blocks.length===1;
    total += valid?value:NaN;
    return { item,qty,price };
  });
  $('#total').textContent = Number.isSafeInteger(total)?money(total):'—';
  return lines;
}
function editor(o, buyer) {
  active=o;
  const customerId = o?.customerId||buyer?.id||'';
  const buyers = [...data.customers];
  if (customerId&&!buyers.some(c=>c.id===customerId)) buyers.push({id:customerId,name:o.customer+' · check Ledger'});
  const products = new Set(data.orders.flatMap(r=>r.lines.map(l=>l.item)));
  panel(o?'Edit '+o.id:'New quote',`<div class="stack">
    ${buyers.length?`<label>Saved customer<select name="customerId"><option value="">Enter a name manually</option>
      ${buyers.map(c=>`<option value="${esc(c.id)}" ${customerId===c.id?'selected':''}>${esc(c.name)}${c.id===c.ownId?'':' · '+esc(c.id)}</option>`).join('')}</select></label>`:''}
    <label>Customer name<input required name="customer" maxlength="120" placeholder="Business or individual"
      value="${esc(o?.customer||buyer?.name)}" ${customerId?'readonly':''}></label>
    <div class="grid"><label>Customer PO <input name="po" maxlength="60" value="${esc(o?.po)}" placeholder="Optional"></label>
      <label>Due date<input type="date" required name="dueDate" value="${esc(o?.dueDate)}"></label></div>
    <label>Ship to<textarea rows="2" name="shipTo" maxlength="300" placeholder="Optional shipping address">${esc(o?.shipTo||buyer?.address)}</textarea></label></div>
    <section class="stack segment"><div class="between"><h3>Products</h3>${button('add','Add line','slim','plus')}</div>
    <datalist id="products">${[...products].map(p=>`<option value="${esc(p)}"></option>`).join('')}</datalist>
    <div id="lines">${(o?.lines||[{}]).map(lineRow).join('')}</div>
    <div class="between segment"><strong>Quote value · USD</strong><span id="total" class="money total"></span></div>
    <small>Before tax and freight. Use the exact finished product names from Demand Desk.</small></section>
    <label>Internal notes<textarea rows="2" name="notes" maxlength="1200" placeholder="Only visible in Sales">${esc(o?.notes)}</textarea></label>
    <input type="hidden" name="request" value="${crypto.randomUUID()}">`,
    `${button('close','Cancel','ghost')}<button class="button primary">${o?'Save changes':'Save quote'}${icon('arrow')}</button>`,'quote');
  totals();
  $('input[name=customer]',drawer).focus();
}
function newCustomerForm() {
  active=null;
  panel('New customer',`<p class="muted">Kept in Sales, where it fills in quotes. If Accounting later shares a customer with the same name, its number, address and terms are used first.</p>
    <label>Name<input name="name" maxlength="100" required></label>
    <label>Email<input type="email" name="email" maxlength="254"></label>
    <label>Phone<input name="phone" maxlength="60"></label>
    <label>Address<textarea rows="2" name="address" maxlength="300"></textarea></label>
    <label>Payment terms<input name="terms" maxlength="100" placeholder="Net 30"></label>`,
    `${button('close','Cancel','ghost')}<button class="button primary">Add customer</button>`,'newCustomer');
  $('input[name=name]',drawer).focus();
}
function customerForm(c) {
  active=c;
  panel(esc(c.name),`<p class="muted">These details are kept in Sales and fill in new quotes. ${c.id===c.ownId?'':'Accounting’s own address and terms are used first.'}</p>
    <label>Email<input type="email" name="email" maxlength="254" value="${esc(c.own.email)}"></label>
    <label>Phone<input name="phone" maxlength="60" value="${esc(c.own.phone)}"></label>
    <label>Address<textarea rows="2" name="address" maxlength="300">${esc(c.own.address)}</textarea></label>
    <label>Payment terms<input name="terms" maxlength="100" value="${esc(c.own.terms)}"></label>`,
    `${button('close','Cancel','ghost')}<button class="button primary">Save details</button>`,'customer');
}
function accountForm(member) {
  panel(member?'Add team member':'Change password',member?
    `${credentials(true)}<label>Access<select name="role"><option value="viewer">Read only</option><option value="sales">Sales · edit and send</option>
    <option value="manager">Manager · full access</option></select></label><p class="muted">Share the temporary password privately. Ask the new member to change it after signing in.</p>`:
    `<label>Current password<input type="password" name="current" required autocomplete="current-password"></label>
    <label>New password · at least 12 characters<input type="password" name="password" required minlength="12" maxlength="256" autocomplete="new-password"></label>
    <small>Changing your password signs you out on all devices.</small>`,
    `${button('close','Cancel','ghost')}<button class="button primary">${member?'Add member':'Save password'}</button>`,member?'team':'password');
}
function csv() {
  const file=new Blob([ordersCsv(results())],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(file);
  a.download=(data.demo?'Sample-':'')+'Sales-orders.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
async function mutate(payload) {
  const reply=await api('orders',payload);
  window.suiteDrafts?.discard();
  editing=false;
  page='orders';
  query='';
  filter='all';
  await refresh(true);
  await detail(reply.id);
}

async function execute(target) {
  const d=target.dataset;
  if(d.sort) {
    ascending=sortKey===d.sort?!ascending:!['id','total'].includes(d.sort);
    sortKey=d.sort;
    $('#sort-orders').value=sortKey+'-'+ascending;
    showResults();
    $('[data-sort="'+sortKey+'"]').focus({preventScroll:true});
    return;
  }
  if (d.order) return detail(d.order);
  if (d.page) {
    page=d.page;
    filter='all';
    query='';
    await refresh();
    window.scrollTo(0,0);
    return;
  }
  if (d.details) return customerForm(data.customers.find(c=>c.ownId===d.details));
  if (d.customer) return editor(null,data.customers.find(c=>c.id===d.customer));
  if (d.filter) { page='orders'; filter=d.filter; query=''; render(); $('.chip.active')?.focus({preventScroll:true}); return; }
  if (d.day!==undefined) {
    for(const btn of document.querySelectorAll('[data-day]')){
      const selected=btn===target;
      btn.setAttribute('aria-pressed',String(selected));
      $('#day-'+btn.dataset.day).hidden=!selected;
    }
    $('.agenda').textContent=target.getAttribute('aria-label');
    return;
  }
  if (d.toggle) {
    const u=data.team.find(u=>u.login===d.toggle);
    if (confirm(`${u.active?'Disable':'Enable'} access for ${u.login}?`)) {
      await api('team',{action:'toggle',login:u.login,active:!u.active});
      await refresh();
    }
    return;
  }
  switch(d.action) {
    case 'walkthrough': return launchTour();
    case 'insight-tour': return launchTour(true);
    case 'evidence': {
      const target=$('[data-return-heading]',drawer)||$('[data-shipment]',drawer);
      target.tabIndex=-1;
      target.focus({preventScroll:true});
      drawer.scrollTop+=target.getBoundingClientRect().top-$('.drawer-head',drawer).offsetHeight-16;
      return;
    }
    case 'help':
    case 'tour': {
      const docs=await api('guides');
      const preferred=d.action==='tour'?'Order-Review':({connections:'Connect-the-Apps',team:'User-Guide',insights:'User-Guide'})[page];
      panel('Help center','<div id="help-content"></div>');
      openHelp($('#help-content'),docs,esc,icon,preferred);
      return;
    }
    case 'clear': query=''; filter='all'; return render();
    case 'connections': page='connections'; return render();
    case 'refresh': await refresh(true); return toast('Records refreshed');
    case 'ask-order': return openAssistant({
      title:'Ask AI about '+active.id, facts:orderFacts(active,siteDay(data.site)),
      note:'Prices, the delivery address and internal notes are left out.',
      prompts:[['Draft a customer update','Draft a short, friendly update to the customer about this order. Say what has shipped, what is still to come and when it is due. Do not promise a new date.'],
        ['What is holding this up?','What is still to be done on this order, and what looks like it is holding it up?']]
    });
    case 'ask-list': return openAssistant({
      title:'Ask AI about open orders', facts:listFacts(data.orders,siteDay(data.site)),
      note:'Finished and cancelled orders are left out.',
      prompts:[['Which orders are late?','Which orders are late, and by how many days? Start with the latest one.'],
        ['What should I look at first?','Which orders need attention first, and why? Name at most five.']]
    });
    case 'new': return editor(null);
    case 'newCustomer': return newCustomerForm();
    case 'edit': return editor(active);
    case 'print': return window.print();
    case 'copy': {
      try {
        await navigator.clipboard.writeText(active.reference);
        target.textContent='Copied';
      } catch {
        const range=document.createRange();
        range.selectNodeContents($('.reference',drawer));
        const selection=window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        target.textContent='Selected · copy manually';
      }
      return;
    }
    case 'csv': return csv();
    case 'import-customers': return imported('import');
    case 'import-totals': return imported('last');
    case 'review-undo': return reviewUndo();
    case 'undo-import': return undoImport();
    case 'close':
      if (!editing || confirm('Discard these unsaved changes?')) drawer.close();
      return;
    case 'add':
      if ($('#lines').children.length>=50) throw Error('Use up to 50 lines.');
      $('#lines').insertAdjacentHTML('beforeend',lineRow());
      $('#lines .line-block:last-child input').focus();
      editing=true; totals(); window.suiteDrafts?.save(); return;
    case 'remove': target.closest('.line-block').remove(); editing=true; totals(); window.suiteDrafts?.save(); return;
    case 'logout': window.suiteDrafts?.stop(); await api('logout',{}); data=null; page='orders'; query=''; filter='all'; return auth(false);
    case 'addMember': return accountForm(true);
    case 'recovery': return recoveryForm();
    case 'forgot': return forgot();
    case 'signin': return auth(false);
    case 'password': return accountForm(false);
    case 'confirm': case 'cancel': case 'revise': case 'send': {
      const prompt = {
        confirm:'Confirm this quote as a sales order? Sending to Demand Desk is a separate step.',
        cancel:'Cancel this record? The history will remain available.',
        revise:'Reopen this order as an editable quote?',
        send:`Send ${active.lines.length-active.accepted} remaining line(s) to ${data.deskId}? This books live demand. After acceptance, make changes in Demand Desk.`
      }[d.action];
      if (confirm(prompt)) return mutate({action:d.action,id:active.id,version:active.version});
    }
  }
}
async function guarded(fn) {
  if (busy) return;
  busy=true;
  const errors=$('.error',drawer.open?drawer:app);
  if (errors) errors.textContent='';
  const submits=[...document.querySelectorAll('form button:not([type=button]),[data-action=send]')];
  for (const b of submits) b.disabled=true;
  try { await fn(); } catch(error) { fail(error); }
  finally { busy=false; for (const b of submits) b.disabled=false; }
}
document.addEventListener('click',e=>{
  const target=e.target.closest('[data-action],[data-order],[data-page],[data-customer],[data-details],[data-filter],[data-toggle],[data-day],[data-sort]');
  if(target) guarded(()=>execute(target));
});
drawer.addEventListener('cancel',e=>{
  if (busy || (editing&&!confirm('Discard these unsaved changes?'))) e.preventDefault();
});
document.addEventListener('input',e=>{
  if(e.target.id==='sort-orders') {
    const [key,up]=e.target.value.split('-');
    sortKey=key;
    ascending=up==='true';
    return showResults();
  }
  if (e.target.id==='search') { query=e.target.value; showResults(); return; }
  if (e.target.closest('#quote')) { editing=true; totals(); }
});
drawer.addEventListener('change',e=>{
  if (e.target.name!=='customerId') return;
  const c=data.customers.find(row=>row.id===e.target.value);
  const form=e.target.form;
  form.elements.customer.readOnly=!!c;
  form.elements.customer.value=c?.name||'';
  form.elements.shipTo.value=c?.address||'';
});
document.addEventListener('submit',e=>{
  e.preventDefault();
  const form=e.target;
  const input=Object.fromEntries(new FormData(form));
  guarded(async()=>{
    if (form.id==='quote') {
      const lines=totals();
      if (lines.some(l=>!Number.isInteger(l.price))) throw Error('Use dollars with up to two decimals, for example 12.95.');
      // A customer that only Sales knows has no number in Accounting yet.
      if (input.customerId?.startsWith('own-')) input.customerId='';
      return mutate({ ...input,lines,action:active?'edit':'create',id:active?.id,version:active?.version });
    }
    if (form.id==='newCustomer') {
      await api('customers',{ ...input,action:'add' });
      drawer.close();
      await refresh();
      return toast('Customer added');
    }
    if (form.id==='customer') {
      await api('customers',{ ...input,action:'correct',id:active.ownId,was:active.own });
      drawer.close();
      await refresh();
      return toast('Details saved');
    }
    const reply=await api(form.id,input);
    drawer.close();
    if (form.id==='password') { data=null; auth(false); return toast('Sign in with your new password.'); }
    await refresh();
    if (form.id === 'recovery') showCode(reply.code);
    if (form.id === 'recover') toast('Your password is changed. That recovery code no longer works.');
    if (['login','recover'].includes(form.id)) resumeEditor();
  });
});

// The Switch to B.A.R.T.A guide opens this page and hands over the customers it checked. Both pages are on this
// computer. It can only fill in this review: the manager signed in here decides.
let guide,given;
const visit=String(Math.random());
const tell=message=>guide?.source.postMessage({barta:'switch',app:'sales',...message},guide.origin);
window.addEventListener('message',event=>{
  if (!window.opener || event.source!==window.opener || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(event.origin) || event.data?.barta!=='switch') return;
  guide=event;
  if (event.data.hello) tell({ready:!!data,page:visit});
  else if (event.data.batch && data) { given=event.data.batch; guarded(reviewImport); }
});
const plural = (n,one) => `${n} ${one}${n===1?'':'s'}`;
const some = (rows,text=String) => rows.slice(0,12).map(r=>esc(text(r))).join('<br>')+(rows.length>12?`<br>and ${rows.length-12} more`:'');
async function reviewImport() {
  if (editing) { tell({refused:'Sales has unsaved changes open. Save or close them, then open it again from here.'}); return; }
  if (!data.practice && data.user.role!=='manager') {
    tell({refused:'Only a manager can import customers in Sales. Ask a manager to sign in.'});
    return panel('You can’t import here','<p>Only a manager can import customers.</p>');
  }
  if (given.undo) return reviewUndo();
  const plan=await api('customers',{action:'plan',source:given.source,customers:given.customers});
  given.expect=plan.expect;
  const work=plan.add||plan.change.length;
  panel('Check before importing',`<p>From <strong>${esc(given.source)}</strong>: ${plural(plan.add,'new customer')}${plan.change.length?`, ${plan.change.length} changed`:''}${plan.same?`, ${plan.same} already the same`:''}.</p>
    <p class="muted">They are kept in Sales and fill in new quotes. Accounting gets its own copy from the guide.</p>
    ${plan.change.length?`<h3>Will be updated</h3><p>${some(plan.change)}</p>`:''}
    ${plan.kept.length?`<h3>Changed in both places, so yours is kept</h3><p>${some(plan.kept)}</p>`:''}
    ${work?'':'<p>Everything is already here.</p>'}`,
    button('close','Not now','ghost')+(work?button('import-customers','Import these customers','primary'):button('import-totals','Send the totals to the guide','primary')));
}
async function imported(action) {
  let reply;
  try { reply=await api('customers',{action,source:given.source,customers:given.customers,expect:given.expect}); }
  catch(error) { await reviewImport(); throw error; }
  page='customers'; query='';
  await refresh();
  tell({done:true,customers:reply.names});
  panel('Imported','<p>Go back to the guide to compare the totals with your old system.</p>',button('close','Look at the customers','primary'));
}
async function reviewUndo() {
  const {last}=await api('customers',{action:'last'});
  if (!last) {
    tell({refused:'Sales has no import to undo.'});
    return panel('Nothing to undo','<p>There is no import to undo.</p>');
  }
  active=last;
  panel('Undo the last import',`<p>From <strong>${esc(last.source)}</strong>, ${timestamp(last.at)}, by ${esc(last.by)}: ${last.added} added, ${last.changed} updated.</p>
    <p>This removes the customers it added and puts back what it changed. Anyone with an order, or whose details were corrected since, stays, and Sales names them.</p>`,
    button('close','Keep it','ghost')+button('undo-import','Undo this import','primary'));
}
async function undoImport() {
  const {removed,kept}=await api('customers',{action:'undo',number:active.number});
  await refresh();
  tell({undone:true});
  panel('Import undone',`<p>${plural(removed,'customer')} removed.</p>${kept.length?`<h3>Used or changed since, so kept</h3><p>${some(kept)}</p>`:''}`);
}
start().catch(error=>{
  app.innerHTML=`<div class="loading"><h3>Unable to open Sales</h3><p>${esc(error.message)}</p></div>`;
});
