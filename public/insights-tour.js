import {calendar, insightViews, summaryCards, meter} from './insights.js';

export const reports=[
  ['Sales overview','Morning review','What needs attention?','Compare days'],
  ['Due dates','Delivery calendar','Which day carries the most value?','Compare customers'],
  ['Customers','Booked by customer','Who drives your bookings?','Review deliveries'],
  ['Fulfillment','Delivery progress','Which customer needs a call?','Open dashboard']
];

const sum=rows=>rows.reduce((n,o)=>n+o.total,0);
const share=(n,total)=>total?(100*n/total).toFixed(1)+'%':'—';

export function guidedInsights(model,ui,state){
  const {money,icon,esc,date}=ui;
  const {sales,quotes,due,sent,schedule,customers,value}=model;
  const {orderLink,rank,dispatch,key}=insightViews(model,ui);
  const waiting=sales.filter(o=>o.stage!=='sent');
  const byDate=rows=>[...rows].sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  const groups={booked:sales,quote:quotes,due:byDate(due),waiting:byDate(waiting)};
  const busiest=schedule.reduce((best,d,i)=>d.rows.length>schedule[best].rows.length?i:best,0);
  const largest=schedule.reduce((best,d,i)=>sum(d.rows)>sum(schedule[best].rows)?i:best,0);
  const hint=(symbol,text)=>`<div class="i-hint">${icon(symbol)}<div>${text}</div></div>`;
  const list=rows=>rows.map(orderLink).join('')||'<small>No matching orders.</small>';
  const prompt=text=>`<p class="t-prompt">${text}</p>`;

  function breakdown(){
    const rows=groups[state.filter];
    const notes={
      booked:`<b>${money(sum(waiting))} awaiting production handoff.</b> The ring measures booked value sent to production, before shipping. ${waiting.length?'<button class="i-filter" data-filter="waiting">Show unsent orders</button>':''}`,
      waiting:`<b>${rows.length} unsent · ${money(sum(rows))}</b> · Earliest due first. <button class="i-filter" data-filter="booked">Show all bookings</button>`,
      quote:`<b>${money(sum(quotes))} in open quotes.</b> These proposals stay separate from booked sales until confirmed.`,
      due:`<b>${money(sum(due))} due in the next seven days or overdue.</b> Full order values include items already shipped.`
    };
    return hint('insights',notes[state.filter])+`<div class="i-records">${list(rows)}</div>`;
  }
  const overview=()=>prompt('Pick a card to see the records behind it. Open any row for products, pricing and activity.')+
    summaryCards(model,ui,state.filter==='waiting'?'booked':state.filter)+`<div class="i-results" aria-live="polite">${breakdown()}</div>`;

  function dayMetric(label,n,total,amount,active){
    return `<div class="i-metric ${active?'current':''}"><small>${label}</small>
      <div><strong>${amount}</strong><b>${share(n,total)}</b></div>
      ${meter([[n,'#188164']],total)}</div>`;
  }
  function selectedDay(){
    const day=schedule[state.day];
    const count=state.measure==='count';
    if(!day?.rows.length){
      const ties=schedule.filter(d=>d.rows.length===schedule[busiest].rows.length).length;
      const tip=count?(ties>1?`${ties} days tie for the most orders. Select a day to compare its value.`:`${schedule[busiest].label} has the most orders. Select a bar to see the breakdown.`):
        'Select the outlined bar to inspect the largest booking total.';
      return hint('calendar',due.length?tip:'No outstanding orders are due in this window.');
    }
    const amount=sum(day.rows), total=sum(due);
    const title=state.day===0?'Overdue':date(day.rows[0].dueDate);
    const number=day.rows.length;
    const dollars=dayMetric('Booked value',amount,total,money(amount),!count);
    const orders=dayMetric('Orders due',number,due.length,`${number} of ${due.length}`,count);
    return `<div class="i-day-caption"><b>${title}</b><span>${money(total)} due in this view</span></div>
      <div class="i-metrics">${orders}${dollars}</div>${list(day.rows)}`;
  }
  function measure(root,mode){
    state.measure=mode;
    const count=mode==='count';
    for(const bar of root.querySelectorAll('[data-day]')){
      const i=Number(bar.dataset.day);
      const peak=count?schedule[i].rows.length===schedule[busiest].rows.length:sum(schedule[i].rows)===sum(schedule[largest].rows);
      const target=state.day===undefined?peak&&!count&&!bar.disabled:i===state.day;
      bar.classList.toggle('t-target',target);
    }
    root.querySelector('.i-day').innerHTML=selectedDay();
  }
  function days(){
    return prompt('Switch between <b>Orders</b> and <b>Value</b>. Select a day to compare both measures.')+
      `<div class="t-paper t-pad week report">${calendar(model,ui,'review-measure')}
      <div class="i-day" aria-live="polite"></div></div>`;
  }
  function concentration(){
    const selected=customers.filter(c=>state.expanded.has(c.id||c.name));
    const rows=selected.length?selected:customers.slice(0,2);
    const label=selected.length?`${rows.length} selected`:'Top two customers';
    const amount=sum(rows);
    return `<div class="i-concentration"><span>${label} · ${money(amount)}</span><b>${share(amount,value)} of bookings</b>
      ${meter([[amount,'#c7f699']],value)}</div>`;
  }
  function accounts(){
    return prompt('Expand customers to total their bookings. The longest bar marks the largest account.')+
      `<div class="i-total" role="status">${concentration()}</div>
       <div class="t-paper i-ranks">${customers.map(rank).join('')}</div>`;
  }
  function deliveries(){
    return prompt('Open Blue Stem Supply and choose <b>See return</b>. Compare it with Tallgrass.')+
      `<div class="t-paper i-delivery">${key}${sent.map(dispatch).join('')}</div>
      <div class="i-observation" role="status">${observation()}</div>
      <div class="i-end"><span>Your chart selections carry over to the dashboard.</span>
      <button class="t-link" data-replay-insights>${icon('refresh')} Replay Insights</button></div>`;
  }
  function observation(){
    const order=sent.find(o=>o.id===state.inspected);
    if(!order) return hint('shipping','Select a bar to check how many units shipped and what still needs attention.');
    const balance=order.signals[0]?.balance;
    if(!balance || order.review || order.signals.length!==1) return hint('info','Review each line in the order before promising delivery.');
    const note=balance.applied?`${balance.dispatched} shipped, ${balance.applied} returned. Confirm the customer’s preference and check for a credit before replacing goods.`:
      balance.remaining?'Confirm parts and the build date before promising delivery.':
        balance.packed||balance.unconfirmed?'Check packing and dispatch records before sending more.':'All units fulfilled. No additional dispatch is due.';
    return hint('shipping',`<b>${esc(order.customer)} · ${balance.remaining} remaining.</b> ${note}`);
  }
  function restore(root){
    const radio=root.querySelector(`[name="review-measure"][value="${state.measure}"]`);
    if(radio){
      radio.checked=true;
      measure(root,state.measure);
      root.querySelector(`[data-day="${state.day}"]`)?.setAttribute('aria-pressed','true');
    }
    root.querySelectorAll('.dispatch').forEach(btn=>btn.classList.toggle('inspected',btn.dataset.order===state.inspected));
    root.querySelectorAll('.rank').forEach((el,i)=>{
      const id=customers[i].id||customers[i].name;
      if(state.expanded.has(id))el.open=true;
      el.addEventListener('toggle',()=>{
        if(!el.isConnected || el.open===state.expanded.has(id))return;
        if(el.open) state.expanded.add(id);
        else state.expanded.delete(id);
        root.querySelector('.i-total').innerHTML=concentration();
        if(el.open) el.querySelector('.record')?.scrollIntoView({block:'nearest'});
      });
    });
  }
  function interact(root,btn){
    const d=btn.dataset;
    if(d.order){
      if(btn.matches('.dispatch')){
        state.inspected=d.order;
        for(const row of root.querySelectorAll('.dispatch')) row.classList.toggle('inspected',row===btn);
        const result=root.querySelector('.i-observation');
        result.innerHTML=observation();
        const end=root.querySelector('.i-end');
        const fits=end.getBoundingClientRect().bottom-result.getBoundingClientRect().top+28<=root.querySelector('.t-scroll').clientHeight;
        (fits?end:result).scrollIntoView({block:'nearest'});
      }
      ui.inspect(d.order);
      return;
    }
    if(!d.filter && d.day===undefined)return;
    const cards=!!d.filter;
    if(cards) state.filter=d.filter;
    else state.day=Number(d.day);
    for(const option of root.querySelectorAll(cards?'.kpi':'[data-day]')){
      const selected=cards?option.dataset.filter===(state.filter==='waiting'?'booked':state.filter):option===btn;
      option.setAttribute('aria-pressed',String(selected));
    }
    const result=root.querySelector(cards?'.i-results':'.i-day');
    if(cards) result.innerHTML=breakdown();
    else measure(root,state.measure);
    if(btn.matches('.i-filter')) result.querySelector('.i-filter')?.focus({preventScroll:true});
    result.querySelector('.record')?.scrollIntoView({block:'nearest'});
  }
  return {views:[overview,days,accounts,deliveries],restore,interact,measure};
}
