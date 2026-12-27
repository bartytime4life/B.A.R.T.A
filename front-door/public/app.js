const $ = id => document.getElementById(id);
const words = {
  running: 'Running', starting: 'Starting…', stopping: 'Stopping…', stopped: 'Not running',
  failed: 'Didn’t start', blocked: 'Can’t start yet', absent: 'Not installed',
};
const rows = new Map();
const waiting = new Set();
let latest = null, polling = null, connected = false;

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function complain(message) {
  $('alert').textContent = message ?? '';
  $('alert').hidden = !message;
}

async function act(action, id) {
  if (!connected || waiting.has(id) || waiting.has('all') || (id === 'all' && waiting.size)) return;
  waiting.add(id);
  complain();
  draw();
  try {
    const reply = await fetch(`/api/${action}/${id}`, { method: 'POST' });
    const { error } = await reply.json();
    if (error) complain(error);
  } catch { complain('B.A.R.T.A isn’t answering. Check that its window is still open.'); }
  waiting.delete(id);
  await refresh();
}

function build(app) {
  const item = make('li');
  item.id = app.id;
  const text = make('div', 'text');
  text.append(make('h3', '', app.name), make('p', 'about', app.about));
  const note = make('p', 'note');
  text.append(note);
  const executive=app.id==='workflow'?make('a','','Executive Command Center'):null;
  if(executive) {
    executive.hidden=true;
    executive.target='_blank';
    executive.rel='noopener';
    text.append(executive);
  }
  const state = make('p', 'state');
  const actions = make('div', 'actions');
  const button = make('button', 'button');
  const link = make('a', 'button');
  link.target = '_blank';
  link.rel = 'noopener';
  actions.append(button, link);
  const more = make('details');
  const output = make('pre');
  more.append(make('summary', '', 'What the app said'), output);
  item.append(text, state, actions, more);
  button.addEventListener('click', () => act(button.dataset.action, app.id));
  return { item, note, state, button, link, more, output, executive };
}

// Update a row in place, so a refresh never takes focus away from a button.
function paint(row, app) {
  const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  if (row.status !== app.state) {
    if (row.status) row.item.classList.remove(row.status);
    row.item.classList.add(app.state);
    row.status = app.state;
  }
  put(row.state, words[app.state]);
  const elsewhere = app.state === 'running' && !app.ours;
  put(row.note, app.reason ?? (elsewhere ? 'Opened outside B.A.R.T.A. Close it where it was opened.'
    : app.state === 'running' || app.state === 'stopped' ? app.note ?? '' : ''));
  row.note.hidden = !row.note.textContent;

  const stop = app.state === 'running' || app.state === 'starting' || app.state === 'stopping';
  row.button.hidden = app.state === 'absent' || elsewhere;
  row.button.dataset.action = stop ? 'stop' : 'start';
  put(row.button, stop ? 'Stop' : app.state === 'failed' || app.state === 'blocked' ? 'Try again' : 'Start');
  row.button.setAttribute('aria-label', `${row.button.textContent} ${app.name}`);
  row.button.disabled = !connected || app.state === 'stopping' || waiting.has(app.id) || waiting.has('all');

  const url = app.state === 'running' ? app.url : app.state === 'absent' ? app.repository : null;
  if(row.executive) {
    row.executive.hidden=app.state!=='running'||!url;
    if(row.executive.hidden) row.executive.removeAttribute('href');
    else row.executive.href=new URL('/executive',url).href;
  }
  row.link.hidden = !url;
  if (url) row.link.href = url; else row.link.removeAttribute('href');
  put(row.link, app.state === 'absent' ? 'Get it' : 'Open');
  row.link.setAttribute('aria-label', `${row.link.textContent} ${app.name}`);
  row.link.classList.toggle('primary', app.state === 'running');

  row.more.hidden = !(app.state === 'failed' && app.output);
  put(row.output, app.output ?? '');
}

function connectionText({ state, folder, unset }) {
  return {
    connected: `All seven connected apps share ${folder}.`,
    partial: `Some apps share ${folder}. Not connected yet: ${unset?.join(', ')}.`,
    mixed: 'The apps point at different shared folders, so they can’t see each other’s records. Run Start > Business Suite > Connect the apps.',
    missing: `The shared folder ${folder} can’t be found. Check that its drive is connected before you start the apps.`,
    none: 'The apps aren’t connected to each other yet, so each keeps its own records. To share them, run Start > Business Suite > Connect the apps.',
  }[state];
}

// What Operations found in the records the apps share. The page opens in Operations, where the details are.
function warn(found) {
  $('attention').hidden = !found;
  if (!found) return;
  const drawn = JSON.stringify(found), list = $('attention').querySelector('ul');
  if (list.dataset.drawn === drawn) return;
  list.dataset.drawn = drawn;
  $('attention-from').textContent = found.items.length ? 'From the records your apps share, checked by Operations.'
    : 'Nothing. Operations found nothing late or waiting in the records your apps share.';
  list.hidden = !found.items.length;
  list.replaceChildren(...found.items.map(({ count, text, url, urgent }) => {
    const item = make('li'), link = make('a', urgent ? 'urgent' : '');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.append(make('strong', '', count.toLocaleString('en-US')), make('span', '', text));
    item.append(link);
    return item;
  }));
}

// An app's menu leads here with the name of a closed app, such as #sales.
let sought = false;
function seek() {
  const row = rows.get(location.hash.slice(1));
  for (const { item } of rows.values()) item.classList.toggle('sought', item === row?.item);
  if (!row) return;
  $("find").value = ""; filterDirectory();
  row.item.scrollIntoView({ block: 'center' });
  (row.button.hidden ? row.link : row.button).focus({ preventScroll: true });
}

function draw() {
  if (!latest) return;
  const { demo, groups, apps, connection } = latest;
  if (!rows.size) for (const group of groups) {
    const section = make('section');
    const heading = make('h2', '', group.name);
    heading.id = 'group-' + group.id;
    section.setAttribute('aria-labelledby', heading.id);
    const list = make('ul');
    for (const app of apps.filter(app => app.group === group.id)) {
      rows.set(app.id, build(app));
      list.append(rows.get(app.id).item);
    }
    section.append(heading, make('p', '', group.about), list);
    $('groups').append(section);
  }
  for (const app of apps) paint(rows.get(app.id), app);
  warn(latest.attention);
  if ($("find").value) filterDirectory();
  if (!sought) { sought = true; seek(); }

  const count = (...states) => apps.filter(app => states.includes(app.state)).length;
  const running = count('running'), starting = count('starting'), failed = count('failed');
  const parts = [running ? `${running} of ${apps.length} apps running` : 'No apps running'];
  if (starting) parts.push(`${starting} starting`);
  if (failed) parts.push(`${failed} didn’t start`);
  const summary = connected ? parts.join(', ') : 'B.A.R.T.A isn’t answering. Check that its window is still open.';
  if ($('summary').textContent !== summary) $('summary').textContent = summary;

  const busy = !connected || waiting.size > 0;
  $('start-all').disabled = busy || !count('stopped', 'failed');
  $('stop-all').disabled = busy || !apps.some(app => app.ours || app.state === 'starting');
  $('mode').hidden = !demo;
  const text = connectionText(connection);
  $('connection').hidden = !text;
  $('connection').textContent = text ?? '';
}

// An action can finish during a status read. Discard that snapshot and
// collapse all intervening requests into one fresh read.
let reading = false, pending = false;
async function refresh() {
  if (reading) { pending = true; return; }
  reading = true;
  clearTimeout(polling);
  try {
    const reply = await fetch('/api/status', { signal: AbortSignal.timeout(10_000) });
    if (!reply.ok) throw Error();
    const snapshot = await reply.json();
    if (!pending) { latest = snapshot; connected = true; }
  } catch { if (!pending) connected = false; }
  reading = false;
  if (pending) { pending = false; return refresh(); }
  if (!latest && !connected) $('summary').textContent = 'B.A.R.T.A isn’t answering. Check that its window is still open.';
  draw();
  const moving = latest?.apps.some(app => app.state === 'starting' || app.state === 'stopping') || waiting.size;
  polling = setTimeout(refresh, document.hidden ? 15_000 : moving ? 700 : 4000);
}

$('start-all').addEventListener('click', () => act('start', 'all'));
$('stop-all').addEventListener('click', () => act('stop', 'all'));
addEventListener('hashchange', seek);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
refresh();

function filterDirectory() {
  const term = $('find').value.trim().toLowerCase();
  const entries = [...document.querySelectorAll('.feature, #groups li')];
  for (const item of entries) item.hidden = !(item.querySelector('.text') ?? item).textContent.toLowerCase().includes(term);
  for (const section of document.querySelectorAll('#groups section'))
    section.hidden = !section.querySelector('li:not([hidden])');
  $('empty').hidden = !term || entries.some(item=>!item.hidden);
}
$('find').addEventListener('input', filterDirectory);
