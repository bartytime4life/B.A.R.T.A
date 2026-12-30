// What the Switch to B.A.R.T.A guide knows about files from other software. No page and no server in here:
// recognize a file, match its columns, find what needs a person's answer, and make the lists each app imports.
// The apps check everything again. This only makes sure the person sees problems before that.

const key = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const same = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const loose = s => key(s).replace(/\b(llc|inc|ltd|co|corp|company|the)\b/g, '').replace(/\bstreet\b/g, 'st').replace(/\band\b/g, '').replace(/ /g, '');

// Each kind of list: which app takes it, and its columns with the headings other software uses for them.
const party = who => [
  { id: 'name', label: 'Name', needed: true, names: ['display name', `${who} full name`, `${who} name`, 'supplier full name', 'supplier name', who, 'supplier', 'name', 'company name', 'company', 'organization', 'contact name', 'client', 'full name'] },
  { id: 'email', label: 'Email', names: ['email', 'email address', 'emailaddress', 'main email', 'e mail'] },
  { id: 'phone', label: 'Phone', names: ['phone', 'phone number', 'phone numbers', 'main phone', 'telephone', 'mobile', 'work phone'] },
  { id: 'address', label: 'Address', many: true, names: ['billing address', 'bill address', 'address', 'street address', 'bill street', 'bill city', 'bill state', 'bill zip', 'bill country', 'billing street', 'street', 'address line 1', 'address 1', 'address line 2', 'address 2', 'city', 'town', 'billing city', 'state', 'province', 'county', 'region', 'billing state', 'zip', 'zip code', 'postal code', 'postcode', 'billing zip', 'country', 'billing country', ...[1, 2, 3, 4, 5].flatMap(n => [`bill to ${n}`, `bill from ${n}`])] },
  { id: 'terms', label: 'Payment terms', names: ['payment terms', 'terms', 'term'] },
  { id: 'active', label: 'Active or not', names: ['active status', 'active', 'status'] },
];
const papers = (who, what) => [
  { id: 'party', label: who === 'customer' ? 'Customer' : 'Supplier', names: [who, `${who} name`, `${who} full name`, ...(who === 'customer' ? ['client', 'client name'] : ['supplier', 'supplier name']), 'contact', 'contact name', 'name', 'display name', 'company'] },
  { id: 'number', label: 'Number', names: [`${what} number`, `${what} no`, what, 'invoice number', 'number', 'num', 'no', 'document number', 'reference', 'ref'] },
  { id: 'issued', label: 'Date', needed: true, names: [`${what} date`, 'issue date', 'issued', 'date', 'transaction date', 'txn date'] },
  { id: 'due', label: 'Due date', names: ['due date', 'due'] },
  { id: 'owed', label: 'Still unpaid', needed: true, names: ['open balance', 'amount due', 'balance due', 'outstanding', 'outstanding amount', 'amount outstanding', 'unpaid amount', 'unpaid', 'remaining amount', 'due amount', 'balance'] },
  { id: 'type', label: 'Kind of transaction', names: ['transaction type', 'type'] },
];
export const kinds = {
  customers: { name: 'Customers', app: 'accounting', one: 'customer', fields: party('customer') },
  suppliers: { name: 'Suppliers', app: 'both', one: 'supplier', fields: [...party('vendor'), { id: 'category', label: 'Category', names: ['category', 'vendor type', 'supplier type'] }] },
  items: { name: 'Items and stock', app: 'purchasing', one: 'item', fields: [
    { id: 'sku', label: 'Item code (SKU)', names: ['sku', 'item code', 'product code', 'part number', 'item number', 'code', 'manufacturer s part number', 'mpn'] },
    { id: 'name', label: 'Name', needed: true, names: ['product service full name', 'product service name', 'item name', 'product name', 'product service', 'name', 'item', 'product', 'description', 'sales description'] },
    { id: 'supplier', label: 'Supplier', names: ['preferred vendor', 'preferred supplier', 'supplier', 'supplier name', 'vendor', 'vendor name'] },
    { id: 'price', label: 'What you pay for one', names: ['purchase cost', 'unit cost', 'cost', 'cost price', 'average cost', 'avg cost', 'buy price', 'purchase price', 'standard cost'] },
    { id: 'onHand', label: 'In stock', names: ['quantity on hand', 'qty on hand', 'on hand', 'onhand', 'in stock', 'stock on hand', 'stock', 'quantity', 'qty'] },
    { id: 'unit', label: 'Unit', names: ['u m', 'unit of measure', 'unit', 'uom'] },
    { id: 'point', label: 'Reorder point', names: ['reorder point', 'reorder pt min', 'reorder pt', 'reorder level', 'min', 'minimum'] },
    { id: 'target', label: 'Target stock', names: ['target stock', 'max', 'maximum'] },
    { id: 'lead', label: 'Lead time in weeks', names: ['lead time in weeks', 'lead time weeks'] },
    { id: 'barcode', label: 'Barcode', names: ['barcode', 'gtin', 'upc'] },
    { id: 'type', label: 'Kind of item', names: ['type', 'item type', 'product type'] },
    { id: 'active', label: 'Active or not', names: ['active status', 'active', 'status'] } ] },
  accounts: { name: 'Trial balance', app: 'accounting', one: 'account', fields: [
    { id: 'name', label: 'Account', needed: true, names: ['account name', 'full name', 'account', 'name', 'ledger account', 'description'] },
    { id: 'code', label: 'Number', names: ['account code', 'account number', 'account no', 'acct no', 'code', 'number', 'nominal code'] },
    { id: 'type', label: 'Type', names: ['account type', 'type', 'category', 'classification'] },
    { id: 'debit', label: 'Debit', names: ['ytd debit', 'debit', 'debits'] },
    { id: 'credit', label: 'Credit', names: ['ytd credit', 'credit', 'credits'] },
    { id: 'balance', label: 'Balance', names: ['balance', 'closing balance', 'ending balance', 'amount', 'net'] } ] },
  invoices: { name: 'Unpaid invoices', app: 'accounting', one: 'unpaid invoice', fields: papers('customer', 'invoice') },
  bills: { name: 'Unpaid bills', app: 'accounting', one: 'unpaid bill', fields: papers('vendor', 'bill') },
  machines: { name: 'Machines', app: 'maintenance', one: 'machine', fields: [
    { id: 'code', label: 'Asset tag', names: ['asset tag', 'asset id', 'asset number', 'asset no', 'equipment id', 'equipment number', 'equipment no', 'machine id', 'machine number', 'machine no', 'unit number', 'tag', 'code', 'id', 'number'] },
    { id: 'name', label: 'Name', needed: true, names: ['asset name', 'equipment name', 'machine name', 'equipment', 'machine', 'asset', 'name', 'vehicle', 'description'] },
    { id: 'zone', label: 'Area', names: ['area', 'location', 'zone', 'department', 'site', 'room', 'building', 'line'] },
    { id: 'plan', label: 'Service task', names: ['service task', 'pm task', 'maintenance task', 'task', 'service', 'pm', 'procedure', 'maintenance type'] },
    { id: 'interval', label: 'Days between services', names: ['interval days', 'days between services', 'frequency days', 'pm interval days', 'service interval days', 'every days', 'interval', 'frequency', 'pm frequency', 'service interval', 'interval months', 'frequency months', 'pm interval months', 'service interval months', 'interval weeks', 'frequency weeks'] },
    { id: 'next', label: 'Next service', names: ['next service', 'next service date', 'next pm', 'next pm date', 'next due', 'next due date', 'next maintenance', 'next maintenance date', 'service due', 'due date', 'due'] },
    { id: 'active', label: 'Active or not', names: ['active status', 'active', 'status'] } ] },
  spares: { name: 'Spare parts', app: 'maintenance', one: 'spare part', fields: [
    { id: 'code', label: 'Part number', names: ['part number', 'part no', 'part id', 'part code', 'spare part number', 'sku', 'item code', 'code', 'item number', 'id', 'number'] },
    { id: 'name', label: 'Name', needed: true, names: ['part name', 'spare part', 'part', 'part description', 'name', 'description', 'item', 'item name'] },
    { id: 'qty', label: 'In stock', names: ['quantity on hand', 'qty on hand', 'on hand', 'in stock', 'stock', 'quantity', 'qty', 'available'] },
    { id: 'min', label: 'Minimum', names: ['minimum', 'min', 'minimum quantity', 'min qty', 'reorder point', 'reorder level'] },
    { id: 'price', label: 'What you pay for one', names: ['unit cost', 'cost', 'unit price', 'price', 'average cost', 'purchase cost'] },
    { id: 'active', label: 'Active or not', names: ['active status', 'active', 'status'] } ] },
  duties: { name: 'Inspections and obligations', app: 'safety', one: 'record', fields: [
    { id: 'sort', label: 'Type', names: ['record type', 'type', 'kind', 'category'] },
    { id: 'title', label: 'Title', needed: true, names: ['title', 'inspection', 'obligation', 'requirement', 'permit', 'corrective action', 'compliance item', 'action item', 'task', 'item', 'subject', 'name', 'action', 'description'] },
    { id: 'area', label: 'Location', names: ['location', 'area', 'site', 'department', 'zone', 'building'] },
    { id: 'owner', label: 'Owner', names: ['owner', 'responsible', 'responsible person', 'assigned to', 'assignee', 'person responsible', 'responsible party'] },
    { id: 'priority', label: 'Priority', names: ['priority', 'risk', 'risk level', 'severity'] },
    { id: 'due', label: 'Due date', needed: true, names: ['due date', 'due', 'next due', 'next due date', 'next inspection', 'next inspection date', 'deadline', 'expiration date', 'expiry date', 'expires', 'renewal date', 'target date'] },
    { id: 'often', label: 'Repeats', names: ['repeat', 'repeats', 'frequency', 'recurrence', 'interval', 'how often'] },
    { id: 'ref', label: 'Reference', names: ['reference', 'ref', 'record id', 'id', 'number', 'permit number', 'document'] },
    { id: 'description', label: 'Details', names: ['details', 'notes', 'description', 'comments'] },
    { id: 'status', label: 'Status', names: ['status', 'state'] } ] },
};
// The lists Maintenance keeps. An app that got nothing from the person's files is left alone.
const plant = ['machines', 'spares'];
export const order = ['accounts', 'customers', 'suppliers', 'items', 'invoices', 'bills', 'machines', 'spares', 'duties'];

const pay = /^(ssn|social security( number)?|(gross|net|regular|hourly|annual) (pay|wages?|salary|rate)|pay rate|hourly rate|salary|wages?|date of birth|birth date|dob|routing number|bank account( number)?|injury|diagnosis)$/;

// Which kind of list a sheet is, and the row its headings are on. A file of private records is only named, never used.
// Past transactions are 'history': the guide says what to export instead.
export function recognize({ name, sheet, rows }) {
  const label = `${name} ${sheet}`, filled = row => row.filter(c => key(c)).length;
  // Only what stands above the first row of columns is a title. Further down, “Payroll” or “Wages” is just an account.
  const top = rows.findIndex(row => filled(row) > 1), title = key(label + ' ' + rows.slice(0, Math.max(top, 0)).flat().join(' '));
  let best = { kind: null, head: 0, score: 0 };
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const heads = rows[i].map(key);
    if (heads.filter(Boolean).length < 2) continue;
    const has = list => list.some(h => heads.includes(h));
    const headings = !best.kind && !rows[i].some(c => /^[^\p{L}]*\d[^\p{L}]*$/u.test(c ?? ''));
    if (headings && heads.some(h => pay.test(h)) || (i === top && /\b(payroll|employees?|pay stubs?|injur\w*)\b/.test(title) && !has(['open balance', 'debit'])))
      return { kind: 'private', head: i, score: 9 };
    // A trial balance or a list of open invoices never has both a date and an account on each row.
    if (headings && has(['date', 'transaction date']) && has(['split', 'posting', 'account', 'account name', 'distribution account']) && has(['amount', 'debit']) && !has(['open balance']))
      return { kind: 'history', head: i, score: 9 };
    const find = kind => kinds[kind].fields.filter(f => has(f.names)).length;
    const field = (kind, id) => has(kinds[kind].fields.find(f => f.id === id).names);
    const options = [];
    const buying = has(['vendor', 'vendor name', 'supplier', 'supplier name', 'bill number', 'bill no', 'bill date']) || /\b(bills?|payables?|vendors?|suppliers?)\b/.test(title);
    const selling = has(['customer', 'customer name', 'client', 'invoice date']) || /\b(invoices?|receivables?|customers?)\b/.test(title);
    if (field('invoices', 'issued') && field('invoices', 'owed') && !has(['debit']))
      options.push([buying && !(selling && !/\bbills?\b/.test(title)) ? 'bills' : 'invoices', 20]);
    if ((has(['debit', 'debits', 'ytd debit']) && has(['credit', 'credits', 'ytd credit'])) || (/trial balance/.test(title) && field('accounts', 'balance')))
      options.push(['accounts', 20]);
    const spare = /\b(spares?|spare parts?|mro)\b/.test(title) || heads.some(h => /^spare part/.test(h));
    if (spare && field('spares', 'name')) options.push(['spares', 25]);
    if (headings && field('machines', 'name') && (has(['asset tag', 'equipment id', 'machine id', 'equipment number', 'machine number', 'equipment name', 'machine name', 'equipment', 'machine', 'next pm', 'next pm date', 'next service', 'next service date', 'next maintenance', 'next maintenance date']) || (/\b(equipment|machines?|asset (list|register))\b/.test(title) && !has(['debit', 'credit']))) && !field('invoices', 'owed'))
      options.push(['machines', 25]);
    if (headings && field('duties', 'title') && field('duties', 'due') && !field('invoices', 'owed') && (has(['inspection', 'obligation', 'requirement', 'permit', 'corrective action', 'compliance item', 'action item', 'next inspection', 'next inspection date'])
      || /\b(compliance|obligations?|inspections?|permits?|corrective actions?|safety)\b/.test(title))) options.push(['duties', 24]);
    if (field('items', 'onHand') || has(['sku']) || (field('items', 'price') && field('items', 'name'))) options.push(['items', 15]);
    if (field('customers', 'name') || field('suppliers', 'name')) {
      const seller = has(['vendor', 'vendor name', 'vendor full name', 'supplier', 'supplier name', 'supplier full name']) || /\b(vendors?|suppliers?)\b/.test(title);
      if (field('customers', 'email') || field('customers', 'phone') || field('customers', 'address') || field('customers', 'terms')) options.push([seller ? 'suppliers' : 'customers', 5]);
    }
    for (const [kind, weight] of options) if (weight + find(kind) > best.score) best = { kind, head: i, score: weight + find(kind) };
  }
  return best;
}

// Which column holds what: {field: [column, …]}. Only exact known headings count. The person sees and can change it.
export function match(kind, rows, head) {
  const heads = (rows[head] ?? []).map(key), taken = new Set(), map = {};
  const at = name => heads.findIndex((h, i) => h === name && !taken.has(i));
  for (const field of kinds[kind].fields) {
    let names = field.names;
    if (field.id === 'name' && ['customers', 'suppliers'].includes(kind)) {
      // QuickBooks Online lists its own name for a customer first, and that name is on their invoices.
      const [plain, company] = [at('name'), Math.max(at('company name'), at('company'))];
      if (plain >= 0 && company >= 0 && company < plain) names = ['company name', 'company', ...names].filter((n, i, all) => all.indexOf(n) === i);
    }
    const found = field.many ? names.map(at).filter(i => i >= 0).sort((a, b) => a - b) : [names.map(at).find(i => i >= 0) ?? -1];
    if (found[0] >= 0) { map[field.id] = found; found.forEach(i => taken.add(i)); }
  }
  if (map.address && heads[map.address[0]].includes('address') && !/ (1|line 1)$|street/.test(heads[map.address[0]])) {
    map.address = [map.address[0]]; // The whole address is in one column, so its parts would repeat it.
  }
  if (kind === 'accounts') {
    if (map.debit && map.credit) delete map.balance;
    if (!map.name) {
      // QuickBooks leaves the names without a heading, sometimes after empty columns.
      const used = new Set(Object.values(map).flat()), body = rows.slice(head + 1);
      const wide = Math.max(...body.map(r => r.length), 1);
      const count = i => body.filter(r => /\p{L}/u.test(r[i] ?? '')).length;
      const free = Array.from({ length: wide }, (_, i) => i).filter(i => !used.has(i) && !heads[i]).sort((a, b) => count(b) - count(a));
      if (free.length) map.name = [free[0]];
    }
  }
  return map;
}
export const missing = (kind, map) => kinds[kind].fields.filter(f => f.needed && !map[f.id]?.length).map(f => f.label)
  .concat(kind === 'accounts' && !map.balance && !(map.debit && map.credit) ? ['Debit and Credit'] : []);

// Whole cents from 1,234.50, $5, (12.00) or -3. NaN when it isn't an amount.
export function cents(value) {
  let s = String(value ?? '').trim().replace('\u2212', '-');
  const negative = /^\(.*\)$/.test(s);
  s = s.replace(/^\((.*)\)$/, '$1').replace(/[$,\s]|USD/g, '');
  if (s === '' || s === '-') return 0;
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s) || Math.abs(Number(s)) >= 1e10) return NaN;
  const [, minus, whole, part = ''] = /^(-?)(\d*)\.?(\d*)$/.exec(s);
  let n = Number(whole || 0) * 100 + Number(part.slice(0, 2).padEnd(2, '0'));
  if (Number(part[2] ?? 0) >= 5) n++;
  return (n && (minus ? -n : n)) * (negative ? -1 : 1) || 0;
}
const money = n => `${n < 0 ? '-' : ''}$${Math.trunc(Math.abs(n) / 100).toLocaleString('en-US')}.${String(Math.abs(n) % 100).padStart(2, '0')}`;
export { money };
const decimal = n => `${n < 0 ? '-' : ''}${Math.trunc(Math.abs(n) / 100)}.${String(Math.abs(n) % 100).padStart(2, '0')}`;

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const real = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return y > 1900 && y < 2200 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
};
export function day(value, style = 'MDY') {
  const s = String(value ?? '').trim().replace(/[T ]\d\d:\d\d.*$/, '');
  let m;
  if ((m = /^(\d{4})-(\d\d?)-(\d\d?)$/.exec(s))) return real(+m[1], +m[2], +m[3]);
  if ((m = /^(\d\d?)[/.-](\d\d?)[/.-](\d{4}|\d\d)$/.exec(s))) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return style === 'DMY' ? real(y, +m[2], +m[1]) : real(y, +m[1], +m[2]);
  }
  if ((m = /^(\d\d?) ([a-z]{3})[a-z]*\.?,? (\d{4})$/i.exec(s))) return real(+m[3], months.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  if ((m = /^([a-z]{3})[a-z]*\.? (\d\d?),? (\d{4})$/i.exec(s))) return real(+m[3], months.indexOf(m[1].toLowerCase()) + 1, +m[2]);
  return null;
}
export const dated = ['invoices', 'bills', 'machines', 'duties'];
// Month first or day first, from the dates themselves. sure is false when every date could be read both ways.
export function dateStyle(files) {
  let first = 0, second = 0;
  for (const f of files) if (dated.includes(f.kind)) for (const row of f.rows.slice(f.head + 1)) for (const id of ({ machines: ['next'], duties: ['due'] })[f.kind] ?? ['issued', 'due']) {
    const m = /^(\d\d?)[/.-](\d\d?)[/.-]\d{2,4}$/.exec(row[f.map[id]?.[0]] ?? '');
    if (m) { if (+m[1] > 12) first++; if (+m[2] > 12) second++; }
  }
  return { style: first > second ? 'DMY' : 'MDY', sure: first !== second };
}

const totals = /^(grand |net )?totals?\b/i;
// QuickBooks ends a report with the moment it was made, such as “Tuesday, December 29, 2026 07:00 PM GMT”. It is no record.
export const stamp = row => { const [only, more] = row.filter(Boolean); return !more && /^((accrual|cash) basis\b|\W*(mon|tues|wednes|thurs|fri|satur|sun)day,? .*\d{4}.*\d:\d\d)/i.test(String(only ?? '').trim()); };
// The day a report says it is for, in the lines above its columns. One that reads two ways, such as 03/04/2026, is left to the person.
export function asOf({ rows, head }) {
  for (const row of rows.slice(0, head)) for (const c of row) {
    const said = /^\s*as of (.+)$/i.exec(c ?? '')?.[1], [month, date] = [day(said, 'MDY'), day(said, 'DMY')];
    if (said && (month || date)) return month && date && month !== date ? null : month ?? date;
  }
  return null;
}
const inactive = /^((not|in)[- ]?active|no|false|archived|discontinued)$/i;
const cardOrBank = /\b(bank|cash|checking|chequing|savings)\b/i;

// The rows of one file as records. Report lines that aren't records are skipped, and counted when they matter.
export function records(file) {
  const { kind, rows, head, map } = file, list = [], notes = { inactive: 0, services: 0, incidents: 0, credits: 0, creditCents: 0 };
  // The names a line belongs to. A customer's own jobs or sub-customers stand between its name and its “Total for” line,
  // and QuickBooks' customer list calls one of those “Customer:Job”.
  let group = [], heading = false;
  const closes = row => totals.test(row.find(Boolean) ?? '') ? same(row.find(Boolean).replace(/^totals?\s+(for\s+)?/i, '').replace(/ with sub-\w+$/i, '')) : '';
  const last = new Map();
  if (kind === 'invoices' || kind === 'bills') rows.forEach((row, i) => { const name = i > head && closes(row); if (name) last.set(name, i); });
  rows.slice(head + 1).forEach((row, i) => {
    const get = id => (map[id] ?? []).map(c => row[c] ?? '').filter(Boolean).join(', ').replace(/\s+/g, ' ').trim();
    const filled = row.filter(Boolean);
    if (!filled.length || stamp(row)) return;
    const line = head + i + 2, where = { file: file.name, line };
    if (kind === 'invoices' || kind === 'bills') {
      if (totals.test(filled[0])) {
        const at = group.map(same).lastIndexOf(closes(row));
        if (at >= 0) group.length = at;
        return;
      }
      if (!get('owed')) {
        // Some reports put the name on its own line, and a phone number under it.
        if (filled.length === 1) {
          if (!(heading && /^((\w+\s*:\s*)?[\d\s()+.x-]{7,}|\S+@\S+)$/i.test(filled[0]))) {
            while (group.length && !(last.get(same(group.at(-1))) > head + 1 + i)) group.pop();
            group.push(filled[0]);
          }
          heading = true;
        }
        return;
      }
      heading = false;
      if (/payment|credit|journal|deposit/i.test(get('type')) || cents(get('owed')) < 0) {
        notes.credits++;
        notes.creditCents += Math.abs(cents(get('owed'))) || 0;
        return;
      }
      if (cents(get('owed')) === 0) return;
      list.push({ kind, ...where, party: get('party') || group.join(':'), number: get('number'), issued: get('issued'), due: get('due'), owed: get('owed') });
      return;
    }
    if (kind === 'accounts') {
      let name = get('name'), code = get('code');
      const amounts = [get('debit'), get('credit'), get('balance')];
      if (!name || totals.test(name) || !amounts.some(a => /\d/.test(a))) return;
      if (!code) {
        const lead = /^(\d{3,8})\s*[·:.-]?\s+(\D.*)$/.exec(name), tail = /^(.*\S)\s*\((\d{1,8})\)$/.exec(name);
        if (lead) [, code, name] = lead; else if (tail) [, name, code] = tail;
      }
      list.push({ kind, ...where, code, name, type: get('type'), debit: amounts[0], credit: amounts[1], balance: amounts[2] });
      return;
    }
    if (filled.length === 1 && totals.test(filled[0])) return;
    if (inactive.test(get('active'))) { notes.inactive++; return; }
    if (kind === 'items') {
      const type = get('type');
      if (/service|non-?inventory|discount|group|subtotal|sales tax|payment|other charge|bundle|category/i.test(type)) { notes.services++; return; }
      const r = { kind, ...where };
      for (const f of kinds.items.fields) r[f.id] = get(f.id);
      if (!r.sku && (!r.name || /^(grand )?totals?$/i.test(r.name))) return; // QuickBooks adds up the stock on a last line.
      list.push(r);
      return;
    }
    const r = { kind, ...where };
    for (const f of kinds[kind].fields) r[f.id] = get(f.id);
    // A column called “Interval (months)” holds bare numbers that aren't days.
    const unit = kind === 'machines' && /\b(week|month|year)s?\b/.exec(key(rows[head][map.interval?.[0]]))?.[1];
    if (unit && /^\d+$/.test(r.interval)) r.interval += ` ${unit}s`;
    if (kind === 'duties') {
      if (/^(closed|completed?|done|cancell?ed|resolved)$/i.test(r.status)) { notes.inactive++; return; }
      // Incidents can say who was hurt, so they are only counted. A person enters them, with the injury check.
      if (/\b(incidents?|accidents?|injur\w*|illness|near miss)\b/.test(key(r.sort))) { notes.incidents++; return; }
      if (r.title || r.ref || r.due || r.description) list.push(r);
      return;
    }
    if (plant.includes(kind)) { if (r.code || !totals.test(r.name)) list.push(r); return; }
    if (totals.test(r.name)) return;
    r.phone = r.phone.replace(/^(phone|tel|main|work|office|mobile|cell)\s*:\s*/i, '').split(/(?<=\d)[\s,;]+(?=[a-z]+\s*:)/i)[0];
    r.email = r.email.split(/[,;]/)[0].trim();
    if (!r.name && !r.email && !r.phone) return;
    list.push(r);
  });
  return { list, notes };
}

export const tidyCode = s => String(s ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20);
const goodCode = /^[A-Z0-9_-]{1,20}$/;
// 90, “90 days”, “Every 3 months”, “Quarterly”. Months count as 30 days. “Bimonthly” can mean two things, so the person is asked.
const named = { daily: 1, weekly: 7, monthly: 30, quarterly: 90, 'semi annual': 182, 'semi annually': 182, 'twice a year': 182, annual: 365, annually: 365, yearly: 365 };
function days(value) {
  const s = key(value), m = /^(?:every )?(\d{1,4})? ?(days?|weeks?|months?|years?)?$/.exec(s);
  const n = named[s] ?? (m && (m[1] || s.startsWith('every ')) ? Number(m[1] ?? 1) * ({ w: 7, m: 30, y: 365 }[m[2]?.[0]] ?? 1) : 0);
  return n >= 1 && n <= 3650 ? n : 0;
}
const dutyKey = r => [r.kind2, r.title, r.area].map(same).join('|');
// How Compliance & Safety repeats a record: calendar months, or days after it was closed. Null when it can't.
function repeats(value) {
  const s = key(value), once = { months: 0, repeat: 0 };
  if (!s || /^(once|one time|none|no|never|0)$/.test(s)) return once;
  const words = { weekly: 7, monthly: 30, quarterly: 90, 'semi annual': 180, 'semi annually': 180, 'twice a year': 180, annual: 360, annually: 360, yearly: 360 };
  const m = /^(?:every )?(\d{1,3})? ?(days?|weeks?|months?|years?)$/.exec(s), n = Number(m?.[1] ?? 1);
  const months = words[s] >= 30 ? words[s] / 30 : m?.[2][0] === 'm' ? n : m?.[2][0] === 'y' ? n * 12 : 0;
  if ([1, 3, 6, 12].includes(months)) return { months, repeat: 0 };
  const days = words[s] === 7 ? 7 : m?.[2][0] === 'd' ? n : m?.[2][0] === 'w' ? n * 7 : 0;
  return [7, 30, 90, 365].includes(days) ? { months: 0, repeat: days } : null;
}
const number = s => /^-?[\d,]*\.?\d+$/.test(String(s).trim()) ? Number(String(s).replace(/,/g, '')) : NaN;

// Works through every list and stops at whatever a person has to decide.
// answers: {problem id: {choice, value}}, or {group: {choice}} for "the same for all of these".
// Nothing is dropped or changed silently: each problem says what, where and why, and each answer is applied here.
export function check(files, answers = {}, { style = 'MDY', date = '9999-12-31' } = {}) {
  const lists = Object.fromEntries(order.map(k => [k, []])), notes = { inactive: 0, services: 0, incidents: 0, credits: { invoices: 0, bills: 0 } }, have = {};
  for (const file of files) {
    if (!kinds[file.kind]) continue;
    const found = records(file);
    have[file.kind] = true;
    lists[file.kind].push(...found.list.map(r => ({ ...r, key: JSON.stringify(Object.entries(r).filter(([f]) => f !== 'file' && f !== 'line')) })));
    notes.inactive += found.notes.inactive;
    notes.services += found.notes.services;
    notes.incidents += found.notes.incidents;
    if (file.kind in notes.credits) notes.credits[file.kind] += found.notes.creditCents;
  }
  const before = Object.fromEntries(order.map(k => [k, lists[k].length]));
  const open = [], answered = [], later = [], ids = new Set();
  // choices: [{id, label, does}], entry: {label, does}. does gets the typed value and returns false if it still isn't right.
  const ask = (r, code, title, why, choices, entry) => {
    // An answer belongs to what the row says, not to where it is, so a newer file can't pick up the wrong one.
    let id = `${r.kind}:${code}:${r.key ?? title}`, n = 1;
    while (ids.has(id)) id = `${r.kind}:${code}:${r.key ?? title}#${++n}`;
    ids.add(id);
    const group = `${r.kind}:${code}`;
    const given = answers[id] ?? (answers[group] && choices.some(c => c.id === answers[group].choice) ? answers[group] : null);
    const picked = given && (given.choice === 'enter' ? entry : choices.find(c => c.id === given.choice));
    const problem = { id, group, title, why, where: `${r.file}, row ${r.line}`, choices: choices.map(({ id, label }) => ({ id, label })), entry: entry?.label ?? null, value: given?.value ?? '' };
    if (picked && picked.does(String(given.value ?? '').trim()) !== false) { answered.push({ ...problem, answer: given.choice === 'enter' ? given.value : picked.label }); return true; }
    if (picked) problem.wrong = 'That doesn’t work either. Try another value.';
    open.push(problem);
    return false;
  };
  const out = (r, label = 'Leave it out') => ({ id: 'skip', label, does: () => { r.skip = true; } });
  const alive = kind => lists[kind].filter(r => !r.skip);

  // People and businesses. “Ash:Kitchen” is a part of Ash, so the two sharing an email address says nothing.
  const family = (a, b) => (a + b).includes(':') && same(a.split(':')[0]) === same(b.split(':')[0]);
  for (const kind of ['customers', 'suppliers']) {
    const one = kinds[kind].one;
    for (const r of alive(kind)) {
      if (!r.name) ask(r, 'name', `A ${one} has no name`, `The row has ${r.email || r.phone} but no name.`, [out(r)], { label: 'Name', does: v => v ? void (r.name = v) : false });
      else if (r.name.length > (kind === 'suppliers' ? 80 : 100)) ask(r, 'long', `${r.name.slice(0, 40)}… is too long`, 'Names can have up to 80 characters.', [{ id: 'cut', label: 'Shorten it', does: () => { r.name = r.name.slice(0, 80).trim(); } }]);
      if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email))
        ask(r, 'email', `${r.name}’s email address isn’t right`, `The file says “${r.email}”.`, [{ id: 'blank', label: 'Leave the email blank', does: () => { r.email = ''; } }], { label: 'Email', does: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? void (r.email = v) : false });
    }
    if (kind === 'customers') for (const r of alive(kind)) for (const [f, max] of [['address', 300], ['phone', 60], ['terms', 100]])
      if (r[f].length > max) ask(r, 'long-' + f, `${r.name}’s ${f === 'terms' ? 'payment terms are' : f + ' is'} too long`, `Sales can hold up to ${max} characters. The file says “${r[f].slice(0, 60)}…”.`, [{ id: 'cut', label: 'Shorten it', does: () => { r[f] = r[f].slice(0, max).trim(); } }],
        { label: f === 'terms' ? 'Payment terms' : f === 'phone' ? 'Phone' : 'Address', does: v => v && v.length <= max ? void (r[f] = v) : false });
    const seen = new Map(), mail = new Map();
    for (const r of alive(kind).filter(r => r.name)) {
      const twin = seen.get(same(r.name)), near = seen.get('~' + loose(r.name)) ?? (r.email && [mail.get(r.email.toLowerCase())].find(p => p && !family(p.name, r.name)));
      const join = first => () => {
        for (const f of ['email', 'phone', 'address', 'terms', 'category']) first[f] ||= r[f];
        (first.also ??= []).push(r.name);
        r.skip = r.joined = true;
      };
      const rename = { label: 'Or give this one another name', does: v => v && !seen.has(same(v)) ? void (r.name = v) : false };
      if (twin) ask(r, 'twice', `${r.name} is in the list twice`, `It is also on row ${twin.line} of ${twin.file}. B.A.R.T.A keeps each ${one} once.`, [{ id: 'join', label: 'Combine them', does: join(twin) }], rename);
      else if (near && !(r.skip)) ask(r, 'alike', `Is this the same ${one} twice?`, `${near.name} and ${r.name} ${near.email && near.email.toLowerCase() === r.email.toLowerCase() ? 'share one email address' : 'have almost the same name'}.`,
        [{ id: 'join', label: 'Combine them', does: join(near) }, { id: 'both', label: 'Keep both', does: () => {} }]);
      if (r.skip) continue;
      seen.set(same(r.name), r);
      if (loose(r.name)) seen.set('~' + loose(r.name), r);
      if (r.email) mail.set(r.email.toLowerCase(), r);
    }
  }
  // A name on an item, invoice or bill, tied to the person or business it belongs to.
  // Rebuild on each review so edits cannot leak between files or businesses. During
  // linking the contact lists only grow (an answer can add a missing supplier).
  const indexes = new Map();
  const leaf = name => loose(name.split(':').at(-1));
  const link = (r, f, kind, code, title) => {
    if (!indexes.has(kind)) indexes.set(kind, { next: 0, names: new Map(), similar: new Map(), leaves: new Map() });
    const index = indexes.get(kind);
    while (index.next < lists[kind].length) {
      const person = lists[kind][index.next++];
      if (person.skip || !person.name) continue;
      for (const name of [person.name, ...(person.also ?? [])]) {
        const normalized = same(name);
        if (!index.names.has(normalized)) index.names.set(normalized, person);
      }
      const full = loose(person.name), last = leaf(person.name);
      if (!index.similar.has(full)) index.similar.set(full, person);
      // A shared sub-customer name cannot identify a single parent.
      index.leaves.set(last, index.leaves.has(last) ? null : person);
    }
    const find = n => index.names.get(same(n));
    const exact = find(r[f]);
    if (exact) { r[f] = exact.name; return; }
    const one = kinds[kind].one;
    const close = index.similar.get(loose(r[f])) ?? index.leaves.get(leaf(r[f]));
    ask(r, code, title, close ? `The list has ${close.name} instead.` : have[kind] ? `${r[f]} isn’t in your list of ${kinds[kind].name.toLowerCase()}.` : `There is no list of ${kinds[kind].name.toLowerCase()}, so B.A.R.T.A only knows the name.`, [
      ...(close ? [{ id: 'close', label: `Use ${close.name}`, does: () => { r[f] = close.name; } }] : []),
      { id: 'add', label: `Add ${r[f]} as a ${one}`, does: () => { lists[kind].push({ kind, file: r.file, line: r.line, name: r[f], email: '', phone: '', address: '', terms: '', category: '', made: true }); } },
      out(r)], { label: `Another ${one} from the list`, does: v => { const p = find(v); return p ? void (r[f] = p.name) : false; } });
  };

  // Items and stock
  const digits = alive('items').map(r => r.sku).filter(s => /^\d+$/.test(s)), sizes = {};
  for (const s of digits) sizes[s.length] = (sizes[s.length] ?? 0) + 1;
  const usual = Number(Object.keys(sizes).sort((a, b) => sizes[b] - sizes[a])[0] ?? 0);
  const regular = usual >= 3 && digits.length >= 4 && sizes[usual] / digits.length >= 0.7;
  const codes = new Map();
  for (const r of alive('items')) {
    const what = r.name || r.sku;
    if (!r.name) r.name = r.sku;
    const code = v => { v = v.toUpperCase(); return goodCode.test(v) && !codes.has(v) ? void (r.sku = v) : false; };
    const free = s => { let n = 1, c = tidyCode(s) || 'ITEM'; while (codes.has(c)) c = `${tidyCode(s).slice(0, 16)}-${++n}`; return c; };
    if (/^\d(\.\d+)?E\+?\d+$/i.test(r.sku)) ask(r, 'science', `${what} has a code that a spreadsheet changed`, `“${r.sku}” is a long number that was shortened. The last digits are gone, so check the item itself.`, [out(r)], { label: 'Correct code', does: code });
    else if (!r.sku) { const idea = free(r.name.split(':').at(-1)); ask(r, 'nocode', `${what} has no item code`, 'Every item needs its own code.', [{ id: 'idea', label: `Use ${idea}`, does: () => { r.sku = idea; } }, out(r)], { label: 'Code', does: code }); }
    else if (!goodCode.test(r.sku.toUpperCase())) { const idea = free(r.sku); ask(r, 'badcode', `${r.sku} can’t be used as a code`, 'Codes can have letters, numbers, hyphens and underscores, up to 20.', [{ id: 'idea', label: `Use ${idea}`, does: () => { r.sku = idea; } }, out(r)], { label: 'Code', does: code }); }
    else {
      r.sku = r.sku.toUpperCase();
      const full = r.sku.padStart(usual, '0');
      if (regular && /^\d+$/.test(r.sku) && r.sku.length < usual && !digits.includes(full))
        ask(r, 'zeros', 'An item code may have lost its zeros', `${what} is ${r.sku} in this file, and most other codes have ${usual} digits. Spreadsheets often drop zeros at the front.`, [{ id: 'full', label: `Use ${full}`, does: () => { r.sku = full; } }, { id: 'keep', label: `Keep ${r.sku}`, does: () => {} }], { label: 'Another code', does: code });
      const twin = !r.skip && codes.get(r.sku);
      if (twin) ask(r, 'twice', `Two items have the code ${r.sku}`, `${twin.name} on row ${twin.line} and ${r.name} on row ${r.line}. Each item needs its own.`, [out(r, 'Leave this one out')], { label: `A new code for ${r.name}`, does: code });
    }
    if (r.skip) continue;
    if (!codes.has(r.sku)) codes.set(r.sku, r);
    if (r.name.length > 80) r.name = r.name.slice(0, 80).trim();
    if (!r.supplier) ask(r, 'nosupplier', `${what} has no supplier`, 'Purchasing needs one for every item. You can change it there later.', [{ id: 'unknown', label: 'Use “Supplier not known”', does: () => { r.supplier = 'Supplier not known'; } }, out(r)], { label: 'Supplier', does: v => v ? void (r.supplier = v) : false });
    if (!r.skip && r.supplier) {
      if (r.supplier === 'Supplier not known' && !alive('suppliers').some(s => s.name === r.supplier)) lists.suppliers.push({ kind: 'suppliers', file: r.file, line: r.line, name: r.supplier, email: '', phone: '', address: '', terms: '', category: '', made: true });
      link(r, 'supplier', 'suppliers', 'supplier', `${what}’s supplier isn’t on the list`);
    }
    if (r.skip) continue;
    const amount = v => { const n = number(v); return Number.isSafeInteger(n) && n >= 0 && n <= 1e6 ? void (r.onHand = String(n)) : false; };
    const stock = r.onHand === '' ? 0 : number(r.onHand);
    if (Number.isNaN(stock)) ask(r, 'stock', `${what}’s stock isn’t a number`, `The file says “${r.onHand}”.`, [{ id: 'zero', label: 'Start at 0', does: () => { r.onHand = '0'; } }, out(r)], { label: 'In stock', does: amount });
    else if (stock < 0) ask(r, 'negative', `${what} has less than nothing in stock`, `The old system says ${r.onHand}. This often means a delivery was never recorded. Count the shelf if you can.`, [{ id: 'zero', label: 'Start at 0', does: () => { r.onHand = '0'; } }, out(r)], { label: 'What you counted', does: amount });
    else if (!Number.isInteger(stock)) ask(r, 'part', `${what} has part of a unit in stock`, `The file says ${r.onHand}. B.A.R.T.A counts whole units.`, [{ id: 'down', label: `Use ${Math.floor(stock)}`, does: () => { r.onHand = String(Math.floor(stock)); } }, out(r)], { label: 'In stock', does: amount });
    else if (r.onHand !== '') r.onHand = String(stock); // Blank says nothing, which is not the same as 0.
    if (r.skip) continue;
    const cost = v => { const n = cents(v); return v && n >= 0 && n <= 1e8 ? void (r.price = decimal(n)) : false; };
    const price = cents(r.price), bare = r.price.replace(/[$,\s]/g, '');
    if (Number.isNaN(price) || price < 0) ask(r, 'cost', `${what}’s cost isn’t an amount`, `The file says “${r.price}”.`, [{ id: 'zero', label: 'Leave the cost at $0', does: () => { r.price = ''; } }, out(r)], { label: 'What you pay for one', does: cost });
    else if (!price && !bare.match(/[1-9]/) && Number(r.onHand) > 0) ask(r, 'nocost', `${what} has stock but no cost`, `${r.onHand} in stock with no cost would make your stock worth less than it is.`, [{ id: 'zero', label: 'Leave the cost at $0', does: () => { r.price = ''; } }, out(r)], { label: 'What you pay for one', does: cost });
    else if (/\.\d\d\d*[1-9]\d*$/.test(bare) && Math.abs(Number(bare) * 100 - price) > 1e-7) ask(r, 'fraction', `${what} costs part of a cent`, `The file says ${r.price}. B.A.R.T.A keeps whole cents, so ${r.onHand} in stock would count as ${money(price * Number(r.onHand))}.`, [{ id: 'round', label: `Use ${money(price)}`, does: () => { r.price = decimal(price); } }, out(r)]);
    else if (bare) r.price = decimal(price);
    for (const f of ['point', 'target', 'lead']) { const n = number(r[f]); r[f] = r[f] !== '' && n >= 0 && n <= (f === 'lead' ? 52 : 1e6) ? String(Math.ceil(n)) : ''; }
    if (r.target && Number(r.target) <= Number(r.point || 0)) r.target = '';
    if (r.barcode && !/^[\w-]{1,40}$/.test(r.barcode)) r.barcode = '';
  }

  // Unpaid invoices and bills
  for (const kind of ['invoices', 'bills']) {
    const one = kind === 'invoices' ? 'invoice' : 'bill', who = kind === 'invoices' ? 'customers' : 'suppliers', used = new Map();
    for (const r of alive(kind)) {
      const what = `${one === 'bill' ? 'Bill' : 'Invoice'} ${r.number || 'without a number'}`, value = cents(r.owed);
      if (Number.isNaN(value)) ask(r, 'amount', `${what} has an amount that can’t be read`, `The file says “${r.owed}”.`, [out(r)], { label: 'Still unpaid', does: v => cents(v) > 0 ? void (r.owed = v) : false });
      if (r.skip) continue;
      const type = f => v => { const d = day(v, style); return d ? void (r[f] = d) : false; };
      const was = r.issued, issued = day(r.issued, style), other = day(r.issued, style === 'MDY' ? 'DMY' : 'MDY');
      if (!issued) {
        ask(r, 'date', `${what} has a date that can’t be right`, other ? `“${was}” only works with the ${style === 'MDY' ? 'day' : 'month'} first, and the other dates don’t.` : `The file says “${was}”.`, [...(other ? [{ id: 'swap', label: `Use ${sayDay(other)}`, does: () => { r.issued = other; } }] : []), out(r)], { label: 'Correct date', does: type('issued') });
      } else r.issued = issued;
      if (r.skip || !day(r.issued)) continue;
      const due = r.due ? day(r.due, style) : r.issued, turned = r.due && day(r.due, style === 'MDY' ? 'DMY' : 'MDY');
      if (!due || due < r.issued) ask(r, 'due', due ? `${what} was due before it was sent` : `${what} has a due date that can’t be right`, `It is dated ${sayDay(r.issued)} and the file says it was due “${r.due}”.`, [
        ...(turned && turned >= r.issued ? [{ id: 'swap', label: `Use ${sayDay(turned)}`, does: () => { r.due = turned; } }] : []),
        { id: 'same', label: 'Due the day it was sent', does: () => { r.due = r.issued; } }], { label: 'Correct due date', does: v => { const d = day(v, style); return d && d >= r.issued ? void (r.due = d) : false; } });
      else r.due = due;
      if (r.issued > date) { r.skip = r.late = true; later.push(r); continue; }
      if (!r.party) ask(r, 'party', `${what} doesn’t say who it’s for`, 'The row has no name, and no name above it.', [out(r)], { label: 'Name', does: v => v ? void (r.party = v) : false });
      if (!r.skip && r.party) link(r, 'party', who, 'party', `${what} is for someone who isn’t on the list`);
      if (r.skip || !r.number) continue;
      const id = (one === 'bill' ? same(r.party) + ' ' : '') + r.number.toLowerCase(), twin = used.get(id);
      if (twin) ask(r, 'twice', `${what} is in the file twice`, `${money(cents(twin.owed))} on row ${twin.line} and ${money(cents(r.owed))} on row ${r.line}.`, [out(r, 'Leave the second one out'), { id: 'both', label: 'Keep both', does: () => {} }]);
      if (!r.skip) used.set(id, r);
    }
  }

  // Machines and spare parts
  for (const kind of plant) {
    const { one } = kinds[kind], used = new Map(), good = /^[A-Z0-9][A-Z0-9_-]{0,23}$/;
    const tidy = s => tidyCode(s) || (kind === 'machines' ? 'MACHINE' : 'PART');
    for (const r of alive(kind)) {
      const what = r.name || r.code || `The ${one} on row ${r.line}`;
      if (!r.name) r.name = r.code;
      if (r.name.length > 100) r.name = r.name.slice(0, 100).trim();
      const take = v => { v = v.toUpperCase(); return good.test(v) && !used.has(v) ? void (r.code = v) : false; };
      const free = s => { let n = 1, c = tidy(s).replace(/^[_-]+/, '') || 'NEW'; const start = c.slice(0, 18); while (used.has(c)) c = `${start}-${++n}`; return c; };
      const word = kind === 'machines' ? 'tag' : 'part number', other = { label: kind === 'machines' ? 'Asset tag' : 'Part number', does: take };
      if (!r.code) { const idea = free(r.name); ask(r, 'nocode', `${what} has no ${word}`, `Every ${one} needs its own ${word}.`, [{ id: 'idea', label: `Use ${idea}`, does: () => { r.code = free(r.name); } }, out(r)], other); }
      else if (!good.test(r.code.toUpperCase())) { const idea = free(r.code); ask(r, 'badcode', `${r.code} can’t be used as a ${word}`, 'It can have letters, numbers, hyphens and underscores, up to 24.', [{ id: 'idea', label: `Use ${idea}`, does: () => { r.code = free(r.code); } }, out(r)], other); }
      else {
        r.code = r.code.toUpperCase();
        const twin = used.get(r.code);
        if (twin) ask(r, 'twice', `Two ${kinds[kind].name.toLowerCase()} have the ${word} ${r.code}`, `${twin.name} on row ${twin.line} and ${r.name} on row ${r.line}. Each needs its own.`, [out(r, 'Leave this one out')], { label: `A new ${word} for ${r.name}`, does: take });
      }
      if (r.skip) continue;
      r.name ||= r.code;
      if (!used.has(r.code)) used.set(r.code, r);
      if (kind === 'machines') {
        const text = (f, title, why, label, value) => { if (!r[f] || r[f].length > 100) ask(r, f, title, why, [{ id: 'usual', label, does: () => { r[f] = value; } }], { label: kinds.machines.fields.find(x => x.id === f).label, does: v => v && v.length <= 100 ? void (r[f] = v) : false }); };
        text('zone', `${what} has no area`, 'Maintenance shows where each machine stands.', 'Use “Area not known”', 'Area not known');
        text('plan', `${what} has no service task`, 'It is the title of the work order when service is due.', 'Use “Scheduled service”', 'Scheduled service');
        const every = v => { const n = days(v); return n ? void (r.interval = String(n)) : false; };
        if (every(r.interval) === false) ask(r, 'interval', `How often is ${what} serviced?`, r.interval ? `The file says “${r.interval}”.` : 'The file doesn’t say.', [30, 90, 365].map(n => ({ id: `d${n}`, label: `Every ${n} days`, does: () => { r.interval = String(n); } })), { label: 'Days between services', does: every });
        const when = v => { const d = day(v, style); return d ? void (r.next = d) : false; };
        if (when(r.next) === false) ask(r, 'next', `When is ${what} next due for service?`, r.next ? `The file says “${r.next}”.` : 'The file doesn’t say. A date in the past counts as overdue.', [out(r)], { label: 'Next service date', does: when });
        continue;
      }
      for (const [f, title] of [['qty', 'stock'], ['min', 'minimum']]) {
        const count = v => { const n = number(v); return Number.isInteger(n) && n >= 0 && n <= 1e6 ? void (r[f] = String(n)) : false; };
        if (r[f] === '') r[f] = '0';
        else if (count(r[f]) === false) ask(r, f, `${what}’s ${title} can’t be used`, `The file says “${r[f]}”. Maintenance counts whole units from 0.`, [{ id: 'zero', label: 'Use 0', does: () => { r[f] = '0'; } }, out(r)], { label: f === 'qty' ? 'In stock' : 'Minimum', does: count });
        if (r.skip) break;
      }
      const cost = v => { const n = cents(v); return n >= 0 && n <= 1e7 ? void (r.price = decimal(n)) : false; };
      if (!r.skip && cost(r.price) === false) ask(r, 'cost', `${what}’s cost isn’t an amount`, `The file says “${r.price}”.`, [{ id: 'zero', label: 'Leave the cost at $0', does: () => { r.price = '0.00'; } }, out(r)], { label: 'What you pay for one', does: cost });
    }
  }

  // Inspections, obligations, hazards and actions
  const known = new Map();
  for (const r of alive('duties')) {
    r.title ||= r.ref;
    if (!r.title) ask(r, 'title', `The record on row ${r.line} has no title`, r.description ? `Its details say “${r.description.slice(0, 80)}”.` : 'The file doesn’t say what it is.', [out(r)], { label: 'Title', does: v => v ? void (r.title = v) : false });
    if (r.skip || !r.title) continue;
    const what = r.title.length > 60 ? r.title.slice(0, 60) + '…' : r.title, types = ['Inspection', 'Obligation', 'Hazard', 'Action'];
    const type = types.find(t => new RegExp(`\\b${t}s?\\b`, 'i').test(r.sort)) ?? (/permit|licen[cs]e|certificate|renewal|filing|training/i.test(r.sort) ? 'Obligation' : /audit|check|review/i.test(r.sort) ? 'Inspection' : '');
    if (type) r.kind2 = type;
    else ask(r, 'kind', `What kind of record is ${what}?`, r.sort ? `The file says “${r.sort}”.` : 'The file doesn’t say.', [...types.map(t => ({ id: t, label: t, does: () => { r.kind2 = t; } })), out(r)], null);
    if (r.skip) continue;
    const text = (f, max, title, why, label, value) => { if (!r[f] || r[f].length > max) ask(r, f, title, r[f] ? `It can have up to ${max} characters.` : why, [r[f] ? { id: 'cut', label: 'Shorten it', does: () => { r[f] = r[f].slice(0, max).trim(); } } : { id: 'usual', label, does: () => { r[f] = value; } }], { label: kinds.duties.fields.find(x => x.id === f).label, does: v => v && v.length <= max ? void (r[f] = v) : false }); };
    // A long title moves to the details in full, so nothing is lost.
    if (r.title.length > 110) { r.description = [r.title, r.description].filter(Boolean).join('. '); r.title = r.title.slice(0, 109).trim() + '…'; }
    r.description ||= 'No details in the old list.';
    if (r.ref.length > 80) { r.description += ' Reference: ' + r.ref; r.ref = ''; }
    text('area', 80, `${what} has no location`, 'Every record says where it is.', 'Use “Location not known”', 'Location not known');
    text('owner', 80, `${what} has no owner`, 'Every record has one person who looks after it.', 'Use “No owner yet”', 'No owner yet');
    text('description', 1200, `${what} has long details`, '', '', '');
    const level = /^(high|critical|urgent|1)$/i.test(r.priority) ? 'High' : /^(low|minor|3)$/i.test(r.priority) ? 'Low' : /^(medium|moderate|normal|2|)$/i.test(r.priority) ? 'Medium' : '';
    if (level) r.priority = level;
    else ask(r, 'priority', `How urgent is ${what}?`, `The file says “${r.priority}”.`, ['High', 'Medium', 'Low'].map(p => ({ id: p, label: p, does: () => { r.priority = p; } })), null);
    const when = v => { const d = day(v, style); return d ? void (r.due = d) : false; };
    if (when(r.due) === false) ask(r, 'due', `When is ${what} due?`, r.due ? `The file says “${r.due}”.` : 'The file doesn’t say. A date in the past counts as overdue.', [out(r)], { label: 'Due date', does: when });
    if (r.skip) continue;
    const often = repeats(r.often);
    if (often) Object.assign(r, often);
    else ask(r, 'often', `How often does ${what} repeat?`, `The file says “${r.often}”.`, [['once', 'Once', {}], ['m1', 'Every month', { months: 1 }], ['m3', 'Every 3 months', { months: 3 }], ['m12', 'Every year', { months: 12 }]].map(([id, label, set]) => ({ id, label, does: () => { Object.assign(r, { months: 0, repeat: 0 }, set); } })), null);
    if ((r.months || r.repeat) && ['Hazard', 'Action'].includes(r.kind2)) ask(r, 'repeats', `${what} repeats`, `Only inspections and obligations repeat. This one is ${r.kind2 === 'Action' ? 'an action' : 'a hazard'}.`, [{ id: 'duty', label: 'Make it an obligation', does: () => { r.kind2 = 'Obligation'; } }, { id: 'once', label: 'Keep it, once', does: () => { r.months = r.repeat = 0; } }], null);
    if (!r.kind2) continue;
    const id = dutyKey(r), twin = known.get(id);
    if (twin) ask(r, 'twice', `${what} is in the list twice`, `The same kind, title and location are on row ${twin.line}, due ${twin.due}. This one is due ${r.due}.`, [out(r, 'Leave this one out')], { label: 'Another title for this one', does: v => v && v.length <= 110 && !known.has(dutyKey({ ...r, title: v })) ? void (r.title = v) : false });
    if (!r.skip && !known.has(dutyKey(r))) known.set(dutyKey(r), r);
  }

  // Balances
  for (const r of alive('accounts')) {
    const parts = [r.debit, r.credit, r.balance].map(cents);
    if (parts.some(Number.isNaN)) { ask(r, 'amount', `${r.name}’s balance can’t be read`, `The file says “${[r.debit, r.credit, r.balance].filter(Boolean).join('” and “')}”.`, [], { label: 'Balance, with a minus for a credit', does: v => { const n = cents(v); return Number.isNaN(n) || !v ? false : void (r.cents = n); } }); }
    else r.cents = parts[0] - parts[1] + parts[2];
    r.role = /accounts?\s*receivable|trade debtors|\bA\/R\b/i.test(r.name) ? 'receivable' : /accounts?\s*payable|trade creditors|\bA\/P\b/i.test(r.name) ? 'payable'
      : /inventory|stock on hand/i.test(r.name) && !/expense|cost/i.test(r.name) ? 'stock' : cardOrBank.test(`${r.name} ${r.type}`) && !/fee|charge|expense|interest/i.test(r.name) ? 'bank' : '';
  }
  const add = (kind, f) => alive(kind).reduce((n, r) => n + (f(r) || 0), 0);
  const role = name => alive('accounts').filter(r => r.role === name).reduce((n, r) => n + (r.cents || 0), 0);
  const sums = {
    invoices: add('invoices', r => cents(r.owed)), bills: add('bills', r => cents(r.owed)),
    stock: add('items', r => cents(r.price) * Number(r.onHand)), units: add('items', r => Number(r.onHand)),
    spares: add('spares', r => cents(r.price) * Number(r.qty)), spareUnits: add('spares', r => Number(r.qty)),
    receivable: role('receivable'), payable: -role('payable') || 0, inventory: role('stock'), bank: role('bank'), out: add('accounts', r => r.cents),
  };
  if (have.accounts && !open.length) { // Totals mean nothing until the rows are settled.
    const spot = { kind: 'accounts', file: files.find(f => f.kind === 'accounts').name, line: 'total' };
    const known = why => [{ id: 'known', label: why, does: () => {} }];
    if (sums.out) ask(spot, 'balance', `The trial balance is ${money(Math.abs(sums.out))} out`, 'Its debits and credits should be equal. A row may be missing or misread, so export it again if you can.', known('Carry on. Accounting asks where the difference goes'));
    for (const [papers, total, name, credit] of [['invoices', 'receivable', 'invoices', 'customer credits'], ['bills', 'payable', 'bills', 'supplier credits']]) {
      const gap = sums[total] - sums[papers];
      if (!gap || (!have[papers] && !sums[total])) continue;
      const credits = notes.credits[papers];
      if (gap < 0 && -gap === credits) continue; // The credits in the file explain it, and Accounting brings them in as credits.
      ask(spot, papers, `Your unpaid ${name} don’t add up to the trial balance`, `The ${name} come to ${money(sums[papers])} and the trial balance says ${money(sums[total])}. Both reports must be for the same day.`,
        known(gap > 0 ? `Bring the other ${money(gap)} as one line` : `Bring the ${money(-gap)} as ${credit}`));
    }
    if (have.items && sums.stock !== sums.inventory) ask(spot, 'stock', 'Your stock and your books don’t agree', `The items add up to ${money(sums.stock)} and the inventory account says ${money(sums.inventory)}. The books keep their own figure, so nothing is counted twice.`, known('I know. Bring both as they are'));
  }
  for (const [kind, limit] of [['customers', 5000], ['suppliers', 2000], ['items', 2000], ['accounts', 1000], ['machines', 2000], ['spares', 5000], ['duties', 2000]])
    if (alive(kind).length > limit) open.push({ id: `limit:${kind}`, group: `limit:${kind}`, title: `There are ${alive(kind).length.toLocaleString('en-US')} ${kinds[kind].name.toLowerCase()}`, why: `One import can hold ${limit.toLocaleString('en-US')}. Split the file and bring it in parts.`, where: '', choices: [], entry: null });
  if (alive('invoices').length + alive('bills').length > 1000) open.push({ id: 'limit:papers', group: 'limit:papers', title: 'There are more than 1,000 unpaid invoices and bills', why: 'Accounting can open with up to 1,000. Settle old ones in your current system first.', where: '', choices: [], entry: null });
  return { lists: Object.fromEntries(order.map(k => [k, alive(k)])), all: lists, before, open, answered, notes, later: later.length, sums, have };
}
export const sayDay = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

const cell = v => /[",\r\n]/.test(v = String(v ?? '')) ? `"${v.replaceAll('"', '""')}"` : v;
const sheet = (heads, rows) => [heads, ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
const list = (rows, ...columns) => rows.length ? sheet(columns.map(c => c[0]), rows.map(r => columns.map(c => typeof c[1] === 'function' ? c[1](r) : r[c[1]]))) : null;

// What each app receives, in the column names its own import already understands.
export function batches(result, source, date) {
  const { customers, suppliers, items, accounts, invoices, bills, machines, spares, duties } = result.lists;
  const contact = [['Name', 'name'], ['Email', 'email'], ['Phone', 'phone'], ['Address', 'address'], ['Terms', 'terms']];
  const papers = who => [[who, 'party'], ['Number', 'number'], ['Date', 'issued'], ['Due date', 'due'], ['Open balance', r => decimal(cents(r.owed))]];
  const files = Object.fromEntries(Object.entries({
    accounts: list(accounts.filter(a => a.cents), ['Account number', 'code'], ['Account name', 'name'], ['Account type', 'type'], ['Debit', r => r.cents > 0 ? decimal(r.cents) : ''], ['Credit', r => r.cents < 0 ? decimal(-r.cents) : '']),
    customers: list(customers, ...contact), vendors: list(suppliers.filter(s => s.name !== 'Supplier not known'), ...contact),
    invoices: list(invoices, ...papers('Customer')), bills: list(bills, ...papers('Vendor')),
  }).filter(([, text]) => text));
  const buying = { source,
    suppliers: list(suppliers, ['Name', 'name'], ['Category', 'category'], ['Email', 'email'], ['Payment terms', 'terms'], ['Contact', 'phone']),
    items: list(items, ['SKU', 'sku'], ['Name', 'name'], ['Supplier', 'supplier'], ['Unit', r => r.unit.slice(0, 80)], ['Unit cost', 'price'], ['On hand', 'onHand'], ['Reorder point', 'point'], ['Target stock', 'target'], ['Lead time in weeks', 'lead'], ['Barcode', 'barcode']) };
  return { accounting: Object.keys(files).length ? { source, date, files } : null, purchasing: buying.suppliers || buying.items ? buying : null,
    sales: customers.length ? { source, customers: customers.map(({ name, email, phone, address, terms }) => ({ name, email, phone, address, terms })) } : null,
    maintenance: machines.length || spares.length ? { source,
      machines: machines.map(r => ({ id: r.code, name: r.name, zone: r.zone, plan: r.plan, interval: Number(r.interval), next: r.next })),
      parts: spares.map(r => ({ id: r.code, name: r.name, qty: Number(r.qty), min: Number(r.min), price: cents(r.price) })) } : null,
    safety: duties.length ? { source, records: duties.map(({ kind2, title, area, owner, priority, due, ref, description, months, repeat }) => ({ kind: kind2, title, area, owner, priority, due, ref, description, months, repeat })) } : null };
}

// The old system's figures beside what each app says it holds now. done: {sales, purchasing, accounting, maintenance, safety}, as the apps answered.
export function compare(result, done) {
  const { lists, before, sums, have, all } = result, rows = [];
  const row = (name, old, now, good, note) => rows.push({ name, old, now, good, note: note ?? (good ? 'Matches' : 'Different') });
  const fewer = (kind, where) => {
    const made = all[kind].filter(r => r.made && !r.skip && (r.name !== 'Supplier not known' || where !== 'Accounting')).length, joined = all[kind].filter(r => r.joined).length, left = all[kind].filter(r => r.skip && !r.joined).length;
    return [joined && `${joined} combined`, left && `${left} left out`, made && `${made} added`].filter(Boolean).join(', ');
  };
  const people = (kind, held, where) => {
    const there = new Set(held.map(same)), wanted = lists[kind].filter(r => r.name !== 'Supplier not known' || where !== 'Accounting');
    const lost = wanted.filter(r => !there.has(same(r.name))), why = fewer(kind, where);
    row(`${kinds[kind].name}${where && (kind === 'suppliers' || where === 'Sales') ? ` in ${where}` : ''}`, before[kind].toLocaleString('en-US'), (wanted.length - lost.length).toLocaleString('en-US'), !lost.length,
      lost.length ? `Missing: ${lost.slice(0, 5).map(r => r.name).join(', ')}` : why ? `Matches your answers: ${why}` : undefined);
  };
  const buying = done.purchasing, books = done.accounting;
  if (done.sales && lists.customers.length) people('customers', done.sales.customers, 'Sales');
  if (books && have.customers) people('customers', books.customers, 'Accounting');
  if (books && have.suppliers) people('suppliers', books.vendors, 'Accounting');
  if (buying && (have.suppliers || lists.suppliers.length)) people('suppliers', buying.suppliers, 'Purchasing');
  if (buying && have.items) {
    const there = new Map(buying.items.map(x => [x.id, x])), found = lists.items.filter(r => there.has(r.sku)), why = fewer('items');
    row('Items', before.items.toLocaleString('en-US'), found.length.toLocaleString('en-US'), found.length === lists.items.length, found.length === lists.items.length && why ? `Matches your answers: ${why}` : undefined);
    const units = found.reduce((n, r) => n + there.get(r.sku).onHand, 0), value = found.reduce((n, r) => n + there.get(r.sku).cents, 0);
    row('Units in stock', sums.units.toLocaleString('en-US'), units.toLocaleString('en-US'), units === sums.units);
    row('Stock value', money(sums.stock), money(value), value === sums.stock);
  }
  if (done.maintenance) {
    const count = (kind, held, right) => {
      const lost = lists[kind].filter(r => !held.has(r.code)), why = fewer(kind);
      row(kinds[kind].name, before[kind].toLocaleString('en-US'), (lists[kind].length - lost.length).toLocaleString('en-US'), !lost.length, lost.length ? `Missing: ${lost.slice(0, 5).map(r => r.code).join(', ')}` : why ? `Matches your answers: ${why}` : undefined);
      return lists[kind].filter(r => held.has(r.code)).map(r => [r, held.get(r.code)]);
    };
    const held = list => new Map(list.map(x => [x.id, x]));
    if (have.machines) {
      const found = count('machines', held(done.maintenance.machines)), right = found.filter(([r, x]) => r.next === x.next).length;
      row('Next service dates', lists.machines.length.toLocaleString('en-US'), right.toLocaleString('en-US'), right === lists.machines.length);
    }
    if (have.spares) {
      const found = count('spares', held(done.maintenance.parts)), sum = f => found.reduce((n, [, x]) => n + x[f], 0);
      row('Spare parts in stock', sums.spareUnits.toLocaleString('en-US'), sum('qty').toLocaleString('en-US'), sum('qty') === sums.spareUnits);
      row('Value of spare parts', money(sums.spares), money(sum('cents')), sum('cents') === sums.spares);
    }
  }
  if (done.safety && have.duties) {
    // A repeating record can be there more than once. The open one counts.
    const held = new Map(), why = fewer('duties');
    for (const x of done.safety.records) { const id = dutyKey({ ...x, kind2: x.kind }); if (!(held.has(id) && x.status === 'Closed')) held.set(id, x); }
    const found = lists.duties.filter(r => held.has(dutyKey(r))), lost = lists.duties.filter(r => !held.has(dutyKey(r))), right = found.filter(r => held.get(dutyKey(r)).due === r.due).length;
    row(kinds.duties.name, before.duties.toLocaleString('en-US'), found.length.toLocaleString('en-US'), !lost.length, lost.length ? `Missing: ${lost.slice(0, 5).map(r => r.title).join(', ')}` : why ? `Matches your answers: ${why}` : undefined);
    row('Their due dates', lists.duties.length.toLocaleString('en-US'), right.toLocaleString('en-US'), right === lists.duties.length);
  }
  if (books) {
    const owed = Number(books.receivable), owing = -Number(books.payable) || 0;
    const credit = name => books.accounts.filter(a => a.name === name).reduce((n, a) => n + a.cents, 0);
    const [a, b] = [have.accounts ? sums.receivable : sums.invoices, have.accounts ? sums.payable : sums.bills];
    if (have.invoices || a) row('Customers owe you', money(a), money(owed + credit('Customer credits')), owed + credit('Customer credits') === a);
    if (have.bills || b) row('You owe suppliers', money(b), money(owing - credit('Vendor credits')), owing - credit('Vendor credits') === b);
    if (have.accounts) {
      const totals = new Map(), balance = new Map(), names = new Map();
      for (const x of books.accounts) { totals.set(x.code, (totals.get(x.code) ?? 0) + x.cents); balance.set(x.code, Number(x.balance)); names.set(same(x.name), x); }
      const mine = lists.accounts.filter(r => r.cents && !['receivable', 'payable'].includes(r.role));
      const wrong = mine.filter(r => {
        const x = names.get(same(r.name)) ?? books.accounts.find(x => x.cents === r.cents && same(x.name).startsWith(same(r.name).slice(0, 60)));
        // A credit from unpaid papers can share an account, so that account is judged as a whole.
        return !x || (x.cents !== r.cents && !/credits$/.test(x.name)) || balance.get(x.code) !== totals.get(x.code);
      });
      row('Account balances', `${mine.length}`, `${mine.length - wrong.length}`, !wrong.length, wrong.length ? `Different: ${wrong.slice(0, 5).map(r => r.name).join(', ')}` : 'All match to the cent');
      const bank = mine.filter(r => r.role === 'bank'), right = bank.filter(r => !wrong.includes(r)).reduce((n, r) => n + r.cents, 0);
      if (bank.length) row('Money in the bank', money(sums.bank), money(right), right === sums.bank);
    }
  }
  return rows;
}
