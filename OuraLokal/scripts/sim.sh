#!/bin/bash

set -eo pipefail
cd "$(dirname "$0")/../ring_reader"

BUNDLE=com.example.ringreader
UDID="${1:-}"
if [ -z "$UDID" ]; then
  UDID=$(xcrun simctl list devices available 2>/dev/null | grep -E "iPhone (17|16|15).*Pro" | head -1 | grep -oE "[0-9A-F-]{36}")
  [ -z "$UDID" ] && UDID=$(xcrun simctl list devices available 2>/dev/null | grep -E "^\s+iPhone" | head -1 | grep -oE "[0-9A-F-]{36}")
fi
[ -z "$UDID" ] && { echo "No iOS simulator found. Create one in Xcode."; exit 1; }
echo "▶  Using simulator $UDID"

echo "▶  npm run build + cap sync …"
npm run build > /tmp/ring_build.log 2>&1
npx cap sync ios > /tmp/ring_capsync.log 2>&1

echo "▶  xcodebuild …"
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator \
  -destination "id=$UDID" -derivedDataPath build-sim build > /tmp/ring_xcodebuild.log 2>&1 && echo "   BUILD ok" \
  || { echo "❌ BUILD FAILED — /tmp/ring_xcodebuild.log"; grep -E "error:" /tmp/ring_xcodebuild.log | head -8; exit 1; }

xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b >/dev/null 2>&1
xcrun simctl terminate "$UDID" "$BUNDLE" 2>/dev/null || true
xcrun simctl install "$UDID" build-sim/Build/Products/Debug-iphonesimulator/App.app && echo "   INSTALL ok"
xcrun simctl launch "$UDID" "$BUNDLE" >/dev/null && echo "   LAUNCH ok"
open -a Simulator
echo
echo "✅ App is running in the simulator. Container:"
xcrun simctl get_app_container "$UDID" "$BUNDLE" data
