// Every kind of section the portal knows. This file is the only place that
// describes them: the server validates against it, the pages draw from it, and
// scripts/guide.mjs writes docs/content.md from it.

export const groups = [
  ['news', 'News', 'What is happening and what changed'],
  ['work', 'My work day', 'Shifts, rooms, lunch and the tools people open every day'],
  ['people', 'People', 'Who is who, and who did something great'],
  ['pay', 'Pay and benefits', 'Money, time off, health and perks'],
  ['know', 'Know-how', 'Policies, forms, answers and instructions'],
  ['safe', 'Safety and rights', 'Staying safe and speaking up'],
  ['grow', 'Growth', 'Starting well, learning and moving up'],
  ['voice', 'Your voice', 'Asking, voting and suggesting'],
  ['fun', 'Community', 'The human side of work'],
];

export const fieldTypes = {
  text: 'Short text', long: 'Long text', date: 'Date', time: 'Time', number: 'Number',
  select: 'Choice from a list', lines: 'List, one per line', url: 'Web link', file: 'File',
  image: 'Picture', person: 'Person', site: 'Site',
};
// Used by one built-in section, so it is not offered for your own sections.
export const ownFieldTypes = { week: 'Hours by day' };
export const offKinds = { PTO: 'Paid time off', Sick: 'Sick', Holiday: 'Holiday' };

export const layouts = {
  cards: 'Cards', list: 'List', accordion: 'Questions that open', table: 'Table', gallery: 'Picture gallery',
  dates: 'Calendar list', tiles: 'Launch tiles', stat: 'Scoreboard', counter: 'Big number',
};

export const abilities = {
  react: 'Reactions', comment: 'Comments', join: 'Sign-up', vote: 'Voting between options', upvote: 'Thumbs-up ranking',
  steps: 'Personal checklist', book: 'Reservations', quiz: 'Quiz answer', pulse: 'Anonymous 1 to 5 rating',
};

const f = (key, type, label, more = {}) => ({ key, type, label, ...more });
const body = (label = 'Details', more) => f('body', 'long', label, more);
const file = f('file', 'file', 'File');
const link = f('link', 'url', 'Link');
const image = f('image', 'image', 'Picture');
const contact = f('contact', 'text', 'Who to ask');

// what: shown in setup. why: the reason to have it. tip: how to run it well.
// Defaults: mode posts, layout cards, post editors, no abilities, review never.
export const types = [
  // News
  { id: 'news', name: 'Announcements', group: 'news', icon: 'megaphone', home: true, board: true, layout: 'cards', acts: ['react', 'comment'], ack: 'choose',
    what: 'Company news with pictures, reactions and comments.', why: 'One place to look beats an e-mail only some people get.',
    tip: 'Open with what changes for the reader. Set an end date so old news leaves by itself.',
    fields: [body('Story', { need: true }), image, file, link] },
  { id: 'alerts', name: 'Urgent alerts', group: 'news', icon: 'siren', home: true, board: true, layout: 'list', ack: 'always', acts: ['comment'],
    what: 'A banner across every page until it ends. Asks each person to confirm.', why: 'Weather, outages and evacuations cannot wait for the next visit.',
    tip: 'Say what to do first and why second. Keep it for real emergencies so people keep reading it. It does not replace calling people.',
    fields: [f('level', 'select', 'Level', { options: ['Information', 'Warning', 'Emergency'], need: true }), body('What to do', { need: true }), contact] },
  { id: 'status', name: 'Site status', group: 'news', icon: 'signal', home: true, board: true, layout: 'table',
    what: 'Open, delayed or closed for each location.', why: 'It answers “do I drive in today?” in one glance.', tip: 'Name one person per site who changes it before the first shift.',
    titleLabel: 'Today at this site', fields: [f('site', 'site', 'Site'), f('state', 'select', 'Status', { options: ['Open', 'Delayed', 'Partly open', 'Closed'], need: true }), f('note', 'text', 'Note')] },
  { id: 'events', name: 'Events', group: 'news', icon: 'calendar', home: true, board: true, layout: 'dates', acts: ['join', 'comment'], joinLabel: 'I’m coming',
    what: 'Meetings, open enrollment, parties and visits, with sign-up and a limit on places.', why: 'People can plan, and organizers know how many to expect.', tip: 'Add a start time and it also appears on everybody’s day line.',
    fields: [f('date', 'date', 'Date', { need: true }), f('time', 'time', 'Starts'), f('end', 'time', 'Ends'), f('place', 'text', 'Where'), body(), f('places', 'number', 'Places'), link] },
  { id: 'leaders', name: 'From leadership', group: 'news', icon: 'mic', layout: 'cards', acts: ['react', 'comment'],
    what: 'Notes, videos and town hall recaps from the people who run the place.', why: 'Direction makes more sense from the person who chose it.', tip: 'Short and regular beats long and rare. Answer the comments.',
    fields: [f('from', 'person', 'From'), body('Message', { need: true }), f('link', 'url', 'Video or recording'), image] },
  { id: 'numbers', name: 'Scoreboard', group: 'news', icon: 'chart', home: true, board: true, layout: 'stat',
    what: 'Goals with a target and where you are now.', why: 'People help hit a number they can see.', tip: 'Three to five measures, updated on a fixed day.',
    titleLabel: 'Measure', fields: [f('value', 'number', 'Now', { need: true }), f('target', 'number', 'Target'), f('unit', 'text', 'Unit, such as % or orders'), f('better', 'select', 'Better when', { options: ['Higher', 'Lower'] }), f('note', 'text', 'Note')] },
  { id: 'press', name: 'In the news', group: 'news', icon: 'paper', layout: 'list', acts: ['react'],
    what: 'Coverage, awards and customer thank-yous.', why: 'Pride travels when everyone hears the compliment.', tip: 'Quote the customer’s own words, with permission.', fields: [body('What they said'), link, image] },

  // Work day
  { id: 'apps', name: 'Apps and links', group: 'work', icon: 'grid', home: true, layout: 'tiles', review: 12,
    what: 'Launch tiles for payroll, e-mail, the Business Suite and anything else with an address.', why: 'It is the reason most people open a portal every day.', tip: 'Name tiles by the job (“See my pay stub”), not the product.',
    fields: [f('link', 'url', 'Address', { need: true }), f('note', 'text', 'What it is for')] },
  { id: 'shifts', name: 'Shift board', group: 'work', icon: 'clock', layout: 'dates', board: true, acts: ['join'], joinLabel: 'I’ll take it', post: 'everyone',
    what: 'Open shifts and swaps that a coworker can claim.', why: 'Coverage gets sorted without a chain of texts.', tip: 'A claim is an offer. Say in the introduction who approves the final change.',
    titleLabel: 'Shift to cover', fields: [f('date', 'date', 'Date', { need: true }), f('time', 'time', 'Starts'), f('end', 'time', 'Ends'), f('places', 'number', 'People needed'), body('Notes')] },
  { id: 'booking', name: 'Rooms and equipment', group: 'work', icon: 'key', layout: 'cards', acts: ['book'],
    what: 'Reserve a room, vehicle, desk or tool. Overlaps are refused.', why: 'Nobody walks in on a meeting or finds the van gone.', tip: 'List the rules next to the thing: keys, fuel, cleaning.',
    titleLabel: 'Name', fields: [f('place', 'text', 'Where'), body('Rules and equipment'), image] },
  { id: 'menu', name: 'Lunch menu', group: 'work', icon: 'fork', board: true, layout: 'dates', acts: ['react'],
    what: 'What the cafeteria, food truck or caterer serves each day.', why: 'It is a small daily reason to look, and people then see the rest.', tip: 'Mark allergens in the details. Enter the whole week on Monday.',
    titleLabel: 'Dish', fields: [f('date', 'date', 'Date', { need: true }), f('time', 'time', 'Served from'), f('price', 'text', 'Price'), body('Details and allergens')] },
  { id: 'sites', name: 'Sites and maps', group: 'work', icon: 'pin', layout: 'cards', review: 12,
    what: 'Address, parking, entry, wifi and first-aid points for each location.', why: 'New hires and visitors from other sites ask the same ten questions.', tip: 'Never post alarm codes or passwords.',
    titleLabel: 'Site name', fields: [f('address', 'text', 'Address'), f('hours', 'text', 'Hours'), f('phone', 'text', 'Phone'), body('Parking, entry and good to know'), image] },
  { id: 'visitors', name: 'Visitors expected', group: 'work', icon: 'badge', layout: 'dates', post: 'everyone',
    what: 'Who is visiting, when, and who meets them.', why: 'Reception is ready and nobody waits at a locked door.', tip: 'Business visits only. Skip personal details.',
    titleLabel: 'Visitor or company', fields: [f('date', 'date', 'Date', { need: true }), f('time', 'time', 'Arrives'), f('host', 'person', 'Host'), f('site', 'site', 'Site')] },
  { id: 'lost', name: 'Lost and found', group: 'work', icon: 'search', layout: 'gallery', post: 'everyone', acts: ['comment'],
    what: 'Found keys, missing jackets, orphan lunch boxes.', why: 'It clears the shelf behind reception.', tip: 'For wallets and cards, say “ask reception” and post no picture.',
    titleLabel: 'What was it?', fields: [f('kind', 'select', 'Lost or found', { options: ['Found', 'Lost'], need: true }), f('place', 'text', 'Where'), image] },
  { id: 'handover', name: 'Shift notes', group: 'work', icon: 'swap', layout: 'list', post: 'everyone', acts: ['comment', 'upvote'], ack: 'choose',
    what: 'What the next shift needs to know.', why: 'Problems do not restart from zero at every shift change.', tip: 'State what is still open. Real tasks belong in Workflow or Maintenance.', fields: [body('What happened and what is open', { need: true }), image] },

  // People
  { id: 'people', name: 'Directory', group: 'people', icon: 'people', mode: 'people',
    what: 'Names, photos, jobs, phone numbers and the reporting line.', why: 'Finding the right person is one of the most common reasons to open a portal.', tip: 'People can add “ask me about”, so you can search for forklifts or Spanish and find a colleague.', fields: [] },
  { id: 'kudos', name: 'Kudos', group: 'people', icon: 'star', home: true, board: true, post: 'everyone', acts: ['react', 'comment'],
    what: 'Thank a coworker in public and tie it to a company value.', why: 'Recognition from peers is seen by everyone and costs nothing.', tip: 'Say what they did and what it changed. Managers go first.',
    titleLabel: 'In a few words', fields: [f('who', 'person', 'Who', { need: true }), f('value', 'select', 'Company value', { from: 'values' }), body('What they did', { need: true })] },
  { id: 'celebrate', name: 'Birthdays and anniversaries', group: 'people', icon: 'cake', home: true, mode: 'celebrations',
    what: 'Fills itself from start dates, and from birthdays people chose to share.', why: 'Nobody’s tenth year goes by unnoticed.', tip: 'A birthday shows only after that person switches it on, and never the year.', fields: [] },
  { id: 'welcome', name: 'New faces', group: 'people', icon: 'wave', home: true, board: true, layout: 'gallery', acts: ['react', 'comment'],
    what: 'A short hello for each new hire, promotion or move.', why: 'It is easier to say hello when you already know one thing about somebody.', tip: 'Ask three fun questions, and let the person approve the text.',
    titleLabel: 'Name', fields: [f('who', 'person', 'Person'), f('role', 'text', 'New job'), body('Good to know'), image] },
  { id: 'clubs', name: 'Clubs and groups', group: 'people', icon: 'flag', layout: 'cards', acts: ['join', 'comment'], joinLabel: 'Join',
    what: 'Employee resource groups, running clubs, the softball team.', why: 'People stay where they have friends.', tip: 'Each needs one named contact and a next date.',
    titleLabel: 'Group', fields: [f('host', 'person', 'Contact'), f('meets', 'text', 'When and where'), body('What it is'), image] },
  { id: 'teams', name: 'Meet the teams', group: 'people', icon: 'layers', layout: 'cards', review: 12,
    what: 'What each department does, and what to bring to them.', why: 'It stops work from landing on the wrong desk.', tip: 'Write “come to us for…” and “we don’t do…”.',
    titleLabel: 'Team', fields: [f('host', 'person', 'Lead'), body('Come to us for'), f('hours', 'text', 'How fast we answer'), link] },

  // Pay and benefits
  { id: 'paydays', name: 'Paydays and deadlines', group: 'pay', icon: 'coins', home: true, layout: 'dates',
    what: 'Pay dates, timesheet cutoffs and tax form dates.', why: 'It is the first question at the end of every month.', tip: 'Link to your payroll provider. Never put pay stubs or bank details in the portal.',
    titleLabel: 'What happens', fields: [f('date', 'date', 'Date', { need: true }), f('note', 'text', 'Note'), link] },
  { id: 'holidays', name: 'Company holidays', group: 'pay', icon: 'sun', layout: 'dates', board: true, review: 12,
    what: 'Days you close, and who still works.', why: 'Families plan around it.', tip: 'Enter next year’s dates before December.',
    titleLabel: 'Holiday', fields: [f('date', 'date', 'Date', { need: true }), f('note', 'text', 'Who is off')] },
  { id: 'benefits', name: 'Benefits guide', group: 'pay', icon: 'heart', layout: 'cards', review: 12,
    what: 'Health, dental, retirement, leave: who qualifies, what it costs and how to enroll.', why: 'Benefits nobody understands are money nobody values.', tip: 'Put the enrollment deadline and the provider’s phone number at the top.',
    titleLabel: 'Benefit', fields: [f('who', 'text', 'Who qualifies'), f('deadline', 'text', 'Enroll by'), body('How it works', { need: true }), f('phone', 'text', 'Provider phone'), link, file] },
  { id: 'timeoff', name: 'Time off requests', group: 'pay', icon: 'palm', mode: 'requests', statuses: ['Waiting', 'Approved', 'Declined'],
    what: 'Ask for days off and see the answer. Only the person and the approvers can see it.', why: 'The request has a date, an answer and no lost paper slip.', tip: 'It does not track balances. Keep those in payroll. Don’t ask for medical details here.',
    titleLabel: 'Request', fields: [f('kind', 'select', 'Type', { options: ['Vacation', 'Personal day', 'Unpaid', 'Other'], need: true }), f('date', 'date', 'First day', { need: true }), f('last', 'date', 'Last day', { need: true }), body('Anything the approver should know')] },
  { id: 'timesheets', name: 'Time sheets', group: 'pay', icon: 'clock', mode: 'requests', statuses: ['Waiting', 'Returned', 'Approved'],
    what: 'Hours for each day of a week, approved by someone else and saved as a file for Payroll.', why: 'Hours are entered once, by the person who worked them.', tip: 'Set the first day of the week under Options to match Payroll. Choose handlers who know who worked when.',
    titleLabel: 'Week', fields: [f('week', 'week', 'Hours', { need: true }), body('Anything the approver should know')] },
  { id: 'perks', name: 'Perks and discounts', group: 'pay', icon: 'tag', layout: 'cards', acts: ['upvote'], review: 6,
    what: 'Gym rates, phone plans, local shops and tickets.', why: 'Small savings are remembered.', tip: 'Add an end date. A dead discount code costs trust.', titleLabel: 'Offer',
    fields: [body('How to get it'), f('code', 'text', 'Code'), link, image] },
  { id: 'wellbeing', name: 'Wellbeing', group: 'pay', icon: 'leaf', layout: 'cards', review: 6,
    what: 'Assistance program, crisis lines, money help and healthy habits.', why: 'Someone in trouble should find a number in ten seconds, without asking.', tip: 'Say plainly what is confidential. Check phone numbers twice a year.',
    fields: [f('phone', 'text', 'Phone'), body('What it offers', { need: true }), link] },
  { id: 'expenses', name: 'Expenses and travel', group: 'pay', icon: 'case', mode: 'requests', statuses: ['Received', 'Approved', 'Paid', 'Returned'],
    what: 'Send in a cost with its receipt and follow it to payment.', why: 'Nobody should lend the company money and wonder when it comes back.', tip: 'Record the payment itself in Ledger.',
    titleLabel: 'What was it for?', fields: [f('date', 'date', 'Date', { need: true }), f('amount', 'number', 'Amount', { need: true }), f('file', 'file', 'Receipt'), body('Notes')] },

  // Know-how
  { id: 'policies', name: 'Policies and handbook', group: 'know', icon: 'book', layout: 'list', ack: 'choose', review: 12,
    what: 'The rules, with proof of who has read the current version.', why: 'A policy counts when people have seen it and you can show that.', tip: 'When the meaning changes, ask everyone to confirm again. When a comma changes, don’t.',
    titleLabel: 'Policy', fields: [f('topic', 'text', 'Topic'), body('Summary in plain words', { need: true }), f('version', 'text', 'Version'), file, contact] },
  { id: 'forms', name: 'Forms and documents', group: 'know', icon: 'file', layout: 'table', review: 12,
    what: 'The current copy of every form.', why: 'It ends “which version is this?”.', tip: 'Replace the file and keep the entry, so links still work.', fields: [f('topic', 'text', 'Topic'), file, link, f('note', 'text', 'When to use it')] },
  { id: 'faq', name: 'Common questions', group: 'know', icon: 'help', layout: 'accordion', acts: ['upvote'], review: 6,
    what: 'Short answers that open in place.', why: 'If it is asked twice, write it down once.', tip: 'Use the words people use. Thumbs-up shows which answers help.',
    titleLabel: 'Question', fields: [body('Answer', { need: true }), f('topic', 'text', 'Topic'), contact] },
  { id: 'howto', name: 'How we do it', group: 'know', icon: 'wrench', layout: 'cards', acts: ['steps', 'comment'], review: 12,
    what: 'Step-by-step instructions with boxes to tick.', why: 'Know-how stays when its owner is on vacation.', tip: 'Let the newest person test the steps.',
    titleLabel: 'Job', fields: [f('topic', 'text', 'Topic'), body('Before you start'), f('steps', 'lines', 'Steps', { need: true }), image, file] },
  { id: 'helpdesk', name: 'Ask for help', group: 'know', icon: 'life', mode: 'requests', statuses: ['New', 'Working on it', 'Done'],
    what: 'One door for IT, HR and building problems, with a status and a private conversation.', why: 'People should not need to know which department fixes it.', tip: 'Choose owners who look at it every day.',
    titleLabel: 'What do you need?', fields: [f('kind', 'select', 'About', { options: ['Computer or phone', 'HR or pay', 'Building', 'Access or keys', 'Something else'], need: true }), body('Tell us more'), f('file', 'file', 'Photo or file')] },
  { id: 'glossary', name: 'Company dictionary', group: 'know', icon: 'quote', layout: 'accordion', post: 'everyone', approve: true,
    what: 'What all those abbreviations mean.', why: 'New people are too polite to ask what an MRB is.', tip: 'Give a small prize to whoever adds the tenth term.', titleLabel: 'Term', fields: [body('Meaning', { need: true })] },
  { id: 'lessons', name: 'Lessons learned', group: 'know', icon: 'bulb', layout: 'cards', post: 'everyone', approve: true, acts: ['upvote', 'comment'],
    what: 'What went wrong, what it taught us, what we do now.', why: 'It is cheaper to learn a thing once.', tip: 'Describe the process and leave names out.',
    titleLabel: 'In one line', fields: [body('What happened', { need: true }), f('now', 'long', 'What we do now')] },

  // Safety and rights
  { id: 'safety', name: 'Safety talks', group: 'safe', icon: 'shield', home: true, board: true, layout: 'cards', ack: 'choose', acts: ['comment'], review: 12,
    what: 'Toolbox talks, near-miss lessons and seasonal reminders, with confirmation.', why: 'A two-minute talk before the shift reaches people when it matters.', tip: 'One hazard at a time. Keep incident records in Compliance & Safety.',
    fields: [body('The talk', { need: true }), image, file] },
  { id: 'streak', name: 'Days since', group: 'safe', icon: 'trophy', board: true, home: true, layout: 'counter',
    what: 'Counts by itself: days without a recordable injury, a late order or a stockout.', why: 'It keeps a goal alive between meetings.', tip: 'Never tie a prize to it. That teaches people to hide injuries.',
    titleLabel: 'Days since', fields: [f('date', 'date', 'Last time it happened', { need: true }), f('best', 'number', 'Best run in days')] },
  { id: 'emergency', name: 'Emergency plan', group: 'safe', icon: 'exit', board: true, layout: 'cards', review: 6,
    what: 'Exits, meeting points, first aiders, who to call.', why: 'In an emergency nobody opens a binder.', tip: 'Keep paper copies on the wall. A portal needs power and a network.',
    titleLabel: 'Situation', fields: [f('phone', 'text', 'Call first'), body('What to do', { need: true }), f('place', 'text', 'Meeting point'), image] },
  { id: 'sds', name: 'Chemicals and data sheets', group: 'safe', icon: 'flask', layout: 'table', review: 12,
    what: 'Safety data sheets by product, with the first-aid line.', why: 'People who handle a product need its sheet during their shift.', tip: 'Check that the paper or offline copy works when the network does not.',
    titleLabel: 'Product', fields: [f('place', 'text', 'Used in'), f('firstaid', 'text', 'First aid'), f('file', 'file', 'Data sheet'), link] },
  { id: 'notices', name: 'Required notices', group: 'safe', icon: 'scale', layout: 'table', review: 12,
    what: 'Labor law posters and legal notices.', why: 'Remote and travelling staff cannot see the wall in the break room.', tip: 'Keep the paper posters up. US guidance accepts a website alone only where everyone works remotely, usually gets notices that way and can always open it.',
    titleLabel: 'Notice', fields: [f('law', 'text', 'Law or agency'), file, link, f('site', 'site', 'Applies at')] },
  { id: 'speakup', name: 'Speak up', group: 'safe', icon: 'whistle', mode: 'requests', anon: 'always', statuses: ['Received', 'Looking into it', 'Closed'],
    what: 'Report a concern without your name. A private code lets you read the reply.', why: 'People report earlier when it does not cost them anything.', tip: 'Name owners outside the usual chain of command. The portal stores no name, but the details can still give someone away.',
    titleLabel: 'What is it about?', fields: [f('kind', 'select', 'Type', { options: ['Safety', 'Harassment or respect', 'Theft or fraud', 'Something else'], need: true }), body('What happened, where and when', { need: true })] },

  // Growth
  { id: 'start', name: 'First weeks', group: 'grow', icon: 'rocket', layout: 'cards', acts: ['steps'], review: 6,
    what: 'Checklists for day one, week one and month one. Each person ticks their own.', why: 'The first week shapes how long people stay.', tip: 'Aim a list at one team or site. Add “have lunch with somebody from another team”.',
    titleLabel: 'Checklist', fields: [body('Welcome note'), f('steps', 'lines', 'Steps', { need: true }), f('host', 'person', 'Buddy or contact')] },
  { id: 'moments', name: 'Life moments', group: 'grow', icon: 'compass', home: true, layout: 'tiles', acts: ['steps'], review: 6,
    what: '“I’m having a baby.” “I moved.” “I got hurt.” One page with every step, whichever department owns it.', why: 'People have a situation, not a department. This is the shortcut across all the others.', tip: 'Write it in the first person. Collect the steps from HR, payroll and IT once.',
    titleLabel: 'Situation, in the first person', fields: [body('First of all'), f('steps', 'lines', 'Steps', { need: true }), contact, link] },
  { id: 'training', name: 'Learning', group: 'grow', icon: 'cap', layout: 'cards', acts: ['join', 'upvote'], joinLabel: 'Sign me up', review: 12,
    what: 'Classes, videos and tuition help.', why: 'People stay longer where they can learn.', tip: 'Records, renewals and certificates belong in Continuing Education & Training. This is the front door.',
    titleLabel: 'Course', fields: [f('length', 'text', 'How long'), body('What you will learn'), f('places', 'number', 'Places'), link] },
  { id: 'jobs', name: 'Open jobs', group: 'grow', icon: 'door', board: true, layout: 'cards', acts: ['react'],
    what: 'Internal openings, with referral bonuses.', why: 'Your next supervisor may already work here.', tip: 'Post inside a few days before outside. Name the bonus.',
    titleLabel: 'Job', fields: [f('team', 'text', 'Team and site'), f('pay', 'text', 'Pay range'), f('bonus', 'text', 'Referral bonus'), body('The job'), f('deadline', 'date', 'Apply by'), link, contact] },
  { id: 'paths', name: 'Career paths', group: 'grow', icon: 'stairs', layout: 'cards', review: 12,
    what: 'How people get from one job to the next here: skills, time and pay step.', why: 'A visible next step answers “is this all there is?”.', tip: 'Use real examples of people who did it.',
    titleLabel: 'From … to …', fields: [body('What it takes'), f('steps', 'lines', 'Milestones'), contact] },
  { id: 'mentors', name: 'Find a mentor', group: 'grow', icon: 'hands', layout: 'cards', post: 'everyone', acts: ['join'], joinLabel: 'I’d like to talk',
    what: 'People offer what they can teach. Others ask to talk.', why: 'Experience moves without a program or a budget.', tip: 'Start with five experienced volunteers.', titleLabel: 'I can help with', fields: [body('How I work and when'), f('places', 'number', 'How many people')] },

  // Voice
  { id: 'polls', name: 'Quick polls', group: 'voice', icon: 'ballot', home: true, acts: ['vote'], layout: 'cards',
    what: 'One question, a few choices, results at once.', why: 'It takes one tap to take part.', tip: 'Ask only when the answer can change something, then say what you decided.',
    titleLabel: 'Question', fields: [f('options', 'lines', 'Choices', { need: true }), body('Background')] },
  { id: 'pulse', name: 'Pulse check', group: 'voice', icon: 'pulse', home: true, acts: ['pulse'], layout: 'cards',
    what: 'A 1 to 5 rating with an optional comment, stored without a name.', why: 'You see a slide in mood before it becomes a resignation.', tip: 'One question a month. Results stay hidden until enough people answer.',
    titleLabel: 'Question', fields: [f('low', 'text', 'What 1 means'), f('high', 'text', 'What 5 means')] },
  { id: 'ideas', name: 'Idea board', group: 'voice', icon: 'spark', post: 'everyone', acts: ['upvote', 'comment'], layout: 'list',
    what: 'Suggestions anyone can back, each with a visible status.', why: 'The person doing the job sees the improvement first.', tip: 'Answer every idea, also with “no, because…”. Silence ends an idea board.',
    titleLabel: 'Idea', fields: [body('What would get better?', { need: true }), f('state', 'select', 'Status', { options: ['New', 'Looking at it', 'Doing it', 'Done', 'Not now'], staff: true }), f('answer', 'long', 'Our answer', { staff: true })] },
  { id: 'askbox', name: 'Ask leadership', group: 'voice', icon: 'chat', post: 'everyone', approve: true, anon: 'choice', acts: ['upvote'], layout: 'accordion',
    what: 'Questions, with or without a name, and public answers.', why: 'If one person asks, twenty are wondering.', tip: 'Answer within a week. Publish the uncomfortable ones too.',
    titleLabel: 'Question', fields: [body('More about it'), f('answer', 'long', 'Answer', { staff: true })] },

  // Community
  { id: 'market', name: 'Swap shelf', group: 'fun', icon: 'basket', layout: 'gallery', post: 'everyone', acts: ['comment'],
    what: 'Sell, give away or borrow between coworkers.', why: 'A free crib finds a home and two people from different shifts meet.', tip: 'Set a rule on what is not allowed. Use end dates.',
    titleLabel: 'Item', fields: [f('kind', 'select', 'Offer', { options: ['For sale', 'Free', 'To borrow', 'Looking for'], need: true }), f('price', 'text', 'Price'), body(), image] },
  { id: 'rides', name: 'Ride share', group: 'fun', icon: 'car', layout: 'table', post: 'everyone', acts: ['join'], joinLabel: 'Ask for a seat',
    what: 'Offer or find a seat by area and shift.', why: 'It saves gas and parking, and helps when a car breaks down.', tip: 'Post the area, never a home address.',
    titleLabel: 'Area', fields: [f('kind', 'select', 'I am', { options: ['Offering seats', 'Looking for a seat'], need: true }), f('days', 'text', 'Days and times'), f('places', 'number', 'Seats')] },
  { id: 'volunteer', name: 'Volunteering', group: 'fun', icon: 'hand', layout: 'dates', acts: ['join', 'comment'], joinLabel: 'Count me in',
    what: 'Food drives, park days and blood drives with places to fill.', why: 'Doing something good together beats a trust fall.', tip: 'Say whether the time is paid.',
    titleLabel: 'What', fields: [f('date', 'date', 'Date', { need: true }), f('time', 'time', 'Starts'), f('place', 'text', 'Where'), f('places', 'number', 'Places'), body()] },
  { id: 'photos', name: 'Photo wall', group: 'fun', icon: 'camera', layout: 'gallery', post: 'everyone', approve: true, acts: ['react', 'comment'],
    what: 'Pictures from the floor, the picnic and the road.', why: 'It is the page people show at home.', tip: 'Ask people before you post their face. Check the background for customer data.', titleLabel: 'Caption', fields: [f('image', 'image', 'Picture', { need: true })] },
  { id: 'pets', name: 'Pets of the company', group: 'fun', icon: 'paw', layout: 'gallery', post: 'everyone', acts: ['react'],
    what: 'Coworkers with fur, fins and feathers.', why: 'It is the easiest first post there is.', tip: 'No rules needed.', titleLabel: 'Name', fields: [f('image', 'image', 'Picture'), body('Job title and personality')] },
  { id: 'recipes', name: 'Potluck cookbook', group: 'fun', icon: 'pot', layout: 'cards', post: 'everyone', acts: ['upvote', 'comment'],
    what: 'The recipes everyone asks for after the potluck.', why: 'Food is how many teams share where they come from.', tip: 'Print it as a gift after a year.',
    titleLabel: 'Dish', fields: [f('serves', 'text', 'Serves'), f('steps', 'lines', 'Ingredients'), body('Method', { need: true }), image] },
  { id: 'trivia', name: 'Friday question', group: 'fun', icon: 'puzzle', acts: ['quiz', 'comment'], layout: 'cards', home: true,
    what: 'A quiz question about the company, a product or a coworker.', why: 'It teaches history without a slide deck.', tip: 'Let last week’s first correct answer write the next one.',
    titleLabel: 'Question', fields: [f('options', 'lines', 'Choices', { need: true }), f('correct', 'number', 'Number of the right choice', { need: true, staff: true }), f('answer', 'long', 'The story behind it', { staff: true })] },
  { id: 'capsule', name: 'Time capsule', group: 'fun', icon: 'hourglass', layout: 'cards', post: 'everyone', acts: ['react', 'comment'],
    what: 'Write to the company’s future. The message stays sealed until its date.', why: 'Predictions, promises and jokes come back a year later.', tip: 'Do one at every anniversary. Not for secrets: whoever keeps the database can read it.',
    titleLabel: 'On the outside of the envelope', fields: [f('opens', 'date', 'Opens on', { need: true }), body('Inside', { need: true }), image] },
];

export const typeById = Object.fromEntries(types.map(t => [t.id, t]));

// Which sections each starting point switches on. Everything else waits in setup.
const core = ['news', 'alerts', 'events', 'apps', 'people', 'kudos', 'celebrate', 'paydays', 'holidays', 'policies', 'forms', 'faq', 'helpdesk', 'start', 'moments'];
export const blueprints = [
  { id: 'floor', name: 'Shop floor and warehouse', note: 'Shifts, safety, scoreboards and a break-room screen', look: 'mill',
    on: [...core, 'status', 'numbers', 'shifts', 'handover', 'menu', 'safety', 'streak', 'emergency', 'sds', 'notices', 'speakup', 'timeoff', 'benefits', 'jobs', 'ideas', 'polls', 'trivia', 'market', 'welcome'] },
  { id: 'office', name: 'Office and remote teams', note: 'Rooms, benefits, learning and questions for leadership', look: 'harbor',
    on: [...core, 'leaders', 'booking', 'teams', 'benefits', 'wellbeing', 'expenses', 'timeoff', 'howto', 'glossary', 'notices', 'training', 'paths', 'mentors', 'polls', 'pulse', 'askbox', 'clubs', 'photos', 'pets', 'speakup'] },
  { id: 'shop', name: 'Stores and restaurants', note: 'Shift cover, daily notes, perks and many sites', look: 'market',
    on: [...core, 'status', 'shifts', 'handover', 'sites', 'timeoff', 'perks', 'howto', 'safety', 'emergency', 'speakup', 'jobs', 'polls', 'ideas', 'photos', 'recipes', 'rides'] },
  { id: 'crew', name: 'Field crews', note: 'Vehicles, toolbox talks and where to be', look: 'signal',
    on: [...core, 'status', 'sites', 'booking', 'shifts', 'safety', 'streak', 'emergency', 'sds', 'notices', 'speakup', 'expenses', 'timeoff', 'howto', 'lessons', 'jobs', 'rides', 'ideas'] },
  { id: 'care', name: 'Clinics and care', note: 'Handover, policies with proof, wellbeing', look: 'orchard',
    on: [...core, 'shifts', 'handover', 'safety', 'emergency', 'speakup', 'notices', 'wellbeing', 'benefits', 'timeoff', 'training', 'mentors', 'pulse', 'askbox', 'glossary', 'howto', 'menu'] },
  { id: 'mission', name: 'Nonprofits and schools', note: 'Volunteers, stories and visitors', look: 'plum',
    on: [...core, 'leaders', 'volunteer', 'visitors', 'booking', 'press', 'teams', 'timeoff', 'expenses', 'wellbeing', 'polls', 'askbox', 'photos', 'clubs', 'speakup'] },
  { id: 'small', name: 'Small team', note: 'The six pages everybody uses', look: 'slate', on: ['news', 'alerts', 'events', 'apps', 'people', 'policies'] },
  { id: 'all', name: 'Everything', note: 'Every section switched on, to explore', look: 'mill', on: types.map(t => t.id) },
];

// rail: navigation. accent: buttons and links. spark: the small highlight. tint: page ground.
export const looks = {
  mill: { name: 'Mill', rail: '#17324d', accent: '#1f5f99', spark: '#ffc845', tint: '#eef1f3' },
  harbor: { name: 'Harbor', rail: '#0b4f5c', accent: '#0b6b7a', spark: '#ff8a5c', tint: '#ebf3f3' },
  market: { name: 'Market', rail: '#8f1d2c', accent: '#a82236', spark: '#ffd166', tint: '#f7f1f1' },
  signal: { name: 'Signal', rail: '#26282b', accent: '#b04300', spark: '#ff8b1f', tint: '#f1f1f0' },
  orchard: { name: 'Orchard', rail: '#1d4d36', accent: '#24704a', spark: '#f7a8a0', tint: '#eff4f0' },
  plum: { name: 'Plum', rail: '#4a2454', accent: '#7b3a8c', spark: '#9fe0c4', tint: '#f4f0f5' },
  slate: { name: 'Slate', rail: '#ffffff', accent: '#2b4a86', spark: '#e0533d', tint: '#f3f4f6' },
  sky: { name: 'Sky', rail: '#2a62c4', accent: '#2457b3', spark: '#ffdf5d', tint: '#eef3fb' },
};
export const choices = {
  font: { sturdy: 'Sturdy', clean: 'Clean', friendly: 'Friendly', bookish: 'Bookish' },
  corners: { round: 'Rounded', soft: 'Slightly rounded', square: 'Square' },
  tone: { auto: 'Follow each device', light: 'Always light', dark: 'Always dark' },
  density: { roomy: 'Roomy', snug: 'Snug' },
  columns: { 1: 'One column', 2: 'Two columns', 3: 'Three columns' },
};
export const publicFields = { phone: 'Phone', email: 'E-mail', shift: 'Shift', start: 'Work anniversary', boss: 'Manager' };

// The other B.A.R.T.A apps. do: what an employee opens it for. The addresses are each app's own defaults.
export const suiteApps = [
  { id: 'workflow', name: 'Workflow', do: 'My tasks', page: 'Workflow', port: 4370, sample: 4371 },
  { id: 'training', name: 'Continuing Education & Training', do: 'My training', page: 'Training', port: 4400, sample: 4401 },
  { id: 'maintenance', name: 'Maintenance', do: 'Report a machine', page: 'Maintenance', port: 4388, sample: 4389 },
  { id: 'safety', name: 'Compliance & Safety', do: 'Inspections and incidents', page: 'Compliance & Safety', port: 4410, sample: 4411 },
  { id: 'payroll', name: 'Payroll', do: 'Hours and paydays', page: 'Payroll', port: 4420, sample: 4421 },
  { id: 'sales', name: 'Sales', do: 'Quotes and orders', page: 'Sales', port: 4360, sample: 4361 },
  { id: 'desk', name: 'Production Demand Desk', do: 'What to build', page: 'Production Demand Desk', port: 4387, sample: 4386 },
  { id: 'purchasing', name: 'Purchasing Manager', do: 'Buy something', page: 'Purchasing Manager', port: 4320, sample: 4321 },
  { id: 'shipping', name: 'Shipping & Receiving', do: 'Trucks and deliveries', page: 'Shipping & Receiving', port: 4340, sample: 4341 },
  { id: 'accounting', name: 'Accounting', do: 'Bills and the books', page: 'Ledger', port: 8766, sample: 8770, samplePath: '/demo' },
  { id: 'operations', name: 'Operations', do: 'Do the records agree?', page: 'Operations', port: 4350, sample: 4351 },
  { id: 'support', name: 'Product Support', do: 'Help a customer', page: 'Product Support', port: 4440, sample: 4441 },
];
