#!/usr/bin/env bash
# Builds both apps for web and lays them side by side in demo/site.
set -euo pipefail
cd "$(dirname "$0")/.."
(cd stroll-flutter && flutter build web --release --no-web-resources-cdn --no-wasm-dry-run)
(cd stroll-expo && npx expo export -p web --output-dir dist)
rm -rf demo/site && mkdir -p demo/site/flutter/canvaskit/chromium demo/site/expo/fonts
F=stroll-flutter/build/web; O=demo/site/flutter
cp $F/main.dart.js $F/flutter_bootstrap.js $F/flutter.js $F/version.json $O/ 2>/dev/null || true
cp $F/canvaskit/canvaskit.{js,wasm} $O/canvaskit/; cp $F/canvaskit/chromium/canvaskit.{js,wasm} $O/canvaskit/chromium/
cp -r $F/assets $O/; rm -f $O/assets/NOTICES
sed -E 's#<base href="[^"]*">#<base href="./">#; /manifest.json|apple-touch-icon|rel="icon"/d' $F/index.html > $O/index.html
# Expo writes absolute asset urls; make them relative so the folder works anywhere.
E=stroll-expo/dist; O=demo/site/expo
find $E/assets -name '*.ttf' -exec cp {} $O/fonts/ \;
sed -E 's#/expo/assets/[^"]*/([^/"]+\.ttf)#./fonts/\1#g' $E/_expo/static/js/web/index-*.js > $O/app.js
sed -E 's#/expo/_expo/static/js/web/index-[a-z0-9]+\.js#./app.js#; /favicon/d' $E/index.html > $O/index.html
cp demo/index.html demo/site/index.html
du -sh demo/site
