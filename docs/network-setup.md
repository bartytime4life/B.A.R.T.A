# Local addresses and ports

> [!NOTE]
> This setup is newer than the published Build 212. Until a later build is published, it works only from [the source](install-and-update.md#run-it-from-source).

Business Suite can keep one private address book for each installation. It does not reserve a LAN address or change the network. Localhost (`127.0.0.1`) is the default and only listening address provided by this setup.

## Three different things

| Item | Who controls it | What this setup does |
| --- | --- | --- |
| Local app port | This computer and the service listening on it | Chooses a free port, or checks your choice |
| LAN address | The computer's existing network connection, usually DHCP | Lists assigned private IPv4 addresses for a team-access **plan** |
| DHCP reservation | The router administrator | Gives instructions only; requires separate approval and router access |

Saving a port number does **not** reserve it. While the launcher is open it holds unused app ports with real listening sockets; each app takes its port when started. Those sockets answer no business requests. After the launcher closes, another program may take the saved port. Startup readiness checks catch a program taking the port during the handoff.

## Automatic or manual setup

Requires the existing Node 24 runtime. These steps install no packages or services.

- Windows: open `front-door/Setup-Network.cmd` for a live installation, or `Setup-Practice-Network.cmd` for built-in sample data.
- Linux: from the repository, run `sh front-door/Start.sh --setup-network --demo` for samples. Set `BARTA_NODE` to your existing Node 24 executable if needed. Omit `--demo` only for an already configured live installation.
- Choose **Automatic** or **Manual** on **Addresses and ports**. Automatic starts from the catalog defaults and chooses alternatives when occupied. Manual checks whole numbers from 1024 through 65535, duplicates and actual occupancy; errors leave the old file unchanged. Stop apps in this launcher before saving.
- Launch apps through this front door. Its links and health checks use the chosen ports. Do not rely on old bookmarks or start an enrolled app directly with its standalone server command.

Default private configuration: `%LOCALAPPDATA%\Business Suite\Network` on Windows; `~/.local/share/Business Suite/Network` on Linux. Each has independent `practice/network.json` and `live/network.json`, a UUID and a launcher lock. No passwords, recovery codes, account tokens or record paths belong in this file. Unix directories/files are owner-only; Windows uses the user's profile permissions. Keep it outside every repository and cloud-synced folder, and keep your profile private.

For another installation, always supply a **different absolute private directory**, for example `--installation /absolute/private/another-installation`. Continue using that argument on every launch, or set `BARTA_INSTALLATION` for that installation's launcher. Two installations must not share the same directory. Each is allocated its own ports. Changing a copied installation's identity requires a new empty settings directory, not editing its ID.

Once the default installation has been enrolled, normal front-door Launch/Demo commands reuse its file. A fresh Windows suite install also provides **Set up local addresses and ports**. Its installed app menu entries join the enrolled launcher through `Open-App.ps1`; without enrollment they retain the previous app start step. Existing installs are not rewritten by these source changes. Update the launcher and its apps together before enrollment: older apps without the installation-identity endpoint are refused rather than adopted. Older standalone shortcuts and custom/private launchers need explicit adoption before use with this map; do not run both launcher types together.

For a single app through the same configuration: `node front-door/server.mjs --installation /absolute/private/settings --demo --app sales --open`. This starts the launcher if needed, or asks the verified existing launcher to start that app. It does not adopt a matching page title as proof of ownership.

## When a port is occupied

Leave the other project running. The suite never kills it. If Sales' default 4360 is occupied, automatic setup chooses a different free port. The browser opens the selected address, rather than guessing 4360 or 4362.

A saved port conflict can prevent the launcher itself opening. Stop this suite cleanly, then run `node front-door/server.mjs --installation /absolute/private/settings --demo --reconfigure-network --open` to deliberately allocate alternatives. This is an explicit stopped-installation change; ports are never changed silently while apps run.

For exact manual choices, create a private JSON file mapping **every** catalog ID and `barta` to a different port, then pass `--reconfigure-network --ports /absolute/private/ports.json`. Use the current network.json's `ports` object as the starting list. The command checks all choices before replacing the configuration. Do not pass the entire configuration or include any secrets. Restart using the same installation directory. This also permits changing the launcher's own port while stopped.

Startup reports success only after installation/app identity answers. Partial “Start all” failure stops only new child processes from that attempt; it leaves previously running apps alone. Closing the launcher stops only children it started. An unknown or foreign process remains untouched. A stale launcher lock blocks startup: first confirm the saved address does not answer and that no process from this installation remains, then preserve the lock as a renamed diagnostic copy before retrying. Never remove a lock for a running installation.

## Team access is a separate change

Choose **Plan access from other computers**, then an address already assigned to this computer. Saving that choice records `lanAddress` only. All listeners remain on localhost, and the setup explains that team access is not enabled.

Before enabling team access, separately approve the exact apps, computers/users, assigned address, HTTPS certificates, authentication and firewall rules. Use the apps' existing HTTPS/team guides. Existing team origins, TLS credentials, nonlocal bind settings and Maintenance database settings are refused by the local launcher, not downgraded or overwritten. A port choice does not authorize exposure. No firewall opening, public binding, router forwarding, UPnP, DHCP/DNS/routing change or startup service is performed here.

For a stable DHCP address, the router administrator should inspect the current lease and device identity privately, choose an address under that router's rules, create a DHCP reservation only with approval, and confirm it has taken effect before team use. Do not guess an unused static IP or scan neighboring devices. Changing networks can invalidate a saved team-address plan; choose an address currently assigned there.

## Undo

Stop the suite through its launcher and close that launcher. Preserve a copy of the private network directory, then move it aside (do not delete records). Remove `BARTA_INSTALLATION` from this installation's custom start command if used. Default Launch/Demo then return to legacy behavior; restore the preserved directory and start the same command to restore the map. No router or operating-system network rollback is needed because none was changed. A map backup never replaces business-record backups. Practice and live records remain where they already were.

## Maintainer evidence

`front-door/test/network.test.mjs` exercises socket ownership, conflicts, manual validation, concurrent installations, handoff races, identity checks, rollback and private configuration with invented data. `BARTA_NETWORK_SMOKE=1` with `front-door/test/suite-smoke.mjs` starts all catalog samples on nondefault ports and checks every shared-menu destination. CI runs launcher tests on Linux and Windows, plus the sample integration on Linux. Local Linux execution, Windows CI, graphical error dialogs and physical second-computer reachability are separate checks; report their actual results with each change.
