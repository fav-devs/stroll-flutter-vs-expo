#!/usr/bin/env bash
# lab/ci/keep.sh <folder>: commit $OUT to that folder of the lab-results branch.
set -euo pipefail
[ -d "$OUT" ] || exit 0
tail -c 200000 "$OUT/build.log" > "$OUT/build.tail.log" 2>/dev/null || true; rm -f "$OUT/build.log"
work=$(mktemp -d); url="https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}"
git clone -q --depth 1 -b lab-results "$url" "$work" 2>/dev/null || { git init -q -b lab-results "$work"; git -C "$work" remote add origin "$url"; }
cd "$work"; git config user.name github-actions; git config user.email 41898282+github-actions[bot]@users.noreply.github.com
for try in 1 2 3 4 5 6; do
  rm -rf "$1"; mkdir -p "$1"; cp -R "$OUT"/. "$1"/
  git add -A; git commit -qm "$1 from ${GITHUB_SHA::7}" || exit 0
  git push -q origin lab-results && exit 0
  sleep $((RANDOM % 5 + 2)); git fetch -q origin lab-results && git reset -q --hard origin/lab-results
done
exit 1
