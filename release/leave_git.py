"""Windows only. Turns suite apps that run from Git checkouts into normal installed folders, so that updates from
B.A.R.T.A reach them.

Close the apps, then run it with the suite's Python:

    python leave_git.py        checks every folder and changes nothing
    python leave_git.py --go   backs up, then moves each app's .git folder to "Business Suite Git folders"

The apps, their folders and their records stay where they are. Only line endings can change in program files.
"""
import json
import msvcrt
import os
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile

UPDATES = Path(os.environ['LOCALAPPDATA']) / 'Programs/Business Suite/Updates'
ASIDE = Path.home() / 'Business Suite Git folders'


def text(data):
    return data.replace(b'\r\n', b'\n')


def look(app, entry, archive):
    """Return the release's files for one checkout, and the names whose line endings differ. Refuse anything else."""
    root = Path(entry['root'])

    def git(*args):
        return updater.run(['git', *args], root)
    updater.require((root / '.git').is_dir(), 'its .git is not a folder')
    updater.require(git('branch', '--show-current') == 'main', 'it is on another branch than main')
    updater.require(git('rev-parse', 'HEAD') == entry['version'], 'it is not at the installed release')
    updater.require(not git('status', '--porcelain', '--untracked-files=no'), 'it has edited files')
    updater.require(git('worktree', 'list', '--porcelain').count('worktree ') == 1, 'another folder uses its Git history')
    updater.require(not (ASIDE / app / '.git').exists(), f'{ASIDE / app} has a .git folder already')
    data = updater.files(archive, app)
    endings = []
    for name, content in data.items():
        path = updater.target(root, name)
        updater.require(path.is_file(), f'{name} is missing')
        now = path.read_bytes()
        if now != content:
            updater.require(text(now) == text(content), f'{name} differs from the release')
            endings.append(name)
    return data, endings


def main(go):
    updater.recover(UPDATES)
    state = updater.read(UPDATES / 'installed.json')
    updater.require(state.get('complete') == state['release'], 'Let the updater finish first. See status.txt.')
    apps = {app: entry for app, entry in state['apps'].items() if (Path(entry['root']) / '.git').exists()}
    with ZipFile(UPDATES / updater.ASSET) as archive:
        versions = json.loads(archive.read('suite-versions-v6.json'))
        found, refused = {}, False
        for app, entry in apps.items():
            try:
                updater.require(entry['version'] == versions[app], 'it is not at the downloaded release')
                found[app] = look(app, entry, archive)
                print(f'{app}: ready, {entry["root"]}')
            except (ValueError, OSError, subprocess.SubprocessError) as error:
                refused = True
                print(f'{app}: not ready, because {error}')
    if refused:
        print('Nothing was changed.')
        return 1
    if not go or not apps:
        print(len(apps), 'Git folders. Nothing was changed.')
        return 0
    for app in found:
        # A program that has a file open in .git stops the move. Find that out before anything changes.
        history = Path(state['apps'][app]['root']) / '.git'
        try:
            history.rename(history.with_name('.git-moving'))
            history.with_name('.git-moving').rename(history)
        except OSError as error:
            print(f'{app}: another program is using {history}. Close it and try again. Nothing was changed. {error}')
            return 1
    central = Path(state['apps'][updater.CENTRAL]['root'])
    updater.run([sys.executable, '-E', '-s', str(central / 'live.py'), 'run'], central, 3600)
    ASIDE.mkdir(exist_ok=True)
    if not (ASIDE / 'installed.json').exists():  # The state before the first run.
        updater.atomic(ASIDE / 'installed.json', (UPDATES / 'installed.json').read_bytes())
    for app, (data, endings) in found.items():
        entry = state['apps'][app]
        root = Path(entry['root'])
        (ASIDE / app).mkdir(exist_ok=True)
        # Moving it first means that a stopped run leaves either a checkout or a normal folder that the updater leaves alone.
        (root / '.git').rename(ASIDE / app / '.git')
        for name in endings:
            updater.atomic(updater.target(root, name), data[name])
        entry['files'] = {name: updater.digest(content) for name, content in data.items()}
        updater.save(UPDATES / 'installed.json', state)
        print(f'{app}: now a normal folder. Its Git history is in {ASIDE / app}')
    return 0


if __name__ == '__main__':
    sys.path.insert(0, str(UPDATES))
    import updater
    with (UPDATES / 'update.lock').open('a+b') as lock:
        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        sys.exit(main(sys.argv[1:] == ['--go']))
