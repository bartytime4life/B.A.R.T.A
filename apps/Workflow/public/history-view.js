import { historySample } from './history-sample.js';
import { historyAt, historyAnswer, historyComparison } from './history-model.js';
import { reliabilityPanel } from './reliability.js';

export function historyView(parent,{demo,login,site}) {
  function add(p,tag,text='',cls='') {
    const el=document.createElement(tag);el.className=cls;el.textContent=text;p.append(el);return el;
  }
  const section=(p,cls='card')=>add(p,'section','',cls);
  function button(p,label,f,cls='') {
    const b=add(p,'button',label,cls);b.type='button';b.onclick=f;return b;
  }
  function input(p,label,type='text') {
    const el=add(add(p,'label',label+' '),'input');el.type=type;el.setAttribute('aria-label',label);return el;
  }
  const root=section(parent,'hist-root');
  const status=add(root,'p');status.role='status';
  const controls=section(root,'row'),preview=section(root,'stack'),main=section(root,'stack');
  let busy=false;
  async function request(cmd) {
    if(busy) return;
    busy=root.inert=true;
    try {
      const res=await fetch('/api/history-ledger',cmd?{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...cmd,login})}:{cache:'no-store'});
      const reply=await res.json();
      if(!root.isConnected) return;
      preview.replaceChildren();
      if(!res.ok) throw Error(reply.error||'Could not load history.');
      if(cmd?.action==='preview') {
        const panel=section(preview);
        add(panel,'h3','Review before importing');
        add(panel,'p',reply.count+' candidates · '+reply.duplicates+' duplicates · '+reply.conflicts+' conflicts');
        if(reply.sample?.length) add(panel,'p','First 20 candidate IDs · '+reply.sample.join(', '));
        for(const issue of reply.issues.slice(0,20)) add(panel,'p',issue);
        if(reply.token&&reply.count&&!reply.issues.length) button(panel,'Accept reviewed import',()=>request({action:'accept',token:reply.token}));
        button(panel,'Discard preview',()=>preview.replaceChildren());
        status.textContent='Preview only. No history has changed.';
      } else {
        status.textContent=cmd?'History updated. Review the selected period.':'';
        render(reply);
      }
    } catch(e) {
      status.textContent=e.message+' Reload history before continuing.';
      main.replaceChildren();preview.replaceChildren();
    } finally {busy=root.inert=false;}
  }

  function render({events,issues=[],truncated=false}) {
    main.replaceChildren();
    const hero=section(main,'mast');
    add(hero,'small',(demo?'FICTIONAL HISTORY':'MANAGER REVIEW')+' / '+site);
    add(hero,'h3','Business Time Machine');
    add(hero,'p','Compare what was known at the close of a day with later evidence about that same day. All dates use UTC.');
    if(truncated) add(hero,'p','Partial history. Counts and comparisons cover the loaded records only.','story');
    if(!events.length) {
      add(hero,'p','No history available. Review the source preview to begin.');
      const empty=section(main);add(empty,'h3','Data Quality and Trust Center');
      for(const item of issues.slice(0,20)) add(empty,'p',item);
      return;
    }
    const day=86400000,stamp=ms=>new Date(ms).toISOString(),date=ms=>stamp(ms).slice(0,10);
    const midnight=ms=>Math.floor(ms/day)*day;
    const start=events.reduce((n,e)=>Math.min(n,midnight(Date.parse(e.effective))),Infinity);
    const end=demo?events.reduce((n,e)=>Math.max(n,Date.parse(e.recorded),Date.parse(e.effective)),0):Date.now();
    const last=midnight(end);
    let selected=last,corrected=false,query='',chosen='';
    const bar=section(hero,'row'),pick=input(bar,'History date','date');
    pick.min=date(start);pick.max=date(last);
    const then=button(bar,'As known then',()=>{corrected=false;draw();});
    const now=button(bar,'As corrected today',()=>{corrected=true;draw();});
    const slider=add(hero,'input');slider.type='range';slider.min=0;slider.max=Math.max(0,(last-start)/day);
    slider.setAttribute('aria-label','Move through history');
    const jump=section(hero,'row');
    button(jump,'Back 30 days',()=>move(selected-30*day));
    button(jump,'Forward 30 days',()=>move(selected+30*day));
    const correction=events.find(e=>e.rev>1&&midnight(Date.parse(e.effective))<midnight(Date.parse(e.recorded)));
    if(demo&&correction) button(jump,'First correction',()=>{
      corrected=false;query=chosen=correction.id;move(Date.parse(correction.effective));
    });
    button(jump,'Latest',()=>{query=chosen='';move(last);});
    const line=add(hero,'p','','story');line.role='status';
    function move(ms) {
      if(Number.isFinite(ms)) selected=Math.min(last,Math.max(start,midnight(ms)));
      draw();
    }
    pick.onchange=()=>move(pick.valueAsNumber);
    slider.oninput=()=>move(start+slider.valueAsNumber*day);
    const content=section(main,'stack');
    function draw() {
      pick.value=date(selected);slider.value=(selected-start)/day;
      slider.setAttribute('aria-valuetext',date(selected));
      then.setAttribute('aria-pressed',String(!corrected));now.setAttribute('aria-pressed',String(corrected));
      content.replaceChildren();
      const at=stamp(Math.min(end,selected+day-1)),cutoff=corrected?stamp(end):at;
      const current=historyAt(events,at,cutoff);
      const {rows,forecasts}=current;
      const problems=[...new Set([...issues,...current.issues])];
      const byID=new Map(rows.map(r=>[r.id,r]));
      const sites=new Map(),linked=new Map();
      for(const row of rows) {
        const key=row.facility||'Unassigned';
        if(!sites.has(key)) sites.set(key,[]);
        sites.get(key).push(row);
        for(const id of row.refs) {
          if(!linked.has(id)) linked.set(id,[]);
          linked.get(id).push(row.id);
        }
      }
      line.textContent='Effective through '+date(selected)+' · evidence recorded through '+date(Date.parse(cutoff));
      const totals=section(content,'metrics');
      for(const [name,n] of [['Quality findings',problems.length],['Visible records',rows.length],['Facilities',sites.size],['Order forecasts',forecasts.length]]) {
        const tile=section(totals);add(tile,'small',name);add(tile,'b',n);
      }
      const trust=section(content);
      add(trust,'h3','Data Quality and Trust Center');
      add(trust,'p','Loaded coverage starts '+date(start)+'. Counts describe the selected records. Missing observations remain unknown.');
      if(!problems.length) add(trust,'p','No reported findings in this selection. Verify source coverage separately.');
      for(const problem of problems.slice(0,12)) add(trust,'p',problem,'hist-warning');
      if(problems.length>12) add(trust,'p','Showing the first 12 findings.');
      const sources=new Map();
      for(const row of rows) {
        const prev=sources.get(row.source);
        if(!prev||row.recorded>prev) sources.set(row.source,row.recorded);
      }
      const coverage=add(trust,'details');
      add(coverage,'summary','Latest visible evidence by source');
      for(const [source,last] of sources) add(coverage,'p',source+' · '+last);
      const grid=section(content,'grid');
      for(const [site,list] of sites) {
        const box=section(grid);
        add(box,'small',site+' / '+list.length+' records');
        const results=list.filter(r=>r.kind==='outcome'&&Number.isSafeInteger(r.actual));
        const late=results.filter(r=>r.actual>0);
        add(box,'h3',results.length?late.length+' of '+results.length+' outcomes late':'No measured outcomes');
        if(results.length) {
          const bar=add(box,'progress');bar.max=results.length;bar.value=results.length-late.length;
          bar.setAttribute('aria-label','Outcomes without late units at '+site);
          add(box,'p',results.reduce((n,r)=>n+r.actual,0)+' delayed units');
          if(late.length>=3) add(box,'p','Review repeat delays and check whether the same constraint recurred before changing the schedule.');
          else add(box,'p','Too few late outcomes for a recurring pattern.');
        }
      }
      const review=section(content);
      add(review,'h3','Delivery trends');
      const comparison=historyComparison(rows,at);
      const periods=section(review,'split');
      comparison.periods.forEach((r,i)=>{
        const tile=section(periods);
        add(tile,'small',i?'Previous 30 days':'Latest 30 days');
        add(tile,'strong',r.n?r.late+' delayed units across '+r.n+' reports':'No reports');
      });
      add(review,'p','Reported quantities only. Check missing evidence, order volumes and partial periods before comparing.');
      if(demo&&comparison.actions.length) {
        add(review,'h4','Delayed frame purchases · linked responses to date');
        for(const a of comparison.actions) {
          const group=add(review,'details');
          add(group,'summary',a.label+' · '+a.late+' delayed units across '+a.n+' orders');
          add(group,'p',a.ids.join(' · '));
        }
        add(review,'p','Compare lead times and freight quotes before repeating an intervention. These cases have different workloads and do not prove savings.');
      }
      const lookup=section(content);
      add(lookup,'h3','Evidence explorer');
      const ask=add(lookup,'form','','row'),question=input(ask,'Ask about history');
      question.required=true;add(ask,'button','Ask history');
      question.placeholder='What changed?';
      const response=section(lookup,'row');response.role='status';
      ask.onsubmit=e=>{
        e.preventDefault();response.replaceChildren();
        const answer=historyAnswer(rows,question.value);
        add(response,'p',answer.status+' · '+answer.text);
        for(const id of answer.ids.slice(0,10)) if(byID.has(id)) button(response,id,()=>show(id));
      };
      const search=input(lookup,'Search history','search');search.value=query;
      const split=section(lookup,'split'),hits=section(split,'hist-results'),detail=section(split,'hist-detail');
      const sorted=[...rows].sort((a,b)=>b.effective.localeCompare(a.effective));
      function show(id) {
        chosen=id;detail.replaceChildren();
        const r=byID.get(id);if(!r) return;
        add(detail,'small',r.facility+' / '+r.kind+' / revision '+r.rev);
        add(detail,'h3',r.label);add(detail,'b',r.id);
        add(detail,'p','Source · '+r.source);
        add(detail,'p','Effective '+r.effective+' · recorded '+r.recorded);
        if(r.rev>1) {
          const versions=add(detail,'details');
          add(versions,'summary','Inspect revision history');
          for(const item of events.filter(e=>e.id===r.id&&e.rev<=r.rev&&Date.parse(e.recorded)<=Date.parse(cutoff)).sort((a,b)=>a.rev-b.rev))
            add(versions,'p','Revision '+item.rev+' · '+item.recorded+' · '+item.label+(item.actual==null?'':' · '+item.actual+' late'));
        }
        if(r.qty!=null) add(detail,'p','Quantity · '+r.qty);
        if(r.forecast!=null) add(detail,'p','Predicted late · '+r.forecast);
        if(r.actual!=null) add(detail,'p','Reported late · '+r.actual);
        if(r.costCents!=null) add(detail,'p','Recorded cost · USD '+(r.costCents/100).toFixed(2));
        for(const [label,ids] of [['References',r.refs],['Referenced by',linked.get(id)||[]]]) {
          if(!ids.length) continue;
          add(detail,'h4',label);
          const links=section(detail,'row');
          for(const ref of ids.slice(0,30)) {
            if(byID.has(ref)) button(links,ref,()=>show(ref));
            else add(links,'span',ref+' unavailable');
          }
          if(ids.length>30) add(detail,'p','Showing 30 of '+ids.length+' links.');
        }
        if(!demo&&r.kind==='outcome'&&selected===last) {
          const fold=add(detail,'details');add(fold,'summary','Correct a reported outcome');
          const form=add(fold,'form');
          add(form,'p','A new revision preserves the original evidence. Verify the count before recording.');
          const actual=input(form,'Delayed units','number');actual.required=true;actual.min=0;actual.step=1;
          const proof=input(form,'Correction evidence');proof.required=true;proof.maxLength=150;
          add(form,'button','Record correction');
          form.onsubmit=e=>{e.preventDefault();request({action:'correct',id:r.id,rev:r.rev,actual:actual.valueAsNumber,evidence:proof.value.trim()});};
        }
      }
      function find() {
        hits.replaceChildren();query=search.value;
        const q=query.trim().toLowerCase();
        const matches=sorted.filter(r=>[r.id,r.label,r.kind,r.source,r.facility].some(s=>String(s).toLowerCase().includes(q)));
        add(hits,'small',matches.length+' matches / first 30');
        for(const r of matches.slice(0,30)) button(hits,r.id+' · '+r.label,()=>show(r.id),'hist-record');
        show(matches.some(r=>r.id===chosen)?chosen:matches[0]?.id);
      }
      search.oninput=find;find();
      const scoring=section(content);
      add(scoring,'h3','Forecast Reliability Dashboard');
      add(scoring,'p',corrected?'Retrospective view includes later corrections. Use the original view to judge what was known.':'Evidence is limited to the selected date.');
      reliabilityPanel(scoring,forecasts);
    }
    draw();
  }
  if(demo) render({events:historySample()});
  else {
    button(controls,'Reload history',()=>request());
    button(controls,'Preview import',()=>request({action:'preview'}));
    request();
  }
}
