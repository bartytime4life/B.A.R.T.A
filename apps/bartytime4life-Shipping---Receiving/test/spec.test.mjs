import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { checkSite, locate, synced } from "../dataroot.mjs";
import { place } from "../snapshot.mjs";
import { makeSite } from "./site.mjs";

const dir = new URL("../docs/alignment/", import.meta.url);
const text = (name) =>
  readFileSync(new URL(name, dir), "utf8").replaceAll("\r\n", "\n");
const json = (name) => JSON.parse(text(name));

test("the shared contract matches its checksums and itself", () => {
  const sums = json("CHECKSUMS.json");
  const names = readdirSync(dir)
    .filter((n) => n !== "CHECKSUMS.json")
    .sort();
  assert.deepEqual(names, Object.keys(sums.files).sort());
  for (const n of names)
    assert.equal(hash("sha256", text(n)), sums.files[n], n);
  assert.equal(
    hash("sha256", names.map((n) => n + " " + sums.files[n] + "\n").join("")),
    sums.set,
  );
  for (const n of names)
    if (n.endsWith(".json"))
      assert.equal(json(n).version ?? json(n).spec, sums.version, n);
  const { modules, records } = json("ownership.json");
  for (const [name, r] of Object.entries(records)) {
    assert.ok(modules.includes(r.owner), name);
    assert.ok(
      r.readers.every((m) => modules.includes(m) && m !== r.owner),
      name,
    );
  }
});

test("site.json and folder cases from the contract", () => {
  const cases = json("data-root.cases.json");
  for (const c of cases.sites)
    if (c.valid) assert.equal(checkSite(c.site), c.site, c.why);
    else assert.throws(() => checkSite(c.site), /not valid/, c.why);
  for (const v of cases.not_an_object)
    assert.throws(() => checkSite(v), /not valid/);
  for (const c of cases.paths) assert.equal(!!synced(c.path), c.synced, c.path);
});

test("the database goes in the shared folder and never starts empty beside old data", (t) => {
  const site = makeSite();
  t.after(site.remove);
  const at = place(site.env);
  assert.equal(at.database, join(site.root, "shipping", "shipping.sqlite"));
  assert.equal(at.backups, join(site.root, "snapshots", "shipping"));
  assert.equal(at.site.site, "prairie-test");
  const old = join(site.root, "old.sqlite");
  writeFileSync(old, "data");
  assert.throws(
    () => locate(site.root, "shipping", "shipping.sqlite", old),
    /Existing data was found/,
  );
  const cloud = join(site.root, "OneDrive", "site");
  assert.throws(() => place({ SHIPPING_DATA_ROOT: cloud }), /synced folder/);
  assert.ok(!existsSync(cloud));
});
