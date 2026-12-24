// Seven apps can share one folder. Each has its own setting, and they must all name the same place.
import { statSync } from 'node:fs';
import { resolve } from 'node:path';

const settings = {
  SALES_DATA_ROOT: 'Sales', DESK_DATA_ROOT: 'Production Demand Desk', PURCHASING_DATA_ROOT: 'Purchasing Manager',
  SHIPPING_DATA_ROOT: 'Shipping & Receiving', LEDGER_DATA_ROOT: 'Accounting',
  OPERATIONS_DATA_ROOT: 'Operations', WORKFLOW_DATA_ROOT: 'Workflow',
};

function isFolder(path) {
  try { return statSync(path).isDirectory(); } catch { return false; }
}

export function connection(env = process.env) {
  const same = path => process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path);
  const set = Object.entries(settings).filter(([name]) => env[name]);
  const unset = Object.entries(settings).filter(([name]) => !env[name]).map(([, app]) => app);
  if (!set.length) return { state: 'none' };
  const folder = resolve(env[set[0][0]]);
  if (new Set(set.map(([name]) => same(env[name]))).size > 1) return { state: 'mixed' };
  if (!isFolder(folder)) return { state: 'missing', folder };
  return unset.length ? { state: 'partial', folder, unset } : { state: 'connected', folder };
}
