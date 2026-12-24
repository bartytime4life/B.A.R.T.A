import io
from pathlib import Path
import unittest
from unittest.mock import patch
from zipfile import ZipFile

import demo_kit
from updater import REPOS


class DemoKitTests(unittest.TestCase):
    def setUp(self):
        self.commits = {app: str(i) * 40 for i, app in enumerate(REPOS)}
        self.folders = {app: Path(repo) for app, repo in REPOS.items()}

    def test_only_pinned_demo_assets_and_launcher(self):
        def read(args):
            _, flag, folder, cmd, blob = args
            self.assertEqual((flag, cmd), ('-C', 'show'))
            app = next(key for key, path in self.folders.items() if str(path) == folder)
            self.assertTrue(blob.startswith(self.commits[app] + ':docs/'))
            return blob.encode()

        result = io.BytesIO()
        with patch.object(demo_kit.subprocess, 'check_output', side_effect=read):
            demo_kit.build_kit(result, self.commits, self.folders)
        with ZipFile(result) as kit:
            self.assertEqual(len(kit.namelist()), 1 + 3 * len(demo_kit.SOURCES))
            self.assertIn(demo_kit.LAUNCHER, kit.namelist())
            for app, slug, demo, brief, picture in demo_kit.SOURCES:
                for source, target in ((demo, 'demo.html'), (brief, 'brief.pdf'),
                                       (picture, 'screen' + Path(picture).suffix)):
                    self.assertEqual(kit.read(f'{slug}/{target}').decode(),
                                     f'{self.commits[app]}:docs/{source}')

    def test_incomplete_kit_cannot_be_published(self):
        with patch.object(demo_kit.subprocess, 'check_output', return_value=b''):
            with self.assertRaisesRegex(ValueError, 'Empty demo asset'):
                demo_kit.build_kit(io.BytesIO(), self.commits, self.folders)
        self.commits.pop('Maintenance')
        with self.assertRaisesRegex(ValueError, 'membership'):
            demo_kit.build_kit(io.BytesIO(), self.commits, self.folders)


if __name__ == '__main__':
    unittest.main()
