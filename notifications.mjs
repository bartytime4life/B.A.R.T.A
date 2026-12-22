import { randomUUID } from "node:crypto";

// Persist events in the same transaction as the order. Delivery never holds
// the workspace write lock and retries reuse the original event identifier.
export function supplierNotifications(sql, env = process.env, send = fetch) {
  sql.exec(
    "CREATE TABLE IF NOT EXISTS supplier_events(id TEXT PRIMARY KEY, supplier TEXT NOT NULL, body TEXT NOT NULL, attempts INTEGER DEFAULT 0, due INTEGER DEFAULT 0, delivered TEXT)",
  );
  const enabled = Boolean(
    env.SUPPLIER_WEBHOOK_URL && env.SUPPLIER_WEBHOOK_TOKEN,
  );
  const active = sql.prepare(
    "SELECT 1 FROM users WHERE role='Supplier' AND supplier=? AND active=1",
  );
  const insert = sql.prepare(
    "INSERT INTO supplier_events(id,supplier,body) VALUES(?,?,?)",
  );
  function watch(db) {
    if (!enabled) return () => {};
    const counts = new Map(
      db.orders.map((o) => [o.id, o.portal?.messages.length || 0]),
    );
    const prior = new Map(
      db.suppliers.map((s) => [s.name, s.compliance?.notices.length || 0]),
    );
    return () => {
      for (const s of db.suppliers) {
        const notices = s.compliance?.notices || [];
        const added = notices.length - (prior.get(s.name) || 0);
        if (added <= 0 || !active.get(s.name)) continue;
        for (const notice of notices.slice(0, added).reverse()) {
          const id = randomUUID();
          insert.run(
            id,
            s.name,
            JSON.stringify({
              id,
              supplier: s.name,
              company: db.company,
              from: "Compliance",
              message: notice.body,
              time: notice.time,
            }),
          );
        }
      }
      for (const o of db.orders) {
        const messages = o.portal?.messages || [];
        const added = messages.length - (counts.get(o.id) || 0);
        if (added <= 0 || !active.get(o.supplier)) continue;
        for (const m of messages.slice(0, added).reverse()) {
          if (m.from === "Supplier") continue;
          const id = randomUUID();
          insert.run(
            id,
            o.supplier,
            JSON.stringify({
              id,
              supplier: o.supplier,
              order: o.id,
              company: db.company,
              from: m.from,
              message: m.body,
              time: m.time,
            }),
          );
        }
      }
    };
  }
  let busy = false;
  async function flush() {
    if (!enabled || busy) return;
    busy = true;
    try {
      const url = new URL(env.SUPPLIER_WEBHOOK_URL);
      if (url.protocol !== "https:") throw Error("HTTPS required");
      const events = sql
        .prepare(
          "SELECT * FROM supplier_events WHERE delivered IS NULL AND due<=? ORDER BY rowid LIMIT 20",
        )
        .all(Date.now());
      for (const e of events) {
        if (!active.get(e.supplier)) {
          sql
            .prepare(
              "UPDATE supplier_events SET delivered='disabled' WHERE id=?",
            )
            .run(e.id);
          continue;
        }
        try {
          const response = await send(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + env.SUPPLIER_WEBHOOK_TOKEN,
              "Idempotency-Key": e.id,
            },
            body: e.body,
            redirect: "error",
            signal: AbortSignal.timeout(10000),
          });
          if (!response.ok) throw Error("Unconfirmed");
          sql
            .prepare("UPDATE supplier_events SET delivered=? WHERE id=?")
            .run(new Date().toISOString(), e.id);
        } catch {
          sql
            .prepare(
              "UPDATE supplier_events SET attempts=attempts+1,due=? WHERE id=?",
            )
            .run(Date.now() + Math.min(3600000, 30000 * 2 ** e.attempts), e.id);
        }
      }
    } finally {
      busy = false;
    }
  }
  return {
    watch,
    flush,
    status: () => ({
      enabled,
      pending: sql
        .prepare(
          "SELECT COUNT(*) AS n FROM supplier_events WHERE delivered IS NULL",
        )
        .get().n,
    }),
  };
}
