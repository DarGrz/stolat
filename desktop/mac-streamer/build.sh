#!/bin/bash
# Builds "Koncert Streamer.app" into ./build with the streamer (workers/concert-streamer) inside.
# Needs the Xcode Command Line Tools and Node; running it needs Node and FFmpeg (brew install node ffmpeg).
# Install: drag the app from ./build to Applications.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd ../.. && pwd)"
APP="build/Koncert Streamer.app"
rm -rf build && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/streamer" build/tmp

swiftc -O -o "$APP/Contents/MacOS/KoncertStreamer" KoncertStreamer.swift
swiftc -O -o build/tmp/make-icon ../mac-admin/make-icon.swift
build/tmp/make-icon icon.svg build/tmp/AppIcon.iconset
iconutil -c icns -o "$APP/Contents/Resources/AppIcon.icns" build/tmp/AppIcon.iconset

S="$APP/Contents/Resources/streamer"
cp "$ROOT/workers/concert-streamer/"{streamer.mjs,overlays.mjs,package.json} "$S/"
[ -f "$ROOT/workers/concert-streamer/package-lock.json" ] && cp "$ROOT/workers/concert-streamer/package-lock.json" "$S/"
(cd "$S" && npm install --omit=dev --no-audit --no-fund --silent)

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Koncert Streamer</string>
  <key>CFBundleDisplayName</key><string>Koncert Streamer</string>
  <key>CFBundleIdentifier</key><string>pl.stolatci.koncert-streamer</string>
  <key>CFBundleExecutable</key><string>KoncertStreamer</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>$(date +%Y%m%d%H%M)</string>
  <key>CFBundleDevelopmentRegion</key><string>pl</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>KoncertProjectEnv</key><string>$ROOT/.env.local</string>
</dict>
</plist>
PLIST

rm -rf build/tmp
codesign --force --deep --sign - "$APP"
echo "Gotowe: $PWD/$APP"
