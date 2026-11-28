"""Promote a version code already tested on the internal Google Play track."""
import json
import os
import urllib.request

root = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.clothpath.airwave/edits"
token = os.environ["PLAY_ACCESS_TOKEN"]
code = os.environ["EXACT_BUILD_NUMBER"]


def request(method, url, payload=None):
    body = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(url, data=body, method=method, headers={
        "Authorization": f"Bearer {token}", "Content-Type": "application/json",
    })
    with urllib.request.urlopen(req, timeout=120) as response:
        return json.loads(response.read() or b"{}")


edit = root + "/" + request("POST", root, {})["id"]
internal = request("GET", edit + "/tracks/internal")
tested = next((r for r in internal.get("releases", [])
               if r["status"] == "completed" and code in r["versionCodes"]), None)
if tested is None:
    raise SystemExit(f"Build {code} is not on the completed internal track.")
production = request("GET", edit + "/tracks/production")
if any(r["status"] in ("inProgress", "halted", "draft") for r in production.get("releases", [])):
    raise SystemExit("An existing production rollout needs attention in Play Console.")
release = {"versionCodes": [code], "status": "completed"}
if "releaseNotes" in tested:
    release["releaseNotes"] = tested["releaseNotes"]
request("PUT", edit + "/tracks/production", {"track": "production", "releases": [release]})
request("POST", edit + ":commit", {})
print(f"Committed production release for build {code}.")
