"""Check one trusted Central live archive before a fictional Windows rehearsal."""
import argparse
import json
import re
import sqlite3
import tempfile
import zipfile
from contextlib import closing
from pathlib import Path

import live
from backup import digest


def effective(path, entries):
    # Follow the same override precedence as live.validate.
    if path.startswith("site/ledger/") and "overrides/ledger" in entries:
        path = "overrides/ledger/directory.sqlite3"
    elif path.startswith(("site/shipping/", "site/desk/", "site/purchasing/")):
        override = "overrides/" + path.split("/")[-1]
        if override in entries:
            path = override
    return path


def gaps(info):
    """Inventory only. Call after live.unpack has verified the archive."""
    files = {k for k, v in info["entries"].items() if v is not None}
    databases = files.intersection(info["databases"])
    missing = [f"Project folder: {p}" for p in live.PROJECTS if p not in info.get("projects", live.CORE_PROJECTS)]
    for path in (*live.SITE_APPS, live.MAINTENANCE, live.SAFETY, live.TRAINING_DB,
                 live.PAYROLL_DB, live.PORTAL_DB, live.SUPPORT_DB, *live.LAUNCHER_DATABASES):
        path = effective(path, info["entries"])
        if path not in databases:
            missing.append(path)
    ledger = "overrides/ledger" if "overrides/ledger" in info["entries"] else "site/ledger"
    if not any(p.startswith(ledger + "/books/") and p.endswith(".sqlite3") for p in databases):
        missing.append("Accounting book")
    for path in ("site/site.json", "central/registration.json", "central/config/status.json",
                 "central/updates/installed.json"):
        if path not in files:
            missing.append(path)
    if "site/outbox/shipping/manifest.json" not in files or not any(
            re.fullmatch(r"site/outbox/shipping/shipping[.]shipment[.][0-9]{6,}[.]jsonl", p) for p in files):
        missing.append("Shipping manifest and shipment batch")
    if not any(re.fullmatch(r"portal/files/[a-z2-9]{20}", p) for p in files):
        missing.append("Portal upload")
    return missing


def read_db(path):
    db = sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True)
    db.execute("PRAGMA trusted_schema=OFF")
    return closing(db)


def picture(data):
    """Check every attached picture against Portal's file metadata, without returning identities."""
    signatures = {"image/png": b"\\x89PNG\\r\\n\\x1a\\n", "image/jpeg": b"\\xff\\xd8\\xff",
                  "image/gif": b"GIF", "image/webp": b"RIFF"}
    with read_db(data / live.PORTAL_DB) as db:
        items = db.execute("SELECT value FROM records WHERE kind='item'")
        used = {v for row, in items for v in json.loads(row)["data"].values()
                if isinstance(v, str) and re.fullmatch("[a-z2-9]{20}", v)}
        found = False
        for key, raw in db.execute("SELECT id,value FROM records WHERE kind='file'"):
            if key not in used:
                continue
            meta = json.loads(raw)
            if meta.get("image") is not True:
                continue
            path = data / live.PORTAL_FILES / key
            mime = meta["type"]
            if meta["id"] != key or path.stat().st_size != meta["size"] or mime not in signatures:
                return False
            with path.open("rb") as src:
                header = src.read(12)
            if not header.startswith(signatures[mime]) or (mime == "image/webp" and header[8:12] != b"WEBP"):
                return False
            found = True
    return found


def shipments(data):
    """Reconcile published shipment batches with the SQLite journal and current shipped lines."""
    site = json.loads((data / "site/site.json").read_bytes())["site"]
    folder = data / "site/outbox/shipping"
    manifest = json.loads((folder / "manifest.json").read_bytes())
    if manifest["site"] != site or manifest["module"] != "shipping":
        return False
    listed = [f for f in manifest["files"] if f["name"].startswith("shipping.shipment.")]
    index = {f["name"]: f for f in listed}
    if not index or len(index) != len(listed) or set(index) != {p.name for p in folder.glob("shipping.shipment.*.jsonl")}:
        return False
    dbpath = data / "overrides/shipping.sqlite"
    if not dbpath.exists():
        dbpath = data / "site/shipping/shipping.sqlite"
    latest = {}
    with read_db(dbpath) as db:
        rows = db.execute("SELECT seq,site,spec,bytes,sha256,records,written,body FROM outbox_file "
                          "WHERE type='shipment' ORDER BY seq")
        for seq, origin, spec, size, sha, count, written, body in rows:
            name = f"shipping.shipment.{seq:06d}.jsonl"
            if origin != site or not written or index.pop(name, None) != {
                    "name": name, "sha256": sha, "bytes": size, "records": count}:
                return False
            path = folder / name
            if path.stat().st_size != size or digest(path) != sha or path.read_bytes() != body.encode():
                return False
            lines = body.rstrip("\\n").split("\\n")
            if len(lines) != count:
                return False
            for line in lines:
                event = json.loads(line)
                record = event["record"]
                if (event["site"], event["module"], event["type"], event["spec"], event["id"]) != (
                        site, "shipping", "shipment", spec, record["id"]):
                    return False
                latest[event["id"]] = record
        shipped = {}
        for row, in db.execute("SELECT data FROM shipment"):
            record = json.loads(row)
            if record["status"] == "shipped":
                shipped[record["id"]] = record["lines"]
    published = {k: v["lines"] for k, v in latest.items() if v["status"] == "shipped"}
    return not index and bool(shipped) and all(isinstance(v, list) and v for v in shipped.values()) and published == shipped


def coverage(data, info, missing):
    files = info["entries"]
    registered = data / "central/updates/installed.json"
    apps = json.loads(registered.read_text(encoding="utf-8-sig"))["apps"] if registered.is_file() else {}
    sources = data / "central/registration.json"
    discovered = json.loads(sources.read_bytes())["sources"] if sources.is_file() else {}
    keys = {app: path for path, app in live.SITE_APPS.items()}
    keys.update({"Operations": "site/site.json", "Maintenance": live.MAINTENANCE,
                 "Compliance & Safety": live.SAFETY, live.TRAINING: live.TRAINING_DB,
                 live.PAYROLL: live.PAYROLL_DB, live.PORTAL: live.PORTAL_DB, live.SUPPORT: live.SUPPORT_DB,
                 "IT Helpdesk": "launcher/helpdesk/tickets.sqlite",
                 "Marketing & Advertising": "launcher/marketing/campaigns.sqlite",
                 "Central-storage-backup": "central/config/status.json"})
    matrix = {}
    for app, key in keys.items():
        key = effective(key, files)
        registration = "B.A.R.T.A" if key.startswith("launcher/") else app
        item = apps.get(registration)
        installed = isinstance(item, dict) and bool(item.get("root"))
        enrolled = installed and bool(item.get("version"))
        if not enrolled and registration + " enrollment" not in missing:
            missing.append(registration + " enrollment")
        present = files.get(key) is not None
        source = (None if app == "Central-storage-backup" else
                  any(key == k or key.startswith(k + "/") for k in discovered))
        if source is False:
            missing.append(app + " registered source")
        matrix[app] = dict(expected=key, installation_record=installed, version_record=enrolled,
                           source_registered=source,
                           archived=present, verified_copy=present and (
                               not key.endswith((".sqlite", ".sqlite3")) or key in info["databases"]),
                           restored=None, business_signoff=None)
    for name, check in [(live.PORTAL, picture), ("Shipping & Receiving", shipments)]:
        try:
            valid = check(data)
        except (OSError, ValueError, KeyError, TypeError, AttributeError, sqlite3.Error):
            valid = False
        matrix[name]["linked_evidence"] = valid
        if not valid:
            missing.append(name + " linked evidence")
    return matrix


def inspect_archive(path, revision=None):
    fingerprint = digest(path)
    with tempfile.TemporaryDirectory(dir=path.parent) as work:
        info = live.unpack(path, Path(work) / "check")
        missing = gaps(info)
        matrix = coverage(Path(work) / "check/data", info, missing)
    if digest(path) != fingerprint:
        raise ValueError("Archive changed during verification")
    return {"decision": "HOLD", "archive_sha256": fingerprint,
            "source_revision_supplied": revision, "coverage": matrix,
            "archive_utc": info["utc"], "missing": missing,
            "next": "Resolve inventory gaps" if missing else "Review records manually"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--revision", help="Operator-supplied source revision for the rehearsal")
    parser.add_argument("--summary", action="store_true", help="Print a readable checklist instead of JSON")
    args = parser.parse_args()
    try:
        report = inspect_archive(args.archive.resolve(strict=True), args.revision)
    except (OSError, ValueError, KeyError, TypeError, zipfile.BadZipFile, sqlite3.Error) as exc:
        parser.exit(2, f"HOLD: archive verification failed ({type(exc).__name__})\n")
    if args.summary:
        print("HOLD", report["archive_utc"], report["archive_sha256"])
        for app, row in report["coverage"].items():
            print(app, "• verified archive entry" if row["verified_copy"] else "• missing archive entry")
        for gap in report["missing"]:
            print("Review:", gap)
        print(report["next"], "• restore and human sign-off outstanding")
    else:
        print(json.dumps(report, indent=2))
    return int(bool(report["missing"]))


if __name__ == "__main__":
    raise SystemExit(main())
