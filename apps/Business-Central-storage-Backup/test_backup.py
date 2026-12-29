import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from contextlib import closing
from unittest.mock import patch
import backup


class Recovery(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=Path.cwd())
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name).resolve()
        self.root = self.base / "site"
        self.store = self.base / "archive"
        self.env = dict(OPERATIONS_DATA_ROOT=str(self.root), SALES_HOME=str(self.base / "sales"),
                        WORKFLOW_HOME=str(self.base / "workflow"))
        for name in ("outbox/shipping", "reconcile", "ledger/books/a.files"):
            (self.root / name).mkdir(parents=True)
        (self.root / "site.json").write_text(json.dumps(dict(site="shop", spec="0.2.3", currency="USD")))
        (self.root / "outbox/shipping/manifest.json").write_text("{}")
        (self.root / "ledger/books/a.files/receipt.pdf").write_bytes(b"receipt")
        self.book = self.root / "ledger/books/a.sqlite3"
        self.sql(self.book, "CREATE TABLE entries(id); INSERT INTO entries VALUES(77)")
        for name, tables in backup.DATABASES.items():
            path = self.base / name
            path.parent.mkdir(parents=True, exist_ok=True)
            for table in tables:
                if table == "settings":
                    self.sql(path, "CREATE TABLE settings(key,value); INSERT INTO settings VALUES('site','shop')")
                else:
                    self.sql(path, f"CREATE TABLE {table}(id); INSERT INTO {table} VALUES('a')")

    def sql(self, path, sql):
        with closing(sqlite3.connect(path)) as db:
            db.executescript(sql)
            return db.execute("SELECT count(*) FROM sessions").fetchone()[0] if not sql else None

    def test_default_sales_folder(self):
        del self.env["SALES_HOME"]
        with patch.object(backup.Path, "home", return_value=self.base):
            for name in (".company-sales", ".sales"):
                (self.base / "sales").rename(self.base / name)
                self.assertEqual(backup.sources(self.env)[1]["sales"], self.base / name)
                (self.base / name).rename(self.base / "sales")

    def test_training_offline(self):
        home = self.base / "training-profile"
        home.mkdir()
        self.env["TRAINING_HOME"] = str(home)
        with closing(sqlite3.connect(home / "training.sqlite")) as db:
            for table in backup.TRAINING_TABLES:
                db.execute(f"CREATE TABLE {table}(id)")
            db.commit()
        target = self.base / "recovered"
        backup.restore(backup.backup(self.store, self.env), target)
        self.assertEqual((target / backup.TRAINING_DB).read_bytes(), (home / "training.sqlite").read_bytes())

    def test_maintenance_offline(self):
        home = self.base / "plant"
        home.mkdir()
        self.env["CMMS_HOME"] = str(home)
        with closing(sqlite3.connect(home / "desk.sqlite")) as db:
            db.execute("CREATE TABLE desk(id,rev,data)")
            state = dict(site="pilot", assets=[], jobs=[], events=[], tickets=[], parts=[])
            db.execute("INSERT INTO desk VALUES(1,0,?)", (json.dumps(state),))
            db.commit()
        target = self.base / "recovered"
        backup.restore(backup.backup(self.store, self.env), target)
        self.assertEqual((target / backup.MAINTENANCE).read_bytes(), (home / "desk.sqlite").read_bytes())

    def test_roundtrip(self):
        folder = backup.backup(self.store, self.env)
        target = self.base / "recovered"
        self.assertEqual(backup.restore(folder, target), "shop")
        for name, tables in backup.DATABASES.items():
            if "sessions" in tables:
                self.assertEqual(self.sql(self.base / name, ""), 1)
                self.assertEqual(self.sql(target / name, ""), 0)
        self.assertEqual((target / "site/ledger/books/a.files/receipt.pdf").read_bytes(), b"receipt")
        self.assertTrue((target / "site/reconcile").is_dir())
        self.assertEqual(self.book.read_bytes(), (target / "site/ledger/books/a.sqlite3").read_bytes())
        with self.assertRaises(ValueError):
            backup.restore(folder, target)
        (folder / "data/site/outbox/shipping/manifest.json").write_text("changed")
        with self.assertRaisesRegex(ValueError, "checksum"):
            backup.restore(folder, self.base / "second")

    def test_missing_book(self):
        self.book.unlink()
        with self.assertRaisesRegex(ValueError, "Missing Ledger"):
            backup.backup(self.store, self.env)

    def test_mismatch(self):
        self.sql(self.base / "sales/sales.sqlite", "UPDATE settings SET value='other'")
        with self.assertRaisesRegex(ValueError, "Wrong or unbound"):
            backup.backup(self.store, self.env)

    def test_override(self):
        db = self.base / "custom.db"
        (self.root / "desk/desk.sqlite").rename(db)
        self.env["DESK_DB"] = str(db)
        folder = backup.backup(self.store, self.env)
        self.assertEqual(db.read_bytes(), (folder / "data/site/desk/desk.sqlite").read_bytes())

    def test_shared_csv_and_wal_mode(self):
        csv = self.root / "exports/orders.csv"
        csv.parent.mkdir()
        csv.write_text("number")
        self.env["WORKFLOW_SALES_CSV"] = str(csv)
        self.sql(self.root / "shipping/shipping.sqlite", "PRAGMA journal_mode=WAL")
        folder = backup.backup(self.store, self.env)
        self.assertEqual((folder / "data/inputs/sales.csv").read_text(), "number")
        backup.verify(folder)

    def test_active(self):
        (self.root / "desk/desk.sqlite-wal").write_bytes(b"active")
        with self.assertRaisesRegex(ValueError, "Active journal"):
            backup.backup(self.store, self.env)

    def test_journal_left_by_a_closed_app(self):
        source = self.root / "desk/desk.sqlite"
        with closing(sqlite3.connect(source)) as db:
            # Sales and Workflow lock their databases this way.
            db.execute("PRAGMA locking_mode=EXCLUSIVE")
            db.execute("CREATE TABLE extra(n)")
            db.execute("INSERT INTO extra VALUES(1)")
            db.commit()
            left = Path(str(source) + "-journal").read_bytes()
        journal = Path(str(source) + "-journal")
        journal.write_bytes(left)
        self.assertTrue(left and not any(left[:28]))
        folder = backup.backup(self.store, self.env)
        backup.verify(folder)
        self.assertEqual(journal.read_bytes(), left)
        self.assertFalse(list(folder.rglob("*-journal")))

    def test_unfinished_journal(self):
        for name in ("desk/desk.sqlite-journal", "ledger/directory.sqlite3-journal"):
            journal = self.root / name
            journal.write_bytes(bytes.fromhex("d9d505f920a163d7") + bytes(504))
            with self.assertRaisesRegex(ValueError, "Active journal"):
                backup.backup(self.store, self.env)
            journal.unlink()

    def test_overlap(self):
        with self.assertRaisesRegex(ValueError, "Overlapping"):
            backup.backup(self.root / "archive", self.env)
