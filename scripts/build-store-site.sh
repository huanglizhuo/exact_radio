#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
output=airwave/target/store-site
mkdir -p "$output"
cp -R site/index.html site/site.css site/privacy site/support "$output/"
cp docs/images/ios-radio.webp "$output/radio.webp"
