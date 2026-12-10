#!/bin/bash
# "send each team its two shows" (Classes page) in a real browser, against a local Worker with a
# pretend Burrow:   tools/e2e/teamshows-e2e.sh        (screenshots in tools/e2e/shots/)
# The local database lives in a fresh temp folder, left behind for the system to clear.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
TMP="$(mktemp -d)"; PIDS=()
cleanup() { for p in "${PIDS[@]:-}"; do kill "$p" 2>/dev/null || true; done; pkill -f -- "--persist-to $TMP/state" 2>/dev/null || true; }
trap cleanup EXIT
cd "$REPO/cloud/surface"
npx wrangler d1 execute wormhole --local -c wrangler.e2e.jsonc --persist-to "$TMP/state" --file schema.sql >/dev/null
npx wrangler dev -c wrangler.e2e.jsonc --persist-to "$TMP/state" --port 8787 > "$TMP/wrangler.log" 2>&1 & PIDS+=($!)
for i in $(seq 1 40); do curl -s -o /dev/null http://127.0.0.1:8787/api/me && break; sleep 1; done
cd "$HERE" && SHOTS="$HERE/shots" TMPDIR_E2E="$TMP" node teamshows-e2e.mjs || { echo "--- wrangler log"; tail -20 "$TMP/wrangler.log"; exit 1; }
