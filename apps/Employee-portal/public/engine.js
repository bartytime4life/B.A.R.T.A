// The rules of the portal: who sees what, who may change what, and what gets stored.
// It knows nothing about files, HTTP or passwords, so the server (server.mjs) and
// the offline example (docs/demo.html) run exactly the same rules.
import { types, typeById, blueprints, looks, layouts, abilities, fieldTypes, offKinds, groups, choices, publicFields } from './catalog.js';

export class Problem extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function need(ok, message, status) {
  if (!ok) throw new Problem(message, status);
}

const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
export function newId(length = 12) {
  let s = '';
  while (s.length < length)
    for (const n of globalThis.crypto.getRandomValues(new Uint8Array(length * 2)))
      if (n < 248 && s.length < length) s += letters[n % 31];
  return s;
}
export const localDay = (d = new Date()) =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const addDays = (day, n) => {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return localDay(d);
};
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

const isDay = s => typeof s === 'string' && /^(19|20|21)\d\d-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const weekdayOf = s => new Date(s + 'T00:00:00Z').getUTCDay();
/** The first day of the week that a day belongs to. */
export const weekStarting = (day, first) => addDays(day, -((weekdayOf(day) - first + 7) % 7));
export const weekHours = week => week.days.reduce((n, d) => [n[0] + (d.work ?? 0), n[1] + (d.off ?? 0)], [0, 0]).map(n => n / 100);
const isTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const isLink = s => typeof s === 'string' && s.length <= 500 && /^(https?:\/\/[^\s]+|mailto:[^\s]+|tel:[+\d() .-]+)$/i.test(s);
const text = (v, label, max = 160, required = false) => {
  need(v === undefined || v === null || typeof v === 'string' || typeof v === 'number', 'Check ' + label + '.');
  const s = String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
  need(!required || s, 'Fill in ' + label + '.');
  need(s.length <= max, label + ' is too long. Use up to ' + max + ' characters.');
  return s;
};
const pick = (v, list, label) => { need(list.includes(v), 'Choose ' + label + '.'); return v; };
const whole = (v, min, max, label) => {
  const n = Number(v);
  need(Number.isInteger(n) && n >= min && n <= max, label + ' must be a whole number from ' + min + ' to ' + max + '.');
  return n;
};
const object = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const list = (v, max, label) => { need(Array.isArray(v) && v.length <= max, 'Check ' + label + '.'); return v; };
const lines = (v, label, max = 60) => {
  const all = (Array.isArray(v) ? v : String(v ?? '').split('\n')).map(s => text(s, label, 300)).filter(Boolean);
  need(all.length <= max, label + ' has too many lines. Use up to ' + max + '.');
  need(new Set(all).size === all.length, label + ' has the same line twice.');
  return all;
};
export const unique = a => [...new Set(a)];
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

export const reactions = ['👍', '❤️', '🎉', '😂', '💡', '🙏'];
/** A request nobody has to act on any more. */
export const settled = (status, statuses) => status === statuses.at(-1) || ['Approved', 'Declined', 'Paid', 'Returned'].includes(status);
export const roles = { admin: 'Administrator', editor: 'Editor', member: 'Employee' };

const defaultSettings = () => ({
  company: 'Our company', name: 'Employee portal', tagline: '', logo: '',
  look: 'mill', accent: '', font: 'sturdy', corners: 'soft', tone: 'auto', density: 'roomy', columns: 2,
  greeting: 'day', welcome: '', cover: '',
  dayline: true, dayFrom: 6, dayTo: 20,
  words: { site: 'Site', team: 'Team' },
  sites: [], teams: [], shifts: [], values: ['Safety first', 'Helps others', 'Owns the problem', 'Better every day'],
  groups: Object.fromEntries(groups.map(([id, name]) => [id, name])),
  show: Object.fromEntries(Object.keys(publicFields).map(k => [k, k !== 'start'])),
  pulseMin: 5, homeOrder: [],
  mail: { alerts: false, requests: false },
  screen: { key: '', seconds: 12, site: '', clock: true, message: '' },
});

export function sectionFrom(type, more = {}) {
  const t = typeById[type];
  return {
    type, name: t.name, icon: t.icon, group: t.group, intro: '', on: false,
    layout: t.layout ?? 'list', acts: [...t.acts ?? []], joinLabel: t.joinLabel ?? 'Sign up',
    post: t.post ?? 'editors', approve: !!t.approve, ack: t.ack ?? 'off', anon: t.anon ?? 'off', tasks: false,
    home: !!t.home, homeCount: 3, wide: false, screen: !!t.board, review: t.review ?? 0,
    statuses: t.statuses ? [...t.statuses] : [], owners: [], audience: { sites: [], teams: [] }, ...(type === 'timesheets' ? { weekStart: 1 } : {}), ...more,
  };
}

/** @param tables {get(kind,id), put(kind,id,value), del(kind,id), all(kind)} */
export function createEngine(tables, { now = () => new Date(), notify = () => {} } = {}) {
  const { get, put, del, all } = tables;
  const today = () => localDay(now());
  const stamp = () => now().toISOString();
  const settings = () => ({ ...defaultSettings(), ...get('meta', 'settings') });
  const ready = () => !!get('meta', 'settings');
  const sections = () => all('section').sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
  const person = login => all('user').find(u => u.login === login);
  const log = (user, what, about = '') => {
    const id = String(Date.parse(stamp())).padStart(15, '0') + newId(4);
    put('log', id, { id, at: stamp(), by: user.login, what, about });
  };

  // ---- Permissions
  const isAdmin = u => u.role === 'admin';
  const modeOf = s => s.type === 'custom' ? 'posts' : typeById[s.type].mode ?? 'posts';
  const canManage = (u, s) => isAdmin(u) || s.owners.includes(u.login) ||
    (u.role === 'editor' && modeOf(s) !== 'requests' && !s.owners.length);
  const inAudience = (u, a) => (!a.sites.length || a.sites.includes(u.site)) && (!a.teams.length || a.teams.includes(u.team));
  const seesSection = (u, s) => s.on && (inAudience(u, s.audience) || canManage(u, s));
  const isLive = i => i.state === 'live' && (!i.from || i.from <= today()) && (!i.until || i.until >= today());
  const seesItem = (u, s, i) => modeOf(s) === 'requests' ? canManage(u, s) || i.by === u.login
    : canManage(u, s) || (i.by && i.by === u.login) || (isLive(i) && inAudience(u, i.audience));
  // A report without a name never leaves the portal: a task or an e-mail would show when it was sent.
  const mayTell = s => modeOf(s) === 'requests' && s.anon === 'off';
  const fieldsOf = s => s.type === 'custom' ? s.fields : typeById[s.type].fields;

  function access(u, id) {
    const i = get('item', String(id ?? ''));
    need(i, 'That entry is no longer there. Refresh the page.', 404);
    const s = get('section', i.section);
    need(seesSection(u, s) && seesItem(u, s, i), 'That entry is no longer there. Refresh the page.', 404);
    return { i, s, manage: canManage(u, s) };
  }

  // ---- Reading
  function shape(u, s, i, answers) {
    const manage = canManage(u, s), mine = !!i.by && i.by === u.login;
    const mineOf = kind => answers.find(r => r.kind === kind && r.login === u.login)?.value;
    const count = kind => answers.filter(r => r.kind === kind).length;
    const data = { ...i.data };
    const has = act => s.acts.includes(act);
    const out = {
      id: i.id, section: s.id, data, by: i.by, at: i.at, edited: i.edited, state: i.state, from: i.from, until: i.until,
      audience: i.audience, pin: i.pin, must: i.must, live: isLive(i), mine, manage, forMe: inAudience(u, i.audience) && inAudience(u, s.audience),
    };
    if (manage && s.review) out.reviewBy = addDays(i.reviewed, s.review * 30);
    if (i.anon) out.anon = true;
    if (s.type === 'capsule' && data.opens > today()) { out.sealed = true; delete data.body; delete data.image; }
    if (has('react')) {
      out.react = {};
      for (const r of answers) if (r.kind === 'react') out.react[r.value] = (out.react[r.value] ?? 0) + 1;
      out.myReact = mineOf('react');
    }
    if (has('comment')) out.comments = count('comment');
    if (has('upvote')) { out.up = count('up'); out.myUp = !!mineOf('up'); }
    if (has('join')) { out.joined = answers.filter(r => r.kind === 'join').sort((a, b) => a.at < b.at ? -1 : 1).map(r => r.login); out.myJoin = !!mineOf('join'); }
    if (has('steps')) out.done = mineOf('steps') ?? [];
    if (i.must) {
      out.confirmed = answers.some(r => r.kind === 'ack' && r.login === u.login && r.value === i.round);
      if (manage) out.confirms = answers.filter(r => r.kind === 'ack' && r.value === i.round).map(r => ({ login: r.login, at: r.at }));
    }
    if (has('vote')) {
      out.myVote = mineOf('vote');
      out.votes = count('vote');
      if (out.myVote !== undefined || manage || !out.live) out.tally = (data.options ?? []).map((_, n) => answers.filter(r => r.kind === 'vote' && r.value === n).length);
    }
    if (has('quiz')) {
      out.myQuiz = mineOf('quiz');
      if (out.myQuiz === undefined && !manage) { delete data.correct; delete data.answer; }
      else out.quiz = [answers.filter(r => r.kind === 'quiz' && r.value === data.correct - 1).length, count('quiz')];
    }
    if (has('pulse')) {
      out.rated = mineOf('pulsed') === true;
      const scores = all('answer').filter(a => a.item === i.id);
      out.ratings = scores.length;
      if (scores.length >= settings().pulseMin) {
        out.scores = [1, 2, 3, 4, 5].map(n => scores.filter(a => a.score === n).length);
        // Sorted by a random id, so the order says nothing about who wrote what.
        if (manage) out.notes = scores.filter(a => a.note).sort((a, b) => a.id < b.id ? -1 : 1).map(a => a.note);
      }
    }
    if (has('book')) out.books = all('book').filter(b => b.item === i.id && b.day >= today()).sort((a, b) => (a.day + a.from < b.day + b.from ? -1 : 1));
    if (modeOf(s) === 'requests') { out.status = i.status; out.talk = talk(i.id); if (i.decided) out.decided = i.decided; }
    return out;
  }
  const talk = id => all('note').filter(n => n.item === id).sort((a, b) => a.n - b.n).map(({ by, side, day, text }) => ({ by, side, day, text }));

  function profile(u, viewer, show) {
    const open = viewer.role === 'admin' || viewer.login === u.login;
    const out = { login: u.login, name: u.name, title: u.title, team: u.team, site: u.site, askme: u.askme, photo: u.photo, active: u.active };
    for (const k of Object.keys(publicFields)) if (open || show[k]) out[k] = u[k];
    if (open) Object.assign(out, { role: u.role, birthday: u.birthday, shareBirthday: u.shareBirthday, shift: u.shift, number: u.number, workflow: u.workflow ?? '' });
    return out;
  }
  function celebrations(set) {
    const t = today(), year = Number(t.slice(0, 4)), out = [];
    const next = md => {
      for (const y of [year, year + 1]) {
        let day = y + '-' + md;
        if (md === '02-29' && !isDay(day)) day = y + '-02-28';
        if (day >= t) return day;
      }
    };
    for (const u of all('user')) {
      if (!u.active) continue;
      if (u.shareBirthday && u.birthday) out.push({ login: u.login, kind: 'birthday', day: next(u.birthday) });
      if (set.show.start && u.start && u.start <= t) {
        const day = next(u.start.slice(5)), years = Number(day.slice(0, 4)) - Number(u.start.slice(0, 4));
        if (years) out.push({ login: u.login, kind: 'anniversary', day, years });
      }
    }
    return out.filter(c => daysBetween(t, c.day) <= 45).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : a.login < b.login ? -1 : 1);
  }

  /** Everything one person may see. With preview, an administrator sees what a team and site would see. */
  function state(user, preview) {
    let u = user;
    if (preview && isAdmin(user)) u = { ...user, login: '~preview', name: 'Preview', role: 'member', team: preview.team, site: preview.site, photo: '', prefs: {} };
    const set = settings(), admin = isAdmin(u);
    const visible = sections().filter(s => admin || seesSection(u, s));
    const responses = new Map();
    for (const r of all('resp')) responses.get(r.item)?.push(r) ?? responses.set(r.item, [r]);
    const ids = new Map(visible.map(s => [s.id, s]));
    const items = all('item').filter(i => ids.has(i.section) && seesItem(u, ids.get(i.section), i))
      .map(i => shape(u, ids.get(i.section), i, responses.get(i.id) ?? [])).sort((a, b) => a.id < b.id ? -1 : 1);
    const { screen, ...shared } = set;
    const out = {
      today: today(), now: stamp(), settings: admin ? set : shared, preview: u !== user,
      me: { ...profile(u, u, set.show), role: u.role, prefs: u.prefs ?? {} },
      sections: visible.map(s => {
        const { audience, owners, ...rest } = s;
        return { ...rest, mode: modeOf(s), manage: canManage(u, s), forMe: inAudience(u, audience), ...(canManage(u, s) ? { audience, owners } : {}),
          post: s.post, canPost: canPost(u, s), fields: fieldsOf(s), titleLabel: s.type === 'custom' ? s.titleLabel : typeById[s.type].titleLabel ?? 'Title' };
      }),
      items, people: all('user').filter(p => p.active || admin).map(p => profile(p, u, set.show)).sort((a, b) => a.name.localeCompare(b.name)),
      celebrations: visible.some(s => s.type === 'celebrate' && s.on) ? celebrations(set) : [],
    };
    if (admin) out.log = all('log').sort((a, b) => a.id < b.id ? 1 : -1).slice(0, 60);
    return out;
  }
  const canPost = (u, s) => s.on && modeOf(s) !== 'people' && modeOf(s) !== 'celebrations' &&
    (canManage(u, s) || (inAudience(u, s.audience) && (modeOf(s) === 'requests' || s.post === 'everyone')));

  /** What the break-room screen shows. Only entries meant for everyone, or for the screen's own site. No comments, no requests. */
  function screen(key) {
    const set = settings();
    need(set.screen.key && key === set.screen.key, 'This screen link no longer works. Ask an administrator for a new one.', 403);
    const viewer = { login: '~screen', role: 'member', site: set.screen.site, team: '~none' };
    const shown = sections().filter(s => s.on && s.screen && modeOf(s) === 'posts' && inAudience(viewer, s.audience));
    const items = shown.flatMap(s => all('item').filter(i => i.section === s.id && isLive(i) && inAudience(viewer, i.audience))
      .map(i => {
        const x = shape(viewer, s, i, all('resp').filter(r => r.item === i.id));
        return { id: x.id, section: x.section, data: x.data, by: s.anon === 'off' ? x.by : '', at: x.at, pin: x.pin, sealed: x.sealed, votes: x.votes, joined: x.joined?.length };
      }));
    const seen = new Set(items.flatMap(i => [i.by, ...fieldsOf(get('section', i.section)).filter(d => d.type === 'person').map(d => i.data[d.key])]));
    const { company, name, logo, look, accent, font, corners, sites } = set;
    return { today: today(), now: stamp(), settings: { company, name, logo, look, accent, font, corners, sites, screen: { ...set.screen, key: undefined } },
      sections: shown.map(s => ({ id: s.id, type: s.type, name: s.name, icon: s.icon, layout: s.layout, acts: s.acts, fields: fieldsOf(s) })),
      items, people: all('user').filter(p => seen.has(p.login)).map(p => ({ login: p.login, name: p.name, photo: p.photo })) };
  }

  /** A picture or file is readable by whoever can see something that uses it. */
  function seesFile(u, id, screenKey) {
    const set = settings();
    if (id === set.logo || id === set.cover) return true;
    if (screenKey && screenKey === set.screen.key) {
      const s = screen(screenKey);
      return s.people.some(p => p.photo === id) || s.items.some(i => Object.values(i.data).includes(id));
    }
    if (!u) return false;
    if (get('file', id)?.by === u.login || all('user').some(p => p.photo === id && (p.active || isAdmin(u)))) return true;
    return all('item').some(i => {
      if (!Object.values(i.data).includes(id)) return false;
      const s = get('section', i.section);
      if (s.type === 'capsule' && i.data.opens > today()) return false;
      return seesSection(u, s) && seesItem(u, s, i);
    });
  }

  // ---- Cleaning input
  function places(v) {
    const set = settings(), a = object(v);
    const check = (ids, known) => unique(list(ids ?? [], 200, 'the audience')).map(id => pick(id, known.map(k => k.id), 'an audience from the list'));
    return { sites: check(a.sites, set.sites), teams: check(a.teams, set.teams) };
  }
  /** Hours are stored as whole hundredths, so adding them up never drifts. */
  function cleanWeek(u, s, x) {
    const w = object(x.week), start = w.start;
    need(isDay(start) && weekdayOf(start) === s.weekStart, 'Choose a week from the list.');
    need(start <= today() && daysBetween(start, today()) <= 62, 'Choose this week or one of the last eight.');
    const hours = (v, label) => {
      const t = String(v ?? '').trim();
      need(/^\d{0,2}(\.\d{0,2})?$/.test(t) && t !== '.', 'Check the hours on ' + label + '. Use a number such as 7.5.');
      return Math.round(Number(t || 0) * 100);
    };
    const days = list(w.days, 7, 'the hours').map((d, n) => {
      const day = addDays(start, n), label = new Date(day + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' });
      const work = hours(d?.work, label), off = hours(d?.off, label), out = {};
      need(work + off <= 2400, label + ' has more than 24 hours.');
      need(!work || day <= today(), label + ' has not come yet, so it has no hours worked.');
      if (work) out.work = work;
      if (off) { out.off = off; out.kind = pick(d.kind, Object.keys(offKinds), 'the kind of time off on ' + label); }
      return out;
    });
    need(days.length === 7 && days.some(d => d.work || d.off), 'Enter the hours of at least one day.');
    oneSheet(s, u.login, start);
    const out = { title: 'Week of ' + new Date(start + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), week: { start, days } };
    const body = text(x.body, 'the note', 4000);
    if (body) out.body = body;
    return out;
  }
  const oneSheet = (s, login, start, but) => need(!all('item').some(i => i.section === s.id && i.id !== but && i.by === login && i.status !== 'Returned' && i.data.week.start === start),
    'There is already a time sheet for that week. It has to be returned before another one counts.', 409);
  function cleanData(u, s, raw, old = {}, manage = false) {
    const x = object(raw), set = settings();
    if (s.type === 'timesheets') return cleanWeek(u, s, x);
    const out = { title: text(x.title, 'the title', 200, true) };
    for (const d of fieldsOf(s)) {
      if (d.staff && !manage) { if (old[d.key] !== undefined) out[d.key] = old[d.key]; else if (d.options) out[d.key] = d.options[0]; continue; }
      const label = '“' + d.label + '”';
      let v = x[d.key];
      if (d.type === 'lines') { v = lines(v, label); need(!d.need || v.length, 'Fill in ' + label + '.'); if (v.length) out[d.key] = v; continue; }
      if (v === undefined || v === null || v === '') { need(!d.need || (d.staff && d.type === 'long'), 'Fill in ' + label + '.'); continue; }
      if (d.type === 'text') v = text(v, label, 300);
      else if (d.type === 'long') v = text(v, label, 20000);
      else if (d.type === 'date') need(isDay(v), 'Check the date in ' + label + '.');
      else if (d.type === 'time') need(isTime(v), 'Check the time in ' + label + '.');
      else if (d.type === 'number') { v = Number(v); need(Number.isFinite(v) && Math.abs(v) <= 1e12, 'Enter a number in ' + label + '.'); }
      else if (d.type === 'select') v === old[d.key] || pick(v, d.from ? set[d.from] : d.options, label);
      else if (d.type === 'url') need(isLink(v), 'Start ' + label + ' with https://, mailto: or tel:.');
      else if (d.type === 'person') need(person(v), 'Choose a person in ' + label + '.');
      else if (d.type === 'site') pick(v, set.sites.map(p => p.id), 'a site');
      else if (d.type === 'image' || d.type === 'file') need(v === old[d.key] || (get('file', v)?.by === u.login && (d.type === 'file' || get('file', v).image)), 'Upload the file again in ' + label + '.');
      if (v !== '') out[d.key] = v;
    }
    if (s.acts.includes('vote') || s.acts.includes('quiz')) need(out.options?.length >= 2, 'Give at least two choices.');
    if (s.acts.includes('quiz')) whole(out.correct, 1, out.options.length, 'The right choice');
    if (out.last && out.date) need(out.last >= out.date, 'The last day is before the first day.');
    if (out.end && out.time && s.type === 'events') need(out.end > out.time, 'The event ends before it starts.');
    if (own(out, 'places')) whole(out.places, 1, 10000, 'The number of places');
    return out;
  }
  function cleanSection(raw, old) {
    const x = { ...old, ...object(raw) };
    const custom = old.type === 'custom', mode = custom ? 'posts' : modeOf(old);
    const known = Object.keys(abilities).filter(a => custom ? !['vote', 'quiz', 'pulse', 'steps'].includes(a) || old.acts.includes(a) : ['react', 'comment', 'upvote', 'join'].includes(a) || typeById[old.type].acts?.includes(a));
    const out = {
      id: old.id, type: old.type, order: old.order,
      name: text(x.name, 'the section name', 60, true), icon: text(x.icon, 'the icon', 20, true), intro: text(x.intro, 'the introduction', 600),
      group: pick(x.group, groups.map(g => g[0]), 'a group'), on: !!x.on,
      layout: pick(x.layout, Object.keys(layouts), 'a layout'),
      acts: mode === 'posts' ? unique(list(x.acts, 9, 'the abilities')).filter(a => known.includes(a)) : [],
      joinLabel: text(x.joinLabel, 'the sign-up button', 40) || 'Sign up',
      post: pick(x.post, ['editors', 'everyone'], 'who can post'), approve: !!x.approve,
      ack: pick(x.ack, ['off', 'choose', 'always'], 'when to confirm reading'),
      anon: old.type === 'speakup' ? 'always' : mode === 'requests' ? 'off' : pick(x.anon, ['off', 'choice', 'always'], 'when names are left out'),
      tasks: mode === 'requests' && old.type !== 'speakup' && !!x.tasks,
      home: !!x.home, homeCount: whole(x.homeCount, 1, 12, 'Entries on the home page'), wide: !!x.wide, screen: mode === 'posts' && !!x.screen,
      review: whole(x.review, 0, 36, 'The review interval'),
      statuses: old.type === 'timesheets' ? typeById.timesheets.statuses : mode === 'requests' ? lines(x.statuses, 'the steps', 10) : [],
      owners: unique(list(x.owners, 50, 'the owners')).map(l => { need(person(l), 'Choose owners from the people list.'); return l; }),
      audience: places(x.audience),
    };
    if (old.type === 'timesheets') out.weekStart = whole(x.weekStart, 0, 6, 'The first day of the week');
    // A type's own ability is what makes it work, so it stays.
    if (!custom) for (const a of ['vote', 'quiz', 'pulse', 'book']) if (typeById[old.type].acts?.includes(a) && !out.acts.includes(a)) out.acts.push(a);
    if (mode === 'requests') need(out.statuses.length >= 2, 'Give at least two steps, such as New and Done.');
    if (custom) {
      out.titleLabel = text(x.titleLabel, 'the title label', 60) || 'Title';
      const keys = new Set();
      out.fields = list(x.fields, 20, 'the fields').map(d => {
        const key = /^[a-z][a-z0-9]{0,20}$/.test(d?.key ?? '') && d.key !== 'title' ? d.key : 'f' + newId(6);
        need(!keys.has(key), 'Two fields have the same key.');
        keys.add(key);
        const field = { key, type: pick(d.type, Object.keys(fieldTypes), 'a field type'), label: text(d.label, 'the field name', 60, true), need: !!d.need };
        if (field.type === 'select') { field.options = lines(d.options, 'the choices of ' + field.label, 40); need(field.options.length, 'Give choices for ' + field.label + '.'); }
        return field;
      });
    }
    return out;
  }
  function named(v, label, used) {
    const ids = new Set();
    return list(v, 200, label).map(p => {
      const id = /^[a-z0-9]{1,20}$/.test(p?.id ?? '') ? p.id : newId(6);
      need(!ids.has(id), 'Check ' + label + '.');
      ids.add(id);
      return { ...(used?.(p) ?? {}), id, name: text(p.name, label, 60, true) };
    });
  }
  function cleanSettings(raw, u) {
    const old = settings(), x = { ...old, ...object(raw) }, w = object(x.words), sc = { ...old.screen, ...object(x.screen) };
    const upload = (v, before) => { need(!v || v === before || (get('file', v)?.image && get('file', v).by === u.login), 'Upload the picture again.'); return v || ''; };
    const out = {
      company: text(x.company, 'the company name', 80, true), name: text(x.name, 'the portal name', 60, true), tagline: text(x.tagline, 'the tagline', 140),
      logo: upload(x.logo, old.logo), cover: upload(x.cover, old.cover),
      look: pick(x.look, Object.keys(looks), 'a look'), accent: x.accent ? (need(/^#[0-9a-f]{6}$/i.test(x.accent), 'Choose a color.'), x.accent) : '',
      font: pick(x.font, Object.keys(choices.font), 'a typeface'), corners: pick(x.corners, Object.keys(choices.corners), 'a corner style'),
      tone: pick(x.tone, Object.keys(choices.tone), 'light or dark'), density: pick(x.density, Object.keys(choices.density), 'the spacing'),
      columns: whole(x.columns, 1, 3, 'Columns'),
      greeting: pick(x.greeting, ['day', 'custom', 'none'], 'a greeting'), welcome: text(x.welcome, 'the welcome text', 300),
      dayline: !!x.dayline, dayFrom: whole(x.dayFrom, 0, 22, 'The start of the day line'), dayTo: whole(x.dayTo, 1, 24, 'The end of the day line'),
      words: { site: text(w.site, 'your word for site', 30) || 'Site', team: text(w.team, 'your word for team', 30) || 'Team' },
      sites: named(x.sites, 'a site name'), teams: named(x.teams, 'a team name'),
      shifts: named(x.shifts, 'a shift name', p => { need(isTime(p.from) && isTime(p.to), 'Check the shift times.'); return { from: p.from, to: p.to }; }),
      values: lines(x.values, 'the company values', 20),
      groups: Object.fromEntries(groups.map(([id, name]) => [id, text(object(x.groups)[id], 'a group name', 40) || name])),
      show: Object.fromEntries(Object.keys(publicFields).map(k => [k, !!object(x.show)[k]])),
      homeOrder: unique(list(x.homeOrder, 200, 'the order')).filter(id => get('section', id)),
      mail: { alerts: !!object(x.mail).alerts, requests: !!object(x.mail).requests },
      pulseMin: whole(x.pulseMin, 5, 50, 'The smallest number of answers'),
      screen: { key: old.screen.key, seconds: whole(sc.seconds, 5, 120, 'Seconds per page'), site: sc.site || '', clock: !!sc.clock, message: text(sc.message, 'the screen message', 200) },
    };
    need(out.dayTo - out.dayFrom >= 4, 'Make the day line at least four hours long.');
    if (out.screen.site) pick(out.screen.site, out.sites.map(s => s.id), 'a site for the screen');
    // A place that is still in use keeps its entry. Rename it instead.
    for (const [key, field, plural] of [['sites', 'site', 'sites'], ['teams', 'team', 'teams'], ['shifts', 'shift']]) {
      for (const gone of old[key].filter(o => !out[key].some(n => n.id === o.id))) {
        const n = all('user').filter(p => p[field] === gone.id).length;
        const m = plural ? [...sections(), ...all('item')].filter(e => e.audience[plural].includes(gone.id) || (field === 'site' && e.data && fieldsOf(get('section', e.section)).some(d => d.type === 'site' && e.data[d.key] === gone.id))).length : 0;
        need(!n && !m, gone.name + ' is still used by ' + [n && n + (n === 1 ? ' person' : ' people'), m && m + (m === 1 ? ' entry' : ' entries')].filter(Boolean).join(' and ') + '. Move them first, or rename it.', 409);
      }
    }
    return out;
  }
  function cleanPerson(x, old, admin) {
    const set = settings(), out = { ...old };
    const take = (k, fn) => { if (own(x, k)) out[k] = fn(x[k]); };
    if (admin) {
      take('name', v => text(v, 'the name', 80, true));
      take('number', v => text(v, 'the employee number', 20));
      take('title', v => text(v, 'the job title', 80));
      take('role', v => pick(v, Object.keys(roles), 'a role'));
      take('team', v => v ? pick(v, set.teams.map(t => t.id), 'a team') : '');
      take('site', v => v ? pick(v, set.sites.map(t => t.id), 'a site') : '');
      take('shift', v => v ? pick(v, set.shifts.map(t => t.id), 'a shift') : '');
      take('start', v => { need(!v || isDay(v), 'Check the start date.'); return v || ''; });
      take('active', v => !!v);
      take('workflow', v => {
        const name = text(v, 'the Workflow username', 64).toLowerCase(), other = name && all('user').find(p => p.workflow === name && p.login !== old.login);
        need(!other, other?.name + ' already has that Workflow username.', 409);
        return name;
      });
      take('boss', v => {
        if (!v) return '';
        need(person(v), 'Choose a manager from the list.');
        for (let b = v, n = 0; b; b = person(b)?.boss, n++) need(b !== old.login && n < 100, 'Somebody cannot report to themselves, also not through others.');
        return v;
      });
    }
    take('phone', v => text(v, 'the phone number', 40));
    take('email', v => text(v, 'the e-mail address', 120));
    take('askme', v => text(v, '“ask me about”', 200));
    take('birthday', v => { need(!v || (/^\d\d-\d\d$/.test(v) && isDay('2024-' + v)), 'Enter the birthday as month and day.'); return v || ''; });
    take('shareBirthday', v => !!v);
    take('photo', v => { need(!v || v === old.photo || (get('file', v)?.image && get('file', v).by === (x.actor ?? old.login)), 'Upload the photo again.'); return v || ''; });
    return out;
  }

  // ---- Writing
  const respond = (u, i, kind, value) => {
    const id = i.id + '~' + kind + '~' + u.login;
    if (value === undefined) del('resp', id);
    else put('resp', id, { id, item: i.id, kind, login: u.login, value, at: stamp() });
  };
  const response = (u, i, kind) => get('resp', i.id + '~' + kind + '~' + u.login);
  const removeItem = i => {
    for (const kind of ['resp', 'answer', 'book', 'note']) for (const r of all(kind)) if (r.item === i.id) del(kind, r.id);
    del('item', i.id);
  };
  const addNote = (item, by, side, value) => {
    const id = newId(), n = all('note').filter(o => o.item === item).length;
    need(n < 200, 'This conversation is full. Start a new one.');
    put('note', id, { id, item, n, by, side, day: today(), text: text(value, 'the message', 4000, true) });
  };
  const active = (s, act) => need(s.acts.includes(act), 'That is switched off here.');
  const open = i => need(isLive(i), 'This entry is not open right now.');

  const adminOnly = {
    settings(u, x) {
      const before = settings().mail.alerts, next = cleanSettings(x.settings, u);
      // Alerts from before the switch are old news.
      if (next.mail.alerts && !before) alertsToSend();
      put('meta', 'settings', next);
      log(u, 'Changed the settings');
    },
    'suite-tiles'(u, x) {
      const s = sections().find(s => s.type === 'apps' && s.id === 'apps');
      const known = new Set(all('item').filter(i => i.section === s.id).map(i => i.data.link));
      for (const a of list(x.apps, 30, 'the apps')) {
        const data = cleanData(u, s, { title: a?.title, link: a?.link, note: a?.note }, {}, true);
        if (known.has(data.link)) continue;
        known.add(data.link);
        const id = newId();
        put('item', id, { id, section: s.id, data, by: u.login, at: stamp(), edited: newId(8), state: 'live', from: '', until: '', audience: { sites: [], teams: [] }, pin: false, must: false, round: 1, reviewed: today() });
      }
      if (!s.on) put('section', s.id, { ...s, on: true });
      log(u, 'Added app tiles');
    },
    blueprint(u, x) {
      const b = blueprints.find(b => b.id === x.id);
      need(b, 'Choose a starting point.');
      for (const s of sections()) if (s.type !== 'custom' && s.id === s.type) put('section', s.id, { ...s, on: b.on.includes(s.type) });
      if (x.look) put('meta', 'settings', { ...settings(), look: b.look, accent: '' });
      log(u, 'Applied a starting point', b.name);
    },
    section(u, x) {
      const old = get('section', String(x.id ?? ''));
      need(old, 'That section is gone. Refresh the page.', 404);
      const next = cleanSection(x.section, old);
      put('section', old.id, next);
      log(u, old.on !== next.on ? (next.on ? 'Switched on' : 'Switched off') : 'Changed a section', next.name);
    },
    'section-add'(u, x) {
      need(sections().length < 120, 'There are too many sections.');
      need(x.type === 'custom' || own(typeById, x.type), 'Choose a kind of section.');
      need(!['people', 'celebrate'].includes(x.type), 'You can have only one of these.');
      const id = newId(8), order = Math.max(0, ...sections().map(s => s.order)) + 1;
      const base = x.type === 'custom'
        ? { ...sectionFrom('news'), type: 'custom', name: 'New section', icon: 'star', home: false, screen: false, ack: 'off', acts: [], titleLabel: 'Title', fields: [] }
        : sectionFrom(x.type);
      const next = cleanSection({ ...object(x.section), on: true }, { ...base, id, order });
      put('section', id, next);
      log(u, 'Added a section', next.name);
      return { id };
    },
    'section-remove'(u, x) {
      const s = get('section', String(x.id ?? ''));
      need(s && (s.type === 'custom' || s.id !== s.type), 'Built-in sections can only be switched off.');
      need(!all('item').some(i => i.section === s.id), 'Remove its entries first, or switch the section off to keep them.', 409);
      del('section', s.id);
      log(u, 'Removed a section', s.name);
    },
    order(u, x) {
      const ids = sections().map(s => s.id), next = list(x.ids, 200, 'the order');
      need(next.length === ids.length && new Set(next).size === ids.length && next.every(id => ids.includes(id)), 'The list of sections changed. Refresh and try again.', 409);
      next.forEach((id, n) => put('section', id, { ...get('section', id), order: n + 1 }));
    },
    person(u, x) {
      const old = person(String(x.login ?? ''));
      need(old, 'That person is gone. Refresh the page.', 404);
      const next = cleanPerson({ ...object(x.person), actor: u.login }, old, true);
      need(old.login !== u.login || (next.active && next.role === 'admin'), 'Ask another administrator to change your own role.');
      put('user', old.login, next);
      log(u, old.active !== next.active ? (next.active ? 'Let back in' : 'Closed the account of') : 'Changed the profile of', next.name);
    },
    'people-add'(u, x) {
      const rows = list(x.people, 500, 'the list');
      need(rows.length, 'Add at least one person.');
      // Every login is checked before the first is stored, so one bad row adds nobody.
      const next = rows.map((row, n) => {
        const r = object(row), where = rows.length > 1 ? 'Row ' + (n + 1) + ': ' : '';
        const login = String(r.login ?? '').trim().toLowerCase();
        need(/^[a-z0-9_.-]{2,48}$/.test(login), where + 'use 2 to 48 letters, digits, dots, underscores or hyphens for the username.');
        need(!person(login), where + 'the username ' + login + ' is taken.', 409);
        try { return cleanPerson(r, { ...blank(login), role: 'member' }, true); }
        catch (e) { throw e instanceof Problem ? new Problem(where + e.message, e.status) : e; }
      });
      need(new Set(next.map(p => p.login)).size === next.length, 'The same username is in the list twice.');
      for (const p of next) { need(p.name, 'Fill in the name.'); put('user', p.login, p); }
      log(u, 'Added people', next.length === 1 ? next[0].name : String(next.length));
      return { added: next.map(p => p.login) };
    },
    'screen-link'(u, x) {
      const set = settings();
      put('meta', 'settings', { ...set, screen: { ...set.screen, key: x.off ? '' : newId(24) } });
      log(u, x.off ? 'Switched off the break-room screen' : 'Made a new break-room screen link');
    },
    import(u, x) {
      const file = object(x.setup);
      need(file.kind === 'employee-portal-setup' && Array.isArray(file.sections), 'That is not a setup file from this portal.');
      // Owners, pictures and the screen link belong to the place the file came from.
      const { logo, cover, screen: sc, ...rest } = object(file.settings);
      const { key, ...scr } = object(sc);
      const merge = (mine, theirs) => [...list(theirs ?? [], 200, 'the list'), ...mine.filter(m => !(theirs ?? []).some(t => t.id === m.id))];
      const old = settings();
      put('meta', 'settings', cleanSettings({ ...rest, sites: merge(old.sites, rest.sites), teams: merge(old.teams, rest.teams), shifts: merge(old.shifts, rest.shifts), screen: scr }, u));
      for (const s of list(file.sections, 120, 'the sections')) {
        const id = /^[a-z0-9]{1,20}$/.test(s?.id ?? '') ? s.id : newId(8);
        need(s?.type === 'custom' || own(typeById, s?.type), 'The file has a section this version does not know.');
        const before = get('section', id);
        need(!before || before.type === s.type, 'The file does not match the sections here.');
        const base = before ?? (s.type === 'custom' ? { ...sectionFrom('news'), type: 'custom', titleLabel: 'Title', fields: [] } : sectionFrom(s.type));
        put('section', id, cleanSection({ ...s, owners: base.owners }, { ...base, id, order: whole(s.order ?? 999, 0, 9999, 'The order') }));
      }
      log(u, 'Loaded a setup file');
    },
  };
  const blank = login => ({ login, name: '', title: '', role: 'member', team: '', site: '', shift: '', boss: '', phone: '', email: '', askme: '', photo: '', start: '', birthday: '', shareBirthday: false, active: true, prefs: {} });

  const everyone = {
    me(u, x) {
      const old = person(u.login), next = cleanPerson(object(x.person), old, false), p = object(x.prefs);
      if (x.prefs) next.prefs = {
        pins: unique(list(p.pins ?? [], 60, 'your favorites')).filter(id => get('section', id)),
        hide: unique(list(p.hide ?? [], 60, 'your hidden cards')).filter(id => get('section', id)),
        size: pick(p.size ?? 'normal', ['normal', 'large', 'larger'], 'a text size'), tone: pick(p.tone ?? '', ['', 'light', 'dark'], 'light or dark'), noMail: !!p.noMail,
      };
      put('user', u.login, next);
    },
    save(u, x) {
      const known = x.id ? access(u, x.id) : null, s = known?.s ?? get('section', String(x.section ?? ''));
      need(s && seesSection(u, s) && canPost(u, s), 'You cannot post here.', 403);
      const manage = canManage(u, s), old = known?.i, requests = modeOf(s) === 'requests';
      need(!old || !requests, 'A request cannot be changed after it is sent. Add a message instead.');
      need(!old || manage || old.by === u.login, 'You can change only your own entries.', 403);
      need(!old || x.was === old.edited, 'Somebody else changed this entry. Close it, look again and repeat your change.', 409);
      const data = cleanData(u, s, x.data, old?.data, manage);
      const answers = old ? all('resp').filter(r => r.item === old.id) : [];
      if (answers.some(r => r.kind === 'vote' || r.kind === 'quiz')) need(JSON.stringify(data.options) === JSON.stringify(old.data.options), 'People have answered already, so the choices stay as they are.', 409);
      const anon = !old && (s.anon === 'always' || (s.anon === 'choice' && !!x.anon));
      const waits = !manage && s.approve;
      const state = requests ? 'live' : waits ? 'pending' : manage ? pick(x.state ?? old?.state ?? 'live', ['live', 'draft', 'pending', 'archived'], 'a state') : old?.state === 'pending' ? 'pending' : 'live';
      const day = (k, label) => { const v = manage || k === 'until' ? x[k] ?? old?.[k] ?? '' : old?.[k] ?? ''; need(!v || isDay(v), 'Check ' + label + '.'); return v; };
      const item = {
        id: old?.id ?? newId(), section: s.id, data, by: old ? old.by : anon ? '' : u.login,
        at: old?.at ?? (anon ? today() : stamp()), edited: newId(8), state,
        from: day('from', 'the first day'), until: day('until', 'the last day'),
        audience: manage ? places(x.audience ?? old?.audience) : old?.audience ?? { sites: [], teams: [] },
        pin: manage ? !!(x.pin ?? old?.pin) : !!old?.pin, must: requests || s.ack === 'off' ? false : s.ack === 'always' || (manage ? !!(x.must ?? old?.must) : !!old?.must),
        round: (old?.round ?? 1) + (old && manage && x.again ? 1 : 0),
        reviewed: manage || !old ? today() : old.reviewed,
      };
      need(!item.from || !item.until || item.from <= item.until, 'The last day is before the first day.');
      if (anon) {
        item.anon = true;
        for (const v of Object.values(data)) if (typeof v === 'string' && get('file', v)) put('file', v, { ...get('file', v), by: '' });
      }
      const reply = { id: item.id, state };
      if (requests) {
        item.status = s.statuses[0];
        if (anon) reply.code = item.code = newId(16);
      }
      if (old?.mailed) item.mailed = old.mailed;
      put('item', item.id, item);
      if (requests && mayTell(s)) notify('request', { to: handlers(s).filter(l => l !== u.login), section: s.name });
      // Nothing about an entry without a name goes into the log.
      if (!item.anon && !requests && manage) log(u, old ? 'Changed' : 'Posted', data.title + ' · ' + s.name);
      return reply;
    },
    remove(u, x) {
      const { i, s, manage } = access(u, x.id);
      need(manage || (i.by && i.by === u.login && modeOf(s) !== 'requests'), 'You can remove only your own entries.', 403);
      removeItem(i);
      if (manage && !i.anon) log(u, 'Removed', modeOf(s) === 'requests' ? 'a request · ' + s.name : i.data.title + ' · ' + s.name);
    },
    state(u, x) {
      const { i, manage } = access(u, x.id);
      need(manage, 'Only editors of this section can do that.', 403);
      put('item', i.id, { ...i, state: pick(x.state, ['live', 'draft', 'archived'], 'a state'), reviewed: today(), edited: newId(8) });
    },
    reviewed(u, x) {
      const { i, manage } = access(u, x.id);
      need(manage, 'Only editors of this section can do that.', 403);
      put('item', i.id, { ...i, reviewed: today() });
      log(u, 'Checked', i.anon ? 'an entry' : i.data.title);
    },
    react(u, x) {
      const { i, s } = access(u, x.id); active(s, 'react'); open(i);
      const before = response(u, i, 'react')?.value;
      respond(u, i, 'react', before === x.value ? undefined : pick(x.value, reactions, 'a reaction'));
    },
    upvote(u, x) { const { i, s } = access(u, x.id); active(s, 'upvote'); open(i); respond(u, i, 'up', response(u, i, 'up') ? undefined : true); },
    join(u, x) {
      const { i, s } = access(u, x.id); active(s, 'join'); open(i);
      if (response(u, i, 'join')) return respond(u, i, 'join', undefined);
      need(!i.data.date || i.data.date >= today(), 'That day has passed.');
      need(!i.data.places || all('resp').filter(r => r.item === i.id && r.kind === 'join').length < i.data.places, 'All places are taken.', 409);
      respond(u, i, 'join', true);
    },
    vote(u, x) { const { i, s } = access(u, x.id); active(s, 'vote'); open(i); respond(u, i, 'vote', whole(x.value, 0, i.data.options.length - 1, 'The choice')); },
    quiz(u, x) {
      const { i, s } = access(u, x.id); active(s, 'quiz'); open(i);
      need(!response(u, i, 'quiz'), 'You have already answered this one.', 409);
      respond(u, i, 'quiz', whole(x.value, 0, i.data.options.length - 1, 'The choice'));
    },
    pulse(u, x) {
      const { i, s } = access(u, x.id); active(s, 'pulse'); open(i);
      need(!response(u, i, 'pulsed'), 'You have already answered this one.', 409);
      // Two records on purpose. One says that somebody answered, the other what was
      // answered. Neither carries a time, and nothing links them.
      const id = newId(), mark = i.id + '~pulsed~' + u.login;
      put('answer', id, { id, item: i.id, score: whole(x.value, 1, 5, 'The rating'), note: text(x.note, 'the comment', 1000) });
      put('resp', mark, { id: mark, item: i.id, kind: 'pulsed', login: u.login, value: true });
    },
    steps(u, x) {
      const { i, s } = access(u, x.id); active(s, 'steps');
      const done = new Set(response(u, i, 'steps')?.value ?? []);
      need((i.data.steps ?? []).includes(x.step), 'The steps changed. Refresh the page.', 409);
      x.done ? done.add(x.step) : done.delete(x.step);
      respond(u, i, 'steps', done.size ? [...done] : undefined);
    },
    confirm(u, x) {
      const { i } = access(u, x.id);
      need(i.must, 'This entry does not need a confirmation.'); open(i);
      respond(u, i, 'ack', i.round);
    },
    book(u, x) {
      const { i, s } = access(u, x.id); active(s, 'book'); open(i);
      need(isDay(x.day) && x.day >= today() && daysBetween(today(), x.day) <= 366, 'Choose a day from today to a year ahead.');
      need(isTime(x.from) && isTime(x.to) && x.from < x.to, 'Check the times.');
      const clash = all('book').find(b => b.item === i.id && b.day === x.day && b.from < x.to && b.to > x.from);
      need(!clash, 'Taken from ' + clash?.from + ' to ' + clash?.to + ' by ' + (person(clash?.login)?.name ?? 'someone') + '.', 409);
      const id = newId();
      put('book', id, { id, item: i.id, login: u.login, day: x.day, from: x.from, to: x.to, note: text(x.note, 'the note', 120) });
    },
    unbook(u, x) {
      const b = get('book', String(x.book ?? ''));
      need(b, 'That reservation is gone.', 404);
      const { manage } = access(u, b.item);
      need(manage || b.login === u.login, 'You can cancel only your own reservations.', 403);
      del('book', b.id);
    },
    comment(u, x) {
      const { i, s } = access(u, x.id); active(s, 'comment'); open(i);
      need(all('resp').filter(r => r.item === i.id && r.kind === 'comment').length < 500, 'This conversation is full.');
      const id = newId();
      put('resp', id, { id, item: i.id, kind: 'comment', login: u.login, value: text(x.text, 'your comment', 2000, true), at: stamp() });
    },
    uncomment(u, x) {
      const r = get('resp', String(x.comment ?? ''));
      need(r?.kind === 'comment', 'That comment is gone.', 404);
      const { manage } = access(u, r.item);
      need(manage || r.login === u.login, 'You can remove only your own comments.', 403);
      del('resp', r.id);
    },
    comments(u, x) {
      const { i, s } = access(u, x.id); active(s, 'comment');
      return { comments: all('resp').filter(r => r.item === i.id && r.kind === 'comment').sort((a, b) => a.at < b.at ? -1 : 1).map(r => ({ id: r.id, by: r.login, at: r.at, text: r.value })) };
    },
    reply(u, x) {
      const { i, s, manage } = access(u, x.id);
      need(modeOf(s) === 'requests', 'Use a comment here.');
      if (x.status !== undefined) {
        need(manage, 'Only the people who handle these can change the status.', 403);
        const status = pick(x.status, s.statuses, 'a status'), sheet = s.type === 'timesheets' && status !== i.status;
        if (sheet) {
          need(status !== 'Approved' || i.by !== u.login, 'Someone else has to approve your own hours.', 403);
          if (i.status === 'Returned') oneSheet(s, i.by, i.data.week.start, i.id);
          log(u, status === 'Waiting' ? 'Reopened' : status, 'a time sheet of ' + (person(i.by)?.name ?? i.by));
        }
        put('item', i.id, { ...i, status, ...(sheet ? { decided: status === 'Waiting' ? undefined : { by: u.login, at: stamp() } } : {}) });
      }
      const staff = manage && i.by !== u.login;
      if (x.text) addNote(i.id, staff ? u.login : i.by, staff ? 'staff' : 'sender', x.text);
      if (!mayTell(s)) return;
      if (staff && (x.text || (x.status !== undefined && x.status !== i.status))) notify('answer', { to: [i.by], section: s.name });
      else if (!staff && x.text) notify('message', { to: handlers(s).filter(l => l !== u.login), section: s.name });
    },
    /** Approved hours as rows for Payroll. A week belongs to the period in which it ends, as in Payroll. */
    'hours-file'(u, x) {
      const s = get('section', String(x.id ?? ''));
      need(s?.type === 'timesheets' && canManage(u, s), 'Only the people who handle time sheets can do that.', 403);
      need(isDay(x.from) && isDay(x.to) && x.from <= x.to && daysBetween(x.from, x.to) <= 62, 'Choose the first and last day of one pay period.');
      const sheets = all('item').filter(i => i.section === s.id && i.status !== 'Returned').filter(i => { const end = addDays(i.data.week.start, 6); return end >= x.from && end <= x.to; });
      const nameOfSheet = i => person(i.by)?.name ?? i.by;
      const waiting = unique(sheets.filter(i => i.status !== 'Approved').map(nameOfSheet)).sort();
      const ready = sheets.filter(i => i.status === 'Approved').sort((a, b) => nameOfSheet(a).localeCompare(nameOfSheet(b)) || (a.by + a.data.week.start < b.by + b.data.week.start ? -1 : 1));
      need(ready.length, 'No approved time sheets end in that period.' + (waiting.length ? ' Still waiting: ' + waiting.join(', ') + '.' : ''));
      const rows = ready.flatMap(i => i.data.week.days.flatMap((d, n) => [[d.work, 'Regular'], [d.off, d.kind]].filter(r => r[0]).map(([h, kind]) =>
        [person(i.by)?.number ?? '', nameOfSheet(i), addDays(i.data.week.start, n), (h / 100).toFixed(2), kind])));
      log(u, 'Made a file for Payroll', x.from + ' to ' + x.to);
      return { rows: [['Employee number', 'Employee name', 'Date', 'Hours', 'Type'], ...rows], people: unique(ready.map(i => i.by)).length, waiting };
    },
    track(u, x) {
      const code = String(x.code ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const i = code.length === 16 && all('item').find(i => i.code === code);
      need(i, 'No report has that code. Check each letter.', 404);
      if (x.text) addNote(i.id, '', 'sender', x.text);
      return { report: { title: i.data.title, section: get('section', i.section).name, status: i.status, talk: talk(i.id) } };
    },
  };

  const handlers = s => all('user').filter(p => p.active && (s.owners.length ? s.owners.includes(p.login) : isAdmin(p))).map(p => p.login);
  /** Alerts that are showing and have not been sent yet, each with the people it is for. Marks them as sent. */
  function alertsToSend() {
    const out = [];
    for (const s of sections()) if (s.on && s.type === 'alerts') for (const i of all('item')) {
      if (i.section !== s.id || !isLive(i) || i.mailed === i.round) continue;
      put('item', i.id, { ...i, mailed: i.round });
      out.push({ title: i.data.title, level: i.data.level, body: i.data.body, contact: i.data.contact ?? '',
        to: all('user').filter(p => p.active && inAudience(p, s.audience) && inAudience(p, i.audience)).map(p => p.login) });
    }
    return out;
  }
  /** Requests that should have a task in Workflow right now. Says which section, never who or what. */
  const openRequests = () => sections().filter(s => s.on && s.tasks && mayTell(s)).flatMap(s =>
    all('item').filter(i => i.section === s.id && !settled(i.status, s.statuses)).map(i => ({ id: i.id, section: s.name })));

  const linkedToWorkflow = () => all('user').some(p => p.active && p.workflow);

  return {
    ready, settings, person, screen, alertsToSend, openRequests, linkedToWorkflow, seesFile, state, today,
    /** First start: company, first administrator and a starting point. */
    begin(x, login) {
      need(!ready(), 'Setup has already finished.', 409);
      const b = blueprints.find(b => b.id === x.blueprint);
      need(b, 'Choose a starting point.');
      put('meta', 'settings', { ...defaultSettings(), company: text(x.company, 'the company name', 80, true), look: b.look });
      types.forEach((t, n) => put('section', t.id, { id: t.id, order: n + 1, ...sectionFrom(t.id, { on: b.on.includes(t.id) }) }));
      put('user', login, { ...cleanPerson({ name: x.person }, blank(login), true), role: 'admin', active: true });
      need(person(login).name, 'Fill in your name.');
      log({ login }, 'Set up the portal', b.name);
    },
    addFile(u, file) {
      const id = newId(20);
      put('file', id, { id, by: u.login, name: text(file.name, 'the file name', 200) || 'file', type: file.type, size: file.size, image: !!file.image });
      return id;
    },
    file: id => get('file', id),
    /** Uploads that nothing uses any more. */
    unusedFiles() {
      const set = settings(), used = new Set([set.logo, set.cover, ...all('user').map(p => p.photo), ...all('item').flatMap(i => Object.values(i.data))]);
      return all('file').filter(f => !used.has(f.id)).map(f => f.id);
    },
    dropFile: id => del('file', id),
    setup() {
      const { logo, cover, screen: { key, ...scr }, ...rest } = settings();
      return { kind: 'employee-portal-setup', version: 1, settings: { ...rest, screen: scr }, sections: sections().map(({ owners, ...s }) => s) };
    },
    act(user, x) {
      const name = String(x?.action ?? '');
      if (own(adminOnly, name)) { need(isAdmin(user), 'Only administrators can do that.', 403); return adminOnly[name](user, x) ?? {}; }
      need(own(everyone, name), 'Unknown action.');
      return everyone[name](user, x) ?? {};
    },
  };
}

/** Tables kept in memory, for the offline example and tests. */
export function memoryTables() {
  const kinds = new Map(), of = kind => kinds.get(kind) ?? kinds.set(kind, new Map()).get(kind);
  return { get: (k, id) => of(k).get(id), put: (k, id, v) => { of(k).set(id, v); }, del: (k, id) => { of(k).delete(id); }, all: k => [...of(k).values()] };
}
