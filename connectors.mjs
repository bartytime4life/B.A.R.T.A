import { nativeSites, sendNative } from "./providers.mjs";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";

// Destinations are deployment settings, never URLs or paths supplied by a browser.
export function connectors(env = process.env) {
  const sites = [];
  if (!/^[A-Za-z0-9_-]{1,50}$/.test(env.ACCOUNTING_ENTITY || "")) return sites;
  for (const [name, target] of [
    ["SQLite", env.ACCOUNTING_SQLITE],
    ["HTTPS", env.ACCOUNTING_URL],
    ...nativeSites(env),
  ]) {
    if (!target || (name === "HTTPS" && !env.ACCOUNTING_TOKEN)) continue;
    const entity = env.ACCOUNTING_ENTITY;
    const id = createHash("sha256")
      .update(JSON.stringify([entity, name, target]))
      .digest("hex");
    const native = ["Xero", "QuickBooks"].includes(name);
    sites.push({
      name,
      id,
      entity,
      native,
      limit: native ? 1 : 50,
      ...(native ? { destination: target } : {}),
    });
  }
  return sites;
}
export function queue(db) {
  return connectors().map((site) => ({
    ...site,
    sent: db.deliveries?.[site.id]?.length || 0,
  }));
}
export async function deliver(db, siteId, env = process.env, send = fetch) {
  const site = connectors(env).find((s) => s.id === siteId);
  if (!site) throw Error("Destination unavailable");
  const start = db.deliveries?.[site.id]?.length || 0;
  const rows = (db.journals || []).slice(start, start + site.limit);
  if (!rows.length) throw Error("No pending entries");
  const batch = rows.map((journal) => ({
    key: site.entity + "-" + journal.id,
    currency: db.currency,
    entity: site.entity,
    journal,
  }));
  if (site.native) {
    const remote = await sendNative(site, batch[0], env, send);
    return [{ id: rows[0].id, remote }];
  }
  if (site.name === "SQLite") {
    const sql = new DatabaseSync(env.ACCOUNTING_SQLITE);
    try {
      sql.exec(
        "BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS purchasing_journals (entry_key TEXT PRIMARY KEY, payload TEXT NOT NULL)",
      );
      const add = sql.prepare(
        "INSERT INTO purchasing_journals VALUES(?,?) ON CONFLICT(entry_key) DO NOTHING",
      );
      const read = sql.prepare(
        "SELECT payload FROM purchasing_journals WHERE entry_key=?",
      );
      for (const entry of batch) {
        const payload = JSON.stringify(entry);
        add.run(entry.key, payload);
        if (read.get(entry.key).payload !== payload)
          throw Error("Conflicting entry");
      }
      sql.exec("COMMIT");
    } finally {
      sql.close();
    }
  } else {
    const url = new URL(env.ACCOUNTING_URL);
    if (url.protocol !== "https:") throw Error("HTTPS required");
    const response = await send(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + env.ACCOUNTING_TOKEN,
      },
      body: JSON.stringify({ entries: batch }),
    });
    if (
      !response.ok ||
      JSON.stringify((await response.json()).accepted) !==
        JSON.stringify(batch.map((e) => e.key))
    )
      throw Error("Missing acknowledgement");
  }
  return batch.map((e) => e.journal.id);
}
