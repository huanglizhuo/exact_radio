"""Check that a radio APK or AAB contains the restricted Android host."""
from pathlib import Path
import re
import sys
from zipfile import ZipFile


def verify(path):
    with ZipFile(path) as archive:
        names = archive.namelist()
        hosts = [name for name in names if re.fullmatch(r"(?:base/)?lib/[^/]+/libexactcanvas\.so", name)]
        dex = [name for name in names if re.fullmatch(r"(?:base/dex/)?classes\d*\.dex", name)]
        if not hosts or not dex:
            raise ValueError("Missing Android host library or DEX")
        for name in hosts:
            host = archive.read(name)
            if b"NotSupportedError: WebCrypto encryption is unavailable in this radio build" not in host:
                raise ValueError(f"{name}: missing restricted WebCrypto handler")
            for marker in (b"AES-GCM encryption failed", b"AES-GCM decryption failed"):
                if marker in host:
                    raise ValueError(f"{name}: contains the Exact AES-GCM implementation")
        for name in dex:
            bytecode = archive.read(name)
            for marker in (b"Ldev/exact/canvas/SecretEnvelope;", b"exact.secrets.v1", b"exact.presence."):
                if marker in bytecode:
                    raise ValueError(f"{name}: credential vault marker {marker!r}")
    print(f"Verified {path.name}: {len(hosts)} Android host libraries, {len(dex)} DEX files")


if __name__ == "__main__":
    try:
        verify(Path(sys.argv[1]))
    except ValueError as error:
        sys.exit(str(error))
