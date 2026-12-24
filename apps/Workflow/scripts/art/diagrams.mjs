// The explanatory diagrams. Every name, number and rule here is described in docs.
import { Sheet, measure } from './kit.mjs';

// One order as two lines on a transit map: the customer's order above, the
// parts it needs below. Each stop is a record. The card is the task it raises.
export function journey(t) {
  const s = new Sheet(920, 582, t, {
    title:'One order across five apps',
    description:'A sales order becomes demand, then parts needed, a purchase request, a purchase order, a dock arrival, a receipt, a vendor bill and a payment, while the goods ship to the customer. Workflow raises a task for the right person at each stop.'
  });
  s.frame('How the work flows', 'One order, five apps, one to-do list', 'Each stop is a record an app publishes. The card below it is the task Workflow raises, and who gets it.');
  const names = { sales:'Sales', desk:'Demand Desk', purchasing:'Purchasing', shipping:'Shipping', ledger:'Ledger' };
  const top = 158, low = 372, rail = t.name === 'light' ? '#bcd5ca' : '#35564c';
  const at = { SO:84, DS:208, SH:628, INV:786, MR:208, PR:313, PO:418, AV:523, GR:628, VI:733, PAY:838 };
  s.path(`M${at.SO} ${top}H${at.SH}`, { stroke:rail, strokeWidth:7, strokeLinecap:'round' });
  s.path(`M${at.SH} ${top}H${at.INV}`, { stroke:rail, strokeWidth:7, strokeLinecap:'round', strokeDasharray:'1 13' });
  s.path(`M${at.MR} ${low}H${at.PAY}`, { stroke:rail, strokeWidth:7, strokeLinecap:'round' });
  // The two lines meet where parts are missing and where they have arrived.
  const side = 62;
  s.path(`M${at.DS} ${top}h${side - 14}q14 0 14 14V${low - 14}q0 14 -14 14h-${side - 14}`, { stroke:rail, strokeWidth:7, strokeLinecap:'round' });
  s.path(`M${at.GR} ${low}h-${side - 14}q-14 0 -14 -14V${top + 14}q0 -14 14 -14h${side - 14}`, { stroke:rail, strokeWidth:7, strokeLinecap:'round' });
  s.traveler(`M${at.SO} ${top}H${at.DS + side - 14}q14 0 14 14V${low - 14}q0 14 -14 14H${at.GR - side - 14}q14 0 14 -14V${top + 14}q0 -14 14 -14H${at.SH}`, 14);
  const mid = (at.DS + side + at.SH - side) / 2;
  s.text('Finished goods in stock go straight to the dock', mid, top - 14, { size:12.5, fill:t.dim, anchor:'middle' });
  s.words('If parts are missing, the order waits for the line below. Workflow follows both lines on one page.', at.DS + side + 26, top + 62, 230, { size:13.5, weight:500, fill:t.dim, leading:20 });

  function stop(id, x, y, app, name, duty, task, label = id) {
    const shared = id !== 'INV', w = 100;
    s.circle(x, y, 24, { fill:t.card });
    s.circle(x, y, 20.5, { fill:t.card, stroke:t[app], strokeWidth:4, strokeDasharray:shared ? undefined : '4 4.6' });
    if (shared) s.text(label, x, y + 4.4, { size:label.length > 2 ? 10.5 : 12.5, weight:700, anchor:'middle' });
    else s.icon('lock', x - 8, y - 8.5, 16, t.dim, 2);
    s.text(name, x, y + 43, { size:13, weight:700, anchor:'middle', spacing:-.01 });
    s.text(names[app] + (shared ? '' : ', private'), x, y + 59, { size:11.5, weight:500, fill:t.dim, anchor:'middle' });
    const height = 62;
    s.path(`M${x - 6} ${y + 74}L${x} ${y + 68}L${x + 6} ${y + 74}Z`, { fill:duty ? t.good : t.wash });
    s.rect(x - w / 2, y + 73, w, height, { r:9, fill:duty ? t.good : t.wash });
    if (duty) s.text(duty, x - w / 2 + 9, y + 90, { size:11, weight:700, fill:t.goodInk });
    s.words(task, x - w / 2 + 9, duty ? y + 106 : y + 95, w - 14, { size:11.5, weight:500, fill:duty ? t.ink : t.dim, leading:15 });
  }
  stop('SO', at.SO, top, 'sales', 'Sales order', 'Sales', 'Check the booking');
  stop('DS', at.DS, top, 'desk', 'Demand', 'Shipper', 'Pack and ship the sale');
  stop('SH', at.SH, top, 'shipping', 'Shipment', 'Shipper', 'Send the packed goods');
  stop('INV', at.INV, top, 'ledger', 'Customer invoice', 'Payables', 'Confirm it was billed');
  stop('MR', at.MR, low, 'desk', 'Parts needed', 'Buyer', 'Request the parts');
  stop('PR', at.PR, low, 'purchasing', 'Request', 'Approver', 'Review it, then order');
  stop('PO', at.PO, low, 'purchasing', 'Order', 'Buyer', 'Chase it when it is late');
  stop('AV', at.AV, low, 'shipping', 'Arrival', 'Receiver', 'Match it to the order');
  stop('GR', at.GR, low, 'purchasing', 'Receipt', 'Payables', 'Look for the bill');
  stop('VI', at.VI, low, 'ledger', 'Vendor bill', 'Approver', 'Review the match');
  stop('PAY', at.PAY, low, 'ledger', 'Payment', '', 'The bill’s task finishes itself');
  s.text('SO, DS, MR and the rest are the prefixes on the real record numbers, such as PO-4002.', 460, 556, { size:12.5, fill:t.soft, anchor:'middle' });
  return s;
}

// Who writes, who only reads, and what keeps it all running.
export function suite(t) {
  const s = new Sheet(920, 746, t, {
    title:'How the apps fit together',
    description:'Sales sends orders to Production Demand Desk. Demand Desk, Purchasing Manager, Shipping and Receiving, and Ledger each add files to one shared folder. Operations and Workflow only read them. Maintenance, Compliance and Safety, and Continuing Education and Training send their own tasks to Workflow. Central Storage Backup installs, updates and backs up every app.'
  });
  s.frame('The Business Suite', 'Every app keeps its own records. Workflow turns them into one list.', 'Nothing is copied between databases. The apps share small, checksummed files in one folder on your own computer.');
  const gap = 12, step = 40, w = (856 - gap * 3 - step) / 5, x = i => 32 + i * (w + gap) + (i ? step - gap : 0), y = 122, h = 116;
  const apps = [['sales', ['Sales'], 'Quotes and customer orders'], ['desk', ['Production', 'Demand Desk'], 'Plans, parts and finished stock'],
    ['purchasing', ['Purchasing', 'Manager'], 'Vendors, orders and receipts'], ['shipping', ['Shipping', '& Receiving'], 'Arrivals and shipments'],
    ['ledger', ['Ledger'], 'Bills, payments and invoices']];
  const band = 296, bandH = 86, low = 440;
  apps.forEach(([id, name, role], i) => {
    s.rect(x(i), y, w, h, { r:12, fill:t.wash, stroke:t.line });
    s.rect(x(i) + 12, y + 12, 34, 34, { r:10, fill:t[id] });
    s.icon(id, x(i) + 19, y + 19, 20, '#ffffff', 2);
    name.forEach((line, l) => s.text(line, x(i) + 55, y + (name.length > 1 ? 26 : 34) + l * 16, { size:13.5, weight:700, spacing:-.012 }));
    s.words(role, x(i) + 12, y + 70, w - 20, { size:12.5, weight:500, fill:t.dim, leading:18 });
    if (i) s.arrow(x(i) + w / 2, y + h + 8, x(i) + w / 2, band - 8, t[id], 2.5, 7);
  });
  s.text('writes', x(1) + w / 2 + 10, y + h + 33, { size:12, weight:600, fill:t.dim });
  s.arrow(x(0) + w + 8, y + 29, x(1) - 8, y + 29, t.sales, 2.5, 7);

  s.rect(x(1), band, 920 - 32 - x(1), bandH, { r:12, fill:t.band, stroke:t.rule });
  s.icon('folder', x(1) + 15, band + 12, 20, t.accent, 2);
  s.text('One shared folder', x(1) + 43, band + 27, { size:14, weight:700 });
  s.text('Files are added, never changed. Every one has a checksum.', x(1) + 43 + measure('One shared folder', { size:14, weight:700 }) + 12, band + 27, { size:12.5, weight:500, fill:t.dim });
  ['desk', 'purchasing', 'shipping', 'ledger'].forEach((id, i) => {
    const left = x(i + 1) + 6;
    s.rect(left, band + 43, w - 12, 30, { r:8, fill:t.card, stroke:t.line });
    s.circle(left + 13, band + 58, 4.5, { fill:t[id] });
    s.text('outbox/' + id, left + 24, band + 62.3, { size:12, weight:600 });
  });

  // Sales publishes no files. Its orders reach the folder through Demand Desk.
  const left = x(0) + w / 2;
  s.path(`M${left} ${y + h + 8}V${low + 42}q0 12 12 12H${x(1) - 12}`, { stroke:t.sales, strokeWidth:2.5, strokeDasharray:'2 7', strokeLinecap:'round' });
  s.rect(x(0) + 4, band + 14, w - 8, 56, { fill:t.card });
  s.text('Optional', left, band + 38, { size:12, weight:600, fill:t.dim, anchor:'middle' });
  s.text('order export', left, band + 54, { size:12, weight:600, fill:t.dim, anchor:'middle' });

  const wide = 2 * w + gap + w / 2, ops = 920 - 32 - x(1) - wide - gap;
  s.arrow(x(1) + wide / 2, band + bandH + 8, x(1) + wide / 2, low - 8, t.accent, 2.5, 7);
  s.text('only reads', x(1) + wide / 2 + 11, band + bandH + 34, { size:12, weight:600, fill:t.dim });
  s.rect(x(1), low, wide, 108, { r:14, fill:t.brand });
  s.mark(x(1) + 18, low + 19, 40);
  s.text('Workflow', x(1) + 72, low + 46, { size:21, weight:700, fill:t.brandInk, spacing:-.03 });
  s.text('One to-do list for the team, with owners and due dates.', x(1) + 18, low + 78, { size:13, weight:500, fill:'#d8e9e1' });
  s.text('It never changes anything in the other apps.', x(1) + 18, low + 96, { size:13, weight:500, fill:'#d8e9e1' });
  const ox = x(1) + wide + gap;
  s.arrow(ox + ops / 2, band + bandH + 8, ox + ops / 2, low - 8, t.rule, 2.5, 7);
  s.text('only reads', ox + ops / 2 + 11, band + bandH + 34, { size:12, weight:600, fill:t.dim });
  s.rect(ox, low, ops, 108, { r:14, fill:t.wash, stroke:t.line });
  s.rect(ox + 16, low + 19, 34, 34, { r:10, fill:t.operations });
  s.icon('operations', ox + 23, low + 26, 20, '#ffffff', 2);
  s.text('Operations', ox + 61, low + 41, { size:15, weight:700, spacing:-.012 });
  s.words('Compares the records and lists what disagrees.', ox + 16, low + 76, ops - 28, { size:12.5, weight:500, fill:t.dim, leading:18 });

  // Three apps have no part in an order. They hand their tasks to Workflow.
  const own = low + 108 + 62, cw = (856 - gap * 2) / 3, cx = i => 32 + i * (cw + gap) + cw / 2, bus = own - 22;
  s.path(`M${cx(0)} ${own - 8}V${bus + 10}q0 -10 10 -10H${cx(2) - 10}q10 0 10 10V${own - 8}`, { stroke:t.accent, strokeWidth:2.5, strokeLinecap:'round' });
  s.arrow(cx(1), own - 8, cx(1), low + 108 + 8, t.accent, 2.5, 7);
  s.text('send their own tasks', cx(1) + 11, low + 108 + 26, { size:12, weight:600, fill:t.dim });
  [['maintenance', 'Maintenance', 'Work orders and spare parts'], ['safety', 'Compliance & Safety', 'Inspections and incidents'],
    ['training', 'Continuing Education & Training', 'Courses and renewals']].forEach(([id, name, role], i) => {
    const left = 32 + i * (cw + gap);
    s.rect(left, own, cw, 60, { r:12, fill:t.wash, stroke:t.line });
    s.rect(left + 13, own + 13, 34, 34, { r:10, fill:t.operations });
    s.icon(id, left + 20, own + 20, 20, '#ffffff', 2);
    s.text(name, left + 57, own + 27, { size:13.5, weight:700, spacing:-.012 });
    s.text(role, left + 57, own + 45, { size:12.5, weight:500, fill:t.dim });
  });

  const base = own + 60 + 14;
  s.rect(32, base, 856, 38, { r:10, fill:t.wash, stroke:t.line });
  s.icon('central', 47, base + 9, 20, t.central, 2);
  s.text('Central Storage Backup', 77, base + 24, { size:13.5, weight:700, spacing:-.012 });
  s.text('installs, updates and backs up every app on a Windows PC.', 77 + measure('Central Storage Backup', { size:13.5, weight:700, spacing:-.012 }) + 9, base + 24, { size:13, weight:500, fill:t.dim });
  return s;
}

export function life(t) {
  const s = new Sheet(920, 430, t, {
    title:'How a task starts and finishes',
    description:'A record changes, a task appears, someone takes it, the work is done in the app that owns the record, and the task finishes itself. It comes back if the records change.'
  });
  s.frame('The life of a task', 'Tasks finish themselves when the records show the work is done', 'Nobody ticks a box to say an order was placed. The order says so.');
  const steps = [['file', 'A record changes', 'Goods arrive, an order runs late, a bill goes on hold.'],
    ['list', 'A task appears', 'It has a duty, a record number and usually a due date.'],
    ['person', 'Someone takes it', 'Or a manager hands it out. Notes stay with the task.'],
    ['gear', 'The work is done', 'In the app that owns the record, the way it always was.'],
    ['check', 'It finishes itself', 'The new record proves it, so the task moves to Finished.']];
  const w = 160, gap = 14, x = i => 32 + i * (w + gap), y = 146;
  s.path(`M${x(0) + 24} ${y}H${x(4) + 24}`, { stroke:t.name === 'light' ? '#cfe0d8' : '#2f4b43', strokeWidth:4, strokeLinecap:'round' });
  steps.forEach(([icon, title, text], i) => {
    const last = i === 4;
    s.circle(x(i) + 24, y, 28, { fill:t.card });
    s.circle(x(i) + 24, y, 23, last ? { fill:t.brand } : { fill:t.good });
    s.icon(icon, x(i) + 13.5, y - 10.5, 21, last ? t.lime : t.goodInk, last ? 2.6 : 2);
    s.text(title, x(i), y + 53, { size:15, weight:700, spacing:-.015 });
    s.words(text, x(i), y + 75, w - 8, { size:13, weight:500, fill:t.dim, leading:19 });
  });
  const states = [['stop', 'Blocked', 'The list shows it, and the task says what it is waiting for.', t.bad, t.badInk],
    ['search', 'Cannot be checked now', 'A file is missing or damaged. The task stays open.', t.warn, t.warnInk],
    ['lock', 'Needs a person', 'Customer invoices are private, so a person confirms.', t.good, t.goodInk],
    ['refresh', 'Comes back', 'Closed by hand, but the records changed since.', t.wash, t.ink]];
  const sw = (856 - 3 * 12) / 4;
  states.forEach(([icon, title, text, fill, ink], i) => {
    const left = 32 + i * (sw + 12), top = 306;
    s.rect(left, top, sw, 96, { r:12, fill, stroke:fill === t.wash ? t.line : undefined });
    s.icon(icon, left + 13, top + 13, 17, ink, 2.1);
    s.text(title, left + 37, top + 26.5, { size:13, weight:700, fill:ink, spacing:-.012 });
    s.words(text, left + 14, top + 49, sw - 24, { size:12.5, weight:500, fill:t.ink, leading:17.5 });
  });
  return s;
}

// What an uninstall removes and what it must leave alone.
export function folders(t) {
  const s = new Sheet(920, 476, t, {
    title:'What Workflow puts on a Windows PC',
    description:'Workflow owns its program folder, its data folder, a Start menu shortcut and its settings. The shared business files, the backups, the updater and the Node.js and Python runtimes belong to the whole suite.'
  });
  s.frame('On a Windows PC', 'What belongs to Workflow, and what the other apps still need');
  const w = 421, top = 96, h = 350;
  const column = (x, title, note, tone, ink, symbol, rows) => {
    s.rect(x, top, w, h, { r:14, fill:t.wash, stroke:t.line });
    s.path(`M${x} ${top + 58}V${top + 14}q0 -14 14 -14h${w - 28}q14 0 14 14v44Z`, { fill:tone });
    s.icon(symbol, x + 16, top + 18, 22, ink, 2);
    s.text(title, x + 48, top + 26, { size:14.5, weight:700, fill:ink, spacing:-.012 });
    s.text(note, x + 48, top + 45, { size:12.5, weight:500, fill:ink });
    rows.forEach(([icon, name, path], i) => {
      const y = top + 74 + i * (276 / rows.length);
      s.icon(icon, x + 18, y + 6, 19, t.dim, 1.9);
      s.text(name, x + 48, y + 14, { size:13.5, weight:700, spacing:-.01 });
      s.text(path, x + 48, y + 33, { size:12, weight:500, fill:t.dim });
    });
  };
  column(32, 'Only Workflow uses these', 'Remove them to uninstall it', t.bad, t.badInk, 'trash', [
    ['file', 'The program', '%LOCALAPPDATA%\\Programs\\Business Suite\\Workflow'],
    ['central', 'Accounts, tasks and history', '%USERPROFILE%\\.workflow'],
    ['play', 'The shortcut', 'Start > Business Suite > Workflow'],
    ['gear', 'Its settings', 'Windows user variables that start with WORKFLOW_']]);
  column(32 + w + 14, 'Every app shares these', 'Leave them while any other app remains', t.good, t.goodInk, 'lock', [
    ['folder', 'The shared business files', 'The folder that WORKFLOW_DATA_ROOT points to'],
    ['central', 'Backups', '%USERPROFILE%\\Central Storage Backups'],
    ['clock', 'The backup and update tasks', 'Central Storage Backup, Business Suite Updates'],
    ['gear', 'Node.js and Python', 'Private copies for the suite, under %LOCALAPPDATA%']]);
  return s;
}

export function network(t) {
  const s = new Sheet(920, 408, t, {
    title:'Two ways to run Workflow',
    description:'On one computer, only that computer can open Workflow. For a team, a private HTTPS address on the office network or VPN lets phones and laptops sign in. Workflow is never placed on the public internet.'
  });
  s.frame('Two ways to run it', 'Start on one computer. Add the team when you are ready.');
  const top = 98, h = 278, a = 330, b = 512;
  s.rect(32, top, a, h, { r:14, fill:t.wash, stroke:t.line });
  s.text('One computer', 52, top + 31, { size:15.5, weight:700, spacing:-.015 });
  s.text('Only this computer can open it', 52, top + 51, { size:13, weight:500, fill:t.dim });
  const device = (icon, x, y, label, note, on = false) => {
    s.rect(x - 32, y - 32, 64, 64, { r:16, fill:on ? t.brand : t.card, stroke:on ? undefined : t.line });
    if (on) s.mark(x - 18, y - 18, 36); else s.icon(icon, x - 15, y - 15, 30, t.ink, 1.6);
    s.text(label, x, y + 52, { size:13, weight:700, anchor:'middle' });
    if (note) s.text(note, x, y + 69, { size:12, weight:500, fill:t.dim, anchor:'middle' });
  };
  s.path(`M130 ${top + 130}H264`, { stroke:t.accent, strokeWidth:3 });
  device('monitor', 116, top + 130, 'Your browser', '127.0.0.1:4370');
  device('', 278, top + 130, 'Workflow', 'same computer', true);
  s.words('The default. Nothing else on the network can reach it.', 52, top + 233, a - 40, { size:13, weight:500, fill:t.dim, leading:19 });

  const x = 32 + a + 14;
  s.rect(x, top, b, h, { r:14, fill:t.wash, stroke:t.line });
  s.text('The whole team', x + 20, top + 31, { size:15.5, weight:700, spacing:-.015 });
  s.text('Phones and laptops on your office network or VPN', x + 20, top + 51, { size:13, weight:500, fill:t.dim });
  const cy = top + 130;
  s.path(`M${x + 66} ${cy}H${x + 440}`, { stroke:t.accent, strokeWidth:3 });
  device('phone', x + 66, cy, 'The team', 'signs in');
  s.rect(x + 150, cy - 17, 206, 34, { r:17, fill:t.good });
  s.icon('lock', x + 163, cy - 8.5, 16, t.goodInk, 2.2);
  s.text('https://work.example…', x + 187, cy + 4.6, { size:13, weight:700, fill:t.goodInk });
  s.text('Private address, encrypted', x + 253, cy + 40, { size:12, weight:500, fill:t.dim, anchor:'middle' });
  device('', x + 440, cy, 'Workflow', 'office computer', true);
  s.icon('stop', x + 20, top + 220, 18, t.badInk, 2);
  s.words('Not for the public internet. There is no hosted version, and Workflow itself sends nothing to a cloud service.', x + 46, top + 233, b - 74, { size:13, weight:500, fill:t.dim, leading:19 });
  return s;
}
