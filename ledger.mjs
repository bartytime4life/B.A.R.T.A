import { day, invoiceIssues, payable } from "./model.mjs";
import { cents, share } from "./costing.mjs";
import { budgetProblem } from "./budgets.mjs";

const defaults = {
  purchases: "5000",
  inputTax: "1410",
  taxExpense: "5100",
  payable: "2100",
  cash: "1000",
  discounts: "5050",
  inventory: "1300",
  landedClearing: "2150",
  fxVariance: "7900",
};
function check(ok, message) {
  if (!ok) throw Object.assign(Error(message), { status: 400 });
}
function code(s) {
  check(
    typeof s === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,29}$/.test(s),
    "Use a short alphanumeric code.",
  );
  return s.toUpperCase();
}
const stamp = (user) => ({
  by: user.name,
  uid: user.id,
  time: new Date().toISOString(),
});
const locked = (db) => db.closes?.at(-1)?.month || "";
export function openPeriod(db, date) {
  check(
    date && date.slice(0, 7) > locked(db),
    "This accounting period is closed. Use an open posting date.",
  );
}
export function invoiceTax(db, o, key) {
  if (!key || key === "None") return null;
  const rule = db.taxCodes?.find((t) => t.code === key);
  check(rule, "Unknown tax code.");
  const base = Math.round(payable(db, o).amount * 100);
  return { ...rule, base, amount: share(base, rule.rate, 10000) };
}
function journal(db, user, date, kind, order, source, entries, detail = {}) {
  openPeriod(db, date);
  const accounts = { ...defaults, ...db.accounts };
  const lines = Object.entries(entries).map(([name, value]) => ({
    name,
    account: accounts[name],
    value,
  }));
  check(
    lines.every((l) => Number.isSafeInteger(l.value)) &&
      lines.reduce((s, l) => s + l.value, 0) === 0,
    "Unbalanced journal.",
  );
  const rows = (db.journals ??= []);
  const id = "GL-" + (rows.length + 1);
  rows.push({
    id,
    date,
    kind,
    po: order.id,
    center: order.center || "",
    supplier: order.supplier,
    source,
    lines,
    ...detail,
    ...stamp(user),
  });
  return id;
}
export function postCharges(db, user, o, receipt, charges) {
  const total = charges.reduce((s, c) => s + c.freight + c.duty + c.other, 0);
  if (total)
    journal(
      db,
      user,
      day(),
      "Landed",
      o,
      receipt,
      { inventory: total, landedClearing: -total },
      { charges },
    );
}
export function postInvoice(db, user, i) {
  check(
    i && !i.journal && i.status === "Unpaid" && !invoiceIssues(db, i).length,
    "Choose a matched, unposted invoice.",
  );
  const o = db.orders.find((o) => o.id === i.po);
  if (i.tax?.amount && (o.center || db.enforceBudgets)) {
    const problem = budgetProblem(db, o);
    check(!problem, problem);
  }
  const gross = Math.round(i.amount * 100),
    tax = i.tax?.amount || 0;
  i.journal = journal(
    db,
    user,
    i.postingDate || i.invoiceDate,
    "Invoice",
    o,
    i.id,
    {
      purchases: gross - tax,
      ...(tax ? { [i.tax.recoverable ? "inputTax" : "taxExpense"]: tax } : {}),
      payable: -gross,
    },
    {
      tax: i.tax,
      invoiceDate: i.invoiceDate,
      fx: i.fx,
      vendorAmount: i.vendorAmount,
    },
  );
  return i.id + " posted · " + i.journal;
}
export function postPayment(db, user, i, p) {
  openPeriod(db, p.date);
  if (!i.journal) postInvoice(db, user, i);
  const o = db.orders.find((o) => o.id === i.po);
  p.journal = journal(
    db,
    user,
    p.date,
    "Payment",
    o,
    i.id,
    {
      payable: Math.round(i.amount * 100),
      ...(p.variance ? { fxVariance: p.variance } : {}),
      cash: -p.amount,
      discounts: -p.discount,
    },
    { reference: p.reference, fx: p.fx, vendorAmount: p.vendorAmount },
  );
}
export function ledgerAction(db, user, c) {
  const v = c.data || {};
  switch (c.type) {
    case "reverse": {
      const original = db.journals?.find((j) => j.id === c.id);
      check(
        original &&
          ["Payment", "Invoice"].includes(original.kind) &&
          !db.journals.some((j) => j.reverses === original.id),
        "Select a current invoice or payment journal.",
      );
      check(
        typeof v.reason === "string" &&
          v.reason.trim() &&
          v.reason.length <= 250,
        "Enter the reason for reversal.",
      );
      const i = db.invoices.find((i) => i.po === original.po);
      const payment = original.kind === "Payment";
      check(!i?.run, "Cancel the run first.");
      check(
        !db.banks?.some((b) =>
          b.rows.some(
            (r) => r.journal === original.id || r.group?.includes(original.id),
          ),
        ),
        "Reopen the bank match first.",
      );
      if (payment && i?.payment?.run) {
        const previous = db.runs.find((r) => r.id === i.payment.run);
        (previous.reversed ??= []).push(c.id);
      }
      check(
        i &&
          (payment
            ? i.payment?.journal === c.id
            : i.journal === c.id && i.status === "Unpaid"),
        "Reverse the payment before the invoice.",
      );
      openPeriod(db, day());
      const id = "GL-" + (db.journals.length + 1);
      db.journals.push({
        ...original,
        id,
        date: day(),
        kind: "Reversal",
        reverses: c.id,
        reference: c.id + " · " + v.reason.trim(),
        lines: original.lines.map((l) => ({ ...l, value: -l.value })),
        tax: original.tax
          ? {
              ...original.tax,
              base: -original.tax.base,
              amount: -original.tax.amount,
            }
          : null,
        vendorAmount:
          original.vendorAmount == null ? undefined : -original.vendorAmount,
        ...stamp(user),
      });
      if (payment) {
        delete i.payment;
        i.status = "Unpaid";
        i.paymentFloor = day();
      } else {
        delete i.journal;
        i.postingDate = day();
        i.repostFloor = day();
      }
      i.scheduled = "";
      (i.history ??= []).unshift({
        ...stamp(user),
        event: "Reversed " + c.id,
        reference: v.reason.trim(),
      });
      return id + " reversed " + c.id;
    }
    case "postInvoice":
      return postInvoice(
        db,
        user,
        db.invoices.find((i) => i.id === c.id),
      );
    case "accounts": {
      const map = Object.fromEntries(
        Object.keys(defaults).map((k) => [k, code(v[k])]),
      );
      check(
        new Set(Object.values(map)).size === Object.keys(map).length,
        "Use distinct account codes.",
      );
      check(
        !db.journals?.length,
        "Account mapping is locked after the first journal.",
      );
      db.accounts = map;
      return "Ledger accounts saved";
    }
    case "taxCode": {
      const key = code(v.code),
        rate = cents(v.rate);
      check(
        key !== "NONE" && !db.taxCodes?.some((t) => t.code === key),
        "Choose a new tax code.",
      );
      check(
        rate <= 10000 && ["Recoverable", "Expense"].includes(v.treatment),
        "Check rate and tax treatment.",
      );
      (db.taxCodes ??= []).push({
        code: key,
        rate,
        recoverable: v.treatment === "Recoverable",
      });
      return "Added tax code " + key;
    }
    case "closePeriod": {
      const month = v.month;
      check(
        typeof month === "string" &&
          /^20\d\d-(0[1-9]|1[0-2])$/.test(month) &&
          month < day().slice(0, 7) &&
          month > locked(db),
        "Choose an open, completed month.",
      );
      check(
        typeof v.reason === "string" &&
          v.reason.trim() &&
          v.reason.length <= 250,
        "Enter a reconciliation reference.",
      );
      const pending = db.invoices.filter(
        (i) =>
          (!i.invoiceDate ||
            (i.postingDate || i.invoiceDate).slice(0, 7) <= month) &&
          !i.journal &&
          i.status !== "Paid",
      );
      check(
        !pending.length,
        "Resolve and post invoices first · " +
          pending.map((i) => i.id).join(", "),
      );
      const rows = (db.journals || []).filter(
        (j) => j.date.slice(0, 7) <= month,
      );
      const totals = rows
        .flatMap((j) => j.lines)
        .reduce(
          (a, l) => {
            if (l.value > 0) a.debit += l.value;
            else a.credit -= l.value;
            return a;
          },
          { debit: 0, credit: 0 },
        );
      check(
        totals.debit === totals.credit && Number.isSafeInteger(totals.debit),
        "Review the journal balance.",
      );
      (db.closes ??= []).push({
        month,
        reason: v.reason.trim(),
        ...stamp(user),
        ...totals,
        count: rows.length,
      });
      return "Books closed through " + month;
    }
  }
}
export function ledgerReport(db) {
  const months = new Map();
  for (const j of db.journals || []) {
    const month = j.date.slice(0, 7);
    if (!months.has(month))
      months.set(month, {
        month,
        closed: month <= locked(db),
        purchases: 0,
        tax: 0,
        landed: 0,
        paid: 0,
        ap: 0,
        fx: 0,
        reversals: 0,
      });
    const m = months.get(month);
    if (j.reverses) m.reversals++;
    for (const l of j.lines) {
      if (l.name === "fxVariance") m.fx += l.value;
      if (l.name === "purchases") m.purchases += l.value;
      if (l.name === "payable") m.ap -= l.value;
      if (l.name === "cash") m.paid -= l.value;
      if (l.name === "inventory") m.landed += l.value;
    }
    m.tax += j.tax?.amount || 0;
  }
  return {
    through: locked(db),
    rates: [...new Set((db.rates || []).map((r) => r.currency))].map(
      (currency) => {
        const { date, rate } = db.rates
          .filter((r) => r.currency === currency)
          .sort((a, b) => b.date.localeCompare(a.date))[0];
        return { currency, date, rate };
      },
    ),
    statementExceptions: (db.statements || [])
      .filter(
        (s, n, a) =>
          a.findIndex(
            (x) => x.currency === s.currency && x.supplier === s.supplier,
          ) === n,
      )
      .reduce((n, s) => n + s.exceptions, 0),
    months: [...months.values()].sort((a, b) => b.month.localeCompare(a.month)),
  };
}
export function ledgerView(db) {
  return { accounts: { ...defaults, ...db.accounts }, ...ledgerReport(db) };
}
