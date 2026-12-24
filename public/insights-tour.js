import {calendar, insightViews, summaryCards} from './insights.js';

export const reports=[
  ['Sales overview','Morning review','What needs attention?','Compare days'],
  ['Due dates','Delivery calendar','Which day carries the most value?','Meet the customers'],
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
  const groups={booked:sales,quote:quotes,due,waiting};
  const largest=schedule.reduce((best,d,i)=>sum(d.rows)>sum(schedule[best].rows)?i:best,0);
  const hint=(symbol,text)=>`<div class="i-hint">${icon(symbol)}<div>${text}</div></div>`;
  const list=rows=>rows.map(orderLink).join('')||'<small>No matching orders.</small>';
  const prompt=text=>`<p class="t-prompt">${text}</p>`;

  function breakdown(){
    const rows=groups[state.filter];
    const notes={
      booked:`<b>${money(sum(waiting))} awaiting handoff.</b> The ring tracks dollars sent to production. ${waiting.length?'<button class="i-filter" data-filter="waiting">Show unsent orders</button>':''}`,
      waiting:'Check these orders with production. <button class="i-filter" data-filter="booked">Show all bookings</button>',
      quote:`<b>${money(sum(quotes))} in open quotes.</b> These proposals enter bookings when the customer confirms. Open a quote to review the price.`,
      due:`<b>${money(sum(due))} in open orders due within seven days or overdue.</b> These are full order values, including any bikes already shipped.`
    };
    return hint('insights',notes[state.filter])+`<div class="i-records">${list(rows)}</div>`;
  }
  const overview=()=>prompt('Pick a card to see the records behind it. Open any row for products, pricing and activity.')+
    summaryCards(model,ui,state.filter==='waiting'?'booked':state.filter)+`<div class="i-results" aria-live="polite">${breakdown()}</div>`;

  function selectedDay(){
    const day=schedule[state.day];
    if(!day?.rows.length) return hint('calendar','Choose a bar to reveal the orders due that day.');
    const amount=sum(day.rows);
    const title=state.day===0?'Overdue':date(day.rows[0].dueDate);
    return hint('calendar',`<b>${title} · ${money(amount)}</b> · ${share(amount,sum(due))} of ${money(sum(due))} due. Open a row to check delivery details.`)+list(day.rows);
  }
  function days(){
    const tip=due.length?`Switch between <b>Orders</b> and <b>Value</b>. Select <b>${schedule[largest].label}</b> to inspect the largest total.`:'No open deliveries are due in this window.';
    return prompt(tip)+`<div class="t-paper t-pad week report">${calendar(model,ui,'review-measure')}
      <div class="i-day" aria-live="polite">${selectedDay()}</div></div>`;
  }
  function accounts(){
    const top=customers.slice(0,2);
    return prompt('Expand a customer to see orders. Bars compare with the leader. Percentages use all bookings.')+
      hint('customers',`<b>${share(sum(top),value)} of bookings</b> · ${top.map(c=>esc(c.name)).join(' and ')} together account for ${money(sum(top))}.`)+
      `<div class="t-paper i-ranks">${customers.map(rank).join('')}</div>`;
  }
  function deliveries(){
    return prompt('Each bar counts units. Open Blue Stem Supply to trace a return. Compare Flint Hills with the completed Tallgrass order.')+
      `<div class="t-paper i-delivery">${key}${sent.map(dispatch).join('')}</div>
      <div class="i-observation" role="status">${observation()}</div>`;
  }
  function observation(){
    const order=sent.find(o=>o.id===state.inspected);
    if(!order) return hint('shipping','Select a delivery to see its shipment evidence. Closing the order brings you back here.');
    const balance=order.signals[0]?.balance;
    if(!balance || order.review || order.signals.length!==1) return hint('info','Review each line in the order before promising delivery.');
    const note=balance.applied?`${balance.dispatched} shipped, ${balance.applied} returned. Check for a credit before replacing goods.`:
      balance.remaining?'Confirm parts and the build date before promising the balance.':'All units fulfilled. No additional dispatch is due.';
    return hint('shipping',`<b>${esc(order.customer)} · ${balance.remaining} remaining.</b> ${note}`);
  }
  function restore(root){
    const radio=root.querySelector(`[name="review-measure"][value="${state.measure}"]`);
    if(radio){
      radio.checked=true;
      root.querySelector(`[data-day="${largest}"]`)?.classList.add('t-target');
      root.querySelector(`[data-day="${state.day}"]`)?.setAttribute('aria-pressed','true');
    }
    root.querySelectorAll('.rank').forEach((el,i)=>{
      const id=customers[i].id||customers[i].name;
      el.open=state.expanded.has(id);
      el.addEventListener('toggle',()=>{
        if(el.open) state.expanded.add(id);
        else state.expanded.delete(id);
        if(el.open && el.isConnected) el.querySelector('.record')?.scrollIntoView({block:'nearest'});
      });
    });
  }
  function interact(root,btn){
    const d=btn.dataset;
    if(d.order){
      if(btn.matches('.dispatch')){
        state.inspected=d.order;
        const result=root.querySelector('.i-observation');
        result.innerHTML=observation();
        result.scrollIntoView({block:'nearest'});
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
    result.innerHTML=cards?breakdown():selectedDay();
    if(btn.matches('.i-filter')) result.querySelector('.i-filter')?.focus({preventScroll:true});
    result.querySelector('.record')?.scrollIntoView({block:'nearest'});
  }
  return {views:[overview,days,accounts,deliveries],restore,interact};
}
