#!/usr/bin/env bash
# Build uploads and TestFlight builds expose separate processing states.
set -euo pipefail
export PATH="/opt/homebrew/bin:$PATH"
upload_id=${1:?Missing App Store Connect upload ID}
while true; do
  state=$(asc builds list --app-id "$APPLE_APP_ID" --platform IOS --version "$EXACT_VERSION" |
    jq -r --arg n "$EXACT_BUILD_NUMBER" 'first(.data[] | select(.buildNumber == $n) | .processingState) // "PENDING"')
  case "$state" in
    VALID) echo "TestFlight accepted $EXACT_VERSION ($EXACT_BUILD_NUMBER)."; exit 0 ;;
    FAILED|INVALID) echo "TestFlight processing failed: $state" >&2; exit 1 ;;
  esac
  upload_state=$(asc builds uploads get --upload-id "$upload_id" | jq -er '.data[0].state')
  if [[ "$upload_state" == FAILED ]]; then
    echo "Apple rejected upload $upload_id." >&2
    exit 1
  fi
  sleep 30
done
