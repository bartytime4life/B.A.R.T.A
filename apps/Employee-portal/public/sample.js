// A made-up company to try the portal with. Dates move with today.
import { addDays } from './engine.js';

export function seed(engine, tables) {
  engine.begin({ company: 'Prairie Mill Works', person: 'Ana Ortiz', blueprint: 'floor' }, 'ana');
  const as = login => engine.person(login), day = n => addDays(engine.today(), n);
  engine.act(as('ana'), { action: 'settings', settings: {
    name: 'The Front Door', tagline: 'Two sites, one crew', columns: 3,
    sites: [{ id: 'mill', name: 'Mill Street' }, { id: 'depot', name: 'River Depot' }],
    teams: [{ id: 'assembly', name: 'Assembly' }, { id: 'ship', name: 'Shipping' }, { id: 'maint', name: 'Maintenance' }, { id: 'office', name: 'Office' }],
    shifts: [{ id: 'early', name: 'Early', from: '06:00', to: '14:30' }, { id: 'day', name: 'Day', from: '08:00', to: '16:30' }, { id: 'late', name: 'Late', from: '14:00', to: '22:30' }],
    screen: { message: 'Forklift crossing at Dock 2. Eyes up, please.' },
    homeOrder: ['news', 'moments', 'numbers', 'streak', 'apps', 'events', 'polls', 'kudos', 'pulse', 'status', 'celebrate', 'safety', 'paydays', 'welcome', 'trivia'],
  } });
  const year = Number(engine.today().slice(0, 4)), md = n => day(n).slice(5);
  const start = (years, n) => { const d = (year - years) + '-' + md(n); return md(n) === '02-29' ? (year - years) + '-02-28' : d; };
  const crew = [
    ['ben', 'Ben Okafor', 'Assembly lead', 'assembly', 'mill', 'early', 'ana', 'press setup, chess', start(11, 6)],
    ['chloe', 'Chloe Martin', 'Assembler', 'assembly', 'mill', 'early', 'ben', 'Spanish, soldering', start(3, 40)],
    ['dev', 'Dev Patel', 'Forklift driver', 'ship', 'depot', 'day', 'ruth', 'forklifts, cricket', start(5, 19)],
    ['ruth', 'Ruth Lindqvist', 'Depot manager', 'ship', 'depot', 'day', 'ana', 'customs forms, sourdough', start(18, 70)],
    ['sam', 'Sam Whitehorse', 'Maintenance technician', 'maint', 'mill', 'late', 'ana', 'hydraulics, guitar', start(7, 100)],
    ['grace', 'Grace Kim', 'HR and payroll', 'office', 'mill', 'day', 'ana', 'benefits, first aid', start(9, 3)],
    ['luis', 'Luis Herrera', 'Assembler, new', 'assembly', 'mill', 'early', 'ben', '', day(-6)],
    ['nora', 'Nora Fields', 'Buyer', 'office', 'mill', 'day', 'ana', 'spreadsheets, gardening', start(2, 15)],
  ];
  engine.act(as('ana'), { action: 'person', login: 'ana', person: { title: 'General manager', team: 'office', site: 'mill', shift: 'day', askme: 'anything, really', phone: '555-0100', start: start(21, 28) } });
  engine.act(as('ana'), { action: 'people-add', people: crew.map(([login, name, title, team, site, shift, , askme, start], n) => ({ login, name, title, team, site, shift, askme, start, phone: '555-01' + String(n + 10), email: login + '@example.com', role: login === 'grace' ? 'editor' : 'member' })) });
  for (const [login, , , , , , boss] of crew) engine.act(as('ana'), { action: 'person', login, person: { boss } });
  for (const [login, n] of [['dev', 2], ['chloe', 12], ['nora', 24]]) engine.act(as(login), { action: 'me', person: { birthday: md(n), shareBirthday: true } });
  for (const [id, more] of [['helpdesk', { owners: ['grace', 'sam'] }], ['timeoff', { owners: ['grace'], intro: 'Ask at least two weeks ahead when you can. Grace answers within two working days. Balances are on your pay stub.' }], ['speakup', { owners: ['ruth'], intro: 'Ruth reads these herself. If it is about Ruth, call the outside line on the poster at the time clock.' }],
    ['policies', { ack: 'choose' }], ['booking', { on: true }], ['capsule', { on: true }], ['pulse', { on: true }], ['mentors', { on: true }], ['photos', { on: false }], ['shifts', { intro: 'Taking a shift is an offer. The lead of the area confirms it.' }]])
    engine.act(as('ana'), { action: 'section', id, section: more });
  const tools = engine.act(as('ana'), { action: 'section-add', type: 'custom', section: { name: 'Tool library', icon: 'wrench', group: 'fun', layout: 'gallery', acts: ['book', 'comment'], post: 'everyone', intro: 'Borrow it for the weekend. Bring it back clean.', titleLabel: 'Tool',
    fields: [{ key: 'size', type: 'text', label: 'Size or power' }, { key: 'body', type: 'long', label: 'Good to know' }, { key: 'owner', type: 'person', label: 'Belongs to' }] } }).id;

  /** Posts an entry, then sets its date back so the sample has some history. */
  const add = (login, section, data, more = {}, ago = 0) => {
    const { id } = engine.act(as(login), { action: 'save', section, data, ...more });
    if (ago) tables.put('item', id, { ...tables.get('item', id), at: new Date(Date.now() - ago * 864e5).toISOString() });
    return id;
  };
  const say = (login, id, text) => engine.act(as(login), { action: 'comment', id, text }), like = (id, value, ...logins) => logins.forEach(l => engine.act(as(l), { action: 'react', id, value }));

  const press = add('ana', 'news', { title: 'The new press arrives Monday', body: 'The 200-ton press comes in through **Door 4** on Monday at 6 AM.\n\nWhat changes for you:\n- Door 4 is closed all day. Use Door 2.\n- Assembly runs lines 1 and 2 only.\n- Training on the new press starts Wednesday. Ben has the list.\n\nThe old press leaves the same week. Anyone who wants a piece of it as a souvenir, talk to Sam.' }, { pin: true }, 1);
  like(press, '🎉', 'ben', 'chloe', 'sam'); like(press, '👍', 'dev', 'nora');
  say('chloe', press, 'Do lines 1 and 2 keep the normal break times?'); say('ben', press, 'Yes, same breaks.');
  add('grace', 'news', { title: 'Health plan choices close in two weeks', body: 'Pick your plan in the next two weeks. Do nothing and you keep the one you have. Grace has drop-in hours every day from 1 to 3 PM.' }, { until: day(14) }, 3);
  add('ana', 'news', { title: 'River Depot parking lot is being repaved', body: 'Park on the gravel side until Friday. The gate code has not changed.' }, { audience: { sites: ['depot'], teams: [] } }, 2);
  add('ana', 'alerts', { title: 'Ice expected tonight at both sites', level: 'Warning', body: 'Leave extra time. The lots are salted from 4 AM. If your road is not safe, call your lead and stay home.', contact: 'Your shift lead' }, { until: day(1) });
  for (const [title, site, state, note] of [['Normal hours', 'mill', 'Open', 'Door 4 closed Monday'], ['One dock out', 'depot', 'Partly open', 'Dock 3 is out until noon']]) add('ana', 'status', { title, site, state, note });
  const meeting = add('ana', 'events', { title: 'All-hands and new press demo', date: day(0), time: '10:00', end: '10:45', place: 'Assembly floor', body: 'Bring your questions. It is recorded for the late shift.' });
  add('grace', 'events', { title: 'Benefits drop-in', date: day(0), time: '13:00', end: '15:00', place: 'Room B', body: 'No appointment. Bring your spouse if you like.' });
  const potluck = add('grace', 'events', { title: 'Winter potluck', date: day(8), time: '12:00', end: '13:30', place: 'Canteen', places: 40, body: 'Sign up and say what you bring. We have two slow cookers.' });
  for (const l of ['ben', 'chloe', 'dev', 'sam', 'nora']) engine.act(as(l), { action: 'join', id: potluck });
  say('ruth', potluck, 'I bring the sourdough.'); say('sam', potluck, 'Venison chili. Mild and not mild.'); engine.act(as('ben'), { action: 'join', id: meeting });
  add('ana', 'events', { title: 'Blood drive', date: day(20), time: '09:00', end: '14:00', place: 'Mill Street lot', places: 24 });
  for (const [title, value, target, unit, better, note] of [['Orders on time', 96.4, 95, '%', 'Higher', 'Best month since spring'], ['First-pass quality', 98.1, 98.5, '%', 'Higher', 'Line 3 fixture is being replaced'], ['Scrap', 1.8, 2, '%', 'Lower', ''], ['Average dock wait', 34, 25, 'min', 'Lower', 'Dock 3 repair']]) add('ana', 'numbers', { title, value, target, unit, better, note });
  add('grace', 'streak', { title: 'a recordable injury', date: day(-143), best: 212 });
  for (const [title, link, note] of [['See my pay stub', 'https://example.com/payroll', 'Opens the payroll provider'], ['Clock in', 'https://example.com/time', 'Time clock'], ['Orders and quotes', 'http://127.0.0.1:4360', 'Sales'], ['My tasks', 'http://127.0.0.1:4370', 'Workflow'], ['Report a machine', 'http://127.0.0.1:4388', 'Maintenance'], ['My training', 'http://127.0.0.1:4400', 'Courses and renewals']]) add('ana', 'apps', { title, link, note });
  add('chloe', 'shifts', { title: 'Early shift, line 2', date: day(4), time: '06:00', end: '14:30', places: 1, body: 'My daughter’s recital. I can take any late shift that week.' });
  add('ben', 'shifts', { title: 'Saturday inventory count', date: day(9), time: '07:00', end: '12:00', places: 4, body: 'Overtime rate. Breakfast included.' });
  for (const [n, title, price, body] of [[0, 'Chicken pozole with cornbread', '$6', 'Corn, chili. Vegetarian on request.'], [1, 'Baked ziti', '$6', 'Gluten, milk'], [4, 'Taco bar', '$7', 'Corn, milk, soy'], [5, 'Lentil soup and grilled cheese', '$5', 'Gluten, milk']]) add('grace', 'menu', { title, date: day(n), time: '11:30', price, body });
  add('sam', 'handover', { title: 'Line 3 guard sensor trips when it is cold', body: 'Reset it once and note the time. If it trips twice, stop and call me. The new sensor is on order and the work order is in Maintenance.' });
  const room = add('ana', 'booking', { title: 'Room B', place: 'Mill Street, second floor', body: 'Eight seats, screen, whiteboard. Leave the chairs in.' }), van = add('ana', 'booking', { title: 'White van', place: 'River Depot', body: 'Keys at the front desk. Return it with half a tank.' });
  engine.act(as('ana'), { action: 'book', id: room, day: day(0), from: '14:00', to: '15:00', note: 'Supplier call' }); engine.act(as('dev'), { action: 'book', id: van, day: day(1), from: '08:00', to: '11:00', note: 'Pick up pallets' });
  const k = add('ruth', 'kudos', { title: 'Stayed late so the hospital order left on time', who: 'dev', value: 'Owns the problem', body: 'The truck was two hours late. Dev waited, loaded it alone and checked every label. The customer called to say thanks.' }, {}, 1);
  like(k, '👍', 'ana', 'ben', 'grace'); like(k, '❤️', 'nora', 'sam');
  add('luis', 'kudos', { title: 'Made my first week easy', who: 'chloe', value: 'Helps others', body: 'Chloe showed me every fixture on line 2, twice, and never sighed.' }, {}, 2);
  add('grace', 'welcome', { title: 'Luis Herrera', who: 'luis', role: 'Assembler, Mill Street', body: 'Luis restored a 1978 pickup with his father, makes the best salsa in his family and wants to learn welding. Say hello on line 2.' }, {}, 5);
  for (const [title, n, note] of [['Timesheets due', 3, 'By noon'], ['Payday', 7, 'Direct deposit'], ['Payday', 21, 'Direct deposit']]) add('grace', 'paydays', { title, date: day(n), note });
  add('grace', 'holidays', { title: 'New Year’s Day', date: (engine.today().slice(5) === '01-01' ? year : year + 1) + '-01-01', note: 'Both sites closed' }); add('grace', 'holidays', { title: 'Memorial Day', date: lastMonday(engine.today() > lastMonday(year) ? year + 1 : year), note: 'Both sites closed' });
  for (const [title, who, deadline, body, phone] of [['Health plan', 'From day 30, 30 hours a week or more', 'Within 30 days of starting, or each fall', 'Two plans. The **Basic** plan costs less each month. The **Plus** plan pays more when you use it. Grace can compare them with you in ten minutes.', '555-0140'], ['Retirement savings', 'After 90 days', 'Any time', 'We add 50 cents for every dollar you save, up to 6 percent of your pay.', '555-0141'], ['Paid parental leave', 'After one year', 'Tell Grace when you are ready', 'Six weeks at full pay for every new parent, also after an adoption.', '']]) add('grace', 'benefits', { title, who, deadline, body, phone });
  engine.act(as('chloe'), { action: 'save', section: 'timeoff', data: { title: 'Long weekend', kind: 'Vacation', date: day(16), last: day(18), body: 'I swapped my shifts with Luis already.' } });
  const ladder = add('grace', 'policies', { title: 'Ladders and working at height', topic: 'Safety', version: '4', body: 'New this year:\n- Tag a damaged ladder **out of service** and tell Maintenance. Do not lean it back on the wall.\n- Over six feet, someone holds the ladder or you use the lift.\n\nEverything else stays the same.', contact: 'Sam Whitehorse' }, { must: true }, 4);
  for (const l of ['grace', 'sam', 'ben']) engine.act(as(l), { action: 'confirm', id: ladder });
  for (const [title, topic, body, contact] of [['Phones on the floor', 'Everyday', 'Phones stay in the locker on lines 1 to 4. In an emergency your family can call the front desk and we come to get you.', 'Ben Okafor'], ['Bad weather', 'Everyday', 'Look at Site status before you leave home. If we close, you are paid for your shift.', 'Ana Ortiz'], ['Respect at work', 'People', 'No jokes, comments or touching that someone has not welcomed. You can report it to any manager, or without your name under Speak up.', 'Grace Kim']]) add('grace', 'policies', { title, topic, body, contact, version: '2' }, {}, 30);
  for (const [title, topic, note] of [['Direct deposit change', 'Pay', 'New bank account'], ['Address change', 'Personal', 'You moved'], ['Safety shoe refund', 'Safety', 'Up to $120 a year']]) add('grace', 'forms', { title, topic, note, link: 'https://example.com/forms' });
  for (const [title, topic, body] of [['When do I get paid?', 'Pay', 'Every second Friday. The dates are under Paydays and deadlines.'], ['What if I am sick?', 'Time off', 'Call your lead before your shift starts. From the third day we need a doctor’s note.'], ['Where do I park at River Depot?', 'Sites', 'Behind the building, not in front of the docks.'], ['How do I get new gloves?', 'Safety', 'From the vending machine by the tool crib. Tap your badge, it is free.'], ['Can I sell something to coworkers?', 'Community', 'Yes, on the Swap shelf. No animals, alcohol or weapons.']]) add('grace', 'faq', { title, topic, body });
  const help = add('nora', 'helpdesk', { title: 'Second monitor flickers', kind: 'Computer or phone', body: 'Only in the morning. I tried another cable.' }); engine.act(as('sam'), { action: 'reply', id: help, status: 'Working on it', text: 'I have a spare. I will bring it after lunch.' });
  add('grace', 'safety', { title: 'Two-minute talk: pinch points', body: 'Look at your machine and name three places that could catch a hand.\n\n1. Guards on before power on.\n2. No gloves near rollers.\n3. Reach only after it has **stopped**, not when it slows.\n\nAsk the newest person on your line to show you the stop button.' }, { must: true, audience: { sites: [], teams: ['assembly', 'maint'] } }, 1);
  add('grace', 'emergency', { title: 'Fire', phone: '911, then 555-0100', body: 'Pull the nearest alarm. Leave by the closest door. Do not go back for anything. Your lead counts heads.', place: 'Flagpole, front lot' }); add('grace', 'emergency', { title: 'Someone is hurt', phone: '911, then a first aider', body: 'First aiders: Grace (office), Ben (assembly), Dev (depot). Kits hang at every time clock.', place: '' });
  add('sam', 'helpdesk', { title: 'Badge does not open Door 2', kind: 'Access or keys', body: 'Since yesterday.' });
  add('grace', 'sds', { title: 'Degreaser D-40', place: 'Maintenance, line 1', firstaid: 'Eyes: rinse 15 minutes, then a doctor', link: 'https://example.com/sds/d40' }); add('grace', 'notices', { title: 'Minimum wage and overtime', law: 'Fair Labor Standards Act', link: 'https://www.dol.gov/agencies/whd/posters/flsa' }); add('grace', 'notices', { title: 'Job safety and health', law: 'OSHA', link: 'https://www.osha.gov/publications/poster' });
  engine.act(as('nora'), { action: 'save', section: 'speakup', data: { title: 'Fire exit blocked', kind: 'Safety', body: 'Pallets stand in front of the back exit at the depot most afternoons.' } });
  const first = add('grace', 'start', { title: 'Your first week', body: 'Welcome. Nobody expects you to remember all of this. Tick things off as they happen.', steps: ['Get your badge and safety shoes', 'Walk the exits with your lead', 'Choose a health plan with Grace, or put a date on it', 'Add your phone number under your name in this portal', 'Read the ladder policy', 'Have lunch with somebody from another team', 'Tell Ben one thing that made no sense'], host: 'grace' }, { audience: { sites: [], teams: ['assembly'] } });
  for (const step of ['Get your badge and safety shoes', 'Walk the exits with your lead', 'Read the ladder policy']) engine.act(as('luis'), { action: 'steps', id: first, step, done: true });
  for (const l of ['ben', 'chloe']) for (const step of tables.get('item', first).data.steps) engine.act(as(l), { action: 'steps', id: first, step, done: true });
  for (const [title, body, steps, contact] of [['I’m having a baby', 'Congratulations. You choose when to tell people. Nothing here is sent to anyone.', ['Talk to Grace about leave dates, about three months ahead', 'Read about paid parental leave under Benefits', 'Plan the handover with your lead', 'Add your child to the health plan within 30 days of the birth', 'Ask about a private room for pumping'], 'Grace Kim'], ['I moved', 'Four small things, ten minutes.', ['Send in the address change form', 'Check that your tax state is still right', 'Update your emergency contact with Grace', 'Look for a ride share from your new area'], 'Grace Kim'], ['I got hurt at work', 'Get help first. Paperwork can wait.', ['Tell your lead right away, also for something small', 'See a first aider or a doctor', 'Write down what happened the same day', 'Ask Grace about pay and light duty', 'Come back only when the doctor agrees'], 'Your lead, then Grace Kim'], ['Somebody in my family died', 'We are sorry. Call or text your lead, that is enough for today.', ['Take the days you need. Three are paid', 'Grace can explain the assistance line, for you and your family', 'Tell us whether coworkers may know'], 'Grace Kim']]) add('grace', 'moments', { title, body, steps, contact });
  add('grace', 'jobs', { title: 'Second-shift lead, assembly', team: 'Assembly, Mill Street', pay: '$27 to $31 an hour', bonus: '$750 after 90 days', body: 'You know at least two lines and people already ask you for help. We train the rest.', deadline: day(18), contact: 'Ben Okafor' });
  add('sam', 'mentors', { title: 'Reading hydraulic drawings', body: 'Half an hour after the late shift starts, any Tuesday.', places: 2 });
  const poll = add('grace', 'polls', { title: 'What should the canteen add?', options: ['Salad bar', 'Hot breakfast', 'Better coffee', 'Nothing, it’s fine'], body: 'The canteen contract is renewed next month.' });
  [['ben', 1], ['chloe', 2], ['dev', 2], ['sam', 2], ['nora', 0], ['ruth', 1]].forEach(([l, value]) => engine.act(as(l), { action: 'vote', id: poll, value }));
  const pulse = add('grace', 'pulse', { title: 'I have what I need to do my job well', low: 'Not at all', high: 'Completely' });
  [['ben', 4, ''], ['chloe', 4, 'Line 2 needs its own torque wrench.'], ['dev', 3, 'The depot radio is dead half the day.'], ['sam', 5, ''], ['nora', 4, ''], ['ruth', 3, 'We are one driver short.']].forEach(([l, value, note]) => engine.act(as(l), { action: 'pulse', id: pulse, value, note }));
  for (const [login, title, body, votes, answer] of [['chloe', 'Shadow boards for line 2 tools', 'We lose ten minutes a shift looking for the same three wrenches.', ['ben', 'luis', 'sam'], ['Doing it', 'Sam is cutting the first board this week.']], ['dev', 'Mirror at the blind corner by Dock 2', 'Two near misses this month.', ['ruth', 'nora', 'sam', 'ben'], ['Done', 'It is up. Thank you, Dev.']], ['nora', 'Four-day week in summer', 'Try it for July and measure output.', ['chloe'], ['Not now', 'We ship five days a week in July. We will look at a rotation for next year.']]]) {
    const id = add(login, 'ideas', { title, body }); for (const l of votes) engine.act(as(l), { action: 'upvote', id });
    engine.act(as('ana'), { action: 'save', id, was: tables.get('item', id).edited, data: { title, body, state: answer[0], answer: answer[1] } });
  }
  add('ana', 'trivia', { title: 'What did we make in our first year?', options: ['Bicycle frames', 'Grain scoops', 'Bus seats', 'Mailboxes'], correct: 2, answer: 'Grain scoops, 1,140 of them. One hangs over the canteen door.' });
  add('sam', 'market', { title: 'Crib, solid maple', kind: 'Free', price: '', body: 'Two kids survived it. Pick it up at Mill Street.' }); add('nora', 'market', { title: 'Tomato seedlings', kind: 'Free', body: 'Far too many, as every year.' }); add('dev', 'market', { title: 'Road bike, medium', kind: 'For sale', price: '$180', body: 'New chain and tires.' });
  add('ana', 'capsule', { title: 'To the crew, one year from now', opens: day(365), body: 'If the new press still jams on Mondays, the coffee is on me.' });
  add('sam', tools, { title: 'Tile saw', size: '7 inch', body: 'Needs water. Ear protection is in the case.', owner: 'sam' }); add('ruth', tools, { title: 'Pressure washer', size: '2,000 psi', body: 'Start with the wide nozzle.', owner: 'ruth' });
  engine.act(as('ana'), { action: 'screen-link' });
}
const lastMonday = y => { let d = y + '-05-31'; while (new Date(d + 'T12:00:00').getDay() !== 1) d = addDays(d, -1); return d; };
