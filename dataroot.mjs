// The shared data root described in docs/alignment/data-root.md: one folder,
// outside any synced folder, that holds this module's database and backups
// beside the other modules' data. Same rules as Purchasing Manager's copy.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";

const rules = JSON.parse(
  readFileSync(
    new URL("./docs/alignment/conventions.json", import.meta.url),
    "utf8",
  ),
);
const exact = ["dropbox", "google drive", "googledrive", "my drive"];
const starts = ["dropbox (", "onedrive", "googledrive-"];

// The part of a path that names a Dropbox, OneDrive or Google Drive folder.
export function synced(path) {
  return (
    String(path)
      .split(/[\\/]+/)
      .find((part) => {
        const name = part.toLowerCase();
        return exact.includes(name) || starts.some((s) => name.startsWith(s));
      }) || null
  );
}

const text = (value, max) =>
  typeof value === "string" && value.length > 0 && value.length <= max;

// Returns the site settings, or throws naming the first rule they break.
export function checkSite(site) {
  const fail = (reason) => {
    throw Error("site.json is not valid: " + reason + ".");
  };
  if (!site || typeof site !== "object" || Array.isArray(site))
    fail("it must be one object");
  if (typeof site.spec !== "string" || !/^\d+\.\d+\.\d+$/.test(site.spec))
    fail("spec must be a version such as 0.2.0");
  if (!text(site.site, 40) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(site.site))
    fail("site must be lower-case letters, digits and single hyphens");
  if (!text(site.name, 80)) fail("name must be 1 to 80 characters");
  if (!rules.money.supported_now.includes(site.currency))
    fail("currency must be " + rules.money.supported_now.join(" or "));
  if (
    typeof site.time_zone !== "string" ||
    !/^(UTC|[A-Za-z_]+(\/[A-Za-z0-9_+-]+){1,2})$/.test(site.time_zone)
  )
    fail("time_zone must be UTC or a name such as America/Chicago");
  if (![1, 2, 3].includes(site.level)) fail("level must be 1, 2 or 3");
  if (
    site.level === 1
      ? site.suite !== null
      : !["microsoft", "google"].includes(site.suite)
  )
    fail("suite must be null at level 1 and microsoft or google above it");
  const switches = ["backup", "bridge", "exports", "intake"];
  const box = site.dropbox;
  if (
    !box ||
    typeof box !== "object" ||
    Array.isArray(box) ||
    Object.keys(box).sort().join() !== switches.join() ||
    switches.some((name) => typeof box[name] !== "boolean")
  )
    fail(
      "dropbox must hold true or false for intake, exports, backup and bridge",
    );
  return site;
}

export function readSite(root) {
  const file = join(root, "site.json");
  if (!existsSync(file)) return null;
  let site;
  try {
    site = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    throw Error("site.json is not valid: it could not be read as JSON.");
  }
  return checkSite(site);
}

// Where this module keeps its database and backups inside the data root.
// `legacy` is where the database lived before a data root was set.
export function locate(root, module, file, legacy) {
  if (!isAbsolute(root))
    throw Error("The data root must be a full path. Found: " + root);
  const sync = synced(root);
  if (sync)
    throw Error(
      `The data root ${root} is inside a synced folder (${sync}). ` +
        "Choose a folder on this computer's own disk that Dropbox, OneDrive and Google Drive do not sync.",
    );
  const site = readSite(root);
  const db = join(root, module, file);
  if (!existsSync(db) && legacy && existsSync(legacy))
    throw Error(
      `Existing data was found at ${legacy} and none at ${db}. ` +
        "Stop the app, move the file there, then start again. Nothing was changed.",
    );
  mkdirSync(dirname(db), { recursive: true });
  return { db, backups: join(root, "snapshots", module), site };
}
