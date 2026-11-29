#!/usr/bin/env python3
"""Prepare the app's pinned mobile SDK without editing the shared Exact checkout."""
import hashlib
import os
import shutil
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
REVISION = "b7af379e0bdb660043052f79465df680f1cb1f98"
PATCH = ROOT / "scripts/patches/exact-mobile-no-app-aes.patch"
ANDROID = ROOT / "scripts/patches/android-radio"


def prepare():
    cache = ROOT / ".extern"
    cache.mkdir(exist_ok=True)
    patches = [PATCH, PATCH.with_name("mobile-app-names.patch"), PATCH.with_name("android-debug-default.patch")]
    names_module = PATCH.with_name("mobile-app-names.mjs")
    kotlin_files = [ANDROID / "Secrets.kt", ANDROID / "Presence.kt"]
    inputs = [*patches, names_module, *kotlin_files]
    digest = hashlib.sha256(b"\0".join(f.read_bytes() for f in inputs)).hexdigest()[:16]
    sdk = cache / f"exact-mobile-{REVISION[:10]}-{digest}"
    if sdk.is_dir():
        return sdk

    worktrees = subprocess.check_output(
        ["git", "-C", ROOT, "worktree", "list", "--porcelain"], text=True
    )
    main = Path(worktrees.splitlines()[0].removeprefix("worktree "))
    source = Path(os.environ.get("EXACT", main / ".extern/exact")).resolve()
    # Publish only a completely provisioned checkout, including on concurrent builds.
    with tempfile.TemporaryDirectory(dir=cache) as scratch:
        stage = Path(scratch) / "sdk"
        subprocess.run(["git", "init", "-q", stage], check=True)
        for args in (["fetch", "-q", "--depth=1", str(source), REVISION],
                     ["checkout", "-q", "--detach", "FETCH_HEAD"], ["apply", *map(str, patches)]):
            subprocess.run(["git", "-C", stage, *args], check=True)
        java = stage / "host/android/canvas/src/main/java/dev/exact/canvas"
        shutil.copyfile(names_module, stage / "scripts" / names_module.name)
        for source_file in kotlin_files:
            shutil.copyfile(source_file, java / source_file.name)
        subprocess.run(["bun", "install", "--frozen-lockfile"], cwd=stage,
                       stdout=sys.stderr, check=True)
        try:
            stage.rename(sdk)
        except OSError:
            if not sdk.is_dir():
                raise
    return sdk


if __name__ == "__main__":
    print(prepare())
