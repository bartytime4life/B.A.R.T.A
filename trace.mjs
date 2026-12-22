import { day } from "./model.mjs";
import { shift } from "./desk/planning.mjs";

function check(ok, message) {
  if (!ok) throw Object.assign(Error(message), { status: 400 });
}
function code(v) {
  if (v == null) return "";
  check(
    typeof v === "string" && v.length <= 128 && !/[\x00-\x1f]/.test(v),
    "Use identifiers up to 128 characters.",
  );
  return v.trim();
}
export function configureTrace(x, v) {
  const tracking = v.tracking ?? x?.tracking ?? "Quantity";
  const rotation = v.rotation ?? x?.rotation ?? "FIFO";
  check(
    ["Quantity", "Lot", "Serial", "Lot + serial"].includes(tracking) &&
      ["FIFO", "FEFO"].includes(rotation),
    "Invalid tracking or rotation rule.",
  );
  check(
    !x?.lots?.length || tracking === x.tracking,
    "Tracking mode is locked after the first trace record.",
  );
  return { tracking, rotation, barcode: code(v.barcode ?? x?.barcode) };
}
// Lot numbers and build IDs that differ only in case are the same one.
export const sameCode = (v) => String(v || "").toUpperCase();
export function initTrace(x) {
  x.tracking ??= "Quantity";
  x.rotation ??= "FIFO";
  x.lots ??= [];
}
export function tracked(x) {
  return !!x?.tracking && x.tracking !== "Quantity";
}
export function ordered(x) {
  return [...x.lots].sort(
    (a, b) =>
      (x.rotation === "FEFO"
        ? (a.expiry || "9999").localeCompare(b.expiry || "9999")
        : 0) ||
      a.received.localeCompare(b.received) ||
      a.seq - b.seq,
  );
}
export function remaining(l) {
  return Object.values(l.bins).reduce((s, n) => s + n, 0);
}
export function traceStatus(x, today = day()) {
  initTrace(x);
  x.unassigned = {};
  x.pending = 0;
  x.expired = 0;
  x.blocked = 0;
  x.expiring = 0;
  if (!tracked(x)) return;
  const missing = { ...x.balances };
  for (const batch of x.lots) {
    const n = remaining(batch);
    batch.status = !n
      ? "Depleted"
      : batch.expiry && batch.expiry < today
        ? "Expired"
        : batch.hold
          ? "On hold"
          : batch.expiry && batch.expiry <= shift(today, 30)
            ? "Expiring"
            : "Available";
    if (batch.status === "Expired") x.expired += n;
    if (batch.status === "On hold") x.blocked += n;
    if (batch.status === "Expiring") x.expiring += n;
    for (const [path, q] of Object.entries(batch.bins))
      missing[path] = (missing[path] || 0) - q;
  }
  for (const [path, q] of Object.entries(missing)) {
    check(q >= 0, "Trace quantity exceeds bin stock.");
    if (q) x.unassigned[path] = q;
    x.pending += q;
  }
}
export function receiveTrace(db, x, path, qty, v, source) {
  const typed = code(v.lot),
    expiry = code(v.expiry),
    barcode = code(v.barcode),
    job = code(v.job);
  const withSerial = x.tracking.toLowerCase().includes("serial");
  check(
    !x.tracking.includes("Lot") || typed,
    "Enter the lot number for " + x.id + ".",
  );
  check(
    !expiry ||
      (/^20\d\d-\d\d-\d\d$/.test(expiry) && shift(expiry, 0) === expiry),
    "Enter a valid expiry date.",
  );
  const serials = String(v.serials || "")
    .split(/[,\r\n]+/)
    .map(code)
    .filter(Boolean);
  if (withSerial) {
    check(
      serials.length === qty && qty <= 1000,
      "Enter one unique serial per unit (up to 1,000 per receipt).",
    );
    const seen = new Set(x.lots.map((l) => l.serial?.toUpperCase()));
    for (const s of serials) {
      check(
        !seen.has(s.toUpperCase()),
        "Serial already used for this SKU: " + s,
      );
      seen.add(s.toUpperCase());
    }
  } else check(!serials.length, "This item does not use serial numbers.");
  const related = typed
    ? x.lots.filter((l) => sameCode(l.lot) === sameCode(typed))
    : [];
  const prior = related.find((l) => l.lot === typed) || related[0];
  const lot = prior?.lot ?? typed;
  check(
    !prior || prior.expiry === expiry,
    "This lot already has a different expiration date.",
  );
  const now = new Date().toISOString();
  return (withSerial ? serials : [""]).map((serial) => {
    const seq = ++db.seq;
    const batch = {
      id: "TRC-" + seq,
      seq,
      lot,
      serial,
      barcode,
      expiry,
      job,
      received: now,
      source,
      hold: related.some((l) => l.hold),
      bins: { [path]: withSerial ? 1 : qty },
    };
    x.lots.push(batch);
    return batch;
  });
}
export function traceRef(batch, job = "") {
  return {
    trace: batch.id,
    lot: batch.lot,
    serial: batch.serial,
    expiry: batch.expiry,
    job: code(job),
  };
}
export function allocations(x, path, qty, selected, issue) {
  const candidates = ordered(x).filter(
    (l) =>
      l.bins[path] > 0 &&
      (!issue || (!l.hold && (!l.expiry || l.expiry >= day()))),
  );
  if (issue && selected)
    check(
      candidates[0]?.id === selected,
      "Select the next eligible " + x.rotation + " record in this bin.",
    );
  const picks = [];
  for (const l of candidates) {
    if (selected && l.id !== selected) continue;
    const n = Math.min(qty, l.bins[path]);
    picks.push([l, n]);
    qty -= n;
    if (!qty) break;
  }
  check(
    !qty,
    "Insufficient eligible units. Check the bin, expiration, hold and serial or lot selection.",
  );
  return picks;
}
export function traceHold(db, c, user) {
  const x = db.inventory.find((x) => x.id === c.id);
  const record = x?.lots.find((l) => l.id === c.trace);
  check(record && typeof c.hold === "boolean", "Choose a trace record.");
  const reason = code(c.reason);
  check(reason, "Enter a reason for this change.");
  const op = c.hold ? "Hold" : "Release";
  for (const l of x.lots.filter(
    (l) =>
      l === record || (record.lot && sameCode(l.lot) === sameCode(record.lot)),
  )) {
    l.hold = c.hold;
    db.movements.unshift({
      sku: x.id,
      bin: "All",
      delta: 0,
      balance: x.onHand,
      reason: op + " · " + reason,
      by: user.name,
      time: new Date().toISOString(),
      ...traceRef(l),
    });
  }
  return (
    x.id + " · " + op + " · " + (record.lot || record.serial) + " · " + reason
  );
}
