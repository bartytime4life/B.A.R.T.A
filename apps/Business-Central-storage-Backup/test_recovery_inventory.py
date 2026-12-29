import zipfile
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import live
from recovery_inventory import gaps, inspect_archive


class RecoveryInventory(unittest.TestCase):
    def setUp(self):
        db = [*live.SITE_APPS, live.MAINTENANCE, live.SAFETY, live.TRAINING_DB,
              live.PAYROLL_DB, live.PORTAL_DB, live.SUPPORT_DB, *live.LAUNCHER_DATABASES,
              "site/ledger/books/example.sqlite3"]
        files = [*db, "site/site.json", "site/outbox/example.json", "portal/files/picture.png",
                 "central/registration.json", "central/config/status.json", "central/updates/installed.json"]
        self.info = dict(entries=dict.fromkeys(files, "fixture"), databases=db,
                         projects=list(live.PROJECTS), utc="fixture")

    def test_verified_partial_archive(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work).resolve()
            store = root / "store"
            store.mkdir()
            project = root / "sales"
            project.mkdir()
            (project / "README.md").write_text("sample")
            archive, _ = live.archive({"projects/Sales": project}, store, False)
            before = list(store.iterdir())
            report = inspect_archive(archive)
            self.assertEqual(report["decision"], "HOLD")
            self.assertIn("sales/sales.sqlite", report["missing"])
            self.assertEqual(list(store.iterdir()), before)

    def test_every_database_required_even_if_file_exists(self):
        self.assertEqual(gaps(self.info), [])
        for name in self.info["databases"]:
            with self.subTest(name=name):
                self.assertTrue(gaps(dict(self.info, databases=set(self.info["databases"]) - {name})))

    def test_empty_directories_are_insufficient(self):
        entries = self.info["entries"]
        del entries["portal/files/picture.png"], entries["site/outbox/example.json"]
        entries.update({"portal/files": None, "site/outbox": None})
        self.assertEqual(len(gaps(self.info)), 2)

    def test_override_precedence(self):
        self.info["entries"]["overrides/desk.sqlite"] = "fixture"
        self.assertEqual(gaps(self.info), ["overrides/desk.sqlite"])
        self.info["databases"].append("overrides/desk.sqlite")
        self.assertEqual(gaps(self.info), [])
        self.info["entries"]["overrides/ledger"] = None
        self.assertEqual(len(gaps(self.info)), 2)

    def test_inventory_cannot_lift_hold(self):
        with tempfile.TemporaryDirectory() as work, patch.object(live, "unpack", return_value=self.info):
            path = Path(work) / "fixture"
            path.touch()
            self.assertEqual(inspect_archive(path)["decision"], "HOLD")
            with patch("recovery_inventory.digest", side_effect=["first", "changed"]):
                with self.assertRaisesRegex(ValueError, "changed"):
                    inspect_archive(path)

    def test_corrupt_archive_fails_and_cleans_up(self):
        with tempfile.TemporaryDirectory() as work:
            path = Path(work) / "bad.zip"
            path.write_bytes(b"truncated")
            with self.assertRaises(zipfile.BadZipFile):
                inspect_archive(path)
            self.assertEqual(list(path.parent.iterdir()), [path])

    def test_missing_project_and_central_settings(self):
        self.info["projects"].remove("Operations")
        del self.info["entries"]["central/config/status.json"]
        self.assertEqual(gaps(self.info), ["Project folder: Operations", "central/config/status.json"])
