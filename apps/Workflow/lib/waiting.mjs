// Orders that Sales confirmed but has not fully sent to Demand Desk. Sales
// keeps this one small file in its own part of the shared site folder.
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const maxBytes = 8 * 1024 * 1024, maxOrders = 10_000;
const whole = n => Number.isSafeInteger(n) && n >= 0;
const date = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d).toJSON()?.slice(0, 10) === d;
function check(ok) {
  if (!ok) throw Error('Invalid list of waiting Sales orders.');
}

function read(root) {
  const folder = join(root, 'sales'), file = join(folder, 'waiting.json');
  let before;
  try {
    check(lstatSync(folder).isDirectory());
    before = lstatSync(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  check(before.isFile());
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    check(stat.isFile() && stat.size <= maxBytes);
    return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(fd));
  } finally {
    closeSync(fd);
  }
}

function task(order) {
  const { reference, stage, due_date:due, lines, accepted } = order;
  // Some lines may have arrived even when Sales did not hear back.
  const partial = stage !== 'confirmed' || accepted > 0;
  return {
    id:'sales-file:' + reference, app:'sales', kind:'booking', due, refs:[reference], priority:partial ? 'high' : 'medium',
    title:(partial ? 'Finish sending ' : 'Send ') + reference.slice(0, reference.lastIndexOf('-')) + ' to Demand Desk',
    detail:partial ? `Demand Desk confirmed ${accepted} of ${lines} ${lines === 1 ? 'line' : 'lines'}. The others may have arrived without an answer.`
      : 'The order is confirmed in Sales, but production does not know about it yet.',
    action:partial ? 'Open the order in Sales and send it again. Sales skips the lines that already arrived. Never enter the order a second time.'
      : 'Open the order in Sales and send it to Demand Desk.',
    evidence:[{ label:'Sales stage', value:stage }, { label:'Lines accepted', value:`${accepted} of ${lines}` }]
  };
}

// Null means Sales has not shared a list, which says nothing about its orders.
export function readWaiting(root, site) {
  try {
    const text = read(root);
    if (text === null) return null;
    const list = JSON.parse(text);
    check(list && list.app === 'sales' && list.site === site && /^0\.2\.\d+$/.test(list.spec) &&
      Array.isArray(list.orders) && list.orders.length <= maxOrders);
    const open = new Set();
    for (const o of list.orders) {
      check(o && /^SO-\d{4,9}-[a-f0-9]{8}$/.test(o.reference) && !open.has(o.reference) &&
        ['confirmed','sending','retry'].includes(o.stage) && date(o.due_date) &&
        whole(o.lines) && o.lines > 0 && whole(o.accepted) && o.accepted <= o.lines);
      open.add(o.reference);
    }
    return { state:'loaded', count:open.size, open, tasks:list.orders.map(task) };
  } catch {
    // Errors can contain private paths. The page only says that the list is unusable.
    return { state:'invalid', tasks:[{ id:'feed:sales-waiting', app:'sales', priority:'high', title:'Repair the list of waiting orders',
      detail:'Workflow could not read the list of confirmed orders that Sales shares.', due:null, refs:[], evidence:[],
      action:'Check that Sales and Workflow use the same shared site folder. Then open Sales, which writes the list again.' }] };
  }
}
