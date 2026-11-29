"""Build a sandboxed Mac App Store installer with the runner's local identities."""
import hashlib
import json
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import tempfile

from apple_ciphers import verify_machos

APP = Path(__file__).resolve().parents[1] / "airwave"
STORE = APP / "target/store"
PROFILE = Path.home() / "Library/Application Support/clothpath/airwave-release/mac-appstore.provisionprofile"


def output(*args):
    return subprocess.check_output(args, text=True).strip()


def main():
    source = APP.parent / ".extern" / "mac-store-source"
    STORE.mkdir(parents=True, exist_ok=True)
    source.mkdir(parents=True, exist_ok=True)
    subprocess.run(["rsync", "-a", "--delete", "--exclude=.exact", "--exclude=target",
                    "--exclude=node_modules", f"{APP}/", f"{source}/"], check=True)
    manifest = source / "app.json"
    config = json.loads(manifest.read_text())
    config["deploy"]["store"]["macos"] = "0"
    manifest.write_text(json.dumps(config, ensure_ascii=False, indent=2))
    result = subprocess.check_output(["bun", "exact.mjs", "mac", "--distribution", "--unsigned", "--json"],
                                     cwd=source, text=True)
    built = json.loads(result.strip().splitlines()[-1])
    if not built.get("requiresResigning") or built.get("trust") != "production":
        raise ValueError("Expected an unsigned production build")
    profile = plistlib.loads(subprocess.check_output(["security", "cms", "-D", "-i", PROFILE]))
    team = profile["TeamIdentifier"][0]
    identifier = config["id"]
    app_id = profile["Entitlements"]["com.apple.application-identifier"]
    if app_id != f"{team}.{identifier}":
        raise ValueError("Provisioning profile is for another app")
    identities = output("security", "find-identity", "-v")
    signing = next(hashlib.sha1(cert).hexdigest().upper() for cert in profile["DeveloperCertificates"]
                   if hashlib.sha1(cert).hexdigest().upper() in identities)
    installer = next(line.split()[1] for line in identities.splitlines()
                     if '"3rd Party Mac Developer Installer:' in line and f"({team})" in line)
    with tempfile.TemporaryDirectory(dir=STORE) as work:
        app = Path(work) / Path(built["path"]).name
        subprocess.run(["ditto", built["path"], app], check=True)
        contents = app / "Contents"
        shutil.copyfile(PROFILE, contents / "embedded.provisionprofile")
        plist = contents / "Info.plist"
        info = plistlib.loads(plist.read_bytes())
        sdk = output("xcrun", "--sdk", "macosx", "--show-sdk-version")
        sdk_build = output("xcrun", "--sdk", "macosx", "--show-sdk-build-version")
        xcode, build = output("xcodebuild", "-version").splitlines()
        parts = xcode.split()[-1].split(".") + ["0", "0"]
        executable = info["CFBundleExecutable"]
        standalone = Path(built["path"]).parent / "standalone"
        verify_machos(app, contents / "MacOS" / executable,
                      [standalone / (executable + ".dSYM"), standalone / (executable + ".dSYMs")])
        info.update(ITSAppUsesNonExemptEncryption=False, LSApplicationCategoryType="public.app-category.music", CFBundleSupportedPlatforms=["MacOSX"],
                    DTPlatformName="macosx", DTPlatformVersion=sdk, DTSDKName="macosx" + sdk,
                    DTPlatformBuild=sdk_build, DTSDKBuild=sdk_build, DTXcode="".join(parts[:3]),
                    DTXcodeBuild=build.split()[-1], BuildMachineOSBuild=output("sw_vers", "-buildVersion"))
        plist.write_bytes(plistlib.dumps(info))
        ent = Path(work) / "entitlements.plist"
        ent.write_bytes(plistlib.dumps({"com.apple.security.app-sandbox": True,
                                       "com.apple.security.network.client": True,
                                       "com.apple.application-identifier": app_id,
                                       "com.apple.developer.team-identifier": team}))
        sign = ["codesign", "--force", "--options", "runtime", "--timestamp", "--sign", signing]
        for library in (contents / "MacOS").glob("*.dylib"):
            subprocess.run([*sign, library], check=True)
        subprocess.run([*sign, "--entitlements", ent, app], check=True)
        subprocess.run(["chmod", "-R", "a+rX", app], check=True)
        subprocess.run(["codesign", "--verify", "--strict", "--deep", app], check=True)
        pkg = Path(work) / "RoamRadio.pkg"
        subprocess.run(["productbuild", "--component", app, "/Applications", "--sign", installer, pkg], check=True)
        subprocess.run(["pkgutil", "--check-signature", pkg], check=True)
        os.replace(pkg, STORE / pkg.name)


if __name__ == "__main__":
    main()
