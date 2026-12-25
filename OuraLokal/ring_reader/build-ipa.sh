#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
python3 ../scripts/model_assets.py --group runtime
npm run build
python3 ../scripts/run_tests.py --suite all
npx cap sync ios
build_dir="${RING_BUILD_DIR:-$(mktemp -d -t ring-reader-device)}"
output_dir="${IPA_OUT_DIR:-$PWD/output}"
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath "$build_dir" \
  CODE_SIGNING_ALLOWED=NO build
python3 ../scripts/package_ipa.py "$build_dir/Build/Products/Release-iphoneos/App.app" "$output_dir/ring_reader.ipa"
