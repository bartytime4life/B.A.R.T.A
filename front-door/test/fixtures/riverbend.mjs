// Riverbend Supply Co., a second made-up business, small enough to check by hand. Three mistakes are planted.
// Lists use the column names in Intuit's help. Reports are Excel files whose amounts are formulas that nobody has
// worked out yet, which is our reading of why people see zeros until they choose Enable Editing. None is a real export.
import { workbook } from './workshop.mjs';

export const date = '2026-11-30';
const title = name => [['Riverbend Supply Co.'], [name], ['As of Nov 30, 2026'], []], foot = [[], [], ['Monday, Nov 30, 2026 05:12 PM GMT-6 - Accrual Basis']];
const f = formula => ({ f: String(formula) }), d = (m, day) => ({ v: Date.UTC(2026, m - 1, day) / 86400000 + 25569, s: 1 });

const people = [['Alder Creek Farm', '12 Creek Rd', 'Salem', 'OR', '97301'], ['Bluebird Bakery', '8 Main St', 'Salem', 'OR', '97301'], ['Copper Kettle Inn', '40 Hill Rd', 'Eugene', 'OR', '97401'], ['Dogwood Daycare', '3 Park Ave', 'Albany', 'OR', '97321'],
  ['Evergreen Clinic', '77 Pine St', 'Eugene', 'OR', '97401'], ['Foxglove Florist', '15 Oak St', 'Salem', 'OR', '97302'], ['Granite Gym', '9 Quarry Rd', 'Bend', 'OR', '97701'], ['Hollow Tree Books', '21 Elm St', 'Bend', 'OR', '97701'],
  ['alder creek  farm', '', '', '', '']];                                                        // 1. The same customer twice
const makers = ['Lantern Paper', 'Millstone Tools', 'Nettle & Co', 'Orchard Packaging', 'Pebble Paint'];
const items = [['Paper towels', 'Lantern Paper', 2.15, 140], ['Copy paper', 'Lantern Paper', 4.8, 60], ['Hand soap', 'Nettle & Co', 1.95, 88], ['Floor cleaner', 'Nettle & Co', 6.4, 25], ['Claw hammer', 'Millstone Tools', 9.75, 18], ['Tape measure', 'Millstone Tools', 5.25, 32],
  ['Shipping box, small', 'Orchard Packaging', 0.62, 400], ['Shipping box, large', 'Orchard Packaging', 1.18, 250], ['Packing tape', 'Orchard Packaging', 2.05, -6], // 2. Less than nothing in stock
  ['White paint, 1 gal', 'Pebble Paint', 17.4, 22], ['Paint roller', 'Pebble Paint', '', 45],                                                                // 3. Stock without a cost
  ['Drop cloth', 'Pebble Paint', 7.3, 16]];
const invoices = [['Bluebird Bakery', 2041, d(11, 4), d(12, 4), 640.5], ['Bluebird Bakery', 2047, d(11, 18), d(12, 18), 212.25], ['Evergreen Clinic', 2044, d(11, 11), d(12, 11), 1875], ['Granite Gym', 2049, d(11, 24), d(12, 24), 930.75]];
const bills = [['Lantern Paper', 'LP-311', d(11, 6), d(12, 6), 588], ['Orchard Packaging', 'OP-92', d(11, 17), d(12, 17), 402.4], ['Pebble Paint', '7718', d(11, 20), d(12, 20), 765.6]];
const accounts = [['Business Checking', 18422.37], ['Accounts Receivable (A/R)', 3658.5], ['Inventory Asset', 2556.3], ['Accounts Payable (A/P)', -1756], ['Mastercard', -934.18], ['Payroll Liabilities', -1210.4], ['Sales of Product Income', -96240.15],
  ['Cost of Goods Sold', 51870.6], ['Payroll Expenses', 21400], ['Wages', 6250], ['Rent or Lease', 9900], ['Utilities', 1838.85]];
accounts.push(['Opening Balance Equity', -Math.round(accounts.reduce((n, a) => n + a[1] * 100, 0)) / 100]);

function grouped(list, name, kind) {
  const rows = [...title(name), ['Date', 'Transaction type', 'Num', 'Due date', 'Open balance']], totals = [];
  for (const who of new Set(list.map(x => x[0]))) {
    const own = list.filter(x => x[0] === who), from = rows.push([who]) + 1;
    for (const [, num, issued, due, owed] of own) rows.push([issued, kind, String(num), due, f(owed.toFixed(2))]);
    rows.push([`Total for ${who}`, '', '', '', f(own.map((_, i) => `(E${from + i})`).join('+'))]);
    totals.push(`(E${rows.length})`);
  }
  return [...rows, ['TOTAL', '', '', '', f(totals.join('+'))], ...foot];
}
const balances = accounts.map(([name, n]) => [name, n > 0 ? f(n.toFixed(2)) : '', n < 0 ? f((-n).toFixed(2)) : '']);
export const sheets = {
  'Trial Balance.xlsx': [...title('Trial Balance'), ['', 'Debit', 'Credit'], ...balances, ['TOTAL', f(`SUM(B6:B${5 + balances.length})`), f(`SUM(C6:C${5 + balances.length})`)], ...foot],
  'Customer Contact List.xlsx': [['Riverbend Supply Co.'], ['Customer Contact List'], [], ['Customer', 'Company', 'Email', 'Phone', 'Bill Street', 'Bill City', 'Bill State', 'Bill Zip', 'Bill Country'],
    ...people.map(([name, ...where], i) => [name, name, i < 8 ? `${name.split(' ')[0].toLowerCase()}@example.com` : '', `555-01${10 + i}`, ...where, where[0] && 'USA'])],
  'Vendor Contact List.xlsx': [['Riverbend Supply Co.'], ['Vendor Contact List'], [], ['Vendor', 'Company Name', 'Email', 'Phone', 'Street', 'City', 'State', 'Zip', 'Country'],
    ...makers.map((name, i) => [name, name, `orders${i}@example.com`, `555-01${60 + i}`, `${100 + i} Mill Rd`, 'Portland', 'OR', '97201', 'USA'])],
  'Product Service List.xlsx': [['Product/Service', 'SKU', 'Type', 'Memo/Description', 'Sales Price', 'Purchase Price', 'Qty on hand', 'Preferred Vendor'],
    ...items.map(([name, maker, cost, qty], i) => [name, `RB-${101 + i}`, 'Inventory', name, cost === '' ? 8.5 : Math.round(cost * 160) / 100, cost, qty, maker]), ['Delivery', '', 'Service', 'Local delivery', 25, '', '', '']],
  'Open Invoices.xlsx': grouped(invoices, 'Open Invoices', 'Invoice'), 'Unpaid Bills.xlsx': grouped(bills, 'Unpaid Bills', 'Bill'),
};
export const files = () => Object.fromEntries(Object.entries(sheets).map(([name, rows]) => [name, workbook(rows)]));
export const truth = { customers: 8, suppliers: 5, items: 12, receivable: 365850, payable: 175600, bank: 1842237, invoices: 4, bills: 3 };
