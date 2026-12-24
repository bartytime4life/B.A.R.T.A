const { spawnSync } = require("node:child_process");
const { join, resolve } = require("node:path");

// Only a direct installation of this app, never a dependency or CI install.
if (process.platform === "win32" && process.env.CI !== "true" &&
    process.env.CENTRAL_BACKUP_ON_START !== "0" && process.env.INIT_CWD &&
    resolve(process.env.INIT_CWD).toLowerCase() === __dirname.toLowerCase()) {
  const result = spawnSync(join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
    ["-NoProfile", "-ExecutionPolicy", "RemoteSigned", "-File", join(__dirname, "Install-Backup.ps1")],
    { stdio: "inherit", windowsHide: true });
  if (result.status !== 0) {
    console.error("Central Storage Backup setup failed. Run Install.cmd to retry.");
    process.exitCode = 1;
  }
}
