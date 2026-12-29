// Cedar & Pine Workshop, a made-up business with 40 customers, 12 suppliers, 120 items and ten planted mistakes.
// The files follow the layout of QuickBooks Online reports as its help describes them. None is a real export.
import { crc32, deflateRawSync } from 'node:zlib';

const pad = (n, size) => String(n).padStart(size, '0');
const usd = cents => `${cents < 0 ? '-' : ''}${Math.trunc(Math.abs(cents) / 100).toLocaleString('en-US')}.${pad(Math.abs(cents) % 100, 2)}`;
const title = name => [['Cedar & Pine Workshop'], [name], ['As of November 30, 2026'], []];
export const date = '2026-11-30';

const trees = ['Harbor', 'Maple', 'Birch', 'Willow', 'Aspen', 'Juniper', 'Linden', 'Hazel', 'Rowan', 'Elder'], trades = ['Street Cafe', 'Row School', 'Dental', 'Books'];
const customers = trades.flatMap((t, j) => trees.map((n, i) => ({ name: `${n} ${t}`, company: `${n} ${t} LLC`, street: `${10 + i} ${n} St`, city: 'Portland', state: 'ME', zip: pad(4101 + j, 5), phone: `555-0${100 + j * 10 + i}`, email: `${n}.${j}@example.com`.toLowerCase(), terms: 'Net 30' })));
const makers = ['Keystone Hardware', 'Oak Yard', 'Bright Finish', 'Northern Glue', 'Valley Screw', 'True Edge Tools', 'Lakeside Glass', 'Summit Fabric', 'Prairie Foam', 'Canyon Steel', 'Coastal Paint', 'Delta Packaging'];
const suppliers = makers.map((name, i) => ({ name, email: `orders${i}@example.com`, phone: `555-01${pad(50 + i, 2)}`, terms: i % 2 ? 'Net 15' : 'Net 30' }));
const things = ['Brass hinge', 'Oak panel', 'Wood glue', 'Wood screw', 'Drawer slide', 'Knob', 'Varnish', 'Glass shelf', 'Foam pad', 'Steel leg'];
const items = Array.from({ length: 120 }, (_, i) => ({ sku: pad(417 + i * 7, 6), name: `${things[i % 10]} ${1 + Math.floor(i / 10)}`, supplier: makers[i % 12], cents: 125 + i * 37, onHand: (i * 13) % 60 + 1 }));
const invoices = Array.from({ length: 9 }, (_, i) => ({ party: customers[i * 4].name, number: String(1088 + i), issued: `11/${pad(3 + i, 2)}/2026`, due: `12/${pad(3 + i, 2)}/2026`, cents: 120000 + i * 4125 }));
const bills = Array.from({ length: 5 }, (_, i) => ({ party: makers[i], number: `K-${881 + i}`, issued: `11/${pad(9 + i, 2)}/2026`, due: `12/${pad(9 + i, 2)}/2026`, cents: 98000 + i * 13204 }));
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
// The truth: what the books say once every mistake is put right.
export const truth = { customers: 40, suppliers: 12, items: 120, receivable: sum(invoices, i => i.cents), payable: sum(bills, b => b.cents), stock: sum(items, x => x.cents * x.onHand), units: sum(items, x => x.onHand), bank: 2754009 };

function plant() {
  const c = structuredClone(customers), s = structuredClone(suppliers), x = structuredClone(items), i = structuredClone(invoices), b = structuredClone(bills);
  c.push({ ...c[0], name: 'harbor  street cafe', email: '' });                  // 1. The same customer twice
  c[5].email = 'juniper.0(at)example.com';                                        // 2. An email that can't work
  x[0].sku = '417';                                                              // 3. A code that lost its zeros
  x[11].supplier = '';                                                           // 4. An item without a supplier
  x[20].onHand = -4;                                                             // 5. Less than nothing in stock
  x[31].sku = x[30].sku;                                                         // 6. One code on two items
  x[40].cents = null;                                                            // 7. Stock without a cost
  i[3].issued = '13/11/2026';                                                    // 8. A date with day and month swapped
  i[6].party = 'Hazel Bakery';                                                   // 9. An invoice for someone not on the list
  b.push({ ...b[2] });                                                           // 10. The same bill twice
  return { c, s, x, i, b };
}
export const mistakes = ['customers:twice', 'customers:email', 'items:zeros', 'items:nosupplier', 'items:negative', 'items:twice', 'items:nocost', 'invoices:date', 'invoices:party', 'bills:twice'];
// What someone who knows the workshop would answer to each.
export const answers = {
  'customers:twice': { choice: 'join' }, 'customers:email': { choice: 'enter', value: customers[5].email }, 'items:zeros': { choice: 'full' },
  'items:nosupplier': { choice: 'enter', value: items[11].supplier }, 'items:negative': { choice: 'enter', value: String(items[20].onHand) },
  'items:twice': { choice: 'enter', value: items[31].sku }, 'items:nocost': { choice: 'enter', value: usd(items[40].cents) },
  'invoices:date': { choice: 'swap' }, 'invoices:party': { choice: 'enter', value: invoices[6].party }, 'bills:twice': { choice: 'skip' },
};

export function sheets() {
  const { c, s, x, i, b } = plant();
  const people = list => [['Name', 'Company name', 'Street Address', 'City', 'State', 'Country', 'Zip', 'Phone', 'Email', 'Terms', 'Attachments', 'Open balance'], ...list.map(p => [p.name, p.company ?? '', p.street ?? '', p.city ?? '', p.state ?? '', p.street ? 'USA' : '', p.zip ?? '', p.phone, p.email, p.terms, '', '0.00'])];
  const grouped = (list, name, kind) => {
    const rows = [...title(name), ['Date', 'Transaction type', 'Num', 'Due date', 'Open balance']];
    for (const who of new Set(list.map(d => d.party))) {
      const own = list.filter(d => d.party === who);
      rows.push([who, '', '', '', ''], ...(kind === 'Bill' ? [['555-0150', '', '', '', '']] : []), ...own.map(d => [d.issued, kind, d.number, d.due, usd(d.cents)]), [`Total for ${who}`, '', '', '', '$' + usd(sum(own, d => d.cents))]);
    }
    return [...rows, ['TOTAL', '', '', '', '$' + usd(sum(list, d => d.cents))]];
  };
  const accounts = [['Checking', truth.bank], ['Accounts Receivable (A/R)', truth.receivable], ['Inventory Asset', truth.stock], ['Tools and equipment', 900000], ['Accounts Payable (A/P)', -truth.payable], ['Visa card', -112040], ['Sales of Product Income', -4120000], ['Cost of Goods Sold', 2430000], ['Rent or Lease', 690000]];
  accounts.push(['Opening Balance Equity', -sum(accounts, a => a[1])]);
  const debits = sum(accounts, a => Math.max(a[1], 0));
  return {
    'Trial balance.csv': [...title('Trial Balance'), ['', 'Debit', 'Credit'], ...accounts.map(([name, n]) => [name, n > 0 ? usd(n) : '', n < 0 ? usd(-n) : '']), ['TOTAL', '$' + usd(debits), '$' + usd(debits)]],
    'Customers.csv': people(c), 'Vendors.csv': people(s),
    'Products.xlsx': [['Product/Service Name', 'SKU', 'Type', 'Sales Price / Rate', 'Purchase Cost', 'Preferred Vendor', 'Quantity On Hand', 'Reorder Point'],
      ...x.map(y => [y.name, y.sku, 'Inventory', 20, y.cents === null ? '' : y.cents / 100, y.supplier, y.onHand, 2]), ['Assembly work', '', 'Service', 65, '', '', '', '']],
    'Open invoices.csv': grouped(i, 'Open Invoices', 'Invoice'), 'Unpaid bills.csv': grouped(b, 'Unpaid Bills', 'Bill'),
    'Employee pay.csv': [['Employee', 'Social Security Number', 'Gross pay'], ['Pat Example', '000-00-0000', '1,000.00']],
  };
}

export const csv = rows => Buffer.from(rows.map(r => r.map(v => /[",\n]/.test(v) ? `"${String(v).replaceAll('"', '""')}"` : v).join(',')).join('\r\n'));
const xml = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const letter = n => (n > 25 ? letter(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + n % 26);
export function zip(files) {
  const parts = [], index = [];
  let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const data = Buffer.from(body), packed = deflateRawSync(data), path = Buffer.from(name), head = Buffer.alloc(30), entry = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50); head.writeUInt16LE(20, 4); head.writeUInt16LE(8, 8);
    entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(at, 42);
    for (const [b, o] of [[head, 14], [entry, 16]]) { b.writeUInt32LE(crc32(data), o); b.writeUInt32LE(packed.length, o + 4); b.writeUInt32LE(data.length, o + 8); b.writeUInt16LE(path.length, o + 12); }
    parts.push(head, path, packed); index.push(entry, path);
    at += 30 + path.length + packed.length;
  }
  const directory = Buffer.concat(index), end = Buffer.alloc(22), n = Object.keys(files).length;
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(n, 8); end.writeUInt16LE(n, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, directory, end]);
}
// A small workbook. A cell is text, a number, or {v: number, s: style} with style 1 for a date and 2 for six digits,
// or {f: formula} for one that hasn't been worked out.
export function workbook(rows) {
  const cell = (v, r, c) => v === '' ? '' : v.f ? `<c r="${letter(c)}${r}"><f>${xml(v.f)}</f><v>0</v></c>` : typeof v === 'object' ? `<c r="${letter(c)}${r}" s="${v.s}"><v>${v.v}</v></c>` : typeof v === 'number' ? `<c r="${letter(c)}${r}"><v>${v}</v></c>` : `<c r="${letter(c)}${r}" t="inlineStr"><is><t>${xml(v)}</t></is></c>`;
  return zip({
    'xl/workbook.xml': '<workbook xmlns:r="x"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/styles.xml': '<styleSheet><numFmts count="1"><numFmt numFmtId="164" formatCode="000000"/></numFmts><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${rows.map((row, i) => `<row r="${i + 1}">${row.map((v, c) => cell(v, i + 1, c)).join('')}</row>`).join('')}</sheetData></worksheet>`,
  });
}
export const files = () => Object.fromEntries(Object.entries(sheets()).map(([name, rows]) => [name, name.endsWith('.xlsx') ? workbook(rows) : csv(rows)]));
