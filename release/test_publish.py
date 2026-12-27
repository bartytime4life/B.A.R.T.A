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

OLD = {app: '0' * 40 for app in p.PARTS}
NEW = {app: f'{n + 1:x}' * 40 for n, app in enumerate(p.PARTS)}


def run(conclusion='success', **values):
    return {'id': 1, 'head_sha': 'here', 'head_branch': 'main', 'event': 'push',
            'status': 'completed' if conclusion else 'in_progress', 'conclusion': conclusion, **values}


class ReleaseWorkflow(unittest.TestCase):
    def test_all_app_changes_trigger_the_release_candidate_checks(self):
        # The Windows install and backup/restore job runs on PRs, so the PR path filter
        # must cover every app, including future imports, not just the packaging app.
        workflow = (Path(__file__).resolve().parent.parent / '.github/workflows/release.yml').read_text('utf8')
        pr = workflow.split('\n  pull_request:\n', 1)[1].split('\n  schedule:', 1)[0]
        for pattern in ('apps/**', 'front-door/**', 'release/**', '.github/workflows/release.yml'):
            self.assertIn(f'      - {pattern}', pr.splitlines())


class Verdict(unittest.TestCase):
    def check(self, expected, app, **found):
        trees = {'HEAD': 'same', 'here': 'same', 'later': 'same', 'before': 'different'}
        with patch.object(p, 'runs', lambda workflow: found.get(workflow.split('.')[0].replace('-', '_'), [])), \
                patch.object(p, 'tree', lambda app, commit: trees.get(commit)):
            self.assertEqual(p.verdict(app), expected)

    def test_every_app_has_its_checks_here(self):
        self.assertEqual(tuple(sorted(p.CHECKS)), tuple(sorted(p.PARTS)))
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
        self.assertEqual(self.choose(lambda app: 'failed', same=p.PARTS), OLD)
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
                            ('GITHUB_REPOSITORY', 'someone/B.A.R.T.A')):
            with self.subTest(name=name, value=value), patch.dict(os.environ, {**right, name: value}), \
                    patch.object(p, 'output') as asked, patch.object(p.subprocess, 'run') as started:
                with self.assertRaises(SystemExit):
                    p.publish()
                asked.assert_not_called()
                started.assert_not_called()


class Publish(unittest.TestCase):
    def release(self, number, versions, draft=True, author=p.PUBLISHER, files=p.FILES):
        return {'id': number, 'tag_name': f'suite-{number}-1-x', 'html_url': '', 'body': p.marker(versions),
                'draft': draft, 'author': {'login': author},
                'assets': [{'name': name, 'state': 'uploaded'} for name in files]}

    def publish(self, *releases, again=False, main='head', now_published=()):
        """Run the job on a made-up GitHub where NEW is on main. The first published release is the latest."""
        latest = next((release for release in releases if not release['draft']), None)
        versions = NEW if latest and latest['body'] == p.marker(NEW) else OLD
        deleted, created = [], []
        def output(*args):
            if args[0] == 'git':
                return 'head' if args[1] == 'rev-parse' else main + '\trefs/heads/main'
            if args[1] == 'release':
                return json.dumps(versions)
            path = args[-1]
            if path.endswith('/releases?per_page=100'):
                return json.dumps([[release] for release in releases])
            if path.endswith('/releases/latest'):
                self.assertTrue(latest, 'GitHub has no latest release while everything is a draft')
                return json.dumps(latest)
            return json.dumps({'draft': int(path.rsplit('/', 1)[1]) not in now_published})
        def started(args, **options):
            if args[:4] == ['gh', 'api', '-X', 'DELETE']:
                deleted.append(int(args[4].rsplit('/', 1)[1]))
            else:
                created.append([str(arg) for arg in args])
        with tempfile.TemporaryDirectory() as tmp, patch.object(p, 'output', output), \
                patch.object(p, 'DIST', Path(tmp)), patch.object(p, 'tested', lambda published: dict(NEW)), \
                patch.object(p, 'assemble', lambda versions: []), patch('builtins.print'), \
                patch.object(p.subprocess, 'run', started), \
                patch.dict(os.environ, GITHUB_REPOSITORY=p.PROJECT, GITHUB_REF='refs/heads/main',
                           SUITE_RELEASES='on', GITHUB_RUN_NUMBER='7', GITHUB_RUN_ATTEMPT='1'):
            p.publish(again)
        return deleted, created

    def test_unchanged_versions_are_not_published_twice(self):
        latest = self.release(1, NEW, False)
        self.assertEqual(self.publish(latest), ([], []))
        self.assertEqual(self.publish(latest, again=True, main='newer'), ([], []))

    def test_a_release_starts_as_a_draft_with_a_tag_for_the_updater(self):
        for releases in ((), (self.release(1, OLD, False),)):
            deleted, (created,) = self.publish(*releases)
            self.assertRegex(created[3], r'^suite-7-1-[a-f0-9]{10}$')
            self.assertIn('--draft', created)
            self.assertNotIn('--latest', created)
            self.assertEqual(deleted, [])

    def test_one_draft_waits_at_a_time(self):
        latest = self.release(1, OLD, False)
        self.assertEqual(self.publish(latest, self.release(2, NEW)), ([], []))
        self.assertEqual(self.publish(self.release(2, NEW)), ([], []))  # The very first release.
        for old in (self.release(2, OLD), self.release(2, NEW, files=())):
            deleted, created = self.publish(latest, old)
            self.assertEqual((deleted, len(created)), ([2], 1))

    def test_again_makes_a_newer_draft_that_later_runs_keep(self):
        latest, waiting = self.release(1, NEW, False), self.release(2, NEW)
        deleted, created = self.publish(latest, waiting, again=True)
        self.assertEqual((deleted, len(created)), ([2], 1))
        self.assertEqual(self.publish(latest, waiting), ([], []))

    def test_only_its_own_outdated_drafts_are_removed(self):
        latest, old = self.release(1, NEW, False), self.release(2, OLD)
        self.assertEqual(self.publish(latest, old), ([2], []))
        self.assertEqual(self.publish(latest, old, now_published=(2,)), ([], []))
        self.assertEqual(self.publish(latest, self.release(3, OLD, author='someone'), {**old, 'tag_name': 'v1'}),
                         ([], []))

    def test_a_release_that_pcs_refuse_stops_the_job(self):
        with self.assertRaises(SystemExit):
            self.publish(self.release(1, OLD, False, author='someone'))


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
            self.assertEqual({**json.loads(archive.read('suite-versions-v6.json')), p.FRONT_DOOR: self.versions[p.FRONT_DOOR]},
                             self.versions)
            self.assertEqual(archive.read(p.FRONT_DOOR + '/server.mjs'), (p.ROOT / 'front-door/server.mjs').read_bytes())
            self.assertIn(b"PROJECT = OWNER + '/B.A.R.T.A'", archive.read('updater.py'))
            names = archive.namelist()
        self.assertEqual({name.split('/')[0] for name in names if '/' in name}, set(p.PARTS))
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
                if name.split('/')[0] in p.PARTS:
                    archive.extract(name, root)
            for app in p.PARTS:
                files = {name: updater.digest(data) for name, data in updater.files(archive, app).items()}
                state['apps'][app] = dict(root=str(root / app), version=OLD[app], files=files)
            short = p.hashlib.sha256(archive.read('versions.json')).hexdigest()[:10]
            backups = []
            # Python has isreserved only on Windows, where the updater runs.
            with patch.object(os.path, 'isreserved', lambda part: False, create=True):
                messages, failed = updater.update(updates, state, archive, 'suite-1-1-' + short,
                                                  lambda: backups.append(1))
            self.assertFalse(failed, messages)
            self.assertEqual({app: state['apps'][app]['version'] for app in p.APPS},
                             {app: self.versions[app] for app in p.APPS})
            self.assertTrue(all(': current ' in line for line in messages), messages)
            self.assertEqual(len(backups), 1)
            self.assertIn(b"PROJECT = OWNER + '/B.A.R.T.A'", (updates / 'updater.py').read_bytes())

    def test_notes_and_marker(self):
        text = p.notes(self.versions, 'suite-1-1-0123456789')
        self.assertIn(p.marker(self.versions), text)
        self.assertIn(f"/tree/{self.versions['Sales']}/apps/Sales)", text)
        self.assertNotIn('### New or changed', text)
        others = {app: version for app, version in self.versions.items() if app != 'Sales'}
        for published in ({**others, 'Sales': OLD['Sales']}, others):
            text = p.notes(self.versions, 'suite-1-1-0123456789', published)
            self.assertEqual(text.count('/commits/'), 1)
            self.assertIn(f"/commits/{self.versions['Sales']}/apps/Sales)", text)


if __name__ == '__main__':
    unittest.main()
