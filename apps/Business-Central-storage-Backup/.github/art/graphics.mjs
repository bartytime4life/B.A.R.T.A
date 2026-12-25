// Draw the diagrams and the chart used in the guides and the wiki.
//   node .github/art/graphics.mjs [name ...]     (needs Playwright with Chromium)
import {card,draw,head,steps} from './kit.mjs';

// The fictional order from docs/tour.md.
function morning() {
  const x=hour=>70+(hour-8.5)*430,y=wheels=>290-wheels*9;
  const time=(h,t)=>`<text x="${x(h)}" y="322" text-anchor="middle" font-size="15" fill="#506674">${t}</text>`;
  return `<svg width="1058" height="340" viewBox="0 0 1058 340">
  ${[0,12,24].map(v=>`<path d="M70 ${y(v)}H1010" stroke="#dde5e8"/><text x="56" y="${y(v)+5}" text-anchor="end" font-size="15" fill="#506674">${v}</text>`).join('')}
  <path d="M${x(9)} 34V290" stroke="#8a5a00" stroke-width="1.5" stroke-dasharray="3 5"/>
  <path d="M70 ${y(24)}H${x(9.7)}V${y(12)}H1010" fill="none" stroke="#006c65" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="${x(9)}" cy="${y(24)}" r="9" fill="#ffb84d" stroke="#fff" stroke-width="2.5"/>
  <text x="${x(9)+14}" y="46" font-size="17" font-weight="700" fill="#172b37">9:00 backup keeps 24</text>
  <text x="${x(9.7)+16}" y="${y(18)+5}" font-size="17" font-weight="700" fill="#172b37">Someone changes it to 12</text>
  <text x="1010" y="${y(12)+28}" text-anchor="end" font-size="16" fill="#506674">The live order still says 12 after a recovery</text>
  ${time(9,'9:00')}${time(9.5,'9:30')}${time(10,'10:00')}${time(10.5,'10:30')}</svg>`;
}
const place=(app,where,cls='')=>`<div class="card ${cls}" style="padding:15px 18px"><b>${app}</b><small style="margin-top:3px">${where}</small></div>`;

await draw({
  'morning-order':head('Order #1042 · fictional','The morning copy still knows what the customer ordered','Recovery puts the old copy in a separate folder. Nobody’s work is rolled back, and a person decides which number is right.')+
    `<div class="card" style="margin-top:26px"><small style="margin-bottom:6px">Wheels on the order</small>${morning()}</div>`,
  'archive-steps':head('Every backup','A backup counts only after it has been unpacked and checked')+
    `<div class="row">${steps([['Find','Locate every installed app and its records. Stop if one it knows is missing.'],['Copy','Use SQLite’s own online copy, so the apps keep running.'],['Test','Check each database, and fingerprint every file with SHA-256.']])}</div>
    <div class="row">${[['4','Pack','Write one ZIP with the files and the list of fingerprints.'],['5','Unpack','Open that ZIP again in a scratch folder and compare everything.'],['6','Keep','Only then give it its name. Earlier ZIPs are never touched.']].map(([n,t,b])=>`<div class="card"><div class="num">${n}</div><h2>${t}</h2><p>${b}</p></div>`).join('')}</div>
    <div class="row"><div class="card warm"><h2>If any step fails</h2><p>There is no new ZIP, the panel says why, and Windows tries again twice, 15 minutes apart. Older ZIPs stay as they were.</p></div></div>`,
  'suite-map':head('The Business Suite','Thirteen business apps, and one that looks after them')+
    `<div class="row"><div class="card dark" style="display:flex;gap:34px;align-items:center"><h2 style="flex:0 0 230px;font-size:24px">Central Storage Backup</h2><p style="flex:1"><b style="color:#fff">Installs</b><br>One setup file</p><p style="flex:1"><b style="color:#fff">Backs up</b><br>9 AM, and at each app start</p><p style="flex:1"><b style="color:#fff">Updates</b><br>After a good backup</p><p style="flex:1"><b style="color:#fff">Keeps drafts</b><br>Unfinished forms</p></div></div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:16px">${[['Sales','Quotes and orders'],['Production Demand Desk','What to build, what is short'],['Purchasing Manager','Requests, orders and stock'],['Shipping &amp; Receiving','The dock'],['Accounting','Bills, invoices, the books'],['Operations','Do the records agree?'],['Workflow','Who does what next'],['Maintenance','Machines and repairs'],['Compliance &amp; Safety','Incidents and inspections'],['Continuing Education &amp; Training','Who is trained'],['Payroll','Hours, pay and approvals'],['Employee Portal','News, forms and answers'],['Product Support','Help after the sale']].map(a=>place(...a)).join('')}</div>
    <p class="note">Each app keeps its own records and works without the others.</p>`,
  'which-copy':head('Something is missing','Which copy brings it back?')+
    `<div class="row">${card('I was typing and lost it','<p>Sign in to the same app again and open <b>Drafts</b>. Unfinished forms are kept apart from backups.</p><p style="margin-top:14px"><span class="tag">Draft</span></p>')}${card('A record is wrong or gone','<p>Pick a ZIP from <b>before</b> the change. Recover it to a new folder, look up the old value and correct the live record.</p><p style="margin-top:14px"><span class="tag">Local ZIP</span></p>')}${card('The disk or PC is gone','<p>Download the newest ZIP from your sync service to a new PC. This works only if you turned on a second copy.</p><p style="margin-top:14px"><span class="tag w">Second copy</span></p>')}</div>`,
  'update-cycle':head('Automatic updates','No good backup, no update','Checks run at sign-in and every 15 minutes while you are signed in.')+
    `<div class="row">${steps([['Look','Is there a newer suite release?'],['Verify','Check the publisher and the SHA-256 fingerprint.'],['Back up','Make a full, tested backup of every app.'],['Replace','Change program files only. Records and settings stay.'],['Restart','When requests are done and open tabs are ready.']])}</div>
    <div class="row">${card('You edited a program file','<small>That app waits. Your edit is kept.</small>','tint')}${card('The backup fails','<small>No app is changed.</small>','warm')}${card('Power is lost midway','<small>The next check puts the old files back.</small>','tint')}</div>`,
  'removal':head('Removing an app','The backup notices when an app disappears')+
    `<div class="row"><div class="card warm"><h2>Delete a folder</h2><p>The backup sees lost data and fails for <b>every</b> app. Updates stop, because each one needs a good backup first.</p><p style="margin-top:14px"><span class="tag w">Don’t start here</span></p></div>${card('Retire the app','<p>Stop it and delete its shortcut. Leave its folders. Its records stay in every backup.</p><p style="margin-top:14px"><span class="tag">Recommended</span></p>')}${card('Remove it completely','<p>Back up, move its folders aside, then tell the backup that you did it on purpose.</p><p style="margin-top:14px"><span class="tag">Follow the steps</span></p>')}</div>`
});
