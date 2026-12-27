// The two-page PDF for a client, and the banner that opens the demo guide.
import { strict as assert } from 'node:assert';
import { esc, icon, latest, mark, usd } from './cards.mjs';

const whole = cents => usd(cents).replace('.00', '');
const image = (png, extra = '') => `<img ${extra} src="data:image/png;base64,${png.toString('base64')}">`;

// The bill that both pages and the banner are about, taken from the sample.
export function bill({ orders, records }) {
  const line = orders.find(l => l.po === 'PO-4002');
  const invoice = latest(records.find(r => r.id === line.ledgerRefs[0]));
  const { price } = invoice.lines[0], extra = line.billed - line.receipts;
  const total = line.qty * line.price, gap = invoice.total - line.receipts * line.price;
  const missing = extra * price, dearer = line.receipts * (price - line.price);
  assert.equal(line.dock, line.receipts);
  assert.equal(missing + dearer, gap);
  assert.ok(invoice.total < total, 'The story needs a bill below the order total.');
  return { ordered: line.qty, received: line.receipts, billed: line.billed, agreed: line.price, price, extra, total, asked: invoice.total, gap, missing, dearer };
}

// One crate is six wheels. The crate nobody received stands out.
function crates(b, height) {
  const each = 6, step = 26;
  const crate = (x, y, [top, left, right]) => `<g transform="translate(${x} ${y})" stroke="#102f3d" stroke-width="2.5" stroke-linejoin="round">
    <path fill="${left}" d="M-52 0 0 24V50L-52 26Z"/><path fill="${right}" d="M0 24 52 0V26L0 50Z"/><path fill="${top}" d="M-52 0 0-24 52 0 0 24Z"/><path fill="none" stroke="#fff" opacity=".35" d="M-26-12 26 12V37"/></g>`;
  const stacks = [['Ordered', b.ordered, ['#a4c5d8', '#668fa8', '#406981']], ['Received', b.received, ['#99f1dc', '#32bcaa', '#0d857f']], ['Billed', b.billed, ['#ffc39a', '#f09a63', '#c56f3d']]];
  const base = 268, extra = ['#ff9d87', '#ec5f4a', '#b73a2c'];
  const body = stacks.map(([name, count, colors], i) => {
    assert.equal(count % each, 0);
    const x = 70 + i * 156, high = count / each;
    return Array.from({ length: high }, (_, n) => crate(x, base - n * step, name === 'Billed' && n >= b.received / each ? extra : colors)).join('') +
      `<text x="${x}" y="${base + 94}" font-size="38" font-weight="720" letter-spacing="-1.5" text-anchor="middle" style="fill:${colors[0]}">${count}</text>
       <text x="${x}" y="${base + 120}" font-size="17" font-weight="550" text-anchor="middle" style="fill:#d5e4ea">${name}</text>`;
  }).join('');
  const x = 70 + 2 * 156, y = base - (b.billed / each - 1) * step;
  return `<svg class="crates" height="${height}" viewBox="0 16 460 380" role="img" aria-label="${b.ordered} ordered, ${b.received} received, ${b.billed} billed. One crate is ${each} wheels.">${body}
    <text x="${x}" y="${y - 56}" font-size="19" font-weight="680" text-anchor="middle" style="fill:#ffb6a5">${b.extra} wheels</text>
    <text x="${x}" y="${y - 36}" font-size="15.500" text-anchor="middle" style="fill:#e4c9c5">nobody received</text></svg>`;
}
const headline = b => `The dock counted ${b.received}. <em>The bill says ${b.billed}.</em>`;

export const banner = { name: 'crates', build: report => {
  const b = bill(report);
  return [`<section class="hero story"><div class="pitch"><div class="logo">${mark(36)}Operations</div><h1>${headline(b)}</h1>
    <p>Order, delivery and bill on one screen, with the records behind them.</p><small>Sample order PO-4002 &nbsp;·&nbsp; one crate is 6 wheels</small></div>${crates(b, 392)}</section>`, { width: 1280, height: 450 }];
} };

export function brief(report, overview) {
  const b = bill(report);
  const row = (name, id, app, wheels, price, amount, last) => `<tr${last ? ' class="flag"' : ''}><th scope="row">${name} <span class="mono">${id}</span></th><td>${esc(app)}</td><td>${wheels}</td><td>${price}</td><td>${amount}</td></tr>`;
  const foot = page => `<footer><span>Sample data. Smoky Hill Cycles is the fictional bicycle maker built into Operations.</span><span>${page} of 2</span></footer>`;
  const ticks = items => `<ul class="ticks">${items.map(text => `<li>${icon('check', 16)}<span>${text}</span></li>`).join('')}</ul>`;
  return `<article class="sheet"><div class="hero cover"><div class="pitch"><div class="logo">${mark(30)}Operations</div><h1>${headline(b)}</h1>
      <p>Operations puts your orders, deliveries and bills side by side, so a bill like this is questioned before it is paid.</p></div>${crates(b, 300)}</div>
    <div class="text"><h2>The total looked fine</h2>
      <p>The order was for ${whole(b.total)}. The bill came to ${whole(b.asked)}, which is ${whole(b.total - b.asked)} less, so a glance at the totals would pass it. Line by line, it asks for ${b.extra} wheels that have not arrived and ${whole(b.price - b.agreed)} more for every wheel.</p>
      <table><thead><tr><th scope="col">Record</th><th scope="col">Kept in</th><th scope="col">Wheels</th><th scope="col">Unit price</th><th scope="col">Amount</th></tr></thead><tbody>
        ${row('Ordered', 'PO-4002', 'Purchasing', b.ordered, usd(b.agreed), usd(b.total))}${row('Arrived', 'AV-5002', 'Shipping & Receiving', b.received, '', '')}
        ${row('Posted to stock', 'GR-6002', 'Purchasing', b.received, '', '')}${row('Billed', 'VI-7002', 'Ledger', b.billed, usd(b.price), usd(b.asked), true)}</tbody></table>
      <div class="adds"><div><strong>${whole(b.missing)}</strong><span>for ${b.extra} wheels that did not arrive</span></div><i>+</i><div><strong>${whole(b.dearer)}</strong><span>for ${whole(b.price - b.agreed)} more on the ${b.received} that did</span></div><i>=</i>
        <div class="total"><strong>${whole(b.gap)}</strong><span>to question before anyone pays</span></div></div>
      <h2>Three people, one set of facts</h2>
      <div class="asks"><div><b>Receiving</b>Is another delivery on its way, or were six wheels missed at the dock?</div><div><b>Purchasing</b>Did anyone agree to ${whole(b.price)} instead of ${whole(b.agreed)}?</div><div><b>Accounts payable</b>Settle it in Ledger once both answers are in.</div></div>
      <p class="fine">Operations points it out. Your people decide, and every correction is made in the app that owns the record.</p></div>${foot(1)}</article>
  <article class="sheet"><div class="text second"><div class="top"><h1>One list for the whole shift</h1><div class="logo">${mark(26)}Operations</div></div>
      <p>Your production, purchasing, shipping and accounting apps share their records in one folder on your PC. Operations checks the files, links the records by number and lists what disagrees, most urgent first.</p>
      <div class="shot">${image(overview, 'alt="The Operations overview with six items to review, inbound progress and returns. Sample data."')}</div>
      <div class="three"><div><h3>What it catches</h3>${ticks(['Bills for more than arrived, or above the agreed price', 'Deliveries nobody booked into stock', 'Needs that changed after the order went out', 'Packed orders that no longer match the sale', 'Shipments cancelled after they left'])}</div>
        <div><h3>What it takes</h3>${ticks(['One Windows or Linux PC that you control', 'Two apps to start: Purchasing and Ledger', 'One setup file on Windows, with daily backups and updates', 'No account, and no internet to run it'])}</div>
        <div><h3>Good to know</h3>${ticks(['It only reads. It never edits, approves or pays', 'US dollars, one computer, no sign-in', '22 of its 23 checks run today. The other one says what it is waiting for'])}</div></div>
      <div class="next"><div><b>See it in two minutes</b>Download it, double-click <b>Demo.cmd</b> and follow this same bill.<a href="https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations">github.com/bartytime4life/B.A.R.T.A/tree/main/apps/Operations</a></div>
        <div><b>Try it on your own orders</b>Ask about setup, a pilot or a version for your business.<a href="https://bartaaisolutions.com">bartaaisolutions.com</a></div></div></div>${foot(2)}</article>`;
}
