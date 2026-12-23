// Only latest, validated records enter this projection. A physical return and
// an acknowledgment by Desk are different events. Never infer a credit here.
const index = rows => new Map((rows ?? []).map(r => [r.id, r]));
const distinct = values => [...new Set(values.filter(Boolean))];
const leftDock = s => ['shipped', 'delivered'].includes(s?.status);

export function reviewReturns(data, has) {
  const arrivals = index(data.arrival), shipments = index(data.shipment);
  const sales = index(data.demand_signal), orders = index(data.purchase_order);
  const rows = [], issues = [], groups = new Map(), bySale = new Map();
  const desk = has('desk', 'demand_signal'), dock = has('shipping', 'arrival');
  const shipping = has('shipping', 'shipment');
  const summary = id => {
    if (!bySale.has(id)) bySale.set(id, { ids: new Set(), applied: 0n, pending: 0n, blocked: false });
    return bySale.get(id);
  };
  function issue(refs, detail, signals = []) {
    for (const id of signals) if (id) summary(id).blocked = true;
    issues.push({ refs: distinct(refs), detail });
  }
  function add(row, original, signals) {
    rows.push(row);
    if (row.state === 'review') {
      issue(row.refs, row.note, signals);
      return;
    }
    if (!original || row.state === 'unknown') return;
    // Aggregate across separate return documents, but never across source lines.
    const key = JSON.stringify([row.kind, row.source, original.line]);
    if (!groups.has(key)) groups.set(key, { limit: BigInt(original.qty), rows: [] });
    groups.get(key).rows.push(row);
  }

  for (const a of arrivals.values()) {
    if (!dock || a.kind !== 'customer_return' || a.status !== 'recorded') continue;
    const source = shipments.get(a.shipment);
    for (const l of a.lines) {
      const original = source?.lines.find(x => x.line === l.po_line);
      const signal = original?.demand_signal ?? l.demand_signal;
      const signals = distinct([signal, l.demand_signal]);
      const sale = sales.get(signal);
      const refs = distinct([a.id, a.shipment, ...signals]);
      for (const id of signals) summary(id).ids.add(a.id);
      let state, note;
      if (!shipping) {
        state = 'unknown'; note = 'Shipment evidence is unavailable.';
      } else if (source?.kind !== 'sale' || !leftDock(source) || !original ||
          original.item !== l.item || original.stock_module !== 'desk' || !original.demand_signal ||
          (l.demand_signal != null && l.demand_signal !== signal)) {
        state = 'review'; note = 'The return does not match a dispatched sale line. Check the shipment, item and sale.';
      } else if (!desk) {
        state = 'unknown'; note = 'Demand Desk evidence is unavailable.';
      } else if (sale?.kind !== 'sale' || sale.item !== l.item) {
        state = 'review'; note = 'The original dispatch does not match a published sale.';
      } else if (!sale.returns?.includes(a.id)) {
        state = 'pending'; note = 'Check the return in Demand Desk. These units have not reopened the sale.';
      } else if (!l.demand_signal) {
        // The original shipment locates the sale for review. Shipping needs
        // the explicit line link before it can offset a counted departure.
        state = 'review'; note = 'Desk lists this return but the return line lacks a sale ID. Verify the link before packing.';
      } else if (!sale.shipments?.includes(source.id)) {
        state = 'review'; note = 'Desk counted this return without counting the original shipment.';
      } else {
        state = 'applied'; note = 'Demand Desk acknowledges this return. Check fulfillment and stock in Desk. Confirm the customer’s choice and check Ledger for credits before replacing goods.';
      }
      add({ id: a.id, kind: 'customer', source: a.shipment, sourceLine: l.po_line,
        line: l.line, date: a.arrived_date, signal, item: l.item, qty: l.qty, damaged: l.damaged_qty,
        state, note, refs }, original, signals);
    }
  }

  for (const s of shipments.values()) {
    if (!shipping || s.kind !== 'vendor_return' || !leftDock(s)) continue;
    const source = arrivals.get(s.arrival);
    for (const l of s.lines) {
      const original = source?.lines.find(x => x.po_line === l.po_line);
      const order = orders.get(l.purchase_order);
      const orderLine = order?.lines.find(x => x.line === l.po_line);
      const refs = distinct([s.id, s.arrival, l.purchase_order, source?.purchase_order]);
      let state = 'sent', note = 'Verify stock in Purchasing and any vendor credit in Ledger. Posted receipts remain gross.';
      if (!dock) {
        state = 'unknown'; note = 'Original arrival evidence is unavailable.';
      } else if (l.stock_module !== 'purchasing') {
        state = 'review'; note = 'Purchasing does not own this return line. Verify the stock source before adjusting inventory.';
      } else if (source && s.shipped_date < source.arrived_date) {
        state = 'review'; note = 'The vendor return predates its arrival. Check the dates in Shipping.';
      } else if (source?.kind !== 'purchase' || source.status !== 'recorded' ||
          source.purchase_order !== l.purchase_order || original?.item !== l.item ||
          (has('purchasing', 'purchase_order') && (orderLine?.item !== l.item || (s.vendor && s.vendor !== order?.vendor)))) {
        state = 'review'; note = 'The vendor return does not match the original arrival and order line.';
      }
      add({ id: s.id, kind: 'vendor', source: s.arrival, sourceLine: original?.line,
        line: l.line, date: s.shipped_date, po: l.purchase_order, poLine: l.po_line,
        item: l.item, qty: l.qty, state, note, refs }, original, []);
    }
  }

  for (const { limit, rows: group } of groups.values()) {
    const total = group.reduce((n, r) => n + BigInt(r.qty), 0n);
    if (total > limit) {
      const note = `Returned ${total} units against ${limit} on ${group[0].source} line ${group[0].sourceLine}.`;
      for (const r of group) Object.assign(r, { state: 'review', note });
      issue(group.flatMap(r => r.refs), note, group.map(r => r.signal));
    }
  }
  for (const r of rows) if (r.signal) {
    const sale = summary(r.signal);
    if (r.state === 'applied') sale.applied += BigInt(r.qty);
    if (r.state === 'pending') sale.pending += BigInt(r.qty);
  }
  for (const sale of sales.values()) {
    if (!desk || sale.kind !== 'sale') continue;
    for (const id of sale.returns ?? []) {
      const linked = summary(sale.id);
      if (linked.ids.has(id)) continue;
      linked.ids.add(id);
      linked.blocked = true;
      if (dock) issue([id, sale.id], 'Desk counts a return with no matching active arrival for this sale.');
    }
  }
  rows.sort((a,b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id) || a.line - b.line);
  return { rows, bySale, issues };
}
