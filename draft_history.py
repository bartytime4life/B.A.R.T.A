"""Local Google Drive draft history. Never store draft values or credentials."""
from contextlib import closing
from datetime import datetime
import json
import sqlite3

FILE = "draft-history.sqlite3"
PAGE = 50


def duration(seconds):
    minutes, s = divmod(max(0, int(seconds)), 60)
    hours, m = divmod(minutes, 60)
    days, h = divmod(hours, 24)
    return (f"{days}d " if days else "") + (f"{h}h " if hours else "") + (
        f"{m}m " if minutes else "") + f"{s}s"


def stamp(seconds):
    return datetime.fromtimestamp(seconds).strftime("%Y-%m-%d  %H:%M:%S")


def record(home, space, now, pending, retried, verified, error):
    path = home / FILE
    if not pending and not path.exists():
        return
    with closing(sqlite3.connect(path, timeout=2)) as db, db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS incidents(
                id INTEGER PRIMARY KEY, space TEXT, app TEXT, started INTEGER,
                ended INTEGER, state TEXT DEFAULT 'Ongoing', retries INTEGER DEFAULT 0,
                unresolved TEXT DEFAULT '[]');
            CREATE UNIQUE INDEX IF NOT EXISTS current_app ON incidents(app) WHERE ended IS NULL;
            CREATE TABLE IF NOT EXISTS events(
                id INTEGER PRIMARY KEY, incident INTEGER, occurred INTEGER, kind TEXT, reason TEXT);
            CREATE INDEX IF NOT EXISTS timeline ON events(incident,id);
        """)
        def event(key, kind, detail):
            db.execute("INSERT INTO events(incident,occurred,kind,reason) VALUES(?,?,?,?)",
                       (key, now, kind, detail))

        opened = {}
        for key, workspace, app, missing in db.execute(
                "SELECT id,space,app,unresolved FROM incidents WHERE ended IS NULL").fetchall():
            if workspace != space:
                state, reason = "Stopped", "Draft sync disconnected or workspace changed."
            else:
                remaining = set(json.loads(missing)) - verified
                if error or remaining or app in pending:
                    opened[app] = key, remaining
                    continue
                state, reason = "Recovered", "Google Drive confirmed all pending records."
            db.execute("UPDATE incidents SET ended=?,state=?,unresolved='[]' WHERE id=?", (now, state, key))
            event(key, state, reason)

        for app in opened.keys() | pending.keys():
            detail = error or "Draft or deletion awaiting a matching Google Drive copy."
            if app in opened:
                key, remaining = opened[app]
            else:
                key = db.execute("INSERT INTO incidents(space,app,started) VALUES(?,?,?)",
                                 (space, app, now)).lastrowid
                remaining = set()
                event(key, "Failure", detail)
            if app in retried:
                event(key, "Retry", detail if error else "Retried sync check for pending records.")
                db.execute("UPDATE incidents SET retries=retries+1 WHERE id=?", (key,))
            remaining.update(pending.get(app, ()))
            db.execute("UPDATE incidents SET unresolved=? WHERE id=?", (json.dumps(sorted(remaining)), key))


def read_page(home, app=None, incident=None, offset=0):
    path = home / FILE
    if not path.exists():
        return []
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=0.1)) as db:
        if incident is not None:
            return db.execute("""SELECT occurred,kind,reason FROM events
                WHERE incident=? ORDER BY id DESC LIMIT ? OFFSET ?""",
                (incident, PAGE + 1, offset)).fetchall()
        return db.execute("""SELECT id,app,started,ended,state,retries FROM incidents
            WHERE (? IS NULL OR app=?) ORDER BY ended IS NULL DESC,id DESC LIMIT ? OFFSET ?""",
            (app, app, PAGE + 1, offset)).fetchall()


def add_tab(tabs, home, apps, report_path):
    import time
    import tkinter as tk
    from tkinter import ttk

    page = ttk.Frame(tabs, padding=(22, 16))
    tabs.add(page, text="Sync history")
    page.columnconfigure(0, weight=1)
    page.rowconfigure(2, weight=3)
    page.rowconfigure(4, weight=2)
    header = ttk.Frame(page)
    header.grid(row=0, sticky="ew")
    ttk.Label(header, text="Draft sync history", style="Title.TLabel").pack(side="left")
    choice = ttk.Combobox(header, state="readonly", width=26, values=("All apps", *apps, "Unassigned"))
    choice.current(0)
    choice.pack(side="right")
    subtitle = tk.StringVar()
    ttk.Label(page, textvariable=subtitle, style="Small.TLabel").grid(row=1, sticky="w", pady=(4, 12))

    def grid(row, columns, height):
        box = ttk.Frame(page)
        box.grid(row=row, sticky="nsew")
        box.columnconfigure(0, weight=1)
        box.rowconfigure(0, weight=1)
        tree = ttk.Treeview(box, columns=list(columns), show="headings", selectmode="browse",
                            style="History.Treeview", height=height)
        scroll = ttk.Scrollbar(box, command=tree.yview)
        tree.configure(yscrollcommand=scroll.set)
        tree.grid(sticky="nsew")
        scroll.grid(row=0, column=1, sticky="ns")
        for name, width in columns.items():
            tree.heading(name, text=name, anchor="w")
            tree.column(name, width=width, minwidth=50, anchor="w")
        for tag in ("Failure", "Ongoing"):
            tree.tag_configure(tag, background="#fff3df", foreground="#884509")
        tree.tag_configure("Recovered", background="#e6f4f1", foreground="#00685e")
        return tree

    ttk.Style().configure("History.Treeview", rowheight=29, font=("Segoe UI", 9))
    incidents = grid(2, {"App":174, "Status":90, "First failure":148, "Ended":148,
                         "Duration":112, "Retries":64}, 6)
    events = grid(4, {"Local time":149, "Event":92, "Elapsed":103, "Details":398}, 4)
    offsets = [0, 0]
    selected = None
    timeline = tk.StringVar(value="Event timeline")
    detail = tk.StringVar()

    def pager(row, index, caption):
        bar = ttk.Frame(page)
        bar.grid(row=row, sticky="ew", pady=8)
        ttk.Label(bar, textvariable=caption, wraplength=530,
                  style="Head.TLabel" if not index else "Small.TLabel").pack(side="left")
        buttons = []
        for title, step in (("Older", PAGE), ("Newer", -PAGE)):
            def turn(delta=step):
                offsets[index] += delta
                (events if index else incidents).yview_moveto(0)
                events.selection_remove(*events.selection())
                if not index:
                    offsets[1] = 0
                    incidents.selection_remove(*incidents.selection())
                render()
            button = ttk.Button(bar, text=title, command=turn)
            button.pack(side="right", padx=3)
            buttons.append(button)
        return buttons

    controls = [pager(3, 0, timeline), pager(5, 1, detail)]

    def buttons(index, rows):
        older, newer = controls[index]
        older.configure(state="normal" if len(rows) > PAGE else "disabled")
        newer.configure(state="normal" if offsets[index] else "disabled")

    def render(*_):
        nonlocal selected
        try:
            app = choice.get() if choice.current() else None
            rows = read_page(home, app, offset=offsets[0])
            buttons(0, rows)
            msg = "This PC   ·   Local time   ·   Duration runs from first failed check to confirmed recovery or stop."
            if not rows:
                msg = "No draft sync failures recorded for this selection on this PC."
            if report_path.exists():
                msg = json.loads(report_path.read_bytes()).get("history_error") or msg
            subtitle.set(msg)
            visible = {str(row[0]) for row in rows[:PAGE]}
            for key in incidents.get_children():
                if key not in visible:
                    incidents.delete(key)
            for pos, (key, name, start, end, state, count) in enumerate(rows[:PAGE]):
                iid = str(key)
                if not incidents.exists(iid):
                    incidents.insert("", pos, iid=iid)
                incidents.move(iid, "", pos)
                incidents.item(iid, values=(name, state, stamp(start), stamp(end) if end is not None else "—",
                               duration((end if end is not None else time.time()) - start), count), tags=(state,))
            if rows and not incidents.selection():
                incidents.selection_set(str(rows[0][0]))
            current = incidents.selection()
            if current != selected:
                offsets[1] = 0
                events.selection_remove(*events.selection())
                events.yview_moveto(0)
                selected = current
            if current:
                key = int(current[0])
                _, name, start, *_ = next(row for row in rows if row[0] == key)
                timeline.set(name + "   ·   Event timeline")
                log = read_page(home, incident=key, offset=offsets[1])
            else:
                timeline.set("Event timeline")
                log = []
            buttons(1, log)
            for pos, (when, kind, reason) in enumerate(log[:PAGE]):
                if not events.exists(str(pos)):
                    events.insert("", "end", iid=str(pos))
                events.item(str(pos), values=(stamp(when), kind, duration(when-start), reason), tags=(kind,))
            for key in events.get_children()[len(log):]:
                events.delete(key)
            detail.set("Newest first   ·   Select an event to see its details." if log else "")
            if events.selection():
                detail.set(events.set(events.selection()[0], "Details"))
        except (sqlite3.Error, OSError, ValueError):
            subtitle.set("History unavailable. Central will try again shortly.")

    def reset(*_):
        offsets[:] = [0, 0]
        incidents.yview_moveto(0)
        incidents.selection_remove(*incidents.selection())
        render()

    def tick():
        if tabs.select() == str(page):
            render()
        page.after(2500, tick)

    choice.bind("<<ComboboxSelected>>", reset)
    incidents.bind("<<TreeviewSelect>>", lambda e: render() if incidents.selection() != selected else None)
    events.bind("<<TreeviewSelect>>", lambda e: render())
    tabs.bind("<<NotebookTabChanged>>", lambda e: render() if tabs.select() == str(page) else None, add="+")
    tick()
    return page
