#!/bin/bash
# Builds build/ViolinHelper.app (ad-hoc signed, local use only).
set -euo pipefail
cd "$(dirname "$0")"
swift build -c release
APP=build/ViolinHelper.app
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS"
cp .build/release/ViolinHelper "$APP/Contents/MacOS/"
cp Resources/Info.plist "$APP/Contents/"
codesign --force --sign - "$APP"
echo "Built $APP"
