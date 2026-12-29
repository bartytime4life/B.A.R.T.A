import suiteMenu from '../suite-menu.cjs';
// The other apps of B.A.R.T.A: where each one opens and whether it is open now.
// An address is only a link. Nothing is sent to an app.
import { connect } from 'node:net';

const known = [
  ['barta', 'B.A.R.T.A', 4300, 'Starts and opens every app'],
  ['sales', 'Sales', 4360, 'Quotes and customer orders'],
  ['desk', 'Demand Desk', 4387, 'The production plan and finished goods'],
  ['purchasing', 'Purchasing', 4320, 'Requests, purchase orders and receipts'],
  ['shipping', 'Shipping & Receiving', 4340, 'Arrivals, shipments and returns'],
  ['ledger', 'Ledger', 8766, 'Bills, invoices, payments and the books'],
  ['support', 'Product Support', 4440, 'Warranties, known issues and customer cases'],
  ['workflow', 'Workflow', 4370, 'Tasks for the team, findings included'],
  ['maintenance', 'Maintenance', 4388, 'Machines, repairs and spare parts'],
  ['safety', 'Compliance & Safety', 4410, 'Inspections and what is due'],
  ['training', 'Continuing Education & Training', 4400, 'Courses and renewals'],
  ['payroll', 'Payroll', 4420, 'Hours and pay'],
  ['portal', 'Employee Portal', 4430, 'News, forms and questions'],
];
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;

// OPERATIONS_SALES_URL and so on. Without one, an app is expected at its usual port on this computer.
export function addresses(env = {}) {
  return known.map(([app, name, port, about]) => {
    const setting = 'OPERATIONS_' + app.toUpperCase() + '_URL', value = env[setting];
    const configured=suiteMenu.networkURL(env,app);if(configured)return {app,name,about,url:configured};
    if (!value) return { app, name, about, url: suiteMenu.networkURL(env,app) ?? 'http://127.0.0.1:' + port };
    if (URL.canParse(value) && new URL(value).origin === value && (value.startsWith('https://') || local.test(value)))
      return { app, name, about, url: value };
    return { app, name, about, url: null,
      problem: setting + ' must be an HTTPS address, or one on this computer, with no slash at the end.' };
  });
}

// Only this computer is asked. null means the app is elsewhere, so nobody here can tell.
export function running(url, wait = 600) {
  if (!url || !local.test(url)) return Promise.resolve(null);
  const { hostname, port } = new URL(url);
  return new Promise(done => {
    const socket = connect({ host: hostname, port: Number(port) || 80 });
    const finish = answer => { socket.destroy(); done(answer); };
    socket.setTimeout(wait, () => finish(false));
    socket.once('connect', () => finish(true)).once('error', () => finish(false));
  });
}
export const openNow = (links,env=process.env) => Promise.all(links.map(async link => ({ ...link, running: await (env.BARTA_NETWORK_ID ? suiteMenu.open(link.url,600,env.BARTA_NETWORK_ID,link.app==='ledger'?'accounting':link.app):running(link.url)) })));
