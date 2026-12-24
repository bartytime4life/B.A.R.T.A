"""Publish a new suite release only when the set of main commits changes."""
import hashlib
import os
import json
import subprocess
import sys
from pathlib import Path

import demo_kit
from build import APPS, BASE, build, legacy_versions
from updater import OWNER, REPOS

CENTRAL = f'{OWNER}/{REPOS[APPS[0]]}'


def output(*args):
    return subprocess.check_output(args, text=True).strip()


def revisions():
    result = {}
    for app, repo in REPOS.items():
        url = f'https://github.com/{OWNER}/{repo}.git'
        result[app] = output('git', 'ls-remote', '--exit-code', url, 'refs/heads/main').split()[0]
    return result


def main():
    if os.environ.get('GITHUB_REPOSITORY') != CENTRAL or os.environ.get('GITHUB_REF') != 'refs/heads/main':
        raise SystemExit('Run from the Central Storage main branch on GitHub Actions.')
    commits = revisions()
    if commits[APPS[0]] != output('git', 'rev-parse', 'HEAD'):
        print('A newer Central Storage push superseded this run.')
        return
    key = hashlib.sha256(json.dumps(commits, sort_keys=True).encode()).hexdigest()
    marker = f'<!-- suite-revisions {key} -->'
    releases = json.loads(output('gh', 'api', f'repos/{CENTRAL}/releases?per_page=10'))
    latest = next((r for r in releases if not r['draft'] and not r['prerelease']), None)
    files = {demo_kit.NAME, 'BusinessSuiteSetup.exe', 'BusinessSuiteUpdate.zip', 'SHA256SUMS.txt', 'versions.json'}
    if (latest and marker in (latest['body'] or '') and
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
    exe = dist / 'BusinessSuiteSetup.exe'
    build(exe)
    package = dist / 'BusinessSuiteUpdate.zip'
    kit = dist / demo_kit.NAME
    folders = {app: BASE.parent / app for app in APPS[1:]}
    folders[APPS[0]] = BASE
    demo_kit.build_kit(kit, commits, folders)
    # CI guard exits after the executable verifies and extracts its payload.
    check = subprocess.run([exe, '/quiet'], capture_output=True, timeout=60,
                           env=dict(os.environ, CI='true'))
    if check.returncode != 1 or b'Backup setup is disabled' not in check.stderr:
        raise RuntimeError(f'Installer preflight failed: {check.stderr!r}')
    manifest = dist / 'versions.json'
    manifest.write_text(json.dumps(commits, indent=2) + '\n', encoding='utf8')
    sums = dist / 'SHA256SUMS.txt'
    sums.write_text(''.join(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.name}\n'
                            for f in (exe, manifest, package, kit)), encoding='ascii')
    if revisions() != commits:
        print('A source changed during the build. The next check will build the newer revisions.')
        return
    number = os.environ['GITHUB_RUN_NUMBER']
    bootstrap = hashlib.sha256(json.dumps(legacy_versions(commits), sort_keys=True).encode()).hexdigest()
    tag = f"suite-{number}-{os.environ['GITHUB_RUN_ATTEMPT']}-{bootstrap[:10]}"
    notes = dist / 'notes.md'
    notes.write_text(
        f'**[Download the customer demo kit (ZIP)](https://github.com/{CENTRAL}/releases/download/{tag}/{demo_kit.NAME})** '
        '— Extract the ZIP and open **Start here.html** for 11 offline demos, screenshots and printable briefs. '
        'No installation required.\n\n'
        'Download **BusinessSuiteSetup.exe** below and run it on Windows. Internet access is needed '
        'for missing dependencies. This build is unsigned. Open **Start > Business Suite** after setup. '
        'Run this installer once to add Maintenance to an existing suite. '
        'Automatic updates are enabled for this Windows account. BusinessSuiteUpdate.zip is for the updater only.\n\n### Included versions\n\n' +
        ''.join(f'- {app} [{sha[:10]}](https://github.com/{OWNER}/{REPOS[app]}/commit/{sha})\n'
                for app, sha in commits.items()) + '\n' + marker + '\n', encoding='utf8')
    subprocess.run(['gh', 'release', 'create', tag, exe, sums, manifest, package, kit, '--repo', CENTRAL,
                    '--target', commits[APPS[0]], '--latest', '--title', f'Business Suite for Windows · Build {number}',
                    '--notes-file', notes], check=True)


if __name__ == '__main__':
    main()
