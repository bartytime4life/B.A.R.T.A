"""Build a reproducible offline copy of the Windows backup app for one companion."""
import argparse
import hashlib
import zipfile
from pathlib import Path

from live import PROJECTS

ROOT = Path(__file__).resolve().parent
FILES = ("Install.cmd", "Launch.cmd", "Schedule.ps1", "Ensure-Python.ps1", "Ensure-Node.ps1", "Central.pyw", "live.py", "backup.py",
         "suite_drafts.py", "draft_verify.py", "draft_history.py", "Draft-Alert.ps1", "README.md", "integrate.py", "app-backup.mjs", "central-backup.cjs", "central_backup.py")


def normalized(path):
    raw = path.read_bytes().replace(b"\r\n", b"\n")
    return raw.replace(b"\n", b"\r\n") if path.suffix.lower() in (".cmd", ".ps1") else raw


def build(name, dest):
    if name not in PROJECTS:
        raise ValueError(name)
    dest.mkdir(parents=True, exist_ok=True)
    package = dest / "CentralStorage.zip"
    with zipfile.ZipFile(package, "w") as z:
        for filename in FILES:
            entry = zipfile.ZipInfo(filename, date_time=(2026, 1, 1, 0, 0, 0))
            entry.create_system = 0
            entry.external_attr = 32
            z.writestr(entry, normalized(ROOT / filename), compress_type=zipfile.ZIP_DEFLATED)
    checksum = hashlib.sha256(package.read_bytes()).hexdigest()
    script = normalized(ROOT / "companion/Install-Backup.ps1")
    if name == "Production-demand-desk":
        # Both npm postinstall and Install.cmd use this entry point. Skip background backup requests.
        script = script.replace(b"$app = '@APP@'", b"if (!$StartBackup) { & (Join-Path $PSScriptRoot 'Ensure-Dependencies.ps1') }\r\n$app = '@APP@'")
    (dest / "Install-Backup.ps1").write_bytes(script.replace(b"@HASH@", checksum.encode()).replace(b"@APP@", name.encode()))
    install = normalized(ROOT / "companion/Install.cmd")
    if name in ("Accounting", "Production-demand-desk"):
        source = ROOT / "companion" / name
        for file in source.iterdir():
            if file.suffix in (".cmd", ".ps1"):
                (dest / file.name).write_bytes(normalized(file))
    if name == "Accounting":
        call = next(line for line in install.splitlines() if b"Install-Backup.ps1" in line)
        setup = call.replace(b"Install-Backup.ps1", b"Ensure-Dependencies.ps1")
        install = install.replace(call, setup + b"\r\nif not errorlevel 1 " + call)
    (dest / "Install.cmd").write_bytes(install)
    (dest / "Ensure-Python.ps1").write_bytes(normalized(ROOT / "Ensure-Python.ps1"))
    (dest / "Ensure-Node.ps1").write_bytes(normalized(ROOT / "Ensure-Node.ps1"))
    if name != "Accounting":
        (dest / "install-backup.cjs").write_bytes(normalized(ROOT / "companion/install-backup.cjs"))
    if name in ("Sales", "Workflow"):
        helper, filename = "app-backup.mjs", "lib/central-backup.mjs"
    elif name == "Accounting":
        helper, filename = "central_backup.py", "src/central_backup.py"
    else:
        helper = filename = "central-backup.cjs"
    (dest / filename).parent.mkdir(exist_ok=True)
    (dest / filename).write_bytes(normalized(ROOT / helper))
    return checksum


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name", choices=PROJECTS)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(build(args.name, args.output))
