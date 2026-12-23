import { day, rateAt, convertCents, vendorBase } from "./model.mjs";
import { cents } from "./costing.mjs";
import { shift } from "./desk/planning.mjs";

function check(ok, message) {
  if (!ok) throw Object.assign(Error(message), { status: 400 });
}
function reference(v) {
  check(
    typeof v === "string" && v.trim() && v.length <= 150,
    "Enter a short source or reference.",
  );
  return v.trim();
}
export function lockPrices(db, o, currency) {
  if (!currency || currency === db.currency) return;
  check(
    db.accounts?.fxVariance ||
      !Object.values(db.accounts || {}).includes("7900"),
    "Review the legacy account mapping. Account 7900 is reserved for FX variance.",
  );
  const fx = rateAt(db, currency, day());
  check(fx, "Add an effective rate for this currency first.");
  o.fx = { currency, rate: fx.rate, date: fx.date, source: fx.source };
  for (const l of o.lines) {
    l.vendorCents = cents(l.price);
    const base = convertCents(l.vendorCents, fx.rate);
    check(
      (!l.vendorCents || base > 0) && base <= 1e12,
      "Converted unit cost outside supported precision.",
    );
    l.price = base / 100;
  }
  check(
    Number.isSafeInteger(vendorBase(db, o)) && vendorBase(db, o) <= 1e12,
    "Foreign amount exceeds invoice limit.",
  );
}
export function financeAction(db, user, c) {
  const v = c.data || {},
    currency = v.currency;
  check(
    typeof currency === "string" && /^[A-Z]{3}$/.test(currency),
    "Enter a three-letter currency code.",
  );
  const stamp = { uid: user.id, by: user.name, time: new Date().toISOString() };
  if (c.type === "rate") {
    check(
      currency !== db.currency &&
        /^20\d\d-\d\d-\d\d$/.test(v.date) &&
        shift(v.date, 0) === v.date &&
        v.date <= day(),
      "Use another currency and a valid date through today.",
    );
    check(
      /^\d{1,6}(\.\d{1,6})?$/.test(String(v.rate)) && Number(v.rate) > 0,
      "Enter a positive rate with up to six decimals.",
    );
    check(
      !db.rates?.some((r) => r.currency === currency && r.date === v.date),
      "Rate already recorded for this date.",
    );
    (db.rates ??= []).unshift({
      ...stamp,
      currency,
      rate: Math.round(Number(v.rate) * 1e6),
      date: v.date,
      source: reference(v.source),
    });
    return currency + " exchange rate saved";
  }
  const ref = reference(v.reference);
  check(
    db.suppliers.some((s) => s.name === v.supplier),
    "Choose a supplier.",
  );
  check(
    currency === db.currency || db.rates?.some((r) => r.currency === currency),
    "Unknown statement currency.",
  );
  check(
    typeof v.rows === "string" && v.rows.length <= 100000,
    "Paste statement rows.",
  );
  const key = (id) => id.trim().toUpperCase(),
    rows = new Map();
  for (const line of v.rows.split(/\r?\n/).filter((s) => s.trim())) {
    const pair = line.trim().match(/^([^,\t]+)[,\t]\s*(\d+(?:\.\d{1,2})?)$/);
    check(
      pair,
      "Enter invoice number and outstanding amount separated by a comma or tab.",
    );
    const id = reference(pair[1]);
    check(!rows.has(key(id)), "Duplicate statement invoice " + id);
    rows.set(key(id), { id, statement: cents(pair[2]) });
  }
  for (const i of db.invoices) {
    if (
      i.supplier !== v.supplier ||
      (i.fx?.currency || db.currency) !== currency
    )
      continue;
    const existing = rows.get(key(i.id));
    if (!existing && i.status === "Paid") continue;
    const r = existing || { id: i.id };
    r.book =
      i.status === "Paid" ? 0 : (i.vendorAmount ?? Math.round(i.amount * 100));
    r.po = i.po;
    rows.set(key(i.id), r);
  }
  const lines = [...rows.values()];
  for (const r of lines) {
    r.variance = (r.statement ?? 0) - (r.book ?? 0);
    r.status =
      r.book == null
        ? "Supplier only"
        : r.statement == null
          ? "Books only"
          : r.variance
            ? "Difference"
            : "Matched";
  }
  const exceptions = lines.filter((r) => r.status !== "Matched").length;
  (db.statements ??= []).unshift({
    ...stamp,
    ref,
    supplier: v.supplier,
    currency,
    lines,
    exceptions,
  });
  return ref + " reconciled · " + exceptions + " exceptions";
}
