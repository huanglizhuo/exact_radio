#!/usr/bin/env bash
# Publish an OTA update (docs/recipes/over-the-air-updates.md) for Airwave.
#
#   bash scripts/publish-ota.sh            # full deploy: classify + publish streams
#   bash scripts/publish-ota.sh --dry      # classify only, write nothing
#
# This prepares a local update origin. The store and website workflows do not publish it.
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
echo "Local update origin: $ROOT/origin"
