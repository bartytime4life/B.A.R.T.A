import { strict as assert } from 'node:assert';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build, pageName, titles } from '../scripts/wiki.mjs';
import { demoSnapshot } from '../src/demo.mjs';
import { buildReport } from '../src/report.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(join(root, file), 'utf8').replaceAll('\r\n', '\n');
const guides = ['README.md', ...Object.keys(titles).map(name => 'docs/' + name)];
const prose = text => text.replace(/^ *```[\s\S]*?^ *```$/gm, '');
const plain = text => text.replace(/[*`]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
const report = buildReport(demoSnapshot(), { demo: true });

function anchors(file) {
  const seen = new Map();
  return new Set([...prose(read(file)).matchAll(/^#+ (.+)$/gm)].map(([, title]) => {
    const slug = plain(title).toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').trim().replaceAll(' ', '-');
    const n = seen.get(slug) ?? 0;
    seen.set(slug, n + 1);
    return n ? slug + '-' + n : slug;
  }));
}
function links(text) {
  return [...prose(text).matchAll(/\]\(([^)\s]+)\)/g), ...text.matchAll(/\b(?:href|src|srcset)="([^"]+)"/g)].map(m => m[1]);
}
// Rows of every table under one heading, as lists of cells.
function rows(file, heading) {
  const section = read(file).split(/^#+ /m).find(part => part.startsWith(heading + '\n'));
  assert.ok(section, file + ' has no heading ' + heading);
  return [...section.matchAll(/^\|(.+)\|$/gm)].map(([, row]) => row.split('|').map(cell => cell.trim()))
    .filter(row => !/^:?-+/.test(row[0])).slice(1);
}

test('every guide is listed, and every link, heading and picture in it exists', () => {
  assert.deepEqual(readdirSync(join(root, 'docs')).filter(n => n.endsWith('.md')).sort(), Object.keys(titles).sort());
  const table = read('docs/README.md').match(/<table>[\s\S]+?<\/table>/)[0];
  const listed = [links(rows('README.md', 'All the guides').join('\n')), links(table).map(link => 'docs/' + link)];
  const problems = [];
  for (const [name, title] of Object.entries(titles).filter(([name]) => name !== 'README.md')) {
    if (!read('docs/' + name).startsWith('# ' + title + '\n')) problems.push(name + ' has another title than the lists');
    if (!listed.every(list => list.includes('docs/' + name))) problems.push(name + ' is missing from a list of guides');
  }
  for (const file of guides) {
    for (const link of links(read(file)).filter(l => !/^(https?:|mailto:)/.test(l))) {
      const [path, anchor] = link.split('#');
      const target = path ? posix.join(posix.dirname(file), path) : file;
      if (!existsSync(join(root, target))) problems.push(file + ' links to missing ' + link);
      else if (anchor && !anchors(target).has(anchor)) problems.push(file + ' links to missing heading ' + link);
    }
  }
  for (const [, file, anchor] of read('public/help.html').matchAll(/Operations\/blob\/main\/([^"#]+)(?:#([^"]+))?"/g)) {
    if (!existsSync(join(root, file))) problems.push('help links to missing ' + file);
    else if (anchor && !anchors(file).has(anchor)) problems.push('help links to missing heading ' + file + '#' + anchor);
  }
  assert.deepEqual(problems, []);
});

test('every picture is described, used and small', () => {
  const used = new Set();
  for (const file of guides) {
    const text = read(file);
    for (const [tag] of text.matchAll(/<img\b[^>]*>/g)) assert.match(tag, /\balt="[^"]{12,}"/, file + ': ' + tag);
    for (const link of links(text)) if (link.includes('assets/')) used.add(posix.basename(link));
  }
  const names = readdirSync(join(root, 'docs/assets'));
  // GitHub shows the last one when someone shares a link to the repository.
  assert.deepEqual(names.filter(name => !used.has(name)), ['social-preview.png']);
  for (const name of names) if (name.endsWith('-light.png')) assert.ok(names.includes(name.replace('-light', '-dark')), name);
  const sizes = [...names.map(name => 'assets/' + name), 'Operations-brief.pdf'].map(name => statSync(join(root, 'docs', name)).size);
  assert.ok(Math.max(...sizes) < 1e6 && sizes.reduce((a, b) => a + b) < 6e6, 'Pictures travel with every update. Keep them small.');
});

test('the page of checks agrees with the code on roles, priorities, coverage and limits', () => {
  const groups = ['Planning and buying', 'Dock and stock', 'Bills and payments', 'Shipping', 'Returns', 'Files and controls'];
  const source = Object.fromEntries(read('src/reconcile.mjs').split("\n  check('").slice(1)
    .map(part => [part.slice(0, part.indexOf("'")), [...new Set([...part.matchAll(/flag\('(\w+)'/g)].map(m => m[1]))].sort()]));
  const listed = new Map();
  let code;
  for (const [name, finds, priority, role] of groups.flatMap(group => rows('docs/checks.md', group))) {
    code = /\*\*(\w+)\*\*/.exec(name)?.[1] ?? code;
    if (!listed.has(code)) listed.set(code, { unavailable: /^\*Unavailable/.test(finds), role, priorities: [] });
    if (priority) listed.get(code).priorities.push(priority.toLowerCase());
  }
  assert.deepEqual([...listed.keys()].sort(), report.checks.map(c => c.code).sort());
  for (const { code, resolver, state } of report.checks) {
    const row = listed.get(code);
    assert.equal(row.unavailable, state === 'unavailable', code);
    assert.equal(row.role.toLowerCase().replaceAll(' ', '_'), resolver, code);
    if (state !== 'unavailable') assert.deepEqual(row.priorities.sort(), source[code], code);
  }
  const count = state => report.checks.filter(c => c.state === state).length;
  assert.match(read('docs/checks.md'), new RegExp(`\\*\\*${23 - count('unavailable')} checks run today\\*\\* when all four apps are connected: ${count('checked')} in full, and ${count('partial')} with`));
  const limits = JSON.parse(read('docs/alignment/reconciliation.json')).defaults;
  assert.deepEqual(rows('docs/checks.md', 'Limits in numbers').map(row => plain(row[1])), [
    limits.arrival_without_receipt_days + ' days', limits.receipt_without_invoice_days + ' days', String(limits.quantity_tolerance),
    `More than ${limits.price_tolerance_percent}% and more than $${(limits.price_tolerance_minor_units / 100).toFixed(2)}`,
    limits.shipment_without_invoice_days + ' days'
  ]);
});

test('the number of checks for each set of apps is the number that runs', () => {
  const modules = { Purchasing: 'purchasing', 'Demand Desk': 'desk', 'Shipping & Receiving': 'shipping', Ledger: 'ledger' };
  function running(names) {
    const { site, feeds, events, books } = demoSnapshot();
    for (const [name, module] of Object.entries(modules)) {
      if (!names.includes(name)) feeds[module] = { state: 'missing', batches: 0, records: 0, latestAt: null, issues: [], types: [] };
    }
    const kept = events.filter(e => feeds[e.module].state === 'verified');
    return buildReport({ site, feeds, events: kept, books }, { demo: true }).checks.filter(c => c.state !== 'unavailable').length;
  }
  const table = rows('docs/suite.md', 'Start with the apps you have');
  assert.equal(table.length, 5);
  for (const [apps, count] of table) {
    const names = Object.keys(modules).filter(name => apps === 'All four' || apps.includes(name));
    assert.equal(Number(count), running(names), apps);
  }
  assert.ok(read('README.md').includes(`Purchasing and Ledger together already run ${running(['Purchasing', 'Ledger'])} checks, and all four publishing apps run ${running(Object.keys(modules))}.`));
});

test('figures quoted from the sample are the ones the sample gives', () => {
  const { events } = demoSnapshot();
  const { desk, purchasing, shipping, ledger } = report.feeds;
  const feeds = [desk, purchasing, shipping, ledger];
  const total = field => feeds.reduce((n, feed) => n + feed[field], 0);
  const wheels = report.orders.find(o => o.po === 'PO-4002');
  const bill = report.records.find(r => r.id === 'VI-7002').versions[0].values;
  const usd = cents => '$' + (cents / 100).toLocaleString('en-US');
  const exact = cents => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 });
  const asked = bill.total / wheels.billed, missing = wheels.billed - wheels.receipts;

  const summary = `${total('batches')} files are checked byte for byte. They hold ${events.length} record changes from four apps, ` +
    `which make ${total('records')} current records linked by number. ${report.findings.length} of them need a look`;
  for (const file of ['README.md', 'docs/README.md']) assert.ok(read(file).includes(summary), file);
  assert.ok(read('README.md').includes(`${wheels.qty} ordered, ${wheels.dock} docked, ${wheels.receipts} posted to stock and ${wheels.billed} billed. ` +
    `The bill asks for ${wheels.billed} at ${usd(asked)}, which is ${usd(bill.total)}. What arrived at the ordered price of ${usd(wheels.price)} is ${usd(wheels.receipts * wheels.price)}.`));
  const under = wheels.qty * wheels.price - bill.total;
  for (const file of ['README.md', 'docs/tour.md', 'docs/demo.md']) assert.ok(read(file).includes(`${usd(under)} less than the order`), file);
  assert.ok(read('docs/gallery.md').includes(`At ${exact(bill.total)}, the bill is ${exact(under)} less than the order`));

  // The tables under the charts, in the order the page shows them.
  const cells = heading => rows('docs/gallery.md', heading).map(row => row.map(plain));
  assert.deepEqual(cells('From 84 changes to 6 things to look at').map(row => row.slice(1).map(Number)),
    [...feeds.map(feed => [feed.batches, feed.records]), [total('batches'), total('records')]]);
  const [stages, amounts] = [cells('A bill checked against order and delivery').slice(0, 4), cells('A bill checked against order and delivery').slice(5)];
  assert.deepEqual(stages.map(row => row.slice(2)), [[wheels.qty, exact(wheels.price)], [wheels.dock, ''], [wheels.receipts, ''], [wheels.billed, exact(asked)]].map(row => row.map(String)));
  assert.deepEqual(amounts.map(row => row[2]), [bill.total, wheels.receipts * wheels.price, bill.total - wheels.receipts * wheels.price,
    missing * asked, wheels.receipts * (asked - wheels.price)].map(exact));
  const sale = report.dispatch.find(s => s.id === 'DS-2002');
  const [first, second, third] = report.records.find(r => r.id === 'MR-1002').versions.map(v => v.values.qty).reverse();
  assert.equal(third, undefined);
  const script = rows('docs/demo.md', 'The five-minute demo').map(row => row[1]);
  assert.ok(script[1].includes(`${wheels.billed} billed, ${wheels.qty} ordered and ${wheels.receipts} received, at ${exact(asked)} against ${exact(wheels.price)}.`));
  assert.ok(script[2].includes(`rose from ${first} to ${second}`));
  assert.ok(script[3].includes(`${sale.qty} sold, ${sale.shipped} shipped, ${sale.packed} packed and ${sale.remaining} remaining.`));
  assert.deepEqual(cells('What is left to ship').map(row => Number(row[1])),
    [sale.fulfilled, sale.shipped - sale.fulfilled, sale.packed, sale.remaining, sale.qty]);
  const owed = report.records.find(r => r.id === 'VI-7001').versions.toReversed()
    .filter(v => v.values.status !== 'draft').map(v => exact(v.values.total - v.values.paid - v.values.credited));
  assert.deepEqual(cells('A payment that was voided and replaced').map(row => row[3]), owed);
});

test('the reports page lists the tiles, the CSV columns and what each file holds', () => {
  const { needs, orders, dock, balance } = report.metrics;
  assert.deepEqual(rows('docs/reports.md', 'The four tiles').map(row => row[2]),
    [needs.length, orders.length, dock.length, '$' + (balance / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })].map(String));

  const page = read('public/app.js');
  const columns = [...page.match(/const rows=\[\[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.deepEqual(rows('docs/reports.md', 'The CSV file').map(row => plain(row[0])), columns);

  // The page and the saved summary leave the same details out.
  const details = page.match(/const \{([\w,]+),\.\.\.summary\}=report/)[1].split(',').sort();
  assert.deepEqual([...read('src/watch.mjs').matchAll(/(\w+): undefined/g)].map(m => m[1]).sort(), details);
  const keys = rows('docs/reports.md', 'Use a report in a script').map(row => [...row[0].matchAll(/`(\w+)`/g)].map(m => m[1]));
  assert.deepEqual(keys.flat().sort(), Object.keys(report).sort());
  assert.deepEqual(keys.find(row => row.includes('records')).sort(), details);
});

test('the settings page lists every option and variable the app reads', () => {
  const server = read('server.mjs');
  const options = [...server.match(/parseArgs\(\{ options: \{([\s\S]*?)\n  \}\}\);/)[1].matchAll(/(\w+): \{ type:/g)].map(m => '--' + m[1]);
  const listed = rows('docs/settings.md', 'Start options').map(row => /`(--\w+)/.exec(row[0])[1]);
  assert.deepEqual(listed.sort(), options.sort());
  const variables = new Set([...(server + read('central-backup.cjs')).matchAll(/\b((?:OPERATIONS|CENTRAL)_[A-Z_]+)\b/g)].map(m => m[1]));
  assert.deepEqual(rows('docs/settings.md', 'Variables').map(row => plain(row[0])).sort(), [...variables].sort());
});

test('messages quoted in troubleshooting are the ones the app prints', () => {
  const code = ['server.mjs', 'src/reader.mjs', 'src/watch.mjs', 'central-backup.cjs', 'Install-Backup.ps1', 'Ensure-Node.ps1', 'Ensure-Python.ps1'].map(read).join('\n');
  const start = rows('docs/troubleshooting.md', 'It does not start').map(row => row[0]).filter(m => /^`[A-Z][^']*`$/.test(m)).map(plain);
  const site = rows('docs/troubleshooting.md', 'When the site folder is refused').flatMap(row => row[0].split(/(?<=\.) (?=[A-Z])/));
  const feed = rows('docs/troubleshooting.md', 'Rejected').flatMap(row => row[0].split(/(?<=\.) (?=[A-Z])/));
  assert.ok(start.length >= 5 && site.length >= 10 && feed.length >= 10);
  for (const message of [...start, ...site]) assert.ok(code.includes(message), message);
  for (const message of feed) assert.ok(code.toLowerCase().includes(message.toLowerCase()), message);
});

test('the wiki has every guide, only full addresses and no broken page links', () => {
  const pages = build();
  assert.deepEqual([...pages.keys()].sort(), [...Object.keys(titles).map(pageName), '_Footer', '_Sidebar'].sort());
  // Published on December 23, 2026. Changing one of these breaks links that people already have.
  for (const name of ['Home', 'Client-demo', 'Install-and-launch', 'Connect-the-suite', 'Review-a-shift', 'Metrics-and-reports',
    'Backups-and-drafts', 'Troubleshooting', 'Move-or-uninstall', 'Project-history']) assert.ok(pages.has(name), name);
  const heading = new Set(Object.keys(titles).filter(file => pageName(file).replaceAll('-', ' ') !== titles[file]).map(pageName));
  for (const [name, text] of pages) {
    // GitHub prints the page name as a title, so a page needs its own only when the two differ.
    assert.equal(/^# /m.test(prose(text)), heading.has(name), name + ' has the wrong number of titles');
    assert.ok(!/^> \[!/m.test(prose(text)), name + ' keeps an alert that wikis do not show');
    for (const link of links(text)) {
      assert.match(link, /^(https?:\/\/|mailto:|#)/, name + ': ' + link);
      const page = /Operations\/wiki\/([^#/_]+)/.exec(link)?.[1];
      if (page) assert.ok(pages.has(page), name + ': ' + link);
    }
  }
  assert.equal([...pages.get('_Sidebar').matchAll(/^- /gm)].length, Object.keys(titles).length - 1);
});
