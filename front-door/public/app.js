const $ = id => document.getElementById(id);
const words = {
  running: 'Running', starting: 'Starting…', stopping: 'Stopping…', stopped: 'Not running',
  failed: 'Didn’t start', blocked: 'Can’t start yet', absent: 'Not installed',
};
const rows = new Map();
const waiting = new Set();
let latest = null, polling = null, connected = true;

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
  if (waiting.has(id)) return;
  waiting.add(id);
  complain();
  draw();
  try {
    const reply = await fetch(`/api/${action}/${id}`, { method: 'POST' });
    const { error } = await reply.json();
    if (error) complain(error);
  } catch { complain('Mainspring isn’t answering. Check that its window is still open.'); }
  waiting.delete(id);
  await refresh();
}

function build(app) {
  const item = make('li');
  const text = make('div', 'text');
  text.append(make('h3', '', app.name), make('p', 'about', app.about));
  const note = make('p', 'note');
  text.append(note);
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
  return { item, note, state, button, link, more, output };
}

// Update a row in place, so a refresh never takes focus away from a button.
function paint(row, app) {
  const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  row.item.className = app.state;
  put(row.state, words[app.state]);
  const elsewhere = app.state === 'running' && !app.ours;
  put(row.note, app.reason ?? (elsewhere ? 'Opened outside Mainspring. Close it where it was opened.'
    : app.state === 'running' || app.state === 'stopped' ? app.note ?? '' : ''));
  row.note.hidden = !row.note.textContent;

  const stop = app.state === 'running' || app.state === 'starting' || app.state === 'stopping';
  row.button.hidden = app.state === 'absent' || elsewhere;
  row.button.dataset.action = stop ? 'stop' : 'start';
  put(row.button, stop ? 'Stop' : app.state === 'failed' || app.state === 'blocked' ? 'Try again' : 'Start');
  row.button.setAttribute('aria-label', `${row.button.textContent} ${app.name}`);
  row.button.disabled = !connected || app.state === 'stopping' || waiting.has(app.id) || waiting.has('all');

  const url = app.state === 'running' ? app.url : app.state === 'absent' ? app.repository : null;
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

  const count = (...states) => apps.filter(app => states.includes(app.state)).length;
  const running = count('running'), starting = count('starting'), failed = count('failed');
  const parts = [running ? `${running} of ${apps.length} apps running` : 'No apps running'];
  if (starting) parts.push(`${starting} starting`);
  if (failed) parts.push(`${failed} didn’t start`);
  const summary = connected ? parts.join(', ') : 'Mainspring isn’t answering. Check that its window is still open.';
  if ($('summary').textContent !== summary) $('summary').textContent = summary;

  const busy = !connected || waiting.has('all');
  $('start-all').disabled = busy || !count('stopped', 'failed');
  $('stop-all').disabled = busy || !apps.some(app => app.ours || app.state === 'starting');
  $('mode').hidden = !demo;
  const text = connectionText(connection);
  $('connection').hidden = !text;
  $('connection').textContent = text ?? '';
}

async function refresh() {
  clearTimeout(polling);
  try {
    const reply = await fetch('/api/status');
    if (!reply.ok) throw Error();
    latest = await reply.json();
    connected = true;
  } catch { connected = false; }
  if (!latest && !connected) $('summary').textContent = 'Mainspring isn’t answering. Check that its window is still open.';
  draw();
  clearTimeout(polling);
  const moving = latest?.apps.some(app => app.state === 'starting' || app.state === 'stopping') || waiting.size;
  polling = setTimeout(refresh, document.hidden ? 15_000 : moving ? 700 : 4000);
}

$('start-all').addEventListener('click', () => act('start', 'all'));
$('stop-all').addEventListener('click', () => act('stop', 'all'));
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
refresh();
