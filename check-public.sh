#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
for file in */check.mjs */test.mjs; do
  echo "$file"
  (cd "$(dirname "$file")" && node "$(basename "$file")")
done
node tools/five/instruments/pulse.test.cjs
node tools/five/instruments/library.test.mjs
node --test tools/five/standard/team-pair.test.mjs
