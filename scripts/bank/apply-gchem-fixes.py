"""apply-gchem-fixes.py: applies scripts/bank/gchem-fixes.json to every copy of a Gen Chem item.

  python3 scripts/bank/apply-gchem-fixes.py          apply (idempotent), then rebuild with
                                                      node scripts/build-ace-banks.mjs
                                                      node scripts/build-free-diagnostic.mjs
                                                      node scripts/build-free-samples.mjs
  python3 scripts/bank/apply-gchem-fixes.py --check  exit 1 if a copy still differs from the fix

Copies patched: games/gchem.json (the source of data/gchem.json), scripts/dat-mock-bank.json (gc, the
diagnostic pool) and shared/dat-mock-tests.js (Prometric practice tests). A fix never moves the key
unless it says "correct". Fields: q (stem), opts {index: text}, why, correct, quarantine (reason; the
item is then never served), note (why the fix was made).
Written for the Gen Chem accuracy audit, 2026-11-23 (reports/acelabs-gchem-2026-11-23/audit-log.md).
"""
import json, re, sys
ROOT = __file__.rsplit('/scripts/', 1)[0]
FIX = json.load(open(ROOT + '/scripts/bank/gchem-fixes.json'))['fixes']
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
    if 'quarantine' in f: q['_quarantine'] = f['quarantine']
    return json.dumps(q, sort_keys=True, ensure_ascii=False) != before

def walk(o, hits):
    if isinstance(o, dict):
        if isinstance(o.get('id'), str) and o['id'].startswith('GC_') and 'opts' in o:
            if patch(o): hits.append(o['id'])
        for v in o.values(): walk(v, hits)
    elif isinstance(o, list):
        for v in o: walk(v, hits)

# games/gchem.json: one line of compact JSON
p = ROOT + '/games/gchem.json'
d = json.load(open(p)); hits = []; walk(d, hits)
if hits:
    stale += ['games/gchem.json ' + h for h in hits]
    if not CHECK: open(p, 'w').write(json.dumps(d, separators=(',', ':'), ensure_ascii=False))
# the diagnostic source bank: one line of compact JSON
p = ROOT + '/scripts/dat-mock-bank.json'
d = json.load(open(p)); hits = []; walk(d['gc'], hits)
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
