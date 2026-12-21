#!/usr/bin/env python3
"""One source for level names: player-hub/progression-v1.json (levelCurve.levels[].title).

players.js (LEVEL_RANKS) and the backend ($ranks in progressionLevelData) are generated copies.
  python3 scripts/sync-level-names.py          rewrite both copies from the JSON
  python3 scripts/sync-level-names.py --check  exit 1 when a copy differs (used in CI)
"""
import json, re, sys, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
names = [row['title'] for row in json.loads((root / 'player-hub/progression-v1.json').read_text(encoding='utf-8'))['levelCurve']['levels']]
assert len(names) == 50, 'expected 50 levels'

def js_list(items): return '[' + ','.join("'" + n.replace("'", "\\'") + "'" for n in items) + ']'
targets = [
    (root / 'player-hub/players.js', re.compile(r"(const LEVEL_RANKS = )\[[^\]]*\]"), lambda m: m.group(1) + js_list(names)),
    (root / 'backend/public/api/v1/index.php', re.compile(r"(\$ranks = )\[[^\]]*\]"), lambda m: m.group(1) + js_list(names)),
]
bad = 0
for path, pattern, repl in targets:
    text = path.read_text(encoding='utf-8')
    found = pattern.search(text)
    if not found:
        print('NOT FOUND in', path); bad += 1; continue
    new = pattern.sub(repl, text, count=1)
    if new != text:
        if '--check' in sys.argv:
            print('DIFFERS:', path.relative_to(root)); bad += 1
        else:
            path.write_text(new, encoding='utf-8'); print('updated', path.relative_to(root))
sys.exit(1 if bad else 0)
