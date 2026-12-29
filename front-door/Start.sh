#!/bin/sh
# Node 24 must already be available. No installs or system changes.
cd "$(dirname "$0")" || exit 1
exec "${BARTA_NODE:-node}" server.mjs "$@" --open
