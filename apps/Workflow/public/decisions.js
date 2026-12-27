import { compareRecovery, offers } from './recovery.js';
import { exercise, exercises } from './disruptions.js';

const money = n => n == null ? 'Unknown' : new Intl.NumberFormat('en-US', {
  style:'currency', currency:'USD', maximumFractionDigits:0
}).format(n);
function add(parent, tag, text = '', cls = '') {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.textContent = text;
  parent.append(el);
  return el;
}
function button(parent, text, click) {
  const el = add(parent,'button',text);
  el.type = 'button';
  el.onclick = click;
  return el;
}
function picker(parent, title, options, value, action) {
  const select = add(add(parent,'label',title),'select');
  for (const [id, name] of options) add(select,'option',name).value = id;
  select.value = value;
  select.onchange = () => action(select.value);
  return select;
}
function field(root, label, value, action, type = 'text') {
  const input = add(add(root,'label',label),'input');
  input.type = type;
  input.autocomplete = 'off';
  if (type === 'checkbox') {
    input.checked = value;
    input.onchange = () => action(input.checked);
  } else {
    input.inputMode = 'numeric';
    input.value = value ?? '';
    input.oninput = () => action(input.value === '' ? null : /^\d+$/.test(input.value) ? +input.value : NaN);
  }
  return input;
}

export function decisionCenter(root, source = exercise()) {
  root.className = 'decision-center';
  const memory = [];
  let scenario = structuredClone(source), key = null;
  function build() {
    const s = scenario;
    root.replaceChildren();
    const top = add(root,'div','','dc-head');
    const intro = add(top,'div');
    add(intro,'small',s.demo ? 'B.A.R.T.A.   /   FICTIONAL EXERCISE' : 'B.A.R.T.A.   /   SHIFT SNAPSHOT');
    add(intro,'h2','Decision Center');
    if (s.demo) picker(top,'Disruption',exercises.map(([name],i) => [i,name]),
      exercises.findIndex(([title]) => title === s.title), i => {
        source = exercise(+i); reset();
      });
    function reset() { scenario = structuredClone(source); key = null; build(); }
    button(top,'Reset inputs',reset);
    add(root,'p',s.story || 'From the shared shift planner. Verify equipment, stock, rates and customer dates before acting.');
    const brief = add(root,'div','','dc-brief');
    brief.setAttribute('role','status');
    const layout = add(root,'div','','dc-layout');
    const sidebar = add(layout,'div','','dc-side');
    const panel = add(layout,'div','','dc-work');
    const recalc = () => { key = null; render(); };
    function change(key, value) {
      s[key] = value;
      if (!s.demo) {
        s.checked = false;
        verify.checked = false;
      }
      recalc();
    }
    add(sidebar,'h3','Shift assumptions');
    add(sidebar,'p',s.day + ' · One station · USD');
    const times = add(sidebar,'div','','dc-pair');
    field(times,'Shift minutes',s.minutes,v => change('minutes',v));
    field(times,'Minutes lost',s.down,v => change('down',v));
    field(sidebar,'Recovery budget ($)',s.budget,v => {s.budget=v; recalc();});
    picker(sidebar,'Prioritize',[['cost','Lowest combined cost'],['service','Fewest short due lines']],s.goal,v => {s.goal=v; recalc();});
    field(sidebar,'Allow resequencing',s.reorder,v=>{s.reorder=v; recalc();},'checkbox');
    const orders = add(sidebar,'details');
    add(orders,'summary','Stock, rates and costs');
    add(orders,'small','Enter unique allocations. Zero ready means held. Costs apply once per unpacked unit due by this day.');
    for (const l of s.lines) {
      add(orders,'b',l.id + ' · ' + l.left + ' left');
      const inputs = add(orders,'div','','dc-pair');
      for (const [id,label] of [['available','Ready'],['rate','Min per unit'],['cost','Late $ per unit']]) {
        const input = field(inputs,label,l[id],v=>{l[id]=v;change('lines',s.lines);});
        input.disabled = id === 'available' && (l.hold || l.rushBlocked);
      }
      if (l.rushBlocked) add(orders,'small','Six units on quality hold. No replacement allowed.');
      if (l.hold) add(orders,'small','Hold in source plan. Recheck release there.');
    }
    add(sidebar,'h3','Recovery offers');
    add(sidebar,'small','Use distinct resources and all-in extra prices. Confirm each offer can run alongside the others. Supply must arrive before packing.');
    for (const [id,label,owner,unit] of offers) {
      const a = s[id] ??= {amount:0, price:null, confirmed:false};
      const group = add(sidebar,'div','','dc-offer');
      add(group,'b',label + ' · ' + owner);
      const inputs = add(group,'div','','dc-pair');
      const confirm = field(group,'Available together',a.confirmed,v=>{a.confirmed=v;recalc();},'checkbox');
      const edit = () => { confirm.checked = a.confirmed = false; recalc(); };
      if (id === 'rush') picker(group,'Supply for',s.lines.map(l=>[l.id,l.id]),s.target,v=>{s.target=v;edit();});
      field(inputs,'Added '+unit,a.amount,v=>{a.amount=v;edit();});
      field(inputs,'Extra USD',a.price,v=>{a.price=v;edit();});
    }
    const verify = field(sidebar,'I checked source dates, allocation and overlap',s.checked,v=>{s.checked=v;recalc();},'checkbox');
    add(sidebar,'small','Simulation only. Nothing is ordered, scheduled, sent or posted.');
    const journal = add(root,'details','','dc-journal');
    add(journal,'summary','Decision notes · this session only');
    add(journal,'p','Save an estimate, then enter the comparable actual total. Closing this view clears the history.');
    const history = add(journal,'div');
    function showMemory() {
      history.replaceChildren();
      for (const entry of memory) {
        const row = add(history,'div','','dc-entry');
        add(row,'b',entry.source.title + ' · ' + entry.name + ' · ' + money(entry.total));
        const note = add(row,'textarea');
        note.placeholder = 'Reason, owner and actual outcome';
        note.setAttribute('aria-label','Decision notes');
        note.value = entry.note;
        note.oninput = () => { entry.note = note.value; };
        const diff = add(row,'p');
        const update = v => {
          entry.actual = v;
          diff.textContent = Number.isSafeInteger(v) ? 'Actual minus estimate · ' + money(BigInt(v)-entry.total) : 'Awaiting actual total';
        };
        field(row,'Actual total USD',entry.actual,update);
        update(entry.actual);
        button(row,'Revisit assumptions',()=>{scenario=structuredClone(entry.source);key=entry.key;build();});
      }
    }
    showMemory();
    function render() {
      brief.replaceChildren();
      panel.replaceChildren();
      let report;
      try { report = compareRecovery(s); }
      catch (err) { add(brief,'b',err.message); return; }
      const {original, best, gaps, ranked, blocked} = report;
      const selected = ranked.find(p => p.key === key) || best || original;
      add(brief,'small',best ? 'FOR REVIEW   /   ' + ranked.length + ' PLANS' : 'REVIEW REQUIRED');
      add(brief,'h3',best ? best.name : 'Recommendation withheld');
      add(brief,'p',best ? (s.goal === 'cost' ? 'Lowest modeled cost' : 'Fewest short due lines') +
        ' among eligible plans. ' + best.dueShort + ' due lines still short.' : gaps.join(' · '));
      const figures = add(brief,'div','','dc-figures');
      for (const [label,value] of [['No action',original.total],['Selected plan',selected.total],['Net benefit vs no action',selected.delta]]) {
        const metric = add(figures,'div');
        add(metric,'small',label);
        add(metric,'b',money(value));
      }
      const compare = add(panel,'div','','dc-block');
      add(compare,'h3','Compare responses');
      if (!best) add(compare,'small','Provisional figures only. Do not act until the missing evidence is resolved.','dc-warn');
      add(compare,'small','Cost = extra spend + remaining shortfall. Select a plan to trace the impact.');
      const list = add(compare,'div','','dc-list');
      const plans = [original, ...ranked.filter(p => p !== original)];
      for (const p of plans) {
        const pick = button(list,'',()=>{
          key = p.key;
          render();
          const target = panel.querySelector('[aria-pressed=true]');
          target.focus({preventScroll:true});
          target.parentNode.scrollTop = target.offsetTop - target.parentNode.offsetTop;
        });
        pick.setAttribute('aria-pressed',String(p === selected));
        const title = add(pick,'span',p.name);
        add(title,'small',money(p.spend) + ' spend · ' + p.dueShort + ' due lines short' + (p.dominated ? ' · dominated' : ''));
        add(pick,'b',money(p.total));
      }
      if (report.limited) add(compare,'small','First-pick search limited to 12 eligible references plus the current and due-date queues.');
      for (const reason of blocked) add(compare,'small','Excluded · ' + reason,'dc-warn');
      if (best && best !== original) add(compare,'small','Best plan vs no action · ' + money(best.delta) + ' net benefit. Confirm every offer before committing.');
      const trace = add(panel,'div','','dc-block');
      add(trace,'h3',selected.name);
      add(trace,'p',money(selected.spend)+' extra + '+money(selected.exposure)+' shortfall = '+money(selected.total));
      for (const action of selected.actions) add(trace,'small',action.owner+' · '+action.label+' · '+action.amount+
        (action.key==='rush'?' units for '+s.target:' min')+' · '+money(action.price));
      add(trace,'h4','Station capacity');
      for (const [label,minutes] of [['Before disruption',s.minutes],['After disruption',s.minutes-s.down],['With response',selected.minutes-selected.down]]) {
        const row = add(trace,'div','','dc-time');
        add(row,'span',label);
        const bar = add(row,'progress');
        bar.max = Math.max(1,selected.minutes);
        bar.value = minutes;
        bar.setAttribute('aria-label',label);
        add(row,'b',minutes+' min');
      }
      add(trace,'small',selected.free+' minutes unallocated. Sequence below uses productive time only.');
      let elapsed = 0;
      const baseline = new Map(original.rows.map(r=>[r.id,r]));
      for (const l of selected.rows) {
        const line = add(trace,'details','','dc-line');
        const end = elapsed + l.units*l.rate;
        add(line,'summary',l.id+' · '+l.units+'/'+l.left+' packed · '+(l.short ? l.short+' short' : 'Covered'));
        add(line,'p',(end===elapsed?'No time used':'Minute '+elapsed+'–'+end)+' · '+l.label+' · Due '+(l.due||'unknown'));
        add(line,'p','Demand Desk → Shipping · '+l.left+' left. Change vs baseline · '+(l.units-baseline.get(l.id).units)+' units.');
        add(line,'p','Purchasing → Packing · '+l.materialGap+' unavailable, '+l.timeGap+' short on time. '+l.rate+' min per unit.');
        add(line,'p','Sales → Accounting · '+l.deadline+' · '+(l.exposure==null ? 'No priced impact shown' : l.short+' × '+money(l.cost)+' = '+money(l.exposure)));
        if (l.receipts) add(line,'small','Receipt coverage · '+l.receipts.done+' of '+l.receipts.total);
        if (l.refs?.length) add(line,'small','Linked records · '+l.refs.join(' · '));
        elapsed=end;
      }
      if (s.notes?.length) {
        const evidence = add(trace,'details');
        add(evidence,'summary','Maintenance evidence · confirm station overlap');
        for (const note of s.notes) add(evidence,'p',note);
      }
      add(trace,'h4','Proposed handoff');
      for (const a of selected.actions) add(trace,'p',a.owner+' · Confirm '+a.label.toLowerCase()+' and the '+money(a.price)+' quote.');
      if (selected.first !== original.first) add(trace,'p','Operations · Review the new sequence with Sales.');
      add(trace,'p',selected.dueShort ? 'Sales · Review exposed commitments with Shipping before promising dates.' :
        'Shipping · Verify pickup and transit before confirming delivery.');
      if (selected.total != null && best) button(trace,'Save scenario for comparison',()=>{
        memory.unshift({source:structuredClone(s),name:selected.name,key:selected.key,total:selected.total,note:'',actual:null});
        showMemory(); journal.open=true; journal.scrollIntoView({block:'nearest'});
      });
    }
    render();
  }
  build();
}
