// Build the GitHub wiki from docs/ and this folder, and check every internal link.
// node .github/wiki/build.mjs <output folder>
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';

const here = import.meta.dirname;
const root = resolve(here, '../..');
const out = resolve(process.argv[2] ?? join(root, 'dist/wiki'));
const repo = 'https://github.com/bartytime4life/Sales';
const media = 'https://raw.githubusercontent.com/wiki/bartytime4life/Sales/images/';
const titles = {
  'order-review':'Order-Review', pilot:'Pilot-Checklist', 'quick-help':'Quick-Reference', history:'Project-History',
  tour:'Product-Tour', install:'Installation', 'user-guide':'User-Guide', 'how-it-works':'How-It-Works',
  suite:'The-Business-Suite', companions:'Connect-the-Apps', configuration:'Settings', backup:'Backup-and-Restore',
  assistant:'Ask-AI', security:'Security-and-Privacy', troubleshooting:'Troubleshooting', uninstall:'Uninstall', development:'Development'
};

const pages = new Map(Object.entries(titles).map(([file, title]) => [join(root, 'docs', file + '.md'), title]));
for (const file of readdirSync(here).filter(f => f.endsWith('.md'))) pages.set(join(here, file), basename(file, '.md'));
// The README and help index have no page of their own. Home covers both.
const checked = [...pages.keys(), join(root, 'README.md'), join(root, 'docs/README.md')];

const read = file => readFileSync(file, 'utf8');
const prose = text => text.replace(/^```[\s\S]*?^```/gm, '');
const anchors = new Map();
function anchorsOf(file) {
  if (!anchors.has(file)) {
    const seen = new Map();
    anchors.set(file, new Set([...prose(read(file)).matchAll(/^#{1,6} (.+)$/gm)].map(([, title]) => {
      const slug = title.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replaceAll(' ', '-');
      const n = seen.get(slug) ?? 0;
      seen.set(slug, n + 1);
      return n ? slug + '-' + n : slug;
    })));
  }
  return anchors.get(file);
}

const problems = [];
function target(file, link) {
  if (/^(https?:|mailto:)/.test(link)) return link;
  const [path, anchor] = link.split('#');
  const full = path ? resolve(dirname(file), path) : file;
  const fail = why => { problems.push(relative(root, file) + ' → ' + link + ' (' + why + ')'); return link; };
  if (!existsSync(full)) return fail('missing file');
  if (anchor && !anchorsOf(full).has(anchor)) return fail('missing heading');
  const hash = anchor ? '#' + anchor : '';
  if (!path) return hash;
  if (['sales-brief.pdf', 'order-review.html'].some(name => full === join(root, 'docs', name)))
    return media + basename(full);
  if (dirname(full) === join(root, 'docs/images')) return media + basename(full);
  if (pages.has(full)) return repo + '/wiki/' + pages.get(full) + hash;
  if (full === join(root, 'README.md')) {
    const home = join(here, 'Home.md');
    if (anchor && pages.has(file) && !anchorsOf(home).has(anchor)) return fail('heading missing from Home');
    return repo + '/wiki' + hash;
  }
  return repo + '/blob/main/' + relative(root, full).replaceAll('\\', '/') + hash;
}
function convert(file) {
  return read(file).replace(/(\]\()([^)\s]+)(\))|((?:src|href)=")([^"]+)(")/g,
    (_, a, link, b, c, attr, d) => (a ?? c) + target(file, link ?? attr) + (b ?? d));
}

const orders = JSON.parse(read(join(root, '.github/art/demo-data.json')));
const usd = cents => cents ? '$' + (cents / 100).toLocaleString('en-US') : '';
function orderBook() {
  const customers = Map.groupBy(orders, o => o.customer);
  const sum = (rows, stage) => rows.filter(o => !stage || o.stage === stage).reduce((n, o) => n + o.total, 0);
  const line = (name, rows) => '| ' + [name, ...['sent','confirmed','quote',null].map(s => usd(sum(rows, s)))].join(' | ') + ' |';
  return [...[...customers].sort((a, b) => sum(b[1]) - sum(a[1])).map(([name, rows]) => line(name, rows)), line('**All customers**', orders)].join('\n');
}
const deliveries = () => orders.filter(o => o.balance).map(o =>
  '| ' + [o.id, o.customer, o.units, o.balance.dispatched, o.balance.applied, o.balance.remaining].join(' | ') + ' |').join('\n');

mkdirSync(join(out, 'images'), { recursive:true });
for (const file of checked) {
  let text = convert(file);
  if (!pages.has(file)) continue;
  // GitHub already prints the page name as a title.
  text = text.replace(/^# .+\n+/, '').replace('<!-- order-book-table -->', orderBook).replace('<!-- delivery-table -->', deliveries);
  writeFileSync(join(out, pages.get(file) + '.md'), text);
}
cpSync(join(root, 'docs/images'), join(out, 'images'), { recursive:true });
for (const file of ['sales-brief.pdf', 'order-review.html'])
  cpSync(join(root, 'docs', file), join(out, 'images', file));
if (problems.length) {
  console.error('Broken links:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('Built ' + pages.size + ' wiki pages in ' + out);
