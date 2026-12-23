"""Read-only verification of Central draft snapshots against Google Drive metadata."""
from datetime import datetime, timezone
from pathlib import Path
import hashlib
import json
import os
import subprocess
import sys
import time

import suite_drafts as drafts

APPS = ("Accounting", "Central Storage Backup", "Operations", "Production Demand Desk",
        "Purchasing Manager", "Sales", "Shipping & Receiving", "Workflow")
REPORT = "draft-verification.json"


class Unavailable(Exception):
    pass


def online():
    """Use Demand Desk's existing metadata-only connection. rclone manages renewal."""
    desk = Path(os.environ["LOCALAPPDATA"]) / "ProductionDemandDesk"
    arch = os.environ.get("PROCESSOR_ARCHITEW6432", os.environ.get("PROCESSOR_ARCHITECTURE", "")).lower()
    exe = desk / ("rclone-v1.76.1-windows-" + ("arm64" if arch == "arm64" else "amd64")) / "rclone.exe"
    config = desk / "desk-google-drive.conf"
    client = desk / "google-desktop.json"
    if not all(p.is_file() for p in (exe, config, client)):
        raise Unavailable("Connect Google Drive in Demand Desk under Purchasing to enable online checks.")
    installed = json.loads(client.read_text(encoding="utf-8-sig"))["installed"]
    env = {k:v for k,v in os.environ.items() if not k.upper().startswith("RCLONE_")}
    env.update(RCLONE_CONFIG_DESKGOOGLE_CLIENT_ID=installed["client_id"],
               RCLONE_CONFIG_DESKGOOGLE_CLIENT_SECRET=installed["client_secret"],
               RCLONE_CONFIG_DESKGOOGLE_SCOPE="drive.metadata.readonly")

    def listing(relative, *flags):
        result = subprocess.run([str(exe), "--config", str(config), "--ask-password=false",
            "--retries", "1", "--low-level-retries", "2", "lsjson", "deskgoogle:" + relative,
            "--drive-scope", "drive.metadata.readonly", "--drive-skip-shortcuts",
            "--drive-auth-owner-only", *flags], env=env, capture_output=True, timeout=45,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        if result.returncode:
            if b"invalid_grant" in result.stderr or b"expired or revoked" in result.stderr:
                raise Unavailable("Reconnect Google Drive in Demand Desk under Purchasing.")
            raise Unavailable("Cannot reach Google Drive online. Check the connection and Drive sign-in.")
        return json.loads(result.stdout)

    roots = listing("", "--dirs-only", "--include", "/" + drafts.FOLDER + "/")
    if len([r for r in roots if r["Name"] == drafts.FOLDER]) != 1:
        raise Unavailable("Check your Drive account. The online draft folder is missing or duplicated.")
    return listing(drafts.FOLDER, "--recursive", "--max-depth", "2", "--hash")



def hash_bytes(data):
    return hashlib.sha256(data).hexdigest()


def inventory(home):
    records = drafts.records(home / "Drafts")
    groups = {name: {} for name in APPS}
    for name, entry in records.items():
        groups.setdefault(entry.get("app") if entry.get("app") in APPS else "Unassigned", {})[name] = entry
    return groups


def inspect(home, reader=online):
    path = home / REPORT
    previous = drafts.read(path) if path.exists() else {}
    config = home / "draft-sync.json"
    cfg = drafts.read(config) if config.exists() else {}
    if cfg.get("space") and previous.get("space") != cfg["space"]:
        previous = {}
    problem = ""
    extra = 0
    matched = {}
    groups = {name: {} for name in APPS}
    try:
        groups = inventory(home)
        folder = drafts.cloud(home)
        if not folder:
            raise Unavailable("Draft sync is off. Connect Google Drive in Draft recovery.")
        raw = (folder.parent / "workspace.json").read_bytes()
        files = {}
        for item in reader():
            name = item["Path"]
            if name in files:
                raise Unavailable("Duplicate names found in Google Drive. Check the draft folder.")
            files[name] = item
        def agrees(name, data):
            meta = files.get(name, {})
            return (not meta.get("IsDir") and meta.get("Size") == len(data) and
                    (meta.get("Hashes") or {}).get("sha256") == hash_bytes(data))
        if not agrees("workspace.json", raw):
            raise Unavailable("Google Drive workspace does not match this PC. Check your account or wait for upload.")
        expected = set()
        for app, rows in groups.items():
            matched[app] = {}
            for name, entry in rows.items():
                key = "records/" + name
                expected.add(key)
                try:
                    local = folder / name
                    if local.is_symlink() or local.stat().st_size > drafts.LIMIT:
                        continue
                    data = local.read_bytes()
                    mounted = json.loads(data)
                    if "app" not in mounted and "app" in entry:
                        mounted["app"] = entry["app"]
                    if mounted == entry and agrees(key, data):
                        matched[app][name] = hash_bytes(data)
                except (OSError, ValueError, TypeError):
                    continue
        extra = sum(name.startswith("records/") and name.endswith(".json") and name not in expected
                    for name in files)
        if drafts.cloud(home) != folder or (folder.parent / "workspace.json").read_bytes() != raw:
            raise Unavailable("Drive changed during verification. Check again.")
        # Never acknowledge a snapshot that changed while the online listing ran.
        latest = inventory(home)
        for app, rows in latest.items():
            if groups.get(app) != rows:
                matched[app] = {}
        groups = latest
    except Unavailable as exc:
        problem = str(exc)
    except (OSError, ValueError, KeyError, TypeError, AttributeError, subprocess.SubprocessError):
        problem = "Verification unavailable. Check the mounted folder and Demand Desk Google Drive connection."
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    result = {"checked":now, "space":cfg.get("space", previous.get("space")), "error":problem,
              "extra":extra, "apps":{}}
    for app, rows in groups.items():
        prior = previous.get("apps", {}).get(app, {})
        confirmed = matched.get(app, {}) if not problem else {}
        count = sum(not e.get("deleted") for e in rows.values())
        last, signature = prior.get("last"), prior.get("signature")
        status = "Not checked" if problem else "No drafts yet"
        if rows and not problem:
            if len(confirmed) != len(rows):
                status = "Pending"
            else:
                status = "Verified" if count else "Cleared"
                current = hash_bytes(json.dumps(confirmed, sort_keys=True).encode())
                if current != signature:
                    last, signature = now, current
        elif not rows and last and not problem:
            status = "No local records"
        result["apps"][app] = dict(status=status, active=count, matches=len(confirmed), total=len(rows),
                                    last=last, signature=signature)
    drafts.put(path, result)
    return result


def check(due=False):
    import msvcrt
    home = drafts.HOME
    home.mkdir(mode=0o700, exist_ok=True)
    with (home / "verify-drafts.lock").open("a+b") as handle:
        try:
            msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            return
        report = home / REPORT
        if due and report.exists() and time.time() - report.stat().st_mtime < 240:
            return
        inspect(home)


if __name__ == "__main__":
    check("--if-due" in sys.argv)
