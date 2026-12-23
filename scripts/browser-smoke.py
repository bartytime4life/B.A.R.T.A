"""Run Workflow's Playwright checks using the same script as CI."""

import subprocess
from pathlib import Path

if __name__ == "__main__":
    script = Path(__file__).resolve().with_name("layouts.mjs")
    raise SystemExit(subprocess.call(["node", str(script)]))
