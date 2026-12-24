from contextlib import closing
from pathlib import Path
from unittest.mock import patch
import os
import sqlite3
import tempfile
import unittest

import backup
import live
import test_backup

SCHEMA = """
CREATE TABLE revision(value INTEGER NOT NULL);
CREATE TABLE employees(id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE terms(id INTEGER PRIMARY KEY, employee INTEGER NOT NULL REFERENCES employees, data TEXT);
CREATE TABLE runs(id INTEGER PRIMARY KEY, status TEXT NOT NULL);
CREATE TABLE activity(version INTEGER PRIMARY KEY, detail TEXT NOT NULL);
CREATE TRIGGER approved_runs_keep BEFORE DELETE ON runs BEGIN SELECT RAISE(ABORT,'approved'); END;
INSERT INTO employees VALUES(1,'Made-up Person');
INSERT INTO terms VALUES(1,1,'{}');
INSERT INTO runs VALUES(1,'approved');
"""


class Payroll(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=Path.cwd())
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name).resolve()
        self.app = self.home / "Payroll-main"
        self.app.mkdir()
        (self.app / "server.mjs").touch()
        self.store = self.home / "Central Storage Backups"
        self.store.mkdir()
        self.file = self.home / "Business Suite Data/Payroll/payroll.sqlite"

    def create(self):
        self.file.parent.mkdir(parents=True)
        with closing(sqlite3.connect(self.file)) as db:
            db.executescript(SCHEMA)

    def discover(self, env=None):
        return live.discover(self.home, self.home, env or {})

    def test_default_and_missing(self):
        self.assertEqual(self.discover(), {"projects/Payroll": self.app})
        self.create()
        paths = self.discover()
        self.assertEqual(paths[backup.PAYROLL_DB], self.file)
        package, info = live.archive(paths, self.store, False)
        target = self.home / "restore"
        live.unpack(package, target)
        with closing(sqlite3.connect(target / "data" / backup.PAYROLL_DB)) as db:
            self.assertEqual(db.execute("SELECT status FROM runs").fetchall(), [("approved",)])
        self.file.unlink()
        with self.assertRaisesRegex(ValueError, "databases missing"):
            live.archive(self.discover(), self.store, False, info["databases"])

    def test_app_kept_elsewhere(self):
        # Payroll has no installer yet, so the program can be in any folder.
        (self.app / "server.mjs").unlink()
        self.app.rmdir()
        (self.home / "Sales").mkdir()
        self.create()
        self.assertEqual(self.discover()[backup.PAYROLL_DB], self.file)

    def test_papers_are_not_the_app(self):
        papers = self.home / "Payroll"
        papers.mkdir()
        (papers / "private.txt").touch()
        self.assertEqual(self.discover(), {"projects/Payroll": self.app})
        (self.app / "server.mjs").unlink()
        (self.home / "Sales").mkdir()
        self.assertNotIn("projects/Payroll", self.discover())

    def test_custom_and_offline(self):
        self.file = self.home / "private/payroll.sqlite"
        self.create()
        env = {"PAYROLL_HOME": str(self.file.parent)}
        self.assertEqual(self.discover(env)[backup.PAYROLL_DB], self.file)
        fixture = test_backup.Recovery()
        fixture.setUp()
        self.addCleanup(fixture.doCleanups)
        with patch.object(Path, "home", return_value=self.home):
            folder = backup.backup(fixture.store, {**fixture.env, **env})
            backup.restore(folder, self.home / "offline")
        self.assertEqual((self.home / "offline" / backup.PAYROLL_DB).read_bytes(), self.file.read_bytes())
        self.file.unlink()
        with self.assertRaisesRegex(ValueError, "Missing Payroll"):
            self.discover(env)

    def test_register(self):
        with patch.object(live, "BASE", self.home), patch.object(live, "HOME", self.store):
            live.register_project("Payroll", self.app)
        self.assertEqual(self.discover()["projects/Payroll"], self.app)

    def test_invalid(self):
        self.create()
        with closing(sqlite3.connect(self.file)) as db:
            db.executescript("PRAGMA foreign_keys=OFF; DELETE FROM employees;")
        with self.assertRaisesRegex(ValueError, "Broken Payroll"):
            live.archive(self.discover(), self.store, False)
        with closing(sqlite3.connect(self.file)) as db:
            db.executescript("DROP TABLE terms")
        with self.assertRaisesRegex(ValueError, "Invalid Payroll"):
            live.archive(self.discover(), self.store, False)

    def test_real_app(self):
        # PAYROLL_SOURCE=../Payroll python -m unittest test_payroll
        source = os.environ.get("PAYROLL_SOURCE")
        if not source:
            self.skipTest("Set PAYROLL_SOURCE to a Payroll checkout")
        import subprocess
        self.file.parent.mkdir(parents=True)
        script = ("import {openStore} from './lib/store.mjs'; import {seed} from './lib/demo.mjs';"
                  "import {Accounts} from './lib/accounts.mjs';"
                  "const store=openStore(process.argv[1]); seed(store); new Accounts(store.db);"
                  "console.log('ready'); process.stdin.resume()")
        with subprocess.Popen(["node", "--input-type=module", "-e", script, str(self.file)], cwd=source,
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as proc:
            try:
                self.assertEqual(proc.stdout.readline().strip(), "ready")
                package, _ = live.archive(self.discover(), self.store, False)
            finally:
                proc.terminate()
        target = self.home / "restore"
        live.unpack(package, target)
        with closing(sqlite3.connect(self.file)) as old, \
                closing(sqlite3.connect(target / "data" / backup.PAYROLL_DB)) as new:
            for table in ("employees", "runs", "activity", "users"):
                query = f"SELECT * FROM {table}"
                self.assertEqual(old.execute(query).fetchall(), new.execute(query).fetchall())
            self.assertTrue(new.execute("SELECT count(*) FROM runs").fetchone()[0])
