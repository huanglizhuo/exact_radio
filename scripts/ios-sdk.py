#!/usr/bin/env python3
"""Prepare the app's pinned iOS SDK without editing the shared Exact checkout."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
REVISION = "b7af379e0bdb660043052f79465df680f1cb1f98"
PATCH = ROOT / "scripts/patches/exact-ios-no-aes.patch"


def prepare():
    cache = ROOT / ".extern"
    cache.mkdir(exist_ok=True)
    digest = hashlib.sha256(PATCH.read_bytes()).hexdigest()[:16]
    sdk = cache / f"exact-ios-{REVISION[:10]}-{digest}"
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
                     ["checkout", "-q", "--detach", "FETCH_HEAD"], ["apply", str(PATCH)]):
            subprocess.run(["git", "-C", stage, *args], check=True)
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
