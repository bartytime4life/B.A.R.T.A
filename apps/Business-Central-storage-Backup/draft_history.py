"""Local history and per-computer Google Drive event streams."""
from contextlib import closing
from datetime import datetime
import json
import os
import re
import sqlite3
import uuid
import hashlib
from itertools import islice
import suite_drafts as drafts

FILE = "draft-history.sqlite3"
PAGE = 50
BATCH = 512
STREAM = re.compile(r"([a-f0-9]{32})-([0-9]{8})[.]json")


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
    if not space and not pending and not path.exists():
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
            CREATE TABLE IF NOT EXISTS origins(space TEXT PRIMARY KEY, device TEXT, computer TEXT);
            CREATE TABLE IF NOT EXISTS received(
                id INTEGER PRIMARY KEY, space TEXT, device TEXT, computer TEXT, seq INTEGER,
                incident INTEGER, app TEXT, occurred INTEGER, kind TEXT, reason TEXT,
                UNIQUE(space,device,seq));
            CREATE INDEX IF NOT EXISTS remote_log ON received(space,device,incident);
            CREATE TABLE IF NOT EXISTS imported_files(
                space TEXT, name TEXT, digest TEXT, PRIMARY KEY(space,name));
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


def import_batch(db, data, space, device, start, apps):
    if (not isinstance(data, dict) or data.get("version") != 1 or data.get("space") != space
            or data.get("device") != device or data.get("start") != start
            or not re.fullmatch(r"[A-Za-z0-9_.-]{1,63}", data.get("computer", ""))
            or not isinstance(data.get("events"), list) or len(data["events"]) > BATCH):
        raise ValueError("Invalid history header")
    label = data["computer"] + " · " + device[:6]
    count = db.execute("SELECT coalesce(max(seq)+1,0) FROM received WHERE space=? AND device=?", (space,device)).fetchone()[0]
    if count < start or len(data["events"]) < min(count-start, BATCH):
        raise ValueError("Earlier history has not arrived")
    for seq, row in enumerate(data["events"], start):
        key, app, when, kind, reason = row
        if (type(key) is not int or not 0 < key < 2**63 or app not in (*apps, "Unassigned")
                or type(when) is not int or not 0 <= when < 32503680000
                or kind not in ("Failure", "Retry", "Recovered", "Stopped")
                or not isinstance(reason, str) or len(reason) > 512 or not reason.isprintable()):
            raise ValueError("Invalid history event")
        if seq < count:
            saved = db.execute("""SELECT incident,app,occurred,kind,reason FROM received
                WHERE space=? AND device=? AND seq=?""", (space, device, seq)).fetchone()
            if saved != tuple(row):
                raise ValueError("Conflicting history")
            continue
        last = db.execute("""SELECT app,kind FROM received WHERE space=? AND device=?
            AND incident=? ORDER BY id DESC LIMIT 1""", (space,device,key)).fetchone()
        if (last is None) != (kind == "Failure") or (last and (last[0] != app or last[1] in ("Recovered","Stopped"))):
            raise ValueError("Unexpected event sequence")
        db.execute("""INSERT INTO received(space,device,computer,seq,incident,app,occurred,kind,reason)
                      VALUES(?,?,?,?,?,?,?,?,?)""", (space,device,label,seq,*row))


def sync(home, space, folder, apps, files=None):
    """Only the originating installation writes its stream. Never export received rows."""
    if not folder or drafts.cloud(home) != folder or drafts.read(home/"draft-sync.json")["space"] != space:
        raise ValueError("Workspace changed")
    root = folder.parent / "history"
    if root.is_symlink() or root.is_junction():
        raise ValueError("Linked history directory")
    root.mkdir(exist_ok=True)
    with closing(sqlite3.connect(home / FILE, timeout=2)) as db:
        with db:
            pc = re.sub(r"[^A-Za-z0-9_.-]", "_", os.getenv("COMPUTERNAME") or "PC")[:63]
            db.execute("INSERT OR IGNORE INTO origins VALUES(?,?,?)", (space,uuid.uuid4().hex,pc))
            device, pc = db.execute("SELECT device,computer FROM origins WHERE space=?", (space,)).fetchone()
        events = db.execute("""SELECT i.id,i.app,e.occurred,e.kind,e.reason FROM incidents i
            JOIN events e ON e.incident=i.id WHERE i.space=? ORDER BY e.id""", (space,))
        start = 0
        while True:
            rows = [list(r) for r in islice(events, BATCH)]
            if start and not rows:
                break
            path = root / f"{device}-{start // BATCH:08d}.json"
            data = dict(version=1, space=space, device=device, computer=pc, start=start, events=rows)
            before = drafts.read(path) if path.exists() else None
            if before != data:
                if before is not None and (not isinstance(before, dict) or not isinstance(before.get("events"),list)
                        or before != dict(data, events=rows[:len(before["events"])])):
                    raise ValueError("Conflicting history copy")
                if drafts.cloud(home) != folder or drafts.read(folder.parent/"workspace.json")["space"] != space:
                    raise ValueError("Workspace changed")
                drafts.put(path, data)
            start += len(rows)
            if len(rows) < BATCH:
                break
        pending = False
        invalid = False
        names = set()
        cached = dict(db.execute("SELECT name,digest FROM imported_files WHERE space=?", (space,)))
        for path in sorted(root.glob("*.json")):
            match = STREAM.fullmatch(path.name)
            if not match:
                continue
            source, number = match.groups()
            name = "history/" + path.name
            names.add(name)
            try:
                if path.is_symlink() or path.stat().st_size > drafts.LIMIT:
                    raise ValueError("Invalid file")
                online = ((files or {}).get(name, {}).get("Hashes") or {}).get("sha256")
                if online and cached.get(name) == online:
                    continue
                raw = path.read_bytes()
                digest = hashlib.sha256(raw).hexdigest()
                if files is not None and online != digest:
                    pending = True
                    if source != device:
                        continue
                if source != device and cached.get(name) != digest:
                    with db:
                        import_batch(db, json.loads(raw), space, source, int(number)*BATCH, apps)
                        db.execute("INSERT OR REPLACE INTO imported_files VALUES(?,?,?)", (space,name,digest))
            except (OSError, TypeError, ValueError, KeyError, RecursionError):
                invalid = True
        if invalid:
            return "Some history files are incomplete or conflicting. Retrying automatically."
        if files is None:
            return "Using the Drive folder. Online confirmation unavailable."
        if pending or cached.keys() - names or any(n.startswith("history/") and STREAM.fullmatch(n[8:]) and n not in names for n in files):
            return "Waiting for Google Drive to finish syncing history."
        return "History verified on Google Drive."


def read_page(home, app=None, incident=None, offset=0, *, combined=False, computer=None):
    path = home / FILE
    if not path.exists():
        return []
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=0.1)) as db:
        config = home / "draft-sync.json"
        cfg = drafts.read(config) if config.exists() else {}
        space = cfg.get("space") if cfg.get("folder") else None
        remote = space and db.execute("SELECT 1 FROM sqlite_master WHERE name='received'").fetchone()
        if incident is not None and incident < 0:
            if not remote:
                return []
            return db.execute("""SELECT e.occurred,e.kind,e.reason FROM received e JOIN received f
                ON e.space=f.space AND e.device=f.device AND e.incident=f.incident
                WHERE f.id=? AND f.space=? ORDER BY e.seq DESC LIMIT ? OFFSET ?""",
                (-incident, space, PAGE + 1, offset)).fetchall()
        if incident is not None:
            return db.execute("""SELECT occurred,kind,reason FROM events
                WHERE incident=? ORDER BY id DESC LIMIT ? OFFSET ?""",
                (incident, PAGE + 1, offset)).fetchall()
        if not combined:
            return db.execute("""SELECT id,app,started,ended,state,retries FROM incidents
                WHERE (? IS NULL OR app=?) ORDER BY ended IS NULL DESC,id DESC LIMIT ? OFFSET ?""",
                (app, app, PAGE + 1, offset)).fetchall()
        query = "SELECT id,app,started,ended,state,retries,'This PC' AS computer FROM incidents"
        if remote:
            query += """ UNION ALL SELECT -min(id),app,
                max(CASE WHEN kind='Failure' THEN occurred END),
                max(CASE WHEN kind IN ('Recovered','Stopped') THEN occurred END),
                coalesce(max(CASE WHEN kind IN ('Recovered','Stopped') THEN kind END),'Ongoing'),
                sum(kind='Retry'),computer FROM received WHERE space=:space GROUP BY device,incident"""
        return db.execute("SELECT * FROM (" + query + """) WHERE (:app IS NULL OR app=:app)
            AND (:pc IS NULL OR computer=:pc) ORDER BY ended IS NULL DESC,started DESC,id DESC
            LIMIT :limit OFFSET :offset""", dict(space=space,app=app,pc=computer,limit=PAGE+1,offset=offset)).fetchall()


def computers(home):
    path = home / FILE
    cfg = drafts.read(home/"draft-sync.json") if (home/"draft-sync.json").exists() else {}
    labels = ["All computers", "This PC"]
    if path.exists() and cfg.get("folder"):
        with closing(sqlite3.connect(path.as_uri()+"?mode=ro", uri=True, timeout=0.1)) as db:
            if db.execute("SELECT 1 FROM sqlite_master WHERE name='received'").fetchone():
                labels.extend(r[0] for r in db.execute("SELECT DISTINCT computer FROM received WHERE space=? ORDER BY computer", (cfg.get("space"),)))
    return labels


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
    machine = ttk.Combobox(header, state="readonly", width=24, values=("All computers","This PC"))
    machine.current(0)
    machine.pack(side="right", padx=6)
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
    incidents = grid(2, {"App":145, "Computer":122, "Status":73, "First failure":137, "Ended":137,
                         "Duration":86, "Retries":54}, 6)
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
            labels = computers(home)
            if list(machine["values"]) != labels:
                machine.configure(values=labels)
                if machine.get() not in labels:
                    machine.current(0)
                    offsets[:] = [0, 0]
            rows = read_page(home, app, offset=offsets[0], combined=True,
                             computer=machine.get() if machine.current() else None)
            buttons(0, rows)
            msg = "Times shown in local time."
            if not rows:
                msg = "No failures recorded for this selection."
            if report_path.exists():
                report = json.loads(report_path.read_bytes())
                msg = report.get("history_error") or msg + "   " + report.get("history_sync","")
            subtitle.set(msg)
            visible = {str(row[0]) for row in rows[:PAGE]}
            for key in incidents.get_children():
                if key not in visible:
                    incidents.delete(key)
            for pos, (key, name, start, end, state, count, pc) in enumerate(rows[:PAGE]):
                iid = str(key)
                if not incidents.exists(iid):
                    incidents.insert("", pos, iid=iid)
                incidents.move(iid, "", pos)
                incidents.item(iid, values=(name, pc, state, stamp(start), stamp(end) if end is not None else "—",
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
                _, name, start, _, _, _, pc = next(row for row in rows if row[0] == key)
                timeline.set(name + "   ·   " + pc)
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
    machine.bind("<<ComboboxSelected>>", reset)
    incidents.bind("<<TreeviewSelect>>", lambda e: render() if incidents.selection() != selected else None)
    events.bind("<<TreeviewSelect>>", lambda e: render())
    tabs.bind("<<NotebookTabChanged>>", lambda e: render() if tabs.select() == str(page) else None, add="+")
    tick()
    return page
