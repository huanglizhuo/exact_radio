#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../airwave"
: "${EXACT_VERSION:?Set a marketing version}" "${EXACT_BUILD_NUMBER:?Set a build number}"
[[ "$EXACT_VERSION" =~ ^[0-9]+\.[0-9]+(\.[0-9]+)?$ ]]
[[ "$EXACT_BUILD_NUMBER" =~ ^[1-9][0-9]{0,8}$ ]]
export PATH="$HOME/.bun/bin:$HOME/.cargo/bin:$HOME/.local/bin:/opt/homebrew/bin:$PATH"
credentials="$HOME/Library/Application Support/clothpath/airwave-release"
case "${1:-}" in
  ios|android|macos) EXACT=$(python3 ../scripts/mobile-sdk.py); export EXACT ;;
esac
case "${1:-}" in
  ios)
    bun ../scripts/build-mobile-globe.mjs
    export EXACT_PROFILE="$credentials/appstore.mobileprovision"
    EXACT_IDENTITY=$(cat "$credentials/ios-identity")
    export EXACT_IDENTITY
    mkdir -p target/store
    bun exact.mjs ios --device --archive "$PWD/target/store/RoamRadio.ipa"
    python3 ../scripts/verify-ios-encryption.py "$PWD/target/store/RoamRadio.ipa"
    ;;
  android)
    bun ../scripts/build-mobile-globe.mjs
    unset EXACT_VARIANT EXACT_VARIANT_APP
    export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
    export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
    export EXACT_KEYSTORE="$credentials/upload.p12" EXACT_KEY_ALIAS=airwave-upload
    EXACT_KEYSTORE_PASSWORD=$(cat "$credentials/upload.password")
    export EXACT_KEYSTORE_PASSWORD EXACT_KEY_PASSWORD="$EXACT_KEYSTORE_PASSWORD"
    bun exact.mjs android --bundle
    python3 ../scripts/verify-android-encryption.py target/android/app/outputs/bundle/release/app-release.aab
    ;;
  macos) python3 ../scripts/store-build-macos.py ;;
  *) echo 'Specify ios, macos or android' >&2; exit 2 ;;
esac
