// The database, accounts and every change the app can make.
import { DatabaseSync } from "node:sqlite";
import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  address,
  carriers,
  createExchange,
  guess,
  joined,
} from "./carriers.mjs";
import { checks, resolvers } from "./checks.mjs";
import { createOutbox } from "./outbox.mjs";
import { createReader, isSku } from "./reader.mjs";
import {
  Problem,
  arrival,
  check,
  duplicateSerial,
  matches,
  orders,
  receiptLinks,
  progress,
} from "./receiving.mjs";
import {
  customerReturn,
  returnable,
  returned,
  vendorReturn,
} from "./returns.mjs";
import { carriage, checkPickup, sales, shipment, shippedOn } from "./shipping.mjs";
import { dailyBackup } from "./snapshot.mjs";

export const roles = [
  "Admin",
  "Receiver and shipper",
  "Receiver",
  "Shipper",
  "Viewer",
];
const lasts = 8 * 3600000;
const digest = (s) => createHash("sha256").update(s).digest("hex");
const derive = (password, salt) =>
  scryptSync(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 2 ** 26 });
function seal(password) {
  check(
    typeof password === "string" &&
      password.length >= 12 &&
      password.length <= 256,
    "Use 12 to 256 characters for the password.",
  );
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + derive(password, salt).toString("hex");
}
// Recovery codes are kept as a fingerprint, like sign-ins.
const codeDigest = (s) =>
  digest(String(s ?? "").toLowerCase().replace(/[^0-9a-f]/g, ""));
const nobody = seal(randomBytes(16).toString("hex"));
function matchesHash(password, stored) {
  const [salt, key] = stored.split(":");
  return (
    typeof password === "string" &&
    password.length <= 256 &&
    timingSafeEqual(derive(password, salt), Buffer.from(key, "hex"))
  );
}

// Track each desk address separately from the shipper's chosen destination.
// Keep just one digest on the local pack, outside the shared shipment lines.
function deskAddresses(s, signals) {
  return s.lines.map(({ demand_signal }) => {
    const sale = signals.get(demand_signal);
    check(
      sale?.kind === "sale" && sale.status === "confirmed",
      `Check sale ${demand_signal} in Production Demand Desk before pickup.`,
      409,
    );
    return sale.ship_to?.trim() || null;
  });
}

function checkDestination(s, signals) {
  const current = deskAddresses(s, signals);
  // For older packs the only address we can verify is the one on the shipment.
  check(
    s.deskAddressHash === undefined
      ? current.every((address) => address === s.ship_to)
      : digest(JSON.stringify(current)) === s.deskAddressHash,
    "The delivery address changed or can't be verified. Check the sale in Production Demand Desk, then cancel and repack this shipment.",
    409,
  );
}

export function createStore({ database, backups, root, site }) {
  if (database !== ":memory:")
    mkdirSync(dirname(database), { recursive: true });
  const sql = new DatabaseSync(database);
  sql.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=4000;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,login TEXT UNIQUE NOT NULL,role TEXT NOT NULL,hash TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS recovery(uid INTEGER PRIMARY KEY,code TEXT NOT NULL,made TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS arrival(n INTEGER PRIMARY KEY AUTOINCREMENT,key TEXT UNIQUE NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shipment(n INTEGER PRIMARY KEY AUTOINCREMENT,key TEXT UNIQUE NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS closed(key TEXT PRIMARY KEY,reason TEXT NOT NULL,name TEXT NOT NULL,at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS carrier(id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS change(id INTEGER PRIMARY KEY,uid INTEGER NOT NULL,name TEXT NOT NULL,event TEXT NOT NULL,at TEXT NOT NULL);`);
  const all = (s, ...p) => sql.prepare(s).all(...p);
  const get = (s, ...p) => sql.prepare(s).get(...p);
  const run = (s, ...p) => sql.prepare(s).run(...p);
  const outbox =
    site && createOutbox(sql, join(root, "outbox", "shipping"), site.site);
  const reader = (module) =>
    site && createReader(join(root, "outbox", module), site.site, module);
  const read = reader("purchasing");
  const readDesk = reader("desk");
  const readLedger = reader("ledger");
  const setup = !root
    ? "Set SHIPPING_DATA_ROOT to the folder Purchasing Manager uses, then restart."
    : !site
      ? "Add site.json to the shared folder, then restart. It names the site, currency and time zone."
      : null;
  let sharing = null;
  let backup = null;
  // One folder for each carrier's program, beside the database.
  const exchanges = Object.fromEntries(
    Object.keys(carriers).map((c) => [
      c,
      createExchange(
        join(database === ":memory:" ? "." : dirname(database), c),
      ),
    ]),
  );
  const carrying = {};

  const today = () =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: site?.time_zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  function transact(work) {
    sql.exec("BEGIN IMMEDIATE");
    try {
      const value = work();
      sql.exec("COMMIT");
      return value;
    } catch (e) {
      sql.exec("ROLLBACK");
      throw e;
    }
  }
  const log = (user, event) =>
    run(
      "INSERT INTO change(uid,name,event,at) VALUES(?,?,?,?)",
      user.id,
      user.name,
      event,
      new Date().toISOString(),
    );
  const listed = (table) =>
    all(`SELECT data FROM ${table} ORDER BY n DESC`).map((r) =>
      JSON.parse(r.data),
    );
  const arrivals = () => listed("arrival");
  const shipments = () => listed("shipment");
  const shared = () =>
    read?.() ?? {
      problems: [],
      vendor: new Map(),
      item: new Map(),
      purchase_order: new Map(),
      receipt: new Map(),
    };

  // The desk says what was sold, and Accounting says to whom.
  function demand() {
    const desk = readDesk?.() ?? { problems: [], demand_signal: new Map() };
    const ledger = readLedger?.() ?? { problems: [], customer: new Map() };
    return {
      problems: [...desk.problems, ...ledger.problems],
      signals: desk.demand_signal,
      deskReady: desk.demand_signal.size > 0 && desk.complete.has("demand_signal"),
      customers: ledger.customer,
    };
  }

  function currentSales() {
    const data = demand();
    check(
      data.deskReady,
      "Can't verify sales in Production Demand Desk. Check its export files and try again.",
      409,
    );
    return data;
  }

  // Only the fields other apps need. Notes and people's names stay here.
  function publishShipment(user, s) {
    outbox?.stage(
      "shipment",
      [
        {
          id: s.id,
          status: s.status,
          kind: s.kind,
          customer: s.customer,
          vendor: s.vendor,
          ...(s.arrival && { arrival: s.arrival }),
          ship_to: s.ship_to,
          shipped_date: s.shipped_date,
          carrier: s.carrier,
          tracking: s.tracking,
          lines: s.lines,
        },
      ],
      "u-" + user.id,
    );
  }
  function publish(user, list) {
    outbox?.stage(
      "arrival",
      list.map((a) => ({
        id: a.id,
        status: a.status,
        kind: a.kind,
        purchase_order: a.purchase_order,
        shipment: a.shipment,
        arrived_date: a.arrived_date,
        carrier: a.carrier,
        tracking: a.tracking,
        lines: a.lines,
      })),
      "u-" + user.id,
    );
  }
  // A problem in the folder never blocks work. The next try catches up.
  function share() {
    if (!outbox) return;
    try {
      outbox.flush();
      sharing = null;
    } catch (e) {
      if (sharing !== e.message) console.error("Sharing failed: " + e.message);
      sharing = e.message;
    }
  }
  const inUse = (c) => !!get("SELECT id FROM carrier WHERE id=?", c);
  // Waiting for a label, or able to be printed again until it leaves.
  const forLabel = (c) =>
    shipments().filter(
      (s) =>
        s.label?.carrier === c &&
        (s.status === "packed" || (s.status === "shipped" && !s.tracking)),
    );
  // Copies tracking numbers from the carriers' programs. A number someone typed is kept.
  function collect(c, found) {
    for (const s of shipments()) {
      if (s.label?.carrier !== c || s.status === "cancelled") continue;
      const labels = [...(found.get(s.id) ?? [])].filter(
        ([n]) => !s.label.earlier.includes(n),
      );
      if (!labels.length || s.tracking !== s.label.tracking) continue;
      const tracking = joined(
        labels.filter(([, used]) => used).map(([n]) => n),
      );
      if (tracking === s.tracking) continue;
      s.tracking = s.label.tracking = tracking;
      ship(s, look("shipment", s.id).n);
      const by = { id: s.label.uid, name: carriers[c].program };
      publishShipment(by, s);
      log(
        by,
        tracking ? `Label for ${s.id}: ${tracking}` : `Voided label of ${s.id}`,
      );
    }
  }
  // A file held open by the other program is tried again a few seconds later.
  function exchange() {
    for (const [c, files] of Object.entries(exchanges)) {
      if (!inUse(c)) continue;
      try {
        files.write(forLabel(c));
        if (files.changed()) {
          const { found, done } = files.read();
          transact(() => collect(c, found));
          done();
          files.write(forLabel(c));
        }
        carrying[c] = null;
      } catch (e) {
        if (carrying[c] !== e.message)
          console.error(`${carriers[c].program}: ${e.message}`);
        carrying[c] = e.message;
      }
    }
  }
  function saveBackup() {
    if (database === ":memory:") return;
    try {
      backup = dailyBackup(database, backups, today());
    } catch (e) {
      if (!backup?.error) console.error("Backup failed: " + e.message);
      backup = { error: e.message };
    }
  }

  const receiver = (user) =>
    check(
      ["Admin", "Receiver and shipper", "Receiver"].includes(user.role),
      "Only a Receiver or Admin can do this.",
      403,
    );
  const shipper = (user) =>
    check(
      ["Admin", "Receiver and shipper", "Shipper"].includes(user.role),
      "Only a Shipper or Admin can do this.",
      403,
    );
  const admin = (user) =>
    check(user.role === "Admin", "Only an Admin can do this.", 403);
  const look = (table, id) => {
    const row = get(
      `SELECT n,data FROM ${table} WHERE json_extract(data,'$.id')=?`,
      String(id),
    );
    check(row, `That ${table} no longer exists.`, 404);
    return { n: row.n, a: JSON.parse(row.data) };
  };
  const find = (id) => look("arrival", id);
  const ship = (s, n) =>
    run("UPDATE shipment SET data=? WHERE n=?", JSON.stringify(s), n);
  const because = (v) => {
    const reason = String(v.reason ?? "").trim();
    check(
      reason && reason.length <= 250,
      "Give a reason, up to 250 characters.",
    );
    return reason;
  };
  const store = (n, a) =>
    run("UPDATE arrival SET data=? WHERE n=?", JSON.stringify(a), n);
  function addUser(v, role) {
    const name = String(v.name ?? "").trim();
    const login = String(v.login ?? "")
      .trim()
      .toLowerCase();
    check(
      name && name.length <= 80 && /^[a-z0-9._@+-]{2,100}$/.test(login),
      "Enter a name, and a login of letters, numbers or . _ @ + -",
    );
    check(roles.includes(role), "Choose a role.");
    check(
      !get("SELECT id FROM users WHERE login=?", login),
      "That login is already used.",
    );
    const id = run(
      "INSERT INTO users(name,login,role,hash) VALUES(?,?,?,?)",
      name,
      login,
      role,
      seal(v.password),
    ).lastInsertRowid;
    return { id: Number(id), name, login, role };
  }

  // Saves a new arrival or shipment under the next number. A second press or a resend
  // returns the one already saved.
  function create(table, prefix, key, build) {
    check(!setup, setup);
    check(
      typeof key === "string" && /^[\w-]{8,64}$/.test(key),
      "Reload the page and try again.",
    );
    const saved = get(`SELECT data FROM ${table} WHERE key=?`, key);
    if (saved) return { id: JSON.parse(saved.data).id };
    const made = build();
    const n = Number(
      run(`INSERT INTO ${table}(key,data) VALUES(?,'{}')`, key).lastInsertRowid,
    );
    const id = prefix + String(n).padStart(4, "0");
    made.save(n, { id, ...made.data, at: new Date().toISOString() });
    return { id };
  }
  function discrepancies(list, out, from, desk, links, date) {
    const closed = new Map(all("SELECT * FROM closed").map((c) => [c.key, c]));
    const { found, notes } = checks({
      arrivals: list,
      links: from.complete?.has("receipt") && from.receipt.size ? links : null,
      shipments: out,
      signals: desk.deskReady ? desk.signals : null,
      today: date,
    });
    const items = found.map((c) => {
      const { reason, name } = closed.get(c.key) ?? {};
      return { ...c, closed: reason ? { reason, name } : null };
    });
    return { checks: items, checkNotes: notes };
  }

  // Check both new returns and packs saved before the arrival checks existed.
  function checkReturn(s, date) {
    if (s.kind !== "vendor_return") return;
    const { a } = find(s.arrival);
    check(
      a.kind === "purchase" && a.status === "recorded",
      "Check the original purchase arrival before returning these goods.",
      409,
    );
    check(
      !date || date >= a.arrived_date,
      "Goods can't go back to the vendor before they arrived on " + a.arrived_date + ".",
    );
    const items = new Set(s.lines.map((l) => l.item));
    const repeated = duplicateSerial(a.lines.filter((l) => items.has(l.item)));
    check(
      repeated === null,
      "Check repeated serial " + repeated + " on " + a.id + " before returning this item.",
      409,
    );
  }

  // Saves goods that leave now, or are packed and waiting.
  function outgoing(user, v, build) {
    shipper(user);
    check(typeof v.sent === "boolean", "Choose packed or shipped.");
    return create("shipment", "SH-", v.key, () => {
      const data = build();
      data.status = v.sent ? "shipped" : "packed";
      if (v.sent) data.shipped_date = shippedOn(v.date, today());
      checkReturn(data, data.shipped_date);
      data.by = user.name;
      return {
        data,
        save(n, full) {
          ship(full, n);
          publishShipment(user, full);
          log(user, `${v.sent ? "Shipped" : "Packed"} ${full.id}`);
        },
      };
    });
  }

  // Check the same reservation before handing off the address and at pickup.
  function checkPacked(s, date) {
    check(
      s.lines.every((l) => isSku(l.item)),
      "A packed line has no valid item ID. Check the shipment before pickup.",
      409,
    );
    if (s.kind === "sale") {
      const { signals } = currentSales();
      checkPickup(s, signals, shipments(), arrivals());
      checkDestination(s, signals);
    } else checkReturn(s, date);
  }

  const actions = {
    arrival(user, v) {
      receiver(user);
      return create("arrival", "AV-", v.key, () => {
        const list = arrivals();
        const order = orders(shared(), list).find((o) => o.id === v.order);
        const a = arrival(v, order, today(), list);
        return {
          data: {
            status: "recorded",
            ...a,
            vendor: order.vendor,
            names: a.lines.map(
              (l) => order.lines.find((x) => x.line === l.po_line).name,
            ),
            by: user.name,
            receipt: null,
          },
          save(n, full) {
            store(n, full);
            publish(user, [full]);
            log(user, `Recorded ${full.id} for ${order.id}`);
          },
        };
      });
    },
    // Goods a customer sent back. The desk decides about stock and what is still owed.
    customerReturn(user, v) {
      receiver(user);
      return create("arrival", "AV-", v.key, () => {
        const { a: s } = look("shipment", v.shipment);
        const a = customerReturn(v, s, today(), arrivals());
        return {
          data: {
            status: "recorded",
            ...a,
            vendor: null,
            name: s.name,
            names: a.lines.map((l) => l.description),
            by: user.name,
            receipt: null,
          },
          save(n, full) {
            store(n, full);
            publish(user, [full]);
            log(user, `Recorded ${full.id}, returned from ${s.id}`);
          },
        };
      });
    },
    cancel(user, v) {
      receiver(user);
      const { n, a } = find(v.id);
      check(
        a.status !== "cancelled",
        "This arrival is already cancelled.",
        409,
      );
      check(
        !shipments().some(
          (s) => s.arrival === a.id && s.status !== "cancelled",
        ),
        "Goods from this arrival went back to the vendor. Cancel that shipment first.",
        409,
      );
      if (a.kind === "purchase") {
        const from = shared();
        check(
          from.complete?.has("receipt"),
          "Check the receipt files in Purchasing Manager before cancelling.",
          409,
        );
        check(
          !receiptLinks([a], from.receipt).has(a.id),
          "This arrival is posted. Undo its receipt in Purchasing Manager first.",
          409,
        );
      }
      const reason = because(v);
      Object.assign(a, { status: "cancelled", reason, receipt: null });
      store(n, a);
      publish(user, [a]);
      log(user, `Cancelled ${a.id}: ${reason}`);
    },
    // Matches an arrival to its receipt, or removes the match when receipt is null.
    match(user, v) {
      receiver(user);
      const { n, a } = find(v.id);
      check(a.status === "recorded", "This arrival is cancelled.", 409);
      check(a.kind === "purchase", "A customer return has no receipt.", 409);
      const from = shared();
      check(
        from.complete?.has("receipt"),
        "Check the receipt files in Purchasing Manager and try again.",
        409,
      );
      if (v.receipt !== null) {
        check(
          !receiptLinks([a], from.receipt).has(a.id) &&
            matches(a, from.receipt, arrivals()).some((r) => r.id === v.receipt),
          "That receipt can't be matched. Reload to see the latest receipts.",
          409,
        );
      } else {
        const receipt = from.receipt.get(a.receipt);
        check(
          receipt?.status === "posted" && !receipt.arrival,
          "Only a manual match can be removed here. Check the receipt in Purchasing Manager.",
          409,
        );
      }
      a.receipt = v.receipt;
      store(n, a);
      log(
        user,
        v.receipt
          ? `Matched ${a.id} to ${v.receipt}`
          : `Removed the receipt from ${a.id}`,
      );
    },
    shipment(user, v) {
      return outgoing(user, v, () => {
        const { signals, customers } = currentSales();
        const sale = sales(signals, customers, shipments(), arrivals()).find(
          (g) => g.id === v.sale,
        );
        const s = shipment(v, sale, customers);
        if (!v.sent)
          s.deskAddressHash = digest(JSON.stringify(deskAddresses(s, signals)));
        return {
          ...s,
          name: customers.get(s.customer)?.name ?? s.customer,
          reference: sale.reference,
        };
      });
    },
    vendorReturn(user, v) {
      return outgoing(user, v, () => {
        const { a } = find(v.arrival);
        const order = shared().purchase_order.get(a.purchase_order);
        return {
          ...vendorReturn(v, a, order, shipments()),
          name: a.vendor,
          reference: a.purchase_order,
        };
      });
    },
    send(user, v) {
      shipper(user);
      const { n, a: s } = look("shipment", v.id);
      check(s.status === "packed", "This shipment is no longer waiting.", 409);
      const date = shippedOn(v.date, today());
      checkPacked(s, date);
      check(
        (v.previousCarrier === undefined || v.previousCarrier === s.carrier) &&
          (v.previousTracking == null || v.previousTracking === s.tracking),
        "The carrier or tracking number changed. Reload and check the label before pickup.",
        409,
      );
      const details = carriage(v);
      if (s.label) {
        const carrier = carriers[s.label.carrier].name;
        check(
          !details.carrier || details.carrier === carrier,
          "Withdraw the existing label before changing carriers.",
          409,
        );
        // A label may have been printed while this form was open.
        details.carrier = carrier;
        details.tracking ??= s.tracking;
      }
      Object.assign(s, {
        status: "shipped",
        shipped_date: date,
        ...details,
      });
      ship(s, n);
      publishShipment(user, s);
      log(user, `Shipped ${s.id}`);
    },
    // Hands a packed shipment to a carrier's program, or takes it back when carrier is null.
    label(user, v) {
      shipper(user);
      const { n, a: s } = look("shipment", v.id);
      check(s.status === "packed", "This shipment is no longer waiting.", 409);
      if (v.carrier === null) {
        // Keep manually typed numbers when withdrawing the carrier's label.
        const imported = s.label?.tracking && s.tracking === s.label.tracking;
        if (imported) s.tracking = null;
        delete s.label;
        ship(s, n);
        if (imported) publishShipment(user, s);
        return log(user, `Took ${s.id} back from the carrier's program`);
      }
      check(
        !s.label || s.label.carrier === v.carrier,
        "Withdraw the existing label before changing carriers.",
        409,
      );
      check(
        typeof v.carrier === "string" &&
          Object.hasOwn(carriers, v.carrier) && inUse(v.carrier),
        "Turn that carrier on under Settings first.",
        409,
      );
      checkPacked(s);
      const { name, program } = carriers[v.carrier];
      const to = address(v);
      if (s.label?.carrier !== v.carrier) {
        // Numbers already in the file belong to an older shipment with this number, from
        // before a backup was restored, or to a label made before this.
        let earlier;
        try {
          earlier = [
            ...(exchanges[v.carrier].read().found.get(s.id)?.keys() ?? []),
          ];
        } catch (e) {
          check(false, `Can't read the files of ${program}: ${e.message}`, 409);
        }
        // Only a number imported for this label can be replaced by later rows.
        s.label = { carrier: v.carrier, tracking: null, earlier };
      }
      Object.assign(s.label, { to, uid: user.id });
      s.carrier = name;
      ship(s, n);
      publishShipment(user, s);
      log(user, `Sent ${s.id} to ${program}`);
    },
    carriers(user, v) {
      admin(user);
      check(!setup, setup);
      for (const [c, { program }] of Object.entries(carriers)) {
        check(typeof v[c] === "boolean", "Choose on or off.");
        if (v[c] === inUse(c)) continue;
        try {
          // Turning it off also clears the addresses out of its folder.
          exchanges[c].write(v[c] ? forLabel(c) : []);
        } catch (e) {
          check(
            false,
            `Can't write the files of ${program}: ${e.message}`,
            409,
          );
        }
        run(
          v[c]
            ? "INSERT INTO carrier VALUES(?)"
            : "DELETE FROM carrier WHERE id=?",
          c,
        );
        log(user, `Turned ${v[c] ? "on" : "off"} ${program}`);
      }
    },
    delivered(user, v) {
      shipper(user);
      const { n, a: s } = look("shipment", v.id);
      check(
        s.status === "shipped",
        "Only a shipped one can be delivered.",
        409,
      );
      s.status = "delivered";
      ship(s, n);
      publishShipment(user, s);
      log(user, `${s.id} was delivered`);
    },
    // Also corrects one marked shipped by mistake. The desk puts its units back.
    unship(user, v) {
      shipper(user);
      const { n, a: s } = look("shipment", v.id);
      check(
        ["packed", "shipped"].includes(s.status),
        "This shipment was delivered or is already cancelled.",
        409,
      );
      check(
        !arrivals().some((a) => a.shipment === s.id && a.status === "recorded"),
        "Goods from this shipment came back. Cancel that return first.",
        409,
      );
      Object.assign(s, { status: "cancelled", reason: because(v) });
      ship(s, n);
      publishShipment(user, s);
      log(user, `Cancelled ${s.id}: ${s.reason}`);
    },
    // Closes a check that a person has looked into and that will not agree by itself.
    close(user, v) {
      const list = arrivals();
      const from = shared();
      const current = discrepancies(
        list, shipments(), from, demand(), receiptLinks(list, from.receipt), today(),
      );
      const c = current.checks.find((c) => c.key === v.key && !c.closed);
      check(c, "That check has changed or is already closed.", 409);
      ({ receiver, shipper })[resolvers[c.code]](user);
      const reason = because(v);
      run(
        "INSERT INTO closed VALUES(?,?,?,?)",
        c.key,
        reason,
        user.name,
        new Date().toISOString(),
      );
      log(user, `Closed the check on ${c.id}: ${reason}`);
    },
    person(user, v) {
      admin(user);
      const added = addUser(v, v.role);
      log(user, `Added ${added.login} as ${added.role}`);
    },
    account(user, v) {
      admin(user);
      const other = get("SELECT id,login FROM users WHERE id=?", Number(v.id));
      check(other && other.id !== user.id, "Choose another person.");
      check(
        roles.includes(v.role) && typeof v.active === "boolean",
        "Choose a role.",
      );
      run(
        "UPDATE users SET role=?,active=? WHERE id=?",
        v.role,
        +v.active,
        other.id,
      );
      if (v.password)
        run("UPDATE users SET hash=? WHERE id=?", seal(v.password), other.id);
      run("DELETE FROM sessions WHERE uid=?", other.id);
      if (v.password || !v.active)
        run("DELETE FROM recovery WHERE uid=?", other.id);
      log(
        user,
        `${other.login} is ${v.active ? "active" : "turned off"} as ${v.role}${v.password ? ", with a new password" : ""}`,
      );
    },
    password(user, v, token) {
      check(
        matchesHash(
          v.current,
          get("SELECT hash FROM users WHERE id=?", user.id).hash,
        ),
        "The current password is not right.",
      );
      run("UPDATE users SET hash=? WHERE id=?", seal(v.password), user.id);
      run(
        "DELETE FROM sessions WHERE uid=? AND token<>?",
        user.id,
        digest(token),
      );
      log(user, "Changed their password");
    },
    // The way back in for an Admin who forgets the password. It takes the password to
    // make one, so a screen left open is not enough. A new code replaces the last one.
    recovery(user, v) {
      admin(user);
      check(
        matchesHash(
          v.current,
          get("SELECT hash FROM users WHERE id=?", user.id).hash,
        ),
        "The password is not right.",
      );
      const code = randomBytes(10).toString("hex");
      run(
        "INSERT OR REPLACE INTO recovery VALUES(?,?,?)",
        user.id,
        codeDigest(code),
        new Date().toISOString(),
      );
      log(user, "Made a recovery code");
      return { code: code.match(/.{4}/g).join("-") };
    },
  };

  function state(user) {
    const from = shared();
    const list = arrivals();
    const out = shipments();
    const desk = demand();
    const { problems, signals, customers, deskReady } = desk;
    const date = today();
    const receiptsReady = from.complete?.has("receipt") ?? false;
    const links = receiptLinks(list, from.receipt);
    return {
      user,
      setup,
      site: site?.name ?? null,
      today: date,
      roles,
      problems: from.problems,
      // Shown only with outgoing goods, because receiving works without these files.
      shipping: {
        problems,
        deskReady,
        sales: sales(signals, customers, out, list),
        customers: [...customers.values()]
          .filter((c) => c.status === "active")
          .map(({ id, name, address }) => ({ id, name, address }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        carriers: Object.entries(carriers)
          .filter(([c]) => inUse(c))
          .map(([id, c]) => ({ id, ...c, problem: carrying[id] ?? null })),
        shipments: out.map(({ deskAddressHash, ...s }) => ({
          ...s,
          ...(s.status === "packed" && { address: s.label?.to ?? guess(s) }),
          counted: s.lines.every((l) =>
            signals.get(l.demand_signal)?.shipments?.includes(s.id),
          ),
          lines: s.lines.map((l) => ({
            ...l,
            returned: s.kind === "sale" ? returned(s, l, list) : 0,
          })),
        })),
      },
      sharing,
      ...discrepancies(list, out, from, desk, links, date),
      orders: orders(from, list, links),
      receiptsReady,
      arrivals: list.map((a) => {
        const linked = links.get(a.id) ?? [];
        const status = progress(a, links);
        if (a.kind === "customer_return")
          return {
            ...a,
            progress:
              status === "waiting" &&
              a.lines.every((l) =>
                signals.get(l.demand_signal)?.returns?.includes(a.id),
              )
                ? "counted"
                : status,
            receipt: null,
            matches: [],
            returnable: [],
          };
        return {
          ...a,
          returnable: returnable(a, out),
          progress: status,
          receipt: linked[0]?.id ?? null,
          manualReceipt: linked.find((r) => !r.arrival)?.id ?? null,
          matches:
            receiptsReady && status === "waiting"
              ? matches(a, from.receipt, list)
              : [],
        };
      }),
      ...(user.role === "Admin" && {
        backup,
        recovery:
          get("SELECT made FROM recovery WHERE uid=?", user.id)?.made ?? null,
        carriers: Object.entries(carriers).map(([id, c]) => ({
          id,
          ...c,
          on: inUse(id),
          folder: exchanges[id].folder,
        })),
        people: all(
          "SELECT id,name,login,role,active FROM users ORDER BY name",
        ),
        changes: all(
          "SELECT name,event,at FROM change ORDER BY id DESC LIMIT 200",
        ),
      }),
    };
  }

  const tries = new Map();
  function open(user) {
    const token = randomBytes(32).toString("hex");
    run("DELETE FROM sessions WHERE expires<=?", Date.now());
    run(
      "INSERT INTO sessions VALUES(?,?,?)",
      digest(token),
      user.id,
      Date.now() + lasts,
    );
    return token;
  }
  function knock(v) {
    const login = String(v.login ?? "")
      .trim()
      .toLowerCase();
    const row = get("SELECT * FROM users WHERE login=? AND active=1", login);
    // Unknown logins share one counter, so guessing names is limited too.
    const who = row?.id ?? 0;
    const recent = (tries.get(who) ?? []).filter((t) => t > Date.now() - 60000);
    check(recent.length < 8, "Too many tries. Wait a minute.", 429);
    tries.set(who, [...recent, Date.now()]);
    return { row, who };
  }
  function signIn(v) {
    const { row, who } = knock(v);
    const right = matchesHash(v.password, row?.hash ?? nobody);
    check(row && right, "The login or password is not right.", 401);
    tries.delete(who);
    return open(row);
  }
  // A code works once, and ends every session the account had.
  function recover(v) {
    const { row, who } = knock(v);
    const hash = seal(v.password);
    const kept = row && get("SELECT code FROM recovery WHERE uid=?", row.id);
    check(
      row?.role === "Admin" && kept?.code === codeDigest(v.code),
      "Check the login and recovery code. A code works once.",
      401,
    );
    tries.delete(who);
    return transact(() => {
      run("UPDATE users SET hash=? WHERE id=?", hash, row.id);
      run("DELETE FROM recovery WHERE uid=?", row.id);
      run("DELETE FROM sessions WHERE uid=?", row.id);
      log(row, "Signed in with a recovery code and chose a new password");
      return open(row);
    });
  }

  exchange();
  share();
  saveBackup();
  function refreshCarriers() {
    if (
      Object.keys(exchanges).some(
        (c) => inUse(c) && (carrying[c] || exchanges[c].changed()),
      )
    ) {
      exchange();
      share();
    }
  }
  const watch = setInterval(refreshCarriers, 3000);
  watch.unref();
  const timer = setInterval(() => {
    share();
    saveBackup();
  }, 60000);
  timer.unref();

  return {
    empty: () => !get("SELECT id FROM users"),
    first: (v) =>
      transact(() => {
        check(
          !get("SELECT id FROM users"),
          "The first account already exists.",
          409,
        );
        const user = addUser(v, "Admin");
        log(user, "Created the first account");
        return open(user);
      }),
    signIn,
    recover,
    signOut: (token) =>
      run("DELETE FROM sessions WHERE token=?", digest(token)),
    who: (token) =>
      get(
        "SELECT u.id,u.name,u.login,u.role FROM users u JOIN sessions s ON s.uid=u.id WHERE s.token=? AND s.expires>? AND u.active=1",
        digest(token),
        Date.now(),
      ),
    act(user, type, v, token) {
      if (!Object.hasOwn(actions, type)) throw new Problem("Not found.", 404);
      // Import a recent void or reprint before comparing the pickup form.
      if (type === "send") refreshCarriers();
      const result = transact(() => actions[type](user, v, token));
      exchange();
      share();
      return result ?? {};
    },
    state,
    close() {
      clearInterval(timer);
      clearInterval(watch);
      sql.close();
    },
  };
}
