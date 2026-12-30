// Track physical movements by the original shipment line. Desk already nets
// acknowledged returns out of fulfilledQty. Never subtract them a second time.
const departed = s => ['shipped','delivered'].includes(s.status);

function traceLine(signal, shipments, arrivals, issues, returns) {
  const problem = message => issues.add(signal.id + ' · ' + message);
  const sources = new Map();
  let dispatched = 0, counted = 0, packed = 0;
  for (const s of shipments) {
    const lines = s.lines.filter(l => l.demandSignal === signal.id);
    if (!lines.length) continue;
    if (lines.some(l => l.item !== signal.item || l.stockModule !== 'desk'))
      problem(s.id + ' has a different product or stock source.');
    if (s.status === 'packed') packed += lines.reduce((n,l) => n + l.qty, 0);
    if (!departed(s)) continue;
    sources.set(s.id, { shipment:s, lines });
    for (const l of lines) {
      dispatched += l.qty;
      if (signal.shipments?.includes(s.id)) counted += l.qty;
    }
  }

  const appliedIds = new Set(), groups = new Map();
  for (const a of arrivals) {
    const source = sources.get(a.shipment);
    for (const l of a.lines) {
      const original = source?.lines.find(row => row.line === l.sourceLine);
      // An inconsistent explicit signal also flags the order it points to.
      if (!original && l.demandSignal !== signal.id) continue;
      const row = { id:a.id, date:a.date, shipment:a.shipment, sourceLine:l.sourceLine,
        signal:signal.id, qty:l.qty, damaged:l.damaged, state:'review' };
      returns.push(row);
      if (!original || original.item !== l.item || original.item !== signal.item || original.stockModule !== 'desk' ||
          (l.demandSignal && l.demandSignal !== signal.id) || !source.shipment.shippedDate ||
          a.date < source.shipment.shippedDate) {
        problem(a.id + ' does not match the dispatched line or date. Check ' + a.shipment + '.');
        continue;
      }
      if (!groups.has(original)) groups.set(original, []);
      groups.get(original).push(row);
      if (!signal.returns?.includes(a.id)) {
        row.state = 'pending';
        problem(a.id + ' is waiting for a decision in Demand Desk.');
      } else if (!l.demandSignal || !signal.shipments?.includes(a.shipment)) {
        problem(a.id + ' needs an explicit sale and a shipment counted by Desk.');
      } else {
        row.state = 'applied';
        appliedIds.add(a.id);
      }
    }
  }
  let applied = 0;
  for (const [line, rows] of groups) {
    if (rows.reduce((n,r) => n + r.qty, 0) > line.qty) {
      for (const row of rows) row.state = 'review';
      problem('Returns exceed the quantity on ' + rows[0].shipment + ' line ' + line.line + '.');
    } else {
      for (const row of rows) if (row.state === 'applied') applied += row.qty;
    }
  }
  for (const id of signal.returns ?? []) {
    if (!appliedIds.has(id)) problem('No matching active return for ' + id + '.');
  }

  const unconfirmed = dispatched - counted;
  const fulfilled = signal.fulfilledQty;
  if (![packed, dispatched, counted, applied].every(Number.isSafeInteger) ||
      applied > counted || packed + dispatched - applied > signal.qty)
    problem('Check the packed, dispatched and returned quantities.');
  if (!signal.shipmentsKnown) {
    if (fulfilled && dispatched) problem('Desk has not identified which dispatches it counted.');
    return null;
  }
  for (const id of signal.shipments) {
    if (!sources.has(id)) problem('No matching dispatch for ' + id + '.');
  }
  if (fulfilled == null) return null;
  const remaining = signal.qty - fulfilled - unconfirmed - packed;
  if (counted - applied > fulfilled || remaining < 0)
    problem('Desk fulfillment and Shipping quantities disagree.');
  return { dispatched, counted, packed, applied, unconfirmed, remaining };
}

// Desk publishes a sale within a minute of accepting it. Until then nothing is wrong.
const publishing = 3 * 60_000;

export function delivery(order, feed, now = Date.now()) {
  const sales = feed.sales.filter(s => s.orderReference === order.reference);
  const signals = [], returns = [], issues = new Set();
  for (const l of order.lines) {
    const matches = sales.filter(s => s.description === l.item);
    if (matches.length > 1) issues.add('Multiple Desk lines match ' + l.item + '.');
    if (matches.length !== 1) continue;
    const s = matches[0];
    if ((s.customer || '') !== order.customerId || ('shipTo' in s && (s.shipTo || '') !== (order.shipTo || '')))
      issues.add(s.id + ' · Check the customer and delivery address in Desk.');
    if (s.qty !== l.qty || s.price !== l.price || s.currency !== 'USD' || s.dueDate !== order.dueDate)
      issues.add(s.id + ' · Quantity, price, currency or due date changed in Desk.');
    if (!['confirmed','fulfilled'].includes(s.status) || s.fulfilledQty > s.qty ||
        (s.status === 'fulfilled' && s.fulfilledQty !== s.qty))
      issues.add(s.id + ' · Check the sale status and fulfilled quantity in Desk.');
    signals.push({ ...s });
  }
  if (sales.length !== signals.length) issues.add('Match Desk products to the original order lines.');
  const missing = order.stage === 'sent' && signals.length < order.lines.length;
  const awaiting = missing && !issues.size && now - Date.parse(order.updated) < publishing;
  if (missing && !awaiting) issues.add('Refresh after Desk publishes every accepted line.');
  const ids = new Set(signals.map(s => s.id));
  const shipments = feed.shipments.flatMap(s => {
    const lines = s.lines.filter(l => ids.has(l.demandSignal));
    if (!lines.length) return [];
    if (s.status === 'cancelled') issues.add(s.id + ' was cancelled. Check the dispatch in Shipping.');
    if (order.customerId !== (s.customer || '')) issues.add(s.id + ' has a different customer.');
    return [{ ...s, lines }];
  });

  const shipping = feed.feeds?.shipping?.state;
  const available = !shipping || ['verified','sample'].includes(shipping);
  if (!available && signals.some(s => s.status === 'fulfilled' || shipping === 'invalid'))
    issues.add('Refresh the Shipping feed to verify dispatches and returns.');
  for (const s of signals) {
    s.balance = traceLine(s, shipments, feed.customerReturns ?? [], issues, returns);
  }
  const review = issues.size > 0;
  if (review || !available) for (const s of signals) s.balance = null;
  const filled = !review && signals.length === order.lines.length && signals.every(s => s.status === 'fulfilled');
  return { signals, shipments, returns, reasons:[...issues], review, awaiting:awaiting && !review, filled };
}
