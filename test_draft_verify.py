import tempfile
import unittest
from pathlib import Path
import draft_verify as verify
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
