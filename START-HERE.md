# Start Business Suite

Your existing records and setup remain in place. Choose a launcher for the installation you intend to use; never start practice and live copies against the same records.

**Try samples on this computer:** use `front-door/Setup-Practice-Network.cmd` on Windows, or `sh front-door/Start.sh --setup-network --demo` on Linux with Node 24. Choose automatic ports, or enter your own. Then start the apps from the front-door page. It shows their actual addresses.

**An existing live installation:** read [local addresses and ports](docs/network-setup.md) before enrollment. Windows provides `front-door/Setup-Network.cmd`; Linux uses `sh front-door/Start.sh --setup-network`. This does not migrate records or approve live use of a test installation.

Keep the launcher open. Stop apps there before changing ports. If another project occupies a saved port, leave that project alone and follow the guide's stopped-installation reconfiguration step. Saving a number is not a reservation after the suite closes.

[The setup guide](docs/network-setup.md) covers manual choices, separate installations, occupied addresses, safe team-access planning, configuration backups and undo. Access from another computer requires a separate approved HTTPS and network setup. This local setup changes no router or firewall settings.
