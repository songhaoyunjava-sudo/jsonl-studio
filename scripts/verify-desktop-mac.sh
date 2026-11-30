#!/usr/bin/env bash
set -euo pipefail
dmg=$1
arch=$2
mount_dir=$(mktemp -d)
mount_dir=$(cd "$mount_dir" && pwd -P)
attached=0
cleanup() {
  if [ "$attached" = 1 ]; then hdiutil detach "$mount_dir" -quiet; fi
  rmdir "$mount_dir"
}
trap cleanup EXIT
hdiutil verify "$dmg"
hdiutil attach "$dmg" -readonly -nobrowse -mountpoint "$mount_dir"
attached=1
test "$(readlink "$mount_dir/Applications")" = /Applications
app="$mount_dir/JSONL Studio.app"
contents="$app/Contents"
plist="$contents/Info.plist"
field() { /usr/libexec/PlistBuddy -c "Print :$1" "$plist"; }
test "$(field CFBundleIdentifier)" = org.jsonlstudio.reader
test "$(field CFBundleShortVersionString)" = "$(node -p 'require("./package.json").version')"
icon=$(field CFBundleIconFile)
test -s "$contents/Resources/${icon%.icns}.icns"
test "$(lipo -archs "$contents/MacOS/$(field CFBundleExecutable)")" = "$arch"
codesign --verify --deep --strict --verbose=1 "$app"
cmp dist/brand/jsonl-studio.png "$contents/Resources/app/dist/brand/jsonl-studio.png"
