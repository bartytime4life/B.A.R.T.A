"""Windows control panel for Central Storage Backup."""
import os
import re
import json
import subprocess
import sys
import time
from datetime import datetime
import tkinter as tk
import draft_verify
import draft_history
import suite_drafts
import msvcrt
from uuid import UUID, uuid4
from tkinter import ttk, filedialog, messagebox
from pathlib import Path
from live import HOME, BASE, PROVIDERS, discover, load, save, separate

HOME.mkdir(mode=0o700, exist_ok=True)
root = tk.Tk()
root.title("Central Storage Backup")
root.geometry("920x720")
root.minsize(820, 680)
root.configure(bg="#f4f6f8")
root.columnconfigure(0, weight=1)
root.rowconfigure(0, weight=1)
style = ttk.Style()
style.theme_use("clam")
style.configure(".", font=("Segoe UI", 10), background="#f4f6f8", foreground="#192d3b")
style.configure("TButton", padding=(12, 6), background="#e5ebee", borderwidth=0)
style.configure("Primary.TButton", background="#00685e", foreground="white")
style.map("Primary.TButton", background=[("active", "#005146")])
style.configure("Title.TLabel", font=("Segoe UI Semibold", 20))
style.configure("Head.TLabel", font=("Segoe UI Semibold", 12))
style.configure("Small.TLabel", font=("Segoe UI", 9), foreground="#405968")
style.configure("TNotebook.Tab", padding=(18, 8))
tabs = ttk.Notebook(root)
tabs.grid(sticky="nsew")
frame = ttk.Frame(tabs, padding=(26, 16))
drive_page = ttk.Frame(tabs, padding=(26, 18))
tabs.add(frame, text="Backups")
tabs.add(drive_page, text="Google Drive draft sync")
draft_history.add_tab(tabs, HOME, draft_verify.APPS, HOME / draft_verify.REPORT)
frame.columnconfigure(0, weight=1)
header = ttk.Frame(frame)
header.grid(row=0, column=0, sticky="ew")
ttk.Label(header, text="Central Storage Backup", style="Title.TLabel").pack(side="left")
status = tk.StringVar()
details = tk.StringVar()
copies = tk.StringVar()
settings = load(HOME / "cloud.json")
rows = {}
proc = None
qwen_windows = set()
in_dialog = False


def installed_version():
    try:
        directory = Path(os.environ["LOCALAPPDATA"]) / "Programs/Business Suite/Updates"
        if (directory / "pending.json").exists():
            return None
        app = json.loads((directory / "installed.json").read_bytes())["apps"]["Central-storage-backup"]
        if Path(app["root"]).resolve() == Path(__file__).resolve().parent:
            return app["version"]
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return None


def form_values():
    return [(flag.get(), path.get()) for flag, path in rows.values()]


def dialog(action):
    def guarded(*args):
        global in_dialog
        in_dialog = True
        try:
            return action(*args)
        finally:
            in_dialog = False
    return guarded


initial_version = installed_version()
draft_key = "BUSINESS_SUITE_PANEL_DRAFT"
preferred = UUID(os.environ.pop(draft_key)) if draft_key in os.environ else None


def claim_panel():
    # Windows releases the byte lock even on sudden process termination.
    existing = [p for p in HOME.glob("panel-*.json") if re.fullmatch("panel-[a-f0-9]{32}", p.stem)]
    existing.sort(key=lambda p: p.stat().st_mtime_ns if p.exists() else 0, reverse=True)
    for slot in [preferred, *(UUID(p.stem[6:]) for p in existing), UUID(int=0), uuid4()]:
        if slot is None:
            continue
        handle = (HOME / f"panel-{slot.hex}.lock").open("a+b")
        try:
            handle.seek(0)
            msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            return slot, handle
        except OSError:
            handle.close()
    raise OSError("Unable to reserve a draft")


draft_id, panel_lock = claim_panel()
draft_path = HOME / f"panel-{draft_id.hex}.json"


def checkpoint():
    if form_values() == saved_values:
        if not draft_path.exists():
            return
        # Keep the retry marker until the local deletion has been recorded.
        suite_drafts.panel(HOME, draft_id, {})
        draft_path.unlink(missing_ok=True)
        return
    draft = {name: [flag.get(), path.get()] for name, (flag, path) in rows.items()}
    tmp = draft_path.with_suffix(".tmp")
    with tmp.open("w", encoding="utf8") as stream:
        json.dump(draft, stream)
        stream.flush()
        os.fsync(stream.fileno())
    tmp.replace(draft_path)
    if load(draft_path) != draft:
        raise OSError("Draft verification failed")
    suite_drafts.panel(HOME, draft_id, draft)


retry_save = None


def autosave(*args):
    global retry_save
    if retry_save is not None:
        root.after_cancel(retry_save)
        retry_save = None
    try:
        checkpoint()
        root.title("Central Storage Backup" + (" - draft saved" if draft_path.exists() else ""))
    except (ValueError, OSError):
        root.title("Central Storage Backup - draft write failed, retrying")
        retry_save = root.after(2500, autosave)


def restart_panel():
    checkpoint()
    os.environ[draft_key] = draft_id.hex
    try:
        # Windows execv joins arguments without quoting paths with spaces.
        args = [subprocess.list2cmdline([arg]) for arg in [sys.executable, *sys.argv]]
        os.execv(sys.executable, args)
    finally:
        os.environ.pop(draft_key, None)


def refresh():
    global proc
    if proc and proc.poll() is not None:
        proc = None
        run_button.configure(state="normal")
    state = load(HOME / "status.json")
    current = installed_version()
    if initial_version and current and current != initial_version:
        if not (in_dialog or qwen_windows or proc or root.grab_current() or state.get("result") == "Running"):
            try:
                restart_panel()
            except (ValueError, OSError):
                root.title("Central Storage Backup - keeping edits open and retrying update")
    status.set(state.get("result", "Ready for first backup") + "   " + state.get("attempt", ""))
    lines = [state.get("mode", "Local") + "   |   " + Path(state.get("last", "")).name,
             "Databases in last verified set: " + (", ".join(Path(p).name for p in state.get("databases", [])) or "None")]
    if state.get("waiting"):
        lines.append("No data in the shared folder yet: " + ", ".join(state["waiting"]))
    if state.get("missing_files"):
        lines.append(f"Employee Portal: {state['missing_files']} attached file(s) named in its records are not on this computer, "
                     "so they are not in the backup. Restore them from an earlier backup.")
    if state.get("empty"):
        lines.append("Empty project folders: " + ", ".join(state["empty"]))
    if state.get("projects"):
        lines.append("Projects: " + ", ".join(state["projects"]))
    if "central_files" in state:
        tasks = sum(name.startswith("tasks/") for name in state["central_files"])
        history = "included" if "central/config/draft-history.sqlite3" in state.get("databases", []) else "not created"
        lines.append(f"Central settings and registration included | {tasks} tasks | Draft history {history}")
    details.set("\n".join(lines))
    copies.set("\n".join(f"{p}   {v}" for p, v in state.get("copies", {}).items()) or "No secondary copies in the last verified run.")
    show_verification()
    root.after(2500, refresh)


def run():
    global proc
    proc = subprocess.Popen([sys.executable, str(Path(__file__).with_name("live.py")), "run"],
                            creationflags=subprocess.CREATE_NO_WINDOW)
    run_button.configure(state="disabled")
    status.set("Starting backup...")


@dialog
def browse(flag, path):
    chosen = filedialog.askdirectory(title="Choose the local sync folder", mustexist=True)
    if chosen:
        path.set(chosen)
        flag.set(True)


@dialog
def apply():
    try:
        selected = {}
        paths = discover(BASE, Path.home(), os.environ)
        for provider, (flag, path) in rows.items():
            if flag.get():
                folder = Path(path.get())
                if not folder.is_absolute() or not folder.is_dir():
                    raise ValueError("Choose an existing sync folder for " + provider)
                folder = folder.resolve()
                for src in [HOME, *paths.values()]:
                    separate([src, folder / "Central Storage Backups"])
                selected[provider] = str(folder)
        if len(set(selected.values())) != len(selected):
            raise ValueError("Choose a different folder for each provider.")
        if selected and selected != settings and not messagebox.askokcancel(
                "Enable secondary copies", "These ZIPs include private business data and are not encrypted by this app. "
                "Your sync clients may upload them. Enable copies for " + ", ".join(selected) + "?"):
            return
        save(HOME / "cloud.json", selected)
        settings.clear()
        settings.update(selected)
        saved_values[:] = form_values()
        checkpoint()
        root.title("Central Storage Backup")
        messagebox.showinfo("Saved", "Your choices apply to the next backup.")
    except (ValueError, OSError) as error:
        messagebox.showerror("Check folder", str(error))


run_button = ttk.Button(header, text="Back up now", style="Primary.TButton", command=run)
run_button.pack(side="right")


def open_qwen():
    from queue import SimpleQueue
    from threading import Thread
    from tkinter.scrolledtext import ScrolledText
    from local_qwen import ask

    panel = tk.Toplevel(root)
    qwen_windows.add(panel)

    def closed(event):
        if event.widget is panel:
            qwen_windows.discard(panel)

    panel.bind("<Destroy>", closed, add="+")
    panel.title("Ask Qwen · Central Storage Backup")
    panel.geometry("570x610")
    panel.columnconfigure(0, weight=1)
    panel.rowconfigure(7, weight=1)
    panel.bind("<Escape>", lambda event: panel.destroy())
    pad = {"sticky": "ew", "padx": 16, "pady": 5}
    ttk.Label(panel, text="Local Qwen   /   Backup and recovery", style="Head.TLabel").grid(row=0, **pad)
    ttk.Label(panel, text="Only these fields go to local Ollama. No files are opened or changed.").grid(row=1, **pad)
    ttk.Label(panel, text="Optional excerpt · remove private details").grid(row=2, **pad)
    excerpt = ScrolledText(panel, height=5, width=42, wrap="word")
    excerpt.grid(row=3, **pad)
    ttk.Label(panel, text="Question").grid(row=4, **pad)
    question = tk.Text(panel, height=3, width=42, wrap="word")
    question.insert("1.0", "How can I verify a backup without overwriting the live files?")
    question.grid(row=5, **pad)
    question.focus_set()
    answer = ScrolledText(panel, height=10, width=42, wrap="word", state="disabled")
    answer.grid(row=7, sticky="nsew", padx=16, pady=6)
    results = SimpleQueue()

    def display(text):
        answer.configure(state="normal")
        answer.delete("1.0", "end")
        answer.insert("1.0", text)
        answer.configure(state="disabled")

    def poll():
        if results.empty():
            panel.after(150, poll)
            return
        result, code = results.get()
        display(result["error"] if code != 200 else result["model"] + "\n\n" + result["answer"]
                + ("\n[Answer shortened]" if result["truncated"] else ""))
        submit.configure(state="normal")

    def send():
        data = {"question": question.get("1.0", "end-1c"), "excerpt": excerpt.get("1.0", "end-1c")}
        submit.configure(state="disabled")
        display("Waiting for local Qwen…")
        Thread(target=lambda: results.put(ask(data)), daemon=True).start()
        panel.after(150, poll)

    submit = ttk.Button(panel, text="Ask locally", command=send)
    submit.grid(row=6, **pad)
    ttk.Label(panel, text="Verify the answer before acting. Close to clear.").grid(row=8, **pad)


ttk.Button(header, text="Ask Qwen", command=open_qwen).pack(side="right", padx=8)

ttk.Label(frame, textvariable=status, wraplength=710, style="Head.TLabel").grid(row=1, sticky="w", pady=(14, 4))
ttk.Label(frame, textvariable=details, wraplength=710).grid(row=2, sticky="w")
local = ttk.Frame(frame)
local.grid(row=3, sticky="ew", pady=12)
ttk.Label(local, text=str(HOME), style="Small.TLabel").pack(side="left")
ttk.Button(local, text="Open local backups", command=lambda: os.startfile(HOME)).pack(side="right")
ttk.Separator(frame).grid(row=4, sticky="ew")
ttk.Label(frame, text="Secondary copies", style="Head.TLabel").grid(row=5, sticky="w", pady=(14, 3))
ttk.Label(frame, text="Choose a sync folder for each service you want to use. Local backups always run first.").grid(row=6, sticky="w")
for i, provider in enumerate(PROVIDERS):
    line = ttk.Frame(frame)
    line.grid(row=7 + i, sticky="ew", pady=(10, 0))
    line.columnconfigure(1, weight=1)
    flag = tk.BooleanVar(value=bool(settings.get(provider)))
    path = tk.StringVar(value=settings.get(provider, ""))
    rows[provider] = flag, path
    ttk.Checkbutton(line, text=provider, width=16, variable=flag).grid(row=0, column=0)
    ttk.Entry(line, textvariable=path).grid(row=0, column=1, sticky="ew", padx=8, ipady=4)
    ttk.Button(line, text="Browse...", command=lambda f=flag, p=path: browse(f, p)).grid(row=0, column=2)
@dialog
def manage_drafts():
    window = tk.Toplevel(root)
    window.title("Draft recovery")
    window.transient(root)
    window.grab_set()
    body = ttk.Frame(window, padding=18)
    body.pack()
    summary = tk.StringVar()
    ttk.Label(body, textvariable=summary, wraplength=470).pack(anchor="w")

    def update_view():
        records, result = suite_drafts.sync(HOME)
        total = sum(not row.get("deleted") for row in records.values())
        folder = load(HOME / "draft-sync.json").get("folder", "")
        summary.set(f"{total} active drafts   |   {result}\n{folder}\n\n"
                    "Use your private Google Drive folder on each computer. Draft files contain business data. "
                    "Anyone with folder access can read them. Saving a draft never posts a record or enables ZIP uploads.")

    def choose():
        path = filedialog.askdirectory(parent=window, title="Select your private My Drive folder", mustexist=True)
        if path:
            try:
                suite_drafts.connect(path, HOME)
                update_view()
            except (OSError, ValueError, KeyError) as error:
                messagebox.showerror("Unable to connect", str(error), parent=window)

    def disconnect():
        save(HOME / "draft-sync.json", {})
        update_view()

    ttk.Button(body, text="Connect Google Drive", command=choose).pack(side="left", pady=10)
    ttk.Button(body, text="Use local drafts only", command=disconnect).pack(side="left", padx=8)
    ttk.Button(body, text="Done", command=window.destroy).pack(side="right")
    update_view()
    root.wait_window(window)


ttk.Button(frame, text="Draft recovery", command=manage_drafts).grid(row=10, sticky="w")
ttk.Button(frame, text="Save destinations", style="Primary.TButton", command=apply).grid(row=10, sticky="e", pady=12)
ttk.Label(frame, textvariable=copies, wraplength=710, style="Small.TLabel").grid(row=11, sticky="w")
ttk.Label(frame, text="Check each provider's sync status for upload confirmation.", style="Small.TLabel").grid(row=12, sticky="w", pady=6)
verification = None
last_started = 0
verification_failed = False
sync_title = tk.StringVar()
sync_info = tk.StringVar()


def local_time(value):
    return datetime.fromisoformat(value).astimezone().strftime("%Y-%m-%d   %H:%M:%S") if value else "—"


def verify_drive():
    global verification, last_started
    if verification is not None:
        return
    last_started = time.monotonic()
    verification = subprocess.Popen([sys.executable, "-E", "-s", str(Path(__file__).with_name("draft_verify.py"))],
                                    creationflags=subprocess.CREATE_NO_WINDOW)
    check_button.configure(state="disabled")
    sync_title.set("Checking Google Drive…")


def show_verification():
    global verification, verification_failed
    if verification is not None and verification.poll() is not None:
        verification_failed = bool(verification.returncode)
        verification = None
        check_button.configure(state="normal")
    report = load(HOME / draft_verify.REPORT)
    apps = report.get("apps", {})
    error = report.get("error")
    if verification_failed:
        error = "Could not finish verification. Check Google Drive and try again."
    config = load(HOME / "draft-sync.json")
    if config.get("space") and report.get("space") != config["space"]:
        error = "Drive connection changed. Run a new check."
        apps = {}
    elif not config.get("folder"):
        error = "Draft sync is off. Connect Google Drive in Draft recovery."
    names = list(draft_verify.APPS) + (["Unassigned"] if "Unassigned" in apps else [])
    for key in table.get_children():
        if key not in names:
            table.delete(key)
    pending = 0
    for name in names:
        row = apps.get(name, {})
        pending += row.get("status") == "Pending"
        label = "Not checked" if error else row.get("status", "Waiting")
        attempts = row.get("attempts", 0) if config.get("folder") else 0
        state = label
        if attempts:
            state = ("Unverified" if error else "Pending") + f" · retry {attempts}"
        values = (name, row.get("active","—"), state, local_time(row.get("last")))
        if not table.exists(name):
            table.insert("", "end", iid=name)
        table.item(name, values=values, tags=(label,))
    if verification is None:
        count = sum(r["active"] for r in apps.values())
        headline = "Verification unavailable" if error else (
            f"{pending} awaiting verification" if pending else
            "Review unmatched drafts" if report.get("extra") or "Unassigned" in apps else
            "Active drafts verified   " + str(count) if count else "No active drafts")
        sync_title.set(headline)
    retrying = report.get("retry") and config.get("folder") and apps
    notice = report.get("alert_error", "") if config.get("folder") and apps else ""
    if report.get("unresolved") and not retrying and not error:
        notice = "Waiting for previously missing drafts to be verified before sending the recovery notification."
    if retrying:
        notice = report.get("alert_error") or ("Windows notified. Retrying automatically." if
                 report.get("alerted_apps") else "Retrying automatically before notifying you.")
    sync_info.set("Last check   " + local_time(report.get("checked")) + "   ·   Local time\n" +
                  (error or (f"{report['extra']} online files have no local match. Wait for Drive to finish syncing."
                             if report.get("extra") else "")) + " " +
                  (notice or "Checks run every five minutes while Central is open."))
    folder = HOME / "Drafts"
    changed = folder.is_dir() and (not report.get("checked") or
        folder.stat().st_mtime > datetime.fromisoformat(report["checked"]).timestamp())
    interval = 30 if changed else draft_verify.RETRY_INTERVAL if retrying else 300
    if verification is None and (not last_started or time.monotonic() - last_started >= interval):
        verify_drive()


drive_page.columnconfigure(0, weight=1)
ttk.Label(drive_page, text="Google Drive draft sync", style="Title.TLabel").grid(row=0, column=0, sticky="w")
check_button = ttk.Button(drive_page, text="Check now", style="Primary.TButton", command=verify_drive)
check_button.grid(row=0, column=1, sticky="e")
ttk.Label(drive_page, textvariable=sync_title, style="Head.TLabel").grid(row=1, column=0, sticky="w", pady=(14,4))
ttk.Label(drive_page, textvariable=sync_info, wraplength=720).grid(row=2, column=0, columnspan=2, sticky="w")
style.configure("Draft.Treeview", rowheight=33, font=("Segoe UI", 10))
table = ttk.Treeview(drive_page, columns=("app","count","state","time"), show="headings",
                     height=9, style="Draft.Treeview", selectmode="none")
for col, title, width in zip(table["columns"], ("App","Active drafts","Sync status","Last verified sync"),
                             (220,108,163,196)):
    table.heading(col, text=title, anchor="w")
    table.column(col, width=width, anchor="w")
for tag in ("Cleared", "Verified"):
    table.tag_configure(tag, foreground="#00685e", background="#e6f4f1")
for tag in ("Pending", "Not checked"):
    table.tag_configure(tag, foreground="#884509", background="#fff3df")
table.grid(row=3, column=0, columnspan=2, sticky="ew", padx=(0,18), pady=16)
draft_scroll = ttk.Scrollbar(drive_page, orient="vertical", command=table.yview)
draft_scroll.grid(row=3, column=1, sticky="nse", pady=16)
table.configure(yscrollcommand=draft_scroll.set)
ttk.Label(drive_page, text="Results reflect the last check. The time shows when Central first verified the latest "
          "successful set online. A dash means no successful sync has been recorded. Cleared means Drive confirmed "
          "all removals.", style="Small.TLabel", wraplength=720).grid(row=4, column=0, columnspan=2, sticky="w")
ttk.Button(drive_page, text="Draft recovery", command=manage_drafts).grid(row=5, column=0, sticky="w", pady=10)

saved_values = form_values()
remote_draft = suite_drafts.panel(HOME, draft_id)
if remote_draft and remote_draft["time"] >= (draft_path.stat().st_mtime_ns // 1000000 if draft_path.exists() else 0):
    if remote_draft.get("deleted"):
        draft_path.unlink(missing_ok=True)
    elif isinstance(remote_draft.get("destinations"), dict):
        save(draft_path, remote_draft["destinations"])
if draft_path.exists():
    for name, (enabled, folder) in load(draft_path).items():
        if name in rows:
            rows[name][0].set(enabled)
            rows[name][1].set(folder)
    root.title("Central Storage Backup - draft restored")
for pair in rows.values():
    for variable in pair:
        variable.trace_add("write", autosave)
refresh()
root.mainloop()
