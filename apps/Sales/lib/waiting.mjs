// Tells Workflow which confirmed orders have not fully reached Demand Desk, so
// it can remind someone. One small file in Sales' own part of the site folder.
// It names no customer, product or price, and is replaced whole each time.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const waiting = ['confirmed', 'sending', 'retry'];

export function waitingOrders(list, site) {
  return {
    spec: '0.2.3', site: site.site, app: 'sales',
    orders: list.filter(o => waiting.includes(o.stage)).map(o => ({
      reference: o.reference, stage: o.stage, due_date: o.dueDate, lines: o.lines.length, accepted: o.accepted
    })).sort((a, b) => a.reference.localeCompare(b.reference))
  };
}

// Returns what went wrong, or null. A folder that can't be written never
// blocks an order. The next change or refresh tries again.
export function shareWaiting(root, site, list) {
  const folder = join(root, 'sales'), file = join(folder, 'waiting.json');
  const text = JSON.stringify(waitingOrders(list, site), null, 1) + '\n';
  try {
    let current;
    try { current = readFileSync(file, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (current === text) return null;
    mkdirSync(folder, { recursive: true });
    writeFileSync(file + '.partial', text, { flush: true });
    renameSync(file + '.partial', file);
    return null;
  } catch (error) {
    console.error('Waiting orders could not be shared:', error.code ?? error.name);
    return 'Workflow cannot see orders that wait to be sent. Let Sales write to its “sales” folder in the shared site folder.';
  }
}
