import {calendar, summarize, siteDay, lineProgress} from './insights.js';

const chapters = [
  ['The customer call','Flint Hills Outfitters','Where are our ten bikes?','Review the quote'],
  ['The quote','Sales','From a quote to a commitment','See the order book'],
  ['The calendar','Insights','Which day needs attention?','Follow the parts'],
  ['The wheel sets','Demand Desk & Purchasing','Are the parts here yet?','Check dispatch'],
  ['The shipment','Shipping & Receiving','Do four plus four make eight?','Investigate a return'],
  ['The return','Blue Stem Supply','What if a bike comes back?','Meet the suite'],
  ['The suite','Eight connected apps','Who does what next?','Answer the customer'],
  ['Your answer','Back to Flint Hills','What would you tell the buyer?','Explore Insights']
];

const landscape = `<svg class="t-scene" viewBox="0 0 680 220" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
  <rect width="680" height="220" fill="#103e37"/>
  <circle cx="499" cy="101" r="78" fill="#d6f690"/>
  <path fill="#246454" d="M0 107 110 55 185 89 282 42 390 113 426 98 503 122 607 50 680 86V220H0Z"/>
  <path fill="#39816a" d="M0 137Q112 88 250 125T488 124L680 73V220H0"/>
  <path fill="#195746" d="M0 116Q115 112 240 155T490 153 680 129V220H0"/>
  <path fill="#092e2c" d="M0 190Q130 181 280 181T680 176V220H0"/>
  <g stroke="#8ebead" stroke-width="1.5"><path d="M32 152H159M83 162H199M79 143H108M438 158H619M481 148H553M175 201H436" /></g>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <g stroke="#082d29" stroke-width="9"><circle cx="242" cy="134" r="43"/><circle cx="415" cy="134" r="43"/></g>
    <g stroke="#f6ffe6" stroke-width="2"><circle cx="242" cy="134" r="40"/><circle cx="415" cy="134" r="40"/></g>
    <path stroke="#c8f281" stroke-width="7" d="M242 134 299 78 380 65 316 139 242 134M316 139 298 78M415 134 380 65"/>
    <path stroke="#e7f6eb" stroke-width="6" d="M299 78 290 51M380 65 371 45 397 38M302 123 327 152"/>
    <path stroke="#071f1e" stroke-width="9" d="M272 50H307M393 38H406"/>
    <circle cx="316" cy="139" r="13" stroke="#092e2c" stroke-width="4"/>
    <circle cx="242" cy="134" r="5" fill="#efffd7"/><circle cx="415" cy="134" r="5" fill="#efffd7"/>
  </g></svg>`;

const formatStep = n=>String(n+1).padStart(2,'0');
async function loadStyles(){
  if(document.getElementById('tour-style')) return;
  const link=document.createElement('link');
  link.id='tour-style';
  link.rel='stylesheet';
  link.href='/tour.css';
  await new Promise((resolve,reject)=>{
    link.onload=resolve;
    link.onerror=()=>{link.remove(); reject(Error('Could not load the tour. Refresh and try again.'));};
    document.head.append(link);
  });
}

// Keep a visitor's choices in this tab only, including while they inspect an order.
let saved={};
export async function present(data,ui,start,onExit){
  if(!data.demo) return;
  const {esc,icon,money,date}=ui;
  const order=data.orders.find(o=>o.id==='SO-1008');
  const other=data.orders.find(o=>o.id==='SO-1004');
  if(!order?.signals[0]?.balance || !other?.signals[0]?.balance || !order.materials[0] || !order.shipments[0] || !other.returns[0])
    throw Error('The guided orders are unavailable. Restart the demo to reload the original samples.');
  await loadStyles();
  if(document.getElementById('sales-tour'))return;
  const [signal]=order.signals, [shipment]=order.shipments, [material]=order.materials, [line]=order.lines;
  const balance=signal.balance, returned=other.signals[0], arrival=other.returns[0];
  const model=summarize(data.orders,siteDay(data.site));
  const slot=model.schedule.findIndex(d=>d.rows.includes(order));
  const buyer=esc(order.customer), bikes=line.qty;
  const original=money(order.total);
  const dialog=document.createElement('dialog');
  dialog.id='sales-tour';
  dialog.setAttribute('aria-labelledby','tour-heading');
  document.body.append(dialog);
  let step=start, destination;
  let {booking=0,partner=0,afterReturn=true,answers=new Map(),day,measure='value'}=start?saved:{};
  const apps=[
    ['Sales','orders',order.id,'Sales keeps the original quote, customer PO, booking and activity history. Use Copy reference to give colleagues the full order reference.'],
    ['Demand Desk','send',signal.id,'Production accepted the order line and calculated net material needs. Confirm the build schedule with the planner.'],
    ['Purchasing','stock',material.documents.at(-1)?.id,'The buyer issued a supplier order. Check the receipt before assuming the wheel sets are on hand.'],
    ['Shipping','shipping',shipment.id,'The dock recorded the carrier and tracking number. Check this shipment before scheduling another dispatch.'],
    ['Accounting','orders','Invoice review',`Ledger can match the ${balance.dispatched} shipped bikes to their unit price for review. That’s ${money(balance.dispatched*line.price)} before tax and freight. Sales never posts an invoice or a payment.`],
    ['Operations','operations','Reconciliation','Operations compares published records and flags discrepancies. Check its findings before promising a delivery when records disagree.'],
    ['Workflow','connections','Order progress','Paste the full Sales reference into Order progress after Desk publishes. Find the purchasing and shipping tasks associated with the order.'],
    ['Central Backup','team','Data recovery','On Windows, Central Storage Backup protects saved records across the suite. Check the latest verified archive and keep a separate copy. This demo makes no backup.']
  ];

  const prompt=text=>`<p class="t-prompt">${text}</p>`;
  const fact=(name,value)=>`<div><small>${name}</small><strong>${value}</strong></div>`;
  const facts=(...items)=>`<div class="t-facts">${items.map(([key,value])=>fact(key,value)).join('')}</div>`;
  const jump=(where,label)=>`<button class="t-link" data-visit="${where}">${label} ${icon('launch')}</button>`;
  const choices=(options,correct,good,tryAgain)=>{
    const chosen=answers.get(step);
    return `<div class="t-choices">${options.map((label,i)=>`<button data-answer="${i}" aria-pressed="${chosen===i}" class="${chosen===i?(chosen===correct?'correct':'retry'):''}">${label}</button>`).join('')}</div>
      <div role="status" class="t-feedback">${chosen===undefined?'':chosen===correct?good:tryAgain}</div>`;
  };
  const intro=()=>`${prompt(`“Four arrived. Can we count on the rest by ${date(order.dueDate)}?”`)}
    <div class="t-paper">${landscape}
      ${facts(['Sales order',order.id],['Product',esc(line.item)],['Booked',original])}</div>
    <p>Take the sales desk at Prairie Cycle Works. Follow one order from the first quote to the dock, then give the buyer an answer you can stand behind.</p>
    <div class="t-note">${icon('info')}<span>About 3 minutes · Fictional records. Nothing is saved or sent.</span></div>`;

  const quote=()=>`${prompt('The buyer accepted your price. Replay the two decisions that move this order into production.')}
    <div class="t-paper t-pad">
      <div class="between wrap"><b>${buyer}</b><span class="badge ${['quote','confirmed','sent'][booking]}">${['Quote','Confirmed','Sent to Desk'][booking]}</span></div>
      <small>Customer PO ${esc(order.po)} · Due ${date(order.dueDate)}</small>
      <div class="t-line"><span>${esc(line.item)}<small>${bikes} bikes × ${money(line.price)}</small></span><strong>${original}</strong></div>
      <div class="t-track">${['Quote','Confirmed','Sent to Desk'].map((s,i)=>`<span class="${i<=booking?'done':''}">${s}</span>`).join('')}</div>
      <div class="t-response" aria-live="polite">${[
        'A quote is still a proposal. Confirm it to include its value in bookings.',
        'Booked in Sales. Now release the order line to Demand Desk using its original reference.',
        `Demand Desk accepted the line as ${esc(signal.id)}. In a connected workspace, retrying the same line keeps its identity.`
      ][booking]}</div>
      <button class="button primary" data-book>${['Confirm sample order','Simulate Send to Desk','Replay handoff'][booking]} ${icon(booking===2?'refresh':'arrow')}</button>
    </div>${jump(order.id,'Inspect the saved order')}`;

  const schedule=()=>`${prompt(`Switch between order counts and dollars. Select <b>${slot<0?'the due day':model.schedule[slot].label}</b> to find the ${original} booking.`)}
    <div class="t-paper t-pad week report">${calendar(model,ui,'tour-measure')}
      <div class="t-day" aria-live="polite">Pick a bar to see the orders behind it.</div>
    </div>
    <p>Sales has ${money(model.value)} booked. The ring in Insights measures the share of booked dollars sent to production. Shipping progress is counted separately.</p>
    ${jump('insights','Explore full Insights')}`;

  const supply=()=>`${prompt('Production needs two wheel sets. Follow the records below, then decide what the supplier order proves.')}
    <div class="t-paper t-pad t-trace">
      ${[[signal.id,'Production Demand Desk',`${bikes} × ${esc(line.item)}`],[material.id,'Material requirement',`${material.qty} × ${esc(material.item)}`],
        ...material.documents.map(d=>[d.id,d.id.startsWith('PO-')?'Supplier order':'Purchase request',esc(d.status)])]
        .map(([id,label,status])=>`<div><b>${esc(id)}</b><span>${label}</span><strong>${status}</strong></div>`).join('')}
    </div>
    ${choices(['The wheels arrived','The buyer placed an order'],1,'Exactly. Ask Purchasing about receipt and production about timing.','Look at “issued”. A receipt would be separate evidence. Try the other answer.')}`;

  const dispatch=()=>`${prompt('The dock dispatched four bikes. Production counted four fulfilled. How many bikes do we still owe Flint Hills?')}
    <div class="t-paper t-pad">
      <div class="between wrap"><b>${esc(shipment.id)} · ${esc(shipment.carrier)}</b><span class="badge shipped">${esc(shipment.tracking)}</span></div>
      <div class="t-units" aria-hidden="true">${Array.from({length:bikes},(_,i)=>`<span class="${i<balance.dispatched?'loaded':''}">${icon('stock')}</span>`).join('')}</div>
      ${facts(['Ordered',bikes],['Dispatched',balance.dispatched],['Counted by Desk',balance.counted])}
    </div>
    ${choices(['2 bikes','6 bikes','10 bikes'],1,'Six remain. The dock and Desk both describe the same four bikes.','Match the shipment to the Desk count. Those four bikes should only count once.')}`;

  const returns=()=>`${prompt('Another customer, Blue Stem Supply, returned a damaged bike. Compare the shipment before and after Desk acknowledged the return.')}
    <div class="t-paper t-pad">
      <div class="between wrap"><b>${other.id} · ${esc(other.customer)}</b><small>${esc(arrival.id)} · ${esc(arrival.shipment)}</small></div>
      <div class="t-switch">${['Before return','After return'].map((label,i)=>`<button data-return="${i}" aria-pressed="${afterReturn===!!i}">${label}</button>`).join('')}</div>
      <div aria-live="polite">${returnBar()}</div>
    </div>
    <p>Check the customer’s preference and any credit in Accounting before replacing goods. A return alone doesn’t authorize a refund.</p>
    ${jump(other.id,'Inspect the return in Sales')}`;
  function returnBar(){
    const net=returned.fulfilledQty+(afterReturn?0:arrival.qty);
    return `${lineProgress({...returned,fulfilledQty:net})}
      ${facts(['Shipped',returned.balance.dispatched],['Fulfilled',net],['Remaining',returned.balance.remaining-(afterReturn?0:arrival.qty)])}
      <small>${afterReturn?'Desk already deducted the damaged bike. Count the return once.':'Both bikes counted toward the twelve ordered.'}</small>`;
  }

  const suite=()=>`${prompt('Choose an app to see its role in this sale. In a connected workspace, each team owns its part of the record.')}
    <div class="t-apps">${apps.map(([name,symbol],i)=>`<button data-partner="${i}" aria-pressed="${partner===i}">${icon(symbol)}${name}</button>`).join('')}</div>
    <div class="t-paper t-pad t-partner" aria-live="polite"><small>${apps[partner][0]}</small><h3>${esc(apps[partner][2])}</h3><p>${apps[partner][3]}</p></div>
    <small>These are sample handoffs. No external service is contacted.</small>`;

  const finish=()=>`${prompt('Flint Hills is waiting on the phone. Pick the answer supported by the records.')}
    <div class="t-paper t-pad">
      <div class="between wrap"><b>${order.id} · ${buyer}</b><small>${esc(signal.id)} / ${esc(shipment.id)}</small></div>
      ${lineProgress(signal)}
      <div class="between"><strong>${balance.dispatched} shipped</strong><strong>${balance.remaining} remaining</strong></div>
    </div>
    ${choices(['All six will arrive on the due date.','Four shipped. I’ll verify parts and timing for the other six.'],1,
      'That’s the answer. You can share the tracking number now and follow up with the buyer once production confirms the date.',
      'The order has a due date, but the wheels have no confirmed receipt here. Try a response that leaves room to verify timing.')}
    <div class="between wrap">${jump('guide','Read the customer call guide')}<button class="t-link" data-reset>Replay tour ${icon('refresh')}</button></div>`;

  const views=[intro,quote,schedule,supply,dispatch,returns,suite,finish];
  const last=views.length-1;
  function show(){
    const [,section,heading,next]=chapters[step];
    const picker=`<select aria-label="Jump to chapter">${chapters.map(([title],i)=>`<option value="${i}" ${i===step?'selected':''}>${i+1}. ${title}</option>`).join('')}</select>`;
    dialog.innerHTML=`<div class="t-side">
        <div class="brand"><img src="/mark.svg" alt="">Sales</div>
        <div class="t-eyebrow">Guided tour</div>
        <div class="t-list" role="navigation" aria-label="Tour chapters">
          ${chapters.map(([label],i)=>`<button data-chapter="${i}" ${i===step?'aria-current="step"':''}><span>${formatStep(i)}</span>${label}</button>`).join('')}
        </div>
        <small>Prairie Cycle Works<br>Sample workspace</small>
      </div>
      <div class="t-body">
        <div class="t-head">
          <span class="t-count">${formatStep(step)} / ${chapters.length.toString().padStart(2,'0')}</span>
          <progress max="${chapters.length}" value="${step+1}" aria-label="Tour progress"></progress>
          <button data-exit class="t-exit" aria-label="Exit tour">Exit ${icon('close')}</button>
          ${picker}
        </div>
        <div class="t-scroll">
          <div class="t-eyebrow">${section}</div>
          <h1 id="tour-heading" tabindex="-1">${heading}</h1>
          <div class="t-content">${views[step]()}</div>
        </div>
        <div class="t-foot">
          <button data-back ${!step?'disabled':''}>Back</button>
          ${picker}
          <button data-next class="button primary">${next} ${icon('arrow')}</button>
        </div>
      </div>`;
    if(step===2){
      dialog.querySelector(`input[value="${measure}"]`).checked=true;
      if(day!==undefined) dialog.querySelector(`[data-day="${day}"]`)?.click();
    }
    if(!dialog.open) dialog.showModal();
    dialog.querySelector('#tour-heading').focus({preventScroll:true});
  }

  function leave(action){
    destination=action;
    dialog.close();
  }
  function move(index){
    if(index>last) return leave('insights');
    step=Math.max(0,index);
    show();
  }
  dialog.addEventListener('close',()=>{
    dialog.remove();
    const resume=step===last&&destination==='insights'?0:step;
    saved=resume?{booking,partner,afterReturn,answers,day,measure}:{};
    onExit(resume,destination);
  },{once:true});
  dialog.addEventListener('change',event=>{
    if(event.target.matches('select')) move(Number(event.target.value));
    if(event.target.matches('[name="tour-measure"]')) measure=event.target.value;
  });
  dialog.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.target.matches('select,input'))return;
    if(['ArrowLeft','ArrowRight'].includes(event.key)){
      event.preventDefault();
      move(step+(event.key==='ArrowRight'?1:-1));
    }
  });
  dialog.addEventListener('click',event=>{
    event.stopPropagation();
    const btn=event.target.closest('button');
    if(!btn)return;
    const d=btn.dataset;
    if('exit' in d)return leave();
    if('visit' in d)return leave(d.visit);
    if('next' in d)return move(step+1);
    if('back' in d)return move(step-1);
    if('chapter' in d)return move(Number(d.chapter));
    if('reset' in d){
      answers.clear();
      day=undefined;
      measure='value';
      booking=partner=0;
      afterReturn=true;
      return move(0);
    }
    if('day' in d){
      for(const bar of dialog.querySelectorAll('[data-day]'))bar.setAttribute('aria-pressed',String(bar===btn));
      day=Number(d.day);
      const rows=model.schedule[day].rows;
      dialog.querySelector('.t-day').innerHTML=rows.map(o=>`<div class="between wrap"><b>${esc(o.customer)} · ${esc(o.id)}</b><strong>${money(o.total)}</strong></div>`).join('')+
        (rows.includes(order)?jump(order.id,'Open Flint Hills in Sales'):'<small>Try the day named above to find Flint Hills.</small>');
      return;
    }
    // Replace only the interactive example. Keep the scroll position and keyboard focus.
    let key;
    if('answer' in d){answers.set(step,Number(d.answer));key='answer';}
    if('book' in d){booking=(booking+1)%3;key='book';}
    if('partner' in d){partner=Number(d.partner);key='partner';}
    if('return' in d){afterReturn=!!Number(d.return);key='return';}
    if(!key)return;
    dialog.querySelector('.t-content').innerHTML=views[step]();
    dialog.querySelector(`[data-${key}="${d[key]}"]`).focus({preventScroll:true});
    dialog.querySelector('.t-feedback,.t-partner,.t-response,.t-switch + div')?.scrollIntoView({block:'nearest'});
  });
  show();
}
