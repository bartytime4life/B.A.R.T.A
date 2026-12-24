// Documentation graphics as HTML. Every figure that describes a business comes
// from the built-in sample, so a graphic cannot disagree with the app.
export const esc = value => String(value).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const paths = {
  desk:'M3 21V10l6 4v-4l6 4V4h5l1 17H3ZM7 18h1m3 0h1m3 0h1',
  purchasing:'M6 4H4v17h16V4h-3M8 3h8v4H8zM8 11h8M8 15h5',
  shipping:'M2 6h12v11H7m-4 0H2V6m12 3h4l4 5v3h-1m-4 0h-3M7 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0m14 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  ledger:'M5 3l2 1 2-1 3 1 3-1 2 1 2-1v18l-2-1-2 1-3-1-3 1-2-1-2 1V3ZM9 8h6m-6 4h6m-6 4h3',
  sales:'M4 5h3l2 11h9l2-8H8M10 20a1 1 0 1 0 0-.1M17 20a1 1 0 1 0 0-.1',
  workflow:'M4 6h3v3H4zM4 15h3v3H4zM11 7.500h9M11 16.500h9',
  backup:'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM9 12l2 2 4-4',
  folder:'M3 6h7l2 3h9v10H3z', check:'M5 12.500l4.500 4.500L19 7', dash:'M6 12h12',
  arrow:'M5 12h14m-6-6 6 6-6 6', down:'M12 5v14m-6-6 6 6 6-6', x:'M6 6l12 12M18 6 6 18', search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  back:'M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3', lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3.500 2', bin:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
  power:'M12 3v9M6.500 6.500a8 8 0 1 0 11 0', copy:'M8 8h12v12H8zM4 16V4h12', file:'M6 3h8l4 4v14H6zM14 3v5h4', keep:'M12 21s-8-5-8-11a4.500 4.500 0 0 1 8-3 4.500 4.500 0 0 1 8 3c0 6-8 11-8 11z',
  layers:'M12 3l9 5-9 5-9-5zM3 12.500l9 5 9-5M3 17l9 5 9-5', play:'M7 4l13 8-13 8z', window:'M3 5h18v14H3zM3 9.500h18M6 7.300h.1M8.500 7.300h.1'
};
export const icon = (name, size = 20) => `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24">${
  name === 'half' ? '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500a8.500 8.500 0 0 1 0 17z" fill="currentColor" stroke="none"/>' : `<path d="${paths[name]}"/>`}</svg>`;
export const mark = size => `<svg width="${size}" height="${size}" viewBox="0 0 36 36" aria-hidden="true"><path d="M18 1 34 9.500 18 18 2 9.500Z" fill="#ff9357"/><path d="m2 13 14.500 7.800V35L2 27.400Z" fill="#2fc1b5"/><path d="M34 13 19.500 20.800V35L34 27.400Z" fill="#a0e9dd"/></svg>`;
export const usd = cents => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 });
const day = value => new Date(value.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const head = (title, sub, sample = true) => `<div class="head"><div><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${sample ? '<span class="pill">Sample data</span>' : ''}</div>`;
const names = { desk: 'Demand Desk', purchasing: 'Purchasing', shipping: 'Shipping & Receiving', ledger: 'Ledger' };
export const latest = record => record.versions[0].values;

// Ordered, docked, posted and billed for one purchase order line.
function match({ orders, records }) {
  const line = orders.find(l => l.po === 'PO-4002');
  const bill = latest(records.find(r => r.id === line.ledgerRefs[0]));
  const { price } = bill.lines[0];
  const arrived = line.receipts, extra = line.billed - arrived;
  const fair = arrived * line.price, gap = bill.total - fair;
  const left = 142, scale = n => n / 50 * 352;
  const bar = (x, y, w, fill) => `<path d="M${x} ${y}h${w - 5}a5 5 0 0 1 5 5v14a5 5 0 0 1 -5 5h-${w - 5}z" fill="var(--${fill})"/>`;
  const rows = [['Ordered', line.qty, 'in Purchasing'], ['Docked', line.dock, 'in Shipping'], ['Posted', arrived, 'to stock'], ['Billed', line.billed, 'in Ledger']].map(([name, value, app], i) => {
    const y = 40 + i * 64;
    return `<text x="0" y="${y + 10}" font-size="18" font-weight="650">${name}</text><text x="0" y="${y + 31}" font-size="15.500" class="muted">${app}</text>
      ${name === 'Billed' ? `<path d="M${left} ${y}h${scale(arrived) - 1.5}v24h-${scale(arrived) - 1.5}z" fill="var(--accent)"/>${bar(left + scale(arrived) + 1.5, y, scale(extra) - 1.5, 'flag')}` : bar(left, y, scale(value), 'context')}
      <text x="${left + scale(value) + 12}" y="${y + 19}" font-size="21" font-weight="680">${value}</text>`;
  }).join('');
  const x = left + scale(arrived), end = left + scale(line.billed);
  return { name: 'three-way-match', html: head('The bill asks for more than arrived, at a higher price',
    `${line.po} · ${esc(line.label)} · ${esc(line.vendor)}`) + `<div class="match">
    <svg width="540" height="308" role="img"><path d="M${x} 20v226" stroke="var(--muted)" stroke-width="1.500" stroke-dasharray="6 4"/>${rows}
      <text x="${x}" y="11" font-size="16" class="muted" text-anchor="middle">${arrived} received</text>
      <path d="M${x + 2} 264v9H${end}v-9" fill="none" stroke="var(--flag)" stroke-width="1.500"/>
      <text x="${(x + end) / 2}" y="297" font-size="17" font-weight="650" text-anchor="middle">${extra} billed, not received</text></svg>
    <div class="sum"><dl><div><dt>What the bill asks for</dt><dd><span>${line.billed} × ${usd(price)}</span>${usd(bill.total)}</dd></div>
      <div><dt>What arrived, at the ordered price</dt><dd><span>${arrived} × ${usd(line.price)}</span>${usd(fair)}</dd></div></dl>
      <div class="big"><span>To question before paying</span><strong>${usd(gap)}</strong>
      <p><b>${usd(extra * price)}</b> for ${extra} wheels not received</p><p><b>${usd(arrived * (price - line.price))}</b> from ${usd(price - line.price)} more on each wheel that was</p></div></div></div>` };
}

// One sale split into units that have gone, are packed or are still owed.
function balance({ dispatch }) {
  const s = dispatch.find(d => d.id === 'DS-2002');
  const awaiting = s.shipped - s.fulfilled;
  const parts = [[s.fulfilled, 'Shipped', 'and counted by Demand Desk', 'step1', 'onStep1'], [awaiting, 'Shipped', 'Desk has yet to count them', 'step2', 'onStep2'],
    [s.packed, 'Packed', 'not gone yet', 'step3', 'onStep3'], [s.remaining, 'Still to pack', 'the figure to plan with', 'rest', 'onRest']];
  const wrong = s.qty - s.shipped - s.fulfilled - s.packed;
  const columns = `grid-template-columns:${parts.map(([n]) => `minmax(0,${n}fr)`).join(' ')}`;
  return { name: 'outbound-balance', html: head(`${s.qty} bikes sold. ${s.remaining} still to pack.`, `${s.id} · ${s.item} · two apps report the same departures at different times`) +
    `<div class="segments" style="${columns}">${parts.map(([n, , , fill, on]) => `<div style="background:var(--${fill});color:var(--${on})"><strong>${n}</strong></div>`).join('')}</div>
    <div class="segments keys" style="${columns}">${parts.map(([, a, b]) => `<div><b>${a}</b>${b}</div>`).join('')}</div>
    <div class="compare"><div><b>${icon('x', 19)}Subtract everything both apps report</b>${s.qty} − ${s.shipped} shipped − ${s.fulfilled} counted − ${s.packed} packed = <code>${wrong}</code>. The same ${s.fulfilled} bikes come off twice, and the customer is ${s.remaining - wrong} short.</div>
    <div class="answer"><b>${icon('check', 19)}Count each departure once</b>${s.qty} − ${s.fulfilled} counted − ${awaiting} awaiting Desk − ${s.packed} packed = <code>${s.remaining}</code>. Operations matches shipment numbers before it subtracts.</div></div>` };
}

// The balance of one vendor bill through a payment, a void and a new payment.
function payments({ records }) {
  const bill = records.find(r => r.id === 'VI-7001');
  const points = bill.versions.toReversed().map(v => ({ at: v.at, due: v.values.total - v.values.paid - v.values.credited }));
  const first = Date.parse(points[0].at), last = Date.parse(points.at(-1).at) + 24 * 36e5;
  const x = at => 92 + (Date.parse(at) - first) / (last - first) * 812, y = cents => 146 - cents / 67200 * 122;
  let line = `M${x(points[0].at)} ${y(points[0].due)}`;
  for (const p of points.slice(1)) line += `H${x(p.at)}V${y(p.due)}`;
  line += 'H904';
  const labels = [['Approved', bill.id], ['Paid', 'PAY-9001'], ['Voided', 'PAY-9001'], ['Paid again', 'PAY-0001']];
  return { name: 'payment-history', html: head('Paid, voided, paid again. Only one payment counts.', `What ${bill.id} still owed, day by day · ${usd(points[0].due)} for PO-4001`) +
    `<svg width="924" height="236" role="img">
      ${[0, 67200].map(v => `<path d="M92 ${y(v)}H904" stroke="var(--grid)"/><text x="78" y="${y(v) + 6}" font-size="16" class="muted" text-anchor="end">$${v / 100}</text>`).join('')}
      <path d="${line}V146H${x(points[0].at)}Z" fill="var(--purchasing)" opacity=".1"/><path d="${line}" fill="none" stroke="var(--purchasing)" stroke-width="2.500" stroke-linejoin="round"/>
      ${points.map((p, i) => `<circle cx="${x(p.at)}" cy="${y(p.due)}" r="6.500" fill="var(--purchasing)" stroke="var(--card)" stroke-width="2.500"/>
        <text x="${x(p.at)}" y="184" font-size="17" font-weight="650" ${i ? 'text-anchor="middle"' : 'text-anchor="start" dx="-8"'}>${labels[i][0]}</text>
        <text x="${x(p.at)}" y="207" font-size="15.500" class="muted mono" ${i ? 'text-anchor="middle"' : 'text-anchor="start" dx="-8"'}>${labels[i][1]}</text>
        <text x="${x(p.at)}" y="230" font-size="15.500" class="muted" ${i ? 'text-anchor="middle"' : 'text-anchor="start" dx="-8"'}>${day(p.at)}</text>`).join('')}</svg>` };
}

// A purchase order line followed through four apps, by the day each record changed.
function story({ records }) {
  const version = (id, rev = 1) => records.find(r => r.id === id).versions.find(v => v.rev === rev);
  const qty = (id, rev) => (version(id, rev).values.lines?.[0] ?? version(id, rev).values).qty;
  const price = id => usd(version(id).values.lines[0].price).replace('.00', '');
  const events = [
    ['desk', 'MR-1002', 1, `${qty('DS-2002', 1)} bikes sold, ${qty('MR-1002', 1)} wheels needed`, 'DS-2002, MR-1002'],
    ['desk', 'MR-1002', 2, `Sale grows to ${qty('DS-2002', 2)}, need to ${qty('MR-1002', 2)}`, 'MR-1002, revision 2', 'R03'],
    ['purchasing', 'PR-3002', 1, `Request ${qty('PR-3002')}`, 'PR-3002'],
    ['purchasing', 'PO-4002', 1, `Order ${qty('PO-4002')} at ${price('PO-4002')}`, 'PO-4002'],
    ['purchasing', 'GR-6002', 1, `Post ${qty('GR-6002')} to stock`, 'GR-6002'],
    ['shipping', 'AV-5002', 1, `${qty('AV-5002')} wheels arrive`, 'AV-5002'],
    ['ledger', 'VI-7002', 1, `Billed ${qty('VI-7002')} at ${price('VI-7002')}`, 'VI-7002', 'R07']
  ].map(([lane, id, rev, title, detail, flag]) => ({ lane, id, date: version(id, rev).at.slice(0, 10), title, detail, flag }));
  const days = [...new Set(events.map(e => e.date))].sort();
  const lanes = Object.keys(names), step = 88;
  const x = e => 196 + days.indexOf(e.date) * 132, y = e => lanes.indexOf(e.lane) * step + step / 2;
  const [need, , request, order, posted, arrived, billed] = events;
  // Leave a record downwards, run along the gap above the next lane, then drop in.
  const link = (a, b, side = 0) => { const gap = lanes.indexOf(b.lane) * step, to = x(b) - side, r = 9;
    return `<path d="M${x(a)} ${y(a)}V${gap - r}q0 ${r} ${r} ${r}H${to - r}q${r} 0 ${r} ${r}V${y(b) - (side ? r : 0)}${side ? `q0 ${r} ${r} ${r}H${x(b)}` : ''}"/>`; };
  return { name: 'order-story', html: head('One order, four apps, two weeks', 'The wheels behind Sales order SO-1002, joined by record number instead of by memory') +
    `<svg width="924" height="${lanes.length * step + 34}" role="img">
      ${lanes.map((lane, i) => `<rect y="${i * step + 4}" width="924" height="${step - 8}" rx="12" fill="var(--quiet)"/>
        <rect y="${i * step + 4}" width="5" height="${step - 8}" rx="2.500" fill="var(--${lane})"/>
        <text x="22" y="${i * step + step / 2 + 6}" font-size="17" font-weight="650">${lane === 'shipping' ? 'Shipping' : names[lane]}</text>`).join('')}
      <g fill="none" stroke="var(--context)" stroke-width="2">${link(need, request)}${link(order, arrived, 24)}<path d="M${x(arrived)} ${y(arrived)}V${y(posted)}"/>${link(arrived, billed)}
        <path d="M${x(request)} ${y(request)}H${x(posted)}M${x(need)} ${y(need)}H${x(events[1])}"/></g>
      ${days.map(d => `<text x="${x({ date: d })}" y="${lanes.length * step + 27}" font-size="15.500" class="muted" text-anchor="middle">${day(d)}</text>`).join('')}
      ${events.map(e => { const last = e === billed, tx = x(e) + (last ? -16 : 15), halo = `text-anchor="${last ? 'end' : 'start'}" paint-order="stroke" stroke="var(--quiet)" stroke-width="6" stroke-linejoin="round"`;
        return `<circle cx="${x(e)}" cy="${y(e)}" r="${e.flag ? 9.5 : 7}" fill="var(--${e.flag ? 'flag' : e.lane})" stroke="var(--quiet)" stroke-width="3"/>
        <text x="${tx}" y="${y(e) - 9}" font-size="16.500" font-weight="650" ${halo}>${esc(e.title)}</text>
        <text x="${tx}" y="${y(e) + 22}" font-size="14.500" class="muted mono" ${halo}>${e.detail}</text>`; }).join('')}
    </svg><div class="legend"><span><i class="swatch" style="background:var(--flag);border-radius:50%"></i><b>Raised by Operations</b></span>
      <span><b class="mono">R03</b> The need changed after ordering</span><span><b class="mono">R07</b> The bill disagrees with order and receipt</span></div>` };
}

// Every check, grouped by the question it answers.
export const groups = [
  ['Planning and buying', { R01: 'Bought with no stated need', R02: 'Need past its release date', R03: 'Need changed after ordering', R04: 'Closed with the wrong quantity' }],
  ['Dock and stock', { R15: 'Arrival with no receipt', R16: 'Receipt differs from arrival', R13: 'Stock value against the books' }],
  ['Bills and payments', { R05: 'Receipt with no bill', R06: 'Bill with no order', R07: 'Bill, order and receipt differ', R08: 'Payment differs from its bill', R12: 'Unpaid bills against the books' }],
  ['Shipping', { R18: 'Shipped more than was sold', OPS05: 'Packed goods no longer match', OPS01: 'Cancelled after it left', R17: 'Shipped but not invoiced' }],
  ['Returns', { OPS02: 'Return conflicts with its source', OPS03: 'Customer return cancelled', OPS04: 'Vendor return cancelled' }],
  ['Files and controls', { R11: 'File missing or altered', R09: 'Unknown vendor or item', R10: 'Records that contradict', R14: 'Requester approved payment' }]
];
const states = { checked: ['good', 'check', 'Full check'], partial: ['warn', 'half', 'Partial check'], unavailable: ['none', 'dash', 'Not available yet'] };
function coverage({ checks, findings }) {
  const count = state => checks.filter(c => c.state === state).length;
  const row = ([code, text]) => {
    const [tone, sign] = states[checks.find(c => c.code === code).state], found = findings.filter(f => f.code === code).length;
    return `<div class="check"><span class="mono">${code}</span><span>${text}</span>${found ? `<span class="found">${found}</span>` : ''}<span class="dot ${tone}">${icon(sign, 15)}</span></div>`;
  };
  return { name: 'check-coverage', html: head(`${count('checked') + count('partial')} checks run today. The other ${count('unavailable')} tell you what’s missing.`,
    'Each check states what it could see. An empty list never means “all clear” unless the evidence was there.') +
    `<div class="groups">${groups.map(([title, list]) => `<div class="group"><h3>${title}</h3>${Object.entries(list).map(row).join('')}</div>`).join('')}</div>
    <div class="legend">${Object.entries(states).map(([state, [tone, sign, label]]) => `<span><span class="dot ${tone}">${icon(sign, 15)}</span><span><b>${label}</b> · ${count(state)}</span></span>`).join('')}
      <span><span class="found">1</span> Found in the sample</span></div>` };
}

// How much reading the review saves.
function numbers({ feeds, records, findings }) {
  const sum = key => Object.values(feeds).reduce((n, f) => n + f[key], 0);
  const revisions = records.reduce((n, r) => n + r.versions.length, 0);
  const stat = (n, text, last = '') => `<div class="stat ${last}"><strong>${n}</strong><span>${text}</span></div>`;
  return { name: 'review-numbers', html: head(`${revisions} record changes in. ${findings.length} things to look at.`, 'One review of the sample bicycle maker built into Operations') +
    `<div class="steps">${[stat(sum('batches'), 'files checked, byte&nbsp;for&nbsp;byte'), stat(revisions, 'record changes from four apps'), stat(sum('records'), 'current records, linked by number'),
      stat(findings.length, 'to look at, each with an owner and a next step', 'last')].join(icon('arrow', 26))}</div>` };
}

export const dataCards = report => [numbers, match, story, balance, payments, coverage].map(card => card(report));
