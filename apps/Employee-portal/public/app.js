// Loads the portal, draws the current page and sends what people do.
import { esc, dress, applyCss } from './ui.js';
import { icon } from './icons.js';
import { app, button, avatar, sectionOf, itemOf, who, homeView, homeSections, alertsView, sameApp, sectionView, itemView, personView, searchView, navGroups, todo, ownTasks, toHandle, busy, placeName } from './views.js';
import { setupView, tabs, personForm, blueprintForm, blueprintCards, galleryView, sectionForm, fieldRow, entryForm, handleView, chaseView, chaseCsv, select, csv } from './setup.js';
import { addDays, weekStarting } from './engine.js';
import { mountScreen } from './screen.js';

const $ = (q, root = document) => root.querySelector(q);
const root = $('#app'), dialog = $('#dialog'), sheet = $('#sheet'), notice = $('#notice');
const local = globalThis.PORTAL_LOCAL; // The offline example brings its own engine.
let preview = null, sheetView = null, dirty = false, edited = false, warned = false, brand = {}, noticeTimer, stopScreen, menuOpen = false;
app.open = new Set();
app.screenUrl = key => location.origin + '/screen#' + key;
if (local) app.fileUrl = local.fileUrl;

// ---- Talking to the server
async function call(path, options = {}) {
  let res;
  try { res = await fetch(path, options); } catch { throw Error('The portal does not answer. Check the network and try again.'); }
  const data = await res.json().catch(() => ({ error: 'The portal gave an unreadable answer.' }));
  if (res.status === 401 && app.S) { app.S = null; await start(); }
  if (!res.ok) throw Error(data.error ?? 'That did not work.');
  return data;
}
const post = x => local ? local.act(x) : call('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) });
const load = () => local ? local.state(preview) : call('/api' + (preview ? '?preview=1&team=' + encodeURIComponent(preview.team) + '&site=' + encodeURIComponent(preview.site) : ''));
const upload = file => local ? local.upload(file) : call('/api/files?name=' + encodeURIComponent(file.name), { method: 'POST', body: file });

/** Sends an action and redraws with the answer. Returns the reply, or null after showing the problem. */
async function act(x, done) {
  try {
    const out = await post(x);
    if (out.state) app.S = out.state;
    if (done) say(done);
    render();
    return out.reply ?? {};
  } catch (e) { say(e.message, true); return null; }
}
function say(text, bad) {
  clearTimeout(noticeTimer);
  // A modal dialog covers the page, so the message has to live inside it.
  (dialog.open ? dialog : document.body).append(notice);
  notice.textContent = text;
  notice.className = bad ? 'bad' : '';
  noticeTimer = setTimeout(() => { notice.textContent = ''; }, bad ? 8000 : 3500);
}

/** Which of the suite's apps are running. The page is drawn first and does not wait for this. */
async function look() {
  if (local || !app.S) return;
  try { const next = await call('/api/suite'); if (JSON.stringify(next) !== JSON.stringify(app.suite)) { app.suite = next; if (!dialog.open) render(); } } catch { /* The tiles work without it. */ }
}

// ---- Drawing
const route = () => decodeURIComponent(location.hash.slice(1)) || 'home';
const keyOf = el => el?.id && el.id !== 'dialog' ? '#' + CSS.escape(el.id) : el?.dataset?.do ? '[data-do="' + el.dataset.do + '"]' + ['id', 'v', 'by', 's'].filter(k => el.dataset[k] !== undefined).map(k => '[data-' + k + '="' + CSS.escape(el.dataset[k]) + '"]').join('')
  : el?.name ? '[name="' + el.name + '"]' + (el.type === 'radio' ? '[value="' + CSS.escape(el.value) + '"]' : '') : el?.dataset?.toggle ? '[data-toggle="' + el.dataset.toggle + '"]' : el?.dataset?.step ? '[data-step="' + el.dataset.step + '"]' : '';
function draw(el, html) {
  const active = el.contains(document.activeElement) ? document.activeElement : null, key = active && keyOf(active), at = active?.selectionStart;
  el.innerHTML = html;
  if (el === root) edited = false;
  applyCss(el);
  const next = key && $(key, el);
  if (next) { next.focus({ preventScroll: true }); try { if (at !== undefined && at !== null) next.setSelectionRange(at, at); } catch { /* Not a text field. */ } }
}
function render() {
  const S = app.S;
  if (!S) return;
  const set = S.settings, here = route(), wait = todo().length + ownTasks().length, h = toHandle(), handle = h.pending.length + h.requests.length + h.stale.length;
  dress(document.documentElement, set, S.me.prefs.tone || (set.tone === 'auto' ? '' : set.tone));
  document.documentElement.dataset.size = S.me.prefs.size ?? 'normal';
  document.title = set.name + ' · ' + set.company;
  const editor = S.sections.some(s => s.manage && s.on) && !S.preview, admin = S.me.role === 'admin' && !S.preview;
  const link = (to, ic, label, n) => '<a href="#' + to + '"' + (here === to ? ' aria-current="page"' : '') + '>' + icon(ic) + '<span>' + esc(label) + '</span>' + (n ? '<b>' + n + '</b>' : '') + '</a>';
  let page, title;
  if (here.startsWith('setup-') && admin) { const tab = here.slice(6); page = setupView(tabs[tab] ? tab : 'look'); }
  else if (here === 'handle' && editor) page = handleView();
  else if (here === 'search') page = searchView();
  else if (here.startsWith('s-')) { const s = sectionOf(here.slice(2)); page = s ? sectionView(s) : '<div class="empty"><p>This page is switched off, or it is not for your team or site.</p><a href="#home">Go to the home page</a></div>'; title = s?.name; }
  else page = homeView();
  const logo = set.logo ? '<img src="' + esc(app.fileUrl(set.logo)) + '" alt="">' : '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M11 34V7h18v27" fill="none" stroke="currentColor" stroke-width="3"/><path class="door" d="M16 34V12l9-3v25z"/><path d="M6 34h28" stroke="currentColor" stroke-width="3"/></svg>';
  const y = scrollY, navY = $('.rail nav')?.scrollTop;
  draw(root, '<a class="skip" href="#main" data-do="skip">Skip to the page</a>' + (S.demo ? '<div class="demo"><span>Sample company, made-up people. ' + (local ? 'Reload to start again.' : 'Everything resets when it stops.') + '</span><label>You are ' + select('demo-as', S.people.filter(p => p.active).map(p => [p.login, p.name + (p.title ? ', ' + p.title : '')]), S.preview ? '' : S.me.login, 'data-demo') + '</label></div>' : '') +
    (S.preview ? '<div class="demo"><span>Preview of what an employee sees.</span>' + (set.teams.length ? '<label>' + esc(set.words.team) + select('team', [['', 'None'], ...set.teams.map(t => [t.id, t.name])], preview.team, 'data-preview="team"') + '</label>' : '') + (set.sites.length ? '<label>' + esc(set.words.site) + select('site', [['', 'None'], ...set.sites.map(t => [t.id, t.name])], preview.site, 'data-preview="site"') + '</label>' : '') + button('End preview', 'preview-end') + '</div>' : '') +
    (S.recovery === null && !S.preview && S.people.filter(p => p.active && p.role === 'admin').length === 1 ? '<div class="demo"><span>You are the only administrator. Make a recovery code, in case you forget your password.</span>' + button('Make a code', 'recovery') + '</div>' : '') +
    '<div class="frame' + (menuOpen ? ' open' : '') + '"><aside class="rail"><div class="named"><suite-menu></suite-menu><a class="brand" href="#home">' + logo + '<span>' + esc(set.company) + '<small>' + esc(set.name) + '</small></span></a></div>' +
    '<nav aria-label="Portal">' + link('home', 'home', 'Home', wait) + link('search', 'search', 'Search') + (editor ? link('handle', 'tray', 'To handle', handle) : '') + (admin ? '<a href="#setup-look"' + (here.startsWith('setup-') ? ' aria-current="page"' : '') + '>' + icon('gear') + '<span>Setup</span></a>' : '') +
    navGroups().map(([, name, list]) => '<h2>' + esc(name) + '</h2>' + list.map(s => link('s-' + s.id, s.icon, s.name)).join('')).join('') + '</nav>' +
    '<button type="button" class="self" data-do="me">' + avatar(S.me.login) + '<span>' + esc(S.me.name) + '<small>My profile and settings</small></span></button></aside>' +
    '<main id="main" tabindex="-1">' + alertsView(here === 'home') + page + '</main></div>' +
    '<nav class="dock" aria-label="Quick">' + link('home', 'home', 'Home', wait) + link('search', 'search', 'Search') + (editor ? link('handle', 'tray', 'To handle', handle) : '<button type="button" data-do="me">' + icon('people') + '<span>Me</span></button>') + '<button type="button" data-do="menu" aria-expanded="' + menuOpen + '">' + icon(menuOpen ? 'close' : 'menu') + '<span>All pages</span></button></nav>');
  $('.tabs [aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  if (navY) $('.rail nav').scrollTop = navY;
  if (render.last === here) scrollTo(0, y); else { scrollTo(0, 0); render.last = here; if (title) document.title = title + ' · ' + set.company; }
  if (dialog.open && sheetView && !dirty) paint();
}
const quick = ':is([data-form=comment], [data-form=reply])';
function paint() {
  const html = sheetView();
  if (html === null) return close();
  // A half-written comment survives when something else on the entry changes.
  const text = $(quick + ' [name=text]', sheet)?.value;
  draw(sheet, html);
  if (text) { const box = $(quick + ' [name=text]', sheet); if (box) box.value = text; }
}
function openSheet(view, wide) {
  sheetView = view; dirty = warned = false;
  dialog.className = wide ? 'wide' : '';
  if (!dialog.open) dialog.showModal();
  sheet.innerHTML = '';
  paint();
  dialog.scrollTop = 0;
  $('.shut').innerHTML = icon('close');
}
function close(force) {
  if (dirty && !warned && !force) { warned = true; return say('You have unsaved changes. Close once more to drop them.', true); }
  dirty = false; sheetView = null;
  document.body.append(notice);
  dialog.close();
}
dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
dialog.addEventListener('click', e => { if (e.target === dialog) close(); });

async function openItem(id) {
  if (!itemOf(id)) return say('That entry is no longer there.', true);
  openSheet(() => { const i = itemOf(id); return i ? itemView(i) : null; });
  if (itemOf(id).comments !== undefined) loadComments(id);
}
async function loadComments(id) {
  try { app.comments[id] = (await post({ action: 'comments', id })).reply.comments; if (sheetView && !dirty) paint(); } catch (e) { say(e.message, true); }
}
const codesView = codes => '<header><h2>' + (codes.length === 1 ? 'Start code for ' + esc(codes[0].name) : codes.length + ' start codes') + '</h2></header><p>Give each person their username and code, on paper or in person. They open the portal, choose “I have a start code” and pick a password. A code works once, for two weeks. It is not shown again.</p><div class="scroll"><table><thead><tr><th>Name</th><th>Username</th><th>Start code</th></tr></thead><tbody>' +
  codes.map(c => '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.login) + '</td><td><code>' + esc(c.code) + '</code></td></tr>').join('') + '</tbody></table></div><footer>' + (local ? '' : button('Print', 'print', { cls: 'main' })) + '</footer>';
/** Text that somebody takes along: a copy field everywhere, and a download where the browser allows it. */
function handOver(title, text, name, note = '') {
  openSheet(() => '<header><h2>' + esc(title) + '</h2></header>' + (note && '<p>' + esc(note) + '</p>') + '<textarea id="handover" rows="12" readonly aria-label="' + esc(title) + '">' + esc(text) + '</textarea><footer>' + button('Copy', 'copy', { v: 'handover', cls: 'main' }) + (local ? '' : button('Download', 'download', { v: name })) + '</footer>', true);
}
const meView = () => {
  const m = app.S.me, S = app.S;
  if (S.preview) return '<header><h2>Preview</h2></header><p>End the preview to see your own profile.</p>';
  return '<form data-form="me" class="fields two"><header class="all who">' + avatar(m.login, 'big') + '<div><h2>' + esc(m.name) + '</h2><p>' + esc([m.title, placeName('teams', m.team), placeName('sites', m.site)].filter(Boolean).join(' · ')) + '</p></div></header>' +
    '<label>Phone<input name="phone" maxlength="40" value="' + esc(m.phone) + '"></label><label>E-mail<input name="email" type="email" maxlength="120" value="' + esc(m.email) + '"></label><label class="all">Ask me about<input name="askme" maxlength="200" placeholder="Forklifts, Spanish, sourdough" value="' + esc(m.askme) + '"></label>' +
    '<label>Birthday, month and day<span class="inline">' + select('bmonth', [['', '–'], ...Array.from({ length: 12 }, (_, n) => [String(n + 1).padStart(2, '0'), new Date(2024, n, 1).toLocaleDateString(undefined, { month: 'long' })])], m.birthday?.slice(0, 2)) + select('bday', [['', '–'], ...Array.from({ length: 31 }, (_, n) => [String(n + 1).padStart(2, '0'), n + 1])], m.birthday?.slice(3), 'aria-label="Day"') + '</span></label><label class="switch"><input type="checkbox" name="shareBirthday"' + (m.shareBirthday ? ' checked' : '') + '><span>Show my birthday to coworkers<small>Never the year. Off until you switch it on.</small></span></label>' +
    '<div class="upload all"><span><b>Photo</b></span><input type="hidden" name="photo" value="' + esc(m.photo) + '"><span class="state"></span>' + button('Remove', 'file-clear', m.photo ? {} : { hidden: true }) + '<label class="filebutton">Upload<input type="file" accept="image/png,image/jpeg,image/webp" data-upload="photo"></label></div>' +
    '<label>Text size' + select('size', [['normal', 'Normal'], ['large', 'Large'], ['larger', 'Larger']], m.prefs.size) + '</label><label>Light or dark' + select('tone', [['', 'As the portal sets it'], ['light', 'Light'], ['dark', 'Dark']], m.prefs.tone) + '</label><label class="switch all"><input type="checkbox" name="mail"' + (m.prefs.noMail ? '' : ' checked') + '><span>E-mail me when something is waiting or answered<small>If your company switched e-mail on. An emergency always reaches you.</small></span></label><footer class="all"><button class="main">Save</button>' + (S.demo ? '' : button('Change password', 'password') + (S.recovery === undefined ? '' : button(S.recovery ? 'New recovery code' : 'Make a recovery code', 'recovery')) + button('Sign out', 'logout')) + '</footer></form>';
};

// ---- Signing in
function gate(view = 'login') {
  dress(document.documentElement, brand, brand.tone === 'auto' ? '' : brand.tone);
  document.title = brand.name ? brand.name + ' · ' + brand.company : 'Employee portal';
  const user = '<label>Username<input name="login" required autocomplete="username" autocapitalize="none" spellcheck="false"></label>', pass = (label, kind) => '<label>' + label + '<input name="password" type="password" required minlength="' + (kind === 'new-password' ? 10 : 1) + '" maxlength="256" autocomplete="' + kind + '"></label>';
  const views = {
    begin: '<form data-form="begin" class="begin"><h1>Set up your portal</h1><p>Two minutes. Everything here can be changed later.</p><div class="fields two"><label>Company<input name="company" required maxlength="80"></label><label>Your name<input name="person" required maxlength="80" autocomplete="name"></label>' + user + pass('Password, at least 10 characters', 'new-password') + '</div><h2>What kind of workplace is it?</h2><p>This chooses which sections start switched on.</p>' + blueprintCards('floor') + '<button class="main">Create the portal</button></form>',
    login: '<form data-form="login"><h1>' + esc(brand.name) + '</h1><p>' + esc(brand.company) + '</p>' + user + pass('Password', 'current-password') + '<button class="main">Sign in</button><p>' + button('I have a start code', 'gate', { v: 'code', cls: 'link' }) + button('Follow up on a report', 'gate', { v: 'track', cls: 'link' }) + '</p><p class="hint">Forgot your password? An administrator can give you a new start code. If you are an administrator with a recovery code, choose “I have a start code” and enter it there.</p></form>',
    code: '<form data-form="redeem"><h1>Welcome</h1><p>Enter your username and code, then choose your own password.</p>' + user + '<label>Start code or recovery code<input name="code" required autocomplete="one-time-code" autocapitalize="none"></label>' + pass('New password, at least 10 characters', 'new-password') + '<button class="main">Start</button><p>' + button('Back to sign-in', 'gate', { v: 'login', cls: 'link' }) + '</p></form>',
    track: '<form data-form="track"><h1>Follow up on a report</h1><p>No name and no sign-in needed. Enter the code you got when you sent it.</p><label>Report code<input name="code" required autocomplete="off"></label><button class="main">Look up</button><p>' + button('Back to sign-in', 'gate', { v: 'login', cls: 'link' }) + '</p></form>',
  };
  draw(root, '<main class="gate">' + (brand.logo ? '<img class="logo" src="/files/' + esc(brand.logo) + '" alt="">' : '') + views[view] + '</main>');
  $('input', root)?.focus();
}
async function start() {
  try {
    if (!local) {
      brand = await call('/api/brand');
      if (brand.setup) return gate('begin');
      if (brand.setup === false) return draw(root, '<main class="gate"><p>This portal is not set up yet.</p></main>');
      const res = await fetch('/api');
      if (res.status === 401) return brand.demo ? (app.S = await post({ action: 'demo-as', login: 'ana' }), render(), look()) : gate();
      if (!res.ok) throw Error('The portal could not open. Try again.');
      app.S = await res.json();
    } else app.S = await load();
    render();
    look();
  } catch (e) { draw(root, '<main class="gate"><p>' + esc(e.message) + '</p>' + button('Try again', 'retry', { cls: 'main' }) + '</main>'); }
}
const trackView = (code, r) => () => '<header><p class="crumb">' + esc(r.section) + '</p><h2>' + esc(r.title) + '</h2><p><span class="badge">' + esc(r.status) + '</span></p></header><div class="talk">' + (r.talk.map(n => '<div class="' + (n.side === 'staff' ? 'staff' : '') + '"><b>' + (n.side === 'staff' ? 'Reply' : 'You') + '</b> <small>' + esc(n.day) + '</small><p>' + esc(n.text) + '</p></div>').join('') || '<p class="hint">No reply yet.</p>') + '</div><form data-form="track" class="fields"><input type="hidden" name="code" value="' + esc(code) + '"><label>Add something, still without your name<textarea name="text" rows="3" required maxlength="4000"></textarea></label><button class="main">Send</button></form>';

// ---- Clicks
const prefs = change => act({ action: 'me', person: {}, prefs: { ...app.S.me.prefs, ...change } });
const without = (a = [], v) => a.filter(x => x !== v);
const swap = (list, v, by) => { const a = [...list], n = a.indexOf(v), m = n + Number(by); [a[n], a[m]] = [a[m], a[n]]; return a; };
const clicks = {
  open: d => openItem(d.id), person: d => openSheet(() => personView(d.id)), close: () => close(), me: () => openSheet(meView), retry: start, skip: () => $('#main').focus(),
  menu() { menuOpen = !menuOpen; render(); }, gate: d => gate(d.v),
  new: d => { const s = sectionOf(d.v); openSheet(() => entryForm(s), true); }, edit: d => { const i = itemOf(d.id); openSheet(() => entryForm(sectionOf(i.section), i), true); },
  confirm: d => act({ action: 'confirm', id: d.id }, 'Thank you. That is recorded.'), join: d => act({ action: 'join', id: d.id }), upvote: d => act({ action: 'upvote', id: d.id }), react: d => act({ action: 'react', id: d.id, value: d.v }),
  vote: d => act({ action: 'vote', id: d.id, value: Number(d.v) }), quiz: d => act({ action: 'quiz', id: d.id, value: Number(d.v) }), reviewed: d => act({ action: 'reviewed', id: d.id }, 'Marked as checked today.'),
  async state(d) { if (await act({ action: 'state', id: d.id, state: d.v }, d.v === 'live' ? 'Published.' : 'Archived. Editors find it under Ended.')) close(true); },
  remove(d, el) { if (!el.dataset.sure) { el.dataset.sure = 1; $('span', el).textContent = 'Remove for good?'; return; } act({ action: 'remove', id: d.id }, 'Removed.'); },
  unbook: d => act({ action: 'unbook', book: d.v }, 'Cancelled.'), async uncomment(d) { if (await act({ action: 'uncomment', comment: d.v })) loadComments(d.id); },
  tab(d) { app.tab[d.s] = d.v; render(); }, 'people-tab'(d) { app.tab.people = d.v; render(); }, chip(d) { const f = app.filter[d.s] ??= {}; f.c = f.c === d.v ? '' : d.v; render(); },
  pin: d => { const p = app.S.me.prefs; return prefs({ pins: p.pins?.includes(d.v) ? without(p.pins, d.v) : [...p.pins ?? [], d.v], hide: without(p.hide, d.v) }); },
  hide: d => { const p = app.S.me.prefs; return prefs({ hide: [...without(p.hide, d.v), d.v], pins: without(p.pins, d.v) }); }, unhide: () => prefs({ hide: [] }),
  preview() { preview = { team: app.S.me.team ?? '', site: app.S.me.site ?? '' }; location.hash = 'home'; reload(); }, 'preview-end'() { preview = null; reload(); },
  async logout() { await post({ action: 'logout' }); app.S = null; close(true); location.hash = ''; start(); },
  password: () => openSheet(() => '<form data-form="password" class="fields"><header><h2>Change password</h2></header><label>Current password<input name="current" type="password" required autocomplete="current-password"></label><label>New password, at least 10 characters<input name="password" type="password" required minlength="10" maxlength="256" autocomplete="new-password"></label><footer><button class="main">Change</button></footer></form>'),
  recovery: () => openSheet(() => '<form data-form="recovery" class="fields"><header><h2>Recovery code</h2></header><p>This code lets you choose a new password if you forget yours.' + (app.S.recovery ? ' The new one replaces the code you have.' : '') + '</p><label>Your password<input name="current" type="password" required autocomplete="current-password"></label><footer><button class="main">Make a code</button></footer></form>'),
  // Setup
  blueprints: () => openSheet(blueprintForm, true), gallery: () => openSheet(galleryView, true), 'section-edit': d => openSheet(() => sectionForm(sectionOf(d.v)), true),
  async 'section-add'(d) { const r = await act({ action: 'section-add', type: d.v }); if (r) { openSheet(() => sectionForm(sectionOf(r.id)), true); say('Added. Set it up here.'); } },
  async 'suite-tiles'() { await act({ action: 'suite-tiles', apps: app.suite.filter(a => !app.S.items.some(i => i.section === 'apps' && i.data.link && sameApp(a.url, i.data.link))).map(a => ({ title: a.title, link: a.url, note: a.name })) }, 'The tiles are on the home page.'); },
  'mail-test': () => act({ action: 'mail-test' }, 'Sent. The line above says if the mail server refused it.'),
  async 'section-remove'(d) { if (await act({ action: 'section-remove', id: d.v }, 'Removed.')) close(true); },
  move(d) { const s = sectionOf(d.v), all = app.S.sections, mates = all.filter(x => x.group === s.group).map(x => x.id), next = swap(mates, d.v, d.by); let n = 0; act({ action: 'order', ids: all.map(x => x.group === s.group ? next[n++] : x.id) }); },
  'home-move'(d) { const rank = s => { const o = app.S.settings.homeOrder; return o.includes(s.id) ? o.indexOf(s.id) : 1000 + s.order; }; const ids = app.S.sections.filter(s => s.on && s.home && s.type !== 'alerts').sort((a, b) => rank(a) - rank(b)).map(s => s.id); act({ action: 'settings', settings: { homeOrder: swap(ids, d.v, d.by) } }); },
  patch: d => act({ action: 'section', id: d.v, section: { [d.key]: !!d.to } }), 'group-name': d => openSheet(() => '<form data-form="group" data-id="' + d.v + '" class="fields"><header><h2>Rename the group</h2></header><label>Name<input name="name" required maxlength="40" value="' + esc(app.S.settings.groups[d.v]) + '"></label><footer><button class="main">Save</button></footer></form>'),
  'hours-file': d => openSheet(() => { const s = sectionOf(d.v), last = addDays(weekStarting(app.S.today, s.weekStart), -1); return '<form data-form="hours-file" data-id="' + d.v + '" class="fields two"><header class="all"><h2>File for Payroll</h2></header><p class="all">Enter the period of the payroll. The file has each approved week that ends in it. In Payroll, open the draft and choose <b>Import hours</b>.</p><label>First day<input type="date" name="from" required value="' + addDays(last, -13) + '"></label><label>Last day<input type="date" name="to" required value="' + last + '"></label><footer class="all"><button class="main">Make the file</button></footer></form>'; }),
  unset: d => act({ action: 'settings', settings: { [d.v]: '' } }), 'person-new': () => openSheet(() => personForm()), 'person-edit': d => openSheet(() => personForm(who(d.id))),
  async code(d) { const r = await act({ action: 'code', login: d.id }); if (r) openSheet(() => codesView(r.codes)); },
  'people-import': () => openSheet(() => '<form data-form="people" class="fields"><header><h2>Bring in a list</h2></header><p>Save your staff list as CSV with the headings <b>Name</b>, <b>Username</b>, <b>Title</b>, <b>Team</b>, <b>Site</b>, <b>Phone</b>, <b>E-mail</b>, <b>Start</b>, <b>Employee number</b>. Only Name is required. Usernames are made from names if you leave them out. If one row is wrong, nobody is added.</p><label class="filebutton">Choose a CSV file<input type="file" accept=".csv,text/csv" data-csv></label><label>Or paste it here<textarea name="csv" rows="8" required placeholder="Name,Title,Team&#10;Ana Ortiz,Shift lead,Assembly"></textarea></label><footer><button class="main">Add everyone</button></footer></form>', true),
  'row-remove'(d, el) { const row = el.closest('.fieldrow') ?? el.parentElement; row.remove(); if (dialog.open) dirty = true; else edited = true; say('Taken off the list. Save to keep that.'); },
  'field-add'() { $('#fieldrows').insertAdjacentHTML('beforeend', fieldRow()); $('#fieldrows .fieldrow:last-child input').focus(); dirty = true; },
  'file-clear'(d, el) { const box = el.closest('.upload'); $('[type=hidden]', box).value = ''; $('.state', box).textContent = ''; el.hidden = true; dirty = true; },
  'screen-link': d => act({ action: 'screen-link', off: !!d.v }, d.v ? 'The screen link is off.' : 'New link made.'), backup: () => act({ action: 'backup' }, 'Backed up and checked.'),
  'screen-open'() { const el = $('#screen'); el.hidden = false; stopScreen = mountScreen(el, local ? () => local.screen() : null, () => { stopScreen?.(); stopScreen = null; el.hidden = true; el.innerHTML = ''; render(); }, app.S.settings.screen.key); },
  async export() { try { handOver('Setup file', JSON.stringify(await post({ action: 'export' }), null, 1), 'portal-setup.json'); } catch (e) { say(e.message, true); } },
  chase: d => openSheet(() => { const i = itemOf(d.id); return i ? chaseView(i) : null; }), 'chase-csv': d => handOver('Confirmations', chaseCsv(itemOf(d.id)), 'confirmations.csv'),
  async copy(d) { const el = document.getElementById(d.v); el.select(); try { await navigator.clipboard.writeText(el.value); say('Copied.'); } catch { say('Press Ctrl+C or Command+C to copy.'); } },
  download(d) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('#handover').value], { type: 'text/plain' })); a.download = d.v; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, print: () => print(),
};
const reload = async () => { try { app.S = await load(); render(); look(); } catch (e) { say(e.message, true); } };
document.addEventListener('click', e => {
  const el = e.target.closest('[data-do]');
  if (el && clicks[el.dataset.do]) { if (el.tagName === 'A') e.preventDefault(); clicks[el.dataset.do](el.dataset, el); }
  if (e.target.closest('.rail nav a, .brand')) menuOpen = false;
  for (const m of document.querySelectorAll('details.menu[open]')) if (!m.contains(e.target)) m.open = false;
});
document.addEventListener('toggle', e => { const k = e.target.dataset?.keep; if (k) app.open[e.target.open ? 'add' : 'delete'](k); }, true);

// ---- Forms
const values = form => Object.fromEntries([...new FormData(form)].filter(([, v]) => typeof v === 'string'));
const many = (form, name) => [...form.querySelectorAll('[name="' + name + '"]:checked')].map(b => b.value);
const audience = form => ({ sites: many(form, 'aud.sites'), teams: many(form, 'aud.teams') });
export function parseCsv(source) {
  const rows = [[]], text = source.replace(/^\ufeff/, ''), first = text.split('\n')[0], sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  let cell = '', quoted = false;
  for (let n = 0; n < text.length; n++) {
    const c = text[n];
    if (quoted) { if (c === '"' && text[n + 1] === '"') { cell += '"'; n++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { rows.at(-1).push(cell.trim()); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.trim()); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell.trim());
  return rows.filter(r => r.some(Boolean));
}
export function peopleRows(source, set, taken) {
  const [head, ...rows] = parseCsv(source), names = { name: 'name', username: 'login', title: 'title', team: 'team', site: 'site', phone: 'phone', 'e-mail': 'email', email: 'email', start: 'start', 'employee number': 'number', number: 'number' };
  const cols = (head ?? []).map(h => names[h.toLowerCase()] ?? (h.toLowerCase() === set.words.team.toLowerCase() ? 'team' : h.toLowerCase() === set.words.site.toLowerCase() ? 'site' : null));
  if (!cols.includes('name')) throw Error('The first row needs a heading called Name.');
  const used = new Set(taken);
  return rows.map((r, n) => {
    const p = {};
    cols.forEach((k, c) => { if (k && r[c]) p[k] = r[c]; });
    for (const [k, list] of [['team', set.teams], ['site', set.sites]]) if (p[k]) {
      const found = list.find(x => x.name.toLowerCase() === p[k].toLowerCase());
      if (!found) throw Error('Row ' + (n + 1) + ': “' + p[k] + '” is not in your list under Setup, Company. Add it there first.');
      p[k] = found.id;
    }
    if (!p.login && p.name) {
      const parts = p.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), base = (parts.length > 1 ? parts[0] + '.' + parts.at(-1) : (parts[0] ?? 'person') + '.1').slice(0, 44);
      p.login = base;
      for (let k = 2; used.has(p.login); k++) p.login = base + k;
    }
    if (p.login) used.add(p.login.toLowerCase());
    return p;
  });
}
const forms = {
  async begin(f) { app.S = await post({ action: 'begin', ...values(f) }); location.hash = 'setup-look'; render(); look(); say('Your portal is ready. Start with how it looks.'); },
  async login(f) { app.S = await post({ action: 'login', ...values(f) }); render(); look(); }, async redeem(f) { app.S = await post({ action: 'redeem', ...values(f) }); render(); look(); clicks.me(); },
  async track(f) { const v = values(f), r = await post({ action: 'track', ...v }); openSheet(trackView(v.code, r.reply.report)); if (v.text) say('Added.'); },
  async password(f) { if (await act({ action: 'password', ...values(f) }, 'Password changed. Other devices are signed out.')) close(true); },
  async recovery(f) { const r = await act({ action: 'recovery', ...values(f) }); if (r) openSheet(() => '<header><h2>Your recovery code</h2></header><p class="bigcode">' + esc(r.recovery) + '</p><p>Write it down with your username, <b>' + esc(app.S.me.login) + '</b>, and lock it away. Anyone who has both can open the portal as you.</p><p>It works once and is not shown again. Don’t keep it on this computer.</p><footer>' + button('I wrote it down', 'close', { cls: 'main' }) + '</footer>'); },
  async me(f) { const v = values(f); if ((v.bmonth === '') !== (v.bday === '')) return say('Choose both a month and a day.', true); if (await act({ action: 'me', person: { phone: v.phone, email: v.email, askme: v.askme, photo: v.photo, birthday: v.bmonth ? v.bmonth + '-' + v.bday : '', shareBirthday: !!v.shareBirthday }, prefs: { ...app.S.me.prefs, size: v.size, tone: v.tone, noMail: !v.mail } }, 'Saved.')) close(true); },
  async entry(f, submitter) {
    const v = values(f), s = sectionOf(f.dataset.section), data = {}, x = { action: 'save', section: s.id, id: f.dataset.id || undefined, was: f.dataset.was, data };
    for (const [k, value] of Object.entries(v)) if (k.startsWith('d.')) data[k.slice(2)] = value;
    if (s.type === 'timesheets') {
      data.week = { start: data['week.start'], days: Array.from({ length: 7 }, () => ({})) };
      for (const el of f.querySelectorAll('[data-day]')) data.week.days[el.dataset.day][el.dataset.key] = el.value;
    }
    x.until = v.until; x.anon = !!v.anon;
    if (s.manage && !busy(s)) Object.assign(x, { from: v.from, audience: audience(f), pin: !!v.pin, again: !!v.again, state: submitter?.value ?? 'live' }, s.ack === 'choose' ? { must: !!v.must } : {});
    const r = await act(x);
    if (!r) return;
    dirty = false;
    if (r.code) return openSheet(() => '<header><h2>Sent without your name</h2></header><p>Write down this code. It is the only way to read the reply, and it cannot be shown again.</p><p class="bigcode">' + r.code.match(/.{4}/g).join(' ') + '</p><p class="hint">Enter it on this page, or on the sign-in page under “Follow up on a report”.</p>');
    close(true);
    say(r.state === 'pending' ? 'Sent. It appears after an editor approves it.' : r.state === 'draft' ? 'Saved as a draft.' : busy(s) ? 'Sent.' : 'Saved.');
  },
  async 'hours-file'(f) {
    const v = values(f), r = await act({ action: 'hours-file', id: f.dataset.id, ...v });
    if (r) { dirty = false; handOver('Hours for Payroll', csv(r.rows), 'hours-' + v.to + '.csv', 'Approved hours of ' + r.people + (r.people === 1 ? ' person.' : ' people.') + (r.waiting.length ? ' Not in the file, because they are still waiting: ' + r.waiting.join(', ') + '.' : '')); }
  },
  pulse: f => act({ action: 'pulse', id: f.dataset.id, value: Number(values(f).value), note: values(f).note }, 'Thank you. Your name is not stored with it.'),
  book: f => act({ action: 'book', id: f.dataset.id, ...values(f) }, 'Reserved.'),
  async comment(f) { const text = values(f).text, box = $('[name=text]', f); box.value = ''; if (await act({ action: 'comment', id: f.dataset.id, text })) loadComments(f.dataset.id); else box.value = text; },
  async reply(f) { const v = values(f), box = $('[name=text]', f); box.value = ''; if (!await act({ action: 'reply', id: f.dataset.id, text: v.text, ...(v.status ? { status: v.status } : {}) }, 'Saved.')) box.value = v.text; },
  'find-person'(f) { app.find = values(f).q; location.hash = 'search'; },
  async blueprint(f) { const v = values(f); if (await act({ action: 'blueprint', id: v.blueprint, look: !!v.look }, 'Applied.')) close(true); },
  async group(f) { if (await act({ action: 'settings', settings: { groups: { ...app.S.settings.groups, [f.dataset.id]: values(f).name } } }, 'Saved.')) close(true); },
  async section(f) {
    const v = values(f), s = sectionOf(f.dataset.id), x = { on: !!v.on, home: !!v.home, wide: !!v.wide, audience: audience(f) };
    for (const k of ['name', 'group', 'intro', 'icon', 'layout', 'joinLabel', 'post', 'anon', 'statuses', 'ack', 'review', 'homeCount', 'titleLabel', 'weekStart']) if (v[k] !== undefined) x[k] = v[k];
    if (s.mode === 'posts') Object.assign(x, { acts: many(f, 'acts'), approve: !!v.approve, screen: !!v.screen });
    if (f.querySelector('[name=owners]')) x.owners = many(f, 'owners');
    if (f.querySelector('[name=tasks]')) x.tasks = !!v.tasks;
    if (s.type === 'custom') x.fields = [...f.querySelectorAll('.fieldrow')].map(r => ({ key: r.dataset.key || undefined, label: $('[data-part=label]', r).value, type: $('[data-part=type]', r).value, need: $('[data-part=need]', r).checked, options: $('[data-part=options]', r).value }));
    if (await act({ action: 'section', id: s.id, section: x }, 'Saved.')) close(true);
  },
  async person(f) {
    const v = values(f), id = f.dataset.id, person = { ...v, ...(id ? { active: !!v.active } : {}) };
    const r = await act(id ? { action: 'person', login: id, person } : { action: 'people-add', people: [person] }, 'Saved.');
    if (r?.codes?.length) openSheet(() => codesView(r.codes)); else if (r) close(true);
  },
  async people(f) { const rows = peopleRows(values(f).csv, app.S.settings, app.S.people.map(p => p.login)); if (!rows.length) return say('There are no rows under the headings.', true); const r = await act({ action: 'people-add', people: rows }, rows.length + ' people added.'); if (r?.codes) openSheet(() => codesView(r.codes), true); },
  places(f) {
    const v = values(f), rows = key => [...f.querySelectorAll('[data-rows=' + key + '] > div')].map(d => ({ id: d.dataset.id || undefined, ...Object.fromEntries([...d.querySelectorAll('[data-part]')].map(i => [i.dataset.part, i.value])) })).filter(r => r.name.trim());
    return act({ action: 'settings', settings: { sites: rows('sites'), teams: rows('teams'), shifts: rows('shifts'), words: { site: v.wordSite, team: v.wordTeam }, values: v.values } }, 'Saved.');
  },
};
document.addEventListener('submit', async e => {
  const f = e.target, fn = forms[f.dataset.form];
  e.preventDefault();
  if (!fn || f.dataset.busy) return;
  f.dataset.busy = 1;
  try { await fn(f, e.submitter); } catch (err) { say(err.message, true); } finally { delete f.dataset.busy; }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.filter) { (app.filter[el.dataset.filter] ??= {}).q = el.value; render(); }
  else if (el.id === 'find') { app.find = el.value; render(); }
  else if (el.closest('dialog') && el.closest('form') && !el.closest(quick + ', [data-form=book], [data-form=pulse], [data-form=track]')) dirty = true, warned = false;
  else if (el.closest('#app form') && !el.closest('[data-form=find-person], [data-form=login], [data-form=redeem], [data-form=track]')) edited = true;
});
document.addEventListener('change', async e => {
  const el = e.target, auto = el.closest('[data-auto]');
  if (el.dataset.toggle) return act({ action: 'section', id: el.dataset.toggle, section: { on: el.checked } }, el.checked ? 'Switched on.' : 'Switched off. Its entries are kept.');
  if (el.dataset.step !== undefined) { const i = itemOf(el.dataset.id); dirty = false; return act({ action: 'steps', id: i.id, step: i.data.steps[el.dataset.step], done: el.checked }); }
  if (el.dataset.demo !== undefined) { try { app.S = local ? await local.as(el.value) : await post({ action: 'demo-as', login: el.value }); preview = null; if (location.hash.startsWith('#setup') || location.hash === '#handle') location.hash = 'home'; render(); } catch (err) { say(err.message, true); } return; }
  if (el.dataset.preview) { preview = { ...preview, [el.dataset.preview]: el.value }; return reload(); }
  if (el.dataset.part === 'type') { $('[data-part=options]', el.closest('.fieldrow')).hidden = el.value !== 'select'; return; }
  if (el.dataset.csv !== undefined && el.files[0]) { $('[name=csv]', el.form).value = await el.files[0].text(); return; }
  if (el.dataset.import !== undefined && el.files[0]) { try { await act({ action: 'import', setup: JSON.parse(await el.files[0].text()) }, 'The setup is loaded.'); } catch { say('That file is not readable.', true); } return; }
  if ((el.dataset.upload || el.dataset.setting) && el.files[0]) {
    const box = el.closest('.upload'), file = el.files[0], state = $('.state', box);
    if (file.size > 15 * 1024 ** 2) return say('That file is over 15 MB.', true);
    if (state) state.textContent = 'Uploading…';
    try {
      const r = await upload(file);
      if (el.dataset.setting) return act({ action: 'settings', settings: { [el.dataset.setting]: r.id } }, 'Saved.');
      $('[type=hidden]', box).value = r.id; state.textContent = r.name; $('[data-do=file-clear]', box).hidden = false; dirty = true;
    } catch (err) { if (state) state.textContent = ''; say(err.message, true); }
    el.value = '';
    return;
  }
  if (auto && el.name) {
    const value = el.type === 'checkbox' ? el.checked : el.value, [a, b] = el.name.split('.'), now = app.S.settings;
    if (!el.reportValidity()) return;
    // Choosing another look also drops a custom color, or the look would seem broken.
    act({ action: 'settings', settings: a === 'look' ? { look: value, accent: '' } : b ? { [a]: { ...now[a], key: undefined, [b]: value } } : { [a]: value } }, 'Saved.');
  }
});
addEventListener('hashchange', () => { if (app.S) { if (route() === 'main') return; menuOpen = false; if (dialog.open) close(true); render(); if (route() === 'search') $('#find')?.focus(); } });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => app.S && render());
// Pick up news without a reload, but never while somebody is typing.
setInterval(() => { if (app.S && !preview && !local && !document.hidden && !dialog.open && !stopScreen && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) reload(); }, 60e3);
// After an update the suite restarts the portal, which signs everyone out. Unsaved forms are never stored, and a
// report code is shown only once, so an open window or a form with changes makes the restart wait.
window.suiteEditor = { busy: () => dialog.open || edited || !!root.querySelector('form[data-busy]') };
addEventListener('suite-reconnected', () => location.reload());
start();
