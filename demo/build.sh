#!/usr/bin/env bash
# Builds all three apps for web and puts them, with the page around them, in docs/.
# docs/ is committed, so any static host can serve it without a build step.
set -euo pipefail
cd "$(dirname "$0")/.."
(cd stroll-flutter && flutter build web --release --no-web-resources-cdn --no-wasm-dry-run)
(cd stroll-expo && npx expo export -p web --output-dir dist)
rm -rf docs/flutter docs/expo && mkdir -p docs/flutter/canvaskit/chromium docs/expo/fonts
F=stroll-flutter/build/web; O=docs/flutter
cp $F/main.dart.js $F/flutter_bootstrap.js $F/flutter.js $F/version.json $O/ 2>/dev/null || true
cp $F/canvaskit/canvaskit.{js,wasm} $O/canvaskit/; cp $F/canvaskit/chromium/canvaskit.{js,wasm} $O/canvaskit/chromium/
cp -r $F/assets $O/
sed -E 's#<base href="[^"]*">#<base href="./">#; /manifest.json|apple-touch-icon|rel="icon"/d' $F/index.html > $O/index.html
# Expo writes absolute asset urls; make them relative so the folder works anywhere.
E=stroll-expo/dist; O=docs/expo
find $E/assets -name '*.ttf' -exec cp {} $O/fonts/ \;
sed -E 's#/expo/assets/[^"]*/([^/"]+\.ttf)#./fonts/\1#g' $E/_expo/static/js/web/index-*.js > $O/app.js
sed -E 's#/expo/_expo/static/js/web/index-[a-z0-9]+\.js#./app.js#; /favicon/d' $E/index.html > $O/index.html
# Blood's page is ready as it is. Its runtime comes from blood-native, so its licence goes along.
(cd stroll-blood && node tool/web.mjs ../docs/blood)
cp stroll-blood/node_modules/blood-native/LICENSE docs/blood/LICENSE
cp demo/index.html docs/index.html; touch docs/.nojekyll
du -sh docs
