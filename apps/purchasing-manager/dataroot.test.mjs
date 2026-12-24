// The data root code must give the answers listed in the shared spec, refuse
// unsafe folders and never start empty beside existing data.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkSite, locate, synced } from "./dataroot.mjs";

const spec = (name) =>
  readFileSync(new URL("./docs/alignment/" + name, import.meta.url), "utf8");
const cases = JSON.parse(spec("data-root.cases.json"));
const place = (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pm-root-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test("site.json cases from the shared spec", () => {
  for (const c of cases.sites)
    if (c.valid) assert.equal(checkSite(c.site), c.site, c.why);
    else
      assert.throws(() => checkSite(c.site), /site\.json is not valid/, c.why);
  for (const value of cases.not_an_object)
    assert.throws(() => checkSite(value), /site\.json is not valid/);
});

test("synced folder cases from the shared spec", () => {
  for (const c of cases.paths) assert.equal(!!synced(c.path), c.synced, c.path);
});

test("a data root places the database and backups", (t) => {
  const root = place(t);
  const at = locate(
    root,
    "purchasing",
    "purchasing.sqlite",
    join(root, "none"),
  );
  assert.equal(at.db, join(root, "purchasing", "purchasing.sqlite"));
  assert.equal(at.backups, join(root, "snapshots", "purchasing"));
  assert.equal(at.site, null);
  assert.ok(existsSync(join(root, "purchasing")));
  writeFileSync(join(root, "site.json"), "\uFEFF" + spec("site.example.json"));
  assert.equal(
    locate(root, "purchasing", "purchasing.sqlite").site.site,
    "prairie-test",
  );
});

test("unsafe data roots are refused", (t) => {
  const root = place(t);
  assert.throws(
    () => locate("relative/folder", "purchasing", "p.sqlite"),
    /full path/,
  );
  const cloud = join(root, "Dropbox", "site");
  assert.throws(() => locate(cloud, "purchasing", "p.sqlite"), /synced folder/);
  assert.ok(!existsSync(cloud));
  writeFileSync(join(root, "site.json"), "{");
  assert.throws(
    () => locate(root, "purchasing", "p.sqlite"),
    /could not be read/,
  );
  writeFileSync(
    join(root, "site.json"),
    JSON.stringify({ ...cases.sites[0].site, currency: "EUR" }),
  );
  assert.throws(() => locate(root, "purchasing", "p.sqlite"), /currency/);
});

test("existing data elsewhere stops an empty start", (t) => {
  const root = place(t);
  const old = join(root, "old.sqlite");
  writeFileSync(old, "data");
  const fresh = join(root, "site");
  mkdirSync(fresh);
  assert.throws(
    () => locate(fresh, "purchasing", "purchasing.sqlite", old),
    /Existing data was found/,
  );
  assert.ok(!existsSync(join(fresh, "purchasing")));
  mkdirSync(join(fresh, "purchasing"));
  writeFileSync(join(fresh, "purchasing", "purchasing.sqlite"), "moved");
  assert.equal(
    locate(fresh, "purchasing", "purchasing.sqlite", old).db,
    join(fresh, "purchasing", "purchasing.sqlite"),
  );
});

test("the server's database follows the settings", (t) => {
  // A development checkout with its own database beside the server is refused
  // by design, so there is nothing to check here.
  if (existsSync(new URL("./purchasing.sqlite", import.meta.url)))
    return t.skip("a database sits beside the server");
  const root = place(t);
  const ask = (env) =>
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        "import { database } from './snapshot.mjs'; console.log(database)",
      ],
      {
        cwd: new URL(".", import.meta.url),
        env: {
          ...process.env,
          PURCHASING_DB: "",
          PURCHASING_DATA_ROOT: "",
          ...env,
        },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      },
    ).trim();
  assert.equal(
    ask({ PURCHASING_DATA_ROOT: root }),
    join(root, "purchasing", "purchasing.sqlite"),
  );
  const own = join(root, "own.sqlite");
  assert.equal(
    ask({ PURCHASING_DATA_ROOT: join(root, "Dropbox"), PURCHASING_DB: own }),
    own,
  );
  assert.throws(() =>
    ask({ PURCHASING_DATA_ROOT: join(root, "OneDrive - Test") }),
  );
  const copy = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      "import { database, dailyBackup } from './snapshot.mjs';" +
        "import { DatabaseSync } from 'node:sqlite';" +
        "const db = new DatabaseSync(database); db.exec('CREATE TABLE sessions(id)'); db.close();" +
        "console.log(dailyBackup(database).file)",
    ],
    {
      cwd: new URL(".", import.meta.url),
      env: {
        ...process.env,
        PURCHASING_DB: "",
        PURCHASING_BACKUPS: "",
        PURCHASING_DATA_ROOT: root,
      },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    },
  ).trim();
  assert.ok(copy.startsWith(join(root, "snapshots", "purchasing")), copy);
  assert.ok(existsSync(copy));
});
