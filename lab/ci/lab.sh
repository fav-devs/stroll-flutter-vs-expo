#!/usr/bin/env bash
# lab/ci/lab.sh <flutter|expo|blood|swift> [groups] [more rounds]: build one lab app, run every test in the
# iOS simulator with the collector beside it, leave results and pictures in $OUT.
set -uo pipefail
app=$1; only=${2:-}; root=$PWD; mkdir -p "$OUT"; log="$OUT/build.log"
xcodebuild -version > "$OUT/versions.txt"; sw_vers >> "$OUT/versions.txt"
start=$(date +%s); cd "lab/$app" || exit 1
case $app in
  flutter) flutter --version >> "$OUT/versions.txt"; flutter build ios --simulator --debug >> "$log" 2>&1; built=$(ls -d build/ios/iphonesimulator/*.app 2>/dev/null) ;;
  swift) brew list xcodegen >/dev/null 2>&1 || brew install -q xcodegen >> "$log" 2>&1; xcodegen >> "$log" 2>&1
    xcodebuild -project LabSwift.xcodeproj -scheme LabSwift -configuration Release -sdk iphonesimulator -arch arm64 -derivedDataPath build CODE_SIGN_IDENTITY=- build >> "$log" 2>&1; built=$(ls -d build/Build/Products/Release-iphonesimulator/*.app 2>/dev/null) ;;
  *) npm ci >> "$log" 2>&1 && { [ -z "${SWAP:-}" ] || npm install --no-save $SWAP >> "$log" 2>&1; } && npx expo run:ios --configuration Release --device generic --output build >> "$log" 2>&1; built=$(ls -d build/*.app 2>/dev/null) ;;
esac
took=$(($(date +%s) - start)); [ -n "$built" ] && built="$PWD/$built"; cd "$root"
grep -E "error:|\.swift:[0-9]+:[0-9]+: error" "$log" | sort -u | head -80 > "$OUT/errors.txt"
# A build that failed can leave a folder without the program in it.
[ -d "$built" ] && [ -f "$built/$(plutil -extract CFBundleExecutable raw "$built/Info.plist")" ] || { echo "no app was built"; cat "$OUT/errors.txt"; tail -60 "$log"; exit 1; }
[ -s "$OUT/errors.txt" ] || rm "$OUT/errors.txt"
echo "{\"app\":\"$app\",\"build_s\":$took,\"size_kb\":$(du -sk "$built" | cut -f1)}" > "$OUT/build.json"
id=$(plutil -extract CFBundleIdentifier raw "$built/Info.plist"); name=$(plutil -extract CFBundleExecutable raw "$built/Info.plist")
read -r runtime kind < <(xcrun simctl list runtimes -j | python3 -c '
import json, sys
all = [r for r in json.load(sys.stdin)["runtimes"] if r["isAvailable"] and r.get("platform") == "iOS"]
r = sorted(all, key=lambda x: [int(n) for n in x["version"].split(".")])[-1]
pros = [(int(d["name"].split()[1]), d["identifier"]) for d in r["supportedDeviceTypes"] if d["name"].startswith("iPhone 1") and d["name"].endswith("Pro") and d["name"].split()[1].isdigit()]
print(r["identifier"], max(pros)[1])')
echo "$runtime $kind" | tee -a "$OUT/versions.txt"
sudo mdutil -a -i off > /dev/null 2>&1
phone=$(xcrun simctl create 'Lab phone' "$kind" "$runtime"); xcrun simctl bootstatus "$phone" -b > /dev/null
xcrun simctl install "$phone" "$built"
xcrun simctl privacy "$phone" grant all "$id" 2>/dev/null || true
node lab/collector/server.mjs --resume ${only:+--only "$only"} --shots simctl --phone "$phone" --pid-of "$(basename "$built")/" --out "$OUT/results" > "$OUT/collector.log" 2>&1 &
server=$!; sleep 2
xcrun simctl spawn "$phone" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true
xcrun simctl spawn "$phone" defaults write com.apple.keyboard.preferences DidShowGestureKeyboardIntroduction -bool true
xcrun simctl openurl "$phone" http://127.0.0.1:8790/page; sleep 40 # lets the new phone finish setting itself up
xcrun simctl terminate "$phone" com.apple.mobilesafari
cat > "$RUNNER_TEMP/drive.py" <<'PY'
import json, re, subprocess, sys, time, urllib.request
app, phone, bundle, out, only, again = sys.argv[1:7]
def call(path, body=None):
    r = urllib.request.Request('http://127.0.0.1:8790' + path, None if body is None else json.dumps(body).encode(), {'Content-Type': 'application/json'})
    for left in range(6, -1, -1):
        try: return json.load(urllib.request.urlopen(r, timeout=30))
        except Exception as e:
            if not left: raise
            say(f'{path}: {e}, trying again'); time.sleep(4)
def sim(*a):
    try: return subprocess.run(['xcrun', 'simctl', *a], capture_output=True, text=True, timeout=120)
    except subprocess.TimeoutExpired: say(f'simctl {a[0]} took over two minutes'); return subprocess.CompletedProcess(a, 1, '', 'timeout')
def say(t): print(t, flush=True); open(out + '/runner.log', 'a').write(t + '\n')
def me(): return call('/status')['apps'].get(app, {})
def picture(name): sim('io', phone, 'screenshot', f'{out}/{name}.png')
def idle():
    r = subprocess.run(['top', '-l', '2', '-s', '2', '-n', '0'], capture_output=True, text=True, timeout=60).stdout
    return float(re.findall(r'([0-9.]+)% idle', r)[-1])
def calm(limit=60):
    began, free = time.time(), 0
    while free < 2 and time.time() - began < limit: free = free + 1 if idle() > 70 else 0
    say(f'{"calm" if free == 2 else "still busy"} after {time.time() - began:.0f} s')
def open_app():
    sim('terminate', phone, bundle); time.sleep(2); before = me().get('hellos', 0)
    call('/launch', {'app': app}); r = sim('launch', phone, bundle)
    if r.returncode: say('launch failed: ' + r.stderr.strip()[:300])
    for _ in range(120):
        time.sleep(.25)
        if me().get('hellos', 0) > before: return me().get('start_ms')
    say('no hello within 30 s'); return None
calm(300)
groups = [x for x in only.split(',') if x]
call('/plan', {'auto': False})
open_app(); time.sleep(5); picture('home')
starts = []
for _ in range(7):
    calm(); ms = open_app(); starts += [ms] if ms else []
time.sleep(5); menu = call('/use?app=' + app)
say(f'starts {starts} menu {menu}')
def round_of(what):
    opened, last, since, begun = 0, None, time.time(), time.time()
    call('/plan', {'auto': True, 'only': what}); open_app()
    while time.time() - begun < 2400:
        time.sleep(3); s = me()
        if s.get('done'): break
        now = (s.get('tests'), s.get('marked'), s.get('hellos'))
        if now != last: last, since = now, time.time()
        if time.time() - since > 100:
            say(f'stuck or crashed in {s.get("marked")}, opening it again'); picture(f'stuck-{s.get("marked")}'); opened += 1
            if opened > 15: say('gave up'); break
            open_app(); since = time.time()
    return opened, time.time() - begun
opened, took = round_of(groups)
s = me(); say(f'done {s.get("done")}, {len(s.get("results", []))} tests with a result, opened again {opened} times, {took:.0f} s')
end = call('/use?app=' + app); run = s.get('run')
mb = lambda u: next((u[k] / 1024 / (1024 if k == 'rss_bytes' else 1) for k in ('rss_kb', 'rss_bytes') if u.get(k)), u.get('rss_mb') or u.get('mb'))
if starts: call('/runner', {'app': app, 'run': run, 'test': {'id': 'life.start', 'status': 'pass', 'samples': {'ms': starts}, 'metrics': {}}})
m = {k: v for k, v in (('menu_mb', mb(menu)), ('end_mb', mb(end))) if v}
if m: call('/runner', {'app': app, 'run': run, 'test': {'id': 'life.memory', 'status': 'pass', 'metrics': m}})
if not groups or 'store' in groups or 'store.keep' in groups:
    call('/plan', {'auto': True, 'only': ['store.keep'], 'relaunch': True}); open_app(); time.sleep(12); say(f'restart check {me().get("results")}')
picture('end')
call('/plan', {'relaunch': False})
measured = [g for g in ('motion', 'gpu', 'net', 'store', 'work', 'share') if not groups or g in groups]
for n in range(int(again)):
    calm(); o, t = round_of(measured); say(f'round {n + 2}: {len(me().get("results", []))} tests, opened again {o} times, {t:.0f} s')
PY
python3 "$RUNNER_TEMP/drive.py" "$app" "$phone" "$id" "$OUT" "$only" "${3:-0}" 2>&1 | tee "$OUT/drive.log"
mkdir -p "$OUT/crashes"; cp ~/Library/Logs/DiagnosticReports/*.ips "$OUT/crashes/" 2>/dev/null; rmdir "$OUT/crashes" 2>/dev/null
log show --last 60m --predicate "process == \"$name\" && messageType >= 16" --style compact 2>/dev/null | tail -60 | cut -c1-400 > "$OUT/errors.log"
kill $server; wait $server 2>/dev/null
cp "$OUT/build.json" "$OUT/results/$app/" 2>/dev/null
node lab/engine/run.mjs "$OUT/results" --out "$OUT/report" 2>&1 | tail -40 | tee "$OUT/engine.log"
exit 0
