import json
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
    def test_unchanged_versions_use_the_latest_release(self):
        key = p.hashlib.sha256(json.dumps(NEW, sort_keys=True).encode()).hexdigest()
        names = (p.demo_kit.NAME, 'BusinessSuiteSetup.ps1', 'BusinessSuiteUpdate.zip', 'SHA256SUMS.txt', 'versions.json')
        release = {'tag_name': 'suite-15-1-x', 'html_url': '', 'body': f'<!-- suite-revisions {key} -->',
                   'assets': [{'name': name, 'state': 'uploaded'} for name in names]}
        def output(*args):
            if args[0] == 'git':
                return HEAD
            if args[1] == 'api':
                self.assertTrue(args[2].endswith('/releases/latest'))
                return json.dumps(release)
            return json.dumps(NEW)
        with patch.object(p, 'output', output), patch.object(p, 'revisions', lambda: dict(NEW)), \
                patch.object(p.subprocess, 'run') as started, patch('builtins.print'), \
                patch.dict(p.os.environ, GITHUB_REPOSITORY=p.CENTRAL, GITHUB_REF='refs/heads/main'):
            p.main()
        started.assert_not_called()


if __name__ == '__main__':
    unittest.main()
