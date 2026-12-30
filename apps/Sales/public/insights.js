// All amounts are cents. Delivery quantities are never inferred from order status.
const sum = rows => rows.reduce((n,o) => n + o.total, 0);
const weekdays = new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'UTC'});
const day = 86400000;
export const siteDay = site => Date.parse(new Intl.DateTimeFormat('sv-SE',
  {timeZone:site?.time_zone}).format(new Date()));
export const booked = o => !['quote','cancelled'].includes(o.stage);
export const dueSoon = (o,today) => booked(o) && !o.filled && Date.parse(o.dueDate) < today + 7*day;

export function summarize(orders,today) {
  const sales=orders.filter(booked), quotes=orders.filter(o=>o.stage==='quote');
  const due=sales.filter(o=>dueSoon(o,today));
  const schedule=Array.from({length:8},(_,i)=>{
    const at=today+(i-1)*day;
    const label=i===0?'Late':i===1?'Today':weekdays.format(at);
    const rows=due.filter(o=>i===0?Date.parse(o.dueDate)<today:Date.parse(o.dueDate)===at);
    return {label,rows};
  });
  const customers = new Map();
  for (const o of sales) {
    const key=o.customerId?'id:'+o.customerId:'name:'+o.customer;
    if(!customers.has(key)) customers.set(key,{name:o.customer,id:o.customerId,rows:[],total:0});
    const c=customers.get(key);
    c.rows.push(o);
    c.total+=o.total;
  }
  return {today,sales,quotes,due,schedule,customers:[...customers.values()].sort((a,b)=>b.total-a.total),
    sent:sales.filter(o=>o.stage==='sent'),value:sum(sales)};
}

export function meter(parts,total) {
  let x=0;
  const bars=parts.map(([n,color])=>{
    const w=total?100*n/total:0;
    const rect=`<rect x="${x}" y="0" width="${w}" height="8" fill="${color}"/>`;
    x+=w;
    return rect;
  });
  return `<svg class="meter" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">${bars.join('')}</svg>`;
}

export function lineProgress(signal) {
  const b=signal.balance;
  return b?meter([[signal.fulfilledQty,'#16765e'],[b.unconfirmed,'#4696ba'],[b.packed,'#ecae4c']],signal.qty):'';
}

export function ring(portion,total) {
  const pct=total?100*portion/total:0;
  return `<span class="ring">
    <svg viewBox="0 0 90 90" aria-hidden="true"><circle cx="45" cy="45" r="37"/>
    <circle cx="45" cy="45" r="37" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 45 45)"/></svg>
    <b>${total?Math.round(pct)+'%':'—'}</b><small>sent</small></span>`;
}

export function summaryCards(model,{money,icon},selected) {
  const {sales,quotes,due,schedule,sent,value}=model;
  const largest=Math.max(1,...schedule.map(d=>d.rows.length));
  const chart=schedule.map(({rows},i)=>{
    const h=rows.length/largest*29;
    return `<rect x="${i*12}" y="${31-h}" width="8" height="${h+2}" rx="2" fill="${!rows.length?'#dce7e4':i?'#268670':'#c34c39'}"/>`;
  }).join('');
  const card=(mode,name,amount,label,symbol,graphic='')=>
    `<button class="card kpi ${mode==='booked'?'highlight':''}" data-filter="${mode}" aria-pressed="${mode===selected}">
      <span class="between">${name}${icon(symbol)}</span>
      <span class="amount">${amount}</span><span class="label">${label}</span>${graphic}</button>`;
  return `<section class="kpis" aria-label="Order summary">
    ${card('booked','Booked value',money(value),`${sales.length} orders · ${money(sum(sent))} sent`,'launch',ring(sum(sent),value))}
    ${card('quote','Open quotes',money(sum(quotes)),`${quotes.length} awaiting confirmation`,'orders')}
    ${card('due','Due within 7 days',due.length,`${money(sum(due))} · ${schedule[0].rows.length} overdue`,'calendar',
      `<svg class="spark" role="img" aria-label="${schedule.map(d=>d.label+' '+d.rows.length).join(', ')}" viewBox="0 0 94 34">${chart}</svg>`)}
    </section>`;
}

export function calendar(model,{money,date},group='measure') {
  const {schedule}=model;
  const max=Math.max(1,...schedule.map(d=>sum(d.rows)));
  const countMax=Math.max(1,...schedule.map(d=>d.rows.length));
  const bar=(ratio,mode)=>`<svg class="${mode}" viewBox="0 0 60 56" preserveAspectRatio="none" aria-hidden="true"><rect x="0" width="60" y="${54-ratio*52}" height="${2+ratio*52}" rx="3"/></svg>`;
  const compact=new Intl.NumberFormat('en-US',{notation:'compact',style:'currency',currency:'USD',maximumFractionDigits:1});
  return `<div class="between wrap"><h2>Delivery calendar</h2><div class="chart-mode" role="group" aria-label="Chart measure">
        <label><input type="radio" name="${group}" value="value" checked><span>Value</span></label>
        <label><input type="radio" name="${group}" value="count"><span>Orders</span></label></div></div>
      <p>Open bookings due through ${date(new Date(model.today+6*day).toISOString().slice(0,10))}, including overdue orders</p>
      <div class="calendar">${schedule.map(({rows,label},i)=>`<button data-day="${i}" ${rows.length?'':'disabled'}
        aria-pressed="false" aria-label="${label}, ${rows.length} ${rows.length===1?'order':'orders'}, ${money(sum(rows))}" title="${rows.length} ${rows.length===1?'order':'orders'} · ${money(sum(rows))}">
        <b class="by-value">${rows.length?compact.format(sum(rows)/100):'—'}</b><b class="by-count">${rows.length}</b>
        ${bar(sum(rows)/max,'by-value')}${bar(rows.length/countMax,'by-count')}
        ${label}</button>`).join('')}</div>`;
}

export function insightViews({customers,value},{money,esc,icon,date}) {
  const rank=c=>`<details class="rank"><summary>
    <span class="between"><b>${esc(c.name)}</b><strong>${money(c.total)}</strong></span>
    ${meter([[c.total,'#16765e']],customers[0].total)}
    <small>${esc(c.id||'Manual entry')} · ${value?(100*c.total/value).toFixed(1)+'% of bookings':'No booked value'}</small>
    </summary>${c.rows.map(orderLink).join('')}</details>`;
  function orderLink(o){
    return `<button class="record" data-order="${o.id}"><span><b>${esc(o.customer)}</b>
      <small>${o.id} · ${date(o.dueDate)}</small></span><strong>${money(o.total)}</strong>${icon('right')}</button>`;
  }
  const dispatch=o=>`<button class="dispatch" data-order="${o.id}">
    <span class="between"><b>${esc(o.customer)}</b><span class="link">${o.id} ${icon('right')}</span></span>
    ${o.awaiting?'<small>Demand Desk is adding this order</small>':o.review||!o.signals.length?'<small>Check records · balance unavailable</small>':o.signals.map(s=>{
      const b=s.balance;
      return `<span class="line-name">${esc(s.item)} · ${s.qty} ordered</span>
        ${b?`${lineProgress(s)}<span class="between wrap"><small>${s.fulfilledQty} fulfilled · ${b.unconfirmed} awaiting Desk · ${b.packed} packed${b.applied?' · '+b.applied+' returned':''}</small><b>${b.remaining} remaining</b></span>`:
          '<small>Balance unavailable until records agree.</small>'}`;
    }).join('')}</button>`;
  const key='<div class="key"><span>Fulfilled</span><span>Awaiting Desk</span><span>Packed</span><span>Remaining</span></div>';
  return {orderLink,rank,dispatch,key};
}

export function insights(model,ui) {
  const {schedule,customers,sent,value,due}=model;
  const {money,icon}=ui;
  const {orderLink,rank,dispatch,key}=insightViews(model,ui);
  return `<section class="analytics">
    <div class="card report week">
      ${calendar(model,ui)}
      <div class="between wrap"><div class="agenda">${due.length?'Select a day to see its orders.':'No outstanding orders due this week.'}</div>
      <button class="link" data-filter="due">View due orders ${icon('arrow')}</button></div>
      ${schedule.map(({rows},i)=>`<div hidden id="day-${i}">${rows.map(orderLink).join('')}</div>`).join('')}
    </div>
    <div class="card report"><h2>Booked by customer</h2><p>${money(value)} total · bars relative to the largest account</p>
      ${customers.length?customers.map(rank).join(''):'<p>Confirm a quote to see customer totals.</p>'}</div>
    <div class="card report"><h2>Delivery progress</h2><p>Sent orders · select an order to trace its records</p>
      ${key}
      ${sent.length?sent.map(dispatch).join(''):'<p>No orders sent to Demand Desk yet.</p>'}</div>
    </section>`;
}
