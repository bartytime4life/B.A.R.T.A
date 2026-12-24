// Optional, read-only projection of Sales' filtered order export (public/app.js).
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { basename, dirname, isAbsolute, resolve } from 'node:path';

const columns = [
  'Order', 'Customer', 'Ledger ID', 'Customer PO', 'Due', 'Stage', 'USD before tax and freight',
  'Desk reference', 'Demand signals', 'Dispatches', 'Material needs', 'Purchasing records', 'Review'
];
const stages = new Set(['quote', 'confirmed', 'sending', 'retry', 'sent', 'cancelled']);
const maxBytes = 8 * 1024 * 1024;
const maxRows = 10_000;
const maxField = 16_384;
class SalesError extends Error {}
function check(ok, message = 'Invalid Sales CSV. Export the original order list again from Sales.') {
  if (!ok) throw new SalesError(message);
}

function readFile(path) {
  check(typeof path === 'string' && isAbsolute(path) && /\.csv$/i.test(path),
    'Choose an absolute path to a Sales CSV file.');
  const file = resolve(path);
  check(!/^sample-/i.test(basename(file)), 'Sample Sales exports cannot be used here.');
  const before = lstatSync(file);
  // Native Windows realpath expands short names such as RUNNER~1. Check
  // each component for links directly so aliases do not reject ordinary files.
  const message = 'Choose a regular Sales CSV file without symbolic links.';
  check(before.isFile(), message);
  for (let dir = dirname(file); dirname(dir) !== dir; dir = dirname(dir)) {
    check(!lstatSync(dir).isSymbolicLink(), message);
  }
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    check(stat.isFile() && stat.dev === before.dev && stat.ino === before.ino);
    check(stat.size <= maxBytes, 'Sales CSV exceeds 8 MiB. Export a smaller selection.');
    const bytes = Buffer.alloc(stat.size);
    for (let offset = 0; offset < bytes.length;) {
      const read = readSync(fd, bytes, offset, bytes.length - offset);
      check(read > 0);
      offset += read;
    }
    const after = fstatSync(fd);
    check(after.size === stat.size && after.mtimeMs === stat.mtimeMs,
      'Sales CSV changed during the read. Refresh after the export finishes.');
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } finally {
    closeSync(fd);
  }
}

// Sales quotes every field. Commas, CR/LF and escaped double quotes may occur
// inside a cell. Consume one row at a time, with exactly the published width.
function* rows(text) {
  let pos = 0;
  while (pos < text.length) {
    const row = [];
    for (let i = 0; i < columns.length; i++) {
      if (i) check(text[pos++] === ',');
      check(text[pos++] === '"');
      const start = pos;
      while (true) {
        const quote = text.indexOf('"', pos);
        check(quote !== -1 && quote - start <= maxField * 2);
        pos = quote + 1;
        if (text[pos] !== '"') break;
        pos++;
      }
      const cell = text.slice(start, pos - 1).replaceAll('""', '"');
      check(cell.length <= maxField && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(cell));
      row.push(cell);
    }
    if (pos < text.length) {
      if (text[pos] === '\r') pos++;
      check(text[pos++] === '\n');
    }
    yield row;
  }
}

function ids(value, pattern) {
  return !value || value.split(' ').every(id => pattern.test(id));
}

function project(text, includeFinal) {
  const input = rows(text);
  const header = input.next().value;
  check(header && columns.every((name, i) => header[i] === name), 'Expected the 13-column Sales orders export.');
  const orders = new Set();
  const tasks = [], final = new Map();
  for (const row of input) {
    check(orders.size < maxRows, 'Sales CSV exceeds 10,000 rows. Export a smaller selection.');
    const [id, customer, ledger, po, due, stage, total, reference, signals, dispatches, needs, records, review] = row;
    check(/^SO-\d{4,9}$/.test(id) && reference.startsWith(id + '-') && /^SO-\d{4,9}-[a-f0-9]{8}$/.test(reference));
    check(!orders.has(id), 'Duplicate Sales order or reference. Use one original export.');
    orders.add(id);
    check(stages.has(stage) && ['Yes', 'No'].includes(review));
    check(/^\d{4}-\d\d-\d\d$/.test(due) && new Date(due).toJSON()?.slice(0, 10) === due);
    check(customer.trim() && customer.length <= 121 && po.length <= 61 && (!ledger || /^CUS-\d{4,9}$/.test(ledger)));
    check(/^(?:0|[1-9]\d{0,9})\.\d\d$/.test(total));
    check(ids(signals, /^DS-\d{4,9}$/) && ids(dispatches, /^SH-\d{4,9}$/) &&
      ids(needs, /^MR-\d{4,9}$/) && ids(records, /^(?:PR|PO)-\d{4,9}$/));
    if (includeFinal && ['sent','cancelled'].includes(stage)) final.set(Buffer.from(reference).toString(), stage);
    if (!['confirmed', 'retry', 'sending'].includes(stage)) continue;

    // Copy the reference so it cannot keep a slice of the private CSV alive.
    const ref = Buffer.from(reference).toString();
    const manual = stage !== 'confirmed' || review === 'Yes' || !!signals;
    tasks.push({
      id: 'sales-file:' + ref, app: 'sales',
      title: (manual ? 'Review handoff for ' : 'Check booking for ') + id,
      detail: manual ? 'Some lines may already be in Demand Desk.' : 'Sales marked this order confirmed at export.',
      action: manual
        ? 'Compare every line in Sales and Demand Desk. Check the original order before retrying. Never book a second order.'
        : 'Verify the current order in Sales and check Demand Desk for this reference before sending.',
      priority: manual ? 'high' : 'medium', due, refs: [ref],
      evidence: [{ label: 'Sales stage', value: stage }, { label: 'Review flagged', value: review }]
    });
  }
  return { count: orders.size, tasks, ...(includeFinal && {final}) };
}

export function readSales(path, includeFinal = false) {
  try {
    return project(readFile(path), includeFinal);
  } catch (error) {
    // Filesystem errors can contain private paths. Never include them in the UI.
    if (error instanceof SalesError) throw error;
    throw new Error('Cannot read Sales CSV. Check the file, permissions and UTF-8 encoding.');
  }
}
