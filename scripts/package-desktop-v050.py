"""Build the v0.5.0 portable bundles from a tested renderer and upstream Electron."""
import hashlib
import json
import os
from pathlib import Path
import plistlib
import shutil
import stat
import struct
import subprocess
import sys
import tempfile
import zipfile

APP = Path(sys.argv[1]).resolve()
OUT = Path(sys.argv[2]).resolve()
VERSION = "0.5.0"
ELECTRON = "39.8.10"
UPSTREAM = f"https://github.com/electron/electron/releases/download/v{ELECTRON}"
PLATFORMS = ("darwin-arm64", "darwin-x64", "win32-x64")
FILENAMES = dict(zip(PLATFORMS, (
    "JSONL-Studio-0.5.0-macOS-arm64.zip",
    "JSONL-Studio-0.5.0-macOS-x64.zip",
    "JSONL-Studio-0.5.0-Windows-x64.zip",
)))
MANIFEST = {
    "name": "jsonl-studio", "productName": "JSONL Studio", "version": VERSION,
    "main": "electron/main.cjs", "private": True,
}
PAYLOAD = sorted(p for folder in ("electron", "dist") for p in (APP / folder).rglob("*") if p.is_file())
README_MAC = """JSONL Studio v0.5.0
解压后打开 JSONL Studio.app。此包仅临时签名，没有 Apple 公证，未验证真机启动。
若系统拦截，请保留安全设置。可从 GitHub 源码运行。
"""
README_WIN = """JSONL Studio v0.5.0
完整解压 ZIP 后运行 JSONL Studio.exe。此包未签名，未验证真机启动。
若系统拦截，请保留安全设置。可从 GitHub 源码运行。
"""

def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)

def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def download(name, folder):
    path = folder / name
    run("curl", "-fLSs", "--retry", "3", "--connect-timeout", "15", "--max-time", "180",
        f"{UPSTREAM}/{name}", "-o", str(path))
    return path

def unpack(source, stage):
    stage.mkdir()
    run("unzip", "-q", str(source), "-d", str(stage))

def install_payload(resources):
    (resources / "default_app.asar").unlink()
    payload = resources / "app"
    payload.mkdir()
    (payload / "package.json").write_text(json.dumps(MANIFEST), encoding="utf-8")
    for file in PAYLOAD:
        dst = payload / file.relative_to(APP)
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(file, dst)

def check_zip(output, app_prefix, platform):
    with zipfile.ZipFile(output) as z:
        assert z.testzip() is None
        assert json.loads(z.read(app_prefix + "package.json")) == MANIFEST
        for file in PAYLOAD:
            assert z.read(app_prefix + file.relative_to(APP).as_posix()) == file.read_bytes()
        if platform == "win32-x64":
            exe = z.read("JSONL Studio/JSONL Studio.exe")
            offset = struct.unpack_from("<I", exe, 60)[0]
            assert exe[:2] == b"MZ" and exe[offset:offset+4] == b"PE\0\0"
            assert struct.unpack_from("<H", exe, offset+4)[0] == 0x8664
        else:
            name = "JSONL Studio.app/Contents/MacOS/Electron"
            cpu = {"darwin-arm64": 0x100000c, "darwin-x64": 0x1000007}[platform]
            assert struct.unpack("<II", z.read(name)[:8]) == (0xfeedfacf, cpu)
            assert z.getinfo(name).external_attr >> 16 & stat.S_IXUSR
            assert any(stat.S_ISLNK(f.external_attr >> 16) for f in z.infolist())

def assemble(source, platform, temp):
    stage = temp / platform
    output = OUT / FILENAMES[platform]
    if platform == "win32-x64":
        win = stage / "JSONL Studio"
        win.parent.mkdir()
        unpack(source, win)
        (win / "electron.exe").rename(win / "JSONL Studio.exe")
        install_payload(win / "resources")
        shutil.copyfile(APP / "LICENSE", win / "LICENSE.jsonl-studio.txt")
        (win / "README.txt").write_text(README_WIN, encoding="utf-8-sig")
        run("zip", "-q", "-1", "-r", str(output), win.name, cwd=stage)
        app_prefix = "JSONL Studio/resources/app/"
    else:
        unpack(source, stage)
        app = stage / "JSONL Studio.app"
        (stage / "Electron.app").rename(app)
        c = app / "Contents"
        info = c / "Info.plist"
        plist = plistlib.loads(info.read_bytes())
        plist.update(CFBundleIdentifier="org.jsonlstudio.reader", CFBundleName="JSONL Studio",
                     CFBundleDisplayName="JSONL Studio", CFBundleVersion=VERSION,
                     CFBundleShortVersionString=VERSION)
        info.write_bytes(plistlib.dumps(plist))
        install_payload(c / "Resources")
        run("codesign", "--force", "--deep", "--sign", "-", str(app))
        run("codesign", "--verify", "--deep", "--strict", str(app))
        shutil.copyfile(APP / "LICENSE", stage / "LICENSE.jsonl-studio.txt")
        (stage / "README.txt").write_text(README_MAC, encoding="utf-8")
        run("zip", "-q", "-1", "-y", "-r", str(output), *sorted(x.name for x in stage.iterdir()), cwd=stage)
        app_prefix = "JSONL Studio.app/Contents/Resources/app/"
    check_zip(output, app_prefix, platform)
    return output

def main():
    assert json.loads((APP / "package.json").read_text())["version"] == VERSION
    assert json.loads((APP / "package-lock.json").read_text())["packages"]["node_modules/electron"]["version"] == ELECTRON
    assert (APP / "dist/index.html").exists() and (APP / "electron/folder.cjs").exists()
    OUT.mkdir(parents=True, exist_ok=False)
    with tempfile.TemporaryDirectory() as temp:
        temp = Path(temp)
        checksums = dict((name.lstrip("*"), digest) for digest, name in
                         map(str.split, download("SHASUMS256.txt", temp).read_text().splitlines()))
        files=[]
        for platform in PLATFORMS:
            name=f"electron-v{ELECTRON}-{platform}.zip"
            source=download(name,temp)
            assert sha256(source)==checksums[name], f"Electron checksum mismatch: {name}"
            files.append(assemble(source,platform,temp))
            source.unlink()
        (OUT/"SHA256SUMS.txt").write_text("".join(f"{sha256(f)}  {f.name}\n" for f in files), encoding="ascii")

if __name__ == "__main__":
    main()
