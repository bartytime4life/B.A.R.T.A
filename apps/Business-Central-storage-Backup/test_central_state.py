import json
import os
from pathlib import Path
import sqlite3
import tempfile
import unittest
from contextlib import closing
from unittest.mock import patch
from zipfile import ZipFile

import central_state
import draft_history
import live


class CentralRecovery(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name).resolve()
        self.store = self.root / "Central Storage Backups"
        self.store.mkdir()
        self.updates = self.root / "Programs/Business Suite/Updates"
        self.updates.mkdir(parents=True)
        self.paths = {"projects/Sales": self.root / "Sales"}
        (self.root / "Sales").mkdir()
        (self.root / "Sales/server.mjs").write_text("test")
        self.env = {"LOCALAPPDATA": str(self.root), "SAFETY_HOME": "example", "OTHER_SETTING": "omitted"}
        (self.store / "cloud.json").write_text("{}")
        (self.store / "apps.json").write_text('{"Sales":"example"}')
        (self.store / "draft-verification.json").write_text('{"retry":[]}')
        (self.updates / "installed.json").write_text('{"apps":{"Central-storage-backup":{}}}')
        (self.updates / "updater.py").write_text("# example")
        for name in ("running.lock", "old.zip", "random.tmp", "ignored.xml", "status.json"):
            (self.store / name).write_text("omit")
        self.original = central_state.snapshot

    def archive(self, previous=(), tasks=True, previous_db=()):
        def export(target):
            if tasks:
                xml = ('<Task xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">'
                       '<Actions><Exec><Arguments>"updater.py"</Arguments></Exec></Actions></Task>')
                (target / "updates.xml").write_text(xml)

        def capture(*args):
            return self.original(*args, env=self.env, exporter=export)
        with patch.object(central_state, "snapshot", capture):
            return live.archive(self.paths, self.store, False, previous_db, central_previous=previous)

    def test_roundtrip(self):
        draft_history.record(self.store, "test", 100, {"Sales": ["draft"]}, set(), set(), "")
        with closing(sqlite3.connect(self.store / "draft-history.sqlite3")) as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.execute("UPDATE incidents SET retries=7")
            db.commit()
            db.execute("UPDATE incidents SET retries=8")
            package, info = self.archive()
        root = self.root / "trial"
        live.unpack(package, root)
        target = root / "data/central"
        self.assertEqual((target / "config/apps.json").read_bytes(), (self.store / "apps.json").read_bytes())
        self.assertTrue((target / "updates/installed.json").exists())
        self.assertTrue((target / "tasks/updates.xml").exists())
        self.assertTrue((target / "program/live.py").exists())
        self.assertEqual(json.loads((target / "registration.json").read_bytes())["environment"],
                         {"SAFETY_HOME": "example"})
        with closing(sqlite3.connect(target / "config/draft-history.sqlite3")) as db:
            self.assertEqual(db.execute("SELECT retries FROM incidents").fetchone(), (7,))
        baseline = json.loads((target / "config/status.json").read_bytes())
        self.assertEqual(baseline["databases"],info["databases"])
        self.assertNotIn("last", baseline)
        with ZipFile(package) as archive:
            self.assertFalse(any(p.endswith((".tmp", ".lock", ".zip", "ignored.xml"))
                                 for p in archive.namelist()))
        (target / "config/apps.json").write_text("{}")
        with self.assertRaisesRegex(ValueError, "checksum"):
            live.validate(root / "data", info)

    def test_replacement_scripts_without_credentials(self):
        folder = self.root / "Barta Training"
        folder.mkdir()
        (folder / "Open-Training.ps1").write_text("# this PC's launcher")
        (folder / "TrainingLink.xml").write_text("excluded")
        private = self.root / "Business Suite/Private"
        private.mkdir(parents=True)
        (private / "Start-Suite.ps1").write_text("# this PC's startup")
        for name in ("Maintenance.xml", "Sales-Export.xml", "Suite-status.json"):
            (private / name).write_text("excluded")
        package, info = self.archive()
        live.unpack(package, self.root / "replacement")
        base = self.root / "replacement/data/central"
        self.assertEqual([p.name for p in (base / "training-startup").iterdir()], ["Open-Training.ps1"])
        self.assertEqual([p.name for p in (base / "startup").iterdir()], ["Start-Suite.ps1"])
        for name in central_state.REPLACEMENT:
            self.assertEqual((base / "program" / name).read_bytes(), (central_state.HERE / name).read_bytes())
        # Neither an old archive nor a PC without these scripts is refused.
        self.assertFalse([name for name in info["central_files"] if "Start-Suite" in name or "Open-Training" in name])

    def test_missing_sources(self):
        _, info = self.archive()
        with self.assertRaisesRegex(ValueError, "Previously protected Central"):
            self.archive(info["central_files"], tasks=False)
        (self.store / "apps.json").unlink()
        with self.assertRaisesRegex(ValueError, "Previously protected Central"):
            self.archive(info["central_files"])
        with self.assertRaisesRegex(ValueError, "databases missing"):
            self.archive(previous_db=[central_state.HISTORY])

    def test_invalid_metadata(self):
        (self.store / "cloud.json").write_text("[]")
        with self.assertRaisesRegex(ValueError, "Invalid settings"):
            self.archive()
        self.assertFalse(list(self.store.glob("Central-*.zip")))

    def test_legacy(self):
        package, info = live.archive(self.paths, self.store, False)
        self.assertNotIn("central_files", info)
        live.unpack(package, self.root / "prior")


if __name__ == "__main__":
    unittest.main()
