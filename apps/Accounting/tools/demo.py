"""Open Ledger on the books of a made-up company, to try it or to show it to someone.

    python tools/demo.py

With --practice it opens empty books instead, to try an import from the Switch to B.A.R.T.A guide.

On Windows, Demo.cmd does the same. The demo is the online edition with two years of invented work by Fernhill Joinery, a
furniture maker, and made-up orders and shipments from the other apps. It signs you in as the owner.

Everything is in a temporary folder that is deleted when you stop it, so change anything you like. Your own books are never opened.
Closing the window leaves the folder behind, and the next demo deletes it.
"""
import argparse
import logging
import shutil
import sys
import tempfile
import time
import webbrowser
from _thread import interrupt_main
from contextlib import closing
from pathlib import Path
from threading import Thread

sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent)]

import demo_books  # noqa: E402
import demo_site  # noqa: E402
from src import online, outbox, tenancy  # noqa: E402

COMPANY, EMPTY, PRACTICE = "Fernhill Joinery", "Brand New Company", "Practice copy"
PASSWORD = "correct horse battery"
PEOPLE = (("owner@example.com", "Robin Hale", "owner"), ("books@example.com", "Sam Ortiz", "bookkeeper"), ("cpa@example.com", "Lee Marsh", "accountant"))


class Demo:
    """Ledger's own online edition, with one extra address that signs you in."""

    def __init__(self, folder, port, practice=False):
        shared = outbox.Outbox(folder / "outbox" / "purchasing", demo_site.SITE)
        self.store = tenancy.Store(folder / "ledger")
        self.site = online.Online(self.store, f"http://127.0.0.1:{port}", shared=shared)
        # Browsers share cookies between ports, so a different name keeps the real Ledger signed in.
        self.site.cookie = "ledger-practice" if practice else "ledger-demo"
        self.site.demo = True
        if practice:
            owner = dict(id=self.store.register("owner@example.com", "Practice", PASSWORD), name="Practice", email="owner@example.com")
            self.company, self.owner = self.store.create_company(owner, PRACTICE, "sole", "both"), owner["id"]
        else:
            self.fill(folder / "outbox")

    def fill(self, files):
        store, users = self.store, {}
        for email, name, role in PEOPLE:
            users[role] = dict(id=store.register(email, name, PASSWORD), name=name, email=email)
        owner = users["owner"]
        self.company = store.create_company(owner, COMPANY, "sole", "both")
        with closing(store.books(self.company, owner, "/opening")) as db:
            demo_books.fill(db)
        for role in ("bookkeeper", "accountant"):
            store.accept(users[role], store.invite(self.company, owner, role, users[role]["name"]))
        demo_site.fill(files, *(demo_site.Browser(self.site, store.start_session(users[role]["id"])) for role in ("owner", "bookkeeper")), self.company)
        store.back_up(self.company)
        # Last, because an owner can connect the other apps only while there is one company.
        self.empty = store.create_company(owner, EMPTY, "sole", "services")
        self.owner = owner["id"]

    def __call__(self, env, start):
        if env["PATH_INFO"] == "/demo":
            start("303 See Other", [("Location", f"/c/{self.company}/"), ("Content-Length", "0"), *self.site.set_cookie(self.store.start_session(self.owner))])
            return [b""]
        return self.site(env, start)


def clear(port, age=600):
    """Delete what a demo left behind when its window was closed. One that is still starting is newer than ten minutes.

    Practice books can hold someone's own lists, so those go at once."""
    for left in Path(tempfile.gettempdir()).glob(f"ledger-demo-{port}-*"):
        if time.time() - left.stat().st_mtime > age:
            shutil.rmtree(left, ignore_errors=True)


def main():
    ask = argparse.ArgumentParser(description="Open Ledger on the books of a made-up company.")
    ask.add_argument("--port", type=int)
    ask.add_argument("--practice", action="store_true", help="open empty books to try an import in")
    ask.add_argument("--tied", action="store_true", help="stop when the program that started this ends")
    ask.add_argument("--no-browser", action="store_true", help="only print the address")
    choice = ask.parse_args()
    choice.port = choice.port or (8771 if choice.practice else 8770)
    from waitress import create_server
    logging.basicConfig()
    if online.running(choice.port):
        address = f"http://127.0.0.1:{choice.port}/demo"
        print(f"The demo is already open at {address}")
        return choice.no_browser or webbrowser.open(address)
    clear(choice.port, 0 if choice.practice else 600)
    print("Making empty books to practice in." if choice.practice else "Making two years of books for a made-up company. This takes a few seconds.", flush=True)
    with tempfile.TemporaryDirectory(prefix=f"ledger-demo-{choice.port}-", ignore_cleanup_errors=True) as folder:
        demo = Demo(Path(folder), choice.port, choice.practice)
        server = create_server(demo, host="127.0.0.1", port=choice.port, threads=8, ident="")
        address = f"http://127.0.0.1:{choice.port}/demo"
        print(f"\nOpen {address}\nPress Ctrl+C in this window to stop the demo and delete everything in it.", flush=True)
        if not choice.no_browser:
            Thread(target=webbrowser.open, args=(address,), daemon=True).start()
        if choice.tied:  # That program holds the other end of the input.
            Thread(target=lambda: (sys.stdin.buffer.read(), interrupt_main()), daemon=True).start()
        try:
            server.run()
        except KeyboardInterrupt:
            pass
        finally:
            server.close()


if __name__ == "__main__":
    main()
