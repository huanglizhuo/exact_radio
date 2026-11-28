#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.bun/bin:$HOME/.local/bin:/opt/homebrew/bin:$PATH"
(cd airwave && bun exact.mjs web-build)
dist=airwave/target/web-dist
output=airwave/target/store-site
rm -rf "$output"
mkdir -p "$output/app"
rsync -a --exclude wrangler.jsonc site/ "$output/"
rsync -a --exclude .gen --exclude .exact-build.json --exclude app.plan.map.json "$dist/" "$output/app/"
# Physical HTML files preserve clean deep-link URLs on Pages and leave missing assets at 404.
for route in library favorites history; do
  cp "$dist/shell.html" "$output/app/$route.html"
done
rm "$output/app/shell.html"
cp docs/images/ios-*.webp "$output/media/"
cp "$dist/robots.txt" "$output/robots.txt"
if [[ -d "$dist/.well-known" ]]; then cp -R "$dist/.well-known" "$output/"; fi
