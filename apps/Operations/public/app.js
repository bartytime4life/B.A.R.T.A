'use strict';
const $ = id => document.getElementById(id);
const escapeText = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const e = escapeText;
const labels = { desk: 'Demand Desk', purchasing: 'Purchasing', shipping: 'Shipping & Receiving', ledger: 'Ledger' };
const title = code => String(code ?? '').replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
const money = cents => cents == null ? '—' : (cents/100).toLocaleString('en-US',{ style:'currency', currency:'USD' });
function date(value, year = false) {
  if (!value) return '—';
  return new Date(value.slice(0,10) + 'T12:00:00Z').toLocaleDateString('en-US',
    {month:'short', day:'numeric', year:year ? 'numeric' : undefined, timeZone:'UTC'});
}
const icons = {
  needs:'M3 21V10l6 4v-4l6 4V4h5l1 17H3ZM7 18h1m3 0h1m3 0h1',
  orders:'M6 4H4v17h16V4h-3M8 3h8v4H8zM8 11h8M8 15h5',
  dock:'M2 6h12v11H7m-4 0H2V6m12 3h4l4 5v3h-1m-4 0h-3M7 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0m14 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  balance:'M5 3l2 1 2-1 3 1 3-1 2 1 2-1v18l-2-1-2 1-3-1-3 1-2-1-2 1V3ZM9 8h6m-6 4h6m-6 4h3',
  arrow:'m9 6 6 6-6 6', go:'M6 18 18 6M6 6h12v12', refresh:'M20 10a8 8 0 1 0-2 8M20 4v6h-6',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  x:'M6 6l12 12M6 18 18 6', lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  check:'M5 12l4 4L19 6', back:'M20 12H4m7-7-7 7 7 7', bolt:'M13 2 4 14h7l-1 8 10-13h-8z',
  db:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 1 0 16 0V6M4 12a8 3 0 1 0 16 0'
};
const icon = (name, size=17) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const badge = (code, name=title(code)) => `<span class="badge ${e(code)}">${e(name)}</span>`;
const modeLabel = {verified:'Verified', missing:'No feed', invalid:'Rejected'};
const empty = text => `<div class="empty">${e(text)}</div>`;
let report, view, query='', filter='', role='', page=0, previous=[], current;
const offline = !!window.operationsDemo;
const views = { overview:'Shift overview', orders:'Order tracker', dispatch:'Outbound sales', returns:'Returns', records:'Records', checks:'Checks & feeds' };
const stages = {pending:'Awaiting Desk',applied:'Acknowledged',sent:'Sent to vendor',review:'Check links',unknown:'Limited evidence'};
const last = r => r.versions[0].values;
const count = n => n == null ? '—' : n.toLocaleString('en-US');
// The app where a finding is put right. R10 and R11 can come from any of them.
const fixedIn = {R01:'purchasing',R02:'purchasing',R03:'purchasing',R04:'purchasing',R05:'ledger',R06:'ledger',R07:'ledger',R08:'ledger',
  R09:'purchasing',R12:'ledger',R13:'ledger',R14:'ledger',R15:'purchasing',R16:'shipping',R17:'ledger',R18:'desk',
  OPS01:'ledger',OPS02:'shipping',OPS03:'ledger',OPS04:'purchasing',OPS05:'shipping'};
let apps=[];
function openApp(id) {
  const app=apps.find(a=>a.app===id);
  return app?.url?`<a class="btn" href="${e(app.url)}" target="_blank" rel="noopener">Open ${e(app.name)} ${icon('go',14)}</a>`:'';
}
async function loadApps() {
  if(offline) return;
  try { apps=await (await fetch('/api/apps',{cache:'no-store'})).json(); } catch { apps=[]; }
}
const sourceNames = ['desk','purchasing','shipping','ledger'];
function options(name, all, choices, selected) {
  return `<select id="${name}" aria-label="${e(all)}"><option value="">${e(all)}</option>${choices.map(([k, label]) =>
    `<option value="${e(k)}" ${k===selected?'selected':''}>${e(label)}</option>`).join('')}</select>`;
}
function search(placeholder) {
  return `<label class="search">${icon('search')}<input id="query" type="search" autocomplete="off" aria-label="${e(placeholder)}" placeholder="${e(placeholder)}" value="${e(query)}"></label>`;
}
function hero() {
  const {site, today, feeds} = report;
  const issue = sourceNames.filter(m => feeds[m].state !== 'verified');
  return `<div class="heading"><div><div class="eyebrow">${e(site.name)}<span> / </span>${date(today,true)}</div>
    <h1>${views[view]}</h1></div><div class="actions">
    ${offline?'':`<button class="btn" data-act="refresh">${icon('refresh')}Refresh</button>`}
    <button class="btn primary" data-act="export">${icon('download')}Export review</button></div></div>
    ${report.drive ? `<a class="notice" href="#checks">${e(report.drive.message)} ${icon('arrow')}</a>` : ''}
    ${issue.length ? `<a class="notice" href="#checks">Limited coverage · ${issue.map(m=>labels[m]+' — '+modeLabel[feeds[m].state]).join(' / ')}. Review feeds ${icon('arrow')}</a>` : ''}`;
}
function metrics() {
  const {needs, orders, dock, balance} = report.metrics;
  const late = new Set(report.orders.filter(l=>l.active && l.due && l.due<report.today).map(l=>l.po)).size;
  const items = [
    ['needs','Open requirements',needs?.length, 'Net material needs'],
    ['orders','Active orders',orders?.length,late ? late+' past due' : 'No overdue orders'],
    ['dock','Dock arrivals',dock?.length,'Without a shared receipt link'],
    ['balance','Open bill balance',balance,'Published vendor bills only']
  ];
  return `<div class="metrics">${items.map(([id,label,value,hint]) =>
    `<button data-act="metric" data-id="${id}" class="metric ${id}"><span class="symbol">${icon(id,21)}</span><span class="metricTitle">${label}</span>
    <strong>${id==='balance'?money(value):count(value)}</strong><span class="hint ${id==='orders'&&late?'late':''}">${value==null?'Evidence unavailable':hint}</span></button>`).join('')}</div>`;
}
function overview() {
  const {findings,orders} = report;
  const roles = [...new Set(findings.map(f=>f.resolver))].sort();
  const active = orders.filter(l=>l.active);
  return metrics()+`<div class="grid"><section class="panel queue">
    <div class="panelhead"><h2>Review queue <span class="counter" id="queueCount" aria-live="polite"></span></h2>
    <button class="textBtn" data-act="csv">${icon('download',15)} CSV</button></div>
    <div class="tools">${search('Search queue')}
    ${options('filter','All priorities',[['high','High'],['medium','Medium'],['low','Low']],filter)}
    ${options('role','All roles',roles.map(r=>[r,title(r)]),role)}</div>
    <div id="list"></div></section>
    <aside><section class="panel"><div class="panelhead"><h2>Inbound progress</h2><a href="#orders">All lines ${icon('arrow',15)}</a></div>
      <div class="legend"><span><i></i>Received</span><span><i></i>On order</span></div>
      ${active.length ? active.slice(0,4).map(l=>`<button data-act="order" data-id="${orders.indexOf(l)}" class="progressRow">
        <span><b>${e(l.label)}</b><strong>${count(l.received)} / ${count(l.qty)}</strong></span>
        <progress aria-label="${e(l.po)} line ${l.line} received" max="${Math.max(1,l.qty)}" value="${l.received}"></progress>
        <span class="fine"><span>${e(l.po)} · L${l.line}</span><span class="${overdue(l)?'late':''}">${overdue(l)?'Past due':'Due'} ${date(l.due)}</span></span></button>`).join('') :
        empty(report.metrics.orders?'No open order lines.':'Order feed unavailable.')}</section>
    ${report.returns.length?`<section class="panel"><div class="panelhead"><h2>Returns</h2><a href="#returns">All returns ${icon('arrow',15)}</a></div>
      <div class="feeds">${report.returns.slice(0,3).map(r=>`<button class="feedRow" data-act="returned" data-id="${report.returns.indexOf(r)}">
        <span>${e(r.id)} · L${r.line}</span><span>${e(stages[r.state])} ${icon('arrow',14)}</span></button>`).join('')}</div></section>`:''}
    <section class="panel"><div class="panelhead"><h2>Source feeds</h2><a href="#checks">Inspect ${icon('arrow',15)}</a></div>
      <div class="feeds">${sourceNames.map(m=>feedRow(m)).join('')}</div>
    </section></aside></div>`;
}
function feedRow(m) {
  const f=report.feeds[m];
  return `<button class="feedRow" data-act="feed" data-id="${m}"><span><i class="dot ${f.state}"></i>${labels[m]}</span>
    <span>${f.state==='verified'?count(f.records)+' records':modeLabel[f.state]} ${icon('arrow',14)}</span></button>`;
}
function browse() {
  const types = [...new Set(report.records.map(r=>r.type))].sort().map(t=>[t,title(t)]);
  const filters = {
    dispatch:[['confirmed','Confirmed sales'],['fulfilled','Fulfilled sales']],
    returns:[['customer','Customer returns'],['vendor','Vendor returns'],...Object.entries(stages)],
    orders:[['review','Needs bill review'],['active','Active'],['late','Past due'],['received','Received'],['closed_short','Closed short']],
    records:types, checks:[['checked','Checked'],['partial','Partial'],['unavailable','Unavailable']]
  };
  const intro = {
    dispatch:'Remaining is a planning estimate. It excludes packed units and counts each departure once. A dash means more evidence or review is needed.',
    returns:'Review customer and vendor returns by line. Check fulfillment in Demand Desk, stock adjustments in Purchasing and credits in Ledger.',
    orders:'Compare each purchase order line with dock arrivals, posted receipts and vendor bills. Quantities are separate stages and never added together.',
    records:'Find a document, follow its links and compare revisions. Names are for display. Links use record IDs.',
    checks: report.sourceReview
      ? `Local source review · ${report.checks.filter(c=>c.state==='checked').length} of ${report.checks.length} checked. Open a rule to see its evidence, including cases with no matching activity.`
      : 'Coverage describes the evidence available for each check. Partial checks can still raise findings.' };
  return (view==='checks'?sourceCards()+stockCard():'')+`<section class="panel browse">
    <p class="intro">${intro[view]}</p>
    <div class="tools">${search(view==='orders'?'Search vendor, item or linked ID':'Search '+view)}
    ${options('filter',view==='records'?'All record types':view==='orders'?'All orders':view==='dispatch'?'All sales':view==='returns'?'All returns':'All checks',filters[view],filter)}
    ${view==='records'?options('role','All sources',Object.entries(labels),role):''}</div>
    <div id="list"></div></section>`;
}
function stockCard() {
  const stock=report.stockBreakdown
  if(!stock) return '<p class="hint">Stock costs unavailable. Check Purchasing coverage and currency.</p>'
  return `<details class="panel"><summary>Stock at standard cost · ${stock.total===null?'Review missing costs':money(stock.total)}</summary>
    <p>Positive active Purchasing balances only. See R13 for Ledger comparison. These estimates cannot establish cost of goods sold.</p>
    ${stock.rows.map(r=>`<p class="fine">${e(r.id)} · ${e(r.item)} · ${count(r.qty)} × ${money(r.cost)} = ${money(r.value)}</p>`).join('')}</details>`
}
function sourceCards() {
  return `<div class="metrics">${sourceNames.map(m=>{
    const f=report.feeds[m];
    return `<button class="metric feedCard" data-act="feed" data-id="${m}"><b>${labels[m]}</b>${badge(f.state,modeLabel[f.state])}
      <span class="hint">${f.state==='verified'?f.batches+' batches · '+f.records+' records':'View details'}</span></button>`;
  }).join('')}</div>`;
}
function matches(...values) {
  return values.join(' ').toLowerCase().includes(query.toLowerCase().trim());
}
function filteredFindings() {
  return report.findings.filter(f=>(!filter || filter===f.severity) && (!role || role===f.resolver) &&
    matches(f.code, f.title, f.detail, f.refs.join(' '),
      ...report.sales.filter(o=>o.refs.some(id=>f.refs.includes(id))).map(o=>o.id),title(f.resolver),f.action));
}
function findingRow(f) {
  return `<button class="finding row" data-act="finding" data-id="${report.findings.indexOf(f)}">
    ${badge(f.severity)}<span class="rowText"><b>${e(f.title)}</b>
    <small>${e(f.code)} <span>·</span> ${e(f.refs.slice(0,3).join(' / ') || 'Feed integrity')}</small></span>
    <span class="owner">${e(title(f.resolver))}</span>${icon('arrow')}</button>`;
}
// A document can serve several sales. Show every Sales order it is linked to.
const salesFor = ids => report.sales.filter(o=>o.signals.some(id=>ids.includes(id)));
const salesNames = ids => salesFor(ids).map(o=>o.id);
function salesCards(ids) {
  const rows=salesFor(ids);
  return rows.length ? `<h3>Sales ${rows.length===1?'order':'orders'}</h3><div class="chips">${rows.map(o=>
    `<button data-act="booking" data-id="${report.sales.indexOf(o)}">${e(o.id)} ${icon('go',13)}</button>`).join('')}</div>` : '';
}
const overdue = l => l.active && l.due && l.due < report.today;
function orderRow(l) {
  return `<button data-act="order" data-id="${report.orders.indexOf(l)}" class="orderRow row">
    <span class="rowText"><b>${e(l.label)}${l.unit?' · '+e(l.unit):''}</b><small>${e(l.po)} · L${l.line} · ${e(l.vendor)}</small></span>
    <span class="due ${overdue(l)?'late':''}">${date(l.due,true)}<small>${overdue(l)?'Late · ':''}${e(title(l.status))}</small></span>
    ${numbers(l)}${icon('arrow')}</button>`;
}
function numbers(l) {
  return `<span class="numbers">${[['Ordered',l.qty],['Docked',l.dock],['Posted',l.receipts],['Billed',l.billed]].map(([k,v])=>{
    const over = k==='Billed' && v!=null && v>l.received;
    return `<span class="${over?'late':''}"><small>${k}</small><b>${count(v)}</b>${over?'<small class="late">+'+count(v-l.received)+' vs received</small>':''}</span>`;
  }).join('')}</span>`;
}
function saleNumbers(row) {
  const values=[['Sold',row.qty],['Packed',row.packed],['Shipped',row.shipped],['Remaining',row.remaining]];
  return `<span class="numbers">${values.map(([k,v])=>`<span><small>${k}</small><b>${count(v)}</b></span>`).join('')}</span>`;
}
function saleRow(row) {
  return `<button class="orderRow row" data-act="sale" data-id="${report.dispatch.indexOf(row)}">
    <span class="rowText"><b>${e(row.item)} · ${e(row.id)}</b><small>${e([...salesNames([row.id]),row.note].join(' · '))}</small></span>
    <span class="due">${date(row.due,true)}<small>${e(title(row.status))}</small></span>
    ${saleNumbers(row)}${icon('arrow')}</button>`;
}
function returnRow(r) {
  const tone = {pending:'partial',applied:'verified',sent:'verified',review:'high',unknown:'missing'}[r.state];
  return `<button class="row returnRow" data-act="returned" data-id="${report.returns.indexOf(r)}">
    <span class="rowText"><b>${e(r.item)} · ${count(r.qty)} ${r.kind==='customer'?'from customer':'to vendor'}</b>
    <small>${e(r.id)} · L${r.line} · ${date(r.date,true)}${r.damaged?' · '+count(r.damaged)+' damaged':''}</small></span>
    <span class="origin">${e(r.source)}<small>${e(r.signal || r.po)}</small></span>
    ${badge(tone,stages[r.state])}${icon('arrow')}</button>`;
}
function recordRow(r) {
  const v = last(r);
  const detail = r.type==='payment' ? 'Vendor payment · '+money(v.amount)+' · '+date(v.payment_date,true) :
    title(r.type)+' · '+labels[r.module];
  return `<button data-act="record" data-id="${report.records.indexOf(r)}" class="row recordRow">
    <span class="rowText"><b>${e(r.id)} ${v.name?' · '+e(v.name):''}</b><small>${e(detail)}</small></span>
    <span>${e(title(v.status))}</span><span class="version">Rev ${r.versions[0].rev}</span>${icon('arrow')}</button>`;
}
function checkRow(c) {
  const n=report.findings.filter(f=>f.code===c.code).length;
  return `<button data-act="check" data-id="${report.checks.indexOf(c)}" class="row checkRow">
    <b>${c.code}</b><span class="rowText"><b>${e(c.title)}</b><small>${e(title(c.resolver))}${n?' · '+n+' flagged':''}</small></span>
    ${badge(c.state)}${icon('arrow')}</button>`;
}
function list() {
  let rows, render;
  if(view==='overview') {
    rows=filteredFindings(); render=findingRow;
    const total=report.findings.length;
    $('queueCount').textContent=query || filter || role ? rows.length+' of '+total : String(total);
  }
  if(view==='orders') {
    rows=report.orders.filter(l=>(!filter || (filter==='review'?l.review?.reasons.length:filter==='active'?l.active:filter==='late'?l.active&&l.due&&l.due<report.today:filter===l.status))
      && matches(l.po,l.item,l.label,l.vendor,...l.refs,...l.ledgerHistory,...salesNames(l.refs))); render=orderRow;
  }
  if(view==='dispatch') {
    rows=report.dispatch.filter(l=>(!filter || filter===l.status) && matches(l.id,l.item,...l.refs,...salesNames([l.id]))); render=saleRow;
  }
  if(view==='returns') {
    rows=report.returns.filter(r=>(!filter || filter===r.kind || filter===r.state) &&
      matches(r.item, r.kind, ...r.refs, ...salesNames(r.refs), stages[r.state], r.date)); render=returnRow;
  }
  if(view==='records') {
    rows=report.records.filter(r=>(!filter || filter===r.type) && (!role || role===r.module) &&
      matches(r.id,title(r.type),labels[r.module],JSON.stringify(last(r)))); render=recordRow;
  }
  if(view==='checks') {
    rows=report.checks.filter(c=>(!filter || filter===c.state) && matches(c.code,c.title,c.note,title(c.resolver))); render=checkRow;
  }
  const size = view==='overview'?8:15;
  const start=page*size;
  const pages = rows.length>size?`<div class="pages"><button class="btn" data-act="prev" ${page?'':'disabled'}>Previous</button>
    ${start+1}–${Math.min(start+size,rows.length)} of ${rows.length}
    <button class="btn" data-act="next" ${start+size<rows.length?'':'disabled'}>Next</button></div>`:'';
  $('list').innerHTML = rows.length ? rows.slice(start,start+size).map(render).join('')+pages :
    query || filter || role ? empty('No matches.')+'<button class="btn reset" data-act="clear">Clear filters</button>' :
    empty(view==='overview'?'No flags from available evidence. Review coverage in Checks & feeds.':'No published records for this view.');
}

function refs(ids,type) {
  return `<div class="chips">${ids.map(id=>{
    const hits=report.records.filter(r=>r.id===id && (!type || r.type===type));
    if(hits.length>1) return hits.map(recordRow).join('');
    const i=report.records.indexOf(hits[0]);
    return i===-1?`<span class="hint">${e(id)} · no record</span>`:`<button data-act="record" data-id="${i}">${e(id)} ${icon('go',13)}</button>`;
  }).join('')}</div>`;
}
function relatedLines(ids,ledgerOnly=false) {
  const rows=report.orders.filter(l=>(ledgerOnly?[...l.ledgerRefs,...l.ledgerHistory]:l.refs).some(id=>ids.includes(id)));
  return rows.length ? '<h3>Linked order lines</h3>'+rows.map(l=>`<button class="lineCard" data-act="order" data-id="${report.orders.indexOf(l)}">
    <b>${e(l.po)} · L${l.line} / ${e(l.label)} ${icon('go',15)}</b>${numbers(l)}</button>`).join('') : '';
}
function ledgerLinks(r) {
  const v=last(r);
  if(r.type==='payment') {
    return '<h3>Vendor bill</h3>'+refs([v.vendor_invoice],'vendor_invoice')+
      '<p class="hint">The amount applies to the bill as a whole. A void payment no longer counts toward the balance.</p>';
  }
  if(r.type!=='vendor_invoice') return '';
  const rows=report.records.filter(p=>p.type==='payment' && last(p).vendor_invoice===r.id);
  return '<h3>Vendor payments</h3>'+(rows.length ? '<dl>'+rows.map(p=>
    `<dt>${refs([p.id],'payment')}</dt><dd>${e(title(last(p).status))}<br>${money(last(p).amount)}</dd>`
  ).join('')+'</dl>'+
    '<p class="hint">Payments show gross amounts. Ledger reports the bill’s paid amount after refunds. Voids are kept for history.</p>' :
    '<p class="hint">No payment records published for this bill. Check the bill history for paid amounts and credits.</p>');
}
function valuesTable(record) {
  const cells = Object.entries(record).filter(([k])=>k!=='lines').map(([k,v])=>{
    const pretty = ['price','standard_cost','total','credited','paid','amount'].includes(k)?money(v):
      k==='status'?title(v):Array.isArray(v)?v.join(', ') || 'None':v;
    return `<dt>${e(title(k))}</dt><dd>${e(pretty)}</dd>`;
  });
  return `<dl>${cells.join('')}</dl>${(record.lines??[]).map((l,i)=>`<h4>Line ${e(l.line??l.po_line??i+1)}</h4>${valuesTable(l)}`).join('')}`;
}
function inspect(action,id,push=true) {
  let heading,sub,html;
  if(action==='finding') {
    const f=report.findings[id];
    heading=f.title; sub=f.code+' / '+title(f.resolver);
    html=`${badge(f.severity)}<p>${e(f.detail)}</p><div class="advice"><b>Next action</b><p>${e(f.action)}</p>${openApp(fixedIn[f.code])}</div>
      ${f.refs.length?'<h3>Source records</h3>'+refs(f.refs):''}
      ${relatedLines(f.code==='OPS04'?[f.refs[0]]:f.refs.filter(r=>!f.refs.some(n=>n.startsWith('PO-')) || r.startsWith('PO-')),f.code==='R08')}
      <h3>Check coverage</h3>${checkRow(report.checks.find(c=>c.code===f.code))}`;
  } else if(action==='returned') {
    const r=report.returns[id];
    heading=r.kind==='customer'?'Customer return':'Vendor return';
    sub=r.id+' / Line '+r.line+' · '+date(r.date,true);
    const sale=report.dispatch.find(s=>s.id===r.signal);
    html=`<p><b>${count(r.qty)} × ${e(r.item)}</b> · ${e(stages[r.state])}</p>
      <p>Original ${r.kind==='customer'?'shipment':'arrival'} <b>${e(r.source)}</b>${r.sourceLine?' · Line '+r.sourceLine:''}</p>
      ${r.kind==='customer'?`<dl><dt>Returned</dt><dd>${count(r.qty)}</dd><dt>Damaged</dt><dd>${count(r.damaged)}</dd>
        <dt>Undamaged</dt><dd>${count(r.qty-r.damaged)}</dd></dl>`:''}
      <div class="${r.state==='review'?'notice':'advice'}">${e(r.note)}</div>
      ${sale?`<h3>Related sale</h3><button class="lineCard" data-act="sale" data-id="${report.dispatch.indexOf(sale)}">
        <b>${e(sale.id)} ${icon('go',15)}</b>${saleNumbers(sale)}</button>`:''}
      <h3>Source records</h3>${refs(r.refs)}${relatedLines([r.id])}`;
  } else if(action==='sale') {
    const row=report.dispatch[id];
    const reminders=report.findings.filter(f=>f.code.startsWith('OPS') && f.refs.includes(row.id));
    heading=row.item; sub=row.id+' / '+title(row.status);
    html=`<div class="lineCard">${saleNumbers(row)}</div>
      <p>Demand Desk reports <b>${count(row.fulfilled)}</b> fulfilled. Remaining is a planning estimate. Verify pickup in Shipping.</p>
      <div class="advice">${e(row.note)}</div>
      ${salesCards([row.id])}
      ${reminders.map(findingRow).join('')}
      ${report.returns.filter(r=>r.signal===row.id).map(returnRow).join('')}
      <h3>Sale and shipments</h3>${refs(row.refs)}${relatedLines([row.id])}`;
  } else if(action==='booking') {
    const o=report.sales[id];
    const flagged=report.findings.filter(f=>f.refs.some(ref=>o.refs.includes(ref)));
    heading=o.id; sub='Sales order / '+o.signals.length+(o.signals.length===1?' line':' lines')+' in Demand Desk';
    html=`<p>Search for <b>${e(o.id)}</b> in Sales to see the customer, price and quote. Lines not yet accepted by Demand Desk are not shown here.</p>
      ${o.signals.map(signal=>{
        const row=report.dispatch.find(s=>s.id===signal);
        return row?`<button class="lineCard" data-act="sale" data-id="${report.dispatch.indexOf(row)}">
          <b>${e(row.item)} · ${e(row.id)} ${icon('go',15)}</b>${saleNumbers(row)}</button>`:refs([signal]);
      }).join('')}
      ${o.shared?'<p class="hint">Some materials below are shared with other demand. Their quantities are not for this order alone.</p>':''}
      ${o.historical?.length?`<p class="hint">Earlier plans linked this order to ${e(o.historical.join(', '))}. Those requirements are now cancelled.</p>`:''}
      ${flagged.length?'<h3>Findings on linked records</h3>'+flagged.map(findingRow).join(''):''}
      ${relatedLines(o.signals)}
      <h3>Linked records</h3>${refs(o.refs)}`;
  } else if(action==='order') {
    const l=report.orders[id];
    heading=l.label; sub=l.po+' / Line '+l.line;
    html=`<p>${e(l.vendor)} · ${e(title(l.status))} · Due ${date(l.due,true)}</p>
    <div class="lineCard">${numbers(l)}</div>
    ${l.review ? `<h3>Bill review</h3><p>Undamaged arrivals · ${count(l.review.usable)}. Gross price difference on billed units · ${money(l.review.variance)}.</p>
      <p class="hint">Bill price less order price, before credits and tax. Undamaged arrivals exclude recorded damage only. Verify returns and acceptance separately.</p>
      ${l.review.reasons.map(r=>`<p class="notice">${e(r)}</p>`).join('')}` : ''}
    <p>Order price <b>${money(l.price)}</b> ${l.unit?'per '+e(l.unit):''}. Purchasing reports <b>${l.received}</b> received on this line.</p>
    ${l.mismatch?'<p class="notice">Item IDs differ. Dock and posted totals withheld.</p>':''}
    ${report.findings.filter(f=>(f.code==='OPS04' && l.refs.includes(f.refs[0])) ||
      (f.code==='R08' && [...l.ledgerRefs,...l.ledgerHistory].includes(f.refs[0]))).map(findingRow).join('')}
    <p class="hint">Docked includes damaged units. Posted uses linked, unreversed receipt lines. The purchase order’s received total may include older receipts. A dash means the evidence is unavailable.</p>
    ${salesCards(l.refs)}
    <h3>Follow the order</h3>${l.refs.map(ref=>{
      const hits=report.records.filter(r=>r.id===ref && (r.module!=='ledger' || l.ledgerRefs.includes(ref)));
      return hits.length?hits.map(recordRow).join(''):refs([ref],ref===l.item?'item':undefined);
    }).join('')}
    ${l.ledgerHistory.length?'<h3>Correction history</h3><p class="hint">Voids and records on void bills are excluded from active totals.</p>'+
      l.ledgerHistory.map(ref=>recordRow(report.records.find(r=>r.module==='ledger' && r.id===ref))).join(''):''}`;
  } else if(action==='record') {
    const r=report.records[id];
    heading=r.id; sub=labels[r.module]+' / '+title(r.type);
    const v=last(r), linked= [...new Set([v.item,v.vendor,v.purchase_order,v.arrival,v.requisition,...(v.sources??[]),
      v.shipment,...(v.returns??[]),...(v.shipments??[]),
      ...(v.lines??[]).flatMap(l=>[l.mr,l.item,l.purchase_order,l.demand_signal])].filter(Boolean))];
    const ledger=['vendor_invoice','payment'].includes(r.type);
    const reminders=ledger?report.findings.filter(f=>f.code==='R08' && f.refs.includes(r.id)).map(findingRow).join(''):'';
    html=openApp(r.module)+salesCards([r.id,...(v.sources??[])])+refs(linked)+reminders+ledgerLinks(r)+relatedLines([r.id],ledger)+'<h3>Revision history</h3>'+r.versions.map((v,i)=>`<details ${i===0?'open':''}>
      <summary>Revision ${v.rev} · ${e(title(v.values.status))}</summary>
      <div class="fine">${e(v.at)}<br>${e(v.batch)}</div>${valuesTable(v.values)}</details>`).join('');
  } else if(action==='feed') {
    const f=report.feeds[id];
    heading=labels[id]; sub='Source feed';
    html=`${badge(f.state,modeLabel[f.state])}<p>${f.state==='missing'?'No manifest found. Confirm that the source is configured to export to this site.':
      f.state==='invalid'?e(f.issues.join(' ')):!f.records?'The manifest is valid but contains no records. Check the source app and the Drive intake before relying on this review.':'Verified batches and revisions for this site. The latest record time does not establish how recently the source app ran.'}</p>
      <code>outbox/${e(id)}/manifest.json</code>${f.state==='verified'?`<dl><dt>Batches</dt><dd>${f.batches}</dd>
      <dt>Current records</dt><dd>${f.records}</dd><dt>Latest change</dt><dd>${e(f.latestAt||'—')}</dd></dl>
      <h3>Published record types</h3>${f.types.map(t=>`<button class="feedRow" data-act="browse" data-id="${e(t)}">${e(title(t))} ${icon('arrow')}</button>`).join('')||empty('No batches published yet.')}`:''}
      <p class="hint">${e({desk:'Net requirements already reflect the plan. Do not subtract stock again.',purchasing:'Receipts in Purchasing own inventory changes.',shipping:'Manual receipt matches may only be visible in Shipping.',ledger:'Holds bills for shared orders from the connected Ledger company, not everything you owe. A separate summary says whether all unpaid bills add up and which shipments are invoiced.'}[id])}</p>`;
  } else if(action==='check') {
    const c=report.checks[id];
    heading=c.title;sub=c.code+' / '+title(c.resolver);
    html=badge(c.state)+`<p>${e(c.note)}</p><h3>Current findings</h3>`+
      (report.findings.filter(f=>f.code===c.code).map(findingRow).join('')||empty(c.state==='unavailable'?'Insufficient evidence.':'None in the checked records.'));
  } else if(action==='metric') {
    const ids=report.metrics[id];
    if(ids==null) return navigate('checks');
    if(id==='orders') return navigate('orders','active');
    const rows=report.records.filter(r=>id==='balance'?r.type==='vendor_invoice' && !['void','draft','paid'].includes(last(r).status):r.type===(id==='dock'?'arrival':'material_requirement') && ids.includes(r.id));
    heading={needs:'Open requirements',balance:'Published vendor bills',dock:'Arrivals without a receipt link'}[id];
    sub='Metric details';
    html=`<p>${e({needs:'These are open material needs in Demand Desk. A linked order may already exist. Check the plan before buying.',
      balance:'Balance uses each published bill once, less payments and credits. It includes disputed bills and excludes voids and drafts.',
      dock:'A manual match may only be visible in Shipping. Confirm the posting before receiving anything again.'}[id])}</p>`+(rows.map(recordRow).join('')||empty('No records to review.'));
  } else if(action==='export') {
    heading='Export review'; sub='Local downloads';
    html=`<p>${report.demo?'Illustrative sample data. ':''}${e(report.site.name)} · ${date(report.today,true)}</p>
      <button class="lineCard" data-act="json"><b>${icon('download')} Review report · JSON</b><p>All findings, checks, source status and evidence digest. Excludes document histories.</p></button>
      <button class="lineCard" data-act="csv"><b>${icon('download')} Review queue · CSV</b><p>${view==='overview'?'Uses the current queue filters.':'Includes the full queue.'} One row per finding with roles and actions.</p></button>
      <p class="hint">Keep business exports private. ${e(report.soleOperator)}.</p>`;
  } else {
    heading='Using Operations'; sub='Quick guide';
    const sources=Object.keys(report.feeds);
    const verified=sources.filter(m=>report.feeds[m].state==='verified').length;
    // The offline demo is a single file, so its full help is the guides on GitHub.
    html=`<p class="guideStatus"><b>${report.demo?'Sample data':e(report.site.name)}</b><br>${verified} of ${sources.length} feeds verified. Check the latest changes before acting.</p>
    <p>Operations compares published records. Make corrections in the app that owns the record, republish and select <b>Refresh</b>.</p>
    <a class="btn" href="${offline?'https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations/docs#readme':'/help'}" target="_blank" rel="noopener">Open full help ${icon('go',14)}</a>
    <details class="guide" open><summary>${report.demo?'Try the sample order':'Start a shift review'}</summary>
    <p>${report.demo?'In Overview, open <b>Bill needs a three-way review</b>. Select PO-4002. Compare 36 wheels received with 42 billed, then check the $87 order price against the $98 bill.':'Open <b>Checks &amp; feeds</b> first. Then filter Overview by role or priority. Open a finding, follow the order line and select a record ID to inspect its revisions.'}</p></details>
    <details class="guide"><summary>Why is a number missing?</summary>
    <p>A dash means the evidence is insufficient. A zero is a measured quantity. <b>No feed</b> means no manifest was found. For <b>Rejected</b>, open the feed and ask its owner to republish. Never edit a manifest by hand.</p></details>
    <details class="guide"><summary>Trace a sale or return</summary>
    <p>Search Outbound for a Sales order number${report.demo?' such as SO-1002':''}. Open a sale for its shipments. In Returns, check whether Desk acknowledged the return. Confirm any replacement or credit with its owner.</p></details>
    <details class="guide"><summary>Share a review</summary>
    <p>Use Overview filters before exporting the queue as CSV. The JSON review includes all findings and check coverage. Keep both files private.</p></details>
    <details class="guide"><summary>Connect a local site</summary>
    <p>Use the existing folder containing <code>site.json</code> and <code>outbox</code>. Set <code>OPERATIONS_DATA_ROOT</code> or put its absolute path in <code>operations-root.txt</code> beside the server. Restart without <code>--demo</code>.</p></details>`;
  }
  if(push && current) previous.push(current);
  current=[action,id];
  $('drawer').innerHTML=`<div class="drawerHead"><button class="textBtn" data-act="back">${icon('back')} ${previous.length?'Back':'Close'}</button>
    <button class="btn" data-act="close" aria-label="Close panel">${icon('x')}</button></div><article>
    <div class="eyebrow">${e(sub)}</div><h2 id="drawerTitle">${e(heading)}</h2>
    ${window.operationsDemo ? '' : '<button type="button" class="btn" data-ask-qwen>Ask Qwen</button>'}${html}</article>`;
  if (action==='check' && !window.operationsDemo) {
    const c=report.checks[id], ask=$('drawer').querySelector('[data-ask-qwen]');
    ask.textContent='Explain '+c.code+' with Qwen';
    ask.dataset.code=c.code;
    ask.dataset.summary=[c.code, 'Coverage: '+c.state, 'Findings: '+report.findings.filter(f=>f.code===c.code).length, c.note].join('\n');
  }
  if(!$('drawer').open) $('drawer').showModal();
  $('drawer').scrollTop=0;
  $('drawer').querySelector('button').focus();
}

function download(kind) {
  const {records,orders,dispatch,sales,returns,stockBreakdown,...summary}=report;
  let blob;
  if(kind==='json') blob=new Blob([JSON.stringify(summary,null,2)+'\n'],{type:'application/json'});
  else {
    const findings=view==='overview'?filteredFindings():report.findings;
    const rows=[['Mode','Site','As of','Control status','Check','Priority','Role','Issue','Detail','Action','Records','Finding key','Evidence SHA-256'],
      ...findings.map(f=>[report.demo?'Sample':'Site',report.site.site,report.today,report.soleOperator,
        f.code,f.severity,f.resolver,f.title,f.detail,f.action,f.refs.join(' / '),f.key,report.digest])];
    function quote(v) {
      const s=String(v).replace(/[\r\n\t]+/g,' ');
      return '"'+(/^\s*[+=@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
    }
    blob=new Blob(['\ufeff',rows.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'});
  }
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=`operations-${report.demo?'sample-':''}${report.site.site}-${report.today}.${kind}`;
  link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  $('drawer').close();
}
function render() {
  const target=location.hash.slice(1);
  view=Object.hasOwn(views,target)?target:'overview';
  document.querySelectorAll('nav a').forEach(a=>a.setAttribute('aria-current',a.hash==='#'+view?'page':'false'));
  $('mode').textContent=report.demo?'Sample data':'Local site';
  $('mode').className=report.demo?'sample':'local';
  $('page').innerHTML=hero()+(view==='overview'?overview():browse());
  $('footer').innerHTML=`<span>${icon('lock',14)} Read only · ${e(report.site.time_zone)} · ${e(report.soleOperator)}</span>
    <span>Evidence SHA-256 · <code title="${report.digest}">${report.digest.slice(0,12)}</code></span>`;
  list();
}
function navigate(target,selection='') {
  window.suiteDrafts?.discard();
  $('drawer').close();
  if(location.hash!=='#'+target) history.pushState(null,'','#'+target);
  filter=selection; role=query=''; page=0;
  if(report) render();
  window.scrollTo(0,0);
}
let loading=false;
async function refresh(background=false) {
  if(loading) return;
  loading=true;
  if(!background) $('status').textContent='Reading outboxes…';
  try {
    if(offline) report=window.operationsDemo;
    else {
      const response=await fetch('/api/report',{cache:'no-store'});
      if(!response.ok) throw Error('Unavailable');
      const next=await response.json();
      if(background && ($('drawer').open || document.activeElement?.matches('input,select,textarea'))) return;
      if(background && report?.digest===next.digest) {
        $('status').textContent='';
        return;
      }
      report=next;
    }
    $('drawer').close();
    $('status').textContent='';
    if(!background) {page=0; filter=query=role='';}
    render();
    window.suiteDrafts?.start(['Operations',report.soleOperator,report.site.site], {
      active:()=>!!report, root:()=>$('page'),
      context:()=>({view,query:$('query')?.value || '',filter:$('filter')?.value || '',role:$('role')?.value || ''}),
      open(d) {
        if (!Object.hasOwn(views,d.view)) return false;
        history.replaceState(null,'','#'+d.view);
        ({query,filter,role}=d);
        render();
        return true;
      }, after:list
    });
  } catch {
    if(background && report) {
      $('status').textContent='Refresh failed · Showing previous report';
      return;
    }
    $('drawer').close();
    report=null;
    $('page').innerHTML='<div class="notice">Report unavailable. Check the terminal and the data folder. <button class="btn" data-act="refresh">Retry</button></div>';
    $('status').textContent=$('footer').textContent=$('mode').textContent='';
  } finally { loading=false; }
}
document.addEventListener('input',ev=>{
  if(ev.target.id==='query') {query=ev.target.value; page=0; list();}
});
document.addEventListener('change',ev=>{
  if(ev.target.id==='filter' || ev.target.id==='role') {
    if(ev.target.id==='filter') filter=ev.target.value; else role=ev.target.value;
    page=0; list();
  }
});
$('drawer').addEventListener('close',()=>{current=null;previous=[];});
$('drawer').addEventListener('click',ev=>{if(ev.target===$('drawer') && ev.clientX<$('drawer').getBoundingClientRect().left) $('drawer').close();});
document.addEventListener('click',ev=>{
  if(ev.target.closest('[data-act="refresh"]')) return refresh();
  if(!report) return;
  if(ev.target.closest('#help')) return inspect('help');
  const button=ev.target.closest('[data-act]');
  if(!button) return;
  const {act,id}=button.dataset;
  if(act==='prev'||act==='next') {
    page+=act==='prev'?-1:1;
    list();
    $('list').querySelector('.row')?.focus({preventScroll:true});
    $('list').scrollIntoView({block:'start'});
  }
  else if(act==='csv'||act==='json') download(act);
  else if(act==='clear') navigate(view);
  else if(act==='close') $('drawer').close();
  else if(act==='browse') navigate('records',id);
  else if(act==='back') previous.length?inspect(...previous.pop(),false):$('drawer').close();
  else inspect(act,id);
});
window.addEventListener('hashchange',()=>navigate(location.hash.slice(1)||'overview'));
loadApps();
refresh();
if(!offline) setInterval(()=>{
  if(report?.drive && !document.hidden && !$('drawer').open) refresh(true);
}, 60000);
