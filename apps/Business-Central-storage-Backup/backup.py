"""Offline backup and staged recovery for one integrated site. Python 3.12+."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import sys
import tempfile
from contextlib import closing
from datetime import datetime, timezone
from uuid import uuid4

MAINTENANCE = "maintenance/desk.sqlite"


def maintenance_source(home, env, registered=None):
    configured = env.get("CMMS_HOME")
    if registered and configured:
        require(absolute(registered) == absolute(configured),
                "CMMS_HOME disagrees with the registered Maintenance folder. Check registration.")
    folder = absolute(configured or registered or home / ".maintenance-desk")
    source = folder / "desk.sqlite"
    if configured or registered or folder.exists():
        require(source.is_file(), f"Missing Maintenance database at {source}")
        return source


def validate_maintenance(db):
    row = db.execute("SELECT rev, data FROM desk WHERE id=1").fetchone()
    require(row and isinstance(row[0], int) and row[0] >= 0, "Missing Maintenance record")
    state = json.loads(row[1])
    require(isinstance(state, dict) and state.get("site") and
            all(isinstance(state.get(key), list) for key in ("assets", "jobs", "parts", "events", "tickets")),
            "Invalid Maintenance record")


TRAINING_DB = "training/training.sqlite"
TRAINING_TABLES = {"people", "courses", "assignments", "records", "revision"}
SAFETY = "safety/safety.sqlite"


def safety_source(home, env):
    config = home / "Central Storage Backups/safety.json"
    saved = json.loads(config.read_bytes())["home"] if config.exists() else None
    configured = env.get("SAFETY_HOME")
    if configured and saved:
        require(absolute(configured) == absolute(saved), "SAFETY_HOME differs from registered Safety folder")
    folder = absolute(configured or saved or home / "Business Suite Data/Safety")
    source = folder / "safety.sqlite"
    if source.exists() or configured or saved:
        require(source.is_file(), f"Missing Safety database at {source}")
        return source


def validate_safety(db):
    require(db.execute("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='register'").fetchone(),
            "Missing Safety register")
    record = db.execute("SELECT version, data FROM register WHERE id=1").fetchone()
    require(record and isinstance(record[0], int) and record[0] >= 0, "Missing Safety state")
    state = json.loads(record[1])
    require(isinstance(state, dict) and all(isinstance(state.get(k), list) for k in ("rows", "events")),
            "Invalid Safety state")


PAYROLL_DB = "payroll/payroll.sqlite"
PAYROLL_TABLES = {"employees", "terms", "runs", "activity", "revision"}


def payroll_source(home, env):
    configured = env.get("PAYROLL_HOME")
    source = absolute(configured or home / "Business Suite Data/Payroll") / "payroll.sqlite"
    if source.exists() or configured:
        require(source.is_file(), f"Missing Payroll database at {source}")
        return source


def validate_payroll(db):
    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_schema WHERE type='table'")}
    require(PAYROLL_TABLES <= tables, "Invalid Payroll schema")
    require(not db.execute("PRAGMA foreign_key_check").fetchone(), "Broken Payroll references")


SUPPORT_DB = "support/support.sqlite"
SUPPORT_TABLES = {"products", "units", "customers", "cases", "entries", "activity"}


def support_source(home, env):
    configured = env.get("SUPPORT_HOME")
    source = absolute(configured or home / "Business Suite Data/Support") / "support.sqlite"
    if source.exists() or configured:
        require(source.is_file(), f"Missing Product Support database at {source}")
        return source


def validate_support(db):
    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_schema WHERE type='table'")}
    require(SUPPORT_TABLES <= tables, "Invalid Product Support schema")
    require(not db.execute("PRAGMA foreign_key_check").fetchone(), "Broken Product Support references")


PORTAL_DB = "portal/portal.sqlite"
PORTAL_FILES = "portal/files"
PORTAL_TABLES = {"records"}


def portal_source(home, env):
    configured = env.get("PORTAL_HOME")
    source = absolute(configured or home / "Business Suite Data/Portal") / "portal.sqlite"
    if source.exists() or configured:
        require(source.is_file(), f"Missing Employee Portal database at {source}")
        return source


def portal_paths(home, env):
    """The records and the uploads. The portal's own dated copies beside them stay out."""
    source = portal_source(home, env)
    if not source:
        return {}
    uploads = source.with_name("files")
    return {PORTAL_DB: source, **({PORTAL_FILES: uploads} if uploads.is_dir() else {})}


def validate_portal(db, uploads):
    columns = {row[1] for row in db.execute("PRAGMA table_info(records)")}
    require({"kind", "id", "value"} <= columns, "Invalid Employee Portal schema")
    require(uploads or not db.execute("SELECT 1 FROM records WHERE kind='file' LIMIT 1").fetchone(),
            "Missing Employee Portal uploads")


def missing_uploads(data):
    """How many files the Employee Portal's records name that are not in its files folder.

    The backup still finishes, because the other records are worth keeping. It says so, so that someone can look."""
    if not (data / PORTAL_DB).is_file():
        return 0
    with closing(sqlite3.connect((data / PORTAL_DB).as_uri() + "?mode=ro&immutable=1", uri=True)) as db:
        try:
            keys = db.execute("SELECT id FROM records WHERE kind='file'").fetchall()
        except sqlite3.DatabaseError:
            return 0  # Not a portal database. The check of the finished archive refuses it.
        return sum(not (data / PORTAL_FILES / key).is_file() for key, in keys)


def sales_home(home):
    # Earlier Sales versions put a longer name before "-sales". A folder with orders in it stays in use.
    found = [path.parent for path in (*home.glob(".*-sales/sales.sqlite"), home / ".sales/sales.sqlite")
             if path.is_file()]
    require(len(found) <= 1, "More than one Sales folder: " + ", ".join(sorted(map(str, found)))
            + ". Set SALES_HOME to the one Sales uses.")
    return found[0] if found else home / ".sales"


ROOTS = ("OPERATIONS", "SALES", "WORKFLOW", "LEDGER", "PURCHASING", "SHIPPING", "DESK")
SHARED = ("site.json", "outbox", "reconcile", "intake", "exports", "model")
DATABASES = {
    "sales/sales.sqlite": {"settings", "orders"},
    "workflow/workflow.sqlite": {"settings", "tasks", "events"},
    "site/purchasing/purchasing.sqlite": {"workspace", "sessions"},
    "site/shipping/shipping.sqlite": {"arrival", "shipment", "sessions"},
    "site/desk/desk.sqlite": {"desk", "business"},
    "site/ledger/directory.sqlite3": {"companies", "sessions"},
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def absolute(value):
    path = Path(value)
    require(path.is_absolute(), f"Use an absolute path for {path}")
    return path.resolve()


def sources(env):
    roots = {absolute(env[key + "_DATA_ROOT"]) for key in ROOTS if env.get(key + "_DATA_ROOT")}
    require(len(roots) == 1, "Set OPERATIONS_DATA_ROOT. All configured site roots must agree.")
    root = roots.pop()
    result = {"site/" + name: root / name for name in SHARED
              if name in ("site.json", "outbox") or os.path.lexists(root / name)}
    result["sales"] = absolute(env.get("SALES_HOME") or sales_home(Path.home()))
    result["workflow"] = absolute(env.get("WORKFLOW_HOME") or Path.home() / ".workflow")
    result["site/ledger"] = absolute(env["LEDGER_DATA"]) if env.get("LEDGER_DATA") else root / "ledger"
    for app in ("purchasing", "shipping", "desk"):
        key = app.upper() + "_DB"
        if env.get(key):
            result[f"site/{app}/{app}.sqlite"] = absolute(env[key])
        else:
            result["site/" + app] = root / app
    maintenance = maintenance_source(Path.home(), env) if env.get("CMMS_HOME") else None
    if maintenance:
        require(not maintenance.is_relative_to(root), "Keep Maintenance outside the shared site")
        result[MAINTENANCE] = maintenance
    if env.get("WORKFLOW_SALES_CSV"):
        result["inputs/sales.csv"] = absolute(env["WORKFLOW_SALES_CSV"])
    if env.get("TRAINING_HOME"):
        training = absolute(env["TRAINING_HOME"]) / "training.sqlite"
        outside(root, training, Path.home(), "Keep Training outside the shared site")
        result[TRAINING_DB] = training
    safety = safety_source(Path.home(), env) if env.get("SAFETY_HOME") else None
    if safety:
        outside(root, safety, Path.home(), "Keep Safety outside the shared site")
        result[SAFETY] = safety
    payroll = payroll_source(Path.home(), env) if env.get("PAYROLL_HOME") else None
    if payroll:
        outside(root, payroll, Path.home(), "Keep Payroll outside the shared site")
        result[PAYROLL_DB] = payroll
    support = support_source(Path.home(), env) if env.get("SUPPORT_HOME") else None
    if support:
        outside(root, support, Path.home(), "Keep Product Support outside the shared site")
        result[SUPPORT_DB] = support
    if env.get("PORTAL_HOME"):
        for name, path in portal_paths(Path.home(), env).items():
            outside(root, path, Path.home(), "Keep Employee Portal outside the shared site")
            result[name] = path
    for name, path in result.items():
        file = name.endswith((".sqlite", ".csv", ".json"))
        require(path.is_file() if file else path.is_dir(), f"Missing {name} at {path}")
    for name in ("sales", "workflow"):
        require(not result[name].is_relative_to(root), f"Keep {name} outside the shared site")
    separate([path for key, path in result.items() if key != "inputs/sales.csv"])
    return root, result


# Records that have their own place in a backup, and the folder each app uses unless told otherwise.
OWN_FOLDERS = {TRAINING_DB: "Training", SAFETY: "Safety", PAYROLL_DB: "Payroll",
               SUPPORT_DB: "Support", PORTAL_DB: "Portal"}


def outside(root, source, home, message=None):
    """Those default folders may sit in the shared folder. Their records are still copied only once."""
    shared = home / "Business Suite Data"
    if root != shared or source.parent not in {shared / name for name in OWN_FOLDERS.values()}:
        require(not source.is_relative_to(root), message or f"Overlapping paths: {root} and {source}")


def separate(paths):
    for i, a in enumerate(paths):
        for b in paths[:i]:
            require(not (a.is_relative_to(b) or b.is_relative_to(a)), f"Overlapping paths: {a} and {b}")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def finished(journal):
    """SQLite ends a transaction by emptying, deleting or zeroing the header of its rollback journal.

    An app that keeps its database locked leaves the zeroed file behind, even after a clean close.
    Any other content may be needed to repair the database.
    """
    with journal.open("rb") as stream:
        header = stream.read(28)
    return not any(header)


def inventory(mapping, live=False):
    entries = {}

    def visit(name, path):
        require(not path.is_symlink() and not path.is_junction(), f"Linked path: {path}")
        if path.is_dir():
            entries[name] = None
            for item in sorted(path.iterdir()):
                if live and name == "site/ledger" and item.name == "backups":
                    continue
                visit(name + "/" + item.name, item)
        else:
            require(path.is_file(), f"Unsupported file: {path}")
            if live and re.search(r"\.sqlite3?-(wal|shm|journal)$", name):
                require(name.endswith("-shm") or not path.stat().st_size
                        or name.endswith("-journal") and finished(path),
                        f"Active journal at {path}. Stop and cleanly close the app.")
                return
            entries[name] = digest(path)

    for name, path in mapping.items():
        if live and name.endswith(".sqlite"):
            for suffix in ("-wal", "-journal"):
                sidecar = Path(str(path) + suffix)
                require(not sidecar.exists() or not sidecar.stat().st_size
                        or suffix == "-journal" and finished(sidecar), f"Active journal: {sidecar}")
        visit(name, path)
    return entries


def inspect_db(path, tables, site, mode, partial=False, uploads=False):
    require(path.is_file() and path.stat().st_size > 0, f"Missing or empty database: {path}")
    flags = "?mode=rw" if mode == "clean" and "sessions" in tables else "?mode=ro&immutable=1"
    with closing(sqlite3.connect(path.as_uri() + flags, uri=True)) as db:
        db.execute("PRAGMA trusted_schema=OFF")
        names = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        require(tables <= names, f"Wrong schema at {path}, missing {tables - names}")
        if tables == TRAINING_TABLES:
            require(not db.execute("PRAGMA foreign_key_check").fetchone(), "Broken training references")
        if tables == {"desk"}:
            validate_maintenance(db)
        if "register" in tables:
            validate_safety(db)
        if tables == PAYROLL_TABLES:
            validate_payroll(db)
        if tables == SUPPORT_TABLES:
            validate_support(db)
        if tables == PORTAL_TABLES:
            validate_portal(db, uploads)
        if "settings" in tables:
            pinned = db.execute("SELECT value FROM settings WHERE key='site'").fetchone()
            # Sales and Workflow record the site the first time they start with it.
            require(pinned == (site,) or partial and pinned is None, f"Wrong or unbound site at {path}")
        if "sessions" in tables and mode != "source":
            if mode == "clean":
                db.execute("DELETE FROM sessions")
                db.commit()
                db.execute("VACUUM")
            require(not db.execute("SELECT 1 FROM sessions LIMIT 1").fetchone(), f"Sessions in {path}")
        require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)], f"Damaged database: {path}")
        if "companies" in tables:
            return [row[0] for row in db.execute("SELECT id FROM companies")]


def check(mapping, entries, mode, *, partial=False):
    def locate(name):
        for prefix, path in mapping.items():
            if name == prefix or name.startswith(prefix + "/"):
                return path / Path(name).relative_to(prefix)
        raise ValueError(f"Missing {name}")

    meta = json.loads(locate("site/site.json").read_bytes())
    site = meta.get("site", "")
    require(re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", site) and len(site) <= 40
            and meta.get("currency") == "USD" and re.fullmatch(r"0\.2\.\d+", meta.get("spec", "")),
            "Expected a USD 0.2.x site.json with a valid site ID")
    if not partial or "site/outbox" in entries:
        require(locate("site/outbox").is_dir(), "Missing outbox")
    if MAINTENANCE in entries:
        inspect_db(locate(MAINTENANCE), {"desk"}, site, mode)
    if TRAINING_DB in entries:
        inspect_db(locate(TRAINING_DB), TRAINING_TABLES, site, mode)
    if SAFETY in entries:
        inspect_db(locate(SAFETY), {"register"}, site, mode)
    if PAYROLL_DB in entries:
        inspect_db(locate(PAYROLL_DB), PAYROLL_TABLES, site, mode)
    if SUPPORT_DB in entries:
        inspect_db(locate(SUPPORT_DB), SUPPORT_TABLES, site, mode)
    if PORTAL_DB in entries:
        inspect_db(locate(PORTAL_DB), PORTAL_TABLES, site, mode, uploads=PORTAL_FILES in entries)
    for name, tables in DATABASES.items():
        if partial and name not in entries:
            continue
        require(name in entries, f"Missing {name}")
        companies = inspect_db(locate(name), tables, site, mode, partial)
        for key in companies or []:
            book = f"site/ledger/books/{key}.sqlite3"
            require(book in entries, f"Missing Ledger books for {key}")
            inspect_db(locate(book), set(), site, mode)
    return site


def tree(folder):
    return {p.name: p for p in sorted(folder.iterdir())}


def verify(folder):
    manifest = folder / "manifest.json"
    data = folder / "data"
    require(not manifest.is_symlink() and not data.is_symlink() and not data.is_junction(), "Linked backup")
    expected = json.loads(manifest.read_bytes())
    mapping = tree(data)
    actual = inventory(mapping)
    require(expected["version"] == 1 and actual == expected["entries"], "Backup inventory or checksum mismatch")
    require(check(mapping, actual, "verify") == expected["site"], "Backup site mismatch")
    return expected


def backup(destination, env):
    root, mapping = sources(env)
    for source in [root, *mapping.values()]:
        separate([source, destination])
    before = inventory(mapping, live=True)
    site = check(mapping, before, "source")
    destination.mkdir(parents=True, exist_ok=True, mode=0o700)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    final = destination / f"{site}-{stamp}-{uuid4().hex[:8]}"
    with tempfile.TemporaryDirectory(dir=destination, prefix=".partial-") as tmp:
        stage = Path(tmp) / "set"
        stage.mkdir(mode=0o700)
        data = stage / "data"
        for name, checksum in before.items():
            target = data / name
            if checksum is None:
                target.mkdir(parents=True, exist_ok=True)
            else:
                prefix = next(k for k in mapping if name == k or name.startswith(k + "/"))
                source = mapping[prefix] / Path(name).relative_to(prefix)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, target)
        copied = inventory(tree(data))
        require(all(copied.get(k, False) == v for k, v in before.items()), "Copy mismatch")
        require(sources(env)[1] == mapping and inventory(mapping, live=True) == before,
                "Source changed during backup")
        check(tree(data), copied, "clean")
        info = dict(version=1, site=site, utc=stamp, entries=inventory(tree(data)))
        (stage / "manifest.json").write_text(json.dumps(info, indent=2), encoding="utf8")
        verify(stage)
        stage.rename(final)
    return final


def restore(folder, target):
    separate([folder, target])
    require(not os.path.lexists(target), "Restore requires a new directory")
    expected = verify(folder)
    target.mkdir(mode=0o700)
    shutil.copytree(folder / "data", target, dirs_exist_ok=True, copy_function=shutil.copyfile)
    mapping = tree(target)
    entries = inventory(mapping)
    require(entries == expected["entries"], "Restored files differ from backup")
    return check(mapping, entries, "verify")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("check")
    create = commands.add_parser("backup")
    create.add_argument("destination", type=absolute)
    create.add_argument("--stopped", action="store_true", required=True, help="All writers are stopped")
    for command in ("verify", "restore"):
        sub = commands.add_parser(command)
        sub.add_argument("folder", type=absolute)
        if command == "restore":
            sub.add_argument("target", type=absolute)
    args = parser.parse_args()
    if args.command == "check":
        _, mapping = sources(os.environ)
        for name, path in mapping.items():
            print(name, "=", path)
        print("Checked", check(mapping, inventory(mapping, live=True), "source"))
    elif args.command == "backup":
        print("Verified backup:", backup(args.destination, os.environ))
    elif args.command == "verify":
        info = verify(args.folder)
        print("Verified", info["site"], info["utc"])
    else:
        print("Recovered", restore(args.folder, args.target), "to", args.target)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, TypeError, KeyError, sqlite3.Error) as error:
        sys.exit(f"Failed: {error}")
