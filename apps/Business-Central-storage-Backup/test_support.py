from contextlib import closing
from pathlib import Path
from unittest.mock import patch
import os
import sqlite3
import subprocess
import tempfile
import unittest

import backup
import live
import test_backup

SCHEMA = """
CREATE TABLE products(id INTEGER PRIMARY KEY, sku TEXT NOT NULL);
CREATE TABLE customers(id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE units(id INTEGER PRIMARY KEY, product INTEGER NOT NULL REFERENCES products, serial TEXT NOT NULL);
CREATE TABLE cases(id INTEGER PRIMARY KEY, customer INTEGER NOT NULL REFERENCES customers, subject TEXT NOT NULL);
CREATE TABLE entries(id INTEGER PRIMARY KEY, "case" INTEGER NOT NULL REFERENCES cases, body TEXT NOT NULL);
CREATE TABLE activity(id INTEGER PRIMARY KEY, detail TEXT NOT NULL);
INSERT INTO customers VALUES(1,'Made-up Person');
INSERT INTO cases VALUES(1001,1,'Lamp flickers');
INSERT INTO entries VALUES(1,1001,'It flickers.');
"""


class Support(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=Path.cwd())
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name).resolve()
        (self.home / "Sales").mkdir()
        self.store = self.home / "Central Storage Backups"
        self.store.mkdir()
        self.file = self.home / "Business Suite Data/Support/support.sqlite"

    def create(self):
        self.file.parent.mkdir(parents=True)
        with closing(sqlite3.connect(self.file)) as db:
            db.executescript(SCHEMA)

    def discover(self, env=None):
        return live.discover(self.home, self.home, env or {})

    def test_default_and_missing(self):
        self.assertNotIn(backup.SUPPORT_DB, self.discover())
        self.create()
        # The app's own daily copies sit beside the records and stay out of the archive.
        (self.file.parent / "backups").mkdir()
        (self.file.parent / "backups/support-2026-12-24.sqlite").write_bytes(self.file.read_bytes())
        paths = self.discover()
        self.assertEqual(paths[backup.SUPPORT_DB], self.file)
        package, info = live.archive(paths, self.store, False)
        self.assertEqual([name for name in info["entries"] if name.startswith("support/")], [backup.SUPPORT_DB])
        target = self.home / "restore"
        live.unpack(package, target)
        with closing(sqlite3.connect(target / "data" / backup.SUPPORT_DB)) as db:
            self.assertEqual(db.execute("SELECT id FROM cases").fetchall(), [(1001,)])
        self.file.unlink()
        with self.assertRaisesRegex(ValueError, "databases missing"):
            live.archive(self.discover(), self.store, False, info["databases"])

    def test_custom_and_offline(self):
        self.file = self.home / "private/support.sqlite"
        self.create()
        env = {"SUPPORT_HOME": str(self.file.parent)}
        self.assertEqual(self.discover(env)[backup.SUPPORT_DB], self.file)
        fixture = test_backup.Recovery()
        fixture.setUp()
        self.addCleanup(fixture.doCleanups)
        with patch.object(Path, "home", return_value=self.home):
            folder = backup.backup(fixture.store, {**fixture.env, **env})
            backup.restore(folder, self.home / "offline")
        self.assertEqual((self.home / "offline" / backup.SUPPORT_DB).read_bytes(), self.file.read_bytes())
        self.file.unlink()
        with self.assertRaisesRegex(ValueError, "Missing Product Support"):
            self.discover(env)

    def test_invalid(self):
        self.create()
        with closing(sqlite3.connect(self.file)) as db:
            db.executescript("PRAGMA foreign_keys=OFF; DELETE FROM customers;")
        with self.assertRaisesRegex(ValueError, "Broken Product Support"):
            live.archive(self.discover(), self.store, False)
        with closing(sqlite3.connect(self.file)) as db:
            db.executescript("DROP TABLE units")
        with self.assertRaisesRegex(ValueError, "Invalid Product Support"):
            live.archive(self.discover(), self.store, False)

    def test_real_app(self):
        # SUPPORT_SOURCE=../product-line-customer-support- python -m unittest test_support
        source = os.environ.get("SUPPORT_SOURCE")
        if not source:
            self.skipTest("Set SUPPORT_SOURCE to a Product Support checkout")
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
                closing(sqlite3.connect(target / "data" / backup.SUPPORT_DB)) as new:
            for table in ("products", "units", "customers", "cases", "entries", "activity", "users"):
                query = f"SELECT * FROM {table}"
                self.assertEqual(old.execute(query).fetchall(), new.execute(query).fetchall())
            self.assertTrue(new.execute("SELECT count(*) FROM cases").fetchone()[0])
