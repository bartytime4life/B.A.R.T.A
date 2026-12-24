"""Check online metadata, retry safe Drive folder transfers and report persistent failures."""
from datetime import datetime, timezone
from pathlib import Path
import hashlib
import json
import os
import sqlite3
import subprocess
import sys
import time

import suite_drafts as drafts
import draft_history

APPS = ("Accounting", "Central Storage Backup", "Compliance & Safety",
        "Continuing Education & Training", "Maintenance", "Operations", "Production Demand Desk",
        "Purchasing Manager", "Sales", "Shipping & Receiving", "Workflow")
REPORT = "draft-verification.json"
RETRY_INTERVAL = 120
RETRIES = 2
RECOVERY = f"All {len(APPS)} apps are clear. Central verified all saved drafts and deletions against Google Drive."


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


def windows_alert(message, validate=False):
    powershell = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    args = [str(powershell), "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "RemoteSigned",
            "-File", str(Path(__file__).with_name("Draft-Alert.ps1")), "-Message", message]
    if validate:
        args.append("-ValidateOnly")
    if message == RECOVERY:
        args.append("-Recovered")
    subprocess.run(args, capture_output=True, timeout=12, check=True,
                   creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))


def retry_record(home, folder, name, entry, files, repeat, verified):
    """Only restage missing uploads or replace a provably older mounted copy."""
    source = home / "Drafts" / name
    target = folder / name
    remote = files.get("records/" + name)
    digest = ((remote or {}).get("Hashes") or {}).get("sha256")
    if target.is_symlink() or folder.is_symlink() or folder.is_junction():
        return
    mounted = None
    if target.exists():
        mounted = drafts.read(target)
        if mounted != entry:
            if type(mounted["time"]) is not int or mounted["time"] >= entry["time"]:
                return
            # Never replace data that may be arriving from another computer.
            if remote and digest != hash_bytes(target.read_bytes()):
                return
        elif not repeat or (remote and (not digest or digest != verified)):
            return
    elif remote and (not digest or digest not in (verified, hash_bytes(source.read_bytes()))):
        return
    # Recheck the source after the online request and before publishing.
    if (drafts.read(source) == entry and drafts.cloud(home) == folder and
            (drafts.read(target) == mounted if target.exists() else mounted is None)):
        drafts.put(target, entry)


def receive(home, folder, files, groups):
    """Accept incoming records only after the mounted bytes match the online copy."""
    local = {name: entry for rows in groups.values() for name, entry in rows.items()}
    if folder.is_symlink() or folder.is_junction():
        return False
    changed = False
    for path, meta in files.items():
        name = path.removeprefix("records/")
        if name == path or not drafts.NAME.fullmatch(name):
            continue
        prior = local.get(name)
        source = folder / name
        target = home / "Drafts" / name
        try:
            if source.is_symlink() or source.stat().st_size > drafts.LIMIT:
                continue
            data = source.read_bytes()
            if hash_bytes(data) != (meta.get("Hashes") or {}).get("sha256"):
                continue
            entry = json.loads(data)
            if type(entry["time"]) is not int or (prior and prior["time"] >= entry["time"]):
                continue
            if drafts.cloud(home) == folder and (drafts.read(target) == prior if target.exists() else prior is None):
                drafts.put(target, entry)
                changed = True
        except (OSError, ValueError, KeyError, TypeError):
            continue
    return changed


def handle_failures(home, result, previous, groups, matched, files, folder, notify, now):
    # Keep the grace period across edits so continuous typing cannot mask an outage.
    old = previous.get("retry", {})
    alerted = set(previous.get("alerted_apps", []))
    affected = set()
    verified = previous.get("verified_files", {})
    result["verified_files"] = {}
    waiting = {}
    due_alerts = set()
    pending = {}
    retried = set()
    if result["extra"]:
        groups = {app: dict(rows) for app, rows in groups.items()}
        known = {name for rows in groups.values() for name in rows}
        for path in files:
            name = path.removeprefix("records/")
            if path != name and drafts.NAME.fullmatch(name) and name not in known:
                groups.setdefault("Unassigned", {})[name] = None
                result["apps"].setdefault("Unassigned", dict(active=0, last=None))["status"] = "Pending"
    for app, rows in groups.items():
        for name, entry in rows.items():
            key = hash_bytes(name.encode())
            if not result["error"] and name in matched.get(app, {}):
                result["verified_files"][key] = matched[app][name]
                continue
            if key in verified:
                result["verified_files"][key] = verified[key]
            affected.add(app)
            pending.setdefault(app, set()).add(key)
            prior = old.get(key, {})
            attempt = prior.get("attempts", 0)
            if now >= prior.get("next", 0):
                retried.add(app)
                if not result["error"] and entry is not None:
                    # Limit re-writing identical mounted files while Drive is stalled.
                    try:
                        retry_record(home, folder, name, entry, files,
                                     attempt < RETRIES or attempt % 12 == 0, verified.get(key))
                    except (OSError, ValueError, KeyError, TypeError):
                        pass  # Keep the local copy and retry this slot on the next cycle.
                attempt += 1
                prior = dict(prior, attempts=attempt, next=now+RETRY_INTERVAL)
                if attempt > RETRIES and app not in alerted:
                    due_alerts.add(app)
            waiting[key] = prior
            row = result["apps"][app]
            row["attempts"] = max(row.get("attempts", 0), attempt)
    if due_alerts:
        names = ", ".join(sorted(due_alerts))
        reason = "Cannot verify Google Drive uploads" if result["error"] else "Drafts still pending"
        try:
            notify(f"{reason} after two retries. Affected apps include {names}.")
        except (OSError, ValueError, KeyError, subprocess.SubprocessError):
            result["alert_error"] = "Windows alert unavailable. Check notification settings for Central Storage Backup."
        else:
            alerted.update(due_alerts)
    elif affected - alerted and previous.get("alert_error"):
        result["alert_error"] = previous["alert_error"]
    result["retry"] = waiting
    result["alerted_apps"] = sorted(alerted & affected)
    # Keep an incident open even if a different app is now the only one pending.
    if alerted or previous.get("recovery_pending"):
        unresolved = set(previous.get("unresolved", old)) | waiting.keys()
        if not result["error"]:
            for rows in matched.values():
                unresolved.difference_update(hash_bytes(name.encode()) for name in rows)
        result["recovery_pending"] = True
        result["unresolved"] = sorted(unresolved)
        if not (unresolved or waiting or result["error"] or result["extra"]):
            try:
                notify(RECOVERY)
            except (OSError, ValueError, KeyError, subprocess.SubprocessError):
                result["alert_error"] = "Windows recovery notification unavailable. Central will try again."
            else:
                result["recovery_pending"] = False
    return pending, retried


def inspect(home, reader=online, *, notify=None, clock=time.time):
    path = home / REPORT
    previous = drafts.read(path) if path.exists() else {}
    config = home / "draft-sync.json"
    cfg = drafts.read(config) if config.exists() else {}
    if cfg.get("space") and previous.get("space") != cfg["space"]:
        previous = {}
    problem = ""
    extra = 0
    matched = {}
    folder = None
    files = {}
    history_files = {}
    workspace_mismatch = False
    groups = {name: {} for name in APPS}
    try:
        groups = inventory(home)
        folder = drafts.cloud(home)
        if not folder:
            raise Unavailable("Draft sync is off. Connect Google Drive in Draft recovery.")
        raw = (folder.parent / "workspace.json").read_bytes()
        for item in reader():
            name = item["Path"]
            if name.startswith("history/"):
                history_files[name] = item if name not in history_files else {}
                continue
            if name in files:
                raise Unavailable("Duplicate names found in Google Drive. Check the draft folder.")
            files[name] = item
        def agrees(name, data):
            meta = files.get(name, {})
            return (not meta.get("IsDir") and meta.get("Size") == len(data) and
                    (meta.get("Hashes") or {}).get("sha256") == hash_bytes(data))
        if not agrees("workspace.json", raw):
            workspace_mismatch = True
            raise Unavailable("Google Drive workspace does not match this PC. Check your account or wait for upload.")
        if notify and cfg.get("folder") and cfg == drafts.read(config) and receive(home, folder, files, groups):
            groups = inventory(home)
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
    if notify and config.exists() and cfg == drafts.read(config):
        epoch = int(clock())
        pending, retried = {}, set()
        if cfg.get("folder"):
            pending, retried = handle_failures(home, result, previous, groups, matched, files, folder, notify, epoch)
        try:
            verified = {hash_bytes(name.encode()) for rows in matched.values() for name in rows} if not problem else set()
            draft_history.record(home, cfg.get("space"), epoch, pending, retried, verified, problem)
        except (sqlite3.Error, OSError, ValueError):
            result["history_error"] = "Could not save sync history. Check available disk space and file access."
        else:
            if workspace_mismatch:
                result["history_sync"] = "History saved locally. Waiting for the correct Google Drive workspace."
            elif cfg.get("folder"):
                try:
                    result["history_sync"] = draft_history.sync(home, cfg["space"], folder, APPS,
                                                                None if problem else history_files)
                except (sqlite3.Error, OSError, ValueError, TypeError, KeyError, RecursionError):
                    result["history_sync"] = "History saved locally. Retrying Google Drive on the next check."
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
        if due and report.exists():
            interval = RETRY_INTERVAL if drafts.read(report).get("retry") else 240
            if time.time() - report.stat().st_mtime < interval:
                return
        inspect(home, notify=windows_alert)


if __name__ == "__main__":
    check("--if-due" in sys.argv)
