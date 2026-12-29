import json
import sqlite3
from contextlib import closing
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
        files = [*db, "site/site.json", "site/outbox/shipping/manifest.json",
                 "site/outbox/shipping/shipping.shipment.000001.jsonl", "portal/files/" + "a" * 20,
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
        del entries["portal/files/" + "a" * 20], entries["site/outbox/shipping/manifest.json"]
        entries.update({"portal/files": None, "site/outbox": None})
        self.assertEqual(len(gaps(self.info)), 2)
        entries.update({"portal/files/placeholder.txt": "fixture", "site/outbox/other": "fixture"})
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


class LinkedRecovery(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.store = self.root / 'store'
        self.store.mkdir()

    def test_legacy_archive_without_project_list(self):
        paths = {}
        for name in live.CORE_PROJECTS:
            folder = self.root / name
            folder.mkdir()
            paths['projects/' + name] = folder
        archive, _ = live.archive(paths, self.store, False)
        legacy = self.store / 'old.zip'
        with zipfile.ZipFile(archive) as src, zipfile.ZipFile(legacy, 'x') as dest:
            for name in src.namelist():
                data = src.read(name)
                if name == 'manifest.json':
                    meta = json.loads(data)
                    del meta['projects']
                    data = json.dumps(meta)
                dest.writestr(name, data)
        report = inspect_archive(legacy, 'fixture')
        self.assertEqual(len(report['coverage']), 16)
        self.assertNotIn('Project folder: Sales', report['missing'])
        self.assertIn('Project folder: Payroll', report['missing'])
        self.assertEqual(report['decision'], 'HOLD')
        self.assertEqual(report['source_revision_supplied'], 'fixture')

    def test_portal_requires_a_matching_item_and_picture(self):
        project = self.root / 'app'
        project.mkdir()
        folder = self.root / 'files'
        folder.mkdir()
        file = self.root / 'portal.sqlite'
        paths = {'projects/Employee Portal': project, live.PORTAL_DB: file, live.PORTAL_FILES: folder}
        key = 'a' * 20
        payload = b'GIF89a' + bytes(16)
        (folder / 'placeholder.txt').write_bytes(payload)
        with closing(sqlite3.connect(file)) as db:
            db.execute('CREATE TABLE records(kind,id,value)')
            meta = dict(id=key, size=len(payload), type='image/gif', image=True)
            db.execute("INSERT INTO records VALUES('file',?,?)", (key, json.dumps(meta)))
            db.commit()

        def check(expected):
            # Separate stores also avoid reusing any earlier receipt.
            store = self.root / str(len(list(self.root.iterdir())))
            store.mkdir()
            path, _ = live.archive(paths, store, False)
            row = inspect_archive(path)['coverage']['Employee Portal']
            self.assertTrue(row['verified_copy'])
            self.assertIsNone(row['restored'])
            self.assertEqual(row['linked_evidence'], expected)

        check(False)
        (folder / key).write_bytes(payload)
        check(False)
        with closing(sqlite3.connect(file)) as db:
            db.execute("INSERT INTO records VALUES('item','entry',?)", (json.dumps(dict(data=dict(photo=key))),))
            db.commit()
        check(True)
        (folder / key).write_bytes(b'X' * len(payload))
        check(False)
        (folder / key).unlink()
        check(False)

    def test_shipping_checks_site_journal_and_restored_lines(self):
        from recovery_inventory import shipments
        site = self.root / 'site'
        out = site / 'outbox/shipping'
        out.mkdir(parents=True)
        (site / 'shipping').mkdir()
        (site / 'site.json').write_text('{"site":"sample"}')
        name = 'shipping.shipment.000001.jsonl'
        batch = out / name
        envelope = dict(site='sample', spec='0.2.3', module='shipping')
        record = dict(id='SH-1', status='shipped', lines=[dict(qty=2)])
        body = json.dumps(dict(envelope, type='shipment', id=record['id'], record=record)) + '\\n'
        batch.write_bytes(body.encode())
        meta = dict(name=name, sha256=live.digest(batch), records=1, bytes=len(body))
        manifest = out / 'manifest.json'
        manifest.write_text(json.dumps(dict(envelope, files=[meta])))
        db_path = site / 'shipping/shipping.sqlite'
        with closing(sqlite3.connect(db_path)) as db:
            db.execute('CREATE TABLE shipment(data)')
            db.execute('CREATE TABLE outbox_file(type,seq,site,spec,bytes,sha256,records,written,body)')
            db.execute('INSERT INTO shipment VALUES(?)', (json.dumps(record),))
            db.execute("INSERT INTO outbox_file VALUES('shipment',1,'sample','0.2.3',?,?,1,1,?)",
                       (len(body), meta['sha256'], body))
            db.commit()
        self.assertTrue(shipments(self.root))
        (site / 'site.json').write_text('{"site":"other"}')
        self.assertFalse(shipments(self.root))
        (site / 'site.json').write_text('{"site":"sample"}')
        batch.write_bytes(body.replace('"qty": 2', '"qty": 3').encode())
        self.assertFalse(shipments(self.root))
        batch.write_bytes(body.encode())
        with closing(sqlite3.connect(db_path)) as db:
            db.execute('DELETE FROM shipment')
            db.commit()
        self.assertFalse(shipments(self.root))
        manifest.write_text(json.dumps(dict(envelope, files=[])))
        self.assertFalse(shipments(self.root))

    def test_placeholders_cannot_complete_coverage(self):
        from recovery_inventory import coverage
        for name in ('portal/files/unused', 'site/outbox/shipping/manifest.json'):
            path = self.root / name
            path.parent.mkdir(parents=True)
            path.write_text('{}')
        missing = []
        matrix = coverage(self.root, dict(entries={}, databases=[]), missing)
        for key in ('Employee Portal', 'Shipping & Receiving'):
            self.assertFalse(matrix[key]['linked_evidence'])
            self.assertIn(key + ' linked evidence', missing)
