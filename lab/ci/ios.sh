#!/usr/bin/env bash
# lab/ci/ios.sh <app folder>: build for the simulator in release mode, open it, take pictures.
set -uo pipefail
app=$1; mkdir -p "$OUT"; log="$OUT/build.log"
xcodebuild -version | tee "$OUT/versions.txt"; sw_vers >> "$OUT/versions.txt"; xcrun simctl list runtimes >> "$OUT/versions.txt"
start=$(date +%s)
cd "$app" || exit 1
case $app in
  *flutter) flutter --version >> "$OUT/versions.txt"; flutter build ios --simulator --debug >> "$log" 2>&1; built=$(ls -d build/ios/iphonesimulator/*.app) ;;
  *) npm ci >> "$log" 2>&1 && npx expo run:ios --configuration Release --device generic --output build >> "$log" 2>&1; built=$(ls -d build/*.app) ;;
esac
code=$?
echo "{\"app\":\"$app\",\"build_s\":$(($(date +%s) - start)),\"size_kb\":$(du -sk "$built" 2>/dev/null | cut -f1 || echo 0)}" > "$OUT/build.json"
[ -d "$built" ] || { echo "no app was built ($code)"; tail -150 "$log"; exit 1; }
id=$(plutil -extract CFBundleIdentifier raw "$built/Info.plist")
runtime=$(xcrun simctl list runtimes -j | python3 -c 'import json,sys; r=[x for x in json.load(sys.stdin)["runtimes"] if x["isAvailable"] and x.get("platform")=="iOS"]; print(sorted(r,key=lambda x:[int(n) for n in x["version"].split(".")])[-1]["identifier"])')
kind=$(xcrun simctl list runtimes -j | python3 -c 'import json,sys; r=[x for x in json.load(sys.stdin)["runtimes"] if x["identifier"]=="'"$runtime"'"][0]; n=[d["name"] for d in r["supportedDeviceTypes"] if d["name"].startswith("iPhone") and d["name"].endswith("Pro")]; print(max((x for x in n if x.split()[1].isdigit()), key=lambda x: int(x.split()[1])))')
echo "$runtime on $kind" | tee -a "$OUT/versions.txt"
phone=$(xcrun simctl create lab "$kind" "$runtime"); xcrun simctl bootstatus "$phone" -b > /dev/null
xcrun simctl install "$phone" "$built"
xcrun simctl launch "$phone" "$id"
for n in 2 10; do sleep "$n"; xcrun simctl io "$phone" screenshot "$OUT/after-$n.png"; done
xcrun simctl spawn "$phone" log show --last 1m --style compact --predicate "processImagePath CONTAINS \"$(basename "$built" .app)\" AND messageType >= 16" 2>/dev/null | tail -60 > "$OUT/errors.txt"
ps -axo rss,command | grep -F "$(basename "$built")" | grep -v grep | tee "$OUT/memory.txt"
