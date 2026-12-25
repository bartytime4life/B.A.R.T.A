import io
import json
import subprocess
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

import updater as u


class DownloadTests(unittest.TestCase):
    def test_windows_missing_issuer_uses_bounded_native_https(self):
        error = u.SSLCertVerificationError('missing issuer')
        error.verify_code = 20
        url = 'https://api.github.com/repos/example/releases/latest'

        def native(args, *unused):
            self.assertEqual(args[-1], url)
            self.assertEqual(args[args.index('--proto') + 1], '=https')
            self.assertNotIn('--insecure', args)
            Path(args[-2]).write_bytes(b'fixture')

        with patch.object(u.sys, 'platform', 'win32'), patch.dict(u.os.environ, SystemRoot='C:/Windows'), \
                patch.object(Path, 'is_file', return_value=True), patch.object(u, 'run', side_effect=native), \
                patch.object(u, 'urlopen', side_effect=u.URLError(error)):
            self.assertEqual(u.download(url, 7), b'fixture')
            with self.assertRaisesRegex(ValueError, 'size limit'):
                u.download(url, 6)
            with self.assertRaises(u.URLError):
                u.download('https://example.org/', 7)

    def test_other_errors_do_not_retry(self):
        error = u.SSLCertVerificationError('hostname mismatch')
        error.verify_code = 62
        with patch.object(u.sys, 'platform', 'win32'), patch.object(u, 'run') as native, \
                patch.object(u, 'urlopen', side_effect=u.URLError(error)):
            with self.assertRaises(u.URLError):
                u.download('https://github.com/', 7)
            native.assert_not_called()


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
        encoded = json.dumps({k:v for k,v in versions.items() if k in u.ORIGINAL}, sort_keys=True).encode()
        tag = 'suite-3-1-' + u.digest(encoded)[:10]
        state = dict(release=0, apps={})
        buf = io.BytesIO()
        with ZipFile(buf, 'w') as z:
            z.writestr('versions.json', encoded)
            z.writestr('suite-versions.json', json.dumps({k: versions[k] for k in u.SAFETY}))
            z.writestr('suite-versions-v2.json', json.dumps({k: versions[k] for k in u.TRAINING}))
            z.writestr('suite-versions-v3.json', json.dumps({k: versions[k] for k in u.MAINTENANCE}))
            z.writestr('suite-versions-v4.json', json.dumps({k: versions[k] for k in u.PAYROLL}))
            z.writestr('suite-versions-v5.json', json.dumps({k: versions[k] for k in u.PORTAL}))
            z.writestr('suite-versions-v6.json', json.dumps(versions))
            z.writestr('updater.py', 'pass')
            z.writestr('Open-Desk.ps1', 'test')
            z.writestr('Connect-Apps.ps1', 'test')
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
            del state['apps']['Product Support']
        if legacy and legacy != 'portal':
            del state['apps']['Employee Portal']
        if legacy in ('original', 'safety', 'training', 'maintenance'):
            del state['apps']['Payroll']
        if legacy in ('original', 'safety', 'training'):
            del state['apps']['Maintenance']
        if legacy in ('original', 'safety'):
            del state['apps']['Continuing Education & Training']
        if legacy == 'original':
            del state['apps']['Compliance & Safety']
        u.save(self.directory / 'installed.json', state)
        blob = buf.getvalue()
        return (3, tag, 'example', u.digest(blob)), blob

    def test_inconsistent_manifests(self):
        meta, blob = self.package()
        state = u.read(self.directory / 'installed.json')
        for manifest in ('versions.json', 'suite-versions.json', 'suite-versions-v2.json',
                         'suite-versions-v3.json', 'suite-versions-v4.json', 'suite-versions-v5.json',
                         'suite-versions-v6.json'):
            with ZipFile(io.BytesIO(blob)) as source:
                data = {name: source.read(name) for name in source.namelist()}
            revisions = json.loads(data[manifest])
            del revisions['Sales']
            data[manifest] = json.dumps(revisions)
            package = io.BytesIO()
            with ZipFile(package, 'w') as output:
                for name, value in data.items():
                    output.writestr(name, value)
            with ZipFile(package) as archive, self.assertRaisesRegex(ValueError, 'manifest'):
                u.update(self.directory, state, archive, meta[1], lambda: self.fail('unexpected backup'))

    def test_pre_safety_enrollment(self):
        meta, blob = self.package(legacy='original')
        with patch.object(u, 'latest', return_value=meta), patch.object(u, 'download', return_value=blob), patch.object(u, 'run'):
            lines, failed = u.check(self.directory)
        self.assertFalse(failed)
        self.assertTrue(any('latest installer' in line for line in lines))
        self.assertFalse((self.base / 'Continuing Education & Training/Install.cmd').exists())
        self.assertFalse((self.base / 'Compliance & Safety/Install.cmd').exists())
        self.assertTrue((self.base / 'Sales/Install.cmd').exists())

    def test_pre_maintenance_enrollment(self):
        meta, blob = self.package(legacy='training')
        with patch.object(u, 'latest', return_value=meta), patch.object(u, 'download', return_value=blob), patch.object(u, 'run'):
            lines, failed = u.check(self.directory)
        self.assertFalse(failed)
        self.assertTrue(any('Maintenance: run the latest installer' in line for line in lines))
        self.assertFalse((self.base / 'Maintenance/Install.cmd').exists())
        self.assertTrue((self.base / 'Compliance & Safety/Install.cmd').exists())

    def test_pre_payroll_enrollment(self):
        meta, blob = self.package(legacy='maintenance')
        with patch.object(u, 'latest', return_value=meta), patch.object(u, 'download', return_value=blob), patch.object(u, 'run'):
            lines, failed = u.check(self.directory)
        self.assertFalse(failed)
        self.assertTrue(any('Payroll: run the latest installer' in line for line in lines))
        self.assertFalse((self.base / 'Payroll/Install.cmd').exists())
        self.assertTrue((self.base / 'Maintenance/Install.cmd').exists())

    def test_pre_portal_enrollment(self):
        meta, blob = self.package(legacy='payroll')
        with patch.object(u, 'latest', return_value=meta), patch.object(u, 'download', return_value=blob), patch.object(u, 'run'):
            lines, failed = u.check(self.directory)
        self.assertFalse(failed)
        self.assertTrue(any('Employee Portal: run the latest installer' in line for line in lines))
        self.assertFalse((self.base / 'Employee Portal/Install.cmd').exists())
        self.assertTrue((self.base / 'Payroll/Install.cmd').exists())

    def test_front_door(self):
        """Packages from B.A.R.T.A also have the page that opens every app."""
        def check(code, release):
            (_, tag, url, _), blob = self.package()
            state['release'] = release - 1
            state['apps'] = {**u.read(self.directory / 'installed.json')['apps'], **state['apps']}
            u.save(self.directory / 'installed.json', state)
            package = io.BytesIO(blob)
            with ZipFile(package, 'a') as z:
                z.writestr('B.A.R.T.A/server.mjs', code)
                z.writestr('B.A.R.T.A/Launch.cmd', b'start')
            blob = package.getvalue()
            with patch.object(u, 'latest', return_value=(release, tag, url, u.digest(blob))), \
                    patch.object(u, 'download', return_value=blob), patch.object(u, 'run'):
                lines, failed = u.check(self.directory)
            self.assertFalse(failed, lines)
            state.update(u.read(self.directory / 'installed.json'))
            return '\n'.join(lines)
        state = {'apps': {}}
        front = self.base / 'B.A.R.T.A'
        self.assertIn('B.A.R.T.A: run the latest installer once', check(b'one', 1))
        self.assertFalse(front.exists())
        # What setup does: copy the folder, then enroll it.
        source = self.base / 'package'
        for app in u.REPOS:
            (source / app).mkdir(parents=True)
        (source / 'B.A.R.T.A').mkdir()
        front.mkdir()
        for folder in (source / 'B.A.R.T.A', front):
            (folder / 'server.mjs').write_bytes(b'one')
            (folder / 'Launch.cmd').write_bytes(b'start')
        (source / 'legacy.json').write_text('{}')
        (source / 'updater.py').write_text('pass')
        (source / 'suite-versions-v6.json').write_text(json.dumps(dict.fromkeys(u.REPOS, 'a' * 40)))
        u.enroll(self.directory, {app: str(self.base / app) for app in (*u.REPOS, 'B.A.R.T.A')}, source)
        state.update(u.read(self.directory / 'installed.json'))
        self.assertIn('B.A.R.T.A: current', check(b'one', 2))
        self.assertIn('B.A.R.T.A: updated', check(b'two', 3))
        self.assertEqual((front / 'server.mjs').read_bytes(), b'two')
        self.assertRegex(state['apps']['B.A.R.T.A']['version'], '^[a-f0-9]{40}$')

    def test_pre_support_enrollment(self):
        meta, blob = self.package(legacy='portal')
        with patch.object(u, 'latest', return_value=meta), patch.object(u, 'download', return_value=blob), patch.object(u, 'run'):
            lines, failed = u.check(self.directory)
        self.assertFalse(failed)
        self.assertTrue(any('Product Support: run the latest installer' in line for line in lines))
        self.assertFalse((self.base / 'Product Support/Install.cmd').exists())
        self.assertTrue((self.base / 'Employee Portal/Install.cmd').exists())

    def test_pre_training_enrollment(self):
        meta, blob = self.package(legacy='safety')
        with patch.object(u, 'latest', return_value=meta), patch.object(u, 'download', return_value=blob), patch.object(u, 'run'):
            lines, failed = u.check(self.directory)
        self.assertFalse(failed)
        self.assertFalse((self.base / 'Continuing Education & Training/Install.cmd').exists())
        self.assertTrue((self.base / 'Compliance & Safety/Install.cmd').exists())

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


class Checkouts(unittest.TestCase):
    """A Git checkout must accept a release that is older than main."""
    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=Path.cwd())
        self.addCleanup(temp.cleanup)
        self.origin = Path(temp.name).resolve() / 'origin'
        self.checkout = self.origin.with_name('Sales')
        self.origin.mkdir()
        self.git(self.origin, 'init', '-q', '-b', 'main')
        self.first, self.second, self.third = (self.commit(text) for text in ('first', 'second', 'third'))
        self.git(self.origin, 'clone', '-q', str(self.origin), str(self.checkout))
        self.url = f'https://github.com/{u.OWNER}/Sales.git'
        self.git(self.checkout, 'remote', 'set-url', 'origin', self.url)

    def git(self, folder, *args):
        return subprocess.check_output(['git', '-C', str(folder), '-c', 'user.name=Test', '-c',
                                        'user.email=test@example.com', *args], text=True).strip()

    def commit(self, text):
        (self.origin / 'server.mjs').write_text(text)
        self.git(self.origin, 'add', '.')
        self.git(self.origin, 'commit', '-qm', text)
        return self.git(self.origin, 'rev-parse', 'HEAD')

    def update(self, installed, release):
        self.git(self.checkout, 'reset', '-q', '--hard', installed)
        real = u.run

        def local(args, root):
            return real([str(self.origin) if arg == self.url else arg for arg in args], root)
        with patch.object(u, 'run', local):
            advance = u.git_plan('Sales', self.checkout, release)
            if advance:
                advance()
        return self.git(self.checkout, 'rev-parse', 'HEAD')

    def test_moves_to_the_release_and_no_further(self):
        self.assertEqual(self.update(self.first, self.second), self.second)

    def test_newer_checkout_is_left_alone(self):
        self.assertEqual(self.update(self.third, self.second), self.third)

    def test_release_outside_main_is_refused(self):
        self.git(self.origin, 'checkout', '-qb', 'other', self.first)
        other = self.commit('other')
        self.git(self.checkout, 'fetch', '-q', str(self.origin), 'other')
        with self.assertRaisesRegex(ValueError, 'not on main'):
            self.update(self.first, other)


if __name__ == '__main__':
    unittest.main()
