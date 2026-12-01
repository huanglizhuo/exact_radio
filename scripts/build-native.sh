#!/usr/bin/env bash
# Build a native app (macOS / iOS / Android).
# Usage: scripts/build-native.sh [mac|ios|android|all]
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
[ -f "$ROOT/.tools/secrets.sh" ] && . "$ROOT/.tools/secrets.sh"
cd "$ROOT/airwave"

TARGET="${1:-all}"
if [[ "$TARGET" == android ]]; then
  exec bun run android
fi
source ../.tools/env.sh

# OTA: every native binary carries the update store (deploy.store = "A" in
# app.json) and production trust. EXACT_UPDATE_GENESIS=1 embeds sequence zero
# of the "prod" stream; a binary rebuilt after releases exist can instead pass
# EXACT_UPDATE_RECEIPT=<origin>/.exact/prod/<compat>/releases/<release>.json.
case "$TARGET" in
  ios)
    bun ../scripts/build-mobile-globe.mjs
    EXACT=$(python3 ../scripts/mobile-sdk.py)
    export EXACT
    ;;
esac
case "$TARGET" in
  mac)    EXACT_UPDATE_GENESIS=1 bun exact.mjs mac --release ;;
  ios)    EXACT_UPDATE_GENESIS=1 bun exact.mjs ios --release ;;
  all)    echo "build one platform at a time: mac | ios | android" >&2; exit 2 ;;
  *)      echo "unknown target $TARGET" >&2; exit 2 ;;
esac
