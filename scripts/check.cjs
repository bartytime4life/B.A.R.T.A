const {readdirSync} = require("node:fs");
const {spawnSync} = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const live = process.argv[2] === "--onedrive";
if (live && process.platform !== "win32") throw Error("OneDrive hydration requires Windows.");
const args = live
  ? ["--test-name-pattern=^automatic desk provisioning", "feeds.test.cjs"]
  : ["test.cjs", ...readdirSync(root).filter(name =>
      name.endsWith(".test.cjs") && name !== "browser.test.cjs")];

// Never inherit a live or remote test request in the default suite.
const result = spawnSync(process.execPath, ["--test", ...args], {
  cwd: root, stdio: "inherit",
  env: {...process.env, DESK_TEST_ONEDRIVE: live ? "1" : ""}
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
