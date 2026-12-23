import { shift, validate } from "./desk/planning.mjs";
// A shared build ID links each issued input to the outputs made on that build.
export function lineage(db, id) {
  const outputs = new Map(),
    inputs = new Map(),
    madeOn = new Map(),
    usedOn = new Map();
  // Build IDs are typed by hand, so match them ignoring case.
  const build = (job) => job.toUpperCase();
  function link(index, key, value) {
    if (!index.has(key)) index.set(key, new Set());
    index.get(key).add(value);
  }
  for (const x of db.inventory)
    for (const l of x.lots || [])
      if (l.job) {
        link(outputs, build(l.job), l.id);
        link(madeOn, l.id, build(l.job));
      }
  for (const m of db.movements)
    if (m.trace && m.issued && m.job) {
      link(inputs, build(m.job), m.trace);
      link(usedOn, m.trace, build(m.job));
    }
  function walk(jobs, records) {
    const seen = new Set([id]),
      visited = new Set();
    for (const key of seen)
      for (const job of jobs.get(key) || []) {
        if (visited.has(job)) continue;
        visited.add(job);
        for (const ref of records.get(job) || []) seen.add(ref);
      }
    seen.delete(id);
    return seen;
  }
  return { components: walk(madeOn, inputs), products: walk(usedOn, outputs) };
}
export function schedule(db) {
  const plan = structuredClone(validate(db.plan));
  const included = [],
    skipped = [];
  const previous = plan.purchasingOrders || [];
  for (const a of db.demand) {
    const o = db.orders.find((o) => a.link && o.request === a.link && open(o));
    if (!o) continue;
    const material = plan.materials.find((m) => m.id === a.id);
    const index = Math.floor(
      (Date.parse(o.due) - Date.parse(plan.start)) / 604800000,
    );
    const l = o.lines[0],
      qty = l.qty - l.received;
    if (
      !material ||
      index < 0 ||
      index >= plan.weeks ||
      previous.includes(o.id) ||
      o.lines.length !== 1 ||
      !Number.isSafeInteger(qty) ||
      qty <= 0 ||
      l.unit !== "ea" ||
      ![a.id, a.name].includes(l.item)
    ) {
      skipped.push(o.id);
      continue;
    }
    material.receipt[index] += qty;
    included.push({ id: o.id, material: a.id, qty, date: o.due });
  }
  plan.purchasingOrders = [...previous, ...included.map((r) => r.id)];
  return { plan: validate(plan), included, skipped };
}
export function day(n = 0) {
  const now = new Date();
  return shift(
    new Date(+now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
    n,
  );
}
export const total = (o) =>
  Math.round(o.lines.reduce((s, l) => s + l.qty * l.price, 0) * 100) / 100;
// With single-user approvals on, an Admin may review their own submissions.
export const selfReview = (db, user) =>
  db.policy?.solo === true && user?.role === "Admin";
export function requiredReviews(db, o) {
  return db.policy?.second != null && total(o) >= db.policy.second ? 2 : 1;
}
export function exceedsLimit(db, o) {
  return db.policy?.maximum != null && total(o) > db.policy.maximum;
}
export const open = (o) =>
  ["Issued", "In transit", "Partial"].includes(o.status);
export const committed = (o) => open(o) || o.status === "Received";
export const blank = () => ({
  company: "My company",
  buyer: "Alex Morgan",
  currency: "USD",
  demo: false,
  orders: [],
  requests: [],
  suppliers: [],
  contracts: [],
  invoices: [],
  receipts: [],
  demand: [],
  history: [],
  seq: 1000,
});
export function seed() {
  const db = { ...blank(), company: "Atlas Industries", demo: true, seq: 1050 };
  const names = [
    "Apex Industrial",
    "Summit Packaging",
    "Meridian Tech",
    "Pacific Metals",
    "Evergreen Supply",
    "Vector Logistics",
    "Horizon Medical",
    "Fieldstone Foods",
    "Cobalt Energy",
    "Northline Tools",
  ];
  const items = [
    "Drive assembly",
    "Shipping cartons",
    "Cloud subscription",
    "Steel plate",
    "Filter cartridges",
    "Freight service",
    "Sterile kits",
    "Bulk ingredients",
    "Power supply",
    "Drill bits",
  ];
  const cats = [
    "Machinery",
    "Packaging",
    "IT services",
    "Raw materials",
    "Maintenance",
    "Logistics",
    "Healthcare",
    "Food",
    "Electrical",
    "Tools",
  ];
  db.suppliers = names.map((name, i) => ({
    name,
    category: cats[i],
    terms: "Net 30",
    email: "sales@vendor" + i + ".example",
  }));
  function make(id, i, date, status, amount, due) {
    return {
      id: "PO-" + id,
      supplier: names[i],
      category: cats[i],
      date: day(date),
      due: day(due),
      status,
      lines: [
        {
          item: items[i],
          qty: 10,
          price: amount / 10,
          unit: i === 2 ? "month" : i === 5 ? "trip" : "ea",
          received: status === "Received" ? 10 : 0,
        },
      ],
    };
  }
  const amounts = [
    6, 10, 7, 14, 12, 16, 11, 9, 18, 16, 22, 19, 24, 18, 21, 14, 13, 19, 16, 22,
    17, 23, 27, 21, 19, 25, 21, 28, 24, 31,
  ];
  for (let n = 0; n < 90; n++) {
    const i = n % 10;
    const status =
      ["In transit", "Pending approval", "Received", "Issued", "Draft"][n] ||
      (n < 17 ? (n % 3 ? "Issued" : "In transit") : "Received");
    db.orders.push(
      make(
        1049 - n,
        i,
        -n,
        status,
        n < 5
          ? [12450, 3820, 8750, 21600, 4260][n]
          : n < 30
            ? amounts[29 - n] * 810
            : Math.round((9 + 6 * Math.sin(n * 1.6) + (n % 7)) * 810),
        n < 17
          ? [3, 8, 0, 6, 9, 1, -1, 2, 5, 7, -3, 1, 4, 2, 6, 7, 8][n]
          : 5 - n,
      ),
    );
  }
  db.requests = [1, 6, 2, 5].map((i, j) => ({
    ...make(
      910 + j,
      i,
      -j,
      j === 3 ? "Sourcing" : "Requested",
      2000 + j * 450,
      8 + j,
    ),
    id: "PR-" + (910 + j),
    requester: "Jordan Lee",
    quotes: [],
  }));
  db.contracts = [0, 1, 3].map((i, j) => ({
    id: "CT-" + (712 + j),
    supplier: names[i],
    name: cats[i] + " agreement",
    due: day([9, 24, 145][j]),
    value: 50000,
  }));
  db.invoices = [2, 18, 19].map((i, j) => ({
    id: "INV-" + (801 + j),
    po: db.orders[i].id,
    supplier: names[i],
    amount: total(db.orders[i]) + (j === 1 ? 125 : 0),
    due: day(12 + j),
    status: "Unpaid",
  }));
  return db;
}
export function csvRows(input) {
  const rows = [],
    row = [];
  let field = "",
    quoted = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '"') {
      if (quoted && input[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n" || c === "\r")) {
      row.push(field);
      field = "";
      if (c !== ",") {
        if (row.length > 1 || row[0]) rows.push(row.slice());
        row.length = 0;
        if (c === "\r" && input[i + 1] === "\n") i++;
      }
    } else field += c;
  }
  if (quoted) throw Error("Unclosed quote");
  if (field || row.length) rows.push([...row, field]);
  return rows;
}
export function parseCSV(input) {
  const rows = csvRows(input);
  if (
    rows.shift()?.join(",").trim() !==
    "Material,Supplier,Need week,Release by,Short units,Proposed units,Suggested action,Buyer decision"
  )
    throw Error("Select a Production Demand Desk buyer-actions.csv export.");
  return rows.map((r) => {
    const [id, supplier, date, release, short, qty, action, decision] = r;
    if (
      r.length !== 8 ||
      !id ||
      !supplier ||
      ![date, release].every(
        (v) => /^\d{4}-\d\d-\d\d$/.test(v) && shift(v, 0) === v,
      ) ||
      !Number.isSafeInteger(+qty) ||
      +qty <= 0
    )
      throw Error("Invalid demand row");
    return {
      id,
      supplier,
      date,
      release,
      short,
      proposed: +qty,
      action,
      decision,
    };
  });
}
export function merge(db, actions) {
  let count = 0;
  for (const a of actions) {
    const prev = db.demand.find(
      (b) => b.id === a.id && b.date === a.date && b.supplier === a.supplier,
    );
    if (prev) {
      if (!prev.link) Object.assign(prev, a);
      else if (prev.proposed !== a.proposed) prev.revised = a.proposed;
      else delete prev.revised;
    } else {
      db.demand.push({ ...a });
      count++;
    }
  }
  return count;
}
export function rateAt(db, currency, date) {
  return db.rates
    ?.filter((r) => r.currency === currency && r.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}
export const convertCents = (amount, rate) =>
  Number((BigInt(amount) * BigInt(rate) + 500000n) / 1000000n);
export function vendorBase(db, o) {
  if (!o.fx) return Math.round(payable(db, o).amount * 100);
  const gross = o.lines.reduce(
    (s, l) => s + BigInt(l.vendorCents) * BigInt(Math.round(l.qty * 1000)),
    0n,
  );
  return (
    Number((gross + 500n) / 1000n) -
    (db.quality || [])
      .filter((q) => q.po === o.id && q.credit)
      .reduce((s, q) => s + q.vendorCents * q.rejected, 0)
  );
}
export function vendorTotal(db, o, taxRate = 0) {
  const base = vendorBase(db, o);
  return base + Number((BigInt(base) * BigInt(taxRate) + 5000n) / 10000n);
}
export function payable(db, o) {
  if (!o) return (cents(db.amount) + cents(db.extras || 0)) / 100;
  const rows = (db.quality || []).filter((q) => q.po === o.id);
  const hold = rows.some((q) => !["Accepted", "Credited"].includes(q.status));
  const credit = rows.reduce((s, q) => s + (q.credit?.cents || 0), 0);
  return {
    hold,
    credit: credit / 100,
    amount: (Math.round(total(o) * 100) - credit) / 100,
  };
}
export function invoiceIssues(db, invoice) {
  const o = db.orders.find((o) => o.id === invoice.po);
  if (!o) return ["Order unavailable"];
  const issues = [],
    net = payable(db, o);
  if (o.status !== "Received") issues.push("Receipt incomplete");
  if (net.hold) issues.push("Inspection or credit pending");
  if (invoice.supplier !== o.supplier) issues.push("Supplier differs");
  if (!invoice.lines || invoice.lines.length !== o.lines.length)
    issues.push("Verify invoice lines");
  else
    o.lines.forEach((line, index) => {
      const billed = invoice.lines[index];
      const label = "Line " + (index + 1) + " · ";
      if (billed.qty !== line.qty)
        issues.push(label + "ordered quantity differs");
      if (billed.qty !== line.received)
        issues.push(label + "received quantity differs");
      if (billed.price !== (o.fx ? line.vendorCents / 100 : line.price))
        issues.push(label + "unit price differs");
    });
  if (o.fx && invoice.vendorAmount !== vendorTotal(db, o, invoice.tax?.rate))
    issues.push("Supplier currency total differs");
  if (invoice.tax && invoice.tax.base !== Math.round(net.amount * 100))
    issues.push("Recalculate tax after credits");
  if (
    Math.round(invoice.amount * 100) !==
    Math.round(net.amount * 100) + (invoice.tax?.amount || 0)
  )
    issues.push("Net amount differs");
  return issues;
}
export function match(db, invoice) {
  return ["Matched", "Paid"].includes(invoiceStatus(db, invoice));
}
export function discountCents(i, date, base = Math.round(i.amount * 100)) {
  if (
    !i.discount ||
    !i.discountBy ||
    date > i.discountBy ||
    date < i.invoiceDate
  )
    return 0;
  return Number((BigInt(base) * BigInt(i.discount) + 5000n) / 10000n);
}
const cents = (n) => Math.round(n * 100);
// What an invoice asks for: ordered items plus shipping, tax and other charges.

export const delivered = (o) =>
  total({ lines: o.lines.map((l) => ({ ...l, qty: l.received })) });
export const billed = (db, o, except) =>
  db.invoices
    .filter((i) => i.po === o.id && i !== except)
    .reduce((s, i) => s + cents(i.amount), 0) / 100;
// Items are payable once received. Paid and earlier invoices use up the
// delivered value first. Invoices for extra charges alone need no receipt.
// New invoices are stored at the front of the list.
// Bills paid in Ledger for goods this receipt covers, which undoing it would leave paid
// but not received. What did arrive counts toward the oldest bill first, as in Ledger.
export function paidFor(order, receipt, bills) {
  const oldest = bills
    .filter((b) => b.status !== "Void" && b.status !== "Credited")
    .sort((a, b) => a.id.slice(3) - b.id.slice(3));
  const found = new Set();
  receipt.lines?.forEach((r, i) => {
    if (!r.qty) return;
    const left = order.lines[i].received - r.qty;
    let claimed = 0;
    for (const b of oldest)
      for (const l of b.lines)
        if (l.order === order.id && l.line === i + 1) {
          claimed += l.qty;
          if (b.paid && claimed > left + 0.0005) found.add(b);
        }
  });
  return [...found];
}
export function invoiceStatus(db, invoice) {
  if (invoice.status === "Paid") return "Paid";
  const o = db.orders.find((o) => o.id === invoice.po);
  if (invoice.lines) return invoiceIssues(db, invoice).length ? "On hold" : "Matched";
  if (!o || !committed(o) || payable(db, o).hold) return "On hold";
  if (!invoice.amount) return "Matched";
  const at = db.invoices.indexOf(invoice);
  const used = db.invoices.reduce(
    (s, i, n) =>
      i.po === o.id && i !== invoice && (i.status === "Paid" || n > at)
        ? s + cents(i.amount)
        : s,
    0,
  );
  const claimed = used + cents(invoice.amount);
  if (claimed <= cents(delivered(o)) - cents(payable(db, o).credit)) return "Matched";
  return open(o) && claimed <= cents(total(o))
    ? "Awaiting delivery"
    : "On hold";
}
