import tempfile
import unittest
from pathlib import Path
import draft_verify as verify
import draft_history as history
import suite_drafts as drafts


class Verification(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name) / "local"
        mount = Path(temp.name) / "My Drive"
        mount.mkdir()
        self.root = drafts.connect(mount, self.home)

    def record(self, app="Sales", stamp=100, deleted=False, slot="1-2-3-4"):
        entry = {"time": stamp, "deleted": True} if deleted else {"time": stamp, "items": [{"value": "draft"}]}
        drafts.exchange([app], {"slot":slot, "entry":entry}, self.home)

    def listing(self):
        return [{"Path":p.relative_to(self.root).as_posix(), "Size":p.stat().st_size,
                 "Hashes":{"sha256":verify.hash_bytes(p.read_bytes())}} for p in self.root.rglob("*.json")]

    def check(self, listing=None):
        return verify.inspect(self.home, self.listing if listing is None else lambda:listing)

    def monitor(self, listing, seconds, notify):
        return verify.inspect(self.home, lambda: listing, clock=lambda: seconds, notify=notify)

    def test_grouped_retries_recovery_and_new_outage(self):
        stale = self.listing()
        alerts = []
        for app in verify.APPS:
            self.record(app)
        for path in (self.root/"records").glob("*.json"):
            path.unlink()
        for t in (0, 1, 119, 120, 239):
            report = self.monitor(stale, t, alerts.append)
            self.assertEqual(len(report["retry"]), 8)
            self.assertEqual(len(self.listing()), 9)
            self.assertFalse(alerts)
        for t in (240, 360, 480):
            self.record(stamp=t)
            self.monitor(stale, t, alerts.append)
        self.assertEqual(len(alerts), 1)
        for app in verify.APPS:
            self.assertIn(app, alerts[0])
        partial = self.listing()
        partial.remove(next(item for item in partial if item["Path"].startswith("records/")))
        self.monitor(partial, 481, alerts.append)
        self.assertEqual(len(alerts), 1)
        good = self.monitor(self.listing(), 482, alerts.append)
        self.assertFalse(good["retry"])
        self.assertFalse(good["alerted_apps"])
        self.monitor(self.listing(), 483, alerts.append)
        self.assertEqual(alerts[1:], [verify.RECOVERY])
        before = self.listing()
        self.record(deleted=True, stamp=500)
        for t in (500, 620, 740):
            self.monitor(before, t, alerts.append)
        self.assertEqual(len(alerts), 3)
        self.assertIn("Sales", alerts[-1])
        self.assertNotIn("Operations", alerts[-1])
        self.monitor(self.listing(), 741, alerts.append)
        self.assertEqual(alerts.count(verify.RECOVERY), 2)
        incidents = history.read_page(self.home)
        self.assertEqual(len(incidents), 9)
        self.assertEqual({row[1] for row in incidents}, set(verify.APPS))
        self.assertEqual(len(history.read_page(self.home, "Sales")), 2)
        self.assertTrue(all(row[4] == "Recovered" for row in incidents))

    def test_history_timing_grouping_and_disconnect(self):
        alerts = []
        stale = self.listing()
        self.record()
        self.record(slot="1-1-1-1")
        sales = self.listing()
        self.record("Accounting")
        for t in (10, 11, 130):
            self.monitor(stale, t, alerts.append)
        self.monitor(sales, 150, alerts.append)
        row, = history.read_page(self.home, "Sales")
        self.assertEqual(row[2:], (10, 150, "Recovered", 2))
        self.assertEqual(history.duration(row[3]-row[2]), "2m 20s")
        self.assertEqual([r[:2] for r in history.read_page(self.home, incident=row[0])],
                         [(150,"Recovered"), (130,"Retry"), (10,"Retry"), (10,"Failure")])
        self.assertEqual(history.read_page(self.home, "Accounting")[0][4], "Ongoing")
        drafts.put(self.home/"draft-sync.json", {})
        self.monitor([], 175, alerts.append)
        self.assertEqual(history.read_page(self.home, "Accounting")[0][3:5], (175, "Stopped"))
        self.assertNotIn(b'"value":"draft"', (self.home/history.FILE).read_bytes())

    def test_history_storage_failure_does_not_block_monitor(self):
        alerts = []
        (self.home/history.FILE).mkdir()
        self.record()
        for t in (0, 120, 240):
            self.assertIn("history_error", self.monitor([], t, alerts.append))
        self.assertEqual(len(alerts), 1)
        self.monitor(self.listing(), 241, alerts.append)
        self.assertEqual(alerts[-1], verify.RECOVERY)

    def test_recovery_waits_for_other_apps_and_retries_blocked_toast(self):
        alerts = []
        stale = self.listing()
        self.record()
        for t in (0, 120, 240):
            self.monitor(stale, t, alerts.append)
        sales = self.listing()
        self.record("Workflow")
        self.monitor(sales, 241, alerts.append)
        self.monitor([], 242, alerts.append)
        self.monitor(self.listing()+[{"Path":"records/extra.json"}], 243, alerts.append)
        self.assertEqual(len(alerts), 1)
        def blocked(message):
            self.assertEqual(message, verify.RECOVERY)
            raise OSError()
        self.assertIn("alert_error", self.monitor(self.listing(), 244, blocked))
        self.monitor(self.listing(), 245, alerts.append)
        self.monitor(self.listing(), 246, alerts.append)
        self.assertEqual(alerts[1:], [verify.RECOVERY])

    def test_disappearing_file_is_not_recovery(self):
        alerts = []
        stale = self.listing()
        self.record()
        for t in (0, 120, 240):
            self.monitor(stale, t, alerts.append)
        record = next((self.home/"Drafts").glob("*.json"))
        record.unlink()
        self.monitor(stale, 241, alerts.append)
        self.assertEqual(len(alerts), 1)
        self.assertEqual(history.read_page(self.home)[0][4], "Ongoing")
        self.monitor(self.listing(), 242, alerts.append)
        self.assertEqual(alerts[1:], [verify.RECOVERY])

    def test_transient_and_conflicting_copies(self):
        stale = self.listing()
        alerts = []
        self.record()
        self.monitor(stale, 0, alerts.append)
        self.assertFalse(self.monitor(self.listing(), 120, alerts.append)["retry"])
        mounted = next((self.root/"records").glob("*.json"))
        original = drafts.read(mounted)
        conflict = dict(original, items=[{"value":"other PC"}])
        drafts.put(mounted, conflict)
        self.monitor(self.listing(), 240, alerts.append)
        self.assertEqual(drafts.read(mounted), conflict)
        self.assertEqual(drafts.read(self.home/"Drafts"/mounted.name), original)
        drafts.put(mounted, dict(conflict, time=200))
        self.assertFalse(self.monitor(self.listing(), 360, alerts.append)["retry"])
        self.assertEqual(drafts.read(self.home/"Drafts"/mounted.name)["time"], 200)
        self.assertFalse(alerts)

    def test_unavailable_notifications_and_disabled_sync(self):
        alerts = []
        def blocked(message):
            raise OSError("disabled")
        for t in (0, 120, 240):
            self.monitor([], t, alerts.append)
        self.record()
        for t in (300, 420, 540):
            report = self.monitor([], t, blocked)
        self.assertIn("alert_error", report)
        self.monitor([], 541, alerts.append)
        self.assertFalse(alerts)
        self.monitor([], 660, alerts.append)
        self.assertIn("Cannot verify", alerts[0])
        drafts.put(self.home/"draft-sync.json", {})
        for t in (800, 920, 1040):
            self.assertNotIn("retry", self.monitor([], t, alerts.append))
        self.assertEqual(len(alerts), 1)

    def test_all_apps_and_no_history(self):
        empty = self.check()["apps"]
        self.assertEqual(len(empty),8)
        for app in verify.APPS:
            self.assertIsNone(empty[app]["last"])
            self.assertEqual(empty[app]["status"], "No drafts yet")
            self.record(app)
        for item in self.check()["apps"].values():
            self.assertEqual(item["status"], "Verified")
            self.assertIsNotNone(item["last"])

    def test_partial_missing_duplicate_and_stale(self):
        self.record()
        self.record("Operations")
        before = self.listing()
        good = self.check()["apps"]["Sales"]["last"]
        self.record(stamp=200, slot="9-9-9-9")
        result = self.check(before)["apps"]
        self.assertEqual(result["Sales"]["status"], "Pending")
        self.assertEqual(result["Sales"]["last"], good)
        self.assertEqual(result["Operations"]["status"], "Verified")
        listing = self.listing()
        for row in listing:
            if row["Path"].endswith("_9-9-9-9.json"):
                row["Hashes"]["sha256"] = "0"*64
        self.assertEqual(self.check(listing)["apps"]["Sales"]["status"], "Pending")
        self.assertTrue(self.check(listing + listing)["error"])
        self.assertTrue(self.check([])["error"])

    def test_failure_history_unchanged_and_clear(self):
        self.record()
        result = self.check()
        result["apps"]["Sales"]["last"] = "2025-01-01T10:00:00+00:00"
        drafts.put(self.home/verify.REPORT,result)
        self.assertEqual(self.check()["apps"]["Sales"]["last"],result["apps"]["Sales"]["last"])
        def offline():
            raise OSError()
        failed = verify.inspect(self.home, offline)
        self.assertTrue(failed["error"])
        self.assertEqual(failed["apps"]["Sales"]["last"],result["apps"]["Sales"]["last"])
        self.assertEqual(failed["apps"]["Sales"]["status"],"Not checked")
        before = self.listing()
        self.record(stamp=101, deleted=True)
        self.assertEqual(self.check(before)["apps"]["Sales"]["status"],"Pending")
        self.assertEqual(self.check()["apps"]["Sales"]["status"],"Cleared")

    def test_change_during_verification(self):
        self.record()
        def changed():
            online = self.listing()
            self.record(stamp=201)
            return online
        self.assertEqual(verify.inspect(self.home,changed)["apps"]["Sales"]["status"], "Pending")

    def test_unknown_legacy_draft(self):
        self.record()
        for folder in (self.home/"Drafts", self.root/"records"):
            file = next(folder.glob("*.json"))
            value = drafts.read(file)
            del value["app"]
            drafts.put(file,value)
        self.assertIn("Unassigned",self.check()["apps"])
        drafts.exchange(["Sales"],{},self.home)
        self.assertEqual(self.check()["apps"]["Sales"]["status"],"Verified")
