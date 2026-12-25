"""The shared folder can be Business Suite Data itself, where five apps keep their own records by default."""
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
import sqlite3
import unittest

import backup
import live
import test_backup
import test_payroll
import test_portal

RECORDS = {
    backup.TRAINING_DB: ("Training", "".join(f"CREATE TABLE {t}(id);" for t in sorted(backup.TRAINING_TABLES))),
    backup.SAFETY: ("Safety", "CREATE TABLE register(id INTEGER PRIMARY KEY, version INTEGER, data TEXT);"
                              """INSERT INTO register VALUES(1,1,'{"rows":[],"events":[]}');"""),
    backup.PAYROLL_DB: ("Payroll", test_payroll.SCHEMA),
    backup.SUPPORT_DB: ("Support", "".join(f"CREATE TABLE {t}(id);" for t in sorted(backup.SUPPORT_TABLES))),
    backup.PORTAL_DB: ("Portal", test_portal.SCHEMA),
}
SETTINGS = {"TRAINING_HOME": "Training", "SAFETY_HOME": "Safety", "PAYROLL_HOME": "Payroll",
            "SUPPORT_HOME": "Support", "PORTAL_HOME": "Portal"}


class SharedFolder(test_backup.Recovery):
    def setUp(self):
        super().setUp()
        self.home = self.base / "home"
        self.shared = self.home / "Business Suite Data"
        self.home.mkdir()
        self.root.rename(self.shared)
        self.root = self.shared
        self.env = {**self.env, "OPERATIONS_DATA_ROOT": str(self.shared)}
        self.archives = self.home / "Central Storage Backups"
        self.archives.mkdir()
        (self.home / live.REPO_NAMES[live.TRAINING]).mkdir()
        for name, (folder, schema) in RECORDS.items():
            file = self.shared / folder / Path(name).name
            file.parent.mkdir()
            with closing(sqlite3.connect(file)) as db:
                db.executescript(schema)
        (self.shared / "Portal/files").mkdir()
        (self.shared / "Portal/files/abc123").write_bytes(b"made-up notice")

    def test_live_backup_and_restore(self):
        paths = live.discover(self.home, self.home, self.env)
        self.assertEqual(paths["site"], self.shared)
        # Open for writing, as a running app has it.
        with closing(sqlite3.connect(self.shared / "Payroll/payroll.sqlite")) as db:
            db.executescript("PRAGMA journal_mode=WAL; INSERT INTO employees VALUES(2,'Second Person');")
            package, info = live.archive(paths, self.archives, False)
        for name, (folder, _) in RECORDS.items():
            self.assertEqual([n for n in info["entries"] if n.endswith("/" + Path(name).name)], [name])
            self.assertIn(name, info["databases"])
            self.assertFalse([n for n in info["entries"] if n.startswith("site/" + folder)])
        self.assertIn("site/desk/desk.sqlite", info["databases"])
        target = self.home / "restore"
        live.unpack(package, target)
        self.assertEqual((target / "data/portal/files/abc123").read_bytes(), b"made-up notice")
        with closing(sqlite3.connect(target / "data" / backup.PAYROLL_DB)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM employees").fetchone(), (2,))

    def test_stopped_backup_and_restore(self):
        env = {**self.env, **{key: str(self.shared / folder) for key, folder in SETTINGS.items()}}
        with patch.object(Path, "home", return_value=self.home):
            folder = backup.backup(self.store, env)
            backup.restore(folder, self.base / "offline")
        for name, (app, _) in RECORDS.items():
            self.assertEqual((self.base / "offline" / name).read_bytes(),
                             (self.shared / app / Path(name).name).read_bytes())

    def test_other_folders_still_refused(self):
        inside = self.shared / "desk/pay"
        inside.mkdir()
        (self.shared / "Payroll/payroll.sqlite").rename(inside / "payroll.sqlite")
        with self.assertRaisesRegex(ValueError, "Overlapping"):
            live.discover(self.home, self.home, {**self.env, "PAYROLL_HOME": str(inside)})


# Only this file's own tests, not the ones the fixture brings.
def load_tests(loader, tests, pattern):
    return unittest.TestSuite(SharedFolder(name) for name in vars(SharedFolder) if name.startswith("test_"))


if __name__ == "__main__":
    unittest.main()
