"""apply-ochem-fixes.py: applies scripts/bank/ochem-fixes.json to every copy of an OChem item.

  python3 scripts/bank/apply-ochem-fixes.py          apply (idempotent), then rebuild with
                                                      node scripts/build-ace-banks.mjs
                                                      node scripts/build-free-diagnostic.mjs
                                                      node scripts/build-free-samples.mjs
  python3 scripts/bank/apply-ochem-fixes.py --check  exit 1 if a copy still differs from the fix

Copies patched: scripts/dat-mock-bank.json (the source of data/ochem.json and the diagnostic) and
shared/dat-mock-tests.js (Prometric practice tests). A fix never moves the key unless it says
"correct". Fields: q (stem), opts {index: text}, why, correct, quarantine (reason; the item is
then never served), note (why the fix was made).
Written for the OChem accuracy audit, 2026-11-23 (reports/acelabs-ochem-2026-11-23/audit-log.md).
"""
import json, re, sys
ROOT = __file__.rsplit('/scripts/', 1)[0]
FIX = json.load(open(ROOT + '/scripts/bank/ochem-fixes.json'))['fixes']
CHECK = '--check' in sys.argv
stale = []

def patch(q):
    f = FIX.get(q.get('id'))
    if not f: return False
    before = json.dumps(q, sort_keys=True, ensure_ascii=False)
    if 'q' in f: q['q'] = f['q']
    for i, t in (f.get('opts') or {}).items(): q['opts'][int(i)] = t
    if 'why' in f: q['why'] = f['why']
    if 'correct' in f: q['correct'] = f['correct']
    if 'quarantine' in f: q['_quarantine'] = f['quarantine']   # never served: build-ace-banks and the diagnostic skip it
    return json.dumps(q, sort_keys=True, ensure_ascii=False) != before

def walk(o, hits):
    if isinstance(o, dict):
        if isinstance(o.get('id'), str) and o['id'].startswith('OC_') and 'opts' in o:
            if patch(o): hits.append(o['id'])
        for v in o.values(): walk(v, hits)
    elif isinstance(o, list):
        for v in o: walk(v, hits)

# the source bank: one line of compact JSON
p = ROOT + '/scripts/dat-mock-bank.json'
d = json.load(open(p)); hits = []; walk(d['ochem'], hits)
if hits:
    stale += ['dat-mock-bank.json ' + h for h in hits]
    if not CHECK: open(p, 'w').write(json.dumps(d, separators=(',', ':'), ensure_ascii=False))
# the Prometric practice tests: window.DAT_MOCK_TESTS = [...];
p = ROOT + '/shared/dat-mock-tests.js'
s = open(p).read()
m = re.search(r'window\.DAT_MOCK_TESTS = (\[.*\]);?\s*$', s, re.S)
arr = json.loads(m.group(1)); hits = []; walk(arr, hits)
if hits:
    stale += ['dat-mock-tests.js ' + h for h in hits]
    if not CHECK:
        tail = s[m.end(1):]
        open(p, 'w').write(s[:m.start(1)] + json.dumps(arr, separators=(',', ':'), ensure_ascii=False) + tail)
print(('stale: ' if CHECK else 'patched: ') + (', '.join(stale) or 'none'))
sys.exit(1 if CHECK and stale else 0)
