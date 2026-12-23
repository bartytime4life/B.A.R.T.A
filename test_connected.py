import os
import socket
import shutil
import subprocess
import time
import sqlite3
import unittest
import tempfile
from pathlib import Path
from contextlib import closing
import live


class Connected(unittest.TestCase):
    def test_running_workflow(self):
        self.exercise("Workflow", "tasks")

    def test_running_sales(self):
        self.exercise("Sales", "orders")

    def exercise(self, app, table):
        checkout = live.BASE / app
        if not (checkout / "server.mjs").exists():
            self.skipTest(app + " checkout missing")
        with tempfile.TemporaryDirectory(dir=Path.cwd()) as work:
            folder = Path(work)
            shutil.copytree(checkout, folder / app, ignore=shutil.ignore_patterns(".git", "node_modules", "*.sqlite*"))
            with socket.socket() as sock:
                sock.bind(("127.0.0.1", 0))
                port = sock.getsockname()[1]
            env = {k:v for k,v in os.environ.items() if not k.startswith(app.upper() + "_")}
            env[app.upper() + "_HOME"] = str(folder / "private")
            env[app.upper() + "_PORT"] = str(port)
            # Don't dispatch the production scheduled task from a test.
            env["CENTRAL_BACKUP_ON_START"] = "0"
            proc = subprocess.Popen(["node", "server.mjs"], cwd=folder / app, env=env)
            try:
                src = folder / "private" / (app.lower() + ".sqlite")
                for _ in range(100):
                    if proc.poll() is not None:
                        self.fail(app + " stopped")
                    try:
                        with socket.create_connection(("127.0.0.1", port), .1):
                            break
                    except OSError:
                        time.sleep(.1)
                self.assertTrue(src.exists())
                with closing(sqlite3.connect(src, timeout=.1)) as db:
                    with self.assertRaisesRegex(sqlite3.OperationalError, "locked"):
                        db.execute("SELECT * FROM " + table)
                live.copy_db(src, folder / "copy.sqlite", False)
                with closing(sqlite3.connect(folder / "copy.sqlite")) as db:
                    self.assertEqual(db.execute("SELECT count(*) FROM " + table).fetchone()[0], 0)
                self.assertIsNone(proc.poll())
                self.assertFalse(list(src.parent.glob(".central-request-*")))
            finally:
                proc.terminate()
                proc.wait(timeout=10)
