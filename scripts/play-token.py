"""Exchange a Google service account JSON key for a short-lived Play Publisher OAuth2 access token.

Signs the RS256 JWT locally via OpenSSL against oauth2.googleapis.com/token, avoiding any
dependency on the IAM Service Account Credentials API (iamcredentials.googleapis.com).
"""
import base64
import json
import os
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request

SCOPE = "https://www.googleapis.com/auth/androidpublisher"


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def main():
    creds = json.loads(os.environ["PLAY_SERVICE_ACCOUNT_JSON"])
    client_email = creds["client_email"]
    private_key = creds["private_key"]
    token_uri = creds.get("token_uri", "https://oauth2.googleapis.com/token")

    now = int(time.time())
    header = b64url(json.dumps({"alg": "RS256", "typ": "JWT"}, separators=(",", ":")).encode())
    claims = b64url(json.dumps({
        "iss": client_email,
        "scope": SCOPE,
        "aud": token_uri,
        "iat": now,
        "exp": now + 3600,
    }, separators=(",", ":")).encode())
    signing_input = f"{header}.{claims}".encode("ascii")

    key_path = None
    try:
        with tempfile.NamedTemporaryFile("w", delete=False, suffix=".pem") as key_file:
            os.chmod(key_file.name, 0o600)
            key_file.write(private_key)
            key_path = key_file.name
        signature = subprocess.check_output(
            ["/usr/bin/openssl", "dgst", "-sha256", "-sign", key_path],
            input=signing_input,
        )
    finally:
        if key_path and os.path.exists(key_path):
            os.unlink(key_path)

    assertion = f"{header}.{claims}.{b64url(signature)}"
    body = urllib.parse.urlencode({
        "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
        "assertion": assertion,
    }).encode("ascii")
    req = urllib.request.Request(
        token_uri,
        data=body,
        method="POST",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    with urllib.request.urlopen(req, timeout=60) as response:
        payload = json.loads(response.read())

    token = payload["access_token"]
    print(f"::add-mask::{token}", flush=True)
    github_output = os.environ.get("GITHUB_OUTPUT")
    if github_output:
        with open(github_output, "a", encoding="utf-8") as out:
            out.write(f"access_token={token}\n")
    else:
        print("Acquired OAuth2 access token successfully.")


if __name__ == "__main__":
    main()
