import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
const path =
  process.env.PURCHASING_DB ||
  fileURLToPath(new URL("purchasing.sqlite", import.meta.url));
const db = new DatabaseSync(path, { readOnly: true });
const dest = path + "." + Date.now() + ".sqlite";
db.prepare("VACUUM INTO ?").run(dest);
db.close();
const snapshot = new DatabaseSync(dest);
snapshot.exec("DELETE FROM sessions; VACUUM");
if (snapshot.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
  throw Error("Backup check failed");
snapshot.close();
console.log("Database backup saved to " + dest);
