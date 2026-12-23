import { DatabaseSync } from "node:sqlite";
import { day } from "./model.mjs";
import { calculate } from "./desk/planning.mjs";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import {
  apply,
  check,
  initial,
  reconcile,
  replenish,
  requireRole,
  roles,
} from "./workflow.mjs";
import { dailyBackup, database, outboxPlace } from "./snapshot.mjs";
import { createOutbox, numberSuppliers } from "./outbox.mjs";
import { requestNeeds, watchNeeds } from "./needs.mjs";
import { checkArrival, watchArrivals } from "./arrivals.mjs";
import { settleReturn, watchReturns } from "./returns.mjs";
import { checkBills, watchBills } from "./bills.mjs";
import { addresses, siblings } from "./apps.mjs";
const sql = new DatabaseSync(database);
sql.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=4000;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,login TEXT UNIQUE NOT NULL,role TEXT NOT NULL,hash TEXT NOT NULL,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,uid INTEGER,actor TEXT,event TEXT,stamp TEXT);`);
const get = (s, ...p) => sql.prepare(s).get(...p),
  run = (s, ...p) => sql.prepare(s).run(...p);
const digest = (s) => createHash("sha256").update(s).digest("hex");
const derive = (pw, salt) =>
  scryptSync(pw, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
function hash(pw) {
  check(
    typeof pw === "string" && pw.length >= 12 && pw.length <= 256,
    "Use 12–256 characters for the password.",
  );
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + derive(pw, salt).toString("hex");
}
function verify(pw, stored) {
  const [salt, key] = stored.split(":");
  return (
    typeof pw === "string" &&
    pw.length <= 256 &&
    timingSafeEqual(derive(pw, salt), Buffer.from(key, "hex"))
  );
}
const fields = "id,name,login,role,active";
const byId = (id) => get("SELECT " + fields + " FROM users WHERE id=?", id);
function addUser(v, role) {
  const login = String(v.login || "")
      .trim()
      .toLowerCase(),
    name = String(v.name || "").trim();
  check(
    /^[a-z0-9._@+-]{2,100}$/.test(login) &&
      name &&
      name.length <= 80 &&
      roles.includes(role),
    "Enter a display name, login and role.",
  );
  check(
    !get("SELECT id FROM users WHERE login=?", login),
    "Login already exists",
  );
  return byId(
    run(
      "INSERT INTO users(name,login,role,hash) VALUES(?,?,?,?)",
      name,
      login,
      role,
      hash(v.password),
    ).lastInsertRowid,
  );
}
function transact(fn) {
  sql.exec("BEGIN IMMEDIATE");
  try {
    const value = fn();
    sql.exec("COMMIT");
    return value;
  } catch (e) {
    sql.exec("ROLLBACK");
    throw e;
  }
}
function audit(u, event) {
  run(
    "INSERT INTO audit(uid,actor,event,stamp) VALUES(?,?,?,?)",
    u.id,
    u.name + " (" + u.login + ")",
    event,
    new Date().toISOString(),
  );
}
function session(res, user, secure) {
  const secret = randomBytes(32).toString("hex");
  run("DELETE FROM sessions WHERE expires<=?", Date.now());
  run(
    "INSERT INTO sessions VALUES(?,?,?)",
    digest(secret),
    user.id,
    Date.now() + 28800000,
  );
  res.setHeader(
    "Set-Cookie",
    "pm_session=" +
      secret +
      "; Path=/api; HttpOnly; SameSite=Strict; Max-Age=28800" +
      (secure ? "; Secure" : ""),
  );
}
// Records shared with Ledger and the Demand Desk. A problem there must not stop
// anyone's work: the change is saved, Settings shows the reason, and the next
// save or check catches up.
const outbox =
  outboxPlace?.site && createOutbox(sql, outboxPlace.dir, outboxPlace.site);
let shared =
  outboxPlace &&
  (outbox
    ? { files: 0, folder: outboxPlace.dir, held: 0, reasons: [] }
    : { off: "There is no site.json in the data folder." });
// What the Production Demand Desk says it needs. It is read, never stored here.
const needs =
  outboxPlace?.site && watchNeeds(outboxPlace.desk, outboxPlace.site);
// What reached the dock, from Shipping & Receiving. Also only read.
const arrivals =
  outboxPlace?.site && watchArrivals(outboxPlace.shipping, outboxPlace.site);
// What Shipping & Receiving sent back to vendors. Also only read.
const returns =
  outboxPlace?.site && watchReturns(outboxPlace.shipping, outboxPlace.site);
// The vendor bills Ledger keeps for this app's orders. Also only read.
const bills =
  outboxPlace?.site && watchBills(outboxPlace.ledger, outboxPlace.site);
const links = addresses(process.env);
// Changes whenever another app shares something new.
const feedVersion = () =>
  needs
    ? needs.version() + arrivals.version() + returns.version() + bills.version()
    : 0;
if (needs)
  setInterval(() => {
    needs.refresh();
    arrivals.refresh();
    returns.refresh();
    bills.refresh();
  }, 15000).unref();
let held = [];
let staged = false;
function shareFailed(err) {
  if (shared?.error !== err.message)
    console.error("Sharing records failed", err.message);
  shared = { error: err.message };
}
// Call inside the transaction that saves the workspace.
function stage(db, user) {
  if (!outbox) return;
  if (db.demo) {
    shared = { off: "Demo data is not shared." };
    return;
  }
  sql.exec("SAVEPOINT outbox");
  try {
    held = outbox.stage(db, user);
    staged = true;
  } catch (err) {
    sql.exec("ROLLBACK TO outbox");
    staged = false;
    shareFailed(err);
  }
  sql.exec("RELEASE outbox");
}
// Call after that transaction has been committed.
function share(full = false) {
  if (!staged) return;
  try {
    outbox.flush(full || !!shared.error);
    shared = {
      ...outbox.summary(),
      folder: outboxPlace.dir,
      held: held.length,
      reasons: held.slice(0, 5).map((h) => h.id + ": " + h.reason),
    };
  } catch (err) {
    shareFailed(err);
  }
}
function save(db, user) {
  numberSuppliers(db);
  run(
    "UPDATE workspace SET revision=revision+1,data=? WHERE id=1",
    JSON.stringify(db),
  );
  stage(db, user);
}
// At start, number the suppliers of an older workspace and share anything not
// shared yet. Later checks only retry after a failure.
function catchUp() {
  if (staged) return share(true);
  const system = { id: 0 };
  transact(() => {
    const row = get("SELECT data FROM workspace");
    if (!row) return;
    const db = JSON.parse(row.data);
    const old = !db.warehouses;
    if (old) reconcile(db);
    if (numberSuppliers(db) || old) save(db, system);
    else stage(db, system);
  });
  share(true);
}
const attempts = new Map();
let lastCheck;
function refreshExpiry() {
  const today = day();
  if (lastCheck === today) return;
  transact(() => {
    const row = get("SELECT data FROM workspace");
    if (!row) return;
    const db = JSON.parse(row.data);
    if (db.asOf === today) return;
    reconcile(db);
    const generated = replenish(db);
    if (generated.length)
      audit(
        { id: 0, name: "Replenishment", login: "system" },
        "Daily stock review · " + generated.join(", "),
      );
    save(db, { id: 0 });
  });
  share();
  lastCheck = today;
}
// A failed backup must not stop the app. Settings shows the problem instead,
// and the next check tries again.
let backup = null;
let copied;
function saveBackup() {
  try {
    const row = get("SELECT revision FROM workspace");
    if (!row || (row.revision === copied && backup?.day === day())) return;
    const latest = dailyBackup(database);
    backup = latest && { ...latest, day: day() };
    // A copy left by an earlier run may be older than the current records.
    if (!latest || latest.fresh) copied = row.revision;
  } catch (err) {
    if (!backup?.error) console.error("Daily backup failed", err.message);
    backup = { error: err.message };
  }
}
saveBackup();
refreshExpiry();
catchUp();
setInterval(() => {
  saveBackup();
  try {
    refreshExpiry();
  } catch (err) {
    console.error("Stock refresh failed", err.message);
  }
  try {
    if (outbox && !shared.off) catchUp();
  } catch (err) {
    shareFailed(err);
  }
}, 60000).unref();
function snapshot(user, desk = false) {
  const { revision, data } = get("SELECT * FROM workspace");
  const db = JSON.parse(data);
  if (!db.warehouses) reconcile(db);
  if (desk)
    return {
      revision,
      user,
      scenario: db.scenario,
      plan: db.sync?.plan,
      outlook: db.sync ? calculate(db.sync.plan, db.scenario) : undefined,
      asOf: db.asOf,
      decisions: db.decisions,
      skipped: db.sync?.skipped,
      included: db.sync?.included,
      warehouses: db.warehouses,
      counts: (db.counts || [])
        .filter((a) => ["Pending approval", "Counting"].includes(a.status))
        .map((a) => ({
          id: a.id,
          status: a.status,
          skus: [...new Set(a.lines.map((l) => l.sku))],
        })),
      inventory: db.inventory
        .filter((x) => x.summary.planned)
        .map(
          ({
            id,
            onHand,
            point,
            target,
            auto,
            summary,
            site,
            available,
            balances,
            held,
            elsewhere,
            expired,
            expiring,
            blocked,
            pending,
            rotation,
            tracking,
            lots,
          }) => ({
            expired,
            expiring,
            blocked,
            pending,
            rotation,
            tracking,
            lots: lots
              .filter((l) => l.status !== "Depleted")
              .map(({ id, lot, serial, expiry, bins, status }) => ({
                id,
                lot,
                serial,
                expiry,
                bins,
                status,
              })),
            site,
            available,
            balances,
            held,
            elsewhere,
            id,
            onHand,
            point,
            target,
            auto,
            summary,
          }),
        ),
    };
  db.buyer = user.name;
  db.history = sql
    .prepare(
      "SELECT actor AS [by],event,stamp AS time FROM audit ORDER BY id DESC LIMIT 1000",
    )
    .all()
    .concat(db.history);
  return {
    revision,
    user,
    db,
    needs: needs && !db.demo ? needs.view(db) : null,
    arrivals: arrivals && !db.demo ? arrivals.view(db) : null,
    returns: returns && !db.demo ? returns.view(db) : null,
    bills: bills && !db.demo ? bills.view(db) : null,
    apps:
      needs && !db.demo
        ? siblings(links, {
            desk: [needs, needs.demand],
            shipping: [arrivals, returns],
            ledger: [bills],
          })
        : null,
    feedVersion: feedVersion(),
    roles,
    backup: user.role === "Admin" ? backup : null,
    shared: user.role === "Admin" ? shared : null,
    users:
      user.role === "Admin"
        ? sql.prepare("SELECT " + fields + " FROM users ORDER BY name").all()
        : [],
  };
}
export async function api(req, res, path) {
  const send = (status, value) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(value));
  };
  try {
    const origin = req.headers.origin,
      local = "http://" + req.headers.host;
    const external = process.env.PUBLIC_ORIGIN;
    const desk = path.startsWith("/api/desk/");
    const deskOrigin =
      process.env.DESK_ORIGIN ||
      (req.headers.host.startsWith("localhost:")
        ? "http://localhost:3000"
        : "http://127.0.0.1:3000");
    const cross = desk && origin === deskOrigin;
    if (cross) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST");
      if (req.method === "OPTIONS") return send(200, {});
    }
    check(["GET", "POST"].includes(req.method), "Unsupported method", 405);
    check(
      !origin || origin === local || (external && origin === external) || cross,
      "Unrecognized origin",
      403,
    );
    const post = req.method === "POST";
    let v = {};
    if (post) {
      check(
        origin && req.headers["content-type"] === "application/json",
        "Expected JSON from this application",
        403,
      );
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        check(size < 6 * 1024 * 1024, "File too large", 413);
        chunks.push(chunk);
      }
      v = JSON.parse(Buffer.concat(chunks));
      check(v && typeof v === "object");
    }
    const token = digest(
      req.headers.cookie?.match(/(?:^|; *)pm_session=([a-f0-9]{64})/)?.[1] ||
        "",
    );
    const user = get(
      "SELECT u.* FROM users u JOIN sessions s ON u.id=s.uid WHERE s.token=? AND s.expires>? AND u.active=1",
      token,
      Date.now(),
    );
    if (user) delete user.hash;
    if (post && !cross && path === "/api/suite-drafts")
      return (await import("./suite-drafts.cjs")).default(req,res,"Purchasing",user,v);
    refreshExpiry();
    const exists = get("SELECT revision FROM workspace");
    if (!post && path === "/api/session")
      return send(200, { setup: !exists, user });
    if (post && path === "/api/setup") {
      check(
        !exists &&
          !external &&
          /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin),
        "Create the first administrator on the local server before enabling public access.",
        403,
      );
      const admin = transact(() => {
        const u = addUser(v, "Admin");
        const db = initial(v.mode, v.legacy);
        if (v.solo === true)
          db.policy = { second: null, maximum: null, solo: true };
        if (v.company?.trim()) db.company = v.company.trim();
        numberSuppliers(db);
        run("INSERT INTO workspace VALUES(1,1,?)", JSON.stringify(db));
        stage(db, u);
        audit(u, "Workspace initialized · " + v.mode);
        return u;
      });
      share();
      session(res, admin, false);
      return send(200, snapshot(admin));
    }
    if (post && path === "/api/login") {
      const login = String(v.login).trim().toLowerCase();
      const account = get("SELECT * FROM users WHERE login=?", login);
      const k = account?.id || 0;
      const recent = (attempts.get(k) || []).filter(
        (t) => t > Date.now() - 60000,
      );
      check(recent.length < 8, "Try again in a minute.", 429);
      attempts.set(k, [...recent, Date.now()]);
      check(
        account?.active && verify(v.password, account.hash),
        "Incorrect login or password.",
        401,
      );
      attempts.delete(k);
      run("DELETE FROM sessions WHERE token=?", token);
      session(res, account, external && origin === external);
      return send(200, snapshot(byId(account.id)));
    }
    check(user, "Please sign in.", 401);
    if (!post && ["/api/revision", "/api/desk/revision"].includes(path))
      return send(200, {
        revision: exists.revision,
        uid: user.id,
        feedVersion: feedVersion(),
        ...(user.role === "Admin" && !desk ? { backup, shared } : {}),
      });
    if (!post && ["/api/state", "/api/desk/state"].includes(path))
      return send(200, snapshot(user, desk));
    if (post && path === "/api/logout") {
      run("DELETE FROM sessions WHERE token=?", token);
      res.setHeader(
        "Set-Cookie",
        "pm_session=; Path=/api; Max-Age=0; HttpOnly; SameSite=Strict",
      );
      return send(200, {});
    }
    check(
      post && ["/api/change", "/api/desk/change"].includes(path),
      "Unknown endpoint",
      404,
    );
    check(
      !desk || ["plan", "scenario", "decision"].includes(v.type),
      "Desk action required",
      403,
    );
    delete v.result;
    delete v.steps;
    const message = transact(() => {
      const row = get("SELECT * FROM workspace");
      check(
        row.revision === v.revision && user.id === v.uid,
        "Workspace changed. Review the latest records and try again.",
        409,
      );
      const db = JSON.parse(row.data);
      if (!db.warehouses) reconcile(db);
      let msg;
      if (v.type === "invite") {
        requireRole(user);
        const u = addUser(v, v.role);
        msg = "Added " + u.login + " · " + u.role;
      } else if (v.type === "account") {
        requireRole(user);
        const other = byId(v.id);
        check(
          other &&
            other.id !== user.id &&
            roles.includes(v.role) &&
            typeof v.active === "boolean",
          "Select a different team member.",
        );
        run(
          "UPDATE users SET role=?,active=? WHERE id=?",
          v.role,
          +v.active,
          other.id,
        );
        if (v.password)
          run("UPDATE users SET hash=? WHERE id=?", hash(v.password), other.id);
        run("DELETE FROM sessions WHERE uid=?", other.id);
        msg =
          other.login +
          " · " +
          v.role +
          (v.active ? " active" : " disabled") +
          (v.password ? " · password reset" : "");
      } else if (v.type === "password") {
        check(
          verify(
            v.current,
            get("SELECT hash FROM users WHERE id=?", user.id).hash,
          ),
          "Incorrect current password",
        );
        run("UPDATE users SET hash=? WHERE id=?", hash(v.password), user.id);
        run("DELETE FROM sessions WHERE uid=? AND token<>?", user.id, token);
        msg = "Password changed";
      } else {
        const link = ["linkArrival", "unlinkArrival"].includes(v.type);
        const postArrival = v.type === "receive" && v.arrival !== undefined;
        if (postArrival || link) {
          check(
            arrivals && !db.demo,
            "Shipping & Receiving has shared nothing yet.",
            409,
          );
          arrivals.refresh();
          check(
            !arrivals.error(),
            "Check the files from Shipping & Receiving before posting or changing an arrival link.",
            409,
          );
        }
        if (link) {
          msg = arrivals.changeLink(db, user, v);
        } else if (v.type === "requestNeeds") {
          check(needs && !db.demo, "The Demand Desk has shared nothing yet.");
          needs.refresh();
          msg = requestNeeds(db, user, v, needs.records());
        } else if (v.type === "vendorReturn") {
          check(
            returns && !db.demo,
            "Shipping & Receiving has shared nothing yet.",
          );
          returns.refresh();
          check(
            !returns.error(),
            "Check the shipment files from Shipping & Receiving before adjusting stock.",
            409,
          );
          msg = settleReturn(db, user, v, returns.records());
        } else {
          if (postArrival) checkArrival(db, v, arrivals.records());
          if (
            bills &&
            !db.demo &&
            ["transition", "undoReceipt"].includes(v.type)
          )
            bills.refresh();
          checkBills(db, v, bills && !db.demo ? bills.records() : []);
          msg = apply(db, user, v);
        }
        if (
          [
            "plan",
            "scenario",
            "decision",
            "transition",
            "receive",
            "closeShort",
            "reopen",
            "withdraw",
            "undoReceipt",
            "document",
            "placeOrder",
            "requestNeeds",
            "vendorReturn",
            "csv",
            "importList",
            "clearPlan",
            "inventory",
            "removeItem",
            "movement",
            "approveCount",
            "transfer",
            "traceHold",
            "warehouse",
            "bin",
            "policy",
          ].includes(v.type)
        ) {
          reconcile(db);
          const generated = replenish(db);
          if (generated.length)
            msg += " · Automatic requests " + generated.join(", ");
        }
      }
      for (const step of v.steps || []) audit(user, step);
      audit(user, msg);
      save(db, user);
      return msg;
    });
    share();
    return send(200, { ...snapshot(user, desk), message, result: v.result });
  } catch (e) {
    send(e.status || 400, {
      error: e.status
        ? e.message
        : "Invalid data. Check the entry and plan limits.",
    });
  }
}
