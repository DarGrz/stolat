#!/bin/bash
# Builds "StoLatCi.pl Admin.app" into ./build (needs only the Xcode Command Line Tools).
# Install: drag the app from ./build to Applications.
set -euo pipefail
cd "$(dirname "$0")"
APP="build/StoLatCi.pl Admin.app"
rm -rf build && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" build/tmp

swiftc -O -o "$APP/Contents/MacOS/StoLatAdmin" StoLatAdmin.swift
swiftc -O -o build/tmp/make-icon make-icon.swift
build/tmp/make-icon ../../src/app/icon.svg build/tmp/AppIcon.iconset
iconutil -c icns -o "$APP/Contents/Resources/AppIcon.icns" build/tmp/AppIcon.iconset

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>StoLatCi.pl Admin</string>
  <key>CFBundleDisplayName</key><string>StoLatCi.pl Admin</string>
  <key>CFBundleIdentifier</key><string>pl.stolatci.admin</string>
  <key>CFBundleExecutable</key><string>StoLatAdmin</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>$(date +%Y%m%d%H%M)</string>
  <key>CFBundleDevelopmentRegion</key><string>pl</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.business</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST

rm -rf build/tmp
# Ad-hoc signature: enough to run on this Mac and to post notifications.
codesign --force --deep --sign - "$APP"
echo "Gotowe: $PWD/$APP"
