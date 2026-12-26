#!/usr/bin/env bash
# Puts the browser versions of the lab apps in docs/lab/. Build them first (each app's README says how).
# The report beside them is made by lab/engine/run.mjs.
set -euo pipefail
cd "$(dirname "$0")/.."
O=docs/lab
rm -rf $O/flutter $O/expo $O/blood && mkdir -p $O/flutter
cp -r lab/flutter/build/web/. $O/flutter/
# Only the two drawing engines a release build asks for.
find $O/flutter/canvaskit -mindepth 1 -maxdepth 1 ! -name canvaskit.js ! -name canvaskit.wasm ! -name chromium -exec rm -r {} +
find $O/flutter -name '*.symbols' -delete
rm -f $O/flutter/.last_build_id $O/flutter/flutter.js.map
cp -r lab/expo/dist-web $O/expo
cp -r lab/blood/dist-web $O/blood
cp lab/blood/node_modules/blood-native/LICENSE $O/blood/LICENSE
du -sh $O/*
