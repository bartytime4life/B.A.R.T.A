"""Publish a new suite release only when the set of tested main commits changes."""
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
}
IGNORED = {'wiki.yml'}  # Publishes documentation, not app code.
WAIT = 20 * 60  # Companion tests usually take 5 to 20 minutes.
POLL = 60


def output(*args):
    return subprocess.check_output(args, text=True).strip()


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


def main():
    if os.environ.get('GITHUB_REPOSITORY') != CENTRAL or os.environ.get('GITHUB_REF') != 'refs/heads/main':
        raise SystemExit('Run from the Central Storage main branch on GitHub Actions.')
    head = output('git', 'rev-parse', 'HEAD')
    # The releases list is not always in publication order. This endpoint is what PCs read.
    latest = json.loads(output('gh', 'api', f'repos/{CENTRAL}/releases/latest'))
    published = json.loads(output('gh', 'release', 'download', latest['tag_name'], '--repo', CENTRAL,
                                  '--pattern', 'versions.json', '--output', '-'))
    commits = tested(published, head)
    if commits is None:
        print('A newer Central Storage push superseded this run.')
        return
    key = hashlib.sha256(json.dumps(commits, sort_keys=True).encode()).hexdigest()
    marker = f'<!-- suite-revisions {key} -->'
    files = {demo_kit.NAME, 'BusinessSuiteSetup.ps1', 'BusinessSuiteUpdate.zip', 'SHA256SUMS.txt', 'versions.json'}
    if (marker in (latest['body'] or '') and
            files <= {a['name'] for a in latest['assets'] if a['state'] == 'uploaded'}):
        print('All suite revisions are already published.', latest['html_url'])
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
    notes = dist / 'notes.md'
    notes.write_text(
        f'**[Download the customer demo kit (ZIP)](https://github.com/{CENTRAL}/releases/download/{tag}/{demo_kit.NAME})** '
        '— Extract the ZIP and open **Start here.html** for 11 offline demos, screenshots and printable briefs. '
        'No installation required.\n\n'
        'Download **BusinessSuiteSetup.ps1** below, right-click it and choose **Run with PowerShell**. It downloads '
        'this release and any missing dependencies, so stay online. The script is unsigned. Open **Start > Business Suite** after setup. '
        'Run it once to add Maintenance to an existing suite. '
        'Automatic updates are enabled for this Windows account. BusinessSuiteUpdate.zip is what the script and the updater download.\n\n### Included versions\n\n' +
        ''.join(f'- {app} [{sha[:10]}](https://github.com/{OWNER}/{REPOS[app]}/commit/{sha})\n'
                for app, sha in commits.items()) + '\n' + marker + '\n', encoding='utf8')
    subprocess.run(['gh', 'release', 'create', tag, setup, sums, manifest, package, kit, '--repo', CENTRAL,
                    '--target', commits[APPS[0]], '--latest', '--title', f'Business Suite for Windows · Build {number}',
                    '--notes-file', notes], check=True)


if __name__ == '__main__':
    main()
