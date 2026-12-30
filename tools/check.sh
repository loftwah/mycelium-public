#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for entry in */check.mjs */test.mjs; do
  echo "$entry"
  (cd "$(dirname "$entry")" && node "$(basename "$entry")")
done
node tools/replay.mjs check
python3 tools/check-locks.py
python3 - <<'PY'
from pathlib import Path
import json
apps = sorted(Path('.').glob('*/package.json'))
from tools.launcher import KEYS, launcher
required = {slug for slug, *_ in KEYS} - {'stage-relay'}
installed = {p.parent.name for p in apps}
assert len(required) == 11 and installed in (required, required | {'stage-relay'}), installed
titles = {slug: slug for slug in required}
assert launcher(titles).count('aria-keyshortcuts="') == 11
combined = launcher({**titles, 'stage-relay': 'Stage Relay'})
assert combined.count('aria-keyshortcuts="') == 12
assert 'href="/stage-relay/" aria-keyshortcuts="="' in combined
try:
    launcher({**titles, 'unlisted': 'Unknown'})
except ValueError:
    pass
else:
    raise AssertionError("An unlisted preview must not disappear silently")
ids = set()
for path in apps:
    pkg = json.loads(path.read_text())
    lock = json.loads(path.with_name('package-lock.json').read_text())['packages']['']
    assert pkg['name'] == path.parent.name == lock['name'], path
    assert pkg['version'] == lock['version'], path
    assert pkg['private'] is True and pkg['fungi']['appId'] not in ids, path
    ids.add(pkg['fungi']['appId'])
    for key in ['dependencies','devDependencies']:
        assert pkg.get(key) == lock.get(key), path
PY
python3 tools/concurrent_weekend.py > /dev/null
python3 tools/round3/test_trial.py
node tools/round3/managed/check.mjs

node tools/five/instruments/pulse.test.cjs
node tools/five/instruments/library.test.mjs
