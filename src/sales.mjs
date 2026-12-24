// Sales books each order line in Demand Desk with a reference it generates,
// such as SO-1001-1a2b3c4d. Desk publishes that reference on the demand signal.
// Any other order reference is free text from Desk or a POS and stays private.
const pattern = /^(SO-\d{4,9})-[0-9a-f]{8}$/;

export function salesOrder(reference) {
  return typeof reference === 'string' ? pattern.exec(reference)?.[1] ?? null : null;
}

// Group by the full reference. The short number can repeat if Sales starts a new
// database. Requirements and orders can serve several sales, so link them
// without attributing their quantities to any one order.
export function salesOrders(data, dispatched, lines, events = []) {
  // Desk can clear a requirement's sources when the finished goods ship.
  // Keep that connection for navigation only. Never reopen a cancelled need.
  const fulfilled = new Set((data.demand_signal ?? []).filter(s => s.status === 'fulfilled').map(s => s.id));
  const previous = new Map();
  for (const { type, record, rev } of events) {
    if (type !== 'material_requirement' || !record.sources.length) continue;
    if ((previous.get(record.id)?.rev ?? 0) < rev) previous.set(record.id, { record, rev });
  }
  const orders = new Map();
  for (const s of data.demand_signal ?? []) {
    const id = s.kind === 'sale' ? salesOrder(s.order_reference) : null;
    if (!id) continue;
    if (!orders.has(s.order_reference)) orders.set(s.order_reference, { id, reference: s.order_reference, signals: [] });
    orders.get(s.order_reference).signals.push(s.id);
  }
  const bySignal = new Map(dispatched.map(row => [row.id, row.refs]));
  return [...orders.values()].map(order => {
    const own = new Set(order.signals);
    const refs = new Set(order.signals.flatMap(id => [id, ...(bySignal.get(id) ?? [])]));
    const historical = [];
    const needs = (data.material_requirement ?? []).filter(m => {
      if (m.sources.length || m.status !== 'cancelled') return m.sources.some(id => own.has(id));
      const prior = previous.get(m.id)?.record;
      if (prior && prior.item === m.item && prior.sources.some(id => own.has(id) && fulfilled.has(id))) {
        historical.push(prior);
        return true;
      }
      return false;
    });
    const mrs = new Set(needs.map(m => m.id));
    for (const id of mrs) refs.add(id);
    for (const r of data.requisition ?? []) if (r.lines.some(l => mrs.has(l.mr))) refs.add(r.id);
    // A line also refers to its vendor, item and any other sales behind the need.
    for (const l of lines) if (mrs.has(l.mr)) {
      for (const id of l.refs) if (/^(?:PO|PR|AV|GR|SH)-/.test(id)) refs.add(id);
      for (const id of l.ledgerRefs) refs.add(id);
    }
    return { ...order, shared: [...needs,...historical].some(m => m.sources.some(id => !own.has(id))),
      historical: historical.map(m => m.id), refs: [...refs] };
  }).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }) || a.reference.localeCompare(b.reference));
}
