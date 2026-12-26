import json
import os
import unittest
from unittest.mock import patch

from src import suite_menu


class PrivateMenu(unittest.TestCase):
    @patch.dict(os.environ, {"BARTA_MENU_BARTA_URL": "https://home.example.test"}, clear=True)
    def test_configured_peers_only(self):
        def get(demo=False):
            return suite_menu.answer("/api/suite-menu", "same-origin", shared=True, demo=demo)

        for invalid in ("https://127.0.0.1", "https://a.localhost", "https://user@example.com",
                        "http://192.168.1.3", "https://a.test/x", "https://8.8.8.8", "https://a.test:99999"):
            os.environ["BARTA_MENU_SALES_URL"] = invalid
            self.assertEqual(get()[1], 404, invalid)
        os.environ["BARTA_MENU_SALES_URL"] = "https://sales.example.test"
        os.environ["BARTA_MENU_WORKFLOW_URL"] = "https://10.2.3.4:8443"
        with patch.object(suite_menu, "is_open", side_effect=AssertionError):
            data = json.loads(get()[0])
        self.assertTrue(data["shared"])
        self.assertEqual([(a["id"], a["url"], a["open"]) for a in data["apps"]], [
            ("sales", "https://sales.example.test", None), ("accounting", None, True),
            ("workflow", "https://10.2.3.4:8443", None)])
        self.assertIn(b"customElements", suite_menu.answer("/suite-menu.js", None, shared=True)[0])
        self.assertEqual(get(True)[1], 404)
        self.assertEqual(suite_menu.answer("/api/suite-menu", "cross-site", shared=True)[1], 403)
