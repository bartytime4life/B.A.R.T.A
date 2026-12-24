import { database, snapshot } from "./snapshot.mjs";
const dest = database + "." + Date.now() + ".sqlite";
snapshot(database, dest);
console.log("Database backup saved to " + dest);
