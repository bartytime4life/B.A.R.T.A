// Executive directory, keyed to front-door/lib/catalog.mjs plus the two
// launcher workspaces. Describes record ownership, never connectivity.
export const executiveCapabilities = [
  {id:'sales', title:'Sales', owner:'Sales', evidence:'Quotes and customer orders', limit:'Check the order export and remaining dispatch quantity.'},
  {id:'desk', title:'Production Demand Desk', owner:'Production', evidence:'Demand, schedules and material requirements', limit:'A planning snapshot can cover only part of demand.'},
  {id:'purchasing', title:'Purchasing Manager', owner:'Purchasing', evidence:'Vendors, orders, receipts and stock balances', limit:'A revised ETA does not release stock.'},
  {id:'shipping', title:'Shipping & Receiving', owner:'Shipping', evidence:'Arrivals, dispatches and returns', limit:'Dock arrival and accepted receipt are separate events.'},
  {id:'accounting', title:'Accounting', owner:'Ledger', evidence:'Invoices, payments, budgets and postings', limit:'Reconcile booked values in Accounting before relying on estimates.'},
  {id:'support', title:'Product Support', owner:'Customer support', evidence:'Warranty and customer cases', limit:'Review case details in Product Support.'},
  {id:'workflow', title:'Workflow', owner:'Workflow', evidence:'Tasks, planning notices and decision scenarios', limit:'Recommendations require a human decision.'},
  {id:'operations', title:'Operations', owner:'Operations', evidence:'Cross-application discrepancies', limit:'Check the report date and input digest.'},
  {id:'maintenance', title:'Maintenance', owner:'Maintenance', evidence:'Equipment, work orders and outage reports', limit:'Pulse requires an enabled local feed and equipment mapping.'},
  {id:'safety', title:'Compliance & Safety', owner:'Safety', evidence:'Inspections and follow-up obligations', limit:'Confirm required sign-offs with Safety.'},
  {id:'training', title:'Training', owner:'Training', evidence:'Courses, certificates and renewals', limit:'Verify plan qualifications against current certificates.'},
  {id:'payroll', title:'Payroll', owner:'Payroll', evidence:'Hours, payroll approvals and taxes', limit:'Pay details require separate authorization.'},
  {id:'portal', title:'Employee Portal', owner:'Employee services', evidence:'Staff notices, forms and questions', limit:'Keep individual requests in the portal.'},
  {id:'it', title:'IT Helpdesk', owner:'Launcher · IT', evidence:'Internal support tickets and follow-ups', limit:'Local workspace. Keep private incident evidence out.'},
  {id:'marketing', title:'Marketing & Advertising', owner:'Launcher · Marketing', evidence:'Campaign stages, entered spend and leads', limit:'Manual spend figures require reconciliation.'}
];
