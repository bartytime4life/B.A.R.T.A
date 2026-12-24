"""Recover one fictional order using Central's live archive code, entirely in temporary storage."""
import sqlite3
import sys
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import live


def quantity(connection):
    return connection.execute("SELECT wheels FROM orders WHERE id = 1042").fetchone()[0]


def run():
    with TemporaryDirectory(prefix="central-demo-") as folder:
        root = Path(folder)
        source = root / "sample"
        store = root / "backups"
        source.mkdir()
        store.mkdir()
        with closing(sqlite3.connect(source / "orders.sqlite")) as current:
            current.executescript("CREATE TABLE orders(id INTEGER PRIMARY KEY, wheels INTEGER);"
                                  "INSERT INTO orders VALUES (1042, 24);")
            print("Prairie Cycle Works   |   Sample order #1042")
            print("1. Original order       ", quantity(current), "wheels")
            archive, info = live.archive({"projects/Sales": source}, store, False)
            print("2. Verified archive     ", archive.name, "(", info["mode"], ")")
            with current:
                current.execute("UPDATE orders SET wheels = 12 WHERE id = 1042")
            print("3. Edited order         ", quantity(current), "wheels")
            trial = root / "recovery"
            live.unpack(archive, trial)
            restored = trial / "data/projects/Sales/orders.sqlite"
            with closing(sqlite3.connect(restored.as_uri() + "?mode=ro", uri=True)) as copy:
                if (quantity(copy), quantity(current)) != (24, 12):
                    raise RuntimeError("The recovered and current quantities did not match expectations.")
                print("4. Recovered order      ", quantity(copy), "wheels")
                print("5. Current order        ", quantity(current), "wheels")
    print("Recovery confirmed. Temporary demo files removed.")


if __name__ == "__main__":
    run()
