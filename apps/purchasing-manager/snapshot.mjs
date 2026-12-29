import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { hostname } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { day } from "./model.mjs";
import { locate } from "./dataroot.mjs";

const beside = fileURLToPath(new URL("purchasing.sqlite", import.meta.url));
// PURCHASING_DB still wins. Otherwise a shared data root, if one is set,
// decides where the database and its backups live.
const placed =
  !process.env.PURCHASING_DB && process.env.PURCHASING_DATA_ROOT
    ? locate(
        process.env.PURCHASING_DATA_ROOT,
        "purchasing",
        "purchasing.sqlite",
        beside,
      )
    : null;
// Where shared files go, and the site they belong to. Null unless the data root
// holds this database.
export const outboxPlace = placed && {
  dir: join(process.env.PURCHASING_DATA_ROOT, "outbox", "purchasing"),
  desk: join(process.env.PURCHASING_DATA_ROOT, "outbox", "desk"),
  ledger: join(process.env.PURCHASING_DATA_ROOT, "outbox", "ledger"),
  shipping: join(process.env.PURCHASING_DATA_ROOT, "outbox", "shipping"),
  site: placed.site,
};
export const database = process.env.PURCHASING_DB || placed?.db || beside;
const keep = 14;
const hour = 3600000;

// Copy the database to a new file, remove sign-in sessions and check the copy.
export function snapshot(source, dest) {
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    db.prepare("VACUUM INTO ?").run(dest);
  } finally {
    db.close();
  }
  const copy = new DatabaseSync(dest);
  try {
    copy.exec("DELETE FROM sessions; VACUUM");
    if (copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("Backup check failed");
  } finally {
    copy.close();
  }
}
const folder = (source) =>
  process.env.PURCHASING_BACKUPS ||
  (source === placed?.db ? placed.backups : join(dirname(source), "backups"));
// Other installations may use the same chosen folder, so mark each copy with
// the computer and database it came from.
const label = (source) =>
  basename(source) +
  (process.env.PURCHASING_BACKUPS
    ? "." +
      createHash("sha256")
        .update(hostname() + "\n" + resolve(source))
        .digest("hex")
        .slice(0, 8)
    : "");
// A copy from just before an import. The newest five are kept.
export function importBackup(source) {
  if (source === ":memory:") return null;
  const dir = folder(source),
    start = label(source) + ".before-import-";
  mkdirSync(dir, { recursive: true });
  // Reserve a distinct staging directory even across processes sharing the same clock tick.
  // Never reuse an interrupted copy or replace an already published recovery point.
  const stamp = new Date().toISOString().replace(/:/g, "").slice(0, 21);
  let dest;
  const prefix = start + stamp + "_";
  const next = readdirSync(dir).reduce((n, name) => {
    if (!name.startsWith(prefix)) return n;
    const match = /^(\d{4})\.sqlite$/.exec(name.slice(prefix.length));
    return match ? Math.max(n, Number(match[1]) + 1) : n;
  }, 0);
  for (let n = next; ; n++) {
    if (n >= 10000) throw Error("No free backup name for this timestamp");
    const suffix = n ? "_" + String(n).padStart(4, "0") : "";
    dest = join(dir, start + stamp + suffix + ".sqlite");
    const staging = dest + ".partial";
    if (existsSync(dest)) continue;
    try {
      mkdirSync(staging);
    } catch (err) {
      if (err.code === "EEXIST") continue;
      throw err;
    }
    try {
      if (existsSync(dest)) continue;
      const partial = join(staging, "copy.sqlite");
      snapshot(source, partial);
      renameSync(partial, dest);
      break;
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
  }
  const copies = readdirSync(dir)
    .filter((f) => f.startsWith(start) && f.endsWith(".sqlite"))
    .sort();
  for (const old of copies.slice(0, -5)) rmSync(join(dir, old), { force: true });
  return dest;
}
// Keep one copy per day for the newest 14 days, and refresh today's copy when it
// is over an hour old. Copies made with backup.mjs have different names and are
// never removed here.
export function dailyBackup(source, today = day()) {
  if (source === ":memory:") return null;
  const dir = folder(source),
    name = label(source);
  const dest = join(dir, name + "." + today + ".sqlite");
  const saved = statSync(dest, { throwIfNoEntry: false })?.mtimeMs;
  const due = !saved || Date.now() - saved >= hour;
  if (due) {
    mkdirSync(dir, { recursive: true });
    const partial = dest + ".partial";
    rmSync(partial, { force: true });
    try {
      snapshot(source, partial);
      renameSync(partial, dest);
    } finally {
      rmSync(partial, { force: true });
    }
    const dated = readdirSync(dir)
      .filter(
        (f) =>
          f.startsWith(name + ".") &&
          /^\d{4}-\d\d-\d\d\.sqlite$/.test(f.slice(name.length + 1)),
      )
      .sort();
    for (const old of dated.slice(0, -keep)) rmSync(join(dir, old));
  }
  return { time: statSync(dest).mtimeMs, file: dest, fresh: due };
}
