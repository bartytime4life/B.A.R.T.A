const get=id=>document.getElementById(id);
function el(p,tag,text='') {const n=document.createElement(tag);n.textContent=text;p.append(n);return n;}
const form=get('params'),usd=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
for(const [name,label,value,min,max] of [['seed','Seed',73,1,999999],['orders','Orders',10000,1,10000],['sites','Facilities',3,3,10],
  ['delay','Supplier delay %',12,0,100],['outage','Outages %',4,0,100],['returns','Returns %',3,0,100],
  ['energy','Energy rise %',10,0,100],['closure','Close site · 0 off',0,0,10]]) {
  const x=el(el(form,'label',label),'input');
  Object.assign(x,{type:'number',name,defaultValue:value,min,max,required:true});
}
el(form,'button','Run scenario');
let base,scenario,timer;
function stop(){clearInterval(timer);timer=null;get('play').textContent='Replay year';}
function run(){
  stop();
  const args=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,+v]));
  base=yearModel({orders:args.orders,sites:args.sites,seed:args.seed});
  scenario=yearModel(args);draw();
}
function draw(page=0) {
  const through=+get('cut').value;get('day').textContent=through;
  const rows=scenario.records.filter(r=>r.day<through),valid=rows.filter(r=>r.actual!=null);
  const sum=f=>valid.reduce((n,r)=>n+f(r),0);
  const standard=base.records.filter(r=>r.day<through&&r.actual!=null).reduce((n,r)=>n+r.revenue-r.cost,0);
  const result=sum(r=>r.revenue-r.cost),held=rows.length-valid.length;
  const stats=get('stats');stats.replaceChildren();
  for(const [title,v] of [['Orders due',rows.length],['Held for review',held],['Late units',sum(r=>r.actual)],['Modeled result',valid.length?usd(result):'Unknown'],
    ['Unpaid',valid.length?usd(sum(r=>r.revenue-r.paid)):'Unknown'],['Revenue',valid.length?usd(sum(r=>r.revenue)):'Unknown']]){
    const tile=el(stats,'div');tile.className='tile';el(tile,'small',title);el(tile,'b',v);
  }
  const weeks=Array(53).fill(0);for(const x of valid) weeks[Math.floor(x.day/7)]+=x.actual;
  const chart=get('chart');chart.replaceChildren();
  weeks.forEach((v,i)=>{const bar=el(chart,'i');bar.style.height=100*v/Math.max(1,...weeks)+'%';bar.title='Week '+(i+1)+' · '+v;});
  get('comparison').textContent=valid.length?'Change vs standard · '+usd(result-standard)+' including coverage changes. Mean absolute error · no delay '+(sum(r=>r.actual)/valid.length).toFixed(2)+' / fictional warning '+(sum(r=>Math.abs(r.warning-r.actual))/valid.length).toFixed(2)+' late units.':'ABSTAIN · no confirmed cohort.';
  const out=get('answer');out.replaceChildren();
  const hits=rows.filter(r=>[r.actual==null,r.actual>0,true][get('filter').selectedIndex]);
  el(out,'p',hits.length+' matching orders · '+scenario.events+' full-year journal events');
  for(const r of hits.slice(page,page+8)){
    const d=el(out,'details');el(d,'summary',r.id+' · site '+r.facility+' · day '+(r.day+1)+' · '+r.hold);
    el(d,'p','Supplier '+r.vendor+' · '+r.reason+' · late '+(r.actual??'unknown')+' of '+r.qty);
    for(const ref of r.refs) el(d,'p',ref);
  }
  if(page) el(out,'button','Previous').onclick=()=>draw(page-8);
  if(page+8<hits.length) el(out,'button','Next').onclick=()=>draw(page+8);
}
form.oninput=()=>{form.elements.closure.max=form.elements.sites.value;};
form.onsubmit=e=>{e.preventDefault();run();};
get('filter').onchange=()=>draw();
get('cut').oninput=()=>{stop();draw();};
get('reset').onclick=()=>{form.reset();form.oninput();get('cut').value=365;get('filter').selectedIndex=0;run();};
get('play').onclick=()=>{
  if(timer) return stop();
  if(+get('cut').value===365) get('cut').value=1;
  get('play').textContent='Pause';draw();
  timer=setInterval(()=>{const n=Math.min(365,+get('cut').value+7);get('cut').value=n;draw();if(n===365) stop();},350);
};
form.oninput();run();

let position=0;
function showReceipt(n) {
  position=n;
  const row=replay.receipts[n],count=replay.total-row.remaining;
  get('bar').max=replay.total;get('bar').value=count;
  get('checkpoint').textContent=(row.complete?'CURRENT':row.action.toUpperCase())+' · '+count+' of '+replay.total+
    ' mirrored revisions · '+row.applied+' added · transaction '+(n+1)+' / '+replay.receipts.length;
  get('proof').textContent='Progress SHA-256 · '+row.progress;
  get('next').disabled=row.complete;
}
get('rewind').onclick=()=>showReceipt(0);
get('next').onclick=()=>showReceipt(position+1);
get('jump').onclick=()=>showReceipt(replay.receipts.length-1);
showReceipt(0);
