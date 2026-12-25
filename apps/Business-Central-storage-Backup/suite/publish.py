"""Prepare a draft release when the set of tested main commits changes.

A draft reaches no PC. Someone who can edit this repository has to publish it on GitHub first.
"""
import hashlib
import os
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

import demo_kit
from build import APPS, BASE, build, legacy_versions
from updater import OWNER, REPOS

CENTRAL = f'{OWNER}/{REPOS[APPS[0]]}'
# These must have passed on the exact commit. Any other workflow that ran on it must not have failed.
CHECKS = {
    'Operations': 'test.yml', 'Sales': 'checks.yml', 'Purchasing Manager': 'ci.yml', 'Accounting': 'tests.yml',
    'Shipping & Receiving': 'ci.yml', 'Workflow': 'checks.yml', 'Production-demand-desk': 'ci.yml',
    'Compliance & Safety': 'check.yml', 'Continuing Education & Training': 'checks.yml', 'Maintenance': 'checks.yml',
    'Payroll': 'checks.yml', 'Employee Portal': 'checks.yml',
    'Product Support': 'checks.yml',
}
IGNORED = {'wiki.yml'}  # Publishes documentation, not app code.
PUBLISHER = 'github-actions[bot]'  # PCs refuse a release by anyone else.
WAIT = 20 * 60  # Companion tests usually take 5 to 20 minutes.
POLL = 60


def output(*args):
    return subprocess.check_output(args, encoding='utf8').strip()


def revisions():
    result = {}
    for app, repo in REPOS.items():
        url = f'https://github.com/{OWNER}/{repo}.git'
        result[app] = output('git', 'ls-remote', '--exit-code', url, 'refs/heads/main').split()[0]
    return result


def verdict(app, sha):
    """Return passed, pending or failed for the main branch tests of one commit."""
    data = json.loads(output('gh', 'api', f'repos/{OWNER}/{REPOS[app]}/actions/runs?head_sha={sha}&per_page=100'))
    latest = {}
    for run in data['workflow_runs']:
        # A pull request run tests a merge result, so it does not count for the commit on main.
        if (run['head_sha'] == sha and run['head_branch'] == 'main' and
                run['event'] in ('push', 'workflow_dispatch')):
            name = run['path'].split('@')[0].rsplit('/', 1)[-1]
            if name not in IGNORED and (name not in latest or run['id'] > latest[name]['id']):
                latest[name] = run
    for name, run in latest.items():
        accepted = {'success'} if name == CHECKS[app] else {'success', 'neutral', 'skipped'}
        if run['status'] == 'completed' and run['conclusion'] not in accepted:
            return 'failed'
    if CHECKS[app] not in latest or any(run['status'] != 'completed' for run in latest.values()):
        return 'pending'
    return 'passed'


def tested(published, head):
    """Use each app's main commit once its tests pass. Until then, keep the published version."""
    deadline = time.monotonic() + WAIT
    passed = set()
    while True:
        commits = revisions()
        if commits[APPS[0]] != head:
            return None
        results = {}
        for app in APPS[1:]:
            known = commits[app] == published.get(app) or (app, commits[app]) in passed
            results[app] = 'passed' if known else verdict(app, commits[app])
            if results[app] == 'passed':
                passed.add((app, commits[app]))
        waiting = [app for app, result in results.items() if result == 'pending']
        if not waiting or time.monotonic() >= deadline:
            break
        print('Waiting for tests:', ', '.join(waiting), flush=True)
        time.sleep(POLL)
    for app, result in results.items():
        if result != 'passed':
            reason = 'failed' if result == 'failed' else 'have not finished'
            print(f'::warning title={app} held back::Tests {reason} for {commits[app][:10]}. '
                  'PCs keep the published version.')
            if app not in published:
                raise SystemExit(f'{app} has no published version to keep.')
            commits[app] = published[app]
    return commits


def drafts():
    """Return the unpublished releases this job made."""
    pages = json.loads(output('gh', 'api', '--paginate', '--slurp', f'repos/{CENTRAL}/releases?per_page=100'))
    return [release for page in pages for release in page
            if release['draft'] and release['author']['login'] == PUBLISHER and release['tag_name'].startswith('suite-')]


def discard(releases):
    """Delete drafts, unless one was published in the meantime."""
    for release in releases:
        path = f"repos/{CENTRAL}/releases/{release['id']}"
        if json.loads(output('gh', 'api', path))['draft']:
            subprocess.run(['gh', 'api', '-X', 'DELETE', path], check=True)
            print('Removed an outdated draft:', release['tag_name'])


def ready(tag):
    print(f'::notice title=Waiting for approval::{tag} is ready. PCs get it after you publish the draft at '
          f'https://github.com/{CENTRAL}/releases')


def main():
    if os.environ.get('GITHUB_REPOSITORY') != CENTRAL or os.environ.get('GITHUB_REF') != 'refs/heads/main':
        raise SystemExit('Run from the Central Storage main branch on GitHub Actions.')
    head = output('git', 'rev-parse', 'HEAD')
    # The releases list is not always in publication order. This endpoint is what PCs read.
    latest = json.loads(output('gh', 'api', f'repos/{CENTRAL}/releases/latest'))
    if latest['author']['login'] != PUBLISHER:
        raise SystemExit(f"PCs refuse {latest['tag_name']}, because {PUBLISHER} did not make it. "
                         'Edit the release before it and choose Set as the latest release.')
    published = json.loads(output('gh', 'release', 'download', latest['tag_name'], '--repo', CENTRAL,
                                  '--pattern', 'versions.json', '--output', '-'))
    commits = tested(published, head)
    if commits is None:
        print('A newer Central Storage push superseded this run.')
        return
    key = hashlib.sha256(json.dumps(commits, sort_keys=True).encode()).hexdigest()
    marker = f'<!-- suite-revisions {key} -->'
    files = {demo_kit.NAME, 'BusinessSuiteSetup.ps1', 'BusinessSuiteUpdate.zip', 'SHA256SUMS.txt', 'versions.json'}
    def complete(release):
        return (marker in (release['body'] or '') and
                files <= {a['name'] for a in release['assets'] if a['state'] == 'uploaded'})
    waiting = drafts()
    outdated = [release for release in waiting if not complete(release)]
    if complete(latest):
        discard(outdated)
        print('All suite revisions are already published.', latest['html_url'])
        return
    current = next((release for release in waiting if complete(release)), None)
    if current:
        discard(outdated)
        ready(current['tag_name'])
        return
    subprocess.run([sys.executable, 'suite/test_updater.py'], check=True)
    subprocess.run([sys.executable, 'suite/test_demo_kit.py'], check=True)
    for app in APPS[1:]:
        path = BASE.parent / app
        path.mkdir()
        url = f'https://github.com/{OWNER}/{REPOS[app]}.git'
        # No checkout or execution of code from companion repositories.
        subprocess.run(['git', 'init', '-q', path], check=True)
        subprocess.run(['git', '-C', path, 'fetch', '--quiet', '--depth=1', url,
                        commits[app] + ':refs/remotes/origin/main'], check=True)
    dist = BASE / 'dist'
    package = dist / 'BusinessSuiteUpdate.zip'
    build(package)
    setup = dist / 'BusinessSuiteSetup.ps1'
    shutil.copyfile(BASE / 'suite' / setup.name, setup)
    kit = dist / demo_kit.NAME
    folders = {app: BASE.parent / app for app in APPS[1:]}
    folders[APPS[0]] = BASE
    demo_kit.build_kit(kit, commits, folders)
    # CI guard exits after the script extracts the package and starts its installer.
    check = subprocess.run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-File', setup,
                            '-Package', package, '-Quiet'], capture_output=True, timeout=120,
                           env=dict(os.environ, CI='true'))
    if check.returncode != 1 or b'Backup setup is disabled' not in check.stderr:
        raise RuntimeError(f'Installer preflight failed: {check.stderr!r}')
    manifest = dist / 'versions.json'
    manifest.write_text(json.dumps(commits, indent=2) + '\n', encoding='utf8')
    sums = dist / 'SHA256SUMS.txt'
    sums.write_text(''.join(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.name}\n'
                            for f in (setup, manifest, package, kit)), encoding='ascii')
    if revisions()[APPS[0]] != head:
        print('A newer Central Storage push superseded this run.')
        return
    number = os.environ['GITHUB_RUN_NUMBER']
    bootstrap = hashlib.sha256(json.dumps(legacy_versions(commits), sort_keys=True).encode()).hexdigest()
    tag = f"suite-{number}-{os.environ['GITHUB_RUN_ATTEMPT']}-{bootstrap[:10]}"
    title = f'Business Suite for Windows · Build {number}'
    changes = ''.join(f'- {app} [{published[app][:10]} to {sha[:10]}]'
                      f'(https://github.com/{OWNER}/{REPOS[app]}/compare/{published[app]}...{sha})\n'
                      if app in published else f'- {app}, new in this release\n'
                      for app, sha in commits.items() if published.get(app) != sha)
    notes = dist / 'notes.md'
    notes.write_text(
        f'**[Download the customer demo kit (ZIP)](https://github.com/{CENTRAL}/releases/download/{tag}/{demo_kit.NAME})** '
        '— Extract the ZIP and open **Start here.html** for 13 offline demos, screenshots and printable briefs. '
        'No installation required.\n\n'
        'Download **BusinessSuiteSetup.ps1** below, right-click it and choose **Run with PowerShell**. It downloads '
        'this release and any missing dependencies, so stay online. The script is unsigned. Open **Start > Business Suite** after setup. '
        'Run it once to add Payroll, Employee Portal and Product Support to an existing suite. '
        'Automatic updates are enabled for this Windows account. BusinessSuiteUpdate.zip is what the script and the updater download.\n\n' +
        (f"### Changed since {latest['name']}\n\n{changes}\n" if changes else '') + '### Included versions\n\n' +
        ''.join(f'- {app} [{sha[:10]}](https://github.com/{OWNER}/{REPOS[app]}/commit/{sha})\n'
                for app, sha in commits.items()) + '\n' + marker + '\n', encoding='utf8')
    subprocess.run(['gh', 'release', 'create', tag, setup, sums, manifest, package, kit, '--repo', CENTRAL,
                    '--target', commits[APPS[0]], '--draft', '--title', title, '--notes-file', notes], check=True)
    discard(outdated)
    ready(tag)


if __name__ == '__main__':
    main()
