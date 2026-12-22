import { committed, open, day } from "./model.mjs";
import { calculate, shift } from "./desk/planning.mjs";

function valid(ok, message) {
  if (!ok) throw Object.assign(Error(message), { status: 400 });
}
function count(n, min = 0, max = 1000000) {
  valid(
    Number.isSafeInteger(n) && n >= min && n <= max,
    "Use whole units within the allowed range.",
  );
  return n;
}
export const stock = (db, id) => db.inventory.find((x) => x.id === id);
export function move(db, item, delta, reason, by, reference = "") {
  count(item.onHand + delta);
  item.onHand += delta;
  db.movements.unshift({
    sku: item.id,
    delta,
    balance: item.onHand,
    reason,
    by,
    reference,
    time: new Date().toISOString(),
  });
}
export function prepare(db) {
  db.inventory ??= [];
  db.movements ??= [];
  for (const m of db.plan?.materials || []) {
    if (stock(db, m.id)) continue;
    const x = {
      id: m.id,
      name: m.name,
      supplier: m.supplier,
      unit: "ea",
      onHand: 0,
      safety: m.safety,
      lead: m.lead,
      multiple: m.multiple,
      point: m.safety,
      target: Math.min(1000000, m.safety + m.multiple),
      price: 0,
      auto: false,
    };
    db.inventory.push(x);
    move(db, x, m.stock, "Opening balance", "Demand Desk", db.plan.title);
    // Bring forward receipts already counted by the previous Demand Desk connector.
    for (const a of db.demand.filter(
      (a) => a.link && a.id === x.id && a.epoch === db.planEpoch,
    )) {
      const req = db.requests.find((r) => r.id === a.link);
      const order = db.orders.find((o) => o.request === a.link);
      for (const doc of [req, order]) {
        const l = doc?.lines[0];
        if (
          !l ||
          l.sku ||
          doc.lines.length !== 1 ||
          l.unit !== "ea" ||
          ![a.name, a.id].includes(l.item) ||
          !Number.isSafeInteger(l.qty) ||
          !Number.isSafeInteger(l.received)
        )
          continue;
        l.sku = x.id;
        if (
          doc === order &&
          l.received &&
          !db.plan.purchasingOrders?.includes(order.id)
        )
          move(db, x, l.received, "Prior receipt", "Migration", order.id);
      }
    }
  }
}
export function configure(db, c, user) {
  const v = c.data;
  const id =
    c.id ||
    String(v.id || "")
      .trim()
      .toUpperCase();
  const current = stock(db, id);
  valid(
    /^[A-Z0-9_-]{1,20}$/.test(id) && (c.id ? !!current : !current),
    "Use a unique SKU with 1–20 letters, numbers, hyphens or underscores.",
  );
  const label = (s) => {
    valid(
      typeof s === "string" && s.trim() && s.length <= 80,
      "Enter a name, supplier and unit.",
    );
    return s.trim();
  };
  const values = {
    name: label(v.name),
    supplier: label(v.supplier),
    unit: current?.unit || label(v.unit),
    safety: count(v.safety),
    point: count(v.point),
    target: count(v.target, 1),
    multiple: count(v.multiple, 1),
    lead: count(v.lead, 0, 52),
    price: v.price,
    auto: v.auto,
  };
  valid(
    values.point >= values.safety && values.target > values.point,
    "Reorder point must cover safety stock. Target must exceed the reorder point.",
  );
  valid(
    typeof v.auto === "boolean" &&
      Number.isFinite(v.price) &&
      v.price >= 0 &&
      v.price <= 1000000 &&
      +v.price.toFixed(2) === v.price &&
      (!v.auto || v.price > 0),
    "Enter a positive unit cost for automatic requests.",
  );
  if (current) Object.assign(current, values);
  else {
    const x = { ...values, id, onHand: 0 };
    db.inventory.push(x);
    move(db, x, count(v.onHand), "Opening balance", user.name);
  }
  return (
    id +
    " · Inventory settings saved · Automatic requests " +
    (v.auto ? "on" : "off")
  );
}
export function adjust(db, c, user) {
  const x = stock(db, c.id),
    v = c.data;
  valid(
    x &&
      ["Count", "Issue", "Add"].includes(v.kind) &&
      typeof v.reason === "string" &&
      v.reason.trim() &&
      v.reason.length <= 250,
    "Choose a movement and give a reason.",
  );
  const qty = count(v.qty, v.kind === "Count" ? 0 : 1);
  const delta =
    v.kind === "Count" ? qty - x.onHand : v.kind === "Issue" ? -qty : qty;
  valid(x.onHand + delta >= 0, "Insufficient stock for this issue.");
  move(db, x, delta, v.kind + " · " + v.reason.trim(), user.name);
  return x.id + " · " + v.kind + " " + qty + " · Balance " + x.onHand;
}
export function stockLine(db, line, sku) {
  if (!sku) return;
  const x = stock(db, sku);
  valid(
    x && x.unit === line.unit && [x.id, x.name].includes(line.item),
    "Use the selected SKU’s name and unit.",
  );
  count(line.qty, 1);
  line.sku = sku;
}
export function supply(db) {
  const plan = structuredClone(db.plan),
    included = [],
    skipped = [];
  for (const m of plan.materials) {
    const x = stock(db, m.id);
    valid(x.unit === "ea", "Demand Desk material " + x.id + " must use ea.");
    Object.assign(m, {
      stock: x.onHand,
      safety: x.safety,
      lead: x.lead,
      multiple: x.multiple,
    });
  }
  for (const o of db.orders.filter(committed)) {
    if (plan.purchasingOrders?.includes(o.id)) continue;
    const index = Math.floor(
      (Date.parse(o.due) - Date.parse(plan.start)) / 604800000,
    );
    for (const l of o.lines) {
      const m = plan.materials.find((m) => m.id === l.sku);
      if (!m) continue;
      const qty = l.qty - l.received;
      if (
        qty &&
        (index < 0 || index >= plan.weeks || m.receipt[index] + qty > 1000000)
      ) {
        skipped.push(o.id);
        continue;
      }
      if (qty) m.receipt[index] += qty;
      included.push({
        id: o.id,
        material: m.id,
        qty,
        date: o.due,
        received: l.received,
      });
    }
  }
  plan.purchasingOrders = [
    ...new Set([
      ...(plan.purchasingOrders || []),
      ...included.map((x) => x.id),
    ]),
  ];
  return { plan, included, skipped: [...new Set(skipped)] };
}
export function recommendations(db) {
  const forecast = db.sync ? calculate(db.sync.plan).materials : [];
  for (const x of db.inventory) {
    const m = forecast.find((m) => m.id === x.id);
    const orders = db.orders.filter(
      (o) =>
        !["Received", "Cancelled", "Rejected"].includes(o.status) &&
        o.lines.some((l) => l.sku === x.id),
    );
    const req = db.requests.find(
      (o) =>
        !["Converted", "Rejected"].includes(o.status) &&
        o.lines.some((l) => l.sku === x.id),
    );
    const incoming = orders
      .filter(open)
      .flatMap((o) => o.lines)
      .filter((l) => l.sku === x.id)
      .reduce((s, l) => s + l.qty - l.received, 0);
    const external =
      db.plan?.materials
        .find((a) => a.id === x.id)
        ?.receipt.reduce((n, q) => n + q, 0) || 0;
    const position = x.onHand + incoming + external;
    const low = position <= x.point ? x.target - position : 0;
    const first = m?.buckets.find((b) => b.proposed);
    const need = m?.buckets.reduce((sum, b) => sum + b.proposed, 0) || 0;
    const qty = Math.ceil(Math.max(need, low) / x.multiple) * x.multiple;
    const due = first?.date || day(x.lead * 7);
    const waiting = req || orders[0];
    const reason = need
      ? "Production forecast"
      : low
        ? "Reorder point"
        : "Stock covered";
    const hold =
      qty && (qty > 1000000 || x.onHand + qty > 1000000)
        ? "Review quantity"
        : qty &&
            db.policy?.maximum != null &&
            Math.round(x.price * qty * 100) / 100 > db.policy.maximum
          ? "Over order limit"
          : "";
    x.summary = {
      position,
      external,
      incoming,
      qty,
      due,
      release: shift(due, -7 * x.lead),
      reason,
      hold,
      waiting: waiting?.id,
      planned: !!m,
      minimum: m ? Math.min(...m.buckets.map((b) => b.baseline)) : null,
    };
  }
}
