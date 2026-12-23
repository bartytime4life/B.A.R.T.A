"""Windows control panel for Central Storage Backup."""
import os
import re
import json
import subprocess
import sys
import tkinter as tk
import suite_drafts
import msvcrt
from uuid import UUID, uuid4
from tkinter import ttk, filedialog, messagebox
from pathlib import Path
from live import HOME, BASE, PROVIDERS, discover, load, save, separate

HOME.mkdir(mode=0o700, exist_ok=True)
root = tk.Tk()
root.title("Central Storage Backup")
root.geometry("840x660")
root.minsize(760, 630)
root.configure(bg="#f4f6f8")
root.columnconfigure(0, weight=1)
style = ttk.Style()
style.theme_use("clam")
style.configure(".", font=("Segoe UI", 10), background="#f4f6f8", foreground="#192d3b")
style.configure("TButton", padding=(12, 6), background="#e5ebee", borderwidth=0)
style.configure("Primary.TButton", background="#00685e", foreground="white")
style.map("Primary.TButton", background=[("active", "#005146")])
style.configure("Title.TLabel", font=("Segoe UI Semibold", 20))
style.configure("Head.TLabel", font=("Segoe UI Semibold", 12))
style.configure("Small.TLabel", font=("Segoe UI", 9), foreground="#405968")
frame = ttk.Frame(root, padding=(26, 18))
frame.grid(sticky="nsew")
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
        draft_path.unlink(missing_ok=True)
        suite_drafts.panel(HOME, draft_id, {})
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
        os.execv(sys.executable, [sys.executable, *sys.argv])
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
        if not (in_dialog or proc or root.grab_current() or state.get("result") == "Running"):
            try:
                restart_panel()
            except (ValueError, OSError):
                root.title("Central Storage Backup - keeping edits open and retrying update")
    status.set(state.get("result", "Ready for first backup") + "   " + state.get("attempt", ""))
    lines = [state.get("mode", "Local") + "   |   " + Path(state.get("last", "")).name,
             "Databases in last verified set: " + (", ".join(Path(p).name for p in state.get("databases", [])) or "None")]
    if state.get("empty"):
        lines.append("Empty project folders: " + ", ".join(state["empty"]))
    if state.get("projects"):
        lines.append("Projects: " + ", ".join(state["projects"]))
    details.set("\n".join(lines))
    copies.set("\n".join(f"{p}   {v}" for p, v in state.get("copies", {}).items()) or "No secondary copies in the last verified run.")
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
