#!/usr/bin/env python3
"""Check the export flag and the linked cipher code of Roam Radio's signed archive."""
from pathlib import Path
import plistlib
import re
import subprocess
import sys
import tempfile

# ring's Rust and assembly symbols from the original IPA, plus alternate TLS ciphers.
CIPHER = re.compile(rb"aes_gcm|gcm_ghash|aes_hw_(?:set_encrypt_key|ctr32)|chacha20_poly1305|EVP_aes_", re.I)
MACHO = {bytes.fromhex(h) for h in ("cffaedfe", "feedfacf", "cafebabe", "cafebabf")}


def uuids(binary):
    output = subprocess.check_output(["xcrun", "dwarfdump", "--uuid", binary])
    ids = set(re.findall(rb"UUID: ([0-9A-Fa-f-]{36})", output))
    if not ids:
        raise ValueError(f"Missing UUID for {binary.name}")
    return ids


def verify(ipa):
    symbols = {}
    for folder in (ipa.with_suffix(".dSYM"), ipa.with_suffix(".dSYMs")):
        for dwarf in folder.glob("**/DWARF/*"):
            for uid in uuids(dwarf):
                symbols[uid] = dwarf
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["ditto", "-x", "-k", ipa, tmp], check=True)
        app, = (Path(tmp) / "Payload").glob("*.app")
        subprocess.run(["codesign", "--verify", "--deep", "--strict", app], check=True)
        info = plistlib.loads((app / "Info.plist").read_bytes())
        if info["CFBundleIdentifier"] != "com.clothpath.airwave":
            raise ValueError("Unexpected app identifier")
        main = app / info["CFBundleExecutable"]
        checked = set()
        for binary in app.rglob("*"):
            if not binary.is_file():
                continue
            with binary.open("rb") as source:
                if source.read(4) not in MACHO:
                    continue
            for uid in uuids(binary):
                dwarf = symbols[uid]
                linked = subprocess.check_output(["xcrun", "nm", "-an", dwarf])
                if not linked.strip() or CIPHER.search(linked):
                    raise ValueError(f"Missing symbols or linked cipher in {binary.name}")
            checked.add(binary)
        if main not in checked:
            raise ValueError("The app executable was not checked")
        if info.get("ITSAppUsesNonExemptEncryption") is not False:
            raise ValueError("Missing or incorrect export declaration")
        print(f"Build {info['CFBundleVersion']}: checked {len(checked)} Mach-O binaries and matching dSYMs")


if __name__ == "__main__":
    verify(Path(sys.argv[1]).resolve())
