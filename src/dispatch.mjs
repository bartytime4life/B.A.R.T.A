// Gross shipments are evidence of what left the dock. Desk fulfillment may
// already include some or all of those units, as well as manual fulfillment.
const count = n => n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : null;

export function dispatch(data, has, findings = []) {
  if (!has('desk', 'demand_signal')) return [];
  const connected = has('shipping', 'shipment');
  const linked = new Map();
  const cancelled = new Map();
  if (connected) {
    // Keep prior departures reachable after Desk removes them from its totals.
    for (const f of findings) if (f.code === 'OPS01') {
      const [shipment, ...signals] = f.refs;
      for (const signal of signals) {
        if (!cancelled.has(signal)) cancelled.set(signal, []);
        cancelled.get(signal).push(shipment);
      }
    }
    for (const s of data.shipment ?? []) {
      if (s.kind !== 'sale' || !['packed', 'shipped', 'delivered'].includes(s.status)) continue;
      for (const line of s.lines) {
        const id = line.demand_signal;
        if (!linked.has(id)) linked.set(id, []);
        linked.get(id).push({ id: s.id, status: s.status, line });
      }
    }
  }

  const rows = [];
  for (const sale of data.demand_signal ?? []) {
    if (sale.kind !== 'sale' || !['confirmed', 'fulfilled'].includes(sale.status)) continue;
    const { id, item, status, due_date: due, qty, fulfilled_qty: fulfilled = null } = sale;
    const refs = new Set([id, ...(connected ? sale.shipments ?? [] : []), ...(cancelled.get(id) ?? [])]);
    const counted = new Set(sale.shipments);
    const matched = new Set();
    let packed = 0n, shipped = 0n, included = 0n, conflict = false;
    for (const s of linked.get(id) ?? []) {
      refs.add(s.id);
      if (s.line.item !== item || s.line.stock_module !== 'desk') {
        conflict = true;
        continue;
      }
      if (s.status === 'packed') packed += BigInt(s.line.qty);
      else {
        shipped += BigInt(s.line.qty);
        if (counted.has(s.id)) {
          matched.add(s.id);
          included += BigInt(s.line.qty);
        }
      }
    }
    let remaining = null, note;
    if (!connected) note = 'Shipment feed unavailable.';
    else if (conflict) note = 'Shipment item or stock source differs. Review the linked lines.';
    else if (fulfilled === null || !Array.isArray(sale.shipments)) {
      note = 'Desk has not published both the fulfillment count and counted shipment IDs.';
    } else if (matched.size !== counted.size || included > BigInt(fulfilled) ||
               (status === 'fulfilled' && qty !== fulfilled)) {
      note = 'Desk fulfillment and shipment records disagree. Review before packing.';
    } else {
      const pending = shipped - included;
      const left = BigInt(qty) - BigInt(fulfilled) - pending - packed;
      if (left < 0n) note = 'Fulfilled, newly shipped and packed units exceed demand. Review before packing.';
      else {
        remaining = count(left);
        note = shipped ? `${included} shipped units already counted by Desk. ${pending} awaiting Desk confirmation.`
          : fulfilled ? 'Desk reports fulfillment without linked shipments.'
          : cancelled.has(id) ? 'No current departures. Review the cancelled shipment.' : 'No units shipped yet.';
      }
    }
    const visible = connected && !conflict;
    rows.push({ id, item, status, due, qty, packed: visible ? count(packed) : null,
      shipped: visible ? count(shipped) : null, fulfilled, remaining, refs: [...refs], note });
  }
  return rows.sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
}
