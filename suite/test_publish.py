import json
import tempfile
import unittest
from unittest.mock import patch

import publish as p

APP = 'Accounting'
OLD = {app: '0' * 40 for app in p.APPS}
NEW = {app: f'{n + 1:x}' * 40 for n, app in enumerate(p.APPS)}
HEAD = NEW[p.APPS[0]]


def run(name='tests.yml', conclusion='success', **values):
    return {'id': 1, 'path': '.github/workflows/' + name, 'head_sha': NEW[APP], 'head_branch': 'main',
            'event': 'push', 'status': 'completed' if conclusion else 'in_progress',
            'conclusion': conclusion, **values}


class Verdict(unittest.TestCase):
    def test_every_app_names_its_tests(self):
        self.assertEqual(set(p.CHECKS), set(p.APPS[1:]))

    def check(self, expected, *runs):
        with patch.object(p, 'output', return_value=json.dumps({'workflow_runs': runs})):
            self.assertEqual(p.verdict(APP, NEW[APP]), expected)

    def test_results(self):
        self.check('passed', run())
        self.check('passed', run(), run('windows.yml'))
        self.check('passed', run(), run('windows.yml', 'skipped'))
        for conclusion in ('failure', 'cancelled', 'timed_out', 'skipped', 'action_required'):
            self.check('failed', run(conclusion=conclusion))
        self.check('failed', run(), run('windows.yml', 'failure'))
        self.check('failed', run(conclusion=None), run('windows.yml', 'failure'))

    def test_documentation_does_not_count(self):
        self.check('passed', run(), run('wiki.yml', 'failure'))
        self.check('passed', run(), run('wiki.yml', None))
        self.check('pending', run('wiki.yml'))

    def test_unfinished_or_missing(self):
        self.check('pending')
        self.check('pending', run(conclusion=None))
        self.check('pending', run('windows.yml'))
        self.check('pending', run(), run('windows.yml', None))

    def test_only_main_runs_of_this_commit_count(self):
        self.check('pending', run(event='pull_request'))
        self.check('pending', run(head_branch='feature'))
        self.check('pending', run(head_sha='f' * 40))

    def test_newest_run_wins(self):
        self.check('passed', run(id=2), run(conclusion='failure'))
        self.check('failed', run(), run(id=2, conclusion='failure'))


class Tested(unittest.TestCase):
    def setUp(self):
        self.now = 0
        def sleep(seconds):
            self.now += seconds
        for target, name, value in ((p.time, 'sleep', sleep), (p.time, 'monotonic', lambda: self.now),
                                    (p, 'revisions', lambda: dict(NEW))):
            patcher = patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def choose(self, verdict, published=OLD):
        with patch.object(p, 'verdict', side_effect=verdict) as self.asked, patch('builtins.print'):
            return p.tested(published, HEAD)

    def test_all_passed(self):
        self.assertEqual(self.choose(lambda app, sha: 'passed'), NEW)
        self.assertEqual(self.now, 0)

    def test_failure_holds_only_that_app(self):
        self.assertEqual(self.choose(lambda app, sha: 'failed' if app == APP else 'passed'),
                         {**NEW, APP: OLD[APP]})
        self.assertEqual(self.now, 0)

    def test_waits_for_tests(self):
        self.assertEqual(self.choose(lambda app, sha: 'pending' if app == APP and self.now < 300 else 'passed'), NEW)
        self.assertEqual(self.now, 300)

    def test_stops_waiting(self):
        self.assertEqual(self.choose(lambda app, sha: 'pending' if app == APP else 'passed'),
                         {**NEW, APP: OLD[APP]})
        self.assertEqual(self.now, p.WAIT)

    def test_published_commits_are_not_rechecked(self):
        self.assertEqual(self.choose(lambda app, sha: 'failed', NEW), NEW)
        self.asked.assert_not_called()

    def test_no_version_to_keep(self):
        with self.assertRaises(SystemExit):
            self.choose(lambda app, sha: 'failed', {})

    def test_newer_central_push(self):
        with patch.object(p, 'verdict') as asked:
            self.assertIsNone(p.tested(OLD, 'e' * 40))
        asked.assert_not_called()


class Main(unittest.TestCase):
    names = (p.demo_kit.NAME, 'BusinessSuiteSetup.ps1', 'BusinessSuiteUpdate.zip', 'SHA256SUMS.txt', 'versions.json')

    def release(self, number, commits, draft=True, author=p.PUBLISHER, names=names):
        key = p.hashlib.sha256(json.dumps(commits, sort_keys=True).encode()).hexdigest()
        return {'id': number, 'tag_name': f'suite-{number}-1-x', 'name': f'Build {number}', 'html_url': '',
                'body': f'<!-- suite-revisions {key} -->', 'draft': draft, 'author': {'login': author},
                'assets': [{'name': name, 'state': 'uploaded'} for name in names]}

    def main(self, latest, published, *others, now_published=(), heads=None):
        """Run the job on a made-up GitHub. Return the IDs it deleted and the release it created."""
        everything = {release['id']: release for release in (latest, *others)}
        heads = iter(heads or [])
        deleted, created = [], []
        def output(*args):
            if args[0] == 'git':
                return HEAD
            if args[1] == 'release':
                self.assertIn(latest['tag_name'], args)
                return json.dumps(published)
            path = args[-1]
            if path.endswith('/releases/latest'):
                return json.dumps(latest)
            if path.endswith('/releases?per_page=100'):
                return json.dumps([[release] for release in everything.values()])
            number = int(path.rsplit('/', 1)[1])
            return json.dumps({**everything[number], 'draft': number not in now_published})
        def started(args, **options):
            args = [str(arg) for arg in args]
            if args[:4] == ['gh', 'api', '-X', 'DELETE']:
                deleted.append(int(args[4].rsplit('/', 1)[1]))
            elif args[:3] == ['gh', 'release', 'create']:
                notes = p.Path(args[args.index('--notes-file') + 1]).read_text(encoding='utf8')
                created.append((args, notes, list(deleted)))
            return p.subprocess.CompletedProcess(args, 1, b'', b'Backup setup is disabled')
        def write(target, *rest):
            target.write_bytes(b'made up')
        with tempfile.TemporaryDirectory() as folder:
            base = p.Path(folder) / 'central'
            (base / 'dist').mkdir(parents=True)
            (base / 'suite').mkdir()
            (base / 'suite/BusinessSuiteSetup.ps1').write_bytes(b'made up')
            with patch.object(p, 'output', output), patch.object(p, 'BASE', base), \
                    patch.object(p, 'revisions', lambda: {**NEW, p.APPS[0]: next(heads, HEAD)}), \
                    patch.object(p, 'verdict', lambda app, sha: 'passed'), patch.object(p, 'build', write), \
                    patch.object(p.demo_kit, 'build_kit', write), patch.object(p.subprocess, 'run', started), \
                    patch('builtins.print') as self.printed, \
                    patch.dict(p.os.environ, GITHUB_REPOSITORY=p.CENTRAL, GITHUB_REF='refs/heads/main',
                               GITHUB_RUN_NUMBER='9', GITHUB_RUN_ATTEMPT='1'):
                p.main()
        self.assertLessEqual(len(created), 1)
        return deleted, created[0] if created else None

    def said(self, text):
        return any(text in str(call) for call in self.printed.call_args_list)

    def test_a_change_makes_a_draft_and_publishes_nothing(self):
        deleted, (args, notes, _) = self.main(self.release(1, OLD, False), OLD)
        self.assertEqual(deleted, [])
        self.assertRegex(args[3], r'^suite-9-1-[a-f0-9]{10}$')
        self.assertIn('--draft', args)
        self.assertNotIn('--latest', args)
        self.assertEqual({p.Path(arg).name for arg in args[4:9]}, set(self.names))
        self.assertIn(f'{OLD[APP]}...{NEW[APP]}', notes)
        self.assertTrue(self.said('Waiting for approval'))

    def test_notes_list_only_what_changed(self):
        published = {**NEW, APP: OLD[APP]}
        _, (_, notes, _) = self.main(self.release(1, published, False), published)
        self.assertEqual(notes.count('/compare/'), 1)
        self.assertIn('### Changed since Build 1', notes)

    def test_notes_name_a_new_app(self):
        published = {app: sha for app, sha in NEW.items() if app != APP}
        _, (_, notes, _) = self.main(self.release(1, published, False), published)
        self.assertIn(f'### Changed since Build 1\n\n- {APP}, new in this release\n\n###', notes)
        self.assertNotIn('/compare/', notes)

    def test_unchanged_versions_use_the_latest_release(self):
        self.assertEqual(self.main(self.release(1, NEW, False), NEW), ([], None))

    def test_the_same_draft_keeps_waiting(self):
        self.assertEqual(self.main(self.release(1, OLD, False), OLD, self.release(2, NEW)), ([], None))
        self.assertTrue(self.said('Waiting for approval'))

    def test_a_new_draft_replaces_the_old_one(self):
        deleted, (_, _, before) = self.main(self.release(1, OLD, False), OLD, self.release(2, {**NEW, APP: OLD[APP]}))
        self.assertEqual(deleted, [2])
        self.assertEqual(before, [])  # The old one stays until the new one is there.

    def test_an_incomplete_draft_is_replaced(self):
        deleted, created = self.main(self.release(1, OLD, False), OLD, self.release(2, NEW, names=self.names[1:]))
        self.assertEqual(deleted, [2])
        self.assertTrue(created)

    def test_a_draft_goes_when_its_changes_are_taken_back(self):
        self.assertEqual(self.main(self.release(1, NEW, False), NEW, self.release(2, OLD)), ([2], None))

    def test_only_its_own_drafts_are_removed(self):
        mine = self.release(3, OLD, author='someone')
        other = {**self.release(4, OLD), 'tag_name': 'v1'}
        self.assertEqual(self.main(self.release(1, NEW, False), NEW, self.release(2, OLD, False), mine, other),
                         ([], None))

    def test_a_draft_published_meanwhile_is_kept(self):
        self.assertEqual(self.main(self.release(1, NEW, False), NEW, self.release(2, OLD), now_published=(2,)),
                         ([], None))

    def test_a_newer_push_leaves_the_draft_to_the_next_run(self):
        self.assertEqual(self.main(self.release(1, OLD, False), OLD, self.release(2, OLD), heads=[HEAD, 'e' * 40]),
                         ([], None))

    def test_a_release_that_pcs_refuse_stops_the_job(self):
        with self.assertRaises(SystemExit):
            self.main(self.release(1, OLD, False, author='someone'), OLD)


if __name__ == '__main__':
    unittest.main()
