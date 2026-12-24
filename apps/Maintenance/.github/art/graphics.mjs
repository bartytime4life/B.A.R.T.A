// Draw the diagrams and charts used in the guides and the wiki.
//   node .github/art/graphics.mjs [name ...]     (needs Playwright with Chromium)
import {forecast} from '../../model.mjs';
import {routes} from '../../bridge.mjs';
import {card,draw,head,steps} from './kit.mjs';
import {play} from './story.mjs';

const usd=n=>'$'+(n/100).toFixed(2);
const {s,done}=play();
const press=done[0];
const total=done.reduce((n,j)=>n+j.total,0);

function costs() {
  const scale=700/Math.max(...done.map(j=>j.total));
  const bars=done.map((j,i)=>{
    const y=56+i*104,w=j.labor*scale,p=j.parts*scale;
    return `<text x="0" y="${y+20}" font-size="17" font-weight="650" fill="#172b37">${j.name}</text><text x="0" y="${y+42}" font-size="14.5" fill="#506674">${j.id} · ${j.minutes} min down</text>
    <rect x="220" y="${y}" width="${w}" height="46" fill="#006c65"/><path d="M${222+w} ${y}h${p-6}a4 4 0 0 1 4 4v38a4 4 0 0 1-4 4h-${p-6}z" fill="#d98a00"/>
    <text x="234" y="${y+29}" font-size="16" font-weight="650" fill="#fff">${usd(j.labor)}</text>
    <text x="${222+w+p/2}" y="${y+29}" text-anchor="middle" font-size="15" font-weight="650" fill="#172b37">${usd(j.parts)}</text>
    <text x="${222+w+p+14}" y="${y+29}" font-size="19" font-weight="700" fill="#172b37">${usd(j.total)}</text>`;
  }).join('');
  return `<svg width="1058" height="250" viewBox="0 0 1058 250"><g font-size="15" fill="#506674"><rect x="220" y="6" width="14" height="14" rx="3" fill="#006c65"/><text x="242" y="18">Labor</text><rect x="306" y="6" width="14" height="14" rx="3" fill="#d98a00"/><text x="328" y="18">Parts</text></g>${bars}<path d="M220 44V244" stroke="#9fb2ba"/></svg>`;
}

function trend() {
  const a=s.assets.find(x=>x.id==='CV-02'),due=forecast(a),r=a.readings.slice(-3);
  const at=d=>(Date.parse(d)-Date.parse(r[0].day))/86400000;
  const x=d=>90+d*205,y=v=>330-v*27,last=r.at(-1),end=at(due);
  const slope=(last.value-r[0].value)/(at(last.day)-at(r[0].day));
  const label=d=>new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
  const grid=[0,5,10].map(v=>`<path d="M90 ${y(v)}H1000" stroke="${v===a.limit?'#b3261e':'#dde5e8'}" stroke-width="${v===a.limit?2:1}"/><text x="76" y="${y(v)+5}" text-anchor="end" font-size="15" fill="#506674">${v}</text>`).join('');
  return `<svg width="1058" height="380" viewBox="0 0 1058 380">${grid}
  <text x="100" y="${y(a.limit)-10}" font-size="15.5" font-weight="650" fill="#172b37">Site limit, ${a.limit} mm/s</text>
  <path d="M${x(at(last.day))} ${y(last.value)}L${x(end)} ${y(last.value+slope*(end-at(last.day)))}" stroke="#006c65" stroke-width="2.5" stroke-dasharray="7 7"/>
  <polyline points="${r.map(p=>x(at(p.day))+','+y(p.value)).join(' ')}" fill="none" stroke="#006c65" stroke-width="3"/>
  ${r.map(p=>`<circle cx="${x(at(p.day))}" cy="${y(p.value)}" r="7" fill="#006c65" stroke="#fff" stroke-width="2"/><text x="${x(at(p.day))+14}" y="${y(p.value)+22}" font-size="17" font-weight="700" fill="#172b37">${p.value}</text>`).join('')}
  <path d="M${x(end)} 22V330" stroke="#8a5a00" stroke-width="1.5" stroke-dasharray="3 5"/>
  <text x="${x(end)+12}" y="250" font-size="17" font-weight="700" fill="#172b37">Review due</text><text x="${x(end)+12}" y="272" font-size="15" fill="#506674">${label(due)}</text>
  ${Array.from({length:end+1},(_,d)=>`<text x="${x(d)}" y="358" text-anchor="middle" font-size="15" fill="#506674">${label(new Date(Date.parse(r[0].day)+d*86400000))}</text>`).join('')}</svg>`;
}

const names={purchasing:['Purchasing Manager','Parts and sourcing'],shipping:['Shipping &amp; Receiving','Arrival or shortage'],desk:['Production Demand Desk','Downtime and schedules'],sales:['Sales','Order commitments'],ledger:['Accounting','Labor and material costs'],operations:['Operations','Exceptions']};
const duty=k=>routes[k].replaceAll('_',' ');

await draw({
  'repair-cost':head('Sample plant',`Two repairs, ${usd(total)}, and the reason for every dollar`,'Each part leaves the shelf at its recorded price. Add labor and downtime, and the order carries its own cost.')+
    `<div class="card" style="margin-top:26px">${costs()}</div><p class="note">Fictional records, calculated by the app’s own code. The labor amounts were typed in for this example.</p>`,
  'vibration-trend':head('Sample plant · Transfer conveyor CV-02','Three rising readings become a work order','The app extends the line from the first to the last of three rising readings and opens a review once the estimate is a week or less from your limit.')+
    `<div class="card" style="margin-top:26px"><small style="margin-bottom:8px">Vibration, mm/s</small>${trend()}</div><p class="note">Fictional readings. This is a straight-line estimate, not a failure prediction. A qualified person sets the limit and decides what to do.</p>`,
  'work-order-life':head('One work order, start to finish',"From “something’s wrong” to a cost you can explain")+
    `<div class="row">${steps([['Raised','By hand, by a service date within 7 days, or by a rising vibration trend.'],['Assigned','A technician, a priority and a due date. Urgent work goes to the top.'],['Worked','Issue parts from stock. Save minutes and labor while you wait.'],['Closed','Repair notes are required. The next service date moves forward.']])}</div>
    <div class="row"><div class="card dark"><small>Sample order ${press.id}, closed</small><div class="big">${usd(press.total)}</div><small>${usd(press.parts)} parts + ${usd(press.labor)} labor</small></div><div class="card dark"><small>Hydraulic press was down</small><div class="big">${press.minutes} min</div><small>Added to the plant total</small></div><div class="card dark"><small>Bearings left on the shelf</small><div class="big">${s.parts.find(p=>p.id==='BR-6205').qty} of 4 minimum</div><small>Shown under Stock alerts</small></div></div>`,
  'how-it-works':head('How it works','One small server, one file, your own computer')+
    `<div class="row"><div class="card"><h2>Browsers</h2><p>Desktop, tablet, or a phone that scans the QR label on a machine.</p><p style="margin-top:12px"><span class="tag">8-hour sign-in</span></p></div><div class="arrow">→</div><div class="card dark"><h2>Maintenance</h2><p>Node.js 24 with nothing else to install. Checks every change, so two people can’t overwrite each other.</p><p style="margin-top:12px"><code>127.0.0.1:4388</code></p></div><div class="arrow">→</div><div class="card"><h2>One database</h2><p>Equipment, work orders, parts, history and drafts of handoffs.</p><p style="margin-top:12px"><code>.maintenance-desk\\desk.sqlite</code></p></div></div>
    <div class="row">${card('Workflow','<small>Optional. Gets a task only after you read the draft and choose Send.</small>','tint')}${card('Local AI','<small>Optional. Asks an Ollama model on the same computer. Off until you set one.</small>','tint')}${card('Central Storage Backup','<small>Windows. Copies the database every day at 9 AM and each time the app starts.</small>','tint')}</div>`,
  'suite-handoffs':head('Maintenance and the suite','A repair can touch six other teams. You choose who hears about it','Maintenance writes a draft. You read it and send it. Workflow turns it into a task for the right role.')+
    `<div class="row" style="align-items:center"><div class="card dark" style="flex:0 0 220px"><h2>Maintenance</h2><p>Owns equipment, work orders, spare parts and repair costs.</p></div><div class="arrow">→</div><div class="card tint" style="flex:0 0 230px"><h2>Workflow</h2><p>Creates one task and gives back its number. A retry never makes a second one.</p></div><div class="arrow">→</div><div class="card" style="padding:8px 14px"><table><tr><th>About</th><th>Role</th><th>To review</th></tr>${Object.keys(names).map(k=>`<tr><td><b>${names[k][0]}</b></td><td>${duty(k)}</td><td>${names[k][1]}</td></tr>`).join('')}</table></div></div>
    <p class="note">Nothing is ordered, posted, paid or rescheduled automatically. Each app keeps its own records.</p>`,
  'removal':head('Before you uninstall','Which situation is yours?')+
    `<div class="row">${card('Only the sample','<p>Close its window and delete the folder. The sample kept nothing.</p><p style="margin-top:14px"><span class="tag">Nothing to save</span></p>')}${card('Other suite apps stay','<p>Stop Maintenance and delete its shortcut. <b>Leave both folders where they are.</b></p><p style="margin-top:14px"><span class="tag w">Folders are watched</span></p>')}${card('Everything goes','<p>Back up and test the copy, stop every app, then remove the Windows tasks and folders.</p><p style="margin-top:14px"><span class="tag w">Save records first</span></p>')}</div>
    <div class="row"><div class="card warm"><h2>Why not just delete the folder?</h2><p>The shared backup treats a missing app as lost data. It stops for every app, and updates wait for a good backup.</p></div></div>`
});
