// Draw the diagrams and charts used in the guides and the wiki.
//   node .github/art/graphics.mjs [name ...]     (needs Playwright with Chromium)
import {shift} from '../../public/domain.js'
import {card,draw,head,steps} from './kit.mjs'
import {sample} from './story.mjs'

const store=await sample()
const {rows,today}=store.read()
const name=d=>new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const active=rows.filter(r=>r.status!=='Closed').sort((a,b)=>a.due.localeCompare(b.due))
const days=r=>(Date.parse(r.due)-Date.parse(today))/86400000
const late=active.filter(r=>r.due<today)

function queue() {
  const x=d=>470+d*25, h=active.length*42
  return `<svg width="1058" height="${h+44}" viewBox="0 0 1058 ${h+44}">
  ${[0,7,14].map(d=>`<path d="M${x(d)} 30V${h+36}" stroke="${d?'#d5dfe3':'#8398a2'}" stroke-width="${d?1:2}"/><text x="${x(d)}" y="18" text-anchor="middle" font-size="14.5" fill="#506674">${d?'in '+d+' days':'today'}</text>`).join('')}
  ${active.map((r,i)=>{
    const y=52+i*42,d=days(r),over=d<0
    return `<text x="0" y="${y+5}" font-size="16.5" font-weight="620" fill="#172b37">${r.title.replace('&','&amp;')}</text>
    <path d="M${x(0)} ${y}H${x(d)}" stroke="${over?'#b3261e':'#006c65'}" stroke-width="4"/>
    <circle cx="${x(d)}" cy="${y}" r="8" fill="${over?'#b3261e':'#006c65'}" stroke="#fff" stroke-width="2"/>
    <text x="${Math.max(x(d),x(0))+16}" y="${y+5}" font-size="15" fill="#506674">${r.owner}${over?' · overdue':''}</text>`
  }).join('')}</svg>`
}

const press=rows.find(r=>r.id==='CS-0002')
await draw({
  'due-dates':head('Sample register',`${active.length} open records, ${late.length} overdue, one name on each`,'The register sorts by due date. Overdue work stays at the top until someone closes it with a note about the evidence.')+
    `<div class="card" style="margin-top:26px">${queue()}</div><p class="note">Fictional records from the built-in sample.</p>`,
  'next-review':head(`Sample inspection ${press.id}`,'Closing one review books the next one','A progress note keeps the record open. Closing it starts the next interval from the day it was really done.')+
    `<div class="row">${steps([[`Due ${name(press.due)}`,`${press.title}, ${press.area}. Owner: ${press.owner}.`],['Progress note','The record stays open and stays overdue. The note is kept with its time.'],[`Closed ${name(today)}`,'A note says where the evidence is, such as a photo or a signed form.'],[`Next one due ${name(shift(today,press.repeat))}`,`A new record, linked to this one, ${press.repeat} days after closing.`]])}</div>`,
  'injury-check':head('Every incident asks one question first','Was anyone hurt? Your answers decide the rest','The app applies the general federal recordkeeping rule, 29 CFR 1904, to what you enter.')+
    `<div class="row">${card('Nobody was hurt','<p>The record says so and carries on as a normal incident.</p>')}${card('Work-related, new, and more than first aid','<p>The case goes on the year’s injury log and into the Form 300A totals.</p>','tint')}${card('Death, hospital stay, amputation or loss of an eye','<p>The record shows the time OSHA has to be told by.</p>','warm')}</div>
    <div class="row"><div class="card dark"><small>After you learn of a death</small><div class="big">8 hours</div><small>to report it</small></div><div class="card dark"><small>After you learn of the other three</small><div class="big">24 hours</div><small>to report it</small></div><div class="card dark"><small>After you hear of any incident</small><div class="big">7 days</div><small>to decide if it goes on the log</small></div></div>
    <p class="note">The app never contacts OSHA. States with their own programs can have other rules. Get advice when a case is unclear.</p>`,
  'how-it-works':head('How it works','One small server, one file, one computer')+
    `<div class="row"><div class="card"><h2>Your browser</h2><p>On the same computer. Other devices can’t connect.</p><p style="margin-top:12px"><span class="tag w">No sign-in</span></p></div><div class="arrow">→</div><div class="card dark"><h2>Compliance &amp; Safety</h2><p>Node.js 24 with nothing else to install. Refuses a save made from an outdated page.</p><p style="margin-top:12px"><code>127.0.0.1:4410</code></p></div><div class="arrow">→</div><div class="card"><h2>One database</h2><p>Records, injuries, training, chemicals and the activity log.</p><p style="margin-top:12px"><code>Business Suite Data\\Safety\\safety.sqlite</code></p></div></div>
    <div class="row">${card('Workflow','<small>Optional. Gets a record number, due date and urgency when you choose Send.</small>','tint')}${card('Central Storage Backup','<small>Windows. Copies the database every day at 9 AM and each time the app starts.</small>','tint')}</div>`,
  'suite-link':head('Compliance &amp; Safety and the suite','What leaves the register, and what never does')+
    `<div class="row">${card('Sent to Workflow, when you choose it',`<table><tr><td><b>Title</b></td><td>Review safety record ${press.id}</td></tr><tr><td><b>Due</b></td><td>${name(press.due)}</td></tr><tr><td><b>Urgent</b></td><td>Yes, because the priority is High</td></tr><tr><td><b>For</b></td><td>The site admin role</td></tr></table>`,'tint')}${card('Stays in the register','<table><tr><td>Names of owners and employees</td></tr><tr><td>Locations and descriptions</td></tr><tr><td>Notes and evidence</td></tr><tr><td>Injuries, training and chemicals</td></tr></table>')}</div>
    <p class="note">After that, each app keeps its own record. Closing one doesn’t close the other. Backups contain everything.</p>`,
  'removal':head('Before you uninstall','Which situation is yours?')+
    `<div class="row">${card('Only the sample','<p>Close its window and delete the folder. The sample kept nothing.</p><p style="margin-top:14px"><span class="tag">Nothing to save</span></p>')}${card('Other suite apps stay','<p>Stop the app and delete its shortcut. <b>Leave both folders where they are.</b></p><p style="margin-top:14px"><span class="tag w">Folders are watched</span></p>')}${card('Everything goes','<p>Back up and test the copy, stop every app, then remove the Windows tasks and folders.</p><p style="margin-top:14px"><span class="tag w">Save records first</span></p>')}</div>
    <div class="row"><div class="card warm"><h2>Why not just delete the folder?</h2><p>The shared backup treats a missing app as lost data. It stops for every app, and updates wait for a good backup.</p></div></div>`
})
store.close()
