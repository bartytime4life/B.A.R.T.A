// Parallel SKU-wide books. Monetary amounts are integer hundredths of workspace currency.
function check(ok, message) {
  if (!ok) throw Object.assign(Error(message), { status: 400 });
}
export function cents(value) {
  check(
    ["number", "string"].includes(typeof value) &&
      /^\d+(\.\d{1,2})?$/.test(String(value)) &&
      Number(value) <= 1e10,
    "Use a nonnegative cost with at most two decimal places.",
  );
  return Math.round(Number(value) * 100);
}
function safe(n) {
  check(
    Number.isSafeInteger(n) && n >= 0,
    "Inventory value exceeds the supported range.",
  );
  return n;
}
// Round each allocation against the remaining balance, exhausting the last cent.
export function share(amount, qty, total) {
  return Number(
    (BigInt(amount) * BigInt(qty) + BigInt(Math.floor(total / 2))) /
      BigInt(total),
  );
}
export function initializeCost(x) {
  if (x.cost) return;
  const value = safe(cents(x.price) * x.onHand);
  x.cost = { average: value, fifo: value, layers: [], opening: null };
  if (x.onHand) {
    x.cost.estimated = true;
    x.cost.zero = !value;
    const opening = {
      qty: x.onHand,
      value,
      source: "Migration estimate",
      time: new Date().toISOString(),
    };
    x.cost.opening = opening;
    x.cost.layers.push({ ...opening });
  }
}
export function valueMovement(x, m) {
  initializeCost(x);
  const book = x.cost;
  if (!m.delta || m.transfer) return;
  const qty = Math.abs(m.delta);
  let average, fifo;
  if (m.delta > 0) {
    const base = safe((m.unitCents ?? cents(x.price)) * qty);
    average = fifo = safe(base + (m.landed || 0));
    if (!fifo) book.zero = true;
    if (m.unitCents == null) book.estimated = true;
    book.layers.push({
      qty,
      value: fifo,
      source: m.receipt || m.reference || m.reason,
      time: m.time,
    });
  } else {
    average = -share(book.average, qty, x.onHand);
    fifo = 0;
    let remaining = qty;
    while (remaining) {
      const layer = book.layers[0];
      check(layer, "Missing FIFO cost layer.");
      const n = Math.min(remaining, layer.qty);
      const value = share(layer.value, n, layer.qty);
      layer.qty -= n;
      layer.value -= value;
      fifo -= value;
      remaining -= n;
      if (!layer.qty) book.layers.shift();
    }
  }
  if (!m.balance) {
    book.zero = false;
    book.estimated = false;
  }
  book.average = safe(book.average + average);
  book.fifo = safe(book.fifo + fifo);
  if (m.reason !== "Opening balance" && m.reason !== "Prior receipt")
    book.active = true;
  m.cost = {
    average,
    fifo,
    averageBalance: book.average,
    fifoBalance: book.fifo,
  };
}
