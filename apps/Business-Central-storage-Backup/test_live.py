import json
import sqlite3
import sys
import tempfile
import unittest
import threading
from pathlib import Path
from contextlib import closing
from unittest.mock import Mock, patch
from contextlib import nullcontext
import live
import test_backup


class BackupLock(unittest.TestCase):
    def setUp(self):
        self.lock = self.enterContext(tempfile.TemporaryFile())
        self.crt = Mock()
        self.enterContext(patch.dict("sys.modules", msvcrt=self.crt))
        self.enterContext(patch.object(live.sys, "platform", "win32"))
        self.sleep = self.enterContext(patch("live.time.sleep"))

    def test_waits_for_startup_backup(self):
        self.crt.locking.side_effect = [PermissionError(), None]
        live.acquire_backup_lock(self.lock)
        self.sleep.assert_called_once_with(1)
        self.assertEqual(self.crt.locking.call_count, 2)

    def test_busy_timeout_preserves_previous_status(self):
        self.crt.locking.side_effect = PermissionError()
        with tempfile.TemporaryDirectory() as tmp, patch.object(live, "HOME", Path(tmp)):
            status = live.HOME / "status.json"
            status.write_bytes(b'{"result":"previous"}')
            with patch("live.time.monotonic", side_effect=[0, 120]), patch("live.archive") as archive:
                with self.assertRaisesRegex(TimeoutError, "backup lock unavailable"):
                    live.run()
                archive.assert_not_called()
            self.assertEqual(status.read_bytes(), b'{"result":"previous"}')
        self.sleep.assert_not_called()

    def test_other_io_errors_are_not_retried(self):
        self.crt.locking.side_effect = OSError("disk failure")
        with self.assertRaisesRegex(OSError, "disk failure"):
            live.acquire_backup_lock(self.lock)
        self.sleep.assert_not_called()


@unittest.skipIf(sys.platform == "win32", "Windows locks differently")
class LinuxBackup(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(live, "HOME", self.home))

    def test_one_backup_at_a_time(self):
        path = self.home / "running.lock"
        with path.open("a+b") as first, path.open("a+b") as second:
            live.acquire_backup_lock(first)
            with self.assertRaisesRegex(TimeoutError, "backup lock unavailable"):
                live.acquire_backup_lock(second, timeout=0)
        with path.open("a+b") as third:
            live.acquire_backup_lock(third, timeout=0)

    def test_run_copies_open_databases_without_a_volume_snapshot(self):
        with patch.object(live, "discover", return_value={}), \
                patch.object(live, "archive", side_effect=ValueError("stop here")) as archive:
            with self.assertRaisesRegex(ValueError, "stop here"):
                live.run()
        self.assertIs(archive.call_args.args[2], False)
        self.assertIsNone(archive.call_args.kwargs["central_previous"])
        self.assertEqual(live.load(self.home / "status.json")["result"], "Failed: stop here")


class Online(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory(dir=Path.cwd())
        self.addCleanup(t.cleanup)
        self.base = Path(t.name)
        self.store = self.base / "private"
        self.store.mkdir()
        for name in live.PROJECTS:
            (self.base / name).mkdir()
        # An empty folder with one of these names is not the app.
        for name in (live.PAYROLL, live.PORTAL):
            (self.base / name / "server.mjs").touch()
        self.paths = live.discover(self.base, self.base, {})
        self.db = self.base / "Purchasing Manager/purchasing.sqlite"
        with closing(sqlite3.connect(self.db)) as db:
            db.executescript("PRAGMA journal_mode=WAL; CREATE TABLE counts(n); INSERT INTO counts VALUES(0); "
                             "CREATE TABLE sessions(id); INSERT INTO sessions VALUES(1);")

    def test_draft_backup_and_drive_recovery(self):
        drafts = live.suite_drafts
        other = self.base / "second-pc"
        drive = self.base / "drive"
        drive.mkdir()
        drafts.connect(drive, self.store)
        drafts.connect(drive, other)
        user = ["Sales", "user", "sales", "site"]
        slot = "1-2-3-4"
        entry = {"items": [{"value": "unposted"}], "time": 1000, "app": "Sales"}
        drafts.exchange(user, {"slot": slot, "entry": entry}, self.store)
        package, info = live.archive(self.paths, self.store, False)
        self.assertEqual(info["drafts"], 1)
        unpacked = self.base / "unpacked"
        live.unpack(package, unpacked)
        self.assertEqual(list(drafts.records(unpacked/"data/drafts").values()), [entry])
        self.assertFalse(drafts.exchange(["Sales", "other"], {}, other)["entries"])
        self.assertEqual(drafts.exchange(user, {}, other)["entries"][slot], entry)
        drafts.exchange(user, {"slot":slot,"entry":{"time":1100,"deleted":True}}, other)
        drafts.exchange(user, {"slot":slot,"entry":entry}, self.store)
        self.assertTrue(drafts.exchange(user, {}, self.store)["entries"][slot]["deleted"])
        drive.rename(self.base/"offline")
        drafts.exchange(user, {"slot":slot,"entry":dict(entry,time=1200)}, other)
        (self.base/"offline").rename(drive)
        drafts.sync(other)
        self.assertEqual(drafts.exchange(user, {}, self.store)["entries"][slot]["time"],1200)

    def test_maintenance_registration_and_online_recovery(self):
        folder = self.base / "Maintenance"
        (folder / "server.mjs").touch()
        location = self.base / "Plant records"
        location.mkdir()
        (location / "private.txt").touch()
        env = {"CMMS_HOME": str(location)}
        with patch.object(live, "BASE", self.base), patch.object(live, "HOME", self.base / "Central Storage Backups"), \
                patch.dict(live.os.environ, env):
            live.register_project("Maintenance", folder)
        with self.assertRaisesRegex(ValueError, "Missing Maintenance"):
            live.discover(self.base, self.base, {})
        source = location / "desk.sqlite"
        state = dict(site="plant", assets=[], jobs=[{"id": "WO-12"}], events=[], tickets=[], parts=[])
        with closing(sqlite3.connect(source)) as db:
            db.executescript("PRAGMA journal_mode=WAL; CREATE TABLE desk(id,rev,data);")
            db.execute("INSERT INTO desk VALUES(1,7,?)", (live.json.dumps(state),))
            db.commit()
            paths = live.discover(self.base, self.base, {})
            self.assertEqual(paths[live.MAINTENANCE], source)
            package, info = live.archive(paths, self.store, False)
            self.assertIn(live.MAINTENANCE, info["databases"])
            db.execute("UPDATE desk SET data='{}'")
            db.commit()
            with self.assertRaisesRegex(ValueError, "Invalid Maintenance"):
                live.archive(paths, self.store, False)
        target = self.base / "trial"
        live.unpack(package, target)
        self.assertFalse((target / "data/maintenance/private.txt").exists())
        with closing(sqlite3.connect(target / "data" / live.MAINTENANCE)) as db:
            self.assertEqual(live.json.loads(db.execute("SELECT data FROM desk").fetchone()[0]), state)
        with self.assertRaisesRegex(ValueError, "disagrees"):
            live.discover(self.base, self.base, {"CMMS_HOME": str(self.base)})

    def test_maintenance_default_and_legacy(self):
        root = self.base / "separate"
        for name in live.CORE_PROJECTS:
            (root / name).mkdir(parents=True)
        package, _ = live.archive(live.discover(root, root, {}), self.store, False)
        target = self.base / "legacy"
        info = live.unpack(package, target)
        del info["projects"]
        live.validate(target / "data", info)
        db = root / ".maintenance-desk/desk.sqlite"
        db.parent.mkdir()
        db.touch()
        self.assertEqual(live.discover(root, root, {})[live.MAINTENANCE], db)

    def test_existing_desk_monitor(self):
        monitor = self.base / "ProductionDemandDesk"
        monitor.mkdir()
        old = self.base / "Other desk"
        old.mkdir()
        (old / "server.cjs").touch()
        (old / "unrelated.txt").write_text("private")
        with closing(sqlite3.connect(old / "desk.sqlite")) as db:
            db.executescript("CREATE TABLE orders(n); INSERT INTO orders VALUES(42);")
        config = monitor / "monitor-config.json"
        config.write_text(live.json.dumps({"root": str(old)}), encoding="utf-8-sig")
        env = {"LOCALAPPDATA": str(self.base)}
        paths = live.discover(self.base, self.base, env)
        self.assertEqual(paths["overrides/desk.sqlite"], old / "desk.sqlite")
        package, _ = live.archive(paths, self.store, False)
        restore = self.base / "restore"
        live.unpack(package, restore)
        with closing(sqlite3.connect(restore / "data/overrides/desk.sqlite")) as db:
            self.assertEqual(db.execute("SELECT n FROM orders").fetchone(), (42,))
        self.assertFalse(list(restore.rglob("unrelated.txt")))
        env["DESK_DB"] = str(self.db)
        self.assertEqual(live.discover(self.base, self.base, env)["overrides/desk.sqlite"], self.db)

    def test_reinstall_folder_names(self):
        (self.base / "Purchasing Manager").rename(self.base / "purchasing-manager")
        (self.base / "Shipping & Receiving").rename(self.base / "bartytime4life-Shipping---Receiving-main")
        paths = live.discover(self.base, self.base, {})
        self.assertEqual(paths["projects/Purchasing Manager"].name, "purchasing-manager")
        self.assertTrue(paths["projects/Shipping & Receiving"].name.endswith("-main"))
        (self.base / "Purchasing Manager").mkdir()
        with self.assertRaisesRegex(ValueError, "Multiple folders"):
            live.discover(self.base, self.base, {})

    def test_open_writer(self):
        stop, ready = threading.Event(), threading.Event()
        def write():
            with closing(sqlite3.connect(self.db)) as db:
                while not stop.is_set():
                    db.execute("UPDATE counts SET n=n+1")
                    db.commit()
                    ready.set()
                    stop.wait(.005)
        thread = threading.Thread(target=write)
        thread.start()
        try:
            self.assertTrue(ready.wait(3))
            package, _ = live.archive(self.paths, self.store, False)
            live.unpack(package, self.base / "restore")
            with closing(sqlite3.connect(self.base / "restore/data/projects/Purchasing Manager/purchasing.sqlite")) as db:
                self.assertGreater(db.execute("SELECT n FROM counts").fetchone()[0], 0)
                self.assertFalse(db.execute("SELECT * FROM sessions").fetchall())
            with closing(sqlite3.connect(self.db)) as db:
                self.assertEqual(db.execute("SELECT id FROM sessions").fetchone()[0], 1)
        finally:
            stop.set()
            thread.join()

    def test_one_app_then_more(self):
        root = self.base / "new-site"
        (root / "Sales").mkdir(parents=True)
        (root / "Sales/server.mjs").write_text("// example")
        site = root / "shared"
        site.mkdir()
        (site / "site.json").write_text('{"site":"shop","spec":"0.2.3","currency":"USD"}')
        paths = live.discover(root, root, {"SALES_DATA_ROOT": str(site)})
        package, info = live.archive(paths, self.store, False)
        self.assertEqual(live.unpack(package, self.base / "single")["projects"], ["Sales"])
        (root / "Workflow").mkdir()
        paths = live.discover(root, root, {})
        _, info = live.archive(paths, self.store, False, previous_projects=info["projects"])
        self.assertEqual(info["projects"], ["Sales", "Workflow"])
        (root / "Workflow").rmdir()
        with self.assertRaisesRegex(ValueError, "projects missing"):
            live.archive(live.discover(root, root, {}), self.store, False, previous_projects=info["projects"])

    def test_external_installation(self):
        base = self.base / "separate"
        base.mkdir()
        home = base / "Central Storage Backups"
        folder = self.base / "Sales"
        (folder / "server.mjs").write_text("// example")
        with patch.object(live, "BASE", base), patch.object(live, "HOME", home):
            live.register_project("Sales", folder)
            live.register_project("Sales", folder)
            self.assertEqual(live.discover(base, base, {})["projects/Sales"], folder)
            other = base / "Sales"
            other.mkdir()
            (other / "server.mjs").touch()
            with self.assertRaisesRegex(ValueError, "Another copy"):
                live.register_project("Sales", other)

    def test_training_online(self):
        home = self.base / "custom training"
        home.mkdir()
        (home / "private.txt").write_text("omit")
        folder = self.base / live.TRAINING
        (folder / "server.mjs").touch()
        with patch.object(live, "BASE", self.base), patch.object(live, "HOME", self.base / "Central Storage Backups"), \
                patch.dict(live.os.environ, TRAINING_HOME=str(home)):
            live.register_project(live.TRAINING, folder)
        file = home / "training.sqlite"
        with closing(sqlite3.connect(file)) as db:
            for table in ("people", "courses", "assignments", "records", "revision", "users"):
                db.execute(f"CREATE TABLE {table}(n)")
            db.execute("INSERT INTO records VALUES(42)")
            db.commit()
            paths = live.discover(self.base, self.base, {})
            package, info = live.archive(paths, self.store, False)
        self.assertIn(live.TRAINING_DB, info["databases"])
        recovered = self.base / "recovered"
        live.unpack(package, recovered)
        with closing(sqlite3.connect(recovered / "data" / live.TRAINING_DB)) as db:
            self.assertEqual(db.execute("SELECT n FROM records").fetchone(), (42,))
        self.assertFalse((recovered / "data/training/private.txt").exists())
        file.unlink()
        with self.assertRaisesRegex(ValueError, "Previously protected databases"):
            live.archive(live.discover(self.base, self.base, {}), self.store, False, info["databases"])

    def test_dated_copies_may_go(self):
        # Purchasing and Shipping keep 14 days, and the Demand Desk thins its copies out during the day.
        app = self.base / "rotating"
        (app / "backups").mkdir(parents=True)
        names = ["purchasing.sqlite", "backups/purchasing.sqlite.2026-12-10.sqlite", "backups/shipping.2026-12-10.sqlite",
                 "backups/desk-2026-12-10T08-00-00-000Z.sqlite", "backups/purchasing.sqlite.2026-12-24.sqlite"]
        for name in names:
            with closing(sqlite3.connect(app / name)) as db:
                db.execute("CREATE TABLE a(n)")
                db.commit()
        paths = {"projects/Purchasing Manager": app}
        _, info = live.archive(paths, self.store, False)
        self.assertEqual(len(info["databases"]), 5)
        for name in names[1:4]:
            (app / name).unlink()
        _, after = live.archive(paths, self.store, False, info["databases"], info["projects"])
        self.assertEqual(len(after["databases"]), 2)
        (app / names[0]).unlink()
        with self.assertRaisesRegex(ValueError, "Previously protected databases"):
            live.archive(paths, self.store, False, info["databases"], info["projects"])

    def test_legacy_projects(self):
        paths = {k:v for k,v in self.paths.items() if k in {"projects/" + app for app in live.CORE_PROJECTS}}
        package, info = live.archive(paths, self.store, False)
        dest = self.base / "old"
        live.unpack(package, dest)
        del info["projects"]
        live.validate(dest / "data", info)

    def test_frozen_wal(self):
        with closing(sqlite3.connect(self.db)) as db:
            db.executescript("PRAGMA locking_mode=EXCLUSIVE; UPDATE counts SET n=17; BEGIN; UPDATE counts SET n=100;")
            with patch.object(live, "shadow", return_value=nullcontext(self.paths)):
                package, _ = live.archive(self.paths, self.store, True)
            live.unpack(package, self.base / "restore")
            with closing(sqlite3.connect(self.base / "restore/data/projects/Purchasing Manager/purchasing.sqlite")) as out:
                self.assertEqual(out.execute("SELECT n FROM counts").fetchone()[0], 17)

    def test_destinations(self):
        package, _ = live.archive(self.paths, self.store, False)
        options = {name: self.base / name for name in live.PROVIDERS}
        for directory in options.values():
            directory.mkdir()
        self.assertEqual(live.secondary(package, {}, self.paths), {})
        for result in live.secondary(package, options, self.paths).values():
            self.assertIn("Verified", result)
        for folder in options.values():
            self.assertEqual((folder / "Central Storage Backups" / package.name).read_bytes(), package.read_bytes())
        options["Dropbox"] = self.base / "missing"
        options["OneDrive"] = self.base / "Sales"
        result = live.secondary(package, options, self.paths)
        self.assertIn("Failed", result["Dropbox"])
        self.assertIn("Failed", result["OneDrive"])
        self.assertTrue(package.is_file())

    def test_all_apps(self):
        fixture = test_backup.Recovery()
        fixture.setUp()
        self.addCleanup(fixture.doCleanups)
        paths = live.discover(self.base, self.base, fixture.env)
        package, info = live.archive(paths, self.store, False)
        self.assertIn("workflow/workflow.sqlite", info["databases"])
        self.assertIn("site/ledger/books/a.sqlite3", info["databases"])
        live.unpack(package, self.base / "recovery")
        with self.assertRaises(ValueError):
            live.unpack(package, self.base / "recovery")

    def test_four_publishers_without_sales_and_workflow(self):
        fixture = test_backup.Recovery()
        fixture.setUp()
        self.addCleanup(fixture.doCleanups)
        paths = live.discover(self.base, self.base, {"OPERATIONS_DATA_ROOT": str(fixture.root)})
        # Without the setting, apps that have no data yet are only listed.
        self.assertEqual(live.archive(paths, self.store, False)[1]["waiting"], ["Sales", "Workflow"])
        package, info = live.archive(paths, self.store, False, operations_site=True)
        self.assertTrue(live.unpack(package, self.base / "four")["operations_site"])
        with self.assertRaisesRegex(ValueError, "previous|missing"):
            live.archive(paths, self.store, False, ["sales/sales.sqlite"], operations_site=True)
        with self.assertRaisesRegex(ValueError, "Missing Operations site"):
            live.archive(self.paths, self.store, False, operations_site=True)
        paths["sales"] = self.base / "empty-sales"
        paths["sales"].mkdir()
        with self.assertRaisesRegex(ValueError, "Missing sales"):
            live.archive(paths, self.store, False, operations_site=True)
        del paths["sales"]
        (fixture.root / "shipping/shipping.sqlite").unlink()
        with self.assertRaisesRegex(ValueError, "Missing site/shipping"):
            live.archive(paths, self.store, False, operations_site=True)

    def test_apps_never_opened(self):
        site = self.base / "shared"
        site.mkdir()
        (site / "site.json").write_text('{"site":"shop","spec":"0.2.3","currency":"USD"}')
        env = {"SALES_DATA_ROOT": str(site), "SALES_HOME": str(self.base / "sales")}
        (self.base / "sales").mkdir()
        package, info = live.archive(live.discover(self.base, self.base, env), self.store, False)
        self.assertEqual(info["projects"], list(live.PROJECTS))
        self.assertEqual(info["waiting"], ["Sales", "Workflow", "Purchasing Manager", "Shipping & Receiving",
                                           "Production-demand-desk", "Accounting"])
        live.unpack(package, self.base / "early")
        # Sales was opened on its own before the shared folder was set, so it has no site yet.
        sales = self.base / "sales/sales.sqlite"
        with closing(sqlite3.connect(sales)) as db:
            db.executescript("CREATE TABLE settings(key,value); CREATE TABLE orders(id)")
        paths = live.discover(self.base, self.base, env)
        _, info = live.archive(paths, self.store, False)
        self.assertNotIn("Sales", info["waiting"])
        with closing(sqlite3.connect(sales)) as db:
            db.execute("INSERT INTO settings VALUES('site','another')")
            db.commit()
        with self.assertRaisesRegex(ValueError, "Wrong or unbound site"):
            live.archive(paths, self.store, False)
        sales.unlink()
        with self.assertRaisesRegex(ValueError, "Previously protected databases missing"):
            live.archive(paths, self.store, False, info["databases"])

    def test_sales_folder_names(self):
        def orders(folder):
            folder.mkdir()
            with closing(sqlite3.connect(folder / "sales.sqlite")) as db:
                db.executescript("CREATE TABLE settings(key,value); CREATE TABLE orders(id); INSERT INTO orders VALUES(1042)")
        self.assertNotIn("sales", self.paths)
        new, older = self.base / ".sales", self.base / ".company-sales"
        orders(new)
        self.assertEqual(live.discover(self.base, self.base, {})["sales"], new)
        new.rename(older)
        paths = live.discover(self.base, self.base, {})
        self.assertEqual(paths["sales"], older)
        package, info = live.archive(paths, self.store, False)
        self.assertIn("sales/sales.sqlite", info["databases"])
        live.unpack(package, self.base / "recovered")
        with closing(sqlite3.connect(self.base / "recovered/data/sales/sales.sqlite")) as db:
            self.assertEqual(db.execute("SELECT id FROM orders").fetchall(), [(1042,)])
        # An empty folder does not hide the one with orders, but two sets of orders need a decision.
        new.mkdir()
        self.assertEqual(live.discover(self.base, self.base, {})["sales"], older)
        new.rmdir()
        orders(new)
        with self.assertRaisesRegex(ValueError, "More than one Sales folder"):
            live.discover(self.base, self.base, {})
        self.assertEqual(live.discover(self.base, self.base, {"SALES_HOME": str(new)})["sales"], new)

    def test_disappearance(self):
        with self.assertRaisesRegex(ValueError, "missing"):
            live.archive(self.paths, self.store, False, ["sales/sales.sqlite"])
        self.assertFalse(list(self.store.iterdir()))


class PutBackPlan(unittest.TestCase):
    """The plan names where each recovered group belongs. It reads one file and changes nothing."""

    def setUp(self):
        self.target = Path(self.enterContext(tempfile.TemporaryDirectory()))
        (self.target / "data/central").mkdir(parents=True)
        (self.target / "data/site").mkdir()
        (self.target / "data/payroll").mkdir()
        (self.target / "data/payroll/payroll.sqlite").write_bytes(b"made-up")
        (self.target / "data/sales").mkdir()

    def note(self, **sources):
        (self.target / "data/central/registration.json").write_text(json.dumps(dict(sources=sources)), encoding="utf8")

    def test_each_group_gets_its_own_place_and_commands(self):
        home = "C:\\Users\\Sam O'Neil"
        self.note(**{"site": home + "\\Business Suite Data", "payroll/payroll.sqlite": home + "\\Business Suite Data\\Payroll\\payroll.sqlite",
                     "sales": home + "\\.sales", "workflow": home + "\\.workflow"})
        before = sorted(p.as_posix() for p in self.target.rglob("*"))
        text = "\n".join(live.plan(self.target, "20270101T000000Z"))
        self.assertEqual(sorted(p.as_posix() for p in self.target.rglob("*")), before)
        self.assertIn("Nothing has been changed", text)
        # A quote in the Windows user name is doubled, so the line still runs.
        self.assertIn("Rename-Item -LiteralPath 'C:\\Users\\Sam O''Neil\\.sales' -NewName '.sales.before-recovery-20270101T000000Z'", text)
        self.assertIn(f"Copy-Item -LiteralPath '{self.target / 'data/sales'}' -Destination 'C:\\Users\\Sam O''Neil\\.sales' -Recurse", text)
        self.assertIn("-NewName 'payroll.sqlite.before-recovery-20270101T000000Z'", text)
        self.assertIn("-wal, -shm or -journal", text)
        # A single file's folder may be gone, so the plan makes it before copying the file into it.
        self.assertIn("New-Item -ItemType Directory -Force -Path 'C:\\Users\\Sam O''Neil\\Business Suite Data\\Payroll' | Out-Null\n  Copy-Item", text)
        # Payroll's records live inside the shared folder here, so the plan says renaming it moves them too.
        self.assertIn("Renaming this folder also moves away: payroll/payroll.sqlite.", text)
        # Workflow was not in this backup.
        self.assertNotIn(".workflow", text)

    def test_an_old_backup_without_locations_says_so(self):
        with self.assertRaisesRegex(ValueError, "no list of original locations"):
            live.plan(self.target, "x")
        self.note(sales=5)
        with self.assertRaisesRegex(ValueError, "Invalid list"):
            live.plan(self.target, "x")
