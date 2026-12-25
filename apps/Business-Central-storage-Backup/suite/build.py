"""Build the Windows package from committed release trees, never working folders."""
import hashlib
import io
import json
from pathlib import Path
import subprocess
from zipfile import ZipFile, ZIP_DEFLATED

from updater import FRONT_DOOR, MAINTENANCE, ORIGINAL, PAYROLL, PORTAL, REPOS, SAFETY, TRAINING, files

HERE = Path(__file__).resolve().parent
BASE = HERE.parent
APPS = tuple(REPOS)


def legacy_versions(versions):
    # The first updater requires exactly the original eight keys, even to update itself.
    return {app: versions[app] for app in ORIGINAL}


def release(folder, revisions=None):
    def git(*args):
        return subprocess.check_output(['git', '-C', str(folder), *args])
    ref = git('rev-parse', 'HEAD' if folder == BASE else 'origin/main').decode().strip()
    if revisions is not None:
        revisions[APPS[0] if folder == BASE else folder.name] = ref
    print(folder.name, ref)
    with ZipFile(io.BytesIO(git('archive', '--format=zip', ref))) as archive:
        for file in archive.infolist():
            if file.is_dir() or file.filename.startswith(('suite/', '.github/')):
                continue
            path = Path(file.filename)
            if (path.is_absolute() or '..' in path.parts or
                    path.suffix.lower() in {'.db', '.sqlite', '.sqlite3', '.pem', '.key', '.exe', '.log'} or
                    path.name in {'.env', 'apps.json', 'cloud.json', 'status.json'} or
                    (path.suffix.lower() == '.zip' and file.filename != 'CentralStorage.zip')):
                raise ValueError(f'Review unexpected release file {folder.name}/{path}')
            yield (APPS[0] if folder == BASE else folder.name) + '/' + file.filename, archive.read(file)


def build(output, transform=lambda name, data: data, front_door=()):
    """Write the package that both BusinessSuiteSetup.ps1 and the updater install from.

    front_door holds the files of the page that opens every app. Only B.A.R.T.A has them."""
    output = output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    revisions = {}
    with ZipFile(output, 'w', ZIP_DEFLATED) as archive:
        for app in APPS:
            for name, data in release(BASE if app == APPS[0] else BASE.parent / app, revisions):
                archive.writestr(name, transform(name, data))
        for name, data in front_door:
            archive.writestr(FRONT_DOOR + '/' + name, data)
        for name in ('Install-Suite.ps1', 'Open-Desk.ps1', 'Connect-Apps.ps1', 'Register-Updates.ps1', 'updater.py', 'legacy.json'):
            archive.writestr(name, transform(name, (HERE / name).read_bytes()))
        # The complete list, then the shorter lists that older updaters require.
        archive.writestr('suite-versions-v6.json', json.dumps(revisions, sort_keys=True))
        archive.writestr('suite-versions-v5.json', json.dumps({app: revisions[app] for app in PORTAL}, sort_keys=True))
        archive.writestr('suite-versions-v4.json', json.dumps({app: revisions[app] for app in PAYROLL}, sort_keys=True))
        archive.writestr('suite-versions-v3.json', json.dumps({app: revisions[app] for app in MAINTENANCE}, sort_keys=True))
        archive.writestr('suite-versions-v2.json', json.dumps({app: revisions[app] for app in TRAINING}, sort_keys=True))
        archive.writestr('suite-versions.json', json.dumps({app: revisions[app] for app in SAFETY}, sort_keys=True))
        archive.writestr('versions.json', json.dumps(legacy_versions(revisions), sort_keys=True))
    # PCs refuse an app without its setup files, so stop here instead.
    with ZipFile(output) as archive:
        for app in (*APPS, *([FRONT_DOOR] if front_door else [])):
            files(archive, app)
    print(output, hashlib.sha256(output.read_bytes()).hexdigest())


if __name__ == '__main__':
    build(BASE / 'dist/BusinessSuiteUpdate.zip')
