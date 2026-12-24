import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

import publish as p
import updater

OLD = {app: '0' * 40 for app in p.APPS}
NEW = {app: f'{n + 1:x}' * 40 for n, app in enumerate(p.APPS)}


def run(conclusion='success', **values):
    return {'id': 1, 'head_sha': 'here', 'head_branch': 'main', 'event': 'push',
            'status': 'completed' if conclusion else 'in_progress', 'conclusion': conclusion, **values}


class Verdict(unittest.TestCase):
    def check(self, expected, app, **found):
        trees = {'HEAD': 'same', 'here': 'same', 'later': 'same', 'before': 'different'}
        with patch.object(p, 'runs', lambda workflow: found.get(workflow.split('.')[0].replace('-', '_'), [])), \
                patch.object(p, 'tree', lambda app, commit: trees.get(commit)):
            self.assertEqual(p.verdict(app), expected)

    def test_every_app_has_its_checks_here(self):
        self.assertEqual(tuple(sorted(p.CHECKS)), tuple(sorted(p.APPS)))
        for app, workflows in p.CHECKS.items():
            self.assertTrue((p.ROOT / p.folder(app)).is_dir(), app)
            for workflow in workflows:
                self.assertIn(p.folder(app) + '/', (p.ROOT / '.github/workflows' / workflow).read_text('utf8'))

    def test_result_of_the_newest_run_on_this_content(self):
        self.check('passed', 'Sales', sales_checks=[run()])
        self.check('failed', 'Sales', sales_checks=[run('failure')])
        self.check('failed', 'Sales', sales_checks=[run('skipped')])
        self.check('pending', 'Sales', sales_checks=[run(None)])
        self.check('pending', 'Sales')
        self.check('passed', 'Sales', sales_checks=[run('failure'), run(id=2, head_sha='later')])
        self.check('passed', 'Sales', sales_checks=[run(), run('failure', id=2, head_sha='before')])

    def test_other_runs_do_not_count(self):
        for other in (dict(head_sha='before'), dict(head_sha='unknown'), dict(event='pull_request'),
                      dict(head_branch='feature')):
            self.check('pending', 'Sales', sales_checks=[run(**other)])

    def test_extra_checks_may_be_missing_but_not_failing(self):
        self.check('passed', 'Accounting', ledger_tests=[run()])
        self.check('passed', 'Accounting', ledger_tests=[run()], ledger_windows=[run('skipped')])
        self.check('failed', 'Accounting', ledger_tests=[run()], ledger_windows=[run('failure')])
        self.check('failed', 'Accounting', ledger_tests=[run(None)], ledger_windows=[run('failure')])
        self.check('pending', 'Accounting', ledger_windows=[run()])


class Tested(unittest.TestCase):
    def setUp(self):
        self.now = 0

    def choose(self, verdict, published=OLD, same=()):
        def sleep(seconds):
            self.now += seconds
        with patch.object(p.time, 'sleep', sleep), patch.object(p.time, 'monotonic', lambda: self.now), \
                patch.object(p, 'revisions', lambda: dict(NEW)), patch('builtins.print'), \
                patch.object(p, 'tree', lambda app, commit: app if app in same else commit), \
                patch.object(p, 'verdict', side_effect=verdict) as self.asked:
            return p.tested(published)

    def test_all_passed(self):
        self.assertEqual(self.choose(lambda app: 'passed'), NEW)
        self.assertEqual(self.choose(lambda app: 'passed', {}), NEW)

    def test_failed_or_slow_checks_hold_only_that_app(self):
        for result, waited in (('failed', 0), ('pending', p.WAIT)):
            self.now = 0
            chosen = self.choose(lambda app: result if app == 'Sales' else 'passed')
            self.assertEqual(chosen, {**NEW, 'Sales': OLD['Sales']})
            self.assertEqual(self.now, waited)

    def test_waits_for_checks(self):
        self.assertEqual(self.choose(lambda app: 'pending' if self.now < 300 else 'passed'), NEW)

    def test_same_content_keeps_its_version_without_new_checks(self):
        self.assertEqual(self.choose(lambda app: 'failed', same=p.APPS), OLD)
        self.asked.assert_not_called()

    def test_nothing_without_central_or_an_earlier_version(self):
        with self.assertRaises(SystemExit):
            self.choose(lambda app: 'failed' if app == p.CENTRAL else 'passed')
        with self.assertRaises(SystemExit):
            self.choose(lambda app: 'failed' if app == 'Sales' else 'passed', {})


class Off(unittest.TestCase):
    def test_publishing_needs_the_switch_and_main(self):
        right = dict(GITHUB_REPOSITORY=p.PROJECT, GITHUB_REF='refs/heads/main', SUITE_RELEASES='on')
        for name, value in (('SUITE_RELEASES', ''), ('SUITE_RELEASES', 'off'), ('GITHUB_REF', 'refs/heads/other'),
                            ('GITHUB_REPOSITORY', 'someone/Mainspring')):
            with self.subTest(name=name, value=value), patch.dict(os.environ, {**right, name: value}), \
                    patch.object(p, 'output') as asked, patch.object(p.subprocess, 'run') as started:
                with self.assertRaises(SystemExit):
                    p.publish()
                asked.assert_not_called()
                started.assert_not_called()


class Publish(unittest.TestCase):
    def publish(self, again=False, main='head'):
        latest = {'tag_name': 'suite-1-1-x', 'html_url': '', 'body': p.marker(NEW)}
        def output(*args):
            if args[0] == 'git':
                return 'head' if args[1] == 'rev-parse' else main + '\trefs/heads/main'
            if args[1] == 'api':
                return json.dumps([latest] if 'per_page' in args[2] else latest)
            return json.dumps(NEW)
        with tempfile.TemporaryDirectory() as tmp, patch.object(p, 'output', output), \
                patch.object(p, 'DIST', Path(tmp)), patch.object(p, 'tested', lambda published: published), \
                patch.object(p, 'assemble', lambda versions: []), patch('builtins.print'), \
                patch.object(p.subprocess, 'run') as started, \
                patch.dict(os.environ, GITHUB_REPOSITORY=p.PROJECT, GITHUB_REF='refs/heads/main',
                           SUITE_RELEASES='on', GITHUB_RUN_NUMBER='7', GITHUB_RUN_ATTEMPT='1'):
            p.publish(again)
        return started

    def test_unchanged_versions_are_not_published_twice(self):
        self.publish().assert_not_called()
        self.publish(again=True, main='newer').assert_not_called()

    def test_tag_passes_the_updater(self):
        tag = self.publish(again=True).call_args.args[0][3]
        self.assertRegex(tag, r'^suite-7-1-[a-f0-9]{10}$')


class Package(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.versions = p.revisions()
        target = Path(cls.tmp.name) / p.PACKAGE
        with patch('builtins.print'):
            p.package(target, cls.versions)
        cls.data = target.read_bytes()

    def test_changed_address_must_be_found(self):
        with self.assertRaises(ValueError):
            p.pointed_here('updater.py', b'PROJECT = 1')
        for name, (old, new) in p.ADDRESS.items():
            self.assertEqual(p.pointed_here(name, old.encode()), new.encode())
            self.assertEqual(p.pointed_here(name, new.encode()), new.encode())

    def test_apps_match_this_commit(self):
        with ZipFile(io.BytesIO(self.data)) as archive:
            self.assertEqual(json.loads(archive.read('suite-versions-v3.json')), self.versions)
            self.assertIn(b"PROJECT = OWNER + '/Mainspring'", archive.read('updater.py'))
            names = archive.namelist()
        self.assertEqual({name.split('/')[0] for name in names if '/' in name}, set(p.APPS))
        self.assertFalse([name for name in names if name.split('/')[1:2] in (['suite'], ['.github'])])

    def test_installed_pc_moves_here(self):
        """A PC with the old updater keeps its files, takes the new versions and gets the new address."""
        with tempfile.TemporaryDirectory() as tmp, ZipFile(io.BytesIO(self.data)) as archive:
            root = Path(tmp).resolve()
            updates = root / 'Updates'
            updates.mkdir()
            (updates / 'updater.py').write_bytes((p.packaging.HERE / 'updater.py').read_bytes())
            state = {'apps': {}, 'release': 0}
            for name in archive.namelist():
                if name.split('/')[0] in p.APPS:
                    archive.extract(name, root)
            for app in p.APPS:
                files = {name: updater.digest(data) for name, data in updater.files(archive, app).items()}
                state['apps'][app] = dict(root=str(root / app), version=OLD[app], files=files)
            short = p.hashlib.sha256(archive.read('versions.json')).hexdigest()[:10]
            backups = []
            # Python has isreserved only on Windows, where the updater runs.
            with patch.object(os.path, 'isreserved', lambda part: False, create=True):
                messages, failed = updater.update(updates, state, archive, 'suite-1-1-' + short,
                                                  lambda: backups.append(1))
            self.assertFalse(failed, messages)
            self.assertEqual({app: entry['version'] for app, entry in state['apps'].items()}, self.versions)
            self.assertTrue(all(': current ' in line for line in messages), messages)
            self.assertEqual(len(backups), 1)
            self.assertIn(b"PROJECT = OWNER + '/Mainspring'", (updates / 'updater.py').read_bytes())

    def test_notes_and_marker(self):
        text = p.notes(self.versions, 'suite-1-1-0123456789')
        self.assertIn(p.marker(self.versions), text)
        self.assertIn(f"/tree/{self.versions['Sales']}/apps/Sales)", text)


if __name__ == '__main__':
    unittest.main()
