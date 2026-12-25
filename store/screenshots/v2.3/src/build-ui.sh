#!/usr/bin/env bash
# Exports the real app as a web page in a temporary folder (mobile/ is not touched). Usage: build-ui.sh [work dir]
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; repo="$(cd "$here/../../../.." && pwd)"
work="${1:-/tmp/oq-shots}/app"
rm -rf "$work"; mkdir -p "$work/stubs"
cd "$repo/mobile"
cp -a src assets app.config.ts package.json tsconfig.json locales plugins "$work/"
cp -al node_modules "$work/node_modules" 2>/dev/null || cp -a node_modules "$work/node_modules"
[ -d "$repo/store/brand" ] && mkdir -p "$work/../store" && cp -a "$repo/store/brand" "$work/../store/"
cp "$here"/harness/{noop,firebase,a11y}.js "$work/stubs/"; cp "$here/harness/metro.config.js" "$work/"
cd "$work" && CI=1 EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 npx expo export --platform web --output-dir dist
