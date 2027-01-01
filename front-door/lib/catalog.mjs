// Every app B.A.R.T.A knows: where its program lives, how it starts and what its page is called.
// Ports, settings and titles come from the apps themselves. Change them here when an app changes.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const github = 'https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/';

export const groups = [
  { id: 'order', name: 'Follow an order', about: 'From the customer’s yes to the paid invoice, and help after that.' },
  { id: 'overview', name: 'See the whole business', about: 'What is left to do, and where the records disagree.' },
  { id: 'plant', name: 'Look after people and plant', about: 'Machines, inspections, training and pay.' },
];

// folders: the installed name first, then the GitHub checkout name.
// live / sample: arguments, port and address path for each mode.
// portSetting: the app's own variable for its live port. originSetting: its public address, if it has one.
export const catalog = [
  {
    id: 'sales', group: 'order', name: 'Sales', about: 'Quotes and customer orders',
    folders: ['Sales'], entry: 'server.mjs', title: /^Sales\b/,
    live: { args: ['server.mjs'], port: 4360 }, sample: { args: ['server.mjs', '--demo'], port: 4361 },
    portSetting: 'SALES_PORT', originSetting: 'SALES_ORIGIN',
  },
  {
    id: 'desk', group: 'order', name: 'Production Demand Desk', about: 'What to build, and when',
    folders: ['Production-demand-desk', 'production-demand-desk'], entry: 'server.cjs', title: /Production Demand Desk/,
    live: { args: ['server.cjs'], port: 4387 }, sample: { args: ['server.cjs', '--demo'], port: 4386 },
    portSetting: 'PORT',
    blocked: ({ env, demo }) => !demo && env.LOCALAPPDATA &&
      existsSync(join(env.LOCALAPPDATA, 'ProductionDemandDesk', 'monitor-config.json')) &&
      'Its tray icon starts this app. Open it from Start > Business Suite.',
  },
  {
    id: 'purchasing', group: 'order', name: 'Purchasing Manager', about: 'Requests, approvals and purchase orders',
    folders: ['Purchasing Manager', 'purchasing-manager'], entry: 'server.mjs', title: /^Purchasing Manager/,
    live: { args: ['server.mjs'], port: 4320 }, sample: { args: ['demo.mjs'], port: 4321 },
    portSetting: 'PORT', originSetting: 'PUBLIC_ORIGIN',
  },
  {
    id: 'shipping', group: 'order', name: 'Shipping & Receiving', about: 'What arrived and what went out',
    folders: ['Shipping & Receiving', 'bartytime4life-Shipping---Receiving'], entry: 'server.mjs', title: /^Shipping & Receiving/,
    live: { args: ['server.mjs'], port: 4340 }, sample: { args: ['demo.mjs'], port: 4341 },
    portSetting: 'PORT',
  },
  {
    id: 'accounting', group: 'order', name: 'Accounting', about: 'Invoices, bills and the books',
    folders: ['Accounting'], entry: join('src', 'app.py'), title: /\bLedger\b/, runtime: 'python',
    // The online edition is the one that uses the folder shared with the other apps.
    live: env => env.LEDGER_DATA_ROOT
      ? { args: [join('src', 'online.py')], port: 8766, portSetting: 'PORT', originSetting: 'LEDGER_URL' }
      : { args: [join('src', 'app.py')], port: 8765 },
    sample: { args: [join('tools', 'demo.py'), '--no-browser'], port: 8770, path: '/demo' },
  },
  {
    id: 'support', group: 'order', name: 'Product Support', about: 'Warranties, known issues and customer questions',
    folders: ['Product Support', 'product-line-customer-support-'], entry: 'server.mjs', title: /Product Support/,
    live: { args: ['server.mjs'], port: 4440 }, sample: { args: ['server.mjs', '--demo'], port: 4441 },
    portSetting: 'SUPPORT_PORT', originSetting: 'SUPPORT_ORIGIN',
  },
  {
    id: 'workflow', group: 'overview', name: 'Workflow', about: 'One to-do list for the whole team',
    folders: ['Workflow'], entry: 'server.mjs', title: /^Workflow/,
    live: { args: ['server.mjs'], port: 4370 }, sample: { args: ['server.mjs', '--demo'], port: 4371 },
    portSetting: 'WORKFLOW_PORT', originSetting: 'WORKFLOW_ORIGIN',
  },
  {
    id: 'operations', group: 'overview', name: 'Operations', about: 'Orders, deliveries and bills that don’t match',
    folders: ['Operations'], entry: 'server.mjs', title: /^Operations$/,
    live: { args: ['server.mjs'], port: 4350 },
    // Its sample uses the live port unless told otherwise.
    sample: { args: ['server.mjs', '--demo', '--port', '4351'], port: 4351 },
    portSetting: 'OPERATIONS_PORT',
    // Without a folder it would open its sample data, which could pass for the real thing.
    blocked: ({ env, demo, folder }) => !demo && !env.OPERATIONS_DATA_ROOT && !existsSync(join(folder, 'operations-root.txt')) &&
      'Connect the apps to a shared folder first. Operations reads the records they publish there.',
  },
  {
    id: 'maintenance', group: 'plant', name: 'Maintenance', about: 'Machines, repairs and spare parts',
    folders: ['Maintenance'], entry: 'server.mjs', title: /^Maintenance/,
    live: { args: ['server.mjs'], port: 4388 }, sample: { args: ['server.mjs', '--demo'], port: 4389 },
    portSetting: 'CMMS_PORT', originSetting: 'CMMS_ORIGIN',
    // Versions without their own accounts need the setting.
    blocked: ({ env, demo, folder }) => !demo && !env.CMMS_USERS && !existsSync(join(folder, 'accounts.mjs')) &&
      'It asks for a user name and password when it starts. Open it with its own Launch.cmd, or set CMMS_USERS.',
  },
  {
    id: 'safety', group: 'plant', name: 'Compliance & Safety', about: 'Inspections and what is due next',
    folders: ['Compliance & Safety', 'compliance-safety'], entry: 'server.mjs', title: /^Compliance & Safety/,
    live: { args: ['server.mjs'], port: 4410 }, sample: { args: ['server.mjs', '--demo'], port: 4411 },
    portSetting: 'SAFETY_PORT',
  },
  {
    id: 'training', group: 'plant', name: 'Training', about: 'Courses, certificates and renewals',
    folders: ['Continuing Education & Training', 'Continuing-Education-Training'], entry: 'server.mjs', title: /^Training/,
    live: { args: ['server.mjs'], port: 4400 }, sample: { args: ['server.mjs', '--demo'], port: 4401 },
    portSetting: 'TRAINING_PORT', originSetting: 'TRAINING_ORIGIN',
  },
  {
    id: 'payroll', group: 'plant', name: 'Payroll', about: 'Hours, pay and the taxes due on it',
    folders: ['Payroll'], entry: 'server.mjs', title: /^Payroll/,
    live: { args: ['server.mjs'], port: 4420 }, sample: { args: ['server.mjs', '--demo'], port: 4421 },
    portSetting: 'PAYROLL_PORT', originSetting: 'PAYROLL_ORIGIN',
  },
  {
    id: 'portal', group: 'plant', name: 'Employee Portal', about: 'News, forms and questions for the whole team',
    folders: ['Employee Portal', 'Employee-portal'], entry: 'server.mjs', title: /^Employee portal$/,
    live: { args: ['server.mjs'], port: 4430 }, sample: { args: ['server.mjs', '--demo'], port: 4431 },
    portSetting: 'PORTAL_PORT', originSetting: 'PORTAL_ORIGIN',
  },
];

const repositories = {
  desk: 'production-demand-desk', purchasing: 'purchasing-manager', shipping: 'bartytime4life-Shipping---Receiving',
  portal: 'Employee-portal', safety: 'compliance-safety', training: 'Continuing-Education-Training',
  support: 'product-line-customer-support-',
};
export const repository = app => github + (repositories[app.id] ?? app.name);
