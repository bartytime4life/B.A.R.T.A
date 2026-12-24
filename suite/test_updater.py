import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

import updater as u


class Updates(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=Path.cwd())
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name).resolve()
        self.directory = self.base / 'Updates'
        self.directory.mkdir()
        self.root = self.base / 'Sales'
        self.root.mkdir()
        self.code = self.root / 'server.mjs'
        self.code.write_bytes(b'old')
        self.old = {'server.mjs': u.digest(b'old')}
        self.data = {'server.mjs': b'updated', 'new.js': b'addition'}

    def test_rollback_and_retry(self):
        changes = u.plan(self.root, self.old, self.data)
        def fail():
            raise RuntimeError('verification')
        with self.assertRaises(RuntimeError):
            u.replace(self.directory, self.root, changes, self.data, fail)
        self.assertEqual(self.code.read_bytes(), b'old')
        self.assertFalse((self.root / 'new.js').exists())
        u.replace(self.directory, self.root, changes, self.data, lambda: None)
        self.assertEqual(self.code.read_bytes(), b'updated')

    def test_interrupted(self):
        changes = u.plan(self.root, self.old, self.data)
        with self.assertRaises(SystemExit):
            u.replace(self.directory, self.root, changes, self.data, lambda: u.sys.exit(1))
        self.assertTrue((self.directory / 'pending.json').exists())
        u.recover(self.directory)
        self.assertEqual(self.code.read_bytes(), b'old')

    def test_conflicts(self):
        for path in (self.code, self.root / 'new.js'):
            path.write_bytes(b'personal')
            with self.assertRaisesRegex(ValueError, 'Local edit'):
                u.plan(self.root, self.old, self.data)
            self.assertEqual(path.read_bytes(), b'personal')
            self.code.write_bytes(b'old')

    def test_protected(self):
        for name in ('data/a.py', 'desk.sqlite', 'a.db-wal', '.env', 'settings.json',
                     'site.json', 'cloud.json', 'feeds/real.csv', 'books.sqlite3', '.venv/a.py'):
            self.assertFalse(u.plan(self.root, {}, {name: b'fake'}))
        for name in ('../x', '/x', 'x\\y', 'x:y', '.git/config', 'bad./x'):
            with self.assertRaises(ValueError):
                u.target(self.root, name)

    def package(self, legacy=False):
        versions = {app: 'a' * 40 for app in u.REPOS}
        encoded = json.dumps({k:v for k,v in versions.items() if k not in ("Compliance & Safety", "Continuing Education & Training")}, sort_keys=True).encode()
        tag = 'suite-3-1-' + u.digest(encoded)[:10]
        state = dict(release=0, apps={})
        buf = io.BytesIO()
        with ZipFile(buf, 'w') as z:
            z.writestr('versions.json', encoded)
            z.writestr('suite-versions.json', json.dumps({k:v for k,v in versions.items() if k != 'Continuing Education & Training'}))
            z.writestr('suite-versions-v2.json', json.dumps(versions))
            z.writestr('updater.py', 'pass')
            z.writestr('Open-Desk.ps1', 'test')
            for app in u.REPOS:
                root = self.base / app
                root.mkdir(exist_ok=True)
                state['apps'][app] = dict(root=str(root), files=self.old if app == 'Sales' else {})
                marker = {u.CENTRAL:'live.py', 'Accounting':'src/app.py', 'Production-demand-desk':'server.cjs'}.get(app, 'server.mjs')
                z.writestr(app + '/' + marker, b'updated')
                z.writestr(app + '/Install.cmd', b'installer')
                z.writestr(app + '/data/settings.json', b'fake')
                z.writestr(app + '/desk.sqlite', b'fake')
                (root / 'desk.sqlite').write_bytes(b'original')
        if legacy:
            del state['apps']['Compliance & Safety']
            del state['apps']['Continuing Education & Training']
        u.save(self.directory / 'installed.json', state)
        blob = buf.getvalue()
        return (3, tag, 'example', u.digest(blob)), blob

    def test_pre_safety_enrollment(self):
        meta, blob = self.package(legacy=True)
        with patch.object(u, 'latest', return_value=meta), patch.object(u, 'download', return_value=blob), patch.object(u, 'run'):
            lines, failed = u.check(self.directory)
        self.assertFalse(failed)
        self.assertTrue(any('latest installer' in line for line in lines))
        self.assertFalse((self.base / 'Continuing Education & Training/Install.cmd').exists())
        self.assertFalse((self.base / 'Compliance & Safety/Install.cmd').exists())
        self.assertTrue((self.base / 'Sales/Install.cmd').exists())

    def test_all_apps_then_no_op(self):
        meta, blob = self.package()
        with patch.object(u, 'latest', return_value=meta), patch.object(u, 'download', return_value=blob) as fetch, patch.object(u, 'run') as run:
            self.assertFalse(u.check(self.directory)[1])
            self.assertFalse(u.check(self.directory)[1])
            fetch.assert_called_once()
            self.assertEqual(run.call_count, 2)
            self.assertIn('run', run.call_args_list[0].args[0])
        for app in u.REPOS:
            self.assertEqual((self.base / app / 'desk.sqlite').read_bytes(), b'original')
            self.assertFalse((self.base / app / 'data/settings.json').exists())
            self.assertTrue((self.base / app / 'Install.cmd').exists())

    def test_damaged_download_and_backup_failure(self):
        meta, blob = self.package()
        with patch.object(u, 'latest', return_value=meta), patch.object(u, 'download', return_value=blob+b'bad'):
            with self.assertRaisesRegex(ValueError, 'checksum'):
                u.check(self.directory)
        with patch.object(u, 'latest', return_value=meta), patch.object(u, 'download', return_value=blob), patch.object(u,'run',side_effect=RuntimeError('failed')):
            self.assertTrue(u.check(self.directory)[1])
            self.assertEqual(self.code.read_bytes(), b'old')
            self.assertFalse((self.directory / 'updater.py').exists())


if __name__ == '__main__':
    unittest.main()
