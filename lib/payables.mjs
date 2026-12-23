// The 0.2.3 reconciliation defaults use calendar days in the site's time zone.
// Dates have already been validated by Operations. Treat them as dates, not instants.
export function after(date, days) {
  const result = new Date(Date.parse(date) + days * 86400000).toJSON();
  return result?.length === 24 ? result.slice(0, 10) : null;
}

const cents = n => Number.isSafeInteger(n) && n >= 0;
const key = (po, line) => po + ':' + line;

// Ledger's paid amount already includes its payment allocations. Compare the
// two sources of evidence. Never deduct an allocation from the bill a second time.
function discrepancy(bill, payments, currency) {
  if (bill.currency !== currency || ![bill.total, bill.paid, bill.credited].every(cents)) {
    return 'The bill has incomplete or incompatible amounts.';
  }
  const balance = BigInt(bill.total) - BigInt(bill.paid) - BigInt(bill.credited);
  if (balance < 0n || (balance === 0n) !== (bill.status === 'paid') ||
      (balance > 0n && (bill.status === 'partially_paid') !== (bill.paid > 0))) {
    return 'The published amounts and bill status disagree.';
  }
  if (payments !== null) {
    if (payments.some(p => p.currency !== currency || !cents(p.amount) || p.amount === 0)) {
      return 'A payment allocation has incomplete or incompatible amounts.';
    }
    const sum = payments.reduce((n, p) => n + BigInt(p.amount), 0n);
    if (sum !== BigInt(bill.paid)) return 'Recorded payments and the bill’s paid amount differ.';
  }
  return null;
}

function receiptedLines(source, links, has, add, bills, flagged) {
  if (!has('purchasing', 'receipt')) return;
  const billed = new Set(bills.flatMap(b => b.lines.filter(l => l.purchase_order).map(l => key(l.purchase_order, l.po_line))));
  for (const r of source.rows('receipt')) {
    if (r.status !== 'posted' || flagged.has(r.id)) continue;
    const lines = [...new Set(r.lines.filter(l => !billed.has(key(r.purchase_order, l.po_line)))
      .map(l => l.po_line))].sort((a, b) => a - b);
    if (!lines.length) continue;
    add({
      id:'receipt-bill:' + r.id, app:'ledger', duty:'payables_clerk', priority:'medium', due:after(r.received_date, 10),
      title:'Check the receipt for an unlinked bill',
      detail:r.id + ' has received lines without a published bill link. Ledger shares only order-linked bills.',
      action:'Check for an existing bill, credit or pending entry in Ledger before recording another bill.',
      refs:links.upstream([r.id, r.purchase_order]),
      evidence:[{label:'Received',value:r.received_date}, {label:'Order lines to check',value:lines.join(', ')}]
    });
  }
}

function vendorBills(report, source, links, has, add, bills, flagged) {
  const byBill = has('ledger', 'payment')
    ? Map.groupBy(source.rows('payment').filter(p => ['recorded','reconciled'].includes(p.status)), p => p.vendor_invoice)
    : null;
  const revisions = new Map((report.records ?? []).filter(r => r.type === 'vendor_invoice')
    .map(r => [r.id, r.versions[0].rev]));
  for (const b of bills) {
    if (flagged.has(b.id) || !['on_hold','matched','approved','partially_paid','paid'].includes(b.status)) continue;
    const payments = byBill ? byBill.get(b.id) ?? [] : null;
    if (payments?.some(p => flagged.has(p.id))) continue;
    const issue = discrepancy(b, payments, report.site?.currency ?? 'USD');
    if (!issue && b.status === 'paid') continue;
    const hold = b.status === 'on_hold';
    const title = issue ? 'Reconcile bill and payment evidence' : hold ? 'Review a vendor bill on hold'
      : b.status === 'matched' ? 'Review the vendor bill match' : 'Verify the vendor bill balance';
    const evidence = [{label:'Bill status',value:b.status.replaceAll('_',' ')},
      {label:'Recorded allocations',value:payments === null ? 'Not published' : String(payments.length)}];
    if (revisions.has(b.id)) evidence.push({label:'Bill revision',value:String(revisions.get(b.id))});
    add({
      id:'vendor-bill:' + b.id, app:'ledger', duty:hold || issue ? 'payables_clerk' : 'payment_approver',
      priority:issue || hold ? 'high' : 'medium', due:b.due_date,
      title, detail:b.id + ' · ' + (issue ?? (hold ? 'Ledger reports a hold.' : 'The bill status does not establish payment authorization.')),
      action:hold ? 'Compare the linked order, receipts and hold reason in Ledger and Purchasing.'
        : 'Check the latest bill, credits, payments and required reviews in Ledger. Workflow cannot authorize a payment.',
      refs:links.upstream([b.id, ...b.lines.map(l => l.purchase_order).filter(Boolean), ...(payments ?? []).map(p => p.id)]),
      evidence
    });
  }
}

function customerCredits(report, source, links, has, add) {
  if (!has('shipping','arrival') || !has('shipping','shipment') || !has('desk','demand_signal')) return;
  // Cancelling one return must not hide a distinct return on the same shipment.
  const flagged = new Set((report.findings ?? []).filter(f => ['OPS01','OPS02','OPS03'].includes(f.code))
    .flatMap(f => f.code === 'OPS01' ? [f.refs[0]] : f.refs.filter(id => id.startsWith('AV-'))));
  const returns = Map.groupBy((report.returns ?? []).filter(r => r.kind === 'customer'), r => r.id);
  for (const a of source.rows('arrival')) {
    if (a.kind !== 'customer_return' || a.status !== 'recorded' || flagged.has(a.id) || flagged.has(a.shipment)) continue;
    const rows = returns.get(a.id);
    if (!rows?.length || rows.length !== a.lines.length ||
        rows.some(r => r.source !== a.shipment || !['pending','applied'].includes(r.state))) continue;
    add({
      id:'credit:' + a.id, app:'ledger', duty:'payables_clerk', priority:'medium', due:after(a.arrived_date, 5),
      title:'Check the customer credit decision',
      detail:a.id + ' is a physical return. Customer invoices and credits stay in Ledger.',
      action:'Check the original invoice, the customer’s decision and existing credits in Ledger. Record the review outcome here.',
      refs:links.upstream([a.id, a.shipment, ...rows.map(r => r.signal)]),
      evidence:[{label:'Returned',value:a.arrived_date},
        ...rows.map(r => ({label:'Line ' + r.line, value:r.qty + ' × ' + r.item}))]
    });
  }
}

export function payables(report, source, links, has, add) {
  if (has('ledger','vendor_invoice')) {
    const findings = report.findings ?? [];
    const receipts = new Set(findings.filter(f => f.code === 'R05').map(f => f.refs[0]));
    const flagged = new Set(findings.filter(f => ['R06','R07','R08','R14'].includes(f.code)).flatMap(f => f.refs));
    const bills = source.rows('vendor_invoice').filter(b => !['draft','void'].includes(b.status));
    receiptedLines(source, links, has, add, bills, receipts);
    vendorBills(report, source, links, has, add, bills, flagged);
  }
  customerCredits(report, source, links, has, add);
}
