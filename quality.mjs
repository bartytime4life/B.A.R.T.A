import { day } from "./model.mjs";
import { stock, receiveUnits, move, bin } from "./inventory.mjs";
import { traceRef } from "./trace.mjs";

function requireValid(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
function text(value) {
  requireValid(
    typeof value === "string" && value.trim() && value.length <= 500,
    "Enter a reference or findings up to 500 characters.",
  );
  return value.trim();
}
const stamp = (user) => ({
  by: user.name,
  uid: user.id,
  time: new Date().toISOString(),
});

// One protected quarantine bin per warehouse, even if a user already named a bin QC.
function quarantine(db, path) {
  requireValid(!bin(db, path).quality, "Choose a normal destination bin.");
  const site = db.warehouses.find((w) => w.code === path.split("/")[0]);
  let hold = site.bins.find((b) => b.quality);
  if (!hold) {
    let code = "QC",
      i = 1;
    while (site.bins.some((b) => b.code === code)) code = "QC-" + i++;
    hold = { code, available: false, quality: true };
    site.bins.push(hold);
  }
  return site.code + "/" + hold.code;
}

export function receiveGoods(
  db,
  x,
  qty,
  destination,
  details,
  user,
  source,
  reason,
) {
  const inspect = x.inspection || details.inspect;
  const path = inspect ? quarantine(db, destination) : destination;
  const before = db.movements.length;
  receiveUnits(
    db,
    x,
    qty,
    path,
    details,
    user,
    { ...source, quality: !!inspect },
    reason,
  );
  if (!inspect) return;
  db.quality ??= [];
  // Receipt movements split serials into individually identifiable inspection units.
  for (const m of db.movements.slice(0, db.movements.length - before)) {
    const id = "QC-" + ++db.seq;
    m.inspection = id;
    db.quality.unshift({
      id,
      sku: x.id,
      po: source.po,
      supplier: source.supplier,
      receipt: source.receipt,
      path,
      destination,
      qty: m.delta,
      unit: x.unit,
      unitCents: source.unitCents,
      vendorCents: source.vendorCents,
      trace: m.trace,
      lot: m.lot,
      serial: m.serial,
      received: stamp(user),
      status: "Pending inspection",
    });
  }
}

export function qualityAction(db, user, c) {
  const q = db.quality?.find((q) => q.id === c.id),
    v = c.data || {};
  requireValid(q, "Inspection unavailable", 409);
  const allow = (...roles) =>
    requireValid(
      user.role === "Admin" || roles.includes(user.role),
      "Your role cannot perform this action.",
      403,
    );
  const expect = (status) =>
    requireValid(
      q.status === status,
      "This inspection has already advanced.",
      409,
    );
  const x = stock(db, q.sku),
    batch = q.trace && x.lots.find((l) => l.id === q.trace);
  const changeStock = (n, release) => {
    requireValid(
      !q.trace || batch?.bins[q.path] >= n,
      "Check the quarantine trace quantity.",
    );
    const details = {
      quality: true,
      transfer: release,
      inspection: q.id,
      ...(batch ? traceRef(batch) : {}),
    };
    move(
      db,
      x,
      -n,
      release ? "Inspection release" : "Return to vendor",
      user.name,
      release ? q.id : q.rtv,
      q.path,
      details,
    );
    if (batch) batch.bins[q.path] -= n;
    if (release) {
      move(
        db,
        x,
        n,
        "Inspection accepted",
        user.name,
        q.id,
        q.destination,
        details,
      );
      if (batch)
        batch.bins[q.destination] = (batch.bins[q.destination] || 0) + n;
    }
  };
  switch (c.type) {
    case "inspect": {
      allow("Quality");
      expect("Pending inspection");
      requireValid(
        Number.isSafeInteger(v.accepted) &&
          v.accepted >= 0 &&
          v.accepted <= q.qty,
        "Check the accepted quantity.",
      );
      const findings = text(v.findings);
      if (v.accepted) changeStock(v.accepted, true);
      q.inspected = { ...stamp(user), findings };
      q.accepted = v.accepted;
      q.rejected = q.qty - v.accepted;
      q.status = q.rejected ? "Rejected" : "Accepted";
      if (q.rejected) {
        q.rtv = "RTV-" + ++db.seq;
        q.scar = { id: "SCAR-" + ++db.seq, due: day(14), status: "Open" };
      }
      return q.id + " · Accepted " + q.accepted + " · Rejected " + q.rejected;
    }
    case "authorizeReturn":
      allow("Buyer");
      expect("Rejected");
      q.authorization = { ...stamp(user), reference: text(v.reference) };
      q.status = "Return authorized";
      break;
    case "shipReturn": {
      allow("Receiver");
      expect("Return authorized");
      const reference = text(v.reference);
      changeStock(q.rejected, false);
      q.shipment = { ...stamp(user), reference };
      q.status = "Awaiting credit";
      break;
    }
    case "vendorCredit":
      allow("Finance");
      expect("Awaiting credit");
      q.credit = {
        ...stamp(user),
        reference: text(v.reference),
        cents: q.unitCents * q.rejected,
      };
      q.status = "Credited";
      break;
    case "supplierResponse":
      allow("Buyer", "Quality");
      requireValid(
        q.scar?.status === "Open",
        "No open corrective action.",
        409,
      );
      q.scar.response = {
        ...stamp(user),
        cause: text(v.cause),
        action: text(v.action),
      };
      q.scar.status = "Verify";
      return q.scar.id + " · Supplier response recorded";
    case "verifyResponse":
      allow("Quality");
      requireValid(
        q.scar?.status === "Verify",
        "No response awaiting verification.",
        409,
      );
      q.scar.verification = { ...stamp(user), evidence: text(v.evidence) };
      q.scar.status = "Closed";
      return q.scar.id + " · Corrective action verified";
    default:
      requireValid(false, "Unknown quality action.");
  }
  return q.rtv + " · " + q.status + " · " + q.sku + " × " + q.rejected;
}
