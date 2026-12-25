"""Explicit recovery set for Central. Never recurse through the archive store."""
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
from contextlib import closing
from xml.etree import ElementTree

from backup import digest, require, ROOTS

PROGRAM = ("Install.cmd", "Launch.cmd", "Schedule.ps1", "Ensure-Python.ps1", "Ensure-Node.ps1",
           "Central.pyw", "live.py", "backup.py", "central_state.py", "Central-Tasks.ps1",
           "suite_drafts.py", "draft_verify.py", "draft_history.py", "Draft-Alert.ps1",
           "README.md", "integrate.py", "app-backup.mjs", "central-backup.cjs", "central_backup.py")
CONFIG = ("apps.json", "cloud.json", "maintenance.json", "training-home.json", "safety.json",
          "draft-sync.json", "draft-verification.json")
LAUNCHERS = ("Start-Suite.ps1", "Open.ps1", "Operations.ps1", "Refresh.ps1", "SignIns.ps1",
             "Sync.ps1", "Publish.mjs")
ENV_KEYS = tuple(k + "_DATA_ROOT" for k in ROOTS) + (
    "TRAINING_HOME", "SAFETY_HOME", "PAYROLL_HOME", "SUPPORT_HOME", "PORTAL_HOME", "CMMS_HOME",
    "SALES_HOME", "WORKFLOW_HOME", "LEDGER_DATA", "SALES_DESK_ID", "WORKFLOW_SALES_CSV", "DESK_DB", "PURCHASING_DB", "SHIPPING_DB", "CENTRAL_OPERATIONS_SITE")
# For a new PC. Recorded when present, so an archive from before them stays valid.
REPLACEMENT = ("Start-Suite.ps1", "Register-SuiteAccess.ps1", "Open-Training.ps1")
HISTORY = "central/config/draft-history.sqlite3"
TASKS = {"backup": "live.py", "updates": "updater.py", "startup": "Start-Suite.ps1"}
HERE = Path(__file__).resolve().parent


def export_tasks(target):
    shell = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    subprocess.run([shell, "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "RemoteSigned",
                    "-File", HERE / "Central-Tasks.ps1", "-Mode", "Export", "-Directory", target],
                   check=True, timeout=90, creationflags=subprocess.CREATE_NO_WINDOW)


def snapshot(store, data, paths, copy_db, previous=(), *, env=None, exporter=export_tasks):
    env = os.environ if env is None else env
    local = Path(env["LOCALAPPDATA"])
    suite = local / "Programs/Business Suite"
    private = local / "Business Suite/Private"
    monitor = local / "ProductionDemandDesk"
    base = data / "central"
    base.mkdir()
    tracked = []
    required = []
    require(not (suite / "Updates/pending.json").exists(), "Finish the interrupted suite update first")

    def copy(folder, group, name, mandatory=False, retain=False):
        source = folder / name
        if not mandatory and not os.path.lexists(source):
            return
        require(not folder.is_symlink() and not folder.is_junction() and source.is_file()
                and not source.is_symlink() and not source.is_junction(), f"Missing or linked Central file: {name}")
        dest = base / group / name
        dest.parent.mkdir(exist_ok=True)
        dest.write_bytes(source.read_bytes())
        tracked.append((source, dest))
        if retain:
            required.append(group + "/" + name)

    for name in PROGRAM:
        copy(HERE, "program", name, mandatory=True)
    # Record the helper in new manifests without invalidating pre-Qwen archives.
    copy(HERE, "program", "local_qwen.py", retain=True)
    for name in REPLACEMENT:
        copy(HERE, "program", name)
    for name in CONFIG:
        copy(store, "config", name, retain=name in ("apps.json", "maintenance.json", "training-home.json", "safety.json"))
    for panel in store.glob("panel-*.json"):
        if re.fullmatch("panel-[a-f0-9]{32}[.]json", panel.name):
            copy(store, "config", panel.name)
    copy(suite, "suite", "Open-Desk.ps1")
    for name in ("installed.json", "updater.py"):
        copy(suite / "Updates", "updates", name, retain=True)
    copy(monitor, "monitor", "monitor-config.json")
    for name in LAUNCHERS:
        copy(private, "startup", name)
    # Only the script. The credential beside it stays on this PC.
    copy(local / "Barta Training", "training-startup", "Open-Training.ps1")
    tasks = base / "tasks"
    tasks.mkdir()
    exporter(tasks)
    for file in tasks.iterdir():
        require(file.name in {k + ".xml" for k in TASKS}, "Unexpected task export")
        required.append("tasks/" + file.name)
    lost = set(previous).difference(required)
    require(not lost, f"Previously protected Central registration or task is missing: {sorted(lost)}")
    history = store / "draft-history.sqlite3"
    if os.path.lexists(history):
        require(history.is_file() and not history.is_symlink(), "Invalid draft history file")
        dest = data / HISTORY
        dest.parent.mkdir(exist_ok=True)
        copy_db(history, dest, False)
    locations = dict(program=str(HERE), config=str(store), suite=str(suite), updates=str(suite / "Updates"),
                     monitor=str(monitor), startup=str(private))
    registration = dict(locations=locations, sources={k: str(v) for k,v in paths.items()},
                        environment={k: env[k] for k in ENV_KEYS if env.get(k)})
    (base / "registration.json").write_text(json.dumps(registration, indent=2), encoding="utf8")
    for src, dst in tracked:
        require(digest(src) == digest(dst), f"Central file changed during backup: {src.name}. Retry.")
    return sorted(required)


def baseline(data, projects, databases, protected):
    # Keep loss detection on recovery, without replaying a stale success, lock or ZIP path.
    config = data / "central/config"
    config.mkdir(exist_ok=True)
    state = dict(result="Restored inventory. Check paths and run a fresh backup.",
                 projects=projects, databases=databases, central_files=protected)
    (config / "status.json").write_text(json.dumps(state, indent=2), encoding="utf8")


def validate(data, info, actual):
    if "central" not in actual and "central_files" not in info:
        return  # Older archives.
    base = data / "central"
    required = info.get("central_files")
    require(isinstance(required, list) and all("central/" + name in actual for name in required),
            "Incomplete Central recovery set")
    require(all((base / "program" / name).is_file() for name in PROGRAM), "Central program is incomplete")
    registration = json.loads((base / "registration.json").read_bytes())
    require(all(isinstance(registration.get(k), dict) for k in ("locations", "sources", "environment")),
            "Invalid Central registration")
    for file in base.rglob("*.json"):
        value = json.loads(file.read_text(encoding="utf-8-sig"))
        require(isinstance(value, dict), f"Invalid settings: {file.name}")
        if file.name == "installed.json":
            require(isinstance(value.get("apps"), dict) and "Central-storage-backup" in value["apps"],
                    "Missing suite enrollment")
    state = json.loads((base / "config/status.json").read_bytes())
    require(all(state.get(k) == info[k] for k in ("projects", "databases", "central_files")),
            "Restored protection baseline does not match manifest")
    if HISTORY in actual:
        require(HISTORY in info["databases"], "Unverified history database")
        with closing(sqlite3.connect((data / HISTORY).as_uri() + "?mode=ro&immutable=1", uri=True)) as db:
            db.execute("PRAGMA trusted_schema=OFF")
            tables = {r[0] for r in db.execute("SELECT name FROM sqlite_schema WHERE type='table'")}
            require({"events", "incidents"} <= tables, "Invalid draft history database")
            require(not db.execute("SELECT 1 FROM events e LEFT JOIN incidents i ON i.id=e.incident "
                                   "WHERE i.id IS NULL LIMIT 1").fetchone(), "Missing draft history incident")
    for file in (base / "tasks").glob("*.xml"):
        root = ElementTree.parse(file).getroot()
        action = root.findall("./{*}Actions/*")
        require(file.stem in TASKS and len(action) == 1 and action[0].tag.endswith("}Exec")
                and TASKS[file.stem].lower() in action[0].findtext("{*}Arguments", "").lower(),
                f"Invalid task definition: {file.name}")
        if file.stem == "updates":
            require((base / "updates/installed.json").is_file() and (base / "updates/updater.py").is_file(),
                    "Missing updater registration")
        if file.stem == "startup":
            require((base / "startup/Start-Suite.ps1").is_file(), "Missing startup launcher")
