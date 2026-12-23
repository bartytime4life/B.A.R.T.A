// Makes an extra backup, for example before an upgrade. These are never removed.
import { join } from "node:path";
import { place, snapshot } from "./snapshot.mjs";

const { database, backups } = place();
const stamp = new Date().toISOString().slice(0, 19).replaceAll(":", "");
const dest = join(backups, `shipping.manual-${stamp}.sqlite`);
snapshot(database, dest);
console.log("Saved " + dest);
