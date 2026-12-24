"""Build one Windows executable from committed release trees, never working folders."""
import hashlib
import io
import json
import shutil
import os
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

HERE = Path(__file__).resolve().parent
BASE = HERE.parent
APPS = ('Central-storage-backup', 'Operations', 'Sales', 'Purchasing Manager',
        'Accounting', 'Shipping & Receiving', 'Workflow', 'Production-demand-desk', 'Compliance & Safety', 'Continuing Education & Training')


def legacy_versions(versions):
    # The first updater requires exactly the original eight keys, even to update itself.
    return {app: versions[app] for app in APPS[:8]}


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


def build(output, transform=lambda name, data: data):
    output = output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    compiler = Path(os.environ['SystemRoot']) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        payload = work / 'suite.zip'
        revisions = {}
        with ZipFile(payload, 'w', ZIP_DEFLATED) as archive:
            for app in APPS:
                for name, data in release(BASE if app == APPS[0] else BASE.parent / app, revisions):
                    archive.writestr(name, transform(name, data))
            archive.writestr('versions.json', json.dumps(revisions, sort_keys=True))
            for name in ('Install-Suite.ps1', 'Open-Desk.ps1', 'Register-Updates.ps1', 'updater.py', 'legacy.json'):
                archive.writestr(name, transform(name, (HERE / name).read_bytes()))
        # Keep the installer and public versions.json complete. Only the update ZIP
        # needs the old bootstrap manifest alongside the full revision set.
        with ZipFile(payload) as source, ZipFile(output.parent / 'BusinessSuiteUpdate.zip', 'w', ZIP_DEFLATED) as update:
            for name in source.namelist():
                update.writestr('suite-versions-v2.json' if name == 'versions.json' else name, source.read(name))
            # Nine-app updaters require exactly their original app set on first upgrade.
            update.writestr('suite-versions.json', json.dumps({app: revisions[app] for app in APPS[:9]}, sort_keys=True))
            update.writestr('versions.json', json.dumps(legacy_versions(revisions), sort_keys=True))
        digest = hashlib.sha256(payload.read_bytes()).hexdigest().upper()
        source = (HERE / 'Setup.cs').read_text(encoding='utf8').replace('@SHA256@', digest)
        (work / 'Setup.cs').write_text(source, encoding='utf8')
        subprocess.run([compiler, '/nologo', '/optimize+', '/target:exe', '/platform:anycpu',
                        '/r:System.IO.Compression.dll', '/r:System.IO.Compression.FileSystem.dll',
                        '/resource:suite.zip,suite.zip', '/out:' + str(output), 'Setup.cs'], cwd=work, check=True)
        print(output, hashlib.sha256(output.read_bytes()).hexdigest())


if __name__ == '__main__':
    build(BASE / 'dist/BusinessSuiteSetup.exe')
