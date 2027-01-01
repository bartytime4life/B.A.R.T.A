// Reads the parts the Production Demand Desk used in builds, as described in
// docs/alignment/outbox.md, and takes the parts of one build out of stock in
// one step. Nothing leaves stock until a Receiver chooses to.
import { readFileSync } from "node:fs";
import { bin, move, stock } from "./inventory.mjs";
import { day } from "./model.mjs";
import { date, need, object, reader, watch, whole } from "./needs.mjs";
import { allocations, traceRef, tracked } from "./trace.mjs";
import { check, requireRole } from "./workflow.mjs";

const spec = (name) =>
  JSON.parse(
    readFileSync(
      new URL("./docs/alignment/" + name + ".json", import.meta.url),
      "utf8",
    ),
  );
const { common, records: required } = spec("records");
const statuses = spec("statuses").records.stock_use;
const skuPattern = RegExp(spec("ids").other_formats.item.pattern);

function valid(r) {
  need(
    [...common, ...required.stock_use].every((f) => Object.hasOwn(r, f)),
    "a required field is missing",
  );
  need(statuses.includes(r.status), "its status is not one of the shared ones");
  need(
    typeof r.reason === "string" && r.reason.length <= 250 && date(r.used_date),
    "its reason or date is not valid",
  );
  need(Array.isArray(r.lines) && r.lines.length, "it has no lines");
  for (const l of r.lines) {
    need(
      object(l) && required.stock_use_line.every((f) => Object.hasOwn(l, f)),
      "a line is missing a field",
    );
    need(skuPattern.test(l.item), "an item ID is not valid");
    need(whole(l.qty) && l.qty, "a quantity is not valid");
  }
  need(
    new Set(r.lines.map((l) => l.item)).size === r.lines.length,
    "an item is listed twice",
  );
}

export const useReader = (dir, site) =>
  reader(dir, site, {
    module: "desk",
    type: "stock_use",
    id: /^SU-\d{4,9}$/,
    valid,
  });

// The bins a part can leave from, its usual bin first. Hold and quality bins stay out.
function bins(db, x) {
  const paths = Object.keys(x.balances ?? {}).filter((p) => {
    try {
      const b = bin(db, p);
      return b.available && !b.quality;
    } catch {
      return false;
    }
  });
  return paths.sort((a, b) => (b === x.defaultBin) - (a === x.defaultBin));
}
// Where the units of one line come from: [bin, quantity, lot] for each part of
// it, or null when stock is short.
function picks(db, x, qty) {
  const out = [];
  for (const path of bins(db, x)) {
    if (!qty) break;
    if (tracked(x)) {
      // Take what this bin can give, by the item's own rotation. Held and
      // expired units stay where they are.
      const open = x.lots
        .filter(
          (l) =>
            l.bins[path] > 0 && !l.hold && (!l.expiry || l.expiry >= day()),
        )
        .reduce((n, l) => n + l.bins[path], 0);
      const n = Math.min(qty, x.balances[path] || 0, open);
      const found = n > 0 ? allocations(x, path, n, null, true) : [];
      for (const [lot, n] of found) {
        out.push([path, n, lot]);
        qty -= n;
      }
    } else {
      const n = Math.min(qty, x.balances[path] || 0);
      if (n > 0) {
        out.push([path, n, null]);
        qty -= n;
      }
    }
  }
  return qty ? null : out;
}

const done = (db, id) => (db.stockUses ?? []).some((u) => u.use === id);

// Builds whose parts are still in stock here.
export function outstandingUses(db, records) {
  return records
    .filter((r) => r.status === "posted" && !done(db, r.id))
    .map((r) => ({
      id: r.id,
      reason: r.reason,
      date: r.used_date,
      lines: r.lines.map((l) => {
        const x = stock(db, l.item);
        return {
          sku: l.item,
          name: x?.name ?? l.item,
          qty: l.qty,
          known: !!x,
          enough: !!x && !!picks(db, x, l.qty),
        };
      }),
    }))
    .sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
}

// Takes every part of one build out of stock, or none of them.
export function settleUse(db, user, command, records) {
  requireRole(user, "Receiver");
  const r = records.find((r) => r.id === command.id && r.status === "posted");
  check(r && !done(db, r.id), "This build is no longer waiting.", 409);
  const plan = [];
  if (!command.byHand)
    for (const l of r.lines) {
      const x = stock(db, l.item);
      check(
        x,
        l.item + " is not in Inventory. Take the parts out by hand, then choose Already taken out.",
        409,
      );
      const from = picks(db, x, l.qty);
      check(
        from,
        "There are not " + l.qty + " of " + x.name + " to take. Correct the stock under Inventory, or choose Already taken out.",
        409,
      );
      plan.push([x, from]);
    }
  const units = [];
  for (const [x, from] of plan)
    for (const [path, n, lot] of from) {
      if (lot) lot.bins[path] -= n;
      move(db, x, -n, "Issue · " + r.reason + " · " + r.id, user.name, r.id, path, lot ? { ...traceRef(lot), issued: true } : {});
      units.push({ sku: x.id, bin: path, qty: n, trace: lot?.id ?? null });
    }
  (db.stockUses ??= []).unshift({
    use: r.id,
    reason: r.reason,
    by: user.id,
    date: day(),
    ...(command.byHand ? { byHand: true } : {}),
    lines: r.lines.map((l) => ({ sku: l.item, qty: l.qty })),
    units,
  });
  return command.byHand
    ? r.id + " · " + r.reason + " · Marked as already taken out"
    : r.id + " · " + r.reason + " · " + units.reduce((n, u) => n + u.qty, 0) + " taken out of stock";
}

export function watchUses(dir, site) {
  const feed = watch(useReader(dir, site), "Demand Desk builds");
  return {
    ...feed,
    view: (db) =>
      feed.shared()
        ? { error: feed.error(), rows: outstandingUses(db, feed.records()) }
        : null,
  };
}
