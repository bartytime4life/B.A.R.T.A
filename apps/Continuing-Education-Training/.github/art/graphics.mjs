// Draw the diagrams and charts used in the guides and the wiki.
//   node .github/art/graphics.mjs [name ...]     (needs Playwright with Chromium)
import {earned,shift} from '../../public/domain.js'
import {programs,types} from '../../public/programs.js'
import {card,draw,head,steps} from './kit.mjs'
import {sample} from './story.mjs'

const store=sample()
const {people,courses,assignments,records,today}=store.read()
const year=today.slice(0,4)
const name=d=>new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:d.startsWith(year)?undefined:'numeric',timeZone:'UTC'})
const who=id=>people.find(p=>p.id===id), what=id=>courses.find(c=>c.id===id)

const next=assignments.filter(a=>a.due&&a.due<=shift(today,62))
const late=next.filter(a=>a.due<today)
function deadlines() {
  const x=d=>540+d*6.6, h=next.length*40
  return `<svg width="1058" height="${h+44}" viewBox="0 0 1058 ${h+44}">
  <rect x="${x(0)}" y="30" width="${x(30)-x(0)}" height="${h+8}" fill="#fff4de"/>
  ${[0,30,60].map(d=>`<path d="M${x(d)} 30V${h+38}" stroke="${d?'#d5dfe3':'#8398a2'}" stroke-width="${d?1:2}"/><text x="${x(d)}" y="18" text-anchor="middle" font-size="14.5" fill="#506674">${d?'in '+d+' days':'today'}</text>`).join('')}
  ${next.map((a,i)=>{
    const y=52+i*40, d=(Date.parse(a.due)-Date.parse(today))/86400000, over=d<0, color=over?'#b3261e':'#006c65'
    return `<text x="0" y="${y+5}" font-size="16.5" font-weight="620" fill="#172b37">${who(a.person).name}</text><text x="140" y="${y+5}" font-size="16.5" fill="#506674">${what(a.course).name}</text>
    <path d="M${x(0)} ${y}H${x(d)}" stroke="${color}" stroke-width="4"/><circle cx="${x(d)}" cy="${y}" r="8" fill="${color}" stroke="#fff" stroke-width="2"/>
    <text x="${over?x(d)-16:x(d)-16}" y="${y+5}" text-anchor="end" font-size="15" fill="${over?color:'#506674'}">${over?name(a.due):''}</text>
    ${over?'':`<text x="${x(d)+(d>50?-16:16)}" y="${y+(d>50?-10:5)}" text-anchor="${d>50?'end':'start'}" font-size="15" fill="#506674">${name(a.due)}</text>`}`
  }).join('')}</svg>`
}

const goals=people.filter(p=>p.goal).map(p=>({...p,hours:earned(records,p.id,year)})).sort((a,b)=>b.hours/b.goal-a.hours/a.goal)
function hours() {
  const x=h=>250+h*35, top=Math.max(...goals.map(p=>p.goal)), h=goals.length*42
  return `<svg width="1058" height="${h+44}" viewBox="0 0 1058 ${h+44}">
  ${Array.from({length:top/4+1},(_,i)=>i*4).map(v=>`<path d="M${x(v)} 30V${h+36}" stroke="${v?'#e3eaed':'#8398a2'}"/><text x="${x(v)}" y="18" text-anchor="middle" font-size="14.5" fill="#506674">${v} h</text>`).join('')}
  ${goals.map((p,i)=>{
    const y=52+i*42
    return `<text x="0" y="${y+5}" font-size="16.5" font-weight="620" fill="#172b37">${p.name}</text>
    <rect x="${x(0)}" y="${y-8}" width="${p.hours*35}" height="16" rx="4" fill="#006c65"/><path d="M${x(p.goal)} ${y-13}V${y+13}" stroke="#172b37" stroke-width="3"/>
    <text x="${x(p.hours)+10}" y="${y+5}" font-size="15" fill="#506674">${p.hours} of ${p.goal}</text>`
  }).join('')}</svg>`
}

const bases=Object.entries(Object.groupBy(programs,p=>p.basis)).map(([basis,list])=>[basis,list.length]).sort((a,b)=>b[1]-a[1])
const lift=assignments.find(a=>a.person===1&&a.course===6), truck=what(6)
await draw({
  'deadlines':head('Sample team, next 60 days',`${late.length} overdue, and ${next.filter(a=>a.due>=today&&a.due<=shift(today,30)).length} due within 30 days`,'First training and renewals are in one list. Everything in the shaded band is on Overview too.')+
    `<div class="card" style="margin-top:26px">${deadlines()}</div><p class="note">Fictional people from the built-in sample.</p>`,
  'hours':head(`Education hours in ${year}`,'Who is close to this year’s goal?','Bars are hours from passes this calendar year. The dark line is the goal you set for each person.')+
    `<div class="card" style="margin-top:26px">${hours()}</div><p class="note">Fictional people from the built-in sample.</p>`,
  'library-basis':head(`Library of ${programs.length} programs for ${types.length} types of business`,'What does each program rest on?','Every program shows its basis, so you can see which ones to check against a rule first.')+
    `<div class="card" style="margin-top:26px"><svg width="1058" height="${bases.length*50+4}">${bases.map(([basis,n],i)=>`<text x="0" y="${i*50+31}" font-size="17" font-weight="620" fill="#172b37">${basis}</text><rect x="210" y="${i*50+14}" width="${n*13}" height="24" rx="4" fill="#006c65"/><text x="${222+n*13}" y="${i*50+32}" font-size="16.5" fill="#506674">${n} programs</text>`).join('')}</svg></div><p class="note">Counted from the library in the app. A federal rule applies only where its conditions fit your business.</p>`,
  'retry-or-pass':head(`${who(1).name}, ${truck.name.toLowerCase()}`,'A retry never moves the deadline',`It was due ${name(lift.due)}. Here is what each result does if you record it on ${name(today)}.`)+
    `<div class="row">${card('Needs retry',`<table><tr><td>Hours</td><td><b>0</b></td></tr><tr><td>Deadline</td><td><b>${name(lift.due)}</b>, still overdue</td></tr><tr><td>Matrix</td><td><b>✕ Expired</b></td></tr><tr><td>Workflow task</td><td>Stays open</td></tr></table>`,'warm')}
    ${card('Passed',`<table><tr><td>Hours</td><td><b>+${truck.hours}</b></td></tr><tr><td>Deadline</td><td><b>${name(shift(today,truck.days))}</b>, ${truck.days} days after the pass</td></tr><tr><td>Matrix</td><td><b>✓ Qualified</b></td></tr><tr><td>Workflow task</td><td>Closes</td></tr></table>`,'tint')}</div>
    <p class="note">Both attempts stay in the history, with the instructor and the evidence reference.</p>`,
  'roles':head('Four kinds of account','Give people only what they need')+
    `<div class="row">${card('Viewer','<p>Reads every record, prints transcripts and saves CSV files.</p><p style="margin-top:12px"><span class="tag">Changes nothing</span></p>')}${card('Member','<p>Also adds people and courses, assigns training and records results and classes.</p><p style="margin-top:12px"><span class="tag">Daily work</span></p>','tint')}${card('Manager','<p>Also corrects and voids, sets role requirements, imports, archives and runs accounts.</p><p style="margin-top:12px"><span class="tag w">Have two of them</span></p>')}</div>
    <p class="note">A fourth kind, Learner, belongs to one person. It opens that person’s own record and nothing else.</p>`,
  'how-it-works':head('How it works','One small server and one file')+
    `<div class="row"><div class="card"><h2>Browsers</h2><p>On the same computer. Add a private HTTPS address to let the team in.</p><p style="margin-top:12px"><span class="tag">Sign-in needed</span></p></div><div class="arrow">→</div><div class="card dark"><h2>Training</h2><p>Node.js 24 with nothing else to install. Refuses a save made from an outdated page.</p><p style="margin-top:12px"><code>127.0.0.1:4400</code></p></div><div class="arrow">→</div><div class="card"><h2>One database</h2><p>People, courses, results, accounts and history.</p><p style="margin-top:12px"><code>training.sqlite</code></p></div></div>
    <div class="row">${card('Workflow','<small>Optional. Gets a task for each open course, and closes it after a pass.</small>','tint')}${card('Central Storage Backup','<small>Windows. Copies the database every day at 9 AM and each time the app starts.</small>','tint')}</div>`,
  'suite-link':head('Training and Workflow','A task opens and closes by itself')+
    `<div class="row">${steps([['Assigned','Training opens a task in Workflow for the first deadline.'],['Needs retry','The task stays open and the deadline stays where it was.'],['Passed','The task closes. The hours and the new date are in Training.'],['30 days before renewal','A new task opens for the next round.']])}</div>
    <div class="row">${card('Sent to Workflow','<p>Learner number, assignment number, course title, due date and urgency.</p>','tint')}${card('Stays in Training','<p>Names, hours, instructors, evidence references and accounts.</p>')}</div>`,
  'removal':head('Before you uninstall','Which situation is yours?')+
    `<div class="row">${card('Only the sample','<p>Close its window and delete the folder. The sample kept nothing.</p><p style="margin-top:14px"><span class="tag">Nothing to save</span></p>')}${card('Other suite apps stay','<p>Stop the app and delete its shortcut. <b>Leave both folders where they are.</b></p><p style="margin-top:14px"><span class="tag w">Folders are watched</span></p>')}${card('Everything goes','<p>Back up and test the copy, stop every app, then remove the Windows tasks and folders.</p><p style="margin-top:14px"><span class="tag w">Save records first</span></p>')}</div>
    <div class="row"><div class="card warm"><h2>Why not just delete the folder?</h2><p>The shared backup treats a missing app as lost data. It stops for every app, and updates wait for a good backup.</p></div></div>`
})
store.close()
