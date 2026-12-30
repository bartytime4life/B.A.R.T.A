// The Switch to B.A.R.T.A guide. Files are read and checked in this page only. Each app is then opened in its own
// window, where the person signed in there reviews the lists and decides. This page can't import anything itself.
import { readFile } from './switch-files.js';
import { asOf, batches, check, compare, dateStyle, dated, kinds, match, missing, order, recognize, sayDay, stamp } from './switch-model.js';
import { systems } from './switch-systems.js';

const steps = ['Pick your software', 'Add your files', 'Match the columns', 'Preview', 'Practice', 'Import', 'Compare', 'Switch'];
const checks = ['Stock has been counted', 'Everyone who needs B.A.R.T.A can sign in', 'Your accountant has seen the comparison', 'The old system will stay open to read'];
const names = { sales: 'Sales', purchasing: 'Purchasing Manager', accounting: 'Accounting', maintenance: 'Maintenance', safety: 'Compliance & Safety' };
const holds = { sales: 'Customers, to fill in quotes', purchasing: 'Suppliers, items and stock', accounting: 'Customers, suppliers and opening balances', maintenance: 'Machines and spare parts', safety: 'Open inspections, obligations, hazards and actions' };
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const box = document.querySelector('#step');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const button = (does, label, look = '', more = '') => `<button type="button" class="button ${look}" data-do="${does}" ${more}>${label}</button>`;
const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

const state = { step: 1, far: 1, system: systems[0], files: [], answers: {}, style: null, date: null, problem: '', saved: false, ticks: {}, day: '', round: 1, without: {},
  practice: { started: false, apps: [], done: {}, said: {} }, real: { apps: [], done: {}, said: {}, undone: {} } };
const windows = new Map();
let shown = [];

const used = () => state.files.filter(f => kinds[f.kind]);
const style = () => state.style ?? dateStyle(used()).style;
const result = () => check(used(), state.answers, { style: style(), date: state.date });
const lists = () => batches(result(), state.system.name, state.date);
const given = () => { const all = lists(); return Object.keys(names).filter(app => all[app]); };
const wanted = () => given().filter(app => !state.without[app]);
function changed() { // New files or answers: what was tried before no longer counts.
  state.practice.done = {}; state.practice.said = {}; state.real.done = {}; state.real.said = {}; state.real.undone = {};
  state.far = Math.min(state.far, state.step);
  // A window that still holds the old lists can no longer report back. Opening it again hands it the new ones.
  for (const link of windows.values()) clearInterval(link.timer);
  windows.clear();
}

const views = {
  1: () => `<h2>What do you use now?</h2><p>Pick one. You can run the guide again for another.</p>
    <div class="picks">${systems.map(s => `<button type="button" data-do="system" data-id="${s.id}" aria-pressed="${s === state.system}"><strong>${esc(s.name)}</strong>${esc(s.about)}</button>`).join('')}</div>
    <h3>How to get your lists out of ${esc(state.system.name)}</h3><ol>${state.system.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    ${state.system.link ? `<p>Menus change. If yours look different, search <a href="${state.system.link}" target="_blank" rel="noreferrer">its own help</a> for “export”.</p>` : ''}
    <p><strong>Won’t come across:</strong> ${esc(state.system.not)}</p>
    <p class="notice">${state.system.tested ? esc(state.system.tested) + ' ' : `This has been tested with made-up files${state.system.id === 'sheets' ? '' : ` in ${esc(state.system.name)}’s layout`}, not yet with a real export. The practice step is there so you can see what it does with yours. `}You never give B.A.R.T.A a password for another system.</p>
    <div class="foot">${button('next', 'I have my files', 'primary')}</div>`,

  2: () => {
    const guess = dateStyle(used()), aside = state.files.filter(f => f.kind === 'private'), past = state.files.filter(f => f.kind === 'history');
    const days = [...new Set(used().map(asOf).filter(Boolean))];
    const ready = used().length && state.date && state.files.every(f => f.kind);
    return `<h2>Drop in your files</h2><p>They stay on this PC. Nothing is uploaded, and nothing is imported yet.</p>
    <div class="drop" id="drop"><input type="file" id="pick" multiple accept=".csv,.xlsx,.zip,.txt"><label for="pick"><strong>Drop CSV, Excel or ZIP files here</strong><br>or choose them from a folder</label></div>
    ${state.problem ? `<p class="alert" role="alert">${esc(state.problem)}</p>` : ''}
    ${state.files.length ? `<div class="scroll files"><table><thead><tr><th>File</th><th>Looks like</th><th class="num">Rows</th><th></th></tr></thead><tbody>${state.files.map((f, i) => `<tr><td>${esc(f.name)}${f.sheet ? `<br><span class="dim">${esc(f.sheet)}</span>` : ''}</td>
      <td>${f.kind === 'private' ? 'Set aside' : `<select data-do="kind" data-i="${i}" aria-label="What ${esc(f.name)} holds"><option value="">Choose…</option>${order.map(k => `<option value="${k}" ${k === f.kind ? 'selected' : ''}>${kinds[k].name}</option>`).join('')}<option value="history" ${f.kind === 'history' ? 'selected' : ''}>Past transactions, not used</option><option value="none" ${f.kind === 'none' ? 'selected' : ''}>Something else, leave it out</option></select>`}</td>
      <td class="num">${Math.max(0, f.rows.slice(f.head + 1).filter(r => r.some(Boolean) && !stamp(r)).length).toLocaleString('en-US')}</td><td>${button('remove', 'Remove', '', `data-i="${i}" aria-label="Remove ${esc(f.name)}"`)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${aside.length ? `<p class="notice"><strong>${esc(aside.map(f => f.name).join(', '))} ${aside.length > 1 ? 'were' : 'was'} set aside.</strong> It looks like pay, health or injury records. This guide doesn’t bring those in, and nothing from ${aside.length > 1 ? 'these files' : 'this file'} is used.</p>` : ''}
    ${past.length ? `<div class="notice"><strong>${esc(past.map(f => f.name).join(', '))} ${past.length > 1 ? 'hold' : 'holds'} past transactions, so nothing from ${past.length > 1 ? 'them' : 'it'} is used.</strong> B.A.R.T.A starts from your lists and from what each account held on one day. Keep this file with your old records, and export these instead:<ul>${state.system.steps.slice(state.system.link ? 1 : 0).map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
    ${used().length ? `<div class="fields"><label>The reports are as of the end of<input type="date" data-do="date" max="${today()}" value="${state.date ?? ''}"></label>
      <label>Dates look like<select data-do="style"><option value="MDY" ${style() === 'MDY' ? 'selected' : ''}>12/31/2026 (month first)</option><option value="DMY" ${style() === 'DMY' ? 'selected' : ''}>31/12/2026 (day first)</option></select></label></div>
      ${!guess.sure && used().some(f => dated.includes(f.kind)) ? '<p class="dim">Check the date order. These files alone don’t settle it.</p>' : ''}` : ''}
    ${days.length > 1 || days.length && state.date && days[0] !== state.date ? `<p class="alert" role="alert">Your reports say they are as of ${days.sort().map(sayDay).join(' and ')}. Every report should be for the same day, and that day should be the one above.</p>` : days.length ? '<p class="dim">The day was read from your reports.</p>' : ''}
    <div class="foot">${button('back', 'Back')}${button('next', 'Check the columns', 'primary', ready ? '' : 'disabled')}${used().length && !state.date ? '<span class="dim">Enter the day of the reports to go on.</span>' : ''}</div>`;
  },

  3: () => {
    const gaps = used().filter(f => missing(f.kind, f.map).length);
    return `<h2>Do these columns match?</h2><p>They were matched by name. Change any that are wrong. A column left on “Not used” stays behind.</p>
    ${used().map(f => { const i = state.files.indexOf(f), heads = f.rows[f.head], first = f.rows.slice(f.head + 1), wide = Math.max(...f.rows.map(r => r.length));
      const at = c => Object.keys(f.map).find(id => f.map[id].includes(c)) ?? '', lack = missing(f.kind, f.map);
      return `<h3>${esc(f.name)}${f.sheet ? ', ' + esc(f.sheet) : ''}</h3><p class="dim">${kinds[f.kind].name}</p>${lack.length ? `<p class="bad">Choose a column for: ${lack.map(esc).join(', ')}.</p>` : ''}
      <div class="scroll"><table><thead><tr><th>Column</th><th>For example</th><th>Becomes</th></tr></thead><tbody>${Array.from({ length: wide }, (_, c) => c).filter(c => heads[c] || first.some(r => r[c])).map(c =>
        `<tr><td>${esc(heads[c]) || '<span class="dim">(no heading)</span>'}</td><td>${esc((first.find(r => r[c]) ?? [])[c]).slice(0, 80)}</td><td><select data-do="column" data-i="${i}" data-c="${c}" aria-label="What ${esc(heads[c]) || 'this column'} becomes"><option value="">Not used</option>${kinds[f.kind].fields.map(x =>
          `<option value="${x.id}" ${x.id === at(c) ? 'selected' : ''}>${x.label}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`; }).join('')}
    <div class="foot">${button('back', 'Back')}${button('next', 'These are right. Preview everything', 'primary', gaps.length ? 'disabled' : '')}</div>`;
  },

  4: () => {
    const r = result(), groups = new Map();
    for (const q of r.open) groups.set(q.group, (groups.get(q.group) ?? 0) + 1);
    shown = r.open.slice(0, 25);
    const left = [r.notes.inactive && plural(r.notes.inactive, 'inactive record'), r.notes.services && plural(r.notes.services, 'service or other item without stock', 'services and other items without stock'), r.notes.incidents && plural(r.notes.incidents, 'incident', 'incidents') + ' to enter by hand in Compliance & Safety',
      r.later && plural(r.later, 'invoice or bill dated after the reports', 'invoices and bills dated after the reports')].filter(Boolean);
    return `<h2>${r.open.length ? `${plural(r.open.length, 'thing needs', 'things need')} your answer` : 'Everything is ready to practice'}</h2><p>${r.open.length ? 'Everything else is ready. ' : ''}Nothing has been imported yet.</p>
    ${shown.map((q, i) => `<div class="card"><h3>${esc(q.title)}</h3><p>${esc(q.why)}</p>${q.where ? `<p class="dim">${esc(q.where)}</p>` : ''}${q.wrong ? `<p class="bad" role="alert">${esc(q.wrong)}</p>` : ''}
      <div class="answers">${q.choices.map(c => button('answer', esc(c.label), '', `data-i="${i}" data-c="${c.id}"`)).join('')}${q.entry ? `<form data-i="${i}"><input aria-label="${esc(q.entry)}" placeholder="${esc(q.entry)}" value="${esc(q.value)}" maxlength="100"><button class="button">Use this</button></form>` : ''}</div>
      ${groups.get(q.group) > 1 && q.choices.length && !/twice|alike/.test(q.group) ? `<p class="dim">${plural(groups.get(q.group), 'like this', 'like this')}. ${q.choices.map(c => `<button type="button" class="button" data-do="all" data-i="${i}" data-c="${c.id}">${esc(({ skip: 'Leave them all out', add: 'Add them all' })[c.id] ?? c.label + ', and the same for the rest')}</button>`).join(' ')}</p>` : ''}</div>`).join('')}
    ${r.open.length > shown.length ? `<p>And ${plural(r.open.length - shown.length, 'more')}, shown as you answer these.</p>` : ''}
    <h3>What will come across</h3><div class="scroll"><table><thead><tr><th>List</th><th class="num">In your files</th><th class="num">Will come across</th></tr></thead><tbody>${order.filter(k => r.have[k] || r.lists[k].length).map(k => `<tr><td>${kinds[k].name}</td><td class="num">${r.before[k].toLocaleString('en-US')}</td><td class="num">${r.lists[k].length.toLocaleString('en-US')}</td></tr>`).join('')}</tbody></table></div>
    ${left.length ? `<p class="dim">Left behind: ${left.join(', ')}.</p>` : ''}
    ${r.answered.length ? `<details><summary>${plural(r.answered.length, 'answer')} given</summary><ul>${r.answered.map(q => `<li>${esc(q.title)}: ${esc(q.answer)}</li>`).join('')}</ul>${button('clear', 'Start the answers again')}</details>` : ''}
    <div class="foot">${button('back', 'Back')}${button('next', 'Try a practice import', 'primary', r.open.length ? 'disabled' : '')}</div>`;
  },

  5: () => `<h2>Practice first</h2><p>This opens empty practice copies of the apps. Your real records are not touched, so look around and change anything you like. The copies are gone when they stop.</p>
    ${state.practice.started ? cards('practice') : `<div class="foot">${button('practice', 'Open the practice copies', 'primary')}</div>`}
    ${state.problem ? `<p class="alert" role="alert">${esc(state.problem)}</p>` : ''}
    ${finished('practice') ? `<h3>How it came out</h3>${table(state.practice.done)}<h3>Worth checking before the real import</h3><ul><li>Open three customers you know well.</li><li>Look at one item and its stock.</li><li>Find an unpaid invoice and its due date.</li></ul>` : ''}
    <div class="foot">${button('back', 'Back')}${button('next', 'It looks right', 'primary', finished('practice') ? '' : 'disabled')}</div>`,

  6: () => `<h2>Import for real</h2><p>Make a full backup first. Open Central Storage Backup, choose <strong>Back up now</strong>, and wait for <strong>Local backup verified</strong>. Purchasing and the shared edition of Accounting also copy their own records just before they import.</p>
    <label class="tick"><input type="checkbox" data-do="saved" ${state.saved ? 'checked' : ''}><span>I made a backup today and it says it is verified, or these apps are still empty</span></label>
    ${state.saved ? cards('real') : ''}
    ${state.problem ? `<p class="alert" role="alert">${esc(state.problem)}</p>` : ''}
    <p>Each app asks you to sign in and shows what it will add. Only someone allowed to import there can go on. Undo is one step in each app until someone uses the records.</p>
    <div class="foot">${button('back', 'Back')}${button('next', 'Compare the totals', 'primary', finished('real') ? '' : 'disabled')}</div>`,

  7: () => `<h2>Does it all add up?</h2><p>The left figures come from the files of your old system. The right ones are what the apps say they hold now.</p>${table(state.real.done)}
    <p>Also hold the trial balance in Accounting beside the one from your old system. If something is wrong, go back and undo the import. Your files and answers are kept.</p>
    <div class="foot">${button('back', 'Back')}${button('save', 'Save this comparison')}${button('next', 'Run both side by side', 'primary')}</div>`,

  8: () => `<h2>Run both, then switch</h2><p>Keep working in your old system for now. It stays in charge until the day you choose.</p>
    <h3>Bring over late changes</h3><p>Export the same lists again and drop them in. New records are added. Changed details are updated, unless you changed them here too. Nothing is copied twice, and stock never moves.</p>
    <p>Opening balances and unpaid invoices come in once. To bring newer ones, undo the import in Accounting first, then import the new reports.</p>
    <div class="foot">${button('again', 'Add newer files')}</div>
    <h3>Before you switch</h3>${checks.map((c, i) => `<label class="tick"><input type="checkbox" data-do="tick" data-i="${i}" ${state.ticks[i] ? 'checked' : ''}><span>${c}</span></label>`).join('')}
    <div class="fields"><label>Switch on<input type="date" data-do="day" min="${today()}" value="${state.day}"></label></div>
    ${state.day && checks.every((_, i) => state.ticks[i]) ? `<p class="notice"><strong>You are ready for ${esc(new Date(state.day + 'T00:00:00Z').toLocaleDateString('en-US', { dateStyle: 'full', timeZone: 'UTC' }))}.</strong> From that morning, enter new work only in B.A.R.T.A. Keep your old system open to read, and don’t cancel it until your accountant agrees. Keep the files you exported in a safe folder. This page doesn’t remember the date, so write it down.</p>` : ''}
    <div class="foot">${button('back', 'Back')}</div>`,
};

const finished = where => { const apps = wanted(); return apps.length > 0 && apps.every(app => state[where].done[app]); };
function table(done) {
  const rows = compare(result(), done), differences = rows.filter(r => !r.good).length;
  const summary = !rows.length ? 'No totals to compare yet.' : differences
    ? `${plural(differences, 'difference')} to review before switching.`
    : `All ${plural(rows.length, 'comparison')} matched. Check a few records in each app.`;
  return `<p role="status">${summary}</p>
    <div class="scroll" tabindex="0" role="region" aria-label="Import comparison">
    <table aria-label="Imported records and totals"><thead><tr><th scope="col">Record</th><th scope="col" class="num">Old system</th><th scope="col" class="num">B.A.R.T.A</th><th scope="col">Result</th></tr></thead><tbody>${rows.map(r =>
    `<tr><th scope="row">${esc(r.name)}</th><td class="num">${esc(r.old)}</td><td class="num">${esc(r.now)}</td><td class="${r.good ? 'good' : 'bad'}">${esc(r.note)}</td></tr>`).join('')}</tbody></table></div>`;
}
function cards(where) {
  const side = state[where];
  return wanted().map(id => {
    const app = side.apps.find(a => a.id === id);
    const running = app?.state === 'running';
    const said = side.done[id] ? '<span class="good">Imported</span>' : side.undone?.[id] ? 'The import was undone. Your files and answers are kept.' : esc(side.said[id] ?? (running ? 'Open and ready' : app?.state === 'starting' ? 'Opening…' : app?.reason ?? (app?.state === 'absent' ? 'Not installed on this PC' : 'Closed')));
    return `<div class="card"><h3>${esc(names[id])}</h3><p>${holds[id]}</p><p role="status">${said}</p><div class="answers">
      ${running ? button('send', side.done[id] ? 'Open it again' : 'Open it and import', side.done[id] ? '' : 'primary', `data-app="${id}" data-where="${where}"`) : where === 'real' && ['stopped', 'failed'].includes(app?.state) ? button('start', `Start ${esc(names[id])}`, 'primary', `data-app="${id}"`) : ''}
      ${where === 'real' && side.done[id] ? button('undo', 'Undo this import', '', `data-app="${id}" data-where="real"`) : ''}
      ${id === 'sales' && !side.done[id] && given().length > 1 ? button('without', 'We don’t use Sales') : ''}</div></div>`;
  }).join('') + (state.without.sales && given().includes('sales') ? `<p class="dim">Sales is left out. ${button('without', 'Bring customers into Sales too')}</p>` : '');
}

function draw(focus) {
  document.querySelector('#steps').innerHTML = steps.map((name, i) => `<li><button type="button" data-step="${i + 1}" ${i + 1 > state.far ? 'disabled' : ''} ${i + 1 === state.step ? 'aria-current="step"' : ''}>${i + 1}. ${name}</button></li>`).join('');
  box.innerHTML = views[state.step]();
  if (focus) { document.querySelector('#steps [aria-current]').scrollIntoView({ block: 'nearest', inline: 'center' }); box.focus({ preventScroll: true }); scrollTo(0, 0); }
}
const go = n => { state.step = n; state.far = Math.max(state.far, n); state.problem = ''; draw(true); look(); };

async function ask(path, post) {
  const reply = await fetch(path, post ? { method: 'POST' } : { cache: 'no-store' }), answer = await reply.json();
  if (!reply.ok) throw Error(answer.error);
  return answer;
}
let looking = null;
async function look() {
  clearTimeout(looking);
  if (![5, 6].includes(state.step)) return;
  try {
    const where = state.step === 5 ? 'practice' : 'real';
    if (where === 'practice' && !state.practice.started) return;
    const apps = where === 'practice' ? await ask('/api/practice') : (await ask('/api/status')).apps;
    const before = JSON.stringify(state[where].apps.map(a => [a.id, a.state]));
    state[where].apps = apps;
    if (before !== JSON.stringify(apps.map(a => [a.id, a.state]))) draw();
  } catch { /* The next look tries again. */ }
  looking = setTimeout(look, 1500);
}

async function add(chosen) {
  state.problem = '';
  for (const file of chosen) {
    try {
      for (const found of await readFile(file.name, new Uint8Array(await file.arrayBuffer()))) {
        const { kind, head } = recognize(found);
        // A private file is only named here. Its rows are let go at once.
        const kept = kind === 'private' ? { ...found, rows: [], kind, head: 0, map: {} } : { ...found, kind, head, map: kinds[kind] ? match(kind, found.rows, head) : {} };
        // The same list again replaces the first. A different list that happens to share its name doesn't.
        const twin = state.files.findIndex(f => f.name === kept.name && f.sheet === kept.sheet && f.kind === kept.kind);
        if (twin < 0) for (let n = 2; state.files.some(f => f.name === kept.name && f.sheet === kept.sheet); n++) kept.name = `${found.name} (${n})`;
        if (twin >= 0) state.files[twin] = kept; else state.files.push(kept);
      }
      const said = state.date ? null : used().map(asOf).find(d => d && d <= today());
      if (said) state.date = said;
    } catch (error) { state.problem = [state.problem, error.message].filter(Boolean).join(' '); }
  }
  state.style = null;
  changed();
  draw();
}

// Opens an app's own window and hands it the lists. The app answers when it is signed in, and again when it is done.
function send(app, where, undo) {
  const url = state[where].apps.find(a => a.id === app)?.url;
  if (!url) return;
  const page = window.open(url, `barta-${where}-${app}`);
  if (!page) { state.problem = 'The browser blocked the new window. Allow pop-ups for this page, then try again.'; return draw(); }
  const old = windows.get(where + app);
  if (old) clearInterval(old.timer);
  const link = { page, app, where, origin: new URL(url).origin, given: null, tries: 0, undo, batch: undo ? { undo: true } : lists()[app] };
  const say = text => { if (state[where].said[app] !== text) { state[where].said[app] = text; draw(); } };
  link.say = say;
  link.timer = setInterval(() => {
    if (page.closed) { clearInterval(link.timer); if (!state[where].done[app]) say('Its window was closed before it finished.'); return; }
    page.postMessage({ barta: 'switch', hello: true }, link.origin);
    if (++link.tries === 25 && !link.given) say('Waiting. Sign in there if it asks. If you are signed in and nothing happens, this app needs the newest version.');
  }, 800);
  windows.set(where + app, link);
  if (!undo) { delete state[where].done[app]; if (where === 'real') delete state.real.undone[app]; }
  say('Continue in its own window. Sign in there if it asks.');
}
addEventListener('message', event => {
  const link = [...windows.values()].find(l => l.page === event.source && l.origin === event.origin), told = event.data;
  if (!link || told?.barta !== 'switch' || told.app !== link.app) return;
  const side = state[link.where];
  if (told.done || told.undone || told.refused) clearInterval(link.timer);
  if (told.ready && link.given !== told.page) {
    // The page is loaded again after signing in, and then needs the lists again.
    link.given = told.page;
    link.page.postMessage({ barta: 'switch', batch: link.batch }, link.origin);
    link.say('Check the lists in its own window, then choose Import there.');
  } else if (told.done) { side.done[link.app] = told; link.say('Imported'); draw(); }
  else if (told.undone) { delete side.done[link.app]; if (side.undone) side.undone[link.app] = true; state.far = Math.min(state.far, state.step); draw(); }
  else if (told.refused) link.say(told.refused);
});

const does = {
  without: () => { state.without.sales = !state.without.sales; draw(); },
  next: () => go(state.step + 1), back: () => go(state.step - 1),
  system: e => { state.system = systems.find(s => s.id === e.dataset.id); changed(); draw(); },
  remove: e => { state.files.splice(e.dataset.i, 1); changed(); draw(); },
  answer: e => { state.answers[shown[e.dataset.i].id] = { choice: e.dataset.c }; changed(); draw(); },
  all: e => { state.answers[shown[e.dataset.i].group] = { choice: e.dataset.c }; changed(); draw(); },
  clear: () => { state.answers = {}; changed(); draw(); },
  practice: async e => { e.disabled = true; try { await ask('/api/practice/start', true); state.practice.started = true; } catch (error) { state.problem = error.message; } draw(); look(); },
  start: async e => { e.disabled = true; try { await ask(`/api/start/${e.dataset.app}`, true); } catch (error) { state.problem = error.message; draw(); } look(); },
  send: e => send(e.dataset.app, e.dataset.where), undo: e => send(e.dataset.app, 'real', true),
  save: () => {
    const cell = v => `"${String(v).replaceAll('"', '""')}"`, link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff' + [['Record', state.system.name, 'B.A.R.T.A', 'Result'], ...compare(result(), state.real.done).map(r => [r.name, r.old, r.now, r.note])].map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    link.download = `Comparison ${today()}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  },
  again: () => { state.files = []; state.date = null; state.style = null; state.saved = false; state.step = 2; state.far = 2; changed(); draw(true); },
};
document.addEventListener('click', event => {
  const step = event.target.closest('[data-step]'), act = event.target.closest('button[data-do]');
  if (step) go(Number(step.dataset.step));
  else if (act) does[act.dataset.do](act);
});
box.addEventListener('change', event => {
  const e = event.target, i = Number(e.dataset.i);
  if (e.id === 'pick') return add([...e.files]);
  if (e.dataset.do === 'kind') { const f = state.files[i]; f.kind = e.value || null; if (kinds[f.kind]) { const again = recognize({ ...f, name: kinds[f.kind].name }); f.head = again.kind ? again.head : f.head; f.map = match(f.kind, f.rows, f.head); } changed(); draw(); }
  if (e.dataset.do === 'date') { state.date = e.value && e.value <= today() ? e.value : null; changed(); draw(); }
  if (e.dataset.do === 'style') { state.style = e.value; changed(); draw(); }
  if (e.dataset.do === 'column') {
    const f = state.files[i], c = Number(e.dataset.c), field = kinds[f.kind].fields.find(x => x.id === e.value);
    for (const id of Object.keys(f.map)) if (!(f.map[id] = f.map[id].filter(x => x !== c)).length) delete f.map[id];
    if (field) f.map[field.id] = field.many ? [...(f.map[field.id] ?? []), c].sort((a, b) => a - b) : [c];
    changed(); draw();
  }
  if (e.dataset.do === 'saved') { state.saved = e.checked; draw(); look(); }
  if (e.dataset.do === 'tick') { state.ticks[i] = e.checked; draw(); }
  if (e.dataset.do === 'day') { state.day = e.value; draw(); }
});
box.addEventListener('submit', event => {
  event.preventDefault();
  state.answers[shown[event.target.dataset.i].id] = { choice: 'enter', value: event.target.querySelector('input').value };
  changed(); draw();
});
for (const type of ['dragover', 'dragleave', 'drop']) document.addEventListener(type, event => {
  event.preventDefault();
  document.querySelector('#drop')?.classList.toggle('over', type === 'dragover');
  if (type === 'drop' && state.step === 2 && event.dataTransfer.files.length) add([...event.dataTransfer.files]);
});
addEventListener('beforeunload', event => { if (state.files.length && state.step < 8) event.preventDefault(); });
draw();
