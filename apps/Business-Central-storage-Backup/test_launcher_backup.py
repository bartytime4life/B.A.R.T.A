"""Central recovery of the two persistent launcher workspaces, using fictional data."""
import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

import live


class LauncherRecovery(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.base = self.home / "apps"
        self.base.mkdir()
        (self.base / "Operations").mkdir()
        self.store = self.home / "archives"
        self.store.mkdir()

    def database(self, label):
        folder, filename = live.LAUNCHER_DATABASES[label]
        source = self.home / ".barta" / folder / filename
        source.parent.mkdir(parents=True)
        with closing(sqlite3.connect(source)) as db:
            db.executescript("PRAGMA journal_mode=WAL; CREATE TABLE tickets (id INTEGER PRIMARY KEY, data TEXT NOT NULL);")
            db.execute("INSERT INTO tickets VALUES (1, ?)", (json.dumps({"title": "Fictional " + folder, "history": [{"note":"Initial"}, {"note":"Follow-up"}]}),))
            db.commit()
        return source

    def test_never_opened_workspaces_are_optional(self):
        paths = live.discover(self.base, self.home, {})
        self.assertTrue(set(paths).isdisjoint(live.LAUNCHER_DATABASES))

    def test_verified_restore_and_missing_source(self):
        sources = {label: self.database(label) for label in live.LAUNCHER_DATABASES}
        for source in sources.values():
            source.with_name("unrelated.txt").write_text("not a record")
        paths = live.discover(self.base, self.home, {})
        self.assertEqual({k: paths[k] for k in sources}, sources)
        # A committed update in an open WAL is included, without altering the live original.
        label, source = next(iter(sources.items()))
        with closing(sqlite3.connect(source)) as db:
            db.execute("INSERT INTO tickets VALUES (2, ?)", (json.dumps({"title":"Fictional live update","history":[]}),))
            db.commit()
            package, info = live.archive(paths, self.store, False)
            self.assertEqual(db.execute("SELECT count(*) FROM tickets").fetchone()[0], 2)
        self.assertEqual(set(info["databases"]), set(sources))
        trial = self.home / "trial"
        live.unpack(package, trial)
        for k, source in sources.items():
            restored = trial / "data" / k
            self.assertFalse(restored.with_name("unrelated.txt").exists())
            with closing(sqlite3.connect(restored)) as db:
                rows = [json.loads(row[0]) for row in db.execute("SELECT data FROM tickets ORDER BY id")]
                self.assertEqual(len(rows), 2 if k == label else 1)
                self.assertEqual(len(rows[0]["history"]), 2)
        with closing(sqlite3.connect(sources[label])) as db:
            db.execute("DELETE FROM tickets")
            db.commit()
        with closing(sqlite3.connect(trial / "data" / label)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM tickets").fetchone()[0], 2)
        with self.assertRaisesRegex(ValueError, "Unverified launcher database"):
            live.validate(trial / "data", {**info, "databases": []})
        sources[label].unlink()
        with self.assertRaisesRegex(ValueError, "Previously protected databases missing"):
            live.archive(live.discover(self.base, self.home, {}), self.store, False, info["databases"])
        self.assertEqual(list(self.store.glob("Central-*.zip")), [package])

    def test_invalid_record_and_schema_are_rejected(self):
        label = next(iter(live.LAUNCHER_DATABASES))
        source = self.database(label)
        with closing(sqlite3.connect(source)) as db:
            db.execute("UPDATE tickets SET data='invalid json'")
            db.commit()
        with self.assertRaisesRegex(ValueError, "Invalid launcher record"):
            live.archive(live.discover(self.base, self.home, {}), self.store, False)
        with closing(sqlite3.connect(source)) as db:
            db.execute("DROP TABLE tickets")
            db.commit()
        with self.assertRaisesRegex(ValueError, "Invalid launcher database schema"):
            live.archive(live.discover(self.base, self.home, {}), self.store, False)
        self.assertFalse(list(self.store.glob("Central-*.zip")))

    def test_secondary_requires_explicit_expanded_scope(self):
        for label in live.LAUNCHER_DATABASES:
            self.database(label)
        paths = live.discover(self.base, self.home, {})
        package, _ = live.archive(paths, self.store, False)
        destination = self.home / "disposable-secondary"
        destination.mkdir()
        options = {"OneDrive": str(destination)}
        self.assertIn("Failed:", live.secondary(package, options, paths, includes_launcher=True)["OneDrive"])
        self.assertEqual(list(destination.iterdir()), [])
        self.assertEqual(live.secondary(package, options, paths, includes_launcher=True, allow_launcher=True),
                         {"OneDrive": "Verified in sync folder"})
        self.assertEqual((destination / "Central Storage Backups" / package.name).read_bytes(), package.read_bytes())

    def test_links_rejected(self):
        label = next(iter(live.LAUNCHER_DATABASES))
        source = self.database(label)
        moved = source.with_name("linked.sqlite")
        source.rename(moved)
        try:
            source.symlink_to(moved)
        except OSError:
            self.skipTest("Symlinks unavailable")
        with self.assertRaisesRegex(ValueError, "Linked path"):
            live.discover(self.base, self.home, {})
