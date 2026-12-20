"""Download the Google Play-signed Universal APK for a version code already uploaded to Play.

Because this APK is signed with Google Play's App Signing Key (not the local upload key),
users who install it from GitHub Releases or the website can upgrade seamlessly to the
Google Play Store release without uninstalling or losing local data.
"""
import json
import os
import pathlib
import time
import urllib.error
import urllib.parse
import urllib.request

PACKAGE = "com.clothpath.airwave"
API_ROOT = f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{PACKAGE}/generatedApks"
token = os.environ["PLAY_ACCESS_TOKEN"]
code = os.environ.get("APP_BUILD_NUMBER") or os.environ["EXACT_BUILD_NUMBER"]
output = pathlib.Path(os.environ.get("APK_OUTPUT", "dist-store/RoamRadio.apk"))
max_attempts = int(os.environ.get("PLAY_APK_POLL_ATTEMPTS", "30"))
poll_interval = int(os.environ.get("PLAY_APK_POLL_SECONDS", "10"))


def api_get(url):
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=120) as response:
        return json.loads(response.read() or b"{}")


def find_universal_download_id():
    url = f"{API_ROOT}/{urllib.parse.quote(code, safe='')}"
    for attempt in range(1, max_attempts + 1):
        try:
            payload = api_get(url)
            for item in payload.get("generatedApks", []):
                universal = item.get("generatedUniversalApk") or {}
                download_id = universal.get("downloadId")
                if download_id:
                    return download_id
            print(f"Waiting for Google Play to generate universal APK for build {code} ({attempt}/{max_attempts})...", flush=True)
        except urllib.error.HTTPError as err:
            if err.code in (404, 429, 500, 502, 503, 504):
                print(f"Play API returned HTTP {err.code} for build {code} ({attempt}/{max_attempts}), retrying...", flush=True)
            else:
                detail = err.read().decode("utf-8", errors="replace")
                raise SystemExit(f"Play API error {err.code}: {detail}") from err
        if attempt < max_attempts:
            time.sleep(poll_interval)
    raise SystemExit(f"Timed out waiting for Google Play universal APK for build {code}.")


def download_apk(download_id):
    encoded_code = urllib.parse.quote(code, safe="")
    encoded_id = urllib.parse.quote(download_id, safe="")
    url = f"{API_ROOT}/{encoded_code}/downloads/{encoded_id}:download?alt=media"
    output.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=300) as response:
        data = response.read()
    if len(data) < 1024 or not data.startswith(b"PK\x03\x04"):
        raise SystemExit(f"Downloaded file ({len(data)} bytes) is not a valid APK archive.")
    output.write_bytes(data)
    print(f"Saved Google Play-signed Universal APK ({len(data):,} bytes) to {output}")


def main():
    download_id = find_universal_download_id()
    download_apk(download_id)


if __name__ == "__main__":
    main()
