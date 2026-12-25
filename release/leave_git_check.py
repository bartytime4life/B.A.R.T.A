"""Windows only, on a GitHub machine that is thrown away: it installs the suite and changes the account's settings.

Sets a PC up with the published suite on Git checkouts, moves it off Git with leave_git.py, and updates it from B.A.R.T.A.
"""
import publish  # First, because it makes Central's suite folder importable.
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.request import urlopen
from zipfile import ZipFile

import updater

OLD = f'https://github.com/{updater.OWNER}/{updater.REPOS[updater.CENTRAL]}/releases/latest/download/'
CHECKOUTS = updater.MAINTENANCE  # The apps that some PCs run from a checkout. The newer ones are always installed.
NOTE = b'\nA later release.\n'


def run(*args, **kwargs):
    return subprocess.run([*map(str, args)], check=True, timeout=900, **kwargs)


def powershell(*args, **kwargs):
    return run('powershell.exe', '-NoProfile', '-ExecutionPolicy', 'RemoteSigned', *args, **kwargs)


def answer(command):
    return powershell('-Command', command, capture_output=True, text=True).stdout.strip()


def main():
    if os.environ.get('GITHUB_ACTIONS') != 'true' or os.environ.get('RUNNER_ENVIRONMENT') != 'github-hosted':
        raise SystemExit('Only for a GitHub-hosted machine.')
    work = Path.home() / 'leave-git'  # On the drive with the records, or an administrator's backup stops.
    code = work / 'Code'
    code.mkdir(parents=True)
    for name in (publish.PACKAGE, publish.SETUP):
        with urlopen(OLD + name, timeout=120) as reply:
            (work / name).write_bytes(reply.read())
    with ZipFile(work / publish.PACKAGE) as archive:
        versions = json.loads(archive.read('suite-versions-v6.json'))
    env = {**os.environ, 'CI': 'false', 'CENTRAL_BACKUP_ON_START': '1'}

    def clone(app):
        folder = code / app
        run('git', 'clone', '-q', '-b', 'main', f'https://github.com/{updater.OWNER}/{updater.REPOS[app]}.git', folder)
        run('git', '-C', folder, 'reset', '-q', '--hard', versions[app])
        return folder
    with ThreadPoolExecutor(4) as pool:
        folders = dict(zip(CHECKOUTS, pool.map(clone, CHECKOUTS)))

    # The rest of the suite is found beside the backup app, so set that up first.
    run('cmd', '/c', folders[updater.CENTRAL] / 'Install.cmd', '/quiet', env=env)
    powershell('-File', work / publish.SETUP, '-Package', work / publish.PACKAGE, '-Quiet', env=env)
    answer("Get-ScheduledTask 'Business Suite Updates*' | Disable-ScheduledTask | Out-Null")
    python = answer("(Get-ScheduledTask 'Central Storage Backup').Actions[0].Execute")
    updates = Path(env['LOCALAPPDATA']) / 'Programs/Business Suite/Updates'

    def state():
        return json.loads((updates / 'installed.json').read_bytes())
    run(python, '-I', updates / 'updater.py')
    assert state()['complete'] == state()['release'], (updates / 'status.txt').read_text()
    assert all(Path(state()['apps'][app]['root']) == folder for app, folder in folders.items()), state()

    later = work / 'later.zip'
    publish.package(later, publish.revisions(), lambda name, data: data + NOTE if name.endswith('/README.md') else data)

    def update(directory):
        with ZipFile(later) as archive:
            original = json.loads(archive.read('versions.json'))
            tag = 'suite-1-1-' + updater.digest(json.dumps(original, sort_keys=True).encode())[:10]
            return updater.update(directory, updater.read(directory / 'installed.json'), archive, tag, lambda: None)

    # A checkout refuses B.A.R.T.A's release. That is why leave_git.py is needed.
    before = work / 'before/Updates'
    shutil.copytree(updates, before)
    lines, failed = update(before)
    assert failed and all(any(line.startswith(app + ': deferred') for line in lines) for app in CHECKOUTS), lines

    run('git', '-C', folders['Operations'], 'branch', 'unfinished-work')
    records = {folder / 'data/keep-me.txt' for folder in folders.values()}
    for record in records:
        record.parent.mkdir(exist_ok=True)
        record.write_text('A record in the program folder')
    tool = publish.ROOT / 'release/leave_git.py'

    readme = folders['Sales'] / 'README.md'
    original = readme.read_bytes()
    readme.write_bytes(original + b'An edit of my own')
    refused = subprocess.run([python, tool, '--go'], env=env, capture_output=True, text=True)
    assert refused.returncode == 1 and 'edited files' in refused.stdout, refused.stdout + refused.stderr
    assert all((folder / '.git').is_dir() for folder in folders.values()), 'It changed something after refusing'
    readme.write_bytes(original)

    run(python, tool, env=env)
    assert all((folder / '.git').is_dir() for folder in folders.values()), 'The check changed something'
    with (folders['Workflow'] / '.git/HEAD').open():  # As a program that watches the folder does.
        busy = subprocess.run([python, tool, '--go'], env=env, capture_output=True, text=True)
    assert busy.returncode == 1 and 'another program is using' in busy.stdout, busy.stdout + busy.stderr
    assert all((folder / '.git').is_dir() for folder in folders.values()), 'It changed something while a folder was in use'
    # An earlier run that stopped halfway leaves an empty folder and its copy of installed.json.
    (Path.home() / 'Business Suite Git folders/Operations').mkdir(parents=True)
    run(python, tool, '--go', env=env)
    aside = Path.home() / 'Business Suite Git folders'
    assert not any((folder / '.git').exists() for folder in folders.values())
    assert run('git', '-C', aside / 'Operations', 'branch', '--list', 'unfinished-work', capture_output=True).stdout.strip()

    lines, failed = update(updates)
    print(*lines, sep='\n')
    assert not failed, lines
    for app, folder in folders.items():
        assert (folder / 'README.md').read_bytes().endswith(NOTE), f'{app} was not updated'
    # Running setup again adds the B.A.R.T.A page and keeps the folders. Setup refuses a disabled update task.
    answer("Get-ScheduledTask 'Business Suite Updates*' | Unregister-ScheduledTask -Confirm:$false")
    powershell('-File', publish.packaging.HERE / publish.SETUP, '-Package', later, '-Quiet', env=env)
    answer("Get-ScheduledTask 'Business Suite Updates*' | Disable-ScheduledTask | Out-Null")
    assert all(Path(state()['apps'][app]['root']) == folder for app, folder in folders.items()), state()
    assert publish.FRONT_DOOR in state()['apps']
    lines, failed = update(updates)
    assert not failed, lines
    assert all(record.read_text() == 'A record in the program folder' for record in records)
    print('PASS: a PC on Git checkouts now updates from B.A.R.T.A.')


if __name__ == '__main__':
    main()
