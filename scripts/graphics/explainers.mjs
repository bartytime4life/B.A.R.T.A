// Diagrams of how Operations and its companion apps fit together. These describe
// the software, so they carry no sample figures.
import { esc, head, icon, mark } from './cards.mjs';

const badge = (name, tone = name, size = 20) => `<span class="badge ${tone}">${icon(name, size)}</span>`;
const brand = `<span class="badge brand">${mark(21)}</span>`;
const list = items => `<ul class="ticks">${items.map(text => `<li>${icon('check', 17)}<span>${text}</span></li>`).join('')}</ul>`;

// Four apps publish, one folder carries the files, Operations compares, people act.
function howItWorks() {
  const apps = [['desk', 'Demand Desk', 'Sales and needs'], ['purchasing', 'Purchasing', 'Orders and stock'],
    ['shipping', 'Shipping', 'Dock and dispatch'], ['ledger', 'Ledger', 'Bills and payments']];
  const stage = (n, title, body, main = '') => `<div class="stage ${main}"><span class="num">${n}</span><h3>${title}</h3>${body}</div>`;
  const join = `<div class="join">${icon('arrow', 24)}</div>`;
  return { name: 'how-it-works', html: head('Four apps keep the records. Operations compares them.', 'The shared files stay on your own computer', false) +
    `<div class="flow" style="grid-template-columns:230px 34px 192px 34px 216px 34px 184px">${[
      stage(1, 'Your apps publish', `<div class="rows">${apps.map(([id, name, what]) => `<div class="app">${badge(id)}<span>${name}<small>${what}</small></span></div>`).join('')}</div>`),
      stage(2, 'One shared folder', `<p>Each app adds its own files and never touches another’s.</p><div class="files">${['site.json', 'outbox/desk', 'outbox/purchasing', 'outbox/shipping', 'outbox/ledger'].map(f => `<span class="file">${f}</span>`).join('')}</div>`),
      stage(3, 'Operations compares', list(['Checks every file, byte for byte', 'Links records by their numbers', 'Compares quantities, prices and dates', 'Says what it could not see']), 'main'),
      stage(4, 'Your team decides', list(['The most urgent items first', 'Who should look', 'What to check next', 'The records behind it']))
    ].join(join)}</div>
    <div class="return"><svg width="924" height="46" aria-hidden="true"><path d="M830 0v14a10 10 0 0 1-10 10H121a10 10 0 0 1-10-10V6m-6 7 6-7 6 7" fill="none" stroke="var(--context)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span><b>Fixes happen in the app that owns the record.</b> Operations writes nothing back to them.</span></div>` };
}

// The eight apps, what each one owns and how records travel between them.
function suiteMap() {
  const apps = [['sales', 'plain', 'Sales', 'Quotes and customer orders', 4360], ['desk', 'desk', 'Demand Desk', 'Sales plan, material needs, finished goods', 4387],
    ['purchasing', 'purchasing', 'Purchasing', 'Requests, orders, receipts, purchased stock', 4320], ['shipping', 'shipping', 'Shipping &amp; Receiving', 'Arrivals and shipments', 4340],
    ['ledger', 'ledger', 'Ledger', 'Bills, payments and the books', 8766]];
  const w = 168, step = 189, line = 'fill="none" stroke="var(--context)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  const both = x => `<path d="M${x} 186v36m-6-30 6-6 6 6m-12 24 6 6 6-6"/>`;
  return { name: 'suite-map', html: head('One order, followed through the whole suite', 'Each app owns its records. Copies travel through one shared folder.', false) +
    `<div class="map"><svg width="924" height="596" aria-hidden="true"><g ${line}>
      <path d="M170 60h17m-6-6 6 6-6 6"/>${[1, 2, 3, 4].map(i => both(i * step + w / 2)).join('')}
      <path d="M372 316v36m-6-6 6 6 6-6"/><path d="M556 416h53m-6-6 6 6-6 6"/>
      <path d="M187 416H94a10 10 0 0 1-10-10V190m-6 7 6-7 6 7"/></g></svg>
    ${apps.map(([id, tone, name, owns, port], i) => `<div class="node" style="left:${i * step}px;top:0;width:${w}px;height:178px">${badge(id, tone)}<b>${name}</b><p>${owns}</p><span class="port">:${port}</span></div>`).join('')}
    <div class="node wide" style="left:189px;top:230px;width:735px;height:78px">${badge('folder', 'plain')}<span><b>One shared folder on your PC</b><p>Each app adds its own files. None opens another app’s database.</p></span></div>
    <p class="hop" style="left:96px;top:270px;width:84px">Saved daily summary</p>
    <div class="node wide main" style="left:189px;top:360px;width:365px;height:112px">${brand}<span><b>Operations</b><p>Reads all four, compares them and lists what disagrees</p><span class="port">:4350</span></span></div>
    <div class="node wide" style="left:611px;top:360px;width:313px;height:112px">${badge('workflow', 'plain')}<span><b>Workflow</b><p>Turns each finding into a task for someone</p><span class="port">:4370</span></span></div>
    <div class="node wide" style="left:0;top:508px;width:924px;height:78px">${badge('backup', 'plain')}<span><b>Central Storage Backup</b><p>Installs, updates and backs up every app above, on your own PC</p></span></div></div>` };
}

// Every gate a published file passes before one number from it is used.
function feedCheck() {
  const gates = [['The right site', 'Site, currency and format version match'], ['Nothing missing', 'Every listed file is there, and no extras'],
    ['No gaps', 'File numbers run 1, 2, 3 without a skip'], ['Same size', 'The byte count matches the list'],
    ['Same contents', 'The SHA-256 fingerprint matches'], ['Every row', 'The row count matches and each row can be read'],
    ['History in order', 'Each record’s revisions run without a gap'], ['Sensible values', 'IDs, dates, amounts and statuses are valid']];
  return { name: 'feed-check', html: head('Eight checks before a number is believed', 'Every refresh repeats them for each app, from the first file to the last', false) +
    `<div class="gates">${gates.map(([title, text], i) => `<div class="gate"><span class="num">${i + 1}</span><b>${title}</b><p>${text}</p></div>`).join('')}</div>
    <div class="outcomes"><div class="yes"><span class="tag good">${icon('check', 15)}Verified</span><p>All eight pass. The app’s records join the review.</p></div>
      <div class="no"><span class="tag bad">${icon('x', 15)}Rejected</span><p>One fails. Nothing from that app is used, you see why, and the other apps still work.</p></div></div>` };
}

// What setup puts on a PC, sorted by who still needs it if Operations goes.
function installMap() {
  const groups = [
    ['file', 'none', 'Only for Operations', [['Program folder', '…\\Business Suite\\Operations'], ['Start menu shortcut', 'Start > Business Suite'],
      ['Which site to read', 'OPERATIONS_DATA_ROOT'], ['Saved filters', 'Browser data, 127.0.0.1:4350']]],
    ['layers', 'warn', 'Shared by all the apps', [['Backup app', '…\\Central-storage-backup'], ['Daily backup task', 'Central Storage Backup'],
      ['Update task', 'Business Suite Updates'], ['Private Node.js and Python', 'Under %LOCALAPPDATA%']]],
    ['lock', 'good', 'Your business records', [['Shared site folder', 'site.json, outbox, reconcile'], ['Each app’s database', 'Often inside its app folder'],
      ['Sales and Workflow data', '…\\.barta-sales, …\\.workflow'], ['Backups', '…\\Central Storage Backups']]]
  ];
  return { name: 'install-map', html: head('What setup puts on your PC, and what it’s for', 'Setup works in your own Windows account and needs no administrator', false) +
    `<div class="places">${groups.map(([sign, tone, title, items]) => `<div class="place"><h3><span class="dot ${tone}">${icon(sign, 16)}</span>${title}</h3>${
      items.map(([name, where]) => `<div><b>${name}</b><span class="where">${esc(where)}</span></div>`).join('')}</div>`).join('')}</div>` };
}

// How to remove Operations depends on what stays behind.
function uninstallPaths() {
  const ways = [
    ['play', 'You only opened the sample', ['Close its window', 'Delete the folder you extracted', 'Delete the private Node.js, if one was downloaded'], 'The sample saves nothing.'],
    ['layers', 'The other apps are staying', ['Stop Operations', 'Delete its Start menu shortcut', 'Leave its folder where it is'], 'If the folder disappears, backups and updates stop for every app.'],
    ['bin', 'Everything is going', ['Make a backup and test it', 'Stop every app and remove the two Windows tasks', 'Move each app’s data out, then delete the folders'], 'Some apps keep their records inside the program folder.']
  ];
  return { name: 'uninstall-paths', html: head('Removing Operations takes no records with it', 'It keeps none of its own. Pick the column that fits your PC.', false) +
    `<div class="paths">${ways.map(([sign, title, steps, note], i) => `<div class="path ${i === 1 ? 'main' : ''}"><h3><span class="badge brand">${icon(sign, 18)}</span>${title}</h3>
      <ol>${steps.map((step, n) => `<li><span class="num">${n + 1}</span>${step}</li>`).join('')}</ol><p>${note}</p></div>`).join('')}</div>` };
}

// One pass of the update task, and what stops it.
function updateCycle() {
  const steps = [['search', 'Look', 'Checks for a new release at sign-in and every 15 minutes'], ['lock', 'Verify', 'Confirms the publisher, version list and SHA-256 fingerprint'],
    ['backup', 'Back up', 'Saves and tests a full backup of every app'], ['copy', 'Replace', 'Swaps program files only, never your data or settings'],
    ['power', 'Restart', 'Waits for idle pages, then reloads the app']];
  const stops = [['Backup fails', 'Nothing is changed'], ['You edited a program file', 'That app waits, your edit stays'], ['Power is lost midway', 'The old files are put back']];
  return { name: 'update-cycle', html: head('Updates arrive on their own, after a backup', 'One Windows task looks after all the suite apps', false) +
    `<div class="cycle">${steps.map(([sign, title, text]) => `<div><span class="badge brand">${icon(sign, 20)}</span><b>${title}</b><p>${text}</p></div>`).join('')}</div>
    <div class="stops">${stops.map(([when, then]) => `<div><b>${when}</b><span>${icon('arrow', 17)}${then}</span></div>`).join('')}</div>` };
}

// From an empty folder to four verified feeds.
function connectSteps() {
  const apps = [['desk', 'Demand Desk'], ['purchasing', 'Purchasing'], ['shipping', 'Shipping'], ['ledger', 'Ledger']];
  const rows = sign => `<div class="rows">${apps.map(([id, name]) => `<div class="app">${sign(id)}<span>${name}</span></div>`).join('')}</div>`;
  const stage = (n, title, text, body, main = '') => `<div class="stage ${main}"><span class="num">${n}</span><h3>${title}</h3><p>${text}</p>${body}</div>`;
  const join = `<div class="join">${icon('arrow', 24)}</div>`;
  return { name: 'connect-steps', html: head('Four steps from sample data to your own', 'Do them once. From then on, the apps share new records by themselves.', false) +
    `<div class="flow" style="grid-template-columns:206px 26px 214px 26px 222px 26px 204px">${[
      stage(1, 'Prepare the folder', 'One folder on this PC, with a short file that names your business.',
        '<div class="tree"><span>C:\\SiteData</span><i>site.json<small>you write this</small></i><i>outbox<small>the apps fill this</small></i></div>'),
      stage(2, 'Point each app at it', 'Give all of them the same path and turn on sharing.', rows(id => badge(id))),
      stage(3, 'Tell Operations', 'Save the path in a small file beside the program. A setting works too.',
        '<div class="page"><span>operations-root.txt</span><b>C:\\SiteData</b></div>'),
      stage(4, 'Check it', 'Each app reads Verified, and its latest record is there.', rows(() => `<span class="badge pass">${icon('check', 18)}</span>`), 'main')
    ].join(join)}</div>` };
}

// The daily archive, how it is proven and where it ends up.
function backupPath() {
  const parts = [['layers', 'The installed apps', 'with any data inside them'], ['folder', 'The shared folder', 'once a setting names it'],
    ['sales', 'Sales and Workflow', 'kept in folders of their own'], ['file', 'Unsaved drafts', 'what people were typing']];
  return { name: 'backup-path', html: head('A backup counts only after it is tested', 'Central Storage Backup makes one every day at 9 AM, and when an app starts', false) +
    `<div class="flow" style="grid-template-columns:292px 40px 254px 40px 298px">
      <div class="stage"><h3>What goes in</h3><div class="rows airy">${parts.map(([sign, name, what]) => `<div class="app">${badge(sign, 'plain', 18)}<span>${name}<small>${what}</small></span></div>`).join('')}</div></div>
      <div class="join">${icon('arrow', 26)}</div>
      <div class="stage main"><h3>One archive, tested</h3>${list(['Copies everything into one ZIP', 'Unpacks it again', 'Compares every file', 'Tests every database'])}<p class="end">If a step fails, the earlier archives stay.</p></div>
      <div class="join">${icon('arrow', 26)}</div>
      <div class="kept"><div><span class="tag good">${icon('check', 15)}From the start</span><b>On this PC</b><p>Protects against a mistake or a damaged file</p></div>
        <div class="choice"><span class="tag warn">You turn it on</span><b>In a second place</b><p>Dropbox, Google Drive, OneDrive or another disk. Protects against a lost PC</p></div></div>
    </div>` };
}

// What stays inside the computer, and the few things that leave when someone chooses.
function dataBoundary() {
  const stops = [['layers', 'Your apps', 'Each keeps its own database'], ['folder', 'Shared folder', 'Copies of their records'],
    ['', 'Operations', 'Reads the copies. Changes nothing'], ['window', 'Your browser', 'Only on this PC']];
  const out = [['download', 'A review you export', 'Yours to keep or send'], ['backup', 'Cloud copies of backups', 'Off until you turn them on'],
    ['file', 'Drafts in Google Drive', 'Off until you connect it']];
  return { name: 'data-boundary', html: head('Your records stay on your PC', 'Operations has no account, no telemetry and no internet connection of its own', false) +
    `<div class="inside"><span class="label">${icon('lock', 17)}Your PC</span><div>${stops.map(([sign, name, text]) => `<div class="stop${sign ? '' : ' main'}">${sign ? badge(sign, 'plain') : brand}<b>${name}</b><p>${text}</p></div>`).join(icon('arrow', 24))}</div></div>
    <p class="gate-note">Leaves only when you choose</p>
    <div class="leaves">${out.map(([sign, name, text]) => `<div>${badge(sign, 'plain', 18)}<span><b>${name}</b><small>${text}</small></span></div>`).join('')}</div>` };
}

// Automated tests at each merged version. Counts come from the commits named in docs/history.md.
export const milestones = [['First version', 49], ['Cancelled shipments', 55], ['Returns', 65], ['Sales order trace', 72],
  ['Vendor returns and pickup', 80], ['Payments', 83], ['Voids and corrections', 90], ['Per-site drafts', 92], ['Field guide', 93],
  ['Guides and in-app help', 104]];
function tests() {
  const max = milestones.at(-1)[1], left = 232, scale = n => n / max * 620, row = 38;
  return { name: 'tests-over-time', html: head(`From ${milestones[0][1]} automated tests to ${max}, one feature at a time`, 'Passing tests in the repository after each change', false) +
    `<svg width="924" height="${milestones.length * row}" role="img">${milestones.map(([name, n], i) => { const y = i * row + 8, last = i === milestones.length - 1;
      return `<text x="0" y="${y + 17}" font-size="17"${last ? ' font-weight="650"' : ' class="muted"'}>${name}</text>
      <path d="M${left} ${y}h${scale(n) - 5}a5 5 0 0 1 5 5v12a5 5 0 0 1-5 5h-${scale(n) - 5}z" fill="var(--${last ? 'desk' : 'context'})"/>
      <text x="${left + scale(n) + 12}" y="${y + 17}" font-size="18" font-weight="650">${n}</text>`; }).join('')}</svg>` };
}

export const explainers = () => [howItWorks, suiteMap, connectSteps, feedCheck, dataBoundary, installMap, updateCycle, backupPath, uninstallPaths, tests].map(card => card());
