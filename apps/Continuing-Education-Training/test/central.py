"""Exercise the shipped Central bundle with a disposable Training register."""
import hashlib
from pathlib import Path
import sqlite3
from contextlib import closing
import subprocess
import sys
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
package = root / "CentralStorage.zip"
assert hashlib.sha256(package.read_bytes()).hexdigest() in (root / "Install-Backup.ps1").read_text()
with tempfile.TemporaryDirectory() as work:
    base = Path(work).resolve()
    central = base / "Central-storage-backup"
    with zipfile.ZipFile(package) as archive:
        archive.extractall(central)
    sys.path.insert(0, str(central))
    import live
    app = base / "Continuing-Education-Training-main"
    app.mkdir()
    (app / "server.mjs").touch()
    home = base / "Business Suite Data" / "Training"
    home.mkdir(parents=True)
    store = base / "Central Storage Backups"
    store.mkdir()
    script = """
import {openStore} from './store.mjs'
import {serve} from './server.mjs'
import {seed} from './demo.mjs'
import {Accounts} from './accounts.mjs'
import {randomUUID} from 'node:crypto'
const store=openStore(process.argv[1])
seed(store)
await new Accounts(store.db).create({login:'test',password:randomUUID()},true)
serve(store,false,{config:{site:'test',login:'training',url:'http://127.0.0.1:4370'}})
console.log('ready')
process.stdin.resume()
"""
    with subprocess.Popen(["node", "--input-type=module", "-e", script, str(home / "training.sqlite")],
                          cwd=root, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as proc:
        try:
            assert proc.stdout.readline().strip() == "ready"
            paths = live.discover(base, base, {})
            output, info = live.archive(paths, store, False)
            assert live.TRAINING_DB in info["databases"]
            dest = base / "restore"
            live.unpack(output, dest)
            with closing(sqlite3.connect(dest / "data" / live.TRAINING_DB)) as db:
                assert db.execute("SELECT count(*) FROM records").fetchone() == (10,)
                assert db.execute("SELECT login FROM users").fetchone() == ("test",)
                assert db.execute("SELECT site FROM wf_target").fetchone() == ("test",)
                assert db.execute("PRAGMA foreign_key_check").fetchall() == []
        finally:
            proc.terminate()
    print("Central live archive and restore passed")
