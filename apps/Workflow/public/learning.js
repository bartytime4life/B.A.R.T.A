import {backtest} from './backtest.js';
import {shadowScore} from './shortage.js';

export function learningPanel(parent,{rows,digest,checked,decisions=[]}) {
  function el(p,tag,text='',cls='') {
    const n=document.createElement(tag);n.textContent=text;n.className=cls;p.append(n);return n;
  }
  el(parent,'small','DELIVERY EVIDENCE / V1 · '+checked);
  el(parent,'h3','Learning Center');
  el(parent,'p','Delivery recorded by deadline or shipment after the due day. Uncertain orders stay out of scores. A return requires review.');
  const form=el(parent,'div','','row');
  function select(label,values) {
    const s=el(el(form,'label',label+' '),'select');
    for(const v of values) el(s,'option',v);
    s.onchange=()=>draw(0);return s;
  }
  const period=select('Due window',['All','30','90','365']);
  const facility=select('Facility',['All',...new Set(rows.map(x=>x.facility).filter(Boolean))]);
  const item=select('Product',['All',...new Set(rows.map(x=>x.item).filter(Boolean))]);
  const query=select('Ask BARTA',['What needs review?','Which orders were late?','Which warnings were false alarms?','Which delays were missed?','Show all evidence']);
  const output=el(parent,'div');output.setAttribute('aria-live','polite');
  function draw(page) {
    output.replaceChildren();
    const matched=rows.filter(x=>(!facility.selectedIndex||facility.value===x.facility)&&(!item.selectedIndex||item.value===x.item)&&
      (!period.selectedIndex||Date.parse(checked)-Date.parse(x.due)<=Number(period.value)*86400000));
    const due=matched.filter(x=>Date.parse(x.due)<=Date.parse(checked)),done=due.filter(x=>x.actual!=null);
    const stats=backtest(done),pair=shadowScore(done);
    const grid=el(output,'div','','grid');
    const tile=(title,value)=>{const c=el(grid,'div','','card');el(c,'small',title);el(c,'h3',value);};
    const num=n=>n==null?'—':n.toFixed(2);
    tile('Scored / due',done.length+' / '+due.length);
    tile('Mean absolute error · units',num(stats.mae));
    tile('Bias · positive overpredicts',num(done.length?done.reduce((s,x)=>s+x.forecast-x.actual,0)/done.length:null));
    tile('False alarms / misses',stats.fp+' / '+stats.fn);
    tile('True warning lead · hours',num(stats.leadMinutes==null?null:stats.leadMinutes/60));
    tile('MAE change · last 10 vs prior 10',num(stats.drift));
    if(pair) el(output,'p',pair.n+' matched pairs · schedule MAE '+num(pair.base)+' · supplier stress MAE '+num(pair.stress));
    if(!pair||pair.n<20) el(output,'p','Insufficient matched cases for comparison conclusions. Scores are descriptive.');
    const hits=due.filter(x=>[x.actual==null,x.actual>0,x.actual===0&&x.forecast>0,x.actual>0&&!x.forecast,true][query.selectedIndex]);
    el(output,'p',hits.length?hits.length+' orders · '+query.value:'No matching evidence in this window.');
    for(const x of hits.slice(page,page+10)) {
      const d=el(output,'details','','card');
      el(d,'summary',x.id+' · '+x.reason+' · predicted late '+x.forecast+' / observed '+(x.actual??'unknown'));
      el(d,'p',x.issued+' → due '+x.due+' · '+(x.item??'Unknown product')+' · '+x.facility);
      el(d,'p','Ordered '+x.qty+' · shipped '+(x.shipped??'unknown')+' · delivered records '+(x.delivered??'unknown')+' · returns applied '+(x.returned??'unknown'));
      for(const ref of x.refs) el(d,'p',ref);
    }
    if(page) el(output,'button','Previous orders').onclick=()=>draw(page-10);
    if(page+10<hits.length) el(output,'button','More orders').onclick=()=>draw(page+10);
  }
  draw(0);
  if(!decisions) el(parent,'p','Decision evidence unavailable. Review register integrity.');
  if(decisions?.length) {
    const group=el(parent,'details');
    el(group,'summary','Closed decisions sharing a forecast snapshot · '+decisions.length);
    el(group,'p','All snapshots · reported totals for each decision. A shared snapshot does not establish order attribution, savings or ledger costs.');
    const money=c=>Number.isSafeInteger(c)?'$'+(c/100).toFixed(2):'unknown';
    for(const d of decisions) {
      el(group,'strong',d.id+' · '+d.title);
      el(group,'p',d.owners.join(', ')+' · approved '+d.approved+' · closed '+d.closed);
      el(group,'p','Target '+d.goal+' · reported units '+(d.reported??'unknown')+' · projected '+money(d.projected)+' · reported '+money(d.cost));
      el(group,'p','Register receipt '+d.receipt).style.overflowWrap='anywhere';
    }
  }
  if(digest) el(parent,'p','Full projection SHA-256 · '+digest).style.overflowWrap='anywhere';
}
