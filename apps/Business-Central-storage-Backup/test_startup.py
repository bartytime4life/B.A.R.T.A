"""Smoke tests for normal app startup. Set CENTRAL_TEST_REAL_TASK=1 only for a local task drill."""
from pathlib import Path
import os
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
import live

REAL = os.environ.get("CENTRAL_TEST_REAL_TASK") == "1"


class Startup(unittest.TestCase):
    def test_operations(self):
        self.exercise("Operations", "server.mjs")

    def test_purchasing(self):
        self.exercise("Purchasing Manager", "server.mjs", "purchasing.sqlite")

    def test_shipping(self):
        self.exercise("Shipping & Receiving", "server.mjs", "shipping.sqlite")

    def test_desk(self):
        self.exercise("Production-demand-desk", "server.cjs", "desk.sqlite")

    def test_accounting(self):
        self.exercise("Accounting", "src/app.py", "data/ledger.sqlite3")

    def test_online(self):
        self.exercise("Accounting", "src/online.py", "data/online/directory.sqlite3")

    def test_explicit_demo(self):
        self.exercise("Operations", "server.mjs", demo=True)

    def exercise(self, app, entry, db=None, demo=False):
        # The deployed folder names differ from the suite's source tree.
        folder = {"Purchasing Manager": "purchasing-manager",
                  "Shipping & Receiving": "bartytime4life-Shipping---Receiving",
                  "Production-demand-desk": "production-demand-desk"}.get(app, app)
        base = live.BASE / folder
        if not (base / entry).exists():
            base = live.BASE / app
        if not (base / entry).exists():
            self.skipTest("Missing checkout for " + app)
        with tempfile.TemporaryDirectory(dir=Path.cwd()) as tmp:
            root = Path(tmp) / app
            root.mkdir()
            python = entry.endswith(".py")
            if python:
                runtime = base / ".venv/Scripts/python.exe"
                if not runtime.exists():
                    self.skipTest("Accounting Windows environment missing")
                shutil.copytree(base / "src", root / "src", ignore=shutil.ignore_patterns("__pycache__"))
                helper = root / "src/central_backup.py"
            else:
                runtime = "node"
                for path in base.iterdir():
                    if path.is_file() and (path.suffix in (".mjs", ".cjs", ".js", ".sql") or path.name == "suite-menu.json"):
                        shutil.copyfile(path, root / path.name)
                for name in ("src", "core", "desk", "docs/alignment", "assets"):
                    if (base / name).is_dir():
                        shutil.copytree(base / name, root / name, ignore=shutil.ignore_patterns("*.sqlite*", "node_modules"))
                helper = root / "central-backup.cjs"
            if not REAL:
                # Count callbacks without dispatching the user's scheduled task.
                helper.write_text("def request_startup_backup():\n    with open('requests','a') as f: f.write('x')\n" if python
                                  else "module.exports = () => require('node:fs').appendFileSync('requests','x');")
            with socket.socket() as sock:
                sock.bind(("127.0.0.1", 0))
                port = sock.getsockname()[1]
            if entry == "src/app.py":
                # The standalone app hardcodes 8765. Leave any live instance alone.
                script = root / entry
                script.write_bytes(script.read_bytes().replace(b'("127.0.0.1", 8765)', f'("127.0.0.1", {port})'.encode()))
            env = {k:v for k,v in os.environ.items() if not k.startswith(
                ("PURCHASING_", "SHIPPING_", "LEDGER_", "DESK_", "OPERATIONS_", "CENTRAL_BACKUP_"))
                and k not in ("PUBLIC_ORIGIN", "TEAM_IP", "TLS_CERT", "TLS_KEY")}
            env.update(PORT=str(port), OPERATIONS_PORT=str(port), DESK_GOOGLE_DRIVE_DIR=str(root / "drive"),
                       LOCALAPPDATA=str(root), DESK_FEED_DIR=str(root / "feeds"), PYTHONUTF8="1")
            args = [runtime, entry] + (["--demo"] if demo else [])
            previous = live.load(live.HOME / "status.json").get("last") if REAL else None
            with (root / "server.log").open("wb") as log:
                proc = subprocess.Popen(args, cwd=root, env=env, stdout=log, stderr=log,
                                        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
                try:
                    for _ in range(120):
                        if proc.poll() is not None:
                            self.fail((root / "server.log").read_text(errors="replace")[-1200:])
                        try:
                            with socket.create_connection(("127.0.0.1", port), timeout=.1):
                                break
                        except OSError:
                            time.sleep(.1)
                    else:
                        self.fail("No listener")
                    if db:
                        live.copy_db(root / db, root / "verified.sqlite", False)
                    if REAL and not demo:
                        for _ in range(160):
                            state = live.load(live.HOME / "status.json")
                            if state.get("last") != previous and state.get("result") == "Local backup verified":
                                print(app, entry, Path(state["last"]).name, flush=True)
                                break
                            time.sleep(.25)
                        else:
                            self.fail(str(state) + (root / "server.log").read_text(errors="replace")[-450:])
                    else:
                        time.sleep(.4)
                        if REAL:
                            self.assertEqual(previous, live.load(live.HOME / "status.json").get("last"))
                        elif demo:
                            self.assertFalse((root / "requests").exists())
                        else:
                            self.assertEqual((root / "requests").read_text(), "x")
                    self.assertIsNone(proc.poll())
                finally:
                    if proc.poll() is None:
                        proc.terminate()
                    proc.wait(timeout=10)
