"""Install normal-launch integration in the seven sibling checkouts."""
from pathlib import Path

HERE = Path(__file__).resolve().parent
IMPORT = "import { enableBackup, requestStartupBackup } from './lib/central-backup.mjs';"
CLOSE = "  server.once('close',"
LISTEN = "  server.listen(config.port, config.host, () => {"
HANDLER = "  if (!demo) enableBackup(db, home, server);"
START = "    if (!config.demo) requestStartupBackup();"


def install(folder):
    server = folder / "server.mjs"
    helper = folder / "lib/central-backup.mjs"
    module = (HERE / "app-backup.mjs").read_bytes()
    raw = server.read_bytes()
    newline = "\r\n" if b"\r\n" in raw else "\n"
    source = raw.decode("utf8")
    if IMPORT not in source:
        if (source.count(CLOSE) != 1 or source.count(LISTEN) != 1 or
                HANDLER in source or START in source or "const { demo, origin, home," not in source):
            raise ValueError(f"Review changed server structure in {folder}")
        source = IMPORT + newline + source.replace(CLOSE, HANDLER + newline + CLOSE)
        source = source.replace(LISTEN, LISTEN + newline + START)
    if any(source.count(line) != 1 for line in (IMPORT, HANDLER, START)):
        raise ValueError(f"Incomplete integration in {folder}")
    if helper.exists() and helper.read_bytes().replace(b"\r\n", b"\n") != module.replace(b"\r\n", b"\n"):
        raise ValueError(f"Review existing helper before replacing {helper}")
    if not helper.exists():
        helper.write_bytes(module)
    if raw != source.encode("utf8"):
        server.write_bytes(source.encode("utf8"))
    print("Normal launch ready:", folder.name)


NODE_IMPORT = 'import requestStartupBackup from "./central-backup.cjs";'
PY_IMPORT = """if __package__:
    from .central_backup import request_startup_backup
else:
    from central_backup import request_startup_backup"""


def install_startup(folder, helper, edits):
    destination = folder / helper
    module = (HERE / helper).read_bytes()
    if destination.exists() and destination.read_bytes().replace(b"\r\n", b"\n") != module.replace(b"\r\n", b"\n"):
        raise ValueError(f"Review existing helper at {destination}")
    updates = {}
    for filename, changes in edits.items():
        path = folder / filename
        original = path.read_bytes()
        newline = "\r\n" if b"\r\n" in original else "\n"
        source = original.decode("utf8").replace("\r\n", "\n")
        for old, new in changes:
            if source.count(new) == 1:
                continue
            if source.count(old) != 1 or new in source:
                raise ValueError(f"Review changed startup code in {path}: {old}")
            source = source.replace(old, new)
        updated = source.replace("\n", newline).encode("utf8")
        if original != updated:
            updates[path] = updated
    if not destination.exists():
        destination.write_bytes(module)
    for path, content in updates.items():
        path.write_bytes(content)
    print("Normal launch ready:", folder)


def install_remaining(base):
    listen = "  server.listen(port, '127.0.0.1', () => {"
    purchase = 'export const server = http.createServer(serve).listen(port, "127.0.0.1", () => {'
    shipping = '    () => console.log("Shipping & Receiving: http://127.0.0.1:" + port),'
    desk = '  server.listen(port,"127.0.0.1",()=>{'
    changes = {
        "Operations": [
            ("async function main() {", NODE_IMPORT + "\n\nasync function main() {"),
            (listen, listen + "\n    if (!values.demo) requestStartupBackup();"),
        ],
        "Purchasing Manager": [
            ('import http from "node:http";', NODE_IMPORT + '\nimport { pathToFileURL } from "node:url";\nimport http from "node:http";'),
            (purchase, purchase + "\n  if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)\n    requestStartupBackup();"),
        ],
        "Shipping & Receiving": [
            ('import http from "node:http";', NODE_IMPORT + '\nimport http from "node:http";'),
            (shipping, '    () => {\n      requestStartupBackup();\n      console.log("Shipping & Receiving: http://127.0.0.1:" + port);\n    },'),
        ],
        "Production-demand-desk": [
            (desk, desk + '\n    if(require.main===module)require("./central-backup.cjs")();'),
        ],
    }
    for app, edits in changes.items():
        filename = "server.cjs" if app == "Production-demand-desk" else "server.mjs"
        install_startup(base / app, "central-backup.cjs", {filename: edits})

    bind = '    with ThreadingHTTPServer(("127.0.0.1", 8765), Handler) as server:'
    options = "          max_request_body_size=5 * 1024 * 1024, clear_untrusted_proxy_headers=True, **options)"
    imports = ("from pathlib import Path", "from pathlib import Path\n\n" + PY_IMPORT)
    install_startup(base / "Accounting/src", "central_backup.py", {
        "app.py": [imports, (bind, bind + "\n        request_startup_backup()")],
        "online.py": [
            imports,
            ("    from waitress import serve\n", "    import logging\n    from waitress import create_server\n    logging.basicConfig()\n"),
            ("    serve(online, host=", "    server = create_server(online, host="),
            (options, options + '\n    server.print_listen("Serving on http://{}:{}")\n    request_startup_backup()\n    server.run()'),
        ],
    })


if __name__ == "__main__":
    for app in ("Sales", "Workflow"):
        install(HERE.parent / app)
    install_remaining(HERE.parent)
