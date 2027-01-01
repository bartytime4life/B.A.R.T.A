"""Central Storage live archives. Python 3.13+ on Windows, 3.12+ on Linux."""
import argparse
import ctypes
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import zipfile
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4
import suite_drafts
import central_state

from backup import MAINTENANCE, maintenance_source, validate_maintenance
from backup import TRAINING_DB, TRAINING_TABLES
from backup import SAFETY, safety_source, validate_safety
from backup import PAYROLL_DB, payroll_source, validate_payroll
from backup import SUPPORT_DB, support_source, validate_support
from backup import PORTAL_DB, PORTAL_FILES, missing_uploads, portal_paths, validate_portal
from backup import OWN_FOLDERS, outside, sales_home
from backup import DATABASES, ROOTS, absolute, digest, require, separate, inventory, check, tree

CORE_PROJECTS = ("Operations", "Sales", "Purchasing Manager", "Accounting",
            "Shipping & Receiving", "Workflow", "Production-demand-desk")
TRAINING = "Continuing Education & Training"
PAYROLL = "Payroll"
PORTAL = "Employee Portal"
SUPPORT = "Product Support"
PROJECTS = CORE_PROJECTS + ("Maintenance", "Compliance & Safety", TRAINING, PAYROLL, PORTAL, SUPPORT)
REPO_NAMES = {SUPPORT: "product-line-customer-support-",
              PORTAL: "Employee-portal",
              TRAINING: "Continuing-Education-Training",
              "Compliance & Safety": "compliance-safety",
              "Purchasing Manager": "purchasing-manager",
              "Shipping & Receiving": "bartytime4life-Shipping---Receiving",
              "Production-demand-desk": "production-demand-desk"}
SITE_APPS = {"sales/sales.sqlite": "Sales", "workflow/workflow.sqlite": "Workflow",
             "site/purchasing/purchasing.sqlite": "Purchasing Manager",
             "site/shipping/shipping.sqlite": "Shipping & Receiving",
             "site/desk/desk.sqlite": "Production-demand-desk",
             "site/ledger/directory.sqlite3": "Accounting"}
LAUNCHER_DATABASES = {
    "launcher/helpdesk/tickets.sqlite": ("helpdesk", "tickets.sqlite"),
    "launcher/marketing/campaigns.sqlite": ("marketing", "campaigns.sqlite"),
}
PROVIDERS = ("Dropbox", "Google Drive", "OneDrive")
BASE = Path(__file__).resolve().parent.parent
HOME = Path.home() / "Central Storage Backups"
IGNORE = {".git", ".venv", "__pycache__", "node_modules", ".pytest_cache"}
DB = re.compile(r"\.(sqlite3?|db)$", re.I)
# The apps keep dated copies of their databases in backups and delete the oldest ones themselves.
DATED = re.compile(r"/backups/(?:[^/]+/)*[^/]*\d{4}-?\d\d-?\d\d[^/]*$")
SIDE = re.compile(r"\.(sqlite3?|db)-(shm|journal|wal)$", re.I)


def load(path):
    return json.loads(path.read_bytes()) if path.exists() else {}


def save(path, obj):
    tmp = path.with_name(uuid4().hex + ".tmp")
    tmp.write_text(json.dumps(obj, indent=2), encoding="utf8")
    tmp.replace(path)


def installed(folder, name):
    # These joined later. A folder of someone's own payroll or staff papers must not be taken for the app.
    return folder.is_dir() and (name not in (PAYROLL, PORTAL) or (folder / "server.mjs").is_file())


def project_folder(base, name):
    # Keep archive paths stable across a reinstall from GitHub or its source ZIP.
    repo = REPO_NAMES.get(name, name)
    choices = dict.fromkeys(base / part for part in (name, repo, repo + "-main"))
    found = [path for path in choices if installed(path, name)]
    require(len(found) <= 1, f"Multiple folders for {name}. Keep one active installation in {base}.")
    return found[0] if found else base / name


def launcher_paths(home):
    """Only the two persistent launcher DBs, not sibling files or sample memory stores."""
    root = home / ".barta"
    paths = {}
    for label, (folder, filename) in LAUNCHER_DATABASES.items():
        source = root / folder / filename
        for candidate in (root, source.parent, source):
            if os.path.lexists(candidate):
                safe(candidate)
        if source.exists():
            require(source.is_file(), f"Invalid launcher database at {source}")
            paths[label] = source
    return paths


def validate_launcher(db):
    columns = {row[1] for row in db.execute("PRAGMA table_info(tickets)")}
    require({"id", "data"} <= columns, "Invalid launcher database schema")
    for (data,) in db.execute("SELECT data FROM tickets"):
        try:
            record = json.loads(data)
        except (ValueError, TypeError):
            raise ValueError("Invalid launcher record") from None
        require(isinstance(record, dict) and isinstance(record.get("title"), str) and
                isinstance(record.get("history"), list), "Invalid launcher record")


def discover(base, home, env):
    paths = {}
    registered = load(home / "Central Storage Backups" / "apps.json")
    for name in PROJECTS:
        folder = absolute(registered[name]) if name in registered else project_folder(base, name)
        if installed(folder, name) or name in registered:
            paths["projects/" + name] = folder
    require(paths, "No installed business apps found")
    # Include only the private database, never unrelated files in its parent.
    if "projects/" + TRAINING in paths:
        saved = load(home / "Central Storage Backups" / "training-home.json").get("home")
        configured = env.get("TRAINING_HOME")
        folder = absolute(configured or saved or home / "Business Suite Data" / "Training")
        require(not saved or absolute(saved) == folder, "TRAINING_HOME differs from the registered location")
        training = folder / "training.sqlite"
        if training.exists():
            safe(training)
            paths[TRAINING_DB] = training
    # A pre-suite Windows monitor can still be running a different checkout.
    # Include only its active SQLite file, never the rest of a synced folder.
    desk = paths.get("projects/Production-demand-desk")
    if desk and env.get("LOCALAPPDATA") and not (env.get("DESK_DB") or env.get("DESK_DATA_ROOT")):
        config = Path(env["LOCALAPPDATA"]) / "ProductionDemandDesk/monitor-config.json"
        if config.is_file():
            root = json.loads(config.read_text(encoding="utf-8-sig")).get("root")
            if root and Path(root).is_absolute() and not str(root).startswith("\\\\"):
                active = absolute(root)
                if active != desk and (active / "server.cjs").is_file() and (active / "desk.sqlite").is_file():
                    paths["overrides/desk.sqlite"] = active / "desk.sqlite"
    for name, folder in (("sales", env.get("SALES_HOME") or sales_home(home)),
                         ("workflow", env.get("WORKFLOW_HOME") or home / ".workflow")):
        folder = absolute(folder)
        if folder.exists() or env.get(name.upper() + "_HOME"):
            paths[name] = folder
    registration = load(home / "Central Storage Backups" / "maintenance.json")
    maintenance = maintenance_source(home, env, registration.get("home"))
    if maintenance:
        separate([maintenance, *paths.values()])
        paths[MAINTENANCE] = maintenance
    safety = safety_source(home, env)
    if safety:
        for existing in paths.values():
            separate([existing, safety])
        paths[SAFETY] = safety
    payroll = payroll_source(home, env)
    if payroll:
        for existing in paths.values():
            separate([existing, payroll])
        paths[PAYROLL_DB] = payroll
    # The suite doesn't install Product Support yet, so only its records are copied, not the program.
    support = support_source(home, env)
    if support:
        for existing in paths.values():
            separate([existing, support])
        paths[SUPPORT_DB] = support
    portal = portal_paths(home, env)
    for source in portal.values():
        for existing in paths.values():
            separate([existing, source])
    paths.update(portal)
    launcher = launcher_paths(home)
    for source in launcher.values():
        for existing in paths.values():
            separate([existing, source])
    paths.update(launcher)
    roots = {absolute(env[k + "_DATA_ROOT"]) for k in ROOTS if env.get(k + "_DATA_ROOT")}
    require(len(roots) <= 1, "Configured site roots disagree")
    if roots:
        root = roots.pop()
        require((root / "site.json").is_file(), "Configured site.json is missing")
        if maintenance:
            separate([root, maintenance])
        if safety:
            outside(root, safety, home)
        if payroll:
            outside(root, payroll, home)
        if support:
            outside(root, support, home)
        for source in portal.values():
            outside(root, source, home)
        for source in launcher.values():
            separate([root, source])
        paths["site"] = root
    for key, dest in (("LEDGER_DATA", "overrides/ledger"), ("WORKFLOW_SALES_CSV", "inputs/sales.csv"),
                      ("DESK_DB", "overrides/desk.sqlite"), ("PURCHASING_DB", "overrides/purchasing.sqlite"),
                      ("SHIPPING_DB", "overrides/shipping.sqlite")):
        if env.get(key):
            paths[dest] = absolute(env[key])
    for name, path in paths.items():
        require(path.is_file() if name.endswith((".csv", ".sqlite")) else path.is_dir(),
                f"Missing {name} at {path}")
    if TRAINING_DB in paths:
        for key, source in paths.items():
            if key == "site":
                outside(source, paths[TRAINING_DB], home)
            elif key != TRAINING_DB:
                separate([paths[TRAINING_DB], source])
    return paths


def register_project(name, folder):
    require(name in PROJECTS, "Unknown project")
    marker = {"Accounting": "src/app.py", "Production-demand-desk": "server.cjs"}.get(name, "server.mjs")
    require((folder / marker).is_file(), f"Missing {marker} in {folder}")
    separate([HOME, folder])
    HOME.mkdir(mode=0o700, exist_ok=True)
    suite_drafts.sync(HOME)
    config = HOME / "apps.json"
    registered = load(config)
    if name in registered:
        old = absolute(registered[name])
        require(old == folder or not old.is_dir(), f"Another copy of {name} is registered at {old}")
    else:
        old = project_folder(BASE, name)
        require(old == folder or not installed(old, name), f"Another copy of {name} exists at {old}")
    if name == "Maintenance" and os.environ.get("CMMS_HOME"):
        # Task Scheduler does not inherit the launching shell's environment.
        directory = absolute(os.environ["CMMS_HOME"])
        separate([HOME, folder, directory])
        config_path = HOME / "maintenance.json"
        if load(config_path).get("home") != str(directory):
            save(config_path, {"home": str(directory)})
    if name == "Compliance & Safety" and os.environ.get("SAFETY_HOME"):
        directory = absolute(os.environ["SAFETY_HOME"])
        separate([HOME, folder, directory])
        config_path = HOME / "safety.json"
        saved = load(config_path).get("home")
        require(not saved or absolute(saved) == directory, "Another Safety database is registered")
        if (directory / "safety.sqlite").is_file() and not saved:
            save(config_path, {"home": str(directory)})
    if name == TRAINING:
        location = HOME / "training-home.json"
        folder_home = absolute(os.getenv("TRAINING_HOME") or Path.home() / "Business Suite Data" / "Training")
        separate([HOME, folder, folder_home])
        prior = load(location).get("home")
        require(not prior or absolute(prior) == folder_home, "Review training-home.json before moving Training")
        if not prior:
            save(location, {"home": str(folder_home)})
    if name not in registered and old == folder:
        return  # Standard sibling, discover it automatically even after a rename.
    if registered.get(name) != str(folder):
        registered[name] = str(folder)
        save(config, registered)


def safe(path):
    require(not path.is_symlink() and not path.is_junction(), f"Linked path: {path}")


def files(paths):
    # An app's own folder inside the shared one is copied under its own name, not a second time here.
    own = {paths[name].parent for name in OWN_FOLDERS if name in paths}

    def walk(name, path):
        safe(path)
        if path.is_dir():
            yield name, path, True
            for child in sorted(path.iterdir()):
                if name in {"sales", "workflow"} and re.fullmatch(r"\.central-request-[a-f0-9]{32}", child.name):
                    continue
                if name == "site" and child in own:
                    safe(child)
                    continue
                if child.name in IGNORE or (name, child.name) in {
                        ("site", "snapshots"), ("site/ledger", "backups"), ("overrides/ledger", "backups")}:
                    continue
                yield from walk(name + "/" + child.name, child)
        elif not SIDE.search(name):
            require(path.is_file(), f"Unsupported file {path}")
            yield name, path, False
    for name, path in paths.items():
        yield from walk(name, path)


def ps(script):
    return subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
                           "$ErrorActionPreference='Stop'; " + script], check=True,
                          stdout=subprocess.PIPE, text=True, timeout=180).stdout.strip()


@contextmanager
def shadow(paths):
    drives = {p.anchor for p in paths.values()}
    require(len(drives) == 1, "Snapshot mode needs one local source volume")
    drive = drives.pop()
    require(re.fullmatch(r"[A-Za-z]:\\", drive), "Expected a drive letter")
    for path in paths.values():
        for parent in path.parents:
            safe(parent)
            require(parent == Path(drive) or not parent.is_mount(), f"Mounted volume: {parent}")
    ident = ps("$s=Invoke-CimMethod -ClassName Win32_ShadowCopy -MethodName Create "
               "-Arguments @{Volume='" + drive + "';Context='ClientAccessible'}; "
               "if($s.ReturnValue -ne 0){throw $s.ReturnValue}; $s.ShadowID")
    require(re.fullmatch(r"\{[a-fA-F0-9-]{36}\}", ident), "No shadow ID")
    query = "Get-CimInstance Win32_ShadowCopy | Where-Object { $_.ID -eq '" + ident + "' }"
    try:
        device = ps(query + " | Select-Object -ExpandProperty DeviceObject")
        require(re.fullmatch(r"\\\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy\d+", device), "No shadow device")
        yield {name: Path(device) / path.relative_to(drive) for name, path in paths.items()}
    finally:
        ps(query + " | Remove-CimInstance")


def copy_db(src, dst, frozen):
    try:
        return sqlite_copy(src, dst, frozen)
    except sqlite3.OperationalError as exc:
        if frozen or src.name not in ("workflow.sqlite", "sales.sqlite") or getattr(exc, "sqlite_errorcode", 0) not in (5, 6):
            raise
    # Only the app's own connection can read its exclusively locked database.
    request = src.parent / (".central-request-" + uuid4().hex)
    request.mkdir(mode=0o700)
    try:
        ready = request / "ready.sqlite"
        deadline = time.monotonic() + 90
        while not ready.exists():
            if time.monotonic() > deadline:
                raise TimeoutError(f"{src.stem.title()} did not answer. Check its backup integration and restart the app normally.")
            time.sleep(.25)
        safe(request)
        safe(ready)
        sqlite_copy(ready, dst, False)
    finally:
        if not (request / "pending.sqlite").exists():
            shutil.rmtree(request)


def sqlite_copy(src, dst, frozen):
    # Recover rollback journals and committed WAL frames only on disposable copies.
    with tempfile.TemporaryDirectory(dir=dst.parent) as temp:
        if frozen:
            work = Path(temp) / "source.sqlite"
            shutil.copyfile(src, work)
            for suffix in ("-wal", "-journal"):
                side = Path(str(src) + suffix)
                if side.exists():
                    safe(side)
                    shutil.copyfile(side, Path(str(work) + suffix))
            uri = work.as_uri() + "?mode=rw"
        else:
            uri = src.as_uri() + "?mode=ro"
        deadline = time.monotonic() + 45

        def progress(status, remaining, total):
            if remaining and time.monotonic() > deadline:
                raise TimeoutError(f"Busy database {src}. Enable Windows snapshots.")

        with closing(sqlite3.connect(uri, uri=True, timeout=3)) as source, closing(sqlite3.connect(dst)) as db:
            source.execute("PRAGMA trusted_schema=OFF")
            require(source.execute("PRAGMA page_count").fetchone()[0], f"Empty database {src}")
            source.backup(db, pages=256, progress=progress, sleep=0.1)
            db.execute("PRAGMA trusted_schema=OFF")
            db.execute("PRAGMA journal_mode=DELETE")
            if db.execute("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='sessions'").fetchone():
                db.execute("DELETE FROM sessions")
                db.commit()
                db.execute("VACUUM")
            require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)], f"Invalid SQLite: {src}")


def capture(paths, target, frozen):
    databases = []
    regular = {}
    for name, src, directory in files(paths):
        dst = target / name
        if directory:
            dst.mkdir(parents=True, exist_ok=True)
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        if DB.search(name):
            copy_db(src, dst, frozen)
            databases.append(name)
        else:
            shutil.copyfile(src, dst)
            if not frozen:
                regular[name] = digest(dst)
    if not frozen:
        after = {name: digest(src) for name, src, directory in files(paths)
                 if not directory and not DB.search(name)}
        require(regular == after, "Files changed during capture, retrying is required")
        require(set(databases) == {name for name, _, directory in files(paths)
                                   if not directory and DB.search(name)}, "Database list changed")
    return databases


def validate(data, info):
    actual = inventory(tree(data))
    require(info["format"] == "central-live-1" and actual == info["entries"], "Archive checksum mismatch")
    central_state.validate(data, info, actual)
    projects = info.get("projects", list(CORE_PROJECTS))
    require(projects and projects == [name for name in PROJECTS if (data / "projects" / name).is_dir()],
            "Missing or unexpected project folders")
    if MAINTENANCE in actual:
        require(MAINTENANCE in info["databases"], "Unlisted Maintenance database")
    if SAFETY in actual:
        require(SAFETY in info["databases"], "Unverified Safety database")
    if PAYROLL_DB in actual:
        require(PAYROLL_DB in info["databases"], "Unverified Payroll database")
    if SUPPORT_DB in actual:
        require(SUPPORT_DB in info["databases"], "Unverified Product Support database")
    if PORTAL_DB in actual:
        require(PORTAL_DB in info["databases"], "Unverified Employee Portal database")
    if TRAINING_DB in actual:
        require(TRAINING_DB in info["databases"] and TRAINING in projects, "Unlisted training database")
    for name in LAUNCHER_DATABASES:
        if name in actual:
            require(name in info["databases"], "Unverified launcher database")
    for name in info["databases"]:
        require(name in actual and DB.search(name), "Invalid database entry")
        with closing(sqlite3.connect((data / name).as_uri() + "?mode=ro&immutable=1", uri=True)) as db:
            db.execute("PRAGMA trusted_schema=OFF")
            require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)], f"Damaged: {name}")
            if name in LAUNCHER_DATABASES:
                validate_launcher(db)
            if name == MAINTENANCE:
                validate_maintenance(db)
            if name == SAFETY:
                validate_safety(db)
            if name == PAYROLL_DB:
                validate_payroll(db)
            if name == SUPPORT_DB:
                validate_support(db)
            if name == PORTAL_DB:
                validate_portal(db, PORTAL_FILES in actual)
            if name == TRAINING_DB:
                tables = {row[0] for row in db.execute("SELECT name FROM sqlite_schema WHERE type='table'")}
                require(TRAINING_TABLES <= tables, "Invalid training schema")
                require(not db.execute("PRAGMA foreign_key_check").fetchone(), "Broken training references")
    operations = info.get("operations_site", False)
    if operations:
        require("site" in actual, "Missing Operations site")
    if "site" in actual:
        mapping = tree(data)
        for app in ("shipping", "desk", "purchasing"):
            override = data / "overrides" / (app + ".sqlite")
            if override.exists():
                mapping = {f"site/{app}/{app}.sqlite": override, **mapping}
                actual[f"site/{app}/{app}.sqlite"] = digest(override)
        ledger = data / "overrides/ledger"
        if ledger.exists():
            mapping = {"site/ledger": ledger, **mapping}
            actual.update(inventory({"site/ledger": ledger}))
        if operations:
            # An installed checkout does not imply a provisioned Sales or Workflow home.
            # Require every publisher, plus any additional home included in the archive.
            for name in ("site/outbox", *DATABASES):
                if name.startswith("site/") or name.split("/")[0] in actual:
                    require(name in actual, f"Missing {name}")
        # An installed app has no database until it is first opened. archive() stops when one
        # that was protected before goes missing, so this accepts only apps never opened.
        check(mapping, actual, "verify", partial=True)
        return [SITE_APPS[name] for name in DATABASES if name not in actual and SITE_APPS[name] in projects]
    return []


def unpack(archive, target):
    require(not os.path.lexists(target), "Choose a new recovery folder")
    target.mkdir(mode=0o700)
    with zipfile.ZipFile(archive) as z:
        for member in z.infolist():
            parts = member.filename.rstrip("/").split("/")
            require(parts[0] == "data" or parts == ["manifest.json"], "Unexpected archive entry")
            require(all(p not in ("", ".", "..") and not re.search(r"[:\\]", p) for p in parts), "Unsafe entry")
            dest = target.joinpath(*parts)
            if member.is_dir():
                dest.mkdir(parents=True, exist_ok=True)
            else:
                dest.parent.mkdir(parents=True, exist_ok=True)
                with z.open(member) as src, dest.open("xb") as dst:
                    shutil.copyfileobj(src, dst)
    info = load(target / "manifest.json")
    info["waiting"] = validate(target / "data", info)
    return info


def plan(target, stamp):
    """Say where each recovered group came from, with the commands to put it back. Changes nothing."""
    data = target / "data"
    note = data / "central" / "registration.json"
    require(note.is_file(), "This recovery has no list of original locations. Use the table in docs/suite.md")
    sources = load(note).get("sources")
    require(isinstance(sources, dict) and all(isinstance(v, str) for v in sources.values()), "Invalid list of original locations")
    quote = lambda path: "'" + str(path).replace("'", "''") + "'"
    inside = lambda child, parent: child != parent and child.lower().replace("/", "\\").startswith(parent.lower().replace("/", "\\").rstrip("\\") + "\\")
    lines = []
    for key in sorted(sources):
        recovered, original = data.joinpath(*key.split("/")), sources[key]
        if not os.path.lexists(recovered):
            continue
        name = re.split(r"[\\/]", original.rstrip("\\/"))[-1]
        lines += ["", key, "  Recovered copy: " + str(recovered), "  Belongs at:     " + original,
                  f"  Rename-Item -LiteralPath {quote(original)} -NewName {quote(name + '.before-recovery-' + stamp)}"]
        if recovered.is_dir():
            lines.append(f"  Copy-Item -LiteralPath {quote(recovered)} -Destination {quote(original)} -Recurse")
            held = sorted(k for k, v in sources.items() if inside(v, original))
            if held:
                lines.append("  Renaming this folder also moves away: " + ", ".join(held) + ". Put those back after it, before any app starts.")
        else:
            # The folder can be gone too, or not yet back after its own group was restored.
            parent = original.rstrip("\\/")[:-len(name)].rstrip("\\/")
            if parent and not parent.endswith(":"):
                lines.append(f"  New-Item -ItemType Directory -Force -Path {quote(parent)} | Out-Null")
            lines.append(f"  Copy-Item -LiteralPath {quote(recovered)} -Destination {quote(original)}")
            lines.append("  If files named like it with -wal, -shm or -journal sit beside the old one, rename them the same way.")
    require(lines, "Nothing in this recovery has a known original location")
    return ["Nothing has been changed. Stop the apps first, then run only the lines for what you want back.",
            "Rename-Item fails when the old item is already gone. That is fine: go on to Copy-Item.", *lines]


def archive(paths, store, frozen, previous=(), previous_projects=(), *, operations_site=False,
            central_previous=None):
    projects = [name for name in PROJECTS if "projects/" + name in paths]
    lost = set(previous_projects) - set(projects)
    require(not lost, f"Previously protected projects missing: {sorted(lost)}")
    for path in paths.values():
        separate([store, path])
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    output = store / f"Central-{stamp}-{uuid4().hex[:8]}.zip"
    with tempfile.TemporaryDirectory(dir=store, prefix=".partial-") as temp:
        stage = Path(temp)
        data = stage / "data"
        if frozen:
            with shadow(paths) as snapshot:
                databases = capture(snapshot, data, True)
        else:
            databases = capture(paths, data, False)
        draft_count, draft_status = suite_drafts.snapshot(store, data)
        if central_previous is not None:
            protected = central_state.snapshot(store, data, paths, copy_db, central_previous)
            if (data / central_state.HISTORY).is_file():
                databases.append(central_state.HISTORY)
        missing = {name for name in set(previous) - set(databases) if not DATED.search(name)}
        require(not missing, f"Previously protected databases missing: {sorted(missing)}")
        if central_previous is not None:
            central_state.baseline(data, projects, databases, protected)
        entries = inventory(tree(data))
        empty = [app for app in projects if not any(k.startswith("projects/" + app + "/") for k in entries)]
        info = dict(format="central-live-1", utc=stamp, mode="VSS" if frozen else "SQLite online",
                    entries=entries, databases=databases, empty=empty, projects=projects,
                    drafts=draft_count, draft_status=draft_status)
        lost_files = missing_uploads(data)
        if lost_files:
            info["missing_files"] = lost_files
        if central_previous is not None:
            info["central_files"] = protected
        if operations_site:
            info["operations_site"] = True
        package = stage / "archive.zip"
        with zipfile.ZipFile(package, "x", zipfile.ZIP_DEFLATED) as z:
            z.writestr("manifest.json", json.dumps(info, indent=2))
            for name in entries:
                z.write(data / name, "data/" + name)
        info["waiting"] = unpack(package, stage / "verify")["waiting"]
        package.rename(output)
    return output, info


def secondary(archive_path, options, paths, *, includes_launcher=False, allow_launcher=False):
    results = {}
    for provider in PROVIDERS:
        if not options.get(provider):
            continue
        try:
            require(not includes_launcher or allow_launcher,
                    "Launcher databases added; review confidentiality and approve secondary scope")
            folder = absolute(options[provider])
            require(folder.is_dir(), "Sync folder unavailable")
            dest = folder / "Central Storage Backups"
            for src in [archive_path.parent, *paths.values()]:
                separate([dest, src])
            dest.mkdir(exist_ok=True)
            target = dest / archive_path.name
            with tempfile.TemporaryDirectory(dir=dest, prefix=".copy-") as tmp:
                part = Path(tmp) / "copy.part"
                shutil.copyfile(archive_path, part)
                require(digest(part) == digest(archive_path), "Copy checksum mismatch")
                require(not target.exists(), "Copy already exists")
                part.rename(target)
            results[provider] = "Verified in sync folder"
        except (OSError, ValueError) as exc:
            results[provider] = "Failed: " + str(exc)
    return results


def acquire_backup_lock(lock, timeout=120):
    """Serialize startup and pre-update backups without accepting a stale archive."""
    if sys.platform == "win32":
        import msvcrt

        def attempt():
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
    else:
        import fcntl

        def attempt():
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    deadline = time.monotonic() + timeout
    lock.seek(0)
    while True:
        try:
            attempt()
            return
        except (PermissionError, BlockingIOError) as exc:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError("Central backup lock unavailable. Retry after the active backup finishes.") from exc
            time.sleep(min(1, remaining))


def run():
    HOME.mkdir(mode=0o700, exist_ok=True)
    with (HOME / "running.lock").open("a+b") as lock:
        acquire_backup_lock(lock)
        status = HOME / "status.json"
        state = load(status)
        state.update(attempt=datetime.now().astimezone().isoformat(timespec="seconds"), result="Running")
        save(status, state)
        try:
            paths = discover(BASE, Path.home(), os.environ)
            # Volume snapshots need Windows and an administrator. Otherwise SQLite copies each open database.
            elevated = sys.platform == "win32" and bool(ctypes.windll.shell32.IsUserAnAdmin())
            prior = state.get("projects", CORE_PROJECTS if state.get("last") else ())
            # Central's own settings and scheduled tasks exist only on Windows.
            central = state.get("central_files", []) if sys.platform == "win32" else None
            output, info = archive(paths, HOME, elevated, state.get("databases", []), prior,
                                   central_previous=central,
                                   operations_site=os.environ.get("CENTRAL_OPERATIONS_SITE") == "1")
            state.update(last=str(output), databases=info["databases"], empty=info["empty"],
                         waiting=info["waiting"],
                         central_files=info.get("central_files", []),
                         drafts=info["drafts"], draft_status=info["draft_status"],
                         projects=info["projects"], mode=info["mode"], missing_files=info.get("missing_files", 0), result="Local backup verified", copies={})
            save(status, state)
            state["copies"] = secondary(
                output, load(HOME / "cloud.json"), paths,
                includes_launcher=any(name in info["databases"] for name in LAUNCHER_DATABASES),
                allow_launcher=os.environ.get("CENTRAL_LAUNCHER_SECONDARY") == "1")
            save(status, state)
            if HOME == suite_drafts.HOME and (HOME / "draft-sync.json").exists():
                try:
                    import draft_verify
                    draft_verify.check(due=True)
                except (OSError, ValueError, ImportError, KeyError):
                    # A cloud status issue must not invalidate a verified local archive.
                    pass
            print(output)
            return int(any(v.startswith("Failed") for v in state["copies"].values()))
        except Exception as exc:
            state.update(result="Failed: " + str(exc))
            save(status, state)
            raise


if __name__ == "__main__":
    if sys.argv[1:2] == ["register"]:
        if len(sys.argv) != 4:
            sys.exit("Usage: live.py register APP FOLDER")
        try:
            register_project(sys.argv[2], absolute(sys.argv[3]))
        except (ValueError, OSError) as exc:
            sys.exit(str(exc))
        sys.exit(0)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["check", "run", "restore", "verify", "plan"])
    parser.add_argument("archive", nargs="?", type=absolute)
    parser.add_argument("target", nargs="?", type=absolute)
    args = parser.parse_args()
    if args.action == "check":
        try:
            paths = discover(BASE, Path.home(), os.environ)
            for label, folder in paths.items():
                separate([HOME, folder])
                print(label, "=", folder)
        except (OSError, ValueError) as exc:
            print("Check backup sources:", exc, file=sys.stderr)
            sys.exit(2)
        sys.exit(0)
    if args.action == "run":
        sys.exit(run())
    if args.action == "plan":
        # The first argument is the recovery folder here, not a ZIP.
        try:
            require(args.archive and args.archive.is_dir(), "Specify the recovery folder")
            print("\n".join(plan(args.archive, datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ"))))
        except (OSError, ValueError) as exc:
            sys.exit(str(exc))
        sys.exit(0)
    require(args.archive, "Specify the archive")
    if args.action == "restore":
        require(args.target, "Specify the recovery folder")
        unpack(args.archive, args.target)
        print("Recovered to", args.target)
    else:
        with tempfile.TemporaryDirectory(dir=args.archive.parent) as temp:
            print("Verified", unpack(args.archive, Path(temp) / "check")["utc"])
