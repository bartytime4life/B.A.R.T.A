const {readdirSync} = require("node:fs");
const {spawnSync} = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const google = process.argv[2] === "--google-drive";
const live = google || process.argv[2] === "--onedrive";
if (live && process.platform !== "win32") throw Error("OneDrive hydration requires Windows.");
const args = live
  ? ["--test-name-pattern=^automatic desk provisioning", "feeds.test.cjs"]
  : ["test.cjs", ...readdirSync(root).filter(name =>
      name.endsWith(".test.cjs") && name !== "browser.test.cjs")];

// Let Windows finish closing async handles. Forcing exit can crash libuv after a passing test.
// Bound stalled runs while allowing the live Drive test to wait for remote edits.
// Never inherit a live or remote test request in the default suite.
const result = spawnSync(process.execPath, ["--test", ...args], {
  timeout: (live ? 45 : 5) * 60_000,
  cwd: root, stdio: "inherit",
  env: {...process.env, DESK_TEST_ONEDRIVE: live && !google ? "1" : "",
    DESK_TEST_GOOGLE_DRIVE: google ? (process.env.DESK_TEST_GOOGLE_DRIVE || "G:/My Drive") : ""}
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
