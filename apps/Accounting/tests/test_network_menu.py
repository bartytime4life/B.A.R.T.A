"""Invented installation settings; never read a business database."""
import json
import os
import unittest
from unittest.mock import patch
from src import suite_menu

class NetworkMenu(unittest.TestCase):
    def test_map_is_shared_in_both_modes_and_identity_is_independent(self):
        known = json.loads((suite_menu.HERE / 'suite-menu.json').read_text('utf-8'))
        urls = {app['id']: f'http://127.0.0.1:{19000+i}' for i, app in enumerate(known)}
        env = {'BARTA_NETWORK_ID': 'invented-installation', 'BARTA_NETWORK_URLS': json.dumps(urls)}
        for demo in (True, False):
            for app in suite_menu.addresses(demo, env):
                self.assertTrue(app['url'].startswith(urls[app['id']]))
        with patch.dict(os.environ, env, clear=True):
            data, code, _ = suite_menu.answer('/api/suite-identity', None)
            self.assertEqual(code, 200)
            self.assertEqual(json.loads(data), {'app':'accounting', 'installation':'invented-installation'})
            self.assertEqual(suite_menu.answer('/api/suite-identity', 'cross-site')[1], 403)

    def test_configured_links_cannot_expose_external_address(self):
        with self.assertRaises(ValueError):
            suite_menu.addresses(False, {'BARTA_NETWORK_ID':'invented', 'BARTA_NETWORK_URLS':json.dumps({'sales':'http://192.168.1.2:1234'})})
