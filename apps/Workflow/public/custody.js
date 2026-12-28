// A record of manager attestations. No stock, equipment or financial commands.
const moveCode=x=>typeof x==='string'&&/^[A-Z0-9][A-Z0-9_.-]{0,39}$/.test(x);
function moveCheck(ok,msg='Check the current balance and requested quantity.') {if(!ok) throw Error(msg);}
const moveCount=x=>Number.isSafeInteger(x)&&x>0&&x<=100000000;
export function moveScope(d) {
  const [tag,from,to,sku,lot,unit,opening,qty,...extra]=d.source.split(' ');
  const bin=x=>x?.split('/').length===2&&x.split('/').every(moveCode);
  moveCheck(tag==='MOVE'&&!extra.length&&bin(from)&&bin(to)&&from.split('/')[0]!==to.split('/')[0]&&
    [sku,lot].every(moveCode)&&/^[A-Za-z0-9_.-]{1,30}$/.test(unit)&&[opening,qty].every(n=>moveCount(+n)&&String(+n)===n)&&+qty<=+opening,
    'Use MOVE FROM/BIN TO/BIN SKU LOT UNIT OPENING QUANTITY.');
  return {from,to,sku,lot,unit,opening:+opening,qty:+qty};
}

export const moveActions={
  reserve:['Reserve','', 'reserved'],pick:['Pick','reserved','picked'],inspect:['Inspect','picked','packed'],
  dispatch:['Dispatch','packed','transit'],receive:['Receive','transit','pending'],
  damage:['Quarantine','pending','held'],accept:['Accept','pending','accepted'],
  recover:['Pass reinspection','held','accepted'],reject:['Confirm loss','held','loss'],
  release:['Release','accepted','released'],use:['Confirm consumption','released','used'],
  cancel:['Cancel reservation','reserved','cancelled'],close:['Reconcile','', '']
};
const buckets=['reserved','picked','packed','transit','pending','held','accepted','released','used','loss','cancelled'];
export function custodyNext(prior,event,scope) {
  const {id,action,qty,at,actor,ref,cents}=event;
  moveCheck(Object.hasOwn(moveActions,action)&&moveCode(ref)&&!!actor&&Number.isSafeInteger(at)&&
    at>=(prior?.at??0)&&!prior?.closed,'Invalid action, evidence code, clock or closed transfer.');
  const r=prior?{...prior}:{id,...scope,...Object.fromEntries(buckets.map(k=>[k,0]))};
  moveCheck((!prior)===(action==='reserve')&&r.id===id,'Reserve once before moving stock.');
  const [,from,to]=moveActions[action];
  if(action==='close') {
    moveCheck(r.used+r.loss+r.cancelled===r.qty,'Resolve all outstanding quantities before reconciliation.');
    moveCheck(Number.isSafeInteger(cents)&&cents>=0&&cents<=10000000000,'Enter total incremental cost in cents.');
    r.cents=cents;r.closed=true;
  } else {
    moveCheck(moveCount(qty)&&(!from?qty===r.qty:r[from]>=qty));
    if(from) r[from]-=qty;
    r[to]+=qty;
    if(r.cancelled===r.qty) r.closed=true;
  }
  moveCheck(buckets.reduce((n,k)=>n+r[k],0)===r.qty,'Custody balance mismatch.');
  return {...r,at,version:(prior?.version??0)+1};
}

export function custodyStory() {
  const scope=moveScope({source:'MOVE EMP/A HUT/B FRAME LOT-27 EACH 16 10'});
  let prior;
  return [['reserve',10],['pick',10],['inspect',10],['dispatch',10],['receive',6],['damage',2],
    ['accept',4],['receive',4],['accept',4],['recover',1],['reject',1],['release',9],['use',9],['close',0]]
    .map(([action,qty],i)=>{
      const event={id:'MOVE-27',action,qty,at:Date.UTC(2026,11,22,8,i*15),actor:i<4?'source':'destination',
        ref:'DOC-'+(i+1),...(action==='close'?{cents:13500}:{})};
      prior=custodyNext(prior,event,scope);
      return {event,row:prior};
    });
}

export function custodyPanel(parent,data) {
  function add(p,tag,text='',cls='') {
    const n=document.createElement(tag);n.textContent=text;n.className=cls;p.append(n);return n;
  }
  function button(p,label,click) {
    const b=add(p,'button',label);b.type='button';b.onclick=click;return b;
  }
  const hero=add(parent,'section','','mast');
  add(hero,'small',data.demo?'Fictional exercise · Kansas':'Manager evidence · local register');
  add(hero,'h2','Transfer custody');
  add(hero,'p','Track one lot from reservation to consumption. Verify all movements in the source systems. This register never ships goods, releases machinery or posts costs.');
  const actions=add(parent,'div','','row'),status=add(parent,'p'),body=add(parent,'div');
  status.setAttribute('role','status');
  function display(r,events) {
    body.replaceChildren();
    const h=add(body,'section','','card');
    add(h,'small',r.id+' · '+(r.closed?'Closed':'Open')+' · revision '+r.version);
    add(h,'h3',r.from+' → '+r.to);
    add(h,'p',r.qty+' '+r.unit+' · '+r.sku+' / '+r.lot);
    const grid=add(h,'div','','metrics');
    for(const [name,n] of [['At origin',r.reserved+r.picked+r.packed+r.cancelled],['In transit',r.transit],
      ['At destination',r.pending+r.held+r.accepted+r.released],['Consumed / lost',r.used+r.loss]]) {
      const card=add(grid,'div','','card');add(card,'small',name);add(card,'b',n);
    }
    add(h,'h4',r.held+' quarantined · '+r.transit+' in transit');
    add(h,'p',r.pending+' pending inspection · '+r.accepted+' accepted · '+r.released+' released · '+r.cancelled+' cancelled');
    if(r.closed) add(h,'strong',r.used+' consumed · '+r.loss+' loss · '+r.qty+' accounted for');
    if(r.cents!=null) add(h,'p','Reported extra cost $'+(r.cents/100).toFixed(2)+
      (r.variance==null?'':' · actual minus limit $'+(r.variance/100).toFixed(2)));
    if(!data.demo&&!r.closed) {
      add(h,'p','Proposer '+r.proposer+' · Approver '+r.approver+' · Use a Purchasing TR- reference for release and a completed USE- issue for consumption.');
      form(r);
    }
    const history=add(body,'section','','card');add(history,'h3','Chain of custody · UTC');
    for(const e of [...events].reverse()) add(history,'p',new Date(e.at).toISOString().slice(0,19).replace('T',' ')+
      ' · '+moveActions[e.action][0]+' '+(e.qty??'')+' · '+e.actor+' / '+e.ref+(e.stock?' · Purchasing #'+e.stock.revision:''));
    if(r.receipt) add(history,'small','Receipt '+r.receipt);
  }
  if(data.demo) {
    const story=custodyStory();
    function show(i) {
      i=Math.max(0,Math.min(story.length-1,i));
      step=i;display(story[i].row,story.slice(0,i+1).map(x=>x.event));
      status.textContent='Step '+(i+1)+' of '+story.length+' · '+moveActions[story[i].event.action][0]+
        (i===5?' · Two damaged frames must stay out of production.':'');
    }
    let step=5;
    for(const [name,index] of [['Reserve stock',0],['Partial arrival',5],['Reconcile example',13]]) button(actions,name,()=>show(index));
    button(actions,'Previous movement',()=>show(step-1));button(actions,'Next movement',()=>show(step+1));show(step);return;
  }
  async function api(cmd) {
    const res=await fetch('/api/custody',cmd?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(cmd)}:{cache:'no-store'});
    const v=await res.json();if(!res.ok) throw Error(v.error||'Review transfer records.');return v;
  }
  function form(r) {
    const f=add(body,'form','','card');
    if(r.version) add(f,'p','Receive partial loads as they arrive. Release all accepted stock together after resolving every outstanding unit.');
    add(f,'h3',r.version?'Record evidence':'Reserve approved quantity');
    if(!r.version) add(f,'p',r.source);
    const select=add(add(f,'label','Action '),'select');
    for(const [a,[label,from]] of Object.entries(moveActions)) {
      if(!r.version?a!=='reserve':from?!r[from]:a!=='close'||r.qty!==r.used+r.loss+r.cancelled) continue;
      add(select,'option',label+(from?' · '+r[from]+' available':'')).value=a;
    }
    const quantity=add(f,'label'),amount=add(f,'input');amount.type='number';amount.step=1;
    amount.id='custody-quantity';quantity.htmlFor=amount.id;
    select.onchange=()=>{
      const close=select.value==='close';
      amount.hidden=select.value==='reserve';amount.required=!amount.hidden;amount.min=close?0:1;
      quantity.textContent=amount.hidden?'':close?' Total incremental cents ':' Quantity ';
      amount.value='';
    };select.onchange();
    const ref=add(add(f,'label',' Evidence ID '),'input');ref.required=true;ref.maxLength=40;
    const submit=add(f,'button','Record movement');
    f.onsubmit=async e=>{
      e.preventDefault();submit.disabled=true;
      try {
        const cmd={site:data.site,login:data.login,id:r.id,version:r.version??0,key:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
          action:select.value,ref:ref.value.trim()};
        if(!amount.hidden) cmd[select.value==='close'?'cents':'qty']=amount.valueAsNumber;
        await api(cmd);await load(r.id);
      } catch(err) {status.textContent=err.message+' Refresh to verify before retrying.';submit.disabled=false;}
    };
  }
  async function load(id) {
    try {
      const v=await api();
      if(v.site!==data.site||v.login!==data.login) throw Error('Session changed.');
      body.replaceChildren();actions.replaceChildren();button(actions,'Refresh transfers',()=>load(id));
      const rows=[...v.rows,...v.available];
      status.textContent=rows.length+' records · Use an approved Execution decision with source MOVE EMP/A HUT/B FRAME LOT-27 EACH 16 10 (opening 16, transfer 10).';
      if(!rows.length) return;
      const list=add(add(actions,'label','Transfer '),'select');
      for(const r of rows) add(list,'option',r.id+' · '+(r.closed?'Closed':r.version?'Open':'Approved')).value=r.id;
      list.value=rows.find(r=>r.id===id)?.id??rows[0].id;
      list.onchange=()=>{
        const r=rows.find(x=>x.id===list.value);body.replaceChildren();
        if(r.version) display(r,r.history);else form(r);
      };list.onchange();
    } catch(e) {status.textContent=e.message;}
  }
  load();
}
