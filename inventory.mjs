import { committed, open, day } from "./model.mjs";
import { calculate, shift } from "./desk/planning.mjs";
import {
  initTrace,
  tracked,
  configureTrace,
  traceStatus,
  receiveTrace,
  traceRef,
  allocations,
  ordered,
} from "./trace.mjs";

import { initializeCost, valueMovement, share } from "./costing.mjs";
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
const home = "MAIN/GENERAL";
export function bin(db, path) {
  valid(typeof path === "string", "Select a warehouse and bin.");
  const [site, code] = path.split("/");
  const found = db.warehouses
    .find((w) => w.code === site)
    ?.bins.find((b) => b.code === code);
  valid(found && path === site + "/" + code, "Unknown warehouse or bin.");
  return found;
}
function usable(db, x, path) {
  return bin(db, path).available && (!x.site || path.split("/")[0] === x.site);
}
function locate(x) {
  initTrace(x);
  x.defaultBin ??= home;
  x.site ??= "";
  x.balances ??= { [x.defaultBin]: x.onHand };
}
export function createLocation(db, c) {
  const code = String(c.data.code ?? "")
    .trim()
    .toUpperCase();
  valid(
    /^[A-Z0-9_-]{1,20}$/.test(code),
    "Use 1–20 letters, numbers, hyphens or underscores.",
  );
  if (c.type === "warehouse") {
    const name = String(c.data.name ?? "").trim();
    valid(
      name && name.length <= 80 && !db.warehouses.some((w) => w.code === code),
      "Enter a name and unique warehouse code.",
    );
    db.warehouses.push({
      code,
      name,
      bins: [{ code: "GENERAL", available: true }],
    });
    return "Warehouse created · " + code + " · " + name;
  }
  const w = db.warehouses.find((w) => w.code === c.data.site);
  valid(
    w &&
      typeof c.data.available === "boolean" &&
      !w.bins.some((b) => b.code === code),
    "Select a warehouse and a unique bin code.",
  );
  w.bins.push({ code, available: c.data.available });
  return (
    "Bin created · " + w.code + "/" + code + (c.data.available ? "" : " · Hold")
  );
}
export function move(
  db,
  item,
  delta,
  reason,
  by,
  reference = "",
  path = item.defaultBin || home,
  details = {},
) {
  locate(item);
  valid(
    !bin(db, path).quality || details.quality,
    "Only Quality and vendor return workflows can move quarantined stock.",
  );
  const next = (item.balances[path] || 0) + delta;
  valid(next >= 0, "Insufficient stock in " + path + ".");
  count(item.onHand + delta);
  item.balances[path] = count(next);
  const entry = {
    sku: item.id,
    bin: path,
    binBalance: next,
    delta,
    balance: item.onHand + delta,
    reason,
    by,
    reference,
    time: new Date().toISOString(),
    ...details,
  };
  valueMovement(item, entry);
  item.onHand += delta;
  db.movements.unshift(entry);
}
export function prepare(db) {
  db.inventory ??= [];
  db.movements ??= [];
  db.warehouses ??= [
    {
      code: "MAIN",
      name: "Main warehouse",
      bins: [{ code: "GENERAL", available: true }],
    },
  ];
  for (const x of db.inventory) {
    locate(x);
    initializeCost(x);
  }
  for (const m of db.movements) {
    if (!m.bin) {
      m.bin = home;
      m.binBalance = m.balance;
    }
  }
  for (const doc of [...db.orders, ...db.requests])
    for (const l of doc.lines) if (l.sku) l.bin ??= home;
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
        l.bin = home;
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
    ...configureTrace(current, v),
    inspection: v.inspection ?? current?.inspection ?? false,
    site: v.site ?? current?.site ?? "",
    defaultBin: v.defaultBin ?? current?.defaultBin ?? home,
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
    // Lines for this item start as not for production.
    nonProduction: v.nonProduction ?? current?.nonProduction ?? false,
  };
  valid(
    typeof values.nonProduction === "boolean",
    "Choose whether production uses this item.",
  );
  valid(
    usable(db, values, values.defaultBin),
    "Choose an available default bin within the planning warehouse.",
  );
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
  valid(typeof values.inspection === "boolean", "Check the inspection rule.");
  if (current && current.tracking !== values.tracking)
    valid(
      !db.quality?.some(
        (q) =>
          q.sku === id &&
          ["Pending inspection", "Rejected", "Return authorized"].includes(
            q.status,
          ),
      ),
      "Resolve quarantined units before changing tracking.",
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
export function receiveUnits(
  db,
  x,
  qty,
  path,
  v,
  user,
  source,
  reason,
  identify = false,
) {
  bin(db, path);
  let remaining = qty,
    charges = source.landed || 0;
  const pricing = (n) => {
    if (!source.receipt) return {};
    const landed = share(charges, n, remaining);
    remaining -= n;
    charges -= landed;
    return {
      landed,
      unitCents: source.unitCents,
      receipt: source.receipt,
      quality: !!source.quality,
    };
  };
  if (!tracked(x)) {
    move(db, x, qty, reason, user.name, source.po || "", path, pricing(qty));
    return;
  }
  if (identify)
    valid(
      qty <= (x.unassigned[path] || 0),
      "Quantity exceeds unidentified stock in this bin.",
    );
  const batches = receiveTrace(db, x, path, qty, v, source);
  for (const l of batches)
    move(
      db,
      x,
      identify ? 0 : l.bins[path],
      reason,
      user.name,
      source.po || "",
      path,
      {
        ...pricing(l.bins[path]),
        ...traceRef(l, l.job),
        assigned: identify ? l.bins[path] : 0,
      },
    );
}
// Take a mistaken purchase receipt back out of stock.
export function returnUnits(db, receipt, user, reason) {
  const lines = receipt.lines.filter((l) => l.sku && l.qty);
  const note = "Receipt undone · " + reason;
  const used =
    "Some of this delivery has been used, moved or adjusted. Correct the stock through Inventory instead.";
  for (const { sku, qty, bin: path } of lines) {
    const x = stock(db, sku);
    if (!tracked(x)) {
      valid((x.balances[path] || 0) >= qty, used);
      move(db, x, -qty, note, user.name, receipt.po, path);
    }
  }
  for (const sku of new Set(lines.map((l) => l.sku))) {
    const x = stock(db, sku);
    if (!tracked(x)) continue;
    const lots = x.lots.filter((l) => l.source.receipt === receipt.id);
    const ids = new Set(lots.map((l) => l.id));
    const events = db.movements.filter(
      (m) => m.sku === sku && ids.has(m.trace) && m.delta,
    );
    const total = (list, n) => list.reduce((s, x) => s + n(x), 0);
    valid(
      total(lots, (l) => total(Object.values(l.bins), Number)) ===
        total(
          lines.filter((l) => l.sku === sku),
          (l) => l.qty,
        ) && events.length === lots.length,
      used,
    );
    for (const l of lots)
      for (const [path, n] of Object.entries(l.bins)) {
        l.bins[path] = 0;
        move(db, x, -n, note, user.name, receipt.po, path, traceRef(l));
      }
    // Free the lot and serial numbers for a corrected receipt. The movement
    // history keeps the original identifiers.
    x.lots = x.lots.filter((l) => !ids.has(l.id));
  }
}
export function adjust(db, c, user) {
  const x = stock(db, c.id),
    v = c.data;
  valid(
    x &&
      (["Issue", "Add"].includes(v.kind) ||
        (tracked(x) && ["Identify", "Dispose"].includes(v.kind))) &&
      typeof v.reason === "string" &&
      v.reason.trim() &&
      v.reason.length <= 250,
    "Choose a movement and give a reason.",
  );
  const qty = count(v.qty, 1);
  const path = v.bin ?? x.defaultBin;
  valid(
    bin(db, path).available || v.kind !== "Issue",
    "Release stock from the hold bin before issuing.",
  );
  if (tracked(x)) {
    const reason = v.kind + " · " + v.reason.trim();
    if (v.kind === "Add" || v.kind === "Identify") {
      receiveUnits(
        db,
        x,
        qty,
        path,
        v,
        user,
        { kind: v.kind, supplier: v.job ? "" : x.supplier },
        reason,
        v.kind === "Identify",
      );
    } else {
      const issue = v.kind === "Issue";
      if (!issue) valid(v.trace, "Select a record to dispose of.");
      for (const [l, n] of allocations(x, path, qty, v.trace, issue)) {
        l.bins[path] -= n;
        move(db, x, -n, reason, user.name, "", path, {
          ...traceRef(l, v.job),
          issued: issue,
        });
      }
    }
    return x.id + " · " + reason + " · " + qty + " · " + path;
  }
  const delta = v.kind === "Issue" ? -qty : qty;
  valid(x.onHand + delta >= 0, "Insufficient stock for this issue.");
  move(db, x, delta, v.kind + " · " + v.reason.trim(), user.name, "", path);
  return (
    x.id +
    " · " +
    v.kind +
    " " +
    qty +
    " · " +
    path +
    " · Bin balance " +
    x.balances[path]
  );
}
// Remove a SKU added by mistake. Anything with history stays for the records.
export function removeItem(db, c) {
  const x = stock(db, c.id);
  valid(x, "Choose an inventory item.");
  valid(
    !db.plan?.materials.some((m) => m.id === x.id),
    x.id + " is in the current production plan. Remove the plan first.",
  );
  valid(
    !(db.counts || []).some((a) =>
      ["Counting", "Pending approval"].includes(a.status),
    ),
    "Finish or cancel open stock counts first.",
  );
  const moves = db.movements.filter((m) => m.sku === x.id);
  valid(
    !x.lots.length &&
      moves.every((m) => m.reason === "Opening balance") &&
      ![...db.requests, ...db.orders].some((o) =>
        o.lines.some((l) => l.sku === x.id),
      ) &&
      !(db.counts || []).some((a) => a.lines.some((l) => l.sku === x.id)),
    x.id +
      " has stock movements, counts or purchasing records, so it stays in the history. Set it to Manual to stop automatic requests.",
  );
  db.movements = db.movements.filter((m) => m.sku !== x.id);
  db.inventory = db.inventory.filter((a) => a !== x);
  return x.id + " · Item removed · " + x.onHand + " " + x.unit;
}
export function transfer(db, c, user) {
  const x = stock(db, c.id),
    { from, to, qty, reason } = c.data;
  bin(db, from);
  bin(db, to);
  count(qty, 1);
  valid(x && from !== to, "Choose two different bins.");
  valid(
    typeof reason === "string" && reason.trim() && reason.length <= 250,
    "Enter the transfer reason.",
  );
  valid(x.balances[from] >= qty, "Insufficient stock in " + from + ".");
  const ref = "TR-" + ++db.seq;
  const picks = tracked(x)
    ? allocations(x, from, qty, c.data.trace, false)
    : [[null, qty]];
  for (const [l, n] of picks) {
    if (l) {
      l.bins[from] -= n;
      l.bins[to] = (l.bins[to] || 0) + n;
    }
    const trace = { transfer: true, ...(l ? traceRef(l) : {}) };
    move(
      db,
      x,
      -n,
      "To " + to + " · " + reason.trim(),
      user.name,
      ref,
      from,
      trace,
    );
    move(
      db,
      x,
      n,
      "From " + from + " · " + reason.trim(),
      user.name,
      ref,
      to,
      trace,
    );
  }
  return ref + " · " + x.id + " × " + qty + " · " + from + " → " + to;
}
export function stockLine(db, line, sku, path) {
  if (!sku) return;
  const x = stock(db, sku);
  valid(
    x && x.unit === line.unit && [x.id, x.name].includes(line.item),
    "Use the selected SKU’s name and unit.",
  );
  count(line.qty, 1);
  line.sku = sku;
  line.bin = path ?? x.defaultBin;
  valid(
    !bin(db, line.bin).quality,
    "Select a receiving bin outside quarantine.",
  );
}
export function supply(db) {
  const plan = structuredClone(db.plan),
    included = [],
    skipped = [];
  for (const m of plan.materials) {
    const x = stock(db, m.id);
    valid(x.unit === "ea", "Demand Desk material " + x.id + " must use ea.");
    Object.assign(m, {
      stock: x.available,
      safety: x.safety,
      lead: x.lead,
      multiple: x.multiple,
    });
    delete m.layers;
    if (tracked(x))
      m.layers = ordered(x)
        .filter((l) => ["Available", "Expiring"].includes(l.status))
        .map((l) => ({
          expiry: l.expiry,
          qty: Object.entries(l.bins).reduce(
            (sum, [path, q]) => sum + (usable(db, x, path) ? q : 0),
            0,
          ),
        }))
        .filter((l) => l.qty);
  }
  for (const o of db.orders.filter(committed)) {
    if (plan.purchasingOrders?.includes(o.id)) continue;
    if (o.portal?.ack?.status === "Declined") {
      skipped.push(o.id);
      continue;
    }
    for (const [n, l] of o.lines.entries()) {
      const m = plan.materials.find((m) => m.id === l.sku);
      if (!m) continue;
      const qty = l.qty - l.received;
      if (!usable(db, stock(db, l.sku), l.bin)) {
        if (qty) skipped.push(o.id);
        continue;
      }
      const parts = (o.portal?.shipments || [])
        .filter((s) => s.status === "In transit" && s.remaining[n] > 0)
        .map((s) => ({ date: s.eta, qty: s.remaining[n], asn: s.id }));
      const rest = qty - parts.reduce((s, x) => s + x.qty, 0);
      valid(rest >= 0, "Shipment quantity exceeds open supply.");
      if (rest || !parts.length)
        parts.push({
          date:
            o.portal?.ack?.status === "Confirmed" ? o.portal.ack.date : o.due,
          qty: rest,
        });
      let received = l.received;
      for (const part of parts) {
        const index = Math.floor(
          (Date.parse(part.date) - Date.parse(plan.start)) / 604800000,
        );
        if (
          part.qty &&
          (index < 0 ||
            index >= plan.weeks ||
            m.receipt[index] + part.qty > 1000000)
        ) {
          skipped.push(o.id);
          continue;
        }
        if (part.qty) m.receipt[index] += part.qty;
        included.push({
          id: o.id,
          material: m.id,
          ...part,
          received,
          bin: l.bin,
        });
        received = 0;
      }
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
export function availability(db) {
  for (const x of db.inventory) {
    traceStatus(x);
    x.available = 0;
    x.elsewhere = 0;
    x.held = 0;
    const eligible = tracked(x)
      ? x.lots
          .filter((l) => ["Available", "Expiring"].includes(l.status))
          .flatMap((l) => Object.entries(l.bins))
      : Object.entries(x.balances);
    for (const [path, n] of eligible) {
      if (usable(db, x, path)) x.available += n;
      else if (bin(db, path).available) x.elsewhere += n;
      else x.held += n;
    }
  }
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
        !["Converted", "Rejected", "Withdrawn"].includes(o.status) &&
        o.lines.some((l) => l.sku === x.id),
    );
    const outstanding = orders
      .filter((o) => open(o) && o.portal?.ack?.status !== "Declined")
      .flatMap((o) => o.lines)
      .filter((l) => l.sku === x.id);
    const incoming = outstanding
      .filter((l) => usable(db, x, l.bin))
      .reduce((s, l) => s + l.qty - l.received, 0);
    const byBin = {};
    for (const l of outstanding)
      byBin[l.bin] = (byBin[l.bin] || 0) + l.qty - l.received;
    const external =
      db.plan?.materials
        .find((a) => a.id === x.id)
        ?.receipt.reduce((n, q) => n + q, 0) || 0;
    const position = x.available + incoming + external;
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
      qty &&
      db.quality?.some(
        (q) => q.sku === x.id && q.status === "Pending inspection",
      )
        ? "Inspection pending"
        : x.pending
          ? "Identify stock"
          : qty && x.elsewhere >= qty
            ? "Transfer available"
            : qty && (qty > 1000000 || x.onHand + qty > 1000000)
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
      byBin,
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
