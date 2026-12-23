import { committed, open, day, vendorBase } from "./model.mjs";
import { shift } from "./desk/planning.mjs";
import { cents } from "./costing.mjs";
import { payableAction } from "./payables.mjs";

function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
function text(v, limit = 500) {
  check(
    typeof v === "string" && v.trim() && v.length <= limit,
    "Enter text up to " + limit + " characters.",
  );
  return v.trim();
}
function date(d) {
  check(
    typeof d === "string" && /^20\d\d-\d\d-\d\d$/.test(d) && shift(d, 0) === d,
    "Check dates.",
  );
  return d;
}
const rounded = (n) => Number(n.toFixed(3));
const stamp = (u) => ({ by: u.name, time: new Date().toISOString() });
const visible = (o) =>
  committed(o) || (o.status === "Cancelled" && o.portal?.released);
function channel(o) {
  return (o.portal ??= {
    released: true,
    messages: [],
    shipments: [],
    bills: [],
  });
}
function notify(o, body, from = "System", by = "Purchasing Manager") {
  const p = channel(o);
  p.messages.unshift({ from, by, body, time: new Date().toISOString() });
}
export function supplierView(db, supplier) {
  return {
    company: db.company,
    currency: db.currency,
    supplier,
    orders: db.orders
      .filter((o) => o.supplier === supplier && visible(o))
      .map((o) => {
        const i = db.invoices.find((i) => i.po === o.id);
        return {
          id: o.id,
          date: o.date,
          due: o.due,
          status: o.status,
          currency: o.fx?.currency || db.currency,
          portal: o.portal && {
            ack: o.portal.ack,
            shipments: o.portal.shipments,
            bills: o.portal.bills,
            messages: o.portal.messages,
          },
          lines: o.lines.map((l) => ({
            item: l.item,
            sku: l.sku,
            qty: l.qty,
            received: l.received,
            unit: l.unit,
            price: o.fx ? l.vendorCents / 100 : l.price,
          })),
          base: vendorBase(db, o),
          invoice: i
            ? {
                id: i.id,
                status: i.status,
                scheduled: i.status === "Paid" ? "" : i.scheduled,
              }
            : null,
        };
      }),
  };
}
export function supplierSummary(db) {
  return db.orders
    .filter((o) => committed(o) && (open(o) || o.portal?.bills.length))
    .map((o) => ({
      po: o.id,
      supplier: o.supplier,
      due: o.due,
      materials: o.lines.map((l) => l.sku).filter(Boolean),
      response: o.portal?.ack?.status || "Awaiting response",
      promised: o.portal?.ack?.date,
      shipments: (o.portal?.shipments || [])
        .filter((s) => s.status === "In transit")
        .map((s) => ({
          id: s.id,
          eta: s.eta,
          lines: s.remaining
            .map((qty, n) => ({ sku: o.lines[n].sku || o.lines[n].item, qty }))
            .filter((l) => l.qty),
        })),
      invoice:
        db.invoices.find((i) => i.po === o.id)?.status ||
        o.portal?.bills[0]?.status ||
        "",
    }));
}
export function reminders(db) {
  let count = 0;
  for (const o of db.orders.filter(open)) {
    if (!o.portal?.released) continue;
    const p = o.portal,
      due = p.ack?.status === "Confirmed" ? p.ack.date : o.due;
    const reason = !p.ack
      ? "Please acknowledge this order."
      : p.ack.status === "Confirmed" && due <= day(2)
        ? "Delivery due " + due + ". Please verify shipment details."
        : "";
    if (
      reason &&
      p.reminder !== day() &&
      p.messages[0]?.time?.slice(0, 10) !==
        new Date().toISOString().slice(0, 10)
    ) {
      notify(o, reason);
      p.reminder = day();
      count++;
    }
  }
  return count;
}
const billState = (i) => JSON.stringify([i.id, i.status, i.scheduled]);
export function priorBills(db, c) {
  if (
    [
      "invoice",
      "pay",
      "schedulePayment",
      "unschedule",
      "scheduleBatch",
      "settleRun",
      "reverse",
    ].includes(c.type)
  )
    return new Map(db.invoices.map((i) => [i.po, billState(i)]));
}
export function updateOrder(db, c, prior) {
  const o = db.orders.find((o) => o.id === c.id);
  if (c.type === "transition" && o) {
    if (o.status === "Issued")
      notify(o, "Order issued. Please confirm delivery by " + o.due + ".");
    if (o.status === "Cancelled" && o.portal) {
      for (const s of o.portal.shipments)
        if (s.status === "In transit") s.status = "Cancelled";
      for (const b of o.portal.bills)
        if (b.status === "Submitted") b.status = "Cancelled";
      notify(o, "Order cancelled. Do not ship.");
    }
  }
  if (c.type === "receive" && o) {
    const shipments = (o.portal?.shipments || [])
      .filter((s) => s.status === "In transit")
      .sort((a, b) => a.eta.localeCompare(b.eta));
    if (c.data.asn)
      check(
        shipments.some((s) => s.id === c.data.asn),
        "Choose an open shipment.",
      );
    const quantities = o.lines.map((l, n) => +c.data["q" + n]);
    for (const s of shipments) {
      if (c.data.asn && s.id !== c.data.asn) continue;
      s.remaining = s.remaining.map((left, n) => {
        const used = Math.min(left, quantities[n]);
        quantities[n] = rounded(quantities[n] - used);
        if (used)
          (s.receipts ??= []).push({
            id: db.receipts[0].id,
            line: n + 1,
            qty: used,
          });
        return rounded(left - used);
      });
      if (!s.remaining.some(Boolean)) s.status = "Received";
    }
    if (c.data.asn)
      check(!quantities.some(Boolean), "Receipt exceeds selected shipment.");
    notify(o, "Receipt " + db.receipts[0].id + " recorded · " + o.status + ".");
  }
  if (prior) {
    for (const i of db.invoices) {
      if (prior.get(i.po) === billState(i)) continue;
      const order = db.orders.find((a) => a.id === i.po);
      if (!order || !committed(order)) continue;
      notify(
        order,
        "Invoice " +
          i.id +
          " · " +
          (i.status === "Paid"
            ? "Paid"
            : i.scheduled
              ? "Payment scheduled " + i.scheduled
              : "Recorded for payment review") +
          ".",
      );
    }
  }
}
export const externalActions = [
  "acknowledge",
  "dispatch",
  "withdrawASN",
  "submitBill",
  "portalMessage",
];
export function portalAction(db, user, c) {
  const v = c.data || {},
    o = db.orders.find((o) => o.id === c.id);
  const external = user.role === "Supplier";
  check(
    o && visible(o) && (!external || o.supplier === user.supplier),
    "Order unavailable.",
    403,
  );
  check(
    external
      ? externalActions.includes(c.type)
      : ["portalMessage", "reviewAck", "reviewBill"].includes(c.type),
    "Access denied.",
    403,
  );
  const p = channel(o);
  const role = (name) =>
    check(user.role === "Admin" || user.role === name, "Access denied.", 403);
  switch (c.type) {
    case "portalMessage":
      if (!external) role("Buyer");
      notify(o, text(v.body), external ? "Supplier" : "Buyer", user.name);
      return o.id + " · Message posted";
    case "acknowledge": {
      check(open(o) && !p.ack, "Order already answered.");
      check(
        ["Confirmed", "Change requested", "Declined"].includes(v.status),
        "Select a response.",
      );
      const promised =
        v.status === "Confirmed"
          ? o.due
          : v.status === "Change requested"
            ? date(v.date)
            : "";
      check(
        v.status !== "Change requested" || promised >= day(),
        "Choose today or later.",
      );
      const reason = v.status === "Confirmed" ? "" : text(v.reason);
      p.ack = { status: v.status, date: promised, reason, ...stamp(user) };
      notify(
        o,
        [v.status, promised, reason].filter(Boolean).join(" · "),
        "Supplier",
        user.name,
      );
      return o.id + " · " + v.status;
    }
    case "reviewAck": {
      role("Buyer");
      check(
        open(o) && ["Change requested", "Declined"].includes(p.ack?.status),
        "No response awaiting review.",
      );
      if (v.accept === true) {
        check(
          p.ack.status === "Change requested" && p.ack.date >= day(),
          "Review the proposed date.",
        );
        p.ack.status = "Confirmed";
        p.ack.review = stamp(user);
        notify(o, "Delivery date accepted · " + p.ack.date, "Buyer", user.name);
      } else {
        notify(
          o,
          "Please respond again · " + text(v.reason),
          "Buyer",
          user.name,
        );
        delete p.ack;
      }
      return o.id + " · Response reviewed";
    }
    case "dispatch": {
      check(
        open(o) && p.ack?.status === "Confirmed",
        "Confirm the order first.",
      );
      const eta = date(v.eta),
        tracking = text(v.tracking, 120),
        carrier = text(v.carrier, 100);
      check(
        eta >= day() &&
          !p.shipments.some(
            (s) => s.tracking === tracking && s.status !== "Withdrawn",
          ),
        "Check arrival date and duplicate tracking numbers.",
      );
      const qty = o.lines.map((l, n) => {
        const q = Number(v["q" + n] || 0);
        const pending = p.shipments
          .filter((s) => s.status === "In transit")
          .reduce((a, s) => a + s.remaining[n], 0);
        check(
          q >= 0 &&
            Number.isFinite(q) &&
            rounded(q) === q &&
            (!l.sku || Number.isSafeInteger(q)) &&
            q <= rounded(l.qty - l.received - pending),
          "Check quantities against unshipped balances.",
        );
        return q;
      });
      check(qty.some(Boolean), "Enter a shipment quantity.");
      const id = "ASN-" + (p.shipments.length + 1);
      p.shipments.unshift({
        id,
        eta,
        tracking,
        carrier,
        qty,
        remaining: [...qty],
        status: "In transit",
        ...stamp(user),
      });
      notify(
        o,
        id + " · " + carrier + " · " + tracking + " · ETA " + eta,
        "Supplier",
        user.name,
      );
      return o.id + " · " + id + " submitted";
    }
    case "withdrawASN": {
      const s = p.shipments.find((s) => s.id === v.asn);
      check(
        open(o) && s?.status === "In transit" && !s.receipts,
        "Cannot withdraw a received shipment.",
      );
      s.status = "Withdrawn";
      notify(o, s.id + " withdrawn · " + text(v.reason), "Supplier", user.name);
      return o.id + " · Shipment withdrawn";
    }
    case "submitBill": {
      check(
        committed(o) &&
          !db.invoices.some((i) => i.po === o.id) &&
          p.bills[0]?.status !== "Submitted",
        "This order already has an invoice.",
      );
      const id = text(v.id, 120),
        invoiceDate = date(v.invoiceDate),
        due = date(v.due);
      check(invoiceDate <= day() && due >= invoiceDate, "Check invoice dates.");
      const lines = o.lines.map((l, n) => {
        const qty = Number(v["qty" + n]);
        check(
          qty > 0 && qty <= 1e10 && qty === rounded(qty),
          "Check billed quantity.",
        );
        return { qty, price: cents(v["price" + n]) / 100 };
      });
      p.bills.unshift({
        id,
        invoiceDate,
        due,
        lines,
        amount: cents(v.amount) / 100,
        tax: cents(v.tax || 0),
        status: "Submitted",
        ...stamp(user),
      });
      notify(
        o,
        "Invoice " + id + " submitted for review.",
        "Supplier",
        user.name,
      );
      return id + " submitted";
    }
    case "reviewBill": {
      role("Finance");
      const bill = p.bills[0];
      check(
        committed(o) && bill?.status === "Submitted",
        "No pending invoice.",
      );
      if (v.accept === true) {
        const { id, invoiceDate, due, amount, lines } = bill;
        const taxCode = v.taxCode || "None";
        const rate = db.taxCodes?.find((t) => t.code === taxCode)?.rate || 0;
        check(
          Number(
            (BigInt(vendorBase(db, o)) * BigInt(rate) + 5000n) / 10000n,
          ) === bill.tax,
          "Tax does not match the selected code.",
        );
        payableAction(db, user, {
          type: "invoice",
          data: {
            id,
            invoiceDate,
            due,
            amount,
            lines,
            taxCode,
            po: o.id,
            postingDate: v.postingDate,
          },
        });
        bill.status = "Accepted";
        notify(
          o,
          "Invoice " +
            id +
            " accepted for matching. Payment is subject to review.",
        );
      } else {
        bill.reason = text(v.reason);
        bill.status = "Returned";
        notify(o, "Invoice " + bill.id + " returned · " + bill.reason);
      }
      bill.review = stamp(user);
      return bill.id + " · " + bill.status;
    }
  }
}
