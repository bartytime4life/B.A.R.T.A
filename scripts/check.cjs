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

// A failed cleanup can leave a server running. Forced exit reports it instead of waiting forever.
// Never inherit a live or remote test request in the default suite.
const result = spawnSync(process.execPath, ["--test", "--test-force-exit", ...args], {
  cwd: root, stdio: "inherit",
  env: {...process.env, DESK_TEST_ONEDRIVE: live && !google ? "1" : "",
    DESK_TEST_GOOGLE_DRIVE: google ? (process.env.DESK_TEST_GOOGLE_DRIVE || "G:/My Drive") : ""}
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
