#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.bun/bin:$HOME/.local/bin:/opt/homebrew/bin:$PATH"

bun run build:globe
bun run build:web

output=dist-site
rm -rf "$output"
mkdir -p "$output/app"
rsync -a --exclude wrangler.jsonc site/ "$output/"
rsync -a dist/ "$output/app/"

# Keep legacy deep-link routes resolving cleanly to the web player.
for route in library favorites history; do
  cp dist/index.html "$output/app/$route.html"
done
