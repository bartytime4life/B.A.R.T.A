"""Exercise the bundled Central archive with a running, isolated Maintenance server."""
import hashlib
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from contextlib import contextmanager
from http.client import HTTPConnection
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent


@contextmanager
def server(app, home, user):
    env = {k: v for k, v in os.environ.items() if not k.startswith(("WF_", "CMMS_"))}
    env.update(CMMS_USERS=json.dumps(user), CMMS_HOME=str(home), CMMS_PORT="0",
               CENTRAL_BACKUP_ON_START="0")
    with subprocess.Popen(["node", "server.mjs"], cwd=app, env=env,
                          stdout=subprocess.PIPE, text=True) as proc:
        try:
            origin = proc.stdout.readline().strip().split()[-1]
            http = HTTPConnection("127.0.0.1", int(origin.rsplit(":", 1)[1]), timeout=5)
            headers = {"Origin": origin, "Content-Type": "application/json"}

            def call(path, body=None):
                http.request("GET" if body is None else "POST", "/" + path,
                             None if body is None else json.dumps(body), headers)
                response = http.getresponse()
                output = json.loads(response.read())
                if response.status != 200:
                    raise AssertionError(output)
                if path == "login":
                    headers["Cookie"] = response.getheader("Set-Cookie").split(";")[0]
                return output

            call("login", {"user": "tech", "password": user["tech"]})
            try:
                yield call
            finally:
                http.close()
        finally:
            proc.terminate()
            proc.wait(timeout=10)


class Central(unittest.TestCase):
    def test_online_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp).resolve()
            app = base / "Maintenance-main"
            app.mkdir()
            for name in ("server.mjs", "model.mjs", "report.mjs", "bridge.mjs", "qr.cjs"):
                shutil.copyfile(ROOT / name, app / name)
            # Count startup requests without invoking PowerShell or Task Scheduler.
            (app / "central-backup.cjs").write_text(
                "module.exports=()=>require('node:fs').appendFileSync('requests','x')")
            package = ROOT / "CentralStorage.zip"
            digest = hashlib.sha256(package.read_bytes()).hexdigest()
            self.assertIn(digest, (ROOT / "Install-Backup.ps1").read_text())
            central = base / "Central"
            with zipfile.ZipFile(package) as archive:
                archive.extractall(central)
            store = base / "Central Storage Backups"
            plant = base / "plant data"
            user = {"tech": secrets.token_hex(16)}
            with patch.object(sys, "path", [str(central), *sys.path]), patch.object(Path, "home", return_value=base):
                import live
                with server(app, plant, user) as call:
                    self.assertEqual((app / "requests").read_text(), "x")
                    state = call("state")
                    call("change", dict(action="asset", rev=state["rev"], id="P1", name="Press",
                                        zone="A", x=5, y=8, next=state["today"], limit=10,
                                        plan="Inspect", interval=30))
                    before = call("state")
                    self.assertEqual(before["jobs"][0]["title"], "Inspect")
                    with patch.dict(os.environ, CMMS_HOME=str(plant)):
                        live.register_project("Maintenance", app)
                    paths = live.discover(base, base, {})
                    output, info = live.archive(paths, store, False)
                    self.assertIn("maintenance/desk.sqlite", info["databases"])
                    self.assertEqual(before, call("state"))
                recovered = base / "trial"
                live.unpack(output, recovered)
                with server(app, recovered / "data/maintenance", user) as call:
                    self.assertEqual(before, call("state"))


if __name__ == "__main__":
    unittest.main()
