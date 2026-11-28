#!/usr/bin/env bash
# Publish an OTA update (docs/recipes/over-the-air-updates.md) for Airwave.
#
#   bash scripts/publish-ota.sh            # full deploy: classify + publish streams
#   bash scripts/publish-ota.sh --dry      # classify only, write nothing
#
# Release records larger than 30 MB (origin/.exact/prod/<id>/releases/*.json)
# never go to Cloudflare Pages: the 25 MiB per-file cap fails the whole
# deployment. publish-web.sh already strips them when it syncs
# origin/.exact -> web/updates/.exact (clients only fetch exact.json + blobs).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
source "$ROOT/.tools/env.sh"
export EXACT_SIGNING_KEY_DIR="${EXACT_SIGNING_KEY_DIR:-$ROOT/.tools/keys}"

[ -d "$ROOT/.tools/keys" ] || { echo "no signing keys in $ROOT/.tools/keys — see §54 keygen" >&2; exit 1; }

cd airwave
if [ "${1:-}" = "--dry" ]; then
  bun exact.mjs deploy --dirty --origin ../origin
else
  bun exact.mjs deploy --dirty --origin ../origin --yes
fi
cd "$ROOT"

echo
echo "Next: bash scripts/publish-web.sh  (syncs web/ + web/updates/), then commit + push."
