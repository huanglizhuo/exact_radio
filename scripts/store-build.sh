#!/usr/bin/env bash
set -euo pipefail
umask 077

cd "$(dirname "$0")/.."

: "${APP_VERSION:?Set APP_VERSION (e.g. 1.0.4)}"
: "${APP_BUILD_NUMBER:?Set APP_BUILD_NUMBER (e.g. 24)}"
[[ "$APP_VERSION" =~ ^[0-9]+\.[0-9]+(\.[0-9]+)?$ ]] || {
  echo "Invalid APP_VERSION: $APP_VERSION" >&2
  exit 2
}
[[ "$APP_BUILD_NUMBER" =~ ^[1-9][0-9]{0,8}$ ]] || {
  echo "Invalid APP_BUILD_NUMBER: $APP_BUILD_NUMBER" >&2
  exit 2
}

export PATH="$HOME/.bun/bin:$HOME/.local/bin:/opt/homebrew/bin:$PATH"
credentials="${AIRWAVE_CREDENTIALS_DIR:-$HOME/Library/Application Support/clothpath/airwave-release}"

case "${1:-}" in
  android)
    bun run build:globe

    export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
    export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
    export ANDROID_KEYSTORE_PATH="$credentials/upload.p12"
    export ANDROID_KEY_ALIAS="airwave-upload"

    if [[ ! -f "$ANDROID_KEYSTORE_PATH" ]]; then
      echo "Missing keystore: $ANDROID_KEYSTORE_PATH" >&2
      exit 1
    fi
    if [[ ! -f "$credentials/upload.password" ]]; then
      echo "Missing keystore password file: $credentials/upload.password" >&2
      exit 1
    fi

    ANDROID_KEYSTORE_PASSWORD="$(cat "$credentials/upload.password")"
    export ANDROID_KEYSTORE_PASSWORD
    export ANDROID_KEY_PASSWORD="$ANDROID_KEYSTORE_PASSWORD"

    CI=1 npx expo prebuild --platform android --clean
    (cd android && ./gradlew bundleRelease --no-daemon)

    aab_path="android/app/build/outputs/bundle/release/app-release.aab"
    if [[ ! -f "$aab_path" ]]; then
      echo "Expected AAB not found at $aab_path" >&2
      exit 1
    fi
    echo "Built signed Android App Bundle: $aab_path ($(stat -f%z "$aab_path") bytes)"
    ;;
  *)
    echo "Usage: scripts/store-build.sh android" >&2
    exit 2
    ;;
esac
