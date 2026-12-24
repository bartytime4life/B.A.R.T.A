import {
  day,
  discountCents,
  invoiceIssues,
  convertCents,
  rateAt,
  selfReview,
} from "./model.mjs";
import { cents } from "./costing.mjs";
import { shift } from "./desk/planning.mjs";
import { payableAction } from "./payables.mjs";

function check(ok, message) {
  if (!ok) throw Object.assign(Error(message), { status: 400 });
}
function label(s) {
  check(
    typeof s === "string" && s.trim() && s.length <= 100,
    "Enter a short reference.",
  );
  return s.trim();
}
function date(s) {
  check(
    typeof s === "string" && /^20\d\d-\d\d-\d\d$/.test(s) && shift(s, 0) === s,
    "Check the date.",
  );
  return s;
}
const signed = (v) =>
  String(v).startsWith("-") ? -cents(String(v).slice(1)) : cents(v);
const stamp = (u) => ({
  by: u.name,
  uid: u.id,
  time: new Date().toISOString(),
});
const payments = (db) =>
  db.invoices.filter((i) => i.payment?.journal && i.status === "Paid");
const matched = (db, id) =>
  db.banks?.some((b) =>
    b.rows.some((r) => r.journal === id || r.group?.includes(id)),
  );
const sum = (rows, fn) => rows.reduce((s, r) => s + fn(r), 0);
const openRuns = (db) =>
  (db.runs || []).filter((r) => ["Pending", "Approved"].includes(r.status));
function position(db, b) {
  const committed = sum(
    openRuns(db).filter((r) => r.bank === b.id && r.status === "Approved"),
    (r) => r.total,
  );
  const outstanding = sum(
    payments(db).filter(
      (i) =>
        (!i.payment.bank || i.payment.bank === b.id) &&
        !matched(db, i.payment.journal),
    ),
    (i) => i.payment.amount,
  );
  return {
    committed,
    outstanding,
    available: b.balance - b.reserve - committed - outstanding,
  };
}
export function treasuryReport(db, cash) {
  const banks = db.banks || [];
  const balance = sum(banks, (b) => b.balance),
    reserve = sum(banks, (b) => b.reserve);
  const unmatched = payments(db).filter((i) => !matched(db, i.payment.journal));
  const outstanding = sum(unmatched, (i) => i.payment.amount);
  const horizon = day(30);
  const scheduled = sum(
    cash.rows.filter(
      (e) =>
        e.date <= horizon &&
        ["scheduled", "ready", "estimated"].includes(e.stage),
    ),
    (e) => e.amount,
  );
  return {
    accounts: banks.length,
    balance,
    reserve,
    outstanding,
    unmatched: unmatched.length,
    exceptions: sum(
      banks,
      (b) => b.rows.filter((r) => !r.journal && !r.note).length,
    ),
    scheduled,
    headroom: balance - reserve - outstanding - scheduled,
    pending: openRuns(db).filter((r) => r.status === "Pending").length,
    approved: sum(
      openRuns(db).filter((r) => r.status === "Approved"),
      (r) => r.total,
    ),
  };
}
function line(db, i, when) {
  check(
    i?.status === "Unpaid" &&
      i.journal &&
      i.scheduled === when &&
      !invoiceIssues(db, i).length,
    "Select posted, matched invoices scheduled for the run date.",
  );
  const full = i.vendorAmount ?? Math.round(i.amount * 100);
  const amount = full - discountCents(i, when, full);
  check(amount > 0, "Payment must be positive.");
  const rate = i.fx ? rateAt(db, i.fx.currency, when).rate : 1000000;
  return {
    id: i.id,
    supplier: i.supplier,
    currency: i.fx?.currency || db.currency,
    amount,
    base: convertCents(amount, rate),
    journal: i.journal,
  };
}
export function treasuryAction(db, user, c) {
  const v = c.data || {},
    run = db.runs?.find((r) => r.id === c.id);
  const b = db.banks?.find((b) => b.id === (run?.bank || v.bank));
  if (c.type === "feed") {
    const codes = [
      ...new Set(
        String(v.codes || "")
          .toUpperCase()
          .split(/[ ,]+/)
          .filter(Boolean),
      ),
    ];
    check(
      codes.length <= 40 &&
        codes.every((x) => /^[A-Z]{3}$/.test(x) && x !== db.currency),
      "Enter supplier currency codes only.",
    );
    db.feed = codes;
    db.feedStatus = codes.length ? "Waiting for feed" : "Disabled";
    return codes.length ? "ECB feed enabled" : "ECB feed disabled";
  }
  if (c.type === "bank") {
    const id = label(v.name);
    check(
      !db.banks?.some((a) => a.id.toLowerCase() === id.toLowerCase()) &&
        date(v.date) <= day(),
      "Choose a unique account label and an opening date through today.",
    );
    const balance = signed(v.balance);
    (db.banks ??= []).push({
      id,
      balance,
      reserve: cents(v.reserve),
      through: v.date,
      opening: { balance, date: v.date, ...stamp(user) },
      rows: [],
      statements: [],
    });
    return "Added account " + id;
  }
  check(b, "Select an account.");
  if (c.type === "reserve") {
    b.reserve = cents(v.reserve);
    return b.id + " reserve set to " + b.reserve / 100;
  }
  if (c.type === "bankImport") {
    check(
      date(v.through) > b.through && v.through <= day(),
      "Choose a later statement end date through today.",
    );
    const seen = new Set(b.rows.map((r) => r.ref));
    const rows = String(v.rows ?? "")
      .split(/\r?\n/)
      .filter((s) => s.trim())
      .map((s) => {
        const fields = s.split(/[,\t]/).map((s) => s.trim());
        check(
          fields.length === 3,
          "Use date, bank transaction ID and signed amount.",
        );
        const [d, ref, value] = fields,
          amount = signed(value);
        check(
          date(d) > b.through &&
            d <= v.through &&
            amount !== 0 &&
            !seen.has(label(ref)),
          "Check transaction dates, amounts and duplicate IDs.",
        );
        seen.add(ref);
        return { date: d, ref, amount };
      });
    const closing = signed(v.closing);
    check(
      b.balance + sum(rows, (r) => r.amount) === closing,
      "Closing balance does not match opening balance plus transactions.",
    );
    b.statements.push({
      from: b.through,
      through: v.through,
      opening: b.balance,
      closing,
      ...stamp(user),
    });
    b.rows.push(...rows);
    b.balance = closing;
    b.through = v.through;
    return b.id + " imported · " + rows.length + " transactions";
  }
  if (c.type === "bankMatch" || c.type === "bankUndo") {
    const row = b.rows.find((r) => r.ref === v.ref);
    check(row, "Select a transaction.");
    const before = row.journal || row.note;
    if (c.type === "bankUndo") {
      check(before, "Transaction is open.");
      delete row.note;
      delete row.journal;
      delete row.group;
    } else {
      check(!before, "Already reconciled.");
      if (v.batch) {
        const batch = db.runs?.find(
          (r) => r.id === v.batch && r.status === "Settled" && r.bank === b.id,
        );
        const items = payments(db).filter((i) => i.payment.run === v.batch);
        check(
          batch &&
            items.length === batch.items.length &&
            items.every((i) => !matched(db, i.payment.journal)) &&
            sum(items, (i) => i.payment.amount) === -row.amount,
          "Choose an unmatched run for the exact debit.",
        );
        row.journal = batch.id;
        row.group = items.map((i) => i.payment.journal);
      } else if (v.journal) {
        const p = payments(db).find(
          (i) => i.payment.journal === v.journal,
        )?.payment;
        check(
          p &&
            (!p.bank || p.bank === b.id) &&
            p.amount === -row.amount &&
            !matched(db, v.journal),
          "Select an unmatched payment with this amount and account.",
        );
        row.journal = v.journal;
      } else row.note = label(v.note);
    }
    (row.history ??= []).push({
      before,
      after: row.journal || row.note,
      ...stamp(user),
    });
    return (
      b.id + " · " + row.ref + " · " + (row.journal || row.note || "Reopened")
    );
  }
  if (c.type === "createRun") {
    check(
      date(v.date) >= day() &&
        Array.isArray(v.ids) &&
        v.ids.length &&
        v.ids.length === new Set(v.ids).size,
      "Select invoices and a current or future run date.",
    );
    const items = v.ids.map((id) => {
      const i = db.invoices.find((i) => i.id === id);
      check(!i?.run, "Invoice already reserved.");
      return line(db, i, v.date);
    });
    const total = sum(items, (i) => i.base);
    check(Number.isSafeInteger(total) && total > 0, "Check run amount.");
    const id = "RUN-" + ((db.runs?.length || 0) + 1);
    (db.runs ??= []).unshift({
      id,
      date: v.date,
      bank: b.id,
      status: "Pending",
      items,
      total,
      ...stamp(user),
    });
    for (const item of items)
      db.invoices.find((i) => i.id === item.id).run = id;
    return id + " submitted";
  }
  check(
    run && ["Pending", "Approved"].includes(run.status),
    "Select an open run.",
  );
  const invoices = run.items.map((item) =>
    db.invoices.find((i) => i.id === item.id && i.run === run.id),
  );
  if (c.type === "cancelRun") {
    run.status = "Cancelled";
    run.cancelled = { ...stamp(user), reason: label(v.reason) };
  } else {
    for (const [n, i] of invoices.entries()) {
      const current = line(db, i, run.date),
        item = run.items[n];
      check(
        current.journal === item.journal &&
          current.amount === item.amount &&
          (c.type !== "approveRun" || current.base === item.base),
        "Run changed. Cancel and prepare again.",
      );
    }
    if (c.type === "approveRun") {
      check(
        run.status === "Pending" &&
          (run.uid !== user.id || selfReview(db, user)) &&
          run.date >= day(),
        "An independent reviewer must approve before the run expires.",
      );
      check(
        position(db, b).available >= run.total,
        "Insufficient funds above reserve.",
      );
      run.status = "Approved";
      run.approval = stamp(user);
      return run.id + " approved";
    }
    check(
      c.type === "settleRun" && run.status === "Approved" && run.date <= day(),
      "Confirm only approved runs on or after their payment date.",
    );
    const reference = label(v.reference);
    check(
      !db.runs.some((r) => r.settlement?.reference === reference),
      "Duplicate settlement reference.",
    );
    check(
      Array.isArray(v.actual) && v.actual.length === invoices.length,
      "Verify every actual debit.",
    );
    for (const [n, i] of invoices.entries()) {
      const item = run.items[n];
      const actual = cents(v.actual[n]);
      check(
        actual > 0 && (i.fx || actual === item.amount),
        "Check actual workspace debit.",
      );
      payableAction(
        db,
        user,
        {
          type: "pay",
          id: i.id,
          data: {
            amount: item.amount / 100,
            date: run.date,
            reference,
            actual: actual / 100,
          },
        },
        run.id,
      );
      i.payment.bank = b.id;
      i.payment.run = run.id;
    }
    run.status = "Settled";
    run.settlement = { ...stamp(user), reference, actual: v.actual.map(cents) };
  }
  for (const i of invoices) delete i.run;
  return run.id + " · " + run.status;
}
