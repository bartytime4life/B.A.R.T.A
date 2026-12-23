// Charts of the built-in sample company. The numbers come from the same rules
// the app uses, so they change when the sample or the rules change.
import { readFileSync } from 'node:fs';
import { demoSnapshot } from '../../lib/demo.mjs';
import { integrate } from '../../lib/integration.mjs';
import { ownerOf } from '../../lib/steps.mjs';
import { buildReport } from '../../src/report.mjs';
import { Sheet, measure } from './kit.mjs';

const today = '2026-12-22';
const snapshot = demoSnapshot();
const work = integrate(snapshot, buildReport(snapshot, { demo:true }), { today, since:'2026-11-22',
  checkedReport:JSON.parse(readFileSync(new URL('../../lib/demo-report.json', import.meta.url))) });
export const tasks = work.steps;
const days = date => Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
export const urgency = task => !task.due ? 'none' : days(task.due) < 0 ? 'late' : days(task.due) <= 7 ? 'soon' : 'later';
const count = list => Object.fromEntries(['late', 'soon', 'later', 'none'].map(k => [k, list.filter(x => urgency(x) === k).length]));
const latest = (type, id) => snapshot.events.filter(e => e.type === type && e.id === id).at(-1).record;
const money = cents => '$' + (cents / 100).toLocaleString('en-US');
const sample = 'Sample data. Smoky Hill Cycles is a made-up company.';

const people = { buyer:'Buyer', purchase_approver:'Purchase approver', receiver:'Receiver', payables_clerk:'Payables clerk',
  payment_approver:'Payment approver', planner:'Planner', shipper:'Shipper', requester:'Sales' };

// One square per task: who it is for down the side, when it is due across.
export function morning(t) {
  const total = count(tasks);
  const s = new Sheet(920, 506, t, {
    title:`One morning at a sample company: ${tasks.length} tasks for ${Object.keys(people).length} duties`,
    description:`${total.late} tasks are late, ${total.soon} are due within seven days, ${total.later} are due later and ${total.none} have no due date.`
  });
  s.frame('A morning in Workflow', `${tasks.length} things to do, already sorted by person and by day`, 'December 22 at a sample bicycle maker. Each square is one task, marked with the kind of record behind it.');
  const label = 192, cell = 32, first = 14, top = 152;
  const columns = [...Array.from({ length:18 }, (_, i) => `2026-12-${first + i}`), 'gap', '2027-01-20', 'gap', 'none'];
  const widths = columns.map(c => c === 'gap' ? 9 : c === '2027-01-20' ? 40 : c === 'none' ? 60 : cell);
  const left = columns.map((_, i) => label + widths.slice(0, i).reduce((a, b) => a + b, 0));
  const right = 888;
  const place = task => columns.indexOf(task.due ?? 'none');
  const rows = Object.keys(people).map(duty => {
    const own = tasks.filter(x => x.duty === duty), stacks = Map.groupBy(own.filter(x => x.due), place);
    return { duty, own, stacks, deep:Math.max(1, ...[...stacks.values()].map(x => x.length)) };
  });
  const tile = 24, room = deep => deep * (tile + 3) + 9;
  const bottom = top + rows.reduce((h, r) => h + room(r.deep), 0), now = columns.indexOf(today);
  s.rect(left[0], top - 8, left[now] - left[0], bottom - top + 8, { r:8, fill:t.bad, opacity:t.name === 'light' ? .55 : .4 });
  s.rect(left[now], top - 8, widths[now], bottom - top + 8, { r:8, fill:t.brand, opacity:t.name === 'light' ? .1 : .55 });
  columns.forEach((c, i) => {
    if (c === 'gap') return;
    const middle = left[i] + widths[i] / 2;
    if (c === 'none') return s.text('No date', middle, top - 20, { size:12, weight:600, fill:t.dim, anchor:'middle' });
    if (c === '2027-01-20') return s.text('Jan 20', middle, top - 20, { size:12, weight:600, fill:t.dim, anchor:'middle' });
    if (c === today) s.circle(middle, top - 24.4, 12.5, { fill:t.brand });
    s.text(c.slice(8), middle, top - 20, { size:12, weight:c === today ? 700 : 500, fill:c === today ? t.brandInk : t.dim, anchor:'middle' });
  });
  s.text('December', label - 12, top - 20, { size:12, weight:600, fill:t.dim, anchor:'end' });
  let y = top;
  for (const { duty, own, stacks, deep } of rows) {
    const height = room(deep), middle = y + height / 2 - 1;
    s.line(32, y + height - 1, right, y + height - 1);
    s.text(people[duty], 32, middle + 5, { size:13.5, weight:600 });
    s.text(String(own.length), label - 12, middle + 5, { size:13.5, weight:500, fill:t.dim, anchor:'end' });
    const square = (task, x, top) => {
      const kind = urgency(task);
      s.rect(x, top, tile, tile, { r:6, fill:t[kind] });
      s.text(task.refs[0].split('-')[0], x + tile / 2, top + 15.8, { size:10, weight:700, anchor:'middle',
        fill:kind === 'soon' ? t.onSoon : kind === 'none' ? t.onNone : '#ffffff' });
    };
    for (const [i, list] of stacks) list.forEach((task, n) =>
      square(task, left[i] + (widths[i] - tile) / 2, middle - (list.length * (tile + 3) - 3) / 2 + n * (tile + 3)));
    own.filter(x => !x.due).forEach((task, n, list) =>
      square(task, left.at(-1) + (widths.at(-1) - list.length * (tile + 3) + 3) / 2 + n * (tile + 3), middle - tile / 2));
    y += height;
  }
  let x = 32;
  const legend = [['late', 'Late'], ['soon', 'Due in 7 days'], ['later', 'Due later'], ['none', 'No due date']];
  for (const [kind, name] of legend) {
    s.rect(x, bottom + 21, 14, 14, { r:4, fill:t[kind] });
    x += 21;
    x += s.text(String(total[kind]), x, bottom + 33, { size:14, weight:700 }) + 6;
    x += s.text(name, x, bottom + 33, { size:13, weight:500, fill:t.dim }) + 26;
  }
  s.text(sample, right, bottom + 33, { size:12, weight:500, fill:t.soft, anchor:'end' });
  s.height = Math.round(bottom + 58);
  return s.fit();
}

// One disputed vendor bill, first as 48 wheels and then as money.
export function bill(t) {
  const order = latest('purchase_order', 'PO-4002').lines[0], invoice = latest('vendor_invoice', 'VI-7002').lines[0];
  const [ordered, received, billed] = [order.qty, order.received_qty, invoice.qty];
  const fair = received * order.price, extra = (billed - received) * order.price, dearer = billed * (invoice.price - order.price);
  const asked = billed * invoice.price;
  const s = new Sheet(920, 452, t, {
    title:`A vendor bill for ${money(asked)} when ${money(fair)} of goods arrived`,
    description:`${ordered} wheels were ordered at ${money(order.price)}. ${received} arrived. The vendor billed ${billed} at ${money(invoice.price)}. ${billed - received} wheels that were not received add ${money(extra)}, and the higher price adds ${money(dearer)}.`
  });
  s.frame('What a mismatch looks like', `The bill says ${money(asked)}. What arrived is worth ${money(fair)}.`, 'Workflow compares the order, the receipt and the bill, then asks the payables clerk to look before anyone pays.');
  // Wheels, twelve to a row.
  const size = 27, wx = 32, wy = 150;
  s.text('48 wheels ordered', wx, wy - 14, { size:13.5, weight:700 });
  for (let i = 0; i < ordered; i++) {
    const cx = wx + 11 + (i % 12) * size, cy = wy + 13 + Math.floor(i / 12) * size;
    const [color, solid] = i < received ? [t.later, true] : i < billed ? [t.late, true] : [t.none, false];
    s.circle(cx, cy, 9.3, { fill:solid ? color : 'none', stroke:color, strokeWidth:1.8 });
    s.circle(cx, cy, 3, { fill:solid ? t.card : color });
  }
  const notes = [[t.later, String(received), 'arrived and were counted', true], [t.late, String(billed - received), 'billed but not received', true], [t.none, String(ordered - billed), 'still to come, not billed', false]];
  notes.forEach(([color, n, text, solid], i) => {
    const y = wy + 146 + i * 25;
    s.circle(wx + 9, y - 4.6, 6.5, { fill:solid ? color : 'none', stroke:color, strokeWidth:1.8 });
    s.text(n, wx + 25, y, { size:14, weight:700 });
    s.text(text, wx + 25 + measure(n, { size:14, weight:700 }) + 7, y, { size:13, weight:500, fill:t.dim });
  });
  // The same facts in dollars, as steps from what arrived to what was billed.
  const x0 = 420, base = 332, scale = 168 / asked, bw = 76, gap = 40;
  s.line(x0 - 8, base, 888, base, t.rule);
  const bars = [
    [0, fair, t.later, `${received} wheels`, `at the agreed ${money(order.price)}`, money(fair)],
    [fair, extra, t.late, `${billed - received} more wheels`, 'not received', '+' + money(extra)],
    [fair + extra, dearer, t.late, `${money(invoice.price - order.price)} more each`, `billed at ${money(invoice.price)}`, '+' + money(dearer)],
    [0, asked, t.name === 'light' ? t.brand : t.none, 'What the bill says', `${billed} wheels at ${money(invoice.price)}`, money(asked)]
  ];
  bars.forEach(([start, value, color, name, note, figure], i) => {
    const x = x0 + i * (bw + gap), h = value * scale, y = base - (start + value) * scale, r = 4;
    s.path(start ? `M${x} ${y + r}q0 -${r} ${r} -${r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}h-${bw}z` : `M${x} ${base}V${y + r}q0 -${r} ${r} -${r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${base}z`, { fill:color });
    if (i < 3) s.line(x + bw + 3, y, x + bw + gap - 3, y, t.rule, 1.2);
    s.text(figure, x + bw / 2, y - 9, { size:16, weight:700, anchor:'middle', spacing:-.015 });
    s.text(name, x + bw / 2, base + 22, { size:12.5, weight:700, anchor:'middle', spacing:-.01 });
    s.text(note, x + bw / 2, base + 39, { size:12, weight:500, fill:t.dim, anchor:'middle' });
  });
  s.rect(32, 392, 856, 36, { r:10, fill:t.bad });
  s.circle(49, 410, 4, { fill:t.badInk });
  const title = 'Bill needs a three-way review';
  s.text(title, 62, 414.8, { size:13.5, weight:700, fill:t.badInk });
  s.text(`PO-4002  ·  for the payables clerk  ·  ${money(asked - fair)} to question before paying`, 62 + measure(title, { size:13.5, weight:700 }) + 14, 414.8, { size:13, weight:500, fill:t.ink });
  s.text(sample, 888, 41, { size:12, weight:500, fill:t.soft, anchor:'end' });
  return s;
}

// One sale, every record linked to it, and every open task those records cause.
export function trace(t) {
  const id = 'DS-2002', sale = work.sales.find(x => x.id === id), next = tasks.filter(x => x.sales.includes(id));
  const names = { desk:'Demand Desk', purchasing:'Purchasing', shipping:'Shipping', ledger:'Ledger' };
  const records = [{ id, what:`${sale.qty} × ${sale.item}`, status:sale.status, app:'desk' }, ...sale.documents];
  const sort = ['desk', 'purchasing', 'ledger', 'shipping'];
  records.sort((a, b) => sort.indexOf(a.app) - sort.indexOf(b.app));
  const { shipped, packed, remaining } = sale.dispatch;
  const row = 37, top = 212, height = top + records.length * row + 62;
  const s = new Sheet(920, height, t, {
    title:`One sale, ${records.length} records and ${next.length} next steps`,
    description:`Sale ${id} for ${sale.qty} bicycles. ${shipped} shipped, ${packed} packed and ${remaining} left. ${records.length} records in four apps lead to ${next.length} open tasks.`
  });
  s.frame('One sale, all in one place', `${sale.qty} trail bikes: ${records.length} records in four apps, ${next.length} next steps`, `Sale ${id}, due December 30. Every line runs from a record to the task that depends on it.`);
  const bw = 856 / sale.qty;
  for (let i = 0; i < sale.qty; i++) {
    const color = i < shipped ? t.later : i < shipped + packed ? t.soon : t.name === 'light' ? '#dfe8e4' : '#2b423c';
    s.rect(32 + i * bw + 1, 116, bw - 2, 20, { r:5, fill:color });
  }
  let x = 32;
  for (const [color, value, name] of [[t.later, shipped, 'shipped'], [t.soon, packed, 'packed'], [t.name === 'light' ? '#c9d6d0' : '#3d5850', remaining, 'left to pack']]) {
    s.circle(x + 5, 156, 5, { fill:color });
    x += 17;
    x += s.text(String(value), x, 161, { size:14, weight:700 }) + 5;
    x += s.text(name, x, 161, { size:13, weight:500, fill:t.dim }) + 22;
  }
  s.text('Records', 32, top - 14, { size:12, weight:700, fill:t.dim });
  s.text('What happens next', 560, top - 14, { size:12, weight:700, fill:t.dim });
  const lw = 284, tx = 560, tw = 328, band = records.length * row / next.length;
  const recordY = new Map(records.map((r, i) => [r.id, top + i * row + 15]));
  // Order the tasks so that the lines cross as little as possible.
  const center = task => task.refs.map(r => recordY.get(r)).filter(Boolean).reduce((a, b, _, all) => a + b / all.length, 0);
  next.sort((a, b) => center(a) - center(b));
  next.forEach((task, i) => {
    const y = top + i * band + band / 2 - 2;
    for (const ref of task.refs) if (recordY.has(ref)) {
      const from = recordY.get(ref), lead = ref === task.refs[0];
      s.path(`M${32 + lw} ${from}C${32 + lw + 120} ${from} ${tx - 120} ${y} ${tx} ${y}`, { stroke:t[ownerOf(ref)], strokeWidth:lead ? 2.4 : 1.4, opacity:lead ? .9 : .42 });
    }
  });
  records.forEach((r, i) => {
    const y = top + i * row;
    s.rect(32, y, lw, 30, { r:8, fill:t.wash, stroke:t.line });
    s.path(`M36 ${y + 7}v16`, { stroke:t[r.app], strokeWidth:4, strokeLinecap:'round' });
    s.text(r.id, 47, y + 19.6, { size:12.5, weight:700 });
    s.text(r.what, 116, y + 19.6, { size:12.5, weight:500, fill:t.dim });
    s.text(names[r.app], 32 + lw - 10, y + 19.6, { size:12, weight:600, fill:t.dim, anchor:'end' });
  });
  next.forEach((task, i) => {
    const y = top + i * band + band / 2 - 2 - 21, kind = urgency(task);
    s.rect(tx, y, tw, 42, { r:9, fill:t.card, stroke:t.rule });
    s.text(task.title, tx + 13, y + 18, { size:13, weight:700, spacing:-.01 });
    s.text(people[task.duty], tx + 13, y + 34, { size:12, weight:500, fill:t.dim });
    const when = kind === 'late' ? `${-days(task.due)} days late` : kind === 'none' ? task.severity === 'high' ? 'High priority' : 'No date' : 'Due Dec ' + Number(task.due.slice(8));
    const [fill, ink] = kind === 'late' || when === 'High priority' ? [t.bad, t.badInk] : kind === 'soon' ? [t.warn, t.warnInk] : [t.wash, t.dim];
    s.pill(when, tx + tw - 11, y + 10, { size:11.5, height:22, fill, ink, anchor:'end', dot:true });
  });
  s.text(sample, 888, height - 24, { size:12, weight:500, fill:t.soft, anchor:'end' });
  s.text('Line color shows which app owns the record.', 32, height - 24, { size:12, weight:500, fill:t.soft });
  return s;
}
