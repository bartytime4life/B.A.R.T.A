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


class Safety(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=Path.cwd())
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name).resolve()
        self.app = self.home / "compliance-safety-main"
        self.app.mkdir()
        (self.app / "server.mjs").touch()
        self.store = self.home / "Central Storage Backups"
        self.store.mkdir()
        self.file = self.home / "Business Suite Data/Safety/safety.sqlite"

    def create(self):
        self.file.parent.mkdir(parents=True)
        with closing(sqlite3.connect(self.file)) as db:
            db.executescript("CREATE TABLE register(id INTEGER PRIMARY KEY, version INTEGER, data TEXT);"
                             """INSERT INTO register VALUES(1,1,'{"rows":[{"id":"CS-0001"}],"events":[]}');""")

    def test_default_and_missing(self):
        paths = live.discover(self.home, self.home, {})
        self.assertEqual(paths, {"projects/Compliance & Safety": self.app})
        self.create()
        paths = live.discover(self.home, self.home, {})
        self.assertEqual(paths[backup.SAFETY], self.file)
        package, info = live.archive(paths, self.store, False)
        target = self.home / "restore"
        live.unpack(package, target)
        with closing(sqlite3.connect(target / "data" / backup.SAFETY)) as db:
            self.assertIn("CS-0001", db.execute("SELECT data FROM register").fetchone()[0])
        self.file.unlink()
        with self.assertRaisesRegex(ValueError, "databases missing"):
            live.archive(live.discover(self.home, self.home, {}), self.store, False, info["databases"])

    def test_custom_task_and_offline(self):
        self.file = self.home / "private/safety.sqlite"
        self.create()
        env = {"SAFETY_HOME": str(self.file.parent)}
        with patch.object(live, "BASE", self.home), patch.object(live, "HOME", self.store), patch.dict(os.environ, env):
            live.register_project("Compliance & Safety", self.app)
        self.assertEqual(live.discover(self.home, self.home, {})[backup.SAFETY], self.file)
        fixture = test_backup.Recovery()
        fixture.setUp()
        self.addCleanup(fixture.doCleanups)
        with patch.object(Path, "home", return_value=self.home):
            folder = backup.backup(fixture.store, {**fixture.env, **env})
            backup.restore(folder, self.home / "offline")
        self.assertEqual((self.home / "offline" / backup.SAFETY).read_bytes(), self.file.read_bytes())
        self.file.unlink()
        with self.assertRaisesRegex(ValueError, "Missing Safety"):
            live.discover(self.home, self.home, {})

    def test_invalid_state(self):
        self.create()
        with closing(sqlite3.connect(self.file)) as db:
            db.executescript("UPDATE register SET data='{}'")
        with self.assertRaisesRegex(ValueError, "Invalid Safety"):
            live.archive(live.discover(self.home, self.home, {}), self.store, False)
