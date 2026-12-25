"""Run the updater that a PC already has, but give it a downloaded draft where it would fetch the latest release.

    python apply_draft.py UPDATES_FOLDER PACKAGE RELEASE_ID TAG

Only for a machine that is thrown away. Everything after the download is the installed updater's own code.
"""
from pathlib import Path
import sys

folder, package, release, tag = sys.argv[1:]
sys.argv = sys.argv[:1]  # The updater reads its own arguments.
sys.path.insert(0, folder)
import updater

data = Path(package).read_bytes()
updater.latest = lambda: (int(release), tag, 'https://draft.invalid/', updater.digest(data))
updater.download = lambda url, limit: data
assert updater.HERE == Path(folder).resolve(), updater.HERE
print('Updater finished with code', updater.main())
