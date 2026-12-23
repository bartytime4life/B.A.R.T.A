const { spawn } = require("node:child_process");
const { join } = require("node:path");

// Only called once the normal server is listening. Backup failures must not stop the app.
module.exports = function requestStartupBackup() {
  if (process.platform !== "win32" || process.env.CENTRAL_BACKUP_ON_START === "0") return;
  try {
    const task = spawn(
      join(process.env.SystemRoot, "System32", "schtasks.exe"),
      ["/Run", "/TN", "Central Storage Backup"],
      { windowsHide: true, stdio: "ignore" },
    );
    task.once("error", (err) => console.warn("Could not request startup backup:", err.message));
    task.once("exit", (code) => {
      if (code !== 0) console.warn("Check the Central Storage Backup scheduled task.");
    });
    task.unref();
  } catch (err) {
    console.warn("Could not request startup backup:", err.message);
  }
};
