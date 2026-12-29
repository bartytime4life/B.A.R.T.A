"""Check one trusted Central live archive before a fictional Windows rehearsal."""
import argparse
import json
import sqlite3
import tempfile
import zipfile
from pathlib import Path

import live
from backup import digest


def gaps(info):
    """Inventory only. Call after live.unpack has verified the archive."""
    files = {k for k, v in info["entries"].items() if v is not None}
    databases = files.intersection(info["databases"])
    missing = [f"Project folder: {p}" for p in live.PROJECTS if p not in info["projects"]]
    for path in (*live.SITE_APPS, live.MAINTENANCE, live.SAFETY, live.TRAINING_DB,
                 live.PAYROLL_DB, live.PORTAL_DB, live.SUPPORT_DB, *live.LAUNCHER_DATABASES):
        # Follow the same override precedence as live.validate.
        if path.startswith("site/ledger/") and "overrides/ledger" in info["entries"]:
            path = "overrides/ledger/directory.sqlite3"
        elif path.startswith(("site/shipping/", "site/desk/", "site/purchasing/")):
            override = "overrides/" + path.split("/")[-1]
            if override in info["entries"]:
                path = override
        if path not in databases:
            missing.append(path)
    ledger = "overrides/ledger" if "overrides/ledger" in info["entries"] else "site/ledger"
    if not any(p.startswith(ledger + "/books/") and p.endswith(".sqlite3") for p in databases):
        missing.append("Accounting book")
    for path in ("site/site.json", "central/registration.json", "central/config/status.json",
                 "central/updates/installed.json"):
        if path not in files:
            missing.append(path)
    for folder in ("site/outbox", live.PORTAL_FILES):
        if not any(p.startswith(folder + "/") for p in files):
            missing.append("File under " + folder)
    return missing


def inspect_archive(path):
    fingerprint = digest(path)
    with tempfile.TemporaryDirectory(dir=path.parent) as work:
        info = live.unpack(path, Path(work) / "check")
        missing = gaps(info)
    if digest(path) != fingerprint:
        raise ValueError("Archive changed during verification")
    return {"decision": "HOLD", "archive_sha256": fingerprint,
            "archive_utc": info["utc"], "missing": missing,
            "next": "Resolve inventory gaps" if missing else "Review records manually"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    try:
        report = inspect_archive(args.archive.resolve(strict=True))
    except (OSError, ValueError, KeyError, TypeError, zipfile.BadZipFile, sqlite3.Error) as exc:
        parser.exit(2, f"HOLD: archive verification failed ({type(exc).__name__})\n")
    print(json.dumps(report, indent=2))
    return int(bool(report["missing"]))


if __name__ == "__main__":
    raise SystemExit(main())
