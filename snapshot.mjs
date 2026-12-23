// Where the database lives, and its daily backups.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { locate } from "./dataroot.mjs";

const keep = 14;
const hour = 3600000;

// SHIPPING_DB and SHIPPING_BACKUPS win over the shared folder when set.
export function place(env = process.env) {
  const beside = fileURLToPath(new URL("shipping.sqlite", import.meta.url));
  const root = env.SHIPPING_DATA_ROOT;
  const shared =
    root &&
    locate(
      root,
      "shipping",
      "shipping.sqlite",
      env.SHIPPING_DB ? null : beside,
    );
  const database = env.SHIPPING_DB || shared?.db || beside;
  return {
    root: root || null,
    site: shared?.site ?? null,
    database,
    backups:
      env.SHIPPING_BACKUPS ||
      shared?.backups ||
      join(dirname(database), "backups"),
  };
}

// Copies the database without sign-in sessions, and checks the copy.
export function snapshot(source, dest) {
  const partial = dest + ".partial";
  mkdirSync(dirname(dest), { recursive: true });
  rmSync(partial, { force: true });
  try {
    const db = new DatabaseSync(source, { readOnly: true });
    try {
      db.prepare("VACUUM INTO ?").run(partial);
    } finally {
      db.close();
    }
    const copy = new DatabaseSync(partial);
    try {
      copy.exec("DELETE FROM sessions; VACUUM");
      if (copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
        throw Error("The backup failed its check.");
    } finally {
      copy.close();
    }
    renameSync(partial, dest);
  } finally {
    rmSync(partial, { force: true });
  }
}

// One copy a day for the newest 14 days. Today's is refreshed when over an hour old.
export function dailyBackup(source, dir, today) {
  const name = basename(source, ".sqlite");
  const dest = join(dir, `${name}.${today}.sqlite`);
  const saved = statSync(dest, { throwIfNoEntry: false })?.mtimeMs;
  if (!saved || Date.now() - saved >= hour) {
    snapshot(source, dest);
    const dated = readdirSync(dir)
      .filter(
        (f) =>
          f.startsWith(name + ".") &&
          /^\d{4}-\d\d-\d\d\.sqlite$/.test(f.slice(name.length + 1)),
      )
      .sort();
    for (const old of dated.slice(0, -keep)) rmSync(join(dir, old));
  }
  return { file: dest, time: statSync(dest).mtimeMs };
}
