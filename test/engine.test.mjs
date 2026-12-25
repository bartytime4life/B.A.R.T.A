import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, memoryTables, addDays, daysBetween, settled } from '../public/engine.js';
import { types, typeById, blueprints, layouts, groups, abilities, fieldTypes, ownFieldTypes, looks } from '../public/catalog.js';
import { iconNames } from '../public/icons.js';
import { seed } from '../public/sample.js';

function portal(blueprint = 'all') {
  const tables = memoryTables();
  let date = new Date(2026, 5, 15, 9);
  const e = createEngine(tables, { now: () => date });
  e.begin({ company: 'Test Works', person: 'Ada Admin', blueprint }, 'ada');
  const as = login => e.person(login), act = (login, action, x = {}) => e.act(as(login), { action, ...x });
  act('ada', 'settings', { settings: { sites: [{ id: 'north', name: 'North' }, { id: 'south', name: 'South' }], teams: [{ id: 'floor', name: 'Floor' }, { id: 'office', name: 'Office' }] } });
  act('ada', 'people-add', { people: [
    { login: 'ed', name: 'Ed Editor', role: 'editor', site: 'north', team: 'office' }, { login: 'may', name: 'May Member', site: 'north', team: 'floor' },
    { login: 'sol', name: 'Sol South', site: 'south', team: 'floor' }, { login: 'hal', name: 'Hal Handler', site: 'north', team: 'office' }] });
  return { e, tables, as, act, today: e.today(), pass: d => { date = d; }, post: (login, section, data, more = {}) => act(login, 'save', { section, data, ...more }).id,
    sees: (login, id) => e.state(as(login)).items.find(i => i.id === id) };
}
const refuses = (fn, pattern, status) => assert.throws(fn, err => { assert.match(err.message, pattern); if (status) assert.equal(err.status, status); return true; });

test('the catalog is complete and every reference resolves', () => {
  assert.equal(new Set(types.map(t => t.id)).size, types.length);
  for (const t of types) {
    for (const k of ['name', 'what', 'why', 'tip', 'icon', 'group']) assert.ok(t[k], t.id + ' ' + k);
    assert.ok(groups.some(g => g[0] === t.group) && iconNames.includes(t.icon), t.id);
    assert.ok(!t.layout || layouts[t.layout], t.id);
    for (const a of t.acts ?? []) assert.ok(abilities[a], t.id + ' ' + a);
    for (const f of t.fields) assert.ok(fieldTypes[f.type] ?? ownFieldTypes[f.type], t.id + ' ' + f.key);
  }
  for (const b of blueprints) { assert.ok(looks[b.look]); for (const id of b.on) assert.ok(typeById[id], b.id + ' ' + id); }
});

test('every starting point opens, and the sample company fills', () => {
  for (const b of blueprints) assert.equal(portal(b.id).e.state({ login: 'ada', role: 'admin', prefs: {}, name: 'Ada' }).sections.filter(s => s.on).length, b.on.length);
  const tables = memoryTables(), e = createEngine(tables);
  seed(e, tables);
  assert.ok(e.state(e.person('luis')).items.length > 40);
  assert.ok(e.screen(e.settings().screen.key).items.length > 5);
});

test('the sample fills on any day of the year, leap day included', () => {
  for (const d of ['2026-01-01', '2027-02-28', '2028-02-29', '2026-05-31', '2026-12-31']) {
    const tables = memoryTables();
    seed(createEngine(tables, { now: () => new Date(d + 'T10:00:00') }), tables);
  }
});

test('a site or team sees only what is meant for it', () => {
  const { act, post, sees, e, as } = portal();
  const id = post('ed', 'news', { title: 'North only', body: 'x' }, { audience: { sites: ['north'], teams: [] } });
  assert.ok(sees('may', id)); assert.equal(sees('sol', id), undefined);
  for (const action of ['react', 'comment', 'comments']) refuses(() => act('sol', action, { id, value: '👍', text: 'hi' }), /no longer there/, 404);
  act('ada', 'section', { id: 'news', section: { audience: { sites: ['south'], teams: [] } } });
  assert.equal(sees('may', id), undefined);
  assert.ok(!e.state(as('may')).sections.some(s => s.id === 'news'));
  assert.equal(e.state(as('ada'), { site: 'north', team: '' }).items.some(i => i.section === 'news'), false, 'a preview shows what that site sees');
});

test('drafts, future and ended entries stay with editors', () => {
  const { post, sees, today, act } = portal();
  const draft = post('ed', 'news', { title: 'Draft', body: 'x' }, { state: 'draft' }), later = post('ed', 'news', { title: 'Later', body: 'x' }, { from: addDays(today, 2) }), old = post('ed', 'news', { title: 'Old', body: 'x' }, { until: addDays(today, -1) });
  for (const id of [draft, later, old]) { assert.equal(sees('may', id), undefined); assert.ok(sees('ed', id)); }
  refuses(() => act('may', 'comment', { id: later, text: 'peek' }), /no longer there/);
});

test('roles: employees cannot publish, set up or touch other people’s entries', () => {
  const { act, post, sees } = portal();
  refuses(() => post('may', 'news', { title: 'x', body: 'x' }), /cannot post/, 403);
  for (const action of ['settings', 'section', 'section-add', 'person', 'people-add', 'blueprint', 'screen-link', 'import', 'order']) for (const who of ['may', 'ed']) refuses(() => act(who, action), /Only administrators/, 403);
  const id = post('may', 'market', { title: 'Bike', kind: 'Free' });
  refuses(() => act('sol', 'save', { id, was: sees('may', id).edited, data: { title: 'Mine', kind: 'Free' } }), /only your own/, 403);
  refuses(() => act('sol', 'remove', { id }), /only your own/, 403);
  act('may', 'remove', { id });
  refuses(() => act('may', 'constructor'), /Unknown action/); refuses(() => act('may', '__proto__'), /Unknown action/);
  refuses(() => act('ada', 'person', { login: 'ada', person: { role: 'member' } }), /another administrator/);
});

test('owners replace the general editors in a section', () => {
  const { act, post } = portal();
  act('ada', 'section', { id: 'news', section: { owners: ['may'] } });
  assert.ok(post('may', 'news', { title: 'x', body: 'x' }));
  refuses(() => post('ed', 'news', { title: 'x', body: 'x' }), /cannot post/, 403);
});

test('approval: waits for an editor', () => {
  const { act, post, sees } = portal();
  const id = post('may', 'glossary', { title: 'MRB', body: 'Material review board' }, { state: 'live' });
  assert.equal(sees('may', id).state, 'pending'); assert.equal(sees('sol', id), undefined);
  refuses(() => act('may', 'state', { id, state: 'live' }), /Only editors/, 403);
  act('ed', 'state', { id, state: 'live' }); assert.ok(sees('sol', id));
  act('may', 'save', { id, was: sees('may', id).edited, data: { title: 'MRB', body: 'Changed' } });
  assert.equal(sees('sol', id), undefined, 'a change waits again');
});

test('a second editor does not overwrite the first', () => {
  const { act, post, sees } = portal();
  const id = post('ed', 'news', { title: 'One', body: 'x' }), was = sees('ed', id).edited;
  act('ada', 'save', { id, was, data: { title: 'Two', body: 'x' } });
  refuses(() => act('ed', 'save', { id, was, data: { title: 'Three', body: 'x' } }), /Somebody else changed/, 409);
});

test('a time sheet is approved by someone else and becomes rows for Payroll', () => {
  const { act, sees } = portal(); // Today is Monday, June 15, 2026.
  act('ada', 'section', { id: 'timesheets', section: { owners: ['hal'], statuses: 'Any\nThing' } });
  act('ada', 'person', { login: 'may', person: { number: '0042' } });
  const send = (login, start, days) => act(login, 'save', { section: 'timesheets', data: { title: 'ignored', week: { start, days: Array.from({ length: 7 }, (_, n) => days[n] ?? {}) } } }).id;
  const id = send('may', '2026-06-08', [{ work: '8.25' }, { work: '8', off: '' }, { off: '8', kind: 'PTO' }, { work: '4', off: '4', kind: 'Sick' }]);
  assert.equal(sees('may', id).data.title, 'Week of Jun 8, 2026'); assert.equal(sees('may', id).status, 'Waiting');
  assert.deepEqual(sees('may', id).data.week.days.slice(0, 5), [{ work: 825 }, { work: 800 }, { off: 800, kind: 'PTO' }, { work: 400, off: 400, kind: 'Sick' }, {}]);
  assert.equal(sees('sol', id), undefined); assert.equal(sees('ed', id), undefined, 'an editor who does not handle hours cannot read them');
  refuses(() => send('may', '2026-06-08', [{ work: '8' }]), /already a time sheet/, 409);
  for (const [start, days, why] of [['2026-06-09', [{ work: '8' }], /from the list/], ['2026-06-22', [{ work: '8' }], /this week/], ['2026-03-02', [{ work: '8' }], /this week/], ['2026-06-15', [{}, { work: '8' }], /Tuesday has not come/],
    ['2026-06-01', [{ work: '20', off: '5', kind: 'PTO' }], /more than 24/], ['2026-06-01', [{ work: '-1' }], /hours on Monday/], ['2026-06-01', [{ work: '7.125' }], /hours on Monday/], ['2026-06-01', [{ off: '8', kind: 'toString' }], /kind of time off/], ['2026-06-01', [], /at least one day/]]) refuses(() => send('may', start, days), why);
  const file = (who = 'hal', from = '2026-06-01', to = '2026-06-14') => act(who, 'hours-file', { id: 'timesheets', from, to });
  refuses(() => file(), /Still waiting: May Member/); refuses(() => file('may'), /handle time sheets/, 403); refuses(() => file('ed'), /handle time sheets/, 403);
  refuses(() => act('may', 'reply', { id, status: 'Approved' }), /handle these/, 403);
  act('hal', 'reply', { id, status: 'Returned', text: 'Wednesday?' }); assert.equal(settled('Returned', ['Waiting', 'Returned', 'Approved']), true, 'a returned sheet waits for its sender');
  const again = send('may', '2026-06-08', [{ work: '8.25' }]);
  refuses(() => act('hal', 'reply', { id, status: 'Approved' }), /already a time sheet/, 409);
  act('hal', 'reply', { id: again, status: 'Approved' }); assert.equal(sees('may', again).decided.by, 'hal');
  const own = send('hal', '2026-06-08', [{ work: '8' }]);
  refuses(() => act('hal', 'reply', { id: own, status: 'Approved' }), /Someone else/, 403);
  assert.deepEqual(file(), { rows: [['Employee number', 'Employee name', 'Date', 'Hours', 'Type'], ['0042', 'May Member', '2026-06-08', '8.25', 'Regular']], people: 1, waiting: ['Hal Handler'] });
  refuses(() => file('hal', '2026-06-01', '2026-06-13'), /No approved time sheets/); // The week ends on the 14th.
});

test('requests stay between the sender and the handlers', () => {
  const { act, post, sees } = portal();
  act('ada', 'section', { id: 'timeoff', section: { owners: ['hal'] } });
  const id = post('may', 'timeoff', { title: 'Trip', kind: 'Vacation', date: '2026-07-01', last: '2026-07-03' });
  for (const who of ['ed', 'sol']) assert.equal(sees(who, id), undefined);
  refuses(() => act('may', 'reply', { id, status: 'Approved' }), /handle these/, 403);
  act('hal', 'reply', { id, status: 'Approved', text: 'Enjoy' });
  assert.equal(sees('may', id).status, 'Approved'); assert.equal(sees('may', id).talk[0].by, 'hal');
  refuses(() => post('may', 'timeoff', { title: 'x', kind: 'Vacation', date: '2026-07-03', last: '2026-07-01' }), /before the first day/);
});

test('speak up keeps no trace of the sender', () => {
  const { act, tables, e, as } = portal();
  act('ada', 'section', { id: 'speakup', section: { owners: ['hal'], anon: 'off' } });
  const { id, code } = act('may', 'save', { section: 'speakup', data: { title: 'Exit blocked', kind: 'Safety', body: 'Every day' } });
  for (const kind of ['item', 'resp', 'note', 'log']) for (const r of tables.all(kind)) if (JSON.stringify(r).includes(id)) assert.ok(!JSON.stringify(r).includes('may'));
  assert.equal(tables.get('item', id).at.length, 10, 'only the day is stored');
  assert.ok(!JSON.stringify(e.state(as('ada'))).includes(code) && !JSON.stringify(e.state(as('hal'))).includes(code), 'handlers never see the code');
  assert.equal(e.state(as('may')).items.some(i => i.id === id), false);
  act('hal', 'reply', { id, status: 'Looking into it', text: 'Which door?' });
  const back = e.act({ login: '', role: 'member' }, { action: 'track', code: code.toUpperCase().replace(/(.{4})/g, '$1 '), text: 'The back one' });
  assert.equal(back.report.status, 'Looking into it'); assert.deepEqual(back.report.talk.map(t => t.side), ['staff', 'sender']);
  refuses(() => act('sol', 'track', { code: 'aaaaaaaaaaaaaaaa' }), /No report/, 404);
});

test('pulse answers are counted once, hidden until enough, and not linked to a person', () => {
  const { act, post, sees, tables } = portal();
  const id = post('ed', 'pulse', { title: 'OK?' });
  act('may', 'pulse', { id, value: 2, note: 'Too loud' });
  refuses(() => act('may', 'pulse', { id, value: 5 }), /already answered/);
  for (const who of ['ed', 'sol', 'hal']) act(who, 'pulse', { id, value: 4 });
  assert.equal(sees('ada', id).scores, undefined); assert.equal(sees('ada', id).notes, undefined);
  act('ada', 'pulse', { id, value: 3 });
  assert.deepEqual(sees('ada', id).scores, [0, 1, 1, 3, 0]); assert.deepEqual(sees('ada', id).notes, ['Too loud']); assert.equal(sees('may', id).notes, undefined);
  for (const a of tables.all('answer')) assert.deepEqual(Object.keys(a).sort(), ['id', 'item', 'note', 'score']);
  assert.ok(tables.all('resp').filter(r => r.kind === 'pulsed').every(r => !r.at));
  refuses(() => act('ada', 'settings', { settings: { pulseMin: 2 } }), /from 5 to 50/);
});

test('confirmations follow the version people read', () => {
  const { act, post, sees } = portal();
  const id = post('ed', 'policies', { title: 'Ladders', body: 'x' }, { must: true });
  act('may', 'confirm', { id }); assert.equal(sees('may', id).confirmed, true); assert.equal(sees('may', id).confirms, undefined);
  const change = again => act('ed', 'save', { id, was: sees('ed', id).edited, data: { title: 'Ladders', body: 'y' }, again });
  change(false); assert.equal(sees('may', id).confirmed, true);
  change(true); assert.equal(sees('may', id).confirmed, false); assert.equal(sees('ed', id).confirms.length, 0);
});

test('polls, quizzes, sign-ups and reservations hold their rules', () => {
  const { act, post, sees, today } = portal();
  const poll = post('ed', 'polls', { title: 'Lunch?', options: 'Soup\nSalad' });
  assert.equal(sees('may', poll).tally, undefined);
  act('may', 'vote', { id: poll, value: 1 }); act('may', 'vote', { id: poll, value: 0 }); assert.deepEqual(sees('may', poll).tally, [1, 0]);
  refuses(() => act('ed', 'save', { id: poll, was: sees('ed', poll).edited, data: { title: 'Lunch?', options: 'Salad\nSoup' } }), /answered already/, 409);
  refuses(() => act('may', 'vote', { id: poll, value: 7 }), /whole number/);
  const quiz = post('ed', 'trivia', { title: 'Year?', options: '1990\n2001', correct: 2, answer: 'Founded late' });
  assert.equal(sees('may', quiz).data.correct, undefined); assert.equal(sees('may', quiz).data.answer, undefined);
  act('may', 'quiz', { id: quiz, value: 0 }); assert.equal(sees('may', quiz).data.correct, 2); refuses(() => act('may', 'quiz', { id: quiz, value: 1 }), /already answered/);
  const event = post('ed', 'events', { title: 'Picnic', date: addDays(today, 3), places: 1 });
  act('may', 'join', { id: event }); refuses(() => act('sol', 'join', { id: event }), /All places/, 409); act('may', 'join', { id: event }); act('sol', 'join', { id: event });
  const room = post('ed', 'booking', { title: 'Room' }), book = (who, from, to) => act(who, 'book', { id: room, day: today, from, to });
  book('may', '09:00', '10:00'); refuses(() => book('sol', '09:30', '09:45'), /Taken from 09:00/, 409); book('sol', '10:00', '11:00');
  refuses(() => act('sol', 'unbook', { book: sees('may', room).books[0].id }), /only your own/, 403);
});

test('a time capsule stays sealed until its day', () => {
  const { post, sees, today, pass } = portal();
  const id = post('may', 'capsule', { title: 'Later', opens: addDays(today, 10), body: 'secret words' });
  assert.ok(!JSON.stringify(sees('ada', id)).includes('secret')); pass(new Date(2026, 5, 25, 9)); assert.equal(sees('sol', id).data.body, 'secret words');
});

test('custom sections: fields are checked and kept by key', () => {
  const { act, post, sees, e, as } = portal();
  const { id } = act('ada', 'section-add', { type: 'custom', section: { name: 'Parking', post: 'everyone', fields: [{ type: 'select', label: 'Lot', need: true, options: 'A\nB' }, { type: 'url', label: 'Map' }] } });
  const [lot, map] = e.state(as('may')).sections.find(s => s.id === id).fields;
  refuses(() => post('may', id, { title: 'Spot 1', [lot.key]: 'C' }), /Choose/); refuses(() => post('may', id, { title: 'Spot 1', [lot.key]: 'A', [map.key]: 'javascript:alert(1)' }), /https/);
  const spot = post('may', id, { title: 'Spot 1', [lot.key]: 'A', extra: 'dropped' }); assert.deepEqual(Object.keys(sees('may', spot).data).sort(), [lot.key, 'title'].sort());
  refuses(() => act('ada', 'section-remove', { id }), /entries first/, 409); refuses(() => act('ada', 'section-remove', { id: 'news' }), /only be switched off/);
  refuses(() => act('ada', 'section', { id, section: { fields: [{ type: 'select', label: 'Empty' }] } }), /choices/);
});

test('places in use cannot vanish, and one bad row adds nobody', () => {
  const { act, e } = portal();
  refuses(() => act('ada', 'settings', { settings: { sites: [{ id: 'north', name: 'North' }] } }), /South is still used by 1 person/, 409);
  act('ada', 'settings', { settings: { sites: [{ id: 'north', name: 'Nord' }, { id: 'south', name: 'South' }] } }); assert.equal(e.person('may').site, 'north');
  refuses(() => act('ada', 'people-add', { people: [{ login: 'new1', name: 'New' }, { login: 'may', name: 'Twice' }] }), /Row 2.*taken/); assert.equal(e.person('new1'), undefined);
  refuses(() => { act('ada', 'person', { login: 'may', person: { boss: 'sol' } }); act('ada', 'person', { login: 'sol', person: { boss: 'may' } }); }, /report to themselves/);
});

test('profiles hide what the settings hide, and birthdays need consent', () => {
  const { act, e, as, today } = portal();
  act('may', 'me', { person: { phone: '555-0100', birthday: today.slice(5), role: 'admin' } }); assert.equal(e.person('may').role, 'member');
  assert.equal(e.state(as('sol')).celebrations.length, 0); assert.ok(!JSON.stringify(e.state(as('sol')).people).includes('birthday":"06'));
  act('may', 'me', { person: { shareBirthday: true } }); assert.equal(e.state(as('sol')).celebrations[0].login, 'may');
  act('ada', 'settings', { settings: { show: { phone: false } } }); assert.equal(e.state(as('sol')).people.find(p => p.login === 'may').phone, undefined); assert.equal(e.state(as('ada')).people.find(p => p.login === 'may').phone, '555-0100');
});

test('the screen shows only entries for everyone, and never requests', () => {
  const { act, post, e } = portal();
  act('ada', 'screen-link'); const key = e.settings().screen.key;
  post('ed', 'news', { title: 'All', body: 'x' }); post('ed', 'news', { title: 'NorthOnly', body: 'x' }, { audience: { sites: ['north'], teams: [] } }); post('ed', 'news', { title: 'FloorOnly', body: 'x' }, { audience: { sites: [], teams: ['floor'] } });
  post('may', 'helpdesk', { title: 'Private', kind: 'Building' });
  const text = JSON.stringify(e.screen(key)); assert.match(text, /All/); assert.doesNotMatch(text, /NorthOnly|FloorOnly|Private/); assert.ok(!text.includes(key));
  act('ada', 'settings', { settings: { screen: { site: 'north' } } }); assert.match(JSON.stringify(e.screen(key)), /NorthOnly/);
  act('ada', 'screen-link'); refuses(() => e.screen(key), /no longer works/, 403); refuses(() => e.screen(''), /no longer works/, 403);
});

test('a setup file moves the setup and nothing private', () => {
  const a = portal('office'); a.act('ada', 'section', { id: 'news', section: { name: 'Bulletin', owners: ['may'] } }); a.act('ada', 'section-add', { type: 'custom', section: { name: 'Tools', fields: [{ type: 'text', label: 'Size' }] } }); a.act('ada', 'screen-link');
  const file = JSON.parse(JSON.stringify(a.e.setup())); assert.doesNotMatch(JSON.stringify(file), /"key":"[a-z0-9]{24}"|May Member|"may"/);
  const b = portal('small'); b.act('ada', 'import', { setup: file });
  const now = b.e.state(b.as('ada')).sections; assert.equal(now.find(s => s.id === 'news').name, 'Bulletin'); assert.ok(now.some(s => s.name === 'Tools' && s.fields[0].label === 'Size')); assert.equal(now.filter(s => s.on).length, a.e.state(a.as('ada')).sections.filter(s => s.on).length);
  refuses(() => b.act('ada', 'import', { setup: { kind: 'x' } }), /not a setup file/);
});

test('calendar arithmetic crosses months and clock changes', () => { assert.equal(addDays('2026-03-07', 2), '2026-03-09'); assert.equal(daysBetween('2026-03-01', '2026-11-05'), 249); assert.equal(addDays('2028-02-28', 1), '2028-02-29'); });
