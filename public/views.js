// Everything an employee sees: home, section pages, entries, directory.
import { esc, rich, plain, day, clock, clocks, initials, number } from './ui.js';
import { icon } from './icons.js';
import { groups, offKinds } from './catalog.js';
import { reactions, daysBetween, addDays, settled, weekHours } from './engine.js';

/** Shared by every view. app.js fills it after each load. */
export const app = { S: null, fileUrl: id => '/files/' + encodeURIComponent(id), filter: {}, tab: {}, comments: {}, find: '', suite: [] };

export const sectionOf = id => app.S.sections.find(s => s.id === id);
export const itemOf = id => app.S.items.find(i => i.id === id);
export const who = login => app.S.people.find(p => p.login === login);
export const nameOf = login => login ? who(login)?.name ?? 'Former coworker' : 'No name';
export const placeName = (kind, id) => app.S.settings[kind].find(p => p.id === id)?.name ?? '';
export const busy = s => s.mode === 'requests';
export const button = (label, act, more = {}) => {
  const { cls = '', ic, ...data } = more;
  return '<button type="button" class="' + cls + '" data-do="' + act + '"' + Object.entries(data).map(([k, v]) =>
    v === true ? ' ' + k : v === false || v === undefined ? '' : ' ' + (/^(aria-|title|disabled$)/.test(k) ? k : 'data-' + k) + '="' + esc(v) + '"').join('') + '>' + (ic ? icon(ic) : '') + (label ? '<span>' + label + '</span>' : '') + '</button>';
};
const on = (i, label, act, more) => button(label, act, { ...more, id: i.id });
export const avatar = (login, cls = '') => {
  const p = who(login);
  return p?.photo ? '<img class="face ' + cls + '" src="' + esc(app.fileUrl(p.photo)) + '" alt="">'
    : '<span class="face ' + cls + '" data-tone="' + ([...(login || '~')].reduce((n, c) => n + c.charCodeAt(0), 0) % 5) + '" aria-hidden="true">' + esc(login ? initials(p?.name) : '?') + '</span>';
};
const badge = (text, tone = '') => '<span class="badge ' + tone + '">' + esc(text) + '</span>';
const toneOf = v => ({ Open: 'ok', Done: 'ok', Approved: 'ok', Paid: 'ok', Closed: 'bad', Declined: 'bad', Emergency: 'bad', Delayed: 'warn', 'Partly open': 'warn', Warning: 'warn', Waiting: 'warn', New: 'warn', Received: 'warn', Returned: 'bad' }[v] ?? '');
const live = s => app.S.items.filter(i => i.section === s.id && i.live && i.forMe);
const dateBlock = d => '<time class="date" datetime="' + esc(d) + '"><b>' + day(d, { weekday: undefined, month: undefined }) + '</b>' + day(d, { weekday: undefined, day: undefined }) + '</time>';

/** Dated sections run forward from today. Others show pinned and newest first. */
export function sorted(s, items) {
  const newest = (a, b) => b.pin - a.pin || (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1);
  if (s.fields.some(f => f.key === 'date') && s.layout === 'dates') return [...items].sort((a, b) => ((a.data.date ?? '9') + (a.data.time ?? '')).localeCompare((b.data.date ?? '9') + (b.data.time ?? '')) || newest(a, b));
  if (s.acts.includes('upvote') && !s.fields.some(f => f.key === 'topic')) return [...items].sort((a, b) => b.pin - a.pin || b.up - a.up || newest(a, b));
  if (['table', 'accordion', 'tiles', 'stat'].includes(s.layout)) return [...items].sort((a, b) => b.pin - a.pin || (a.data.title.localeCompare(b.data.title)));
  return [...items].sort(newest);
}
const upcoming = (s, items) => s.layout === 'dates' ? items.filter(i => !i.data.date || i.data.date >= app.S.today) : items;

// ---- One value
export function show(f, v, table) {
  if (v === undefined || v === '') return '';
  switch (f.type) {
    case 'long': return table ? esc(plain(v, 90)) : rich(v);
    case 'date': return esc(day(v, v.slice(0, 4) === app.S.today.slice(0, 4) ? {} : { year: 'numeric' }));
    case 'time': return esc(clock(v));
    case 'number': return esc(number(v));
    case 'lines': return '<ul>' + v.map(l => '<li>' + esc(l) + '</li>').join('') + '</ul>';
    case 'url': return '<a href="' + esc(v) + '" target="_blank" rel="noopener noreferrer">' + (/^(mailto|tel):/i.test(v) ? esc(v.replace(/^\w+:/, '')) : 'Open link') + '</a>';
    case 'file': return '<a class="file" href="' + esc(app.fileUrl(v)) + '" download>' + icon('file') + 'Download file</a>';
    case 'image': return '<img src="' + esc(app.fileUrl(v)) + '" alt="">';
    case 'person': return '<button type="button" class="person" data-do="person" data-id="' + esc(v) + '">' + avatar(v, 'tiny') + esc(nameOf(v)) + '</button>';
    case 'site': return esc(placeName('sites', v));
    case 'week': return weekTable(v);
    case 'select': return badge(v, toneOf(v));
    default: return esc(v);
  }
}
const hoursLine = week => { const [work, off] = weekHours(week); return number(work) + ' hours worked' + (off ? ', ' + number(off) + ' off' : ''); };
const weekTable = week => '<table class="week"><thead><tr><th>Day</th><th>Worked</th><th>Time off</th></tr></thead><tbody>' + week.days.map((d, n) => '<tr><td>' + esc(day(addDays(week.start, n))) + '</td><td>' + (d.work ? number(d.work / 100) : '–') + '</td><td>' + (d.off ? number(d.off / 100) + ' ' + esc(offKinds[d.kind]) : '–') + '</td></tr>').join('') + '</tbody><tfoot><tr><th>Total</th><td>' + weekHours(week).map(n => '<b>' + number(n) + '</b>').join('</td><td>') + '</td></tr></tfoot></table>';
const picture = i => i.data.image && !i.sealed ? '<img class="pic" src="' + esc(app.fileUrl(i.data.image)) + '" alt="" loading="lazy">' : '';
const excerpt = (i, n) => i.sealed ? 'Sealed until ' + day(i.data.opens, { year: 'numeric' }) : plain(i.data.body ?? i.data.note ?? '', n);
const byline = (s, i) => [i.anon ? 'No name' : i.by ? nameOf(i.by) : '', i.anon ? '' : new Date(i.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })].filter(Boolean).map(esc).join(' · ');
const flags = i => (i.must && !i.confirmed && i.forMe ? badge('Please confirm', 'warn') : '') + (i.pin ? badge('Pinned') : '') +
  (i.state === 'pending' ? badge('Waiting for approval', 'warn') : i.state === 'draft' ? badge('Draft') : i.state === 'archived' ? badge('Archived') : !i.live && i.from > app.S.today ? badge('From ' + day(i.from)) : !i.live ? badge('Ended') : '') + (!i.forMe && i.live ? badge('Not for your team or site') : '');
const counts = (s, i) => [i.react && Object.keys(i.react).length ? Object.entries(i.react).map(([e, n]) => e + ' ' + n).join('  ') : '',
  i.up !== undefined && i.up ? i.up + (i.up === 1 ? ' vote' : ' votes') : '', i.comments ? i.comments + (i.comments === 1 ? ' comment' : ' comments') : '',
  i.joined?.length ? i.joined.length + (i.data.places ? ' of ' + i.data.places : '') + ' signed up' : ''].filter(Boolean).map(t => '<span>' + esc(t) + '</span>').join('');

// ---- Answering in place
export function answer(s, i, full) {
  let out = '';
  const off = !i.live || app.S.preview;
  if (i.votes !== undefined) {
    const max = Math.max(1, i.votes);
    out += '<div class="options" role="group" aria-label="' + esc(i.data.title) + '">' + i.data.options.map((o, n) =>
      '<button type="button" data-do="vote" data-id="' + i.id + '" data-v="' + n + '" aria-pressed="' + (i.myVote === n) + '"' + (off ? ' disabled' : '') + '>' +
      (i.tally ? '<i data-css="width:' + Math.round(i.tally[n] / max * 100) + '%"></i>' : '') + '<span>' + esc(o) + '</span>' + (i.tally ? '<b>' + i.tally[n] + '</b>' : '') + '</button>').join('') + '</div>' +
      (i.tally ? '' : '<p class="hint">You see the results after you vote.</p>');
  }
  if (i.data.options && s.acts.includes('quiz')) {
    const known = i.myQuiz !== undefined || !i.live ? i.data.correct : undefined;
    out += '<div class="options">' + i.data.options.map((o, n) => '<button type="button" data-do="quiz" data-id="' + i.id + '" data-v="' + n + '" class="' + (known === n + 1 ? 'right' : i.myQuiz === n ? 'wrong' : '') + '"' + (i.myQuiz !== undefined || off ? ' disabled' : '') + '><span>' + esc(o) + '</span>' + (known === n + 1 ? icon('check') : '') + '</button>').join('') + '</div>' +
      (i.myQuiz !== undefined ? '<p class="hint">' + (i.myQuiz === known - 1 ? 'Right. ' : 'Not this time. ') + i.quiz[0] + ' of ' + i.quiz[1] + ' got it.</p>' + rich(i.data.answer) : '');
  }
  if (i.rated !== undefined) {
    out += i.rated || off ? '<p class="hint">' + (i.rated ? 'Thank you, your answer is in. ' : '') + '</p>' :
      '<form data-form="pulse" data-id="' + i.id + '" class="rate"><fieldset><legend class="sr">Your rating</legend>' + [1, 2, 3, 4, 5].map(n => '<label><input type="radio" name="value" value="' + n + '" required><span>' + n + '</span></label>').join('') + '</fieldset><p class="ends"><span>' + esc(i.data.low || 'Not at all') + '</span><span>' + esc(i.data.high || 'Very much') + '</span></p>' +
      '<label class="sr" for="note-' + i.id + '">Comment without your name</label><input id="note-' + i.id + '" name="note" maxlength="1000" placeholder="Comment, without your name (optional)"><button class="main">Send</button></form>';
    out += i.scores ? '<div class="bars">' + i.scores.map((n, k) => '<div><span>' + (k + 1) + '</span><i><b data-css="width:' + Math.round(n / i.ratings * 100) + '%"></b></i><span>' + n + '</span></div>').join('') + '</div><p class="hint">Average ' + number(i.scores.reduce((t, n, k) => t + n * (k + 1), 0) / i.ratings) + ' from ' + i.ratings + ' answers.</p>' +
      (full && i.notes?.length ? '<h3>Comments</h3><ul class="notes">' + i.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '')
      : '<p class="hint">' + i.ratings + ' answered. Results appear from ' + app.S.settings.pulseMin + ' answers. Names are never stored with them.</p>';
  }
  return out;
}

/** A tile may point deeper into an app than its front page. */
export const sameApp = (a, b) => { try { return new URL(a).origin === new URL(b).origin; } catch { return false; } };

// ---- One entry in a list, by layout
export function entry(s, i, compact) {
  const link = (inner, cls) => '<button type="button" class="' + cls + '" data-do="open" data-id="' + i.id + '">' + inner + '</button>';
  const d = i.data, extra = flags(i), sel = s.fields.filter(f => f.type === 'select' && d[f.key] && f.key !== 'level').map(f => badge(d[f.key], toneOf(d[f.key]))).join('');
  const interactive = i.votes !== undefined || i.rated !== undefined || (d.options && s.acts.includes('quiz'));
  if (interactive) return '<article class="entry ask">' + link('<strong>' + esc(d.title) + '</strong>', 'title') + '<div class="flags">' + extra + '</div>' + answer(s, i) + '</article>';
  switch (s.layout) {
    case 'stat': {
      const good = d.target === undefined ? null : d.better === 'Lower' ? d.value <= d.target : d.value >= d.target;
      const share = d.target ? Math.max(0, Math.min(100, d.better === 'Lower' ? d.target / Math.max(d.value, 1e-9) * 100 : d.value / d.target * 100)) : 0;
      return '<article class="entry stat">' + link('<span>' + esc(d.title) + '</span><b>' + esc(number(d.value)) + '<small>' + esc(d.unit ?? '') + '</small></b>', 'plain') +
        (d.target !== undefined ? '<div class="meter"><i class="' + (good ? 'ok' : 'warn') + '" data-css="width:' + share + '%"></i></div><small>' + (good ? 'On target' : 'Target') + ' ' + esc(number(d.target)) + ' ' + esc(d.unit ?? '') + (d.better === 'Lower' ? ' or lower' : '') + '</small>' : '') + extra + '</article>';
    }
    case 'counter': return '<article class="entry counter">' + link('<b>' + (d.date ? Math.max(0, daysBetween(d.date, app.S.today)) : '–') + '</b><span>days since ' + esc(d.title.replace(/^days (since|without)\s*/i, '')) + '</span>', 'plain') + (d.best ? '<small>Best run ' + esc(number(d.best)) + ' days</small>' : '') + extra + '</article>';
    case 'tiles': {
      const down = d.link && app.suite.some(a => a.open === false && sameApp(a.url, d.link));
      const inner = '<strong>' + esc(d.title) + '</strong><small>' + esc(d.note ?? plain(d.body, 60)) + (down ? '<b>Not running right now</b>' : '') + '</small>';
      return '<article class="entry tile">' + (d.link && !s.acts.includes('steps') ? '<a href="' + esc(d.link) + '" target="_blank" rel="noopener noreferrer">' + inner + '</a>' + (i.manage ? on(i, '', 'open', { ic: 'edit', cls: 'mini', 'aria-label': 'Change ' + d.title }) : '') : link(inner, 'plain')) + extra + '</article>';
    }
    case 'dates': return '<article class="entry dated' + (d.date && d.date < app.S.today ? ' past' : '') + '">' + (d.date ? dateBlock(d.date) : '') + '<div>' + link('<strong>' + esc(d.title) + '</strong>', 'title') +
      '<small>' + [d.date === app.S.today ? 'Today' : d.date === addDays(app.S.today, 1) ? 'Tomorrow' : d.date ? day(d.date, { month: undefined, day: undefined, weekday: 'long' }) : '', clocks(d.time, d.end), d.place, d.price, d.host && nameOf(d.host), d.note, d.site && placeName('sites', d.site)].filter(Boolean).map(esc).join(' · ') + '</small>' + (compact ? '' : '<p class="meta">' + counts(s, i) + '</p>') + sel + extra + '</div></article>';
    case 'accordion': if (!compact) return '<details class="entry fold" data-keep="' + i.id + '"' + (app.open?.has(i.id) ? ' open' : '') + '><summary>' + esc(d.title) + extra + '</summary><div class="prose">' + s.fields.filter(f => d[f.key] !== undefined && !['topic'].includes(f.key)).map(f => (f.staff ? '<h3>' + esc(f.label) + '</h3>' : f.type === 'text' ? '<b>' + esc(f.label) + ': </b>' : '') + show(f, d[f.key])).join('') + '</div><p class="meta">' + (i.up !== undefined ? on(i, i.up + ' found this useful', 'upvote', { ic: 'thumb', 'aria-pressed': String(i.myUp) }) : '') + '<button type="button" data-do="open" data-id="' + i.id + '">Open</button></p></details>'; break;
    case 'gallery': return '<article class="entry shot">' + link((picture(i) || '<span class="pic blank">' + icon(s.icon) + '</span>') + '<strong>' + esc(d.title) + '</strong>' + (compact ? '' : '<small>' + esc(d.role ?? excerpt(i, 80)) + '</small>'), 'plain') + (compact ? '' : '<p class="meta">' + sel + (d.price ? '<b>' + esc(d.price) + '</b>' : '') + counts(s, i) + '</p>') + extra + '</article>';
    case 'cards': if (!compact) return '<article class="entry card">' + picture(i) + '<div>' + link('<strong>' + esc(d.title) + '</strong>', 'title') + (d.who && s.type === 'kudos' ? '<p class="to">' + avatar(d.who, 'tiny') + esc(nameOf(d.who)) + '</p>' : '') + '<p>' + esc(excerpt(i, 170)) + '</p>' +
      (d.phone ? '<p><b>' + esc(d.phone) + '</b></p>' : '') + (i.done && d.steps ? progress(i) : '') + '<p class="meta">' + sel + '<span>' + byline(s, i) + '</span>' + counts(s, i) + '</p>' + extra + '</div></article>';
  }
  // Compact rows, lists and requests
  const note = s.type === 'kudos' ? nameOf(d.who) + (d.value ? ' · ' + d.value : '') : busy(s) ? [nameOf(i.by), d.week && hoursLine(d.week), d.date && day(d.date) + (d.last && d.last !== d.date ? ' to ' + day(d.last) : '')].filter(Boolean).join(' · ') : excerpt(i, compact ? 80 : 160);
  return '<article class="entry row">' + (compact && d.image && !i.sealed ? picture(i) : s.type === 'kudos' ? avatar(d.who) : '') + '<div>' + link('<strong>' + esc(d.title) + '</strong>', 'title') + '<small>' + esc(note) + '</small>' + (compact ? '' : '<p class="meta">' + sel + (busy(s) ? '' : '<span>' + byline(s, i) + '</span>') + counts(s, i) + '</p>') + '</div>' + (busy(s) ? badge(i.status, toneOf(i.status)) : '') + '<div class="flags">' + extra + '</div></article>';
}
const progress = i => { const n = i.done.filter(d => i.data.steps.includes(d)).length; return '<div class="meter" role="img" aria-label="' + n + ' of ' + i.data.steps.length + ' steps done"><i class="ok" data-css="width:' + Math.round(n / i.data.steps.length * 100) + '%"></i></div><small>' + n + ' of ' + i.data.steps.length + ' done</small>'; };
const table = (s, items) => {
  const cols = s.fields.filter(f => items.some(i => i.data[f.key] !== undefined)).slice(0, 5);
  return '<div class="scroll"><table class="stack"><thead><tr><th>' + esc(s.titleLabel) + '</th>' + cols.map(f => '<th>' + esc(f.label) + '</th>').join('') + '</tr></thead><tbody>' + items.map(i =>
    '<tr><td data-l="' + esc(s.titleLabel) + '"><button type="button" class="title" data-do="open" data-id="' + i.id + '"><strong>' + esc(i.data.title) + '</strong></button>' + flags(i) + '</td>' + cols.map(f => '<td data-l="' + esc(f.label) + '">' + show(f, i.data[f.key], true) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
};

// ---- Things that wait for this person
export function todo() {
  const out = [];
  if (app.S.preview) return out;
  for (const i of app.S.items) {
    const s = sectionOf(i.section);
    if (!s?.on || !i.live || !i.forMe) continue;
    if (i.must && !i.confirmed) s.type === 'alerts' || out.push([i, 'Read and confirm', s.icon]);
    else if (i.votes !== undefined && i.myVote === undefined) out.push([i, 'Vote', s.icon]);
    else if (i.rated === false) out.push([i, 'Rate, without your name', s.icon]);
    else if (s.type === 'start' && i.done && i.data.steps.some(t => !i.done.includes(t))) out.push([i, (i.data.steps.length - i.done.filter(t => i.data.steps.includes(t)).length) + ' steps left', s.icon]);
  }
  return out.sort((a, b) => (b[1][0] === 'R') - (a[1][0] === 'R'));
}
/** Open tasks this person has in the suite's Workflow app. */
export const ownTasks = () => app.S.preview ? [] : app.S.tasks?.list ?? [];
export function toHandle() {
  const out = { pending: [], requests: [], stale: [], chase: [] };
  for (const i of app.S.items) {
    if (!i.manage) continue;
    const s = sectionOf(i.section);
    if (!s?.on) continue;
    if (i.state === 'pending') out.pending.push(i);
    if (busy(s) && !settled(i.status, s.statuses)) out.requests.push(i);
    if (i.live && i.reviewBy && i.reviewBy <= app.S.today) out.stale.push(i);
    if (i.live && i.must) out.chase.push(i);
  }
  return out;
}

// ---- Home
function dayline() {
  const { S } = app, set = S.settings;
  if (!set.dayline) return '';
  const start = set.dayFrom * 60, end = set.dayTo * 60, min = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), marks = [];
  const add = (label, from, to, cls, id) => { if (from) marks.push({ label, from: min(from), to: to ? min(to) : min(from) + 30, text: clocks(from, to), cls, id }); };
  const shift = set.shifts.find(x => x.id === S.me.shift);
  for (const i of S.items) {
    const s = sectionOf(i.section), d = i.data;
    if (i.live && s.on && i.forMe && d.date === S.today && d.time && (['events', 'menu'].includes(s.type) || i.myJoin || (s.type === 'visitors' && d.host === S.me.login))) add(d.title, d.time, d.end, s.type === 'menu' ? 'food' : 'event', i.id);
    for (const b of i.books ?? []) if (b.day === S.today && b.login === S.me.login) add(d.title, b.from, b.to, 'booked', i.id);
  }
  marks.sort((a, b) => a.from - b.from);
  const width = end - start, rows = [], pos = v => Math.max(0, Math.min(100, (v - start) / width * 100));
  const placed = marks.filter(m => m.from < end && m.to > start).map(m => {
    // Labels need room, so short marks reserve at least a fifth of the line.
    const from = Math.min(pos(m.from), 80), to = Math.max(pos(m.to), from + 20);
    let row = rows.findIndex(r => r <= from);
    if (row < 0) row = rows.push(0) - 1;
    rows[row] = to + 0.5;
    return { ...m, x: from, w: to - from, row };
  });
  const now = new Date(), minute = now.getHours() * 60 + now.getMinutes(), hours = [];
  for (let h = set.dayFrom; h < set.dayTo; h += width > 600 ? 2 : 1) hours.push(h);
  const spans = shift ? shift.from < shift.to ? [[min(shift.from), min(shift.to)]] : [[min(shift.from), 1440], [0, min(shift.to)]] : [];
  const next = S.items.filter(i => i.live && i.forMe && sectionOf(i.section).type === 'events' && i.data.date > S.today).sort((a, b) => a.data.date < b.data.date ? -1 : 1)[0];
  return '<section class="dayline" aria-label="Your day"><div class="track" data-css="height:' + (34 + Math.max(1, rows.length) * 40) + 'px">' +
    spans.map(([a, b]) => b > start && a < end ? '<span class="shift" data-css="left:' + pos(a) + '%;width:' + (pos(b) - pos(a)) + '%"></span>' : '').join('') +
    hours.map(h => '<span class="hour" data-css="left:' + pos(h * 60) + '%">' + esc(new Date(2024, 0, 1, h % 24).toLocaleTimeString(undefined, { hour: 'numeric' })) + '</span>').join('') +
    placed.map(m => '<button type="button" class="mark ' + m.cls + '" data-do="open" data-id="' + m.id + '" data-css="left:' + m.x + '%;width:' + m.w + '%;top:' + (30 + m.row * 40) + 'px" title="' + esc(m.text + ' ' + m.label) + '"><b>' + esc(clock(String(Math.floor(m.from / 60)).padStart(2, '0') + ':' + String(m.from % 60).padStart(2, '0'))) + '</b> ' + esc(m.label) + '</button>').join('') +
    (minute >= start && minute <= end ? '<span class="now" data-css="left:' + pos(minute) + '%"><i>Now</i></span>' : '') + '</div>' +
    '<p>' + [shift ? esc(shift.name) + ' shift, ' + esc(clocks(shift.from, shift.to)) : '', placed.length ? '' : 'Nothing with a time on it today.', next ? 'Next: <button type="button" data-do="open" data-id="' + next.id + '">' + esc(next.data.title) + ', ' + esc(day(next.data.date)) + '</button>' : ''].filter(Boolean).join('<span aria-hidden="true"> · </span>') + '</p></section>';
}
export function homeSections() {
  const { S } = app, pins = S.me.prefs.pins ?? [], hide = S.me.prefs.hide ?? [], order = S.settings.homeOrder;
  const rank = s => order.includes(s.id) ? order.indexOf(s.id) : 1000 + s.order;
  return S.sections.filter(s => s.on && s.forMe && ((s.home && !hide.includes(s.id)) || pins.includes(s.id)) && s.type !== 'alerts')
    .sort((a, b) => pins.includes(b.id) - pins.includes(a.id) || rank(a) - rank(b));
}
const party = c => '<article class="entry row">' + avatar(c.login) + '<div><strong>' + esc(nameOf(c.login)) + '</strong><small>' + (c.kind === 'birthday' ? 'Birthday' : c.years + (c.years === 1 ? ' year' : ' years') + ' with us') + ' · ' + (c.day === app.S.today ? 'Today' : day(c.day)) + '</small></div></article>';
function homeCard(s) {
  let inside, count;
  if (s.mode === 'celebrations') { count = app.S.celebrations.length; inside = app.S.celebrations.slice(0, s.homeCount).map(party).join(''); }
  else if (s.mode === 'people') { count = 1; inside = '<form data-form="find-person" class="inline"><label class="sr" for="who">Find a person</label><input id="who" name="q" placeholder="Name, job or skill"><button>Find</button></form>'; }
  else {
    const items = sorted(s, upcoming(s, live(s)).filter(i => !busy(s) || i.mine));
    count = items.length;
    const top = items.slice(0, ['polls', 'pulse', 'trivia'].includes(s.type) ? 1 : s.homeCount);
    inside = s.layout === 'table' && s.type !== 'status' ? top.map(i => entry({ ...s, layout: 'list' }, i, true)).join('')
      : s.type === 'status' ? top.map(i => '<article class="entry row"><div><button type="button" class="title" data-do="open" data-id="' + i.id + '"><strong>' + esc(placeName('sites', i.data.site) || i.data.title) + '</strong></button><small>' + esc(i.data.note ?? i.data.title) + '</small></div>' + badge(i.data.state, toneOf(i.data.state)) + '</article>').join('')
      : s.layout === 'cards' && top[0]?.data.image && !top[0].sealed ? '<div class="lead">' + entry(s, top[0]) + '</div>' + top.slice(1).map(i => entry(s, i, true)).join('')
      : top.map(i => entry(s, i, true)).join('');
  }
  const pinned = (app.S.me.prefs.pins ?? []).includes(s.id);
  return '<section class="panel ' + (s.wide ? 'wide ' : '') + 'as-' + s.layout + '"><header><h2><a href="#s-' + s.id + '">' + icon(s.icon) + esc(s.name) + '</a></h2><details class="menu"><summary aria-label="Card options for ' + esc(s.name) + '">⋯</summary><div>' +
    button(pinned ? 'Stop keeping on top' : 'Keep on top', 'pin', { v: s.id }) + button('Hide from my home page', 'hide', { v: s.id }) + '</div></details></header><div class="inside">' +
    (inside || '<p class="hint">' + (app.S.items.some(i => i.section === s.id && i.live) ? 'Nothing for your ' + esc(app.S.settings.words.team.toLowerCase()) + ' or ' + esc(app.S.settings.words.site.toLowerCase()) + ' right now.' : s.canPost ? 'Nothing here yet. Be the first.' : 'Nothing right now.') + '</p>') + '</div><footer><a href="#s-' + s.id + '">' + (count > s.homeCount ? 'See all ' + count : 'Open') + '</a>' + (s.canPost ? button(s.type === 'timesheets' ? 'Enter hours' : busy(s) ? 'New request' : 'Add', 'new', { v: s.id, ic: 'plus' }) : '') + '</footer></section>';
}
export function homeView() {
  const { S } = app, set = S.settings, h = new Date().getHours(), first = S.me.name.split(' ')[0];
  const hello = set.greeting === 'none' ? set.company : set.greeting === 'custom' && set.welcome ? set.welcome.replaceAll('{name}', first) : (h < 5 ? 'Still up, ' : h < 12 ? 'Good morning, ' : h < 18 ? 'Good afternoon, ' : 'Good evening, ') + first;
  const wait = todo(), tasks = ownTasks(), all = wait.length + tasks.length, hidden = S.me.prefs.hide?.length;
  return '<div class="hero' + (set.cover ? ' photo' : '') + '">' + (set.cover ? '<img src="' + esc(app.fileUrl(set.cover)) + '" alt="">' : '') + '<div><h1>' + esc(hello) + '</h1><p>' + esc(day(S.today, { weekday: 'long', month: 'long' })) + (set.tagline ? ' · ' + esc(set.tagline) : '') + '</p>' + dayline() + '</div></div>' +
    (all ? '<section class="wait" aria-label="Waiting for you"><h2>' + (all === 1 ? 'One thing needs you' : all + ' things need you') + '</h2><div>' + wait.slice(0, 6).map(([i, what, ic]) => '<button type="button" data-do="open" data-id="' + i.id + '">' + icon(ic) + '<span><b>' + esc(i.data.title) + '</b><small>' + esc(what) + '</small></span></button>').join('') + (wait.length > 6 ? '<p class="hint">and ' + (wait.length - 6) + ' more after these</p>' : '') +
      tasks.slice(0, 6).map(t => '<a href="' + esc(app.S.tasks.url) + '" target="_blank" rel="noopener noreferrer">' + icon('check') + '<span><b>' + esc(t.title) + '</b><small>Workflow' + (t.due ? ', ' + (t.due < S.today ? 'was due ' : 'due ') + esc(day(t.due.slice(0, 10))) : '') + '</small></span></a>').join('') +
      (tasks.length > 6 ? '<p class="hint">and ' + (tasks.length - 6) + ' more in Workflow</p>' : '') + '</div></section>' : '') +
    '<div class="home" data-columns="' + set.columns + '">' + homeSections().map(homeCard).join('') + '</div>' + (hidden ? '<p class="hint">You hid ' + hidden + (hidden === 1 ? ' card. ' : ' cards. ') + button('Show them again', 'unhide', { cls: 'link' }) + '</p>' : '');
}
/** A confirmed alert stays on the home page and leaves the others. An emergency stays everywhere. */
export function alertsView(home) {
  const items = app.S.items.filter(i => i.live && i.forMe && sectionOf(i.section).type === 'alerts' && sectionOf(i.section).on && (home || !i.confirmed || i.data.level === 'Emergency'));
  const rank = ['Emergency', 'Warning', 'Information'];
  return items.sort((a, b) => rank.indexOf(a.data.level) - rank.indexOf(b.data.level)).map(i => '<div class="alert ' + (i.data.level === 'Emergency' ? 'bad' : i.data.level === 'Warning' ? 'warn' : '') + '"' + (i.data.level === 'Emergency' ? ' role="alert"' : '') + '>' + icon('siren') + '<div><strong>' + esc(i.data.title) + '</strong><span>' + esc(plain(i.data.body, 160)) + '</span></div>' + (i.must && !i.confirmed ? on(i, 'I’ve read this', 'confirm') : '') + '<button type="button" data-do="open" data-id="' + i.id + '">Details</button></div>').join('');
}

// ---- A section page
const chipField = s => s.fields.find(f => f.key === 'topic') ?? s.fields.find(f => f.type === 'select' && f.key !== 'level' && f.key !== 'better');
export function sectionView(s) {
  if (s.mode === 'people') return peopleView(s);
  const { S } = app;
  const head = '<header class="page"><div><h1>' + icon(s.icon) + esc(s.name) + '</h1>' + (s.intro ? '<div class="intro">' + rich(s.intro) + '</div>' : '') + (s.on ? '' : '<p class="hint">Switched off. Only administrators see this page.</p>') + '</div><div class="tools">' +
    (s.type === 'timesheets' && s.manage && !S.preview ? button('File for Payroll', 'hours-file', { v: s.id, ic: 'file' }) : '') + (S.me.role === 'admin' && !S.preview ? button('Options', 'section-edit', { v: s.id, ic: 'gear' }) : '') + (s.canPost ? button(s.type === 'timesheets' ? 'Enter hours' : busy(s) ? 'New request' : 'Add', 'new', { v: s.id, ic: 'plus', cls: 'main' }) : '') + '</div></header>';
  if (s.mode === 'celebrations') return head + '<section class="panel"><div class="inside">' + (S.celebrations.map(party).join('') || '<p class="hint">Nothing in the next 45 days. People can share their birthday under their name.</p>') + '</div></section>';
  const all = S.items.filter(i => i.section === s.id), manage = s.manage && !S.preview;
  const past = i => s.layout === 'dates' && i.data.date && i.data.date < S.today;
  const tabs = busy(s) ? (manage ? { open: ['Open', i => i.status !== s.statuses.at(-1)], done: ['Finished', i => i.status === s.statuses.at(-1)], mine: ['Sent by me', i => i.mine] } : { open: ['Mine', () => true] })
    : { open: ['Now', i => (i.live || (i.mine && i.state === 'pending')) && !past(i)], ...(all.some(i => i.live && past(i)) ? { past: ['Earlier', i => i.live && past(i)] } : {}), ...(manage ? { waiting: ['Waiting', i => i.state === 'pending'], later: ['Drafts and later', i => i.state === 'draft' || (i.state === 'live' && i.from > S.today)], old: ['Ended', i => i.state === 'archived' || (i.state === 'live' && i.until && i.until < S.today)] } : {}) };
  const tab = tabs[app.tab[s.id]] ? app.tab[s.id] : 'open', chip = chipField(s), q = (app.filter[s.id]?.q ?? '').toLowerCase(), c = app.filter[s.id]?.c ?? '';
  const inTab = all.filter(tabs[tab][1]), chips = chip ? [...new Set(inTab.map(i => i.data[chip.key]).filter(Boolean))].sort() : [];
  let items = sorted(s, inTab.filter(i => (!c || i.data[chip?.key] === c) && (!q || JSON.stringify(Object.values(i.data)).toLowerCase().includes(q))));
  if (tab === 'past') items = items.reverse();
  return head + (Object.keys(tabs).length > 1 ? '<div class="tabs" role="group" aria-label="Show">' + Object.entries(tabs).map(([k, [label, fn]]) => { const n = all.filter(fn).length; return button(label + (n ? ' <small>' + n + '</small>' : ''), 'tab', { v: k, s: s.id, 'aria-pressed': String(k === tab) }); }).join('') + '</div>' : '') +
    (inTab.length > 5 || q || c ? '<div class="filters"><label class="sr" for="filter">Filter this page</label><input id="filter" type="search" data-filter="' + s.id + '" value="' + esc(app.filter[s.id]?.q ?? '') + '" placeholder="Filter this page">' + (chips.length > 1 ? chips.map(v => button(esc(v), 'chip', { v, s: s.id, 'aria-pressed': String(v === c) })).join('') : '') + '</div>' : '') +
    (items.length ? s.layout === 'table' && !busy(s) ? '<section class="panel">' + table(s, items) + '</section>' : '<div class="entries as-' + (busy(s) ? 'list' : s.layout) + '">' + items.map(i => entry(busy(s) ? { ...s, layout: 'list' } : s, i)).join('') + '</div>'
      : '<div class="empty">' + icon(s.icon) + '<p>' + (q || c ? 'Nothing matches that filter.' : tab !== 'open' ? 'Nothing here.' : s.canPost ? (busy(s) ? 'No requests yet. ' : 'Nothing here yet. Add the first one.') : 'Nothing here yet.') + '</p></div>') +
    (s.anon === 'always' ? '<form class="panel track" data-form="track"><h2>Follow up on a report</h2><p>Enter the code you got when you sent it.</p><div class="inline"><label class="sr" for="code">Report code</label><input id="code" name="code" autocomplete="off" required placeholder="16 letters and digits"><button>Look up</button></div></form>' : '');
}

// ---- Directory
export function peopleView(s) {
  const { S } = app, set = S.settings, q = (app.filter.people?.q ?? '').toLowerCase(), chart = app.tab.people === 'chart', mine = S.people.filter(p => p.active);
  const found = mine.filter(p => q.split(/\s+/).every(w => [p.name, p.title, p.askme, p.phone, p.email, placeName('teams', p.team), placeName('sites', p.site)].join(' ').toLowerCase().includes(w)));
  const line = p => '<button type="button" class="human" data-do="person" data-id="' + esc(p.login) + '">' + avatar(p.login) + '<span><strong>' + esc(p.name) + '</strong><small>' + esc([p.title, placeName('teams', p.team), placeName('sites', p.site)].filter(Boolean).join(' · ')) + '</small>' + (p.askme && !chart ? '<small class="askme">Ask me about ' + esc(p.askme) + '</small>' : '') + '</span></button>';
  const below = new Map();
  for (const p of mine) if (p.boss) below.get(p.boss)?.push(p) ?? below.set(p.boss, [p]);
  const branch = p => '<li>' + line(p) + (below.has(p.login) ? '<ul>' + below.get(p.login).map(branch).join('') + '</ul>' : '') + '</li>';
  return '<header class="page"><div><h1>' + icon(s.icon) + esc(s.name) + '</h1>' + (s.intro ? rich(s.intro) : '') + '</div><div class="tools">' + (set.show.boss ? button('List', 'people-tab', { v: 'list', 'aria-pressed': String(!chart) }) + button('Who reports to whom', 'people-tab', { v: 'chart', 'aria-pressed': String(chart) }) : '') + '</div></header>' +
    (chart ? '<section class="panel tree"><ul>' + mine.filter(p => !p.boss || !who(p.boss)?.active).map(branch).join('') + '</ul></section>'
      : '<div class="filters"><label class="sr" for="filter">Find a person</label><input id="filter" type="search" data-filter="people" value="' + esc(app.filter.people?.q ?? '') + '" placeholder="Name, job, ' + esc(set.words.site.toLowerCase()) + ' or skill"></div>' + (found.length ? '<div class="humans">' + found.map(line).join('') + '</div>' : '<div class="empty"><p>Nobody matches. Try a skill, such as “Spanish”.</p></div>'));
}
export function personView(login) {
  const p = who(login), { S } = app;
  if (!p) return '<header><h2>Former coworker</h2></header>';
  const rows = [[S.settings.words.team, placeName('teams', p.team)], [S.settings.words.site, placeName('sites', p.site)], ['Shift', placeName('shifts', p.shift)], ['Phone', p.phone && '<a href="tel:' + esc(p.phone.replace(/[^\d+]/g, '')) + '">' + esc(p.phone) + '</a>', true], ['E-mail', p.email && '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>', true],
    ['Reports to', p.boss && show({ type: 'person' }, p.boss), true], ['Here since', p.start && day(p.start, { weekday: undefined, year: 'numeric', month: 'long' })], ['Ask me about', p.askme]].filter(r => r[1]);
  const kudos = S.items.filter(i => sectionOf(i.section)?.type === 'kudos' && i.data.who === login && i.live);
  return '<header class="who">' + avatar(login, 'big') + '<div><h2>' + esc(p.name) + '</h2><p>' + esc(p.title) + '</p></div></header><dl>' + rows.map(([k, v, html]) => '<div><dt>' + esc(k) + '</dt><dd>' + (html ? v : esc(v)) + '</dd></div>').join('') + '</dl>' +
    (kudos.length ? '<h3>Kudos</h3>' + kudos.slice(0, 5).map(i => entry(sectionOf(i.section), i, true)).join('') : '');
}

// ---- One entry in full
export function itemView(i) {
  const s = sectionOf(i.section), { S } = app, d = i.data, act = !S.preview, id = ' data-id="' + i.id + '"';
  const skip = new Set(['steps', 'options', 'correct', 'low', 'high', ...(s.acts.includes('quiz') ? ['answer'] : [])]);
  const small = s.fields.filter(f => !skip.has(f.key) && d[f.key] !== undefined && !['long', 'image', 'lines', 'file', 'week'].includes(f.type));
  const large = s.fields.filter(f => d[f.key] !== undefined && (['long', 'file', 'week'].includes(f.type) || (f.type === 'lines' && f.key !== 'options' && !i.done)) && !(skip.has(f.key) && f.type !== 'lines'));
  const talkList = (list) => '<div class="talk">' + list.map(n => '<div class="' + (n.side === 'staff' ? 'staff' : '') + '"><b>' + esc(n.by ? nameOf(n.by) : n.side === 'staff' ? 'Reply' : 'Sender') + '</b> <small>' + esc(day(n.day)) + '</small>' + rich(n.text) + '</div>').join('') + '</div>';
  let out = '<header><p class="crumb">' + icon(s.icon) + esc(s.name) + '</p><h2 id="item-title">' + esc(d.title) + '</h2><p class="meta"><span>' + byline(s, i) + '</span>' + flags(i) + (busy(s) ? badge(i.status, toneOf(i.status)) : '') + '</p></header>' +
    (d.image && !i.sealed ? '<img class="full" src="' + esc(app.fileUrl(d.image)) + '" alt="">' : '') +
    (small.length ? '<dl>' + small.map(f => '<div><dt>' + esc(f.label) + '</dt><dd>' + show(f, d[f.key]) + '</dd></div>').join('') + '</dl>' : '') +
    (i.sealed ? '<div class="empty">' + icon('lock') + '<p>This envelope opens on ' + esc(day(d.opens, { year: 'numeric', month: 'long' })) + ', in ' + daysBetween(S.today, d.opens) + ' days.</p></div>' : '') +
    large.map(f => (f.key !== 'body' ? '<h3>' + esc(f.label) + '</h3>' : '') + '<div class="prose">' + show(f, d[f.key]) + '</div>').join('') + answer(s, i, true);
  if (i.done && d.steps) out += '<h3>Steps</h3><div class="steps">' + d.steps.map((t, n) => '<label><input type="checkbox" data-step="' + n + '"' + id + (i.done.includes(t) ? ' checked' : '') + (act ? '' : ' disabled') + '><span>' + rich(t) + '</span></label>').join('') + '</div><p class="hint">Only you see your check marks.</p>';
  if (i.books) out += '<h3>Reserved</h3>' + (i.books.length ? '<ul class="books">' + i.books.map(b => '<li><span><b>' + esc(day(b.day)) + '</b> ' + esc(clocks(b.from, b.to)) + ' · ' + esc(nameOf(b.login)) + (b.note ? ' · ' + esc(b.note) : '') + '</span>' + ((b.login === S.me.login || i.manage) && act ? button('Cancel', 'unbook', { v: b.id }) : '') + '</li>').join('') + '</ul>' : '<p class="hint">Nothing reserved. It’s all yours.</p>') +
    (act && i.live ? '<form data-form="book"' + id + ' class="fields three"><label>Day<input type="date" name="day" required min="' + S.today + '" value="' + S.today + '"></label><label>From<input type="time" name="from" required value="09:00"></label><label>To<input type="time" name="to" required value="10:00"></label><label class="all">What for (optional)<input name="note" maxlength="120"></label><button class="main">Reserve</button></form>' : '');
  if (busy(s)) out += (i.decided ? '<p class="hint">' + esc(i.status) + ' by ' + esc(nameOf(i.decided.by)) + ', ' + esc(new Date(i.decided.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + '.</p>' : '') + (i.talk.length ? '<h3>Conversation</h3>' + talkList(i.talk) : '') + '<form data-form="reply"' + id + ' class="fields">' + (i.manage ? '<label>Status<select name="status">' + s.statuses.map(o => '<option' + (o === i.status ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select></label>' : '') + '<label class="all">Message<textarea name="text" rows="3" maxlength="4000"></textarea></label><button class="main">' + (i.manage ? 'Save' : 'Send') + '</button></form>';
  if (act && i.live && !busy(s)) {
    out += '<div class="acts">' + (i.must && i.forMe ? i.confirmed ? '<span class="badge ok">' + 'You confirmed this</span>' : on(i, 'I’ve read this', 'confirm', { cls: 'main', ic: 'check' }) : '') +
      (i.joined ? on(i, i.myJoin ? 'Signed up. Leave' : esc(s.joinLabel), 'join', { cls: i.myJoin ? '' : 'main', disabled: !i.myJoin && !!d.places && i.joined.length >= d.places }) : '') +
      (i.up !== undefined ? on(i, String(i.up), 'upvote', { ic: 'thumb', 'aria-pressed': String(i.myUp), 'aria-label': 'Thumbs up, ' + i.up }) : '') +
      (i.react ? reactions.map(e => '<button type="button" class="emoji" data-do="react" data-v="' + e + '"' + id + ' aria-pressed="' + (i.myReact === e) + '" aria-label="React with ' + e + '">' + e + (i.react[e] ? ' <b>' + i.react[e] + '</b>' : '') + '</button>').join('') : '') + '</div>';
  }
  if (i.joined?.length) out += '<h3>' + i.joined.length + (d.places ? ' of ' + d.places : '') + ' signed up</h3><p class="faces">' + i.joined.map(l => show({ type: 'person' }, l)).join('') + '</p>';
  if (i.comments !== undefined) {
    const all = app.comments[i.id];
    out += '<h3>Comments</h3><div class="talk">' + (all ? all.map(c => '<div>' + avatar(c.by, 'tiny') + '<b>' + esc(nameOf(c.by)) + '</b> <small>' + esc(new Date(c.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '</small>' + ((c.by === S.me.login || i.manage) && act ? on(i, 'Remove', 'uncomment', { cls: 'link', v: c.id }) : '') + rich(c.text) + '</div>').join('') || '<p class="hint">No comments yet.</p>' : '<p class="hint">Loading…</p>') + '</div>' +
      (act && i.live ? '<form data-form="comment"' + id + ' class="inline"><label class="sr" for="comment">Your comment</label><input id="comment" name="text" maxlength="2000" required placeholder="Add a comment"><button>Send</button></form>' : '');
  }
  if (i.manage && act) out += (i.confirms ? '<p class="hint">' + confirmText(i) + ' ' + on(i, 'See who', 'chase', { cls: 'link' }) + '</p>' : '') + (i.reviewBy ? '<p class="hint">Check again by ' + esc(day(i.reviewBy, { year: 'numeric' })) + '. ' + on(i, 'Still correct', 'reviewed', { cls: 'link' }) + '</p>' : '');
  if ((i.manage || i.mine) && act) out += '<footer class="own">' + (i.state === 'pending' && i.manage ? on(i, 'Publish', 'state', { cls: 'main', v: 'live' }) : '') +
    (busy(s) ? '' : on(i, 'Change', 'edit', { ic: 'edit' })) + (i.manage && !busy(s) && i.state !== 'archived' ? on(i, 'Archive', 'state', { v: 'archived' }) : '') + (i.manage || !busy(s) ? on(i, 'Remove', 'remove', { cls: 'danger' }) : '') + '</footer>';
  return out;
}
/** Who should confirm: everyone active whom the section and the entry are meant for. */
export function readers(i) {
  const s = sectionOf(i.section), fits = (p, a) => !a || ((!a.sites.length || a.sites.includes(p.site)) && (!a.teams.length || a.teams.includes(p.team)));
  return app.S.people.filter(p => p.active && fits(p, i.audience) && fits(p, s.audience));
}
export const confirmText = i => { const all = readers(i), n = all.filter(p => i.confirms.some(c => c.login === p.login)).length; return n + ' of ' + all.length + ' confirmed.'; };

// ---- Search across everything
export function searchView() {
  const q = app.find.trim().toLowerCase(), { S } = app;
  let out = '<header class="page"><div><h1>Search</h1></div></header><div class="filters"><label class="sr" for="find">Search the portal</label><input id="find" type="search" value="' + esc(app.find) + '" placeholder="A person, policy, form, question…"></div>';
  if (q.length < 2) return out + '<p class="hint">Type at least two letters.</p>';
  const words = q.split(/\s+/), hit = t => words.every(w => t.includes(w));
  const people = S.sections.some(s => s.mode === 'people' && s.on) ? S.people.filter(p => p.active && hit([p.name, p.title, p.askme, placeName('teams', p.team), placeName('sites', p.site)].join(' ').toLowerCase())) : [];
  const pages = S.sections.filter(s => s.on && hit((s.name + ' ' + s.intro).toLowerCase()));
  const items = S.items.filter(i => i.live && sectionOf(i.section).on).map(i => { const title = i.data.title.toLowerCase(), all = title + ' ' + Object.values(i.data).join(' ').toLowerCase() + ' ' + sectionOf(i.section).name.toLowerCase(); return [i, hit(title) ? 2 : hit(all) ? 1 : 0]; }).filter(r => r[1]).sort((a, b) => b[1] - a[1]).slice(0, 40);
  if (pages.length) out += '<div class="results pages">' + pages.map(s => '<a href="#s-' + s.id + '">' + icon(s.icon) + esc(s.name) + '</a>').join('') + '</div>';
  if (people.length) out += '<h2>People</h2><div class="humans">' + people.slice(0, 9).map(p => '<button type="button" class="human" data-do="person" data-id="' + esc(p.login) + '">' + avatar(p.login) + '<span><strong>' + esc(p.name) + '</strong><small>' + esc([p.title, placeName('sites', p.site)].filter(Boolean).join(' · ')) + '</small></span></button>').join('') + '</div>';
  if (items.length) out += '<h2>Entries</h2><div class="entries as-list">' + items.map(([i]) => { const s = sectionOf(i.section); return '<article class="entry row">' + icon(s.icon) + '<div><button type="button" class="title" data-do="open" data-id="' + i.id + '"><strong>' + esc(i.data.title) + '</strong></button><small>' + esc(s.name + (i.data.body && !i.sealed ? ' · ' + plain(i.data.body, 100) : '')) + '</small></div></article>'; }).join('') + '</div>';
  return out + (pages.length + people.length + items.length ? '' : '<div class="empty"><p>Nothing found for “' + esc(app.find) + '”.</p></div>');
}
export const navGroups = () => groups.map(([id]) => [id, app.S.settings.groups[id], app.S.sections.filter(s => s.on && s.group === id && (s.forMe || s.manage))]).filter(g => g[2].length);

