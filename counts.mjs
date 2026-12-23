import { move, stock } from "./inventory.mjs";
import { traceRef, tracked } from "./trace.mjs";
import { day, selfReview } from "./model.mjs";

function requireCount(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
function snapshot(db, scope) {
  const bins = db.warehouses
    .flatMap((w) => w.bins.map((b) => w.code + "/" + b.code))
    .filter(
      (b) =>
        !scope.location ||
        b === scope.location ||
        b.startsWith(scope.location + "/"),
    );
  const items = db.inventory.filter((x) => !scope.sku || x.id === scope.sku);
  const lines = [];
  for (const x of items)
    for (const bin of bins) {
      const add = (expected, l) =>
        lines.push({
          sku: x.id,
          name: x.name,
          unit: x.unit,
          price: x.price,
          bin,
          expected,
          tracking: x.tracking,
          trace: l?.id || "",
          lot: l?.lot || "",
          serial: l?.serial || "",
          expiry: l?.expiry || "",
        });
      if (!tracked(x)) add(x.balances[bin] || 0);
      else {
        for (const l of x.lots) if (l.bins[bin]) add(l.bins[bin], l);
        // Unexpected stock stays unavailable until a receiver identifies it.
        add(x.unassigned[bin] || 0);
      }
    }
  return scope.trace ? lines.filter((l) => l.trace === scope.trace) : lines;
}
function fresh(db, a) {
  const current = snapshot(db, a.scope);
  const moved = db.movements
    .slice(0, db.movements.length - a.cursor)
    .some(
      (m) =>
        (!a.scope.sku || a.scope.sku === m.sku) &&
        (!a.scope.location ||
          m.bin === a.scope.location ||
          m.bin.startsWith(a.scope.location + "/")),
    );
  requireCount(
    a.currency === db.currency &&
      !moved &&
      current.length === a.lines.length &&
      current.every((l, i) =>
        ["sku", "bin", "expected", "trace", "tracking", "price", "unit"].every(
          (k) => l[k] === a.lines[i][k],
        ),
      ),
    "Stock or scope changed. Cancel or reject this count and start a fresh count.",
    409,
  );
}
function note(value) {
  requireCount(
    typeof value === "string" && value.trim() && value.length <= 250,
    "Give a reason of up to 250 characters.",
  );
  return value.trim();
}
export function countAction(db, user, c) {
  db.counts ??= [];
  const v = c.data || {},
    now = new Date().toISOString(),
    actor = { id: user.id, name: user.name, time: now };
  const quick = c.type === "movement";
  const review = ["approveCount", "rejectCount"].includes(c.type);
  requireCount(
    user.role === "Admin" || user.role === (review ? "Approver" : "Receiver"),
    "Your role cannot perform this action.",
    403,
  );
  let a;
  if (quick || c.type === "startCount") {
    const kind = quick ? "Cycle count" : v.kind;
    const scope = quick
      ? {
          sku: c.id,
          location: v.bin ?? stock(db, c.id)?.defaultBin,
          trace: v.trace || "",
        }
      : { sku: v.sku || "", location: v.location || "" };
    requireCount(
      typeof scope.location === "string" &&
        typeof scope.sku === "string" &&
        (kind === "Cycle count"
          ? scope.sku || scope.location
          : kind === "Physical audit" &&
            !scope.sku &&
            !scope.location.includes("/")),
      "Choose a cycle count scope or audit an entire warehouse.",
    );
    const lines = snapshot(db, scope);
    requireCount(
      lines.length &&
        (!quick ||
          (lines.length === 1 && (!tracked(stock(db, c.id)) || scope.trace))),
      "Select a valid scope and a specific record for tracked stock.",
    );
    const interval = kind === "Cycle count" && !quick ? (v.interval ?? 0) : 0;
    requireCount(
      Number.isInteger(interval) && interval >= 0 && interval <= 365,
      "Use a cycle interval of 0–365 days.",
    );
    a = {
      id: "CNT-" + ++db.seq,
      kind,
      scope,
      lines,
      interval,
      currency: db.currency,
      cursor: db.movements.length,
      owner: actor,
      status: "Counting",
    };
    db.counts.unshift(a);
    if (!quick) return a.id + " · Count started";
  } else {
    a = db.counts.find((x) => x.id === c.id);
    requireCount(
      a && a.status === (review ? "Pending approval" : "Counting"),
      "Count is no longer open.",
      409,
    );
  }
  if (review) {
    requireCount(
      a.owner.id !== user.id || selfReview(db, user),
      "A different person must review this adjustment.",
      403,
    );
    const reason = note(v.reason);
    if (c.type === "approveCount") {
      fresh(db, a);
      // Apply losses first so offsetting gains cannot exceed the SKU limit mid-post.
      for (const l of a.lines
        .filter((l) => l.delta)
        .sort((a, b) => a.delta - b.delta)) {
        const x = stock(db, l.sku),
          batch = l.trace && x.lots.find((t) => t.id === l.trace);
        move(
          db,
          x,
          l.delta,
          "Count · " + a.reason,
          user.name,
          a.id,
          l.bin,
          batch ? traceRef(batch) : {},
        );
        if (batch) batch.bins[l.bin] = l.actual;
      }
      a.status = "Approved";
    } else a.status = "Rejected";
    a.review = { ...actor, reason };
  } else {
    requireCount(
      user.id === a.owner.id ||
        (c.type === "cancelCount" && user.role === "Admin"),
      "Only the assigned counter can enter quantities.",
      403,
    );
    if (c.type === "cancelCount") {
      a.status = "Cancelled";
      a.review = { ...actor, reason: note(v.reason) };
      return a.id + " · Cancelled";
    }
    fresh(db, a);
    const values = quick ? [v.qty] : v.values;
    requireCount(
      Array.isArray(values) && values.length === a.lines.length,
      "Check count rows.",
    );
    const submit = c.type === "submitCount" || quick;
    for (const [i, n] of values.entries()) {
      const l = a.lines[i];
      requireCount(
        (!submit && n === null) ||
          (Number.isSafeInteger(n) && n >= 0 && n <= (l.serial ? 1 : 1000000)),
        "Enter whole quantities for every line. Serial counts must be zero or one.",
      );
      l.actual = n;
      if (submit) {
        l.delta = n - l.expected;
        requireCount(
          !l.delta ||
            !db.warehouses.some((w) =>
              w.bins.some((b) => b.quality && w.code + "/" + b.code === l.bin),
            ),
          "Quarantine discrepancy. Recheck the inspection record before submitting.",
        );
        l.cents = l.delta * Math.round(l.price * 100);
      }
    }
    a.draftNote = typeof v.reason === "string" ? v.reason.slice(0, 250) : "";
    if (!submit) return a.id + " · Progress saved";
    // An exact match needs no explanation.
    a.reason =
      a.lines.some((l) => l.delta) || a.draftNote.trim() || quick
        ? note(v.reason)
        : "";
    a.submitted = now;
    a.status = a.lines.some((l) => l.delta) ? "Pending approval" : "Matched";
  }
  if (a.interval && ["Matched", "Approved"].includes(a.status))
    a.next = day(a.interval);
  const changed = a.lines.filter((l) => l.delta).length;
  return (
    a.id +
    " · " +
    a.status +
    " · " +
    changed +
    (changed === 1 ? " variance" : " variances")
  );
}
