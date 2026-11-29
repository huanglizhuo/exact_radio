#!/usr/bin/env python3
"""Check the export flag and the linked cipher code of Roam Radio's signed archive."""
from pathlib import Path
import plistlib
import subprocess
import sys
import tempfile

from apple_ciphers import verify_machos


def verify(ipa):
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["ditto", "-x", "-k", ipa, tmp], check=True)
        app, = (Path(tmp) / "Payload").glob("*.app")
        subprocess.run(["codesign", "--verify", "--deep", "--strict", app], check=True)
        info = plistlib.loads((app / "Info.plist").read_bytes())
        if info["CFBundleIdentifier"] != "com.clothpath.airwave":
            raise ValueError("Unexpected app identifier")
        main = app / info["CFBundleExecutable"]
        checked = verify_machos(app, main, [ipa.with_suffix(".dSYM"), ipa.with_suffix(".dSYMs")])
        if info.get("ITSAppUsesNonExemptEncryption") is not False:
            raise ValueError("Missing or incorrect export declaration")
        print(f"Build {info['CFBundleVersion']}: checked {len(checked)} Mach-O binaries and matching dSYMs")


if __name__ == "__main__":
    verify(Path(sys.argv[1]).resolve())
