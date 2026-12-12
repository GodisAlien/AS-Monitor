#!/bin/bash
set -euo pipefail
project=$(cd "$(dirname "$0")" && pwd -P)
repo=$(cd "$project/../.." && pwd -P)
output="$repo/build"
mkdir -p "$output"
stage=$(mktemp -d "$output/.release.XXXXXX")
trap 'rm -rf "$stage"' EXIT
if [[ -z ${DEVELOPER_DIR:-} && -d /Applications/Xcode.app/Contents/Developer ]]; then
    export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
fi
xcrun xcodebuild -project "$project/AS Monitor.xcodeproj" -scheme 'AS Monitor (macOS)' \
    -configuration Release -destination 'generic/platform=macOS' -derivedDataPath "$stage/derived" \
    CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- build
name=AS-Monitor-v1.1-macOS.zip
app='AS Monitor.app'
(cd "$stage/derived/Build/Products/Release" && /usr/bin/zip -qXr "$stage/$name" "$app/")
/usr/bin/python3 -B "$project/audit_release.py" "$stage/$name" "$repo" "$stage"
mkdir "$stage/verified"
/usr/bin/unzip -q "$stage/$name" -d "$stage/verified"
bundle="$stage/verified/$app"
extension="$bundle/Contents/PlugIns/AS Monitor Extension.appex"
for executable in "$bundle/Contents/MacOS/AS Monitor" "$extension/Contents/MacOS/AS Monitor Extension"; do
    xcrun nm -arch all -ap "$executable" > "$stage/symbols"
    if grep -Eq ' - [[:xdigit:]]+ [[:xdigit:]]+[[:space:]]+(OSO|SO)[[:space:]]' "$stage/symbols"; then
        echo 'Debug source or object references remain in the executable.' >&2
        exit 1
    fi
done
/usr/bin/codesign --verify --strict --all-architectures "$extension"
/usr/bin/codesign --verify --deep --strict --all-architectures "$bundle"
/usr/bin/shasum -a 256 "$stage/$name"
mv -f "$stage/$name" "$output/$name"
echo "Verified release: $output/$name"
