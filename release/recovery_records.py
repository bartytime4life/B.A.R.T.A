"""Disposable, offline publisher and Workflow retry exercise. Requires Python 3.12+ and Node 24."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'apps/Business-Central-storage-Backup'))
import live
from recovery_inventory import inspect_archive


def exercise():
    def records(mode, folder):
        return json.loads(subprocess.check_output(
            ['node', HERE / 'recovery_records.mjs', mode, folder], timeout=45,
            env=dict(os.environ, CENTRAL_BACKUP_ON_START='0', BARTA_EXERCISE_ROOT=str(work))))

    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp).resolve()
        source, store = work / 'original', work / 'archives'
        store.mkdir()
        expected = records('seed', source)
        paths = {key: source / key for key in ('site', 'workflow', live.PORTAL_DB, live.PORTAL_FILES)}
        for project in ('Workflow', 'Employee Portal', 'Shipping & Receiving'):
            folder = work / project
            folder.mkdir()
            paths['projects/' + project] = folder
        archive, _ = live.archive(paths, store, False)
        result = inspect_archive(archive, os.environ.get('GITHUB_SHA'))
        for app in ('Shipping & Receiving', 'Employee Portal'):
            assert result['coverage'][app]['linked_evidence'], app
        assert result['decision'] == 'HOLD' and result['missing']
        recovery = work / 'restored'
        live.unpack(archive, recovery)
        restored = recovery / 'data'
        # Simulate a missing publication after restore. Retry must reproduce the original bytes.
        batch = restored / 'site/outbox/shipping/shipping.shipment.000001.jsonl'
        before = live.digest(batch)
        batch.unlink()
        for _ in range(2):
            observed = records('retry', restored)
            assert observed == expected
            assert live.digest(batch) == before
        assert live.digest(archive) == result['archive_sha256']
        for app in ('Shipping & Receiving', 'Employee Portal', 'Workflow'):
            result['coverage'][app]['restored'] = True
        result.update(expected=expected, observed=observed, retries=2, publication_sha256=before)
        return result


if __name__ == '__main__':
    print(json.dumps(exercise(), indent=2))
