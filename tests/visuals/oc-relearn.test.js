// The relearn pilot (shared/oc-relearn.js, shared/ace-relearn.js), topic Substitution and elimination:
// the tags are complete and point at real must-knows, the rules of the path hold (suggested door,
// Holding, the next question), and while the data is a hidden draft the drill and the topic page
// are exactly what they were. node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));

const T = require(path.join(ROOT, 'shared/oc-topics.js'));
const D = require(path.join(ROOT, 'shared/oc-relearn.js'));
const RL = require(path.join(ROOT, 'shared/ace-relearn.js'));
const W = require(path.join(ROOT, 'shared/ace-walkthrough.js'));
const BANK = json('data/ochem.json');
const DRAFTS = json('data/oc-relearn/mech-sne-drafts.json');
const SIDE = new Map(json('scripts/bank/out/ochem-explanations-standard.json').records.map((r) => [r.id, r]));
const TOPIC = 'mech-sne', L = 'ABCDE';
const data = D.get(TOPIC), MK = T.mustKnow(TOPIC), IDS = MK.map((m) => m.id);
const served = BANK.items.filter((it) => it.topic === TOPIC);

/* ---- the must-know cards ---- */
test('the seven must-knows keep their words and carry stable ids; a prereq names an earlier card', () => {
  assert.deepStrictEqual(IDS, ['sne-mk1', 'sne-mk2', 'sne-mk3', 'sne-mk4', 'sne-mk5', 'sne-mk6', 'sne-mk7']);
  assert.deepStrictEqual(MK.map((m) => m.t), [
    'Ring the carbon holding the leaving group before you read the reagent.',
    'The carbocation is the key. S_{N}1 and E1 form one. S_{N}2 never does.',
    'Tertiary kills S_{N}2. Primary never makes a carbocation: no S_{N}1, no E1.',
    'S_{N}2 attacks from the back and flips the center. A flat carbocation comes out racemic.',
    'The number is the rate: S_{N}1 rate = k[RX]. S_{N}2 rate = k[RX][Nu].',
    'Thibeaux (t-BuOK): big, grabs the outside H, Hofmann. Naomi (NaOMe, NaOEt): small, inside H, Zaitsev.',
    'E2 needs the H and the leaving group anti, 180 degrees apart. In a ring: both axial.'
  ], 'the card text did not change');
  assert.deepStrictEqual(MK.filter((m) => m.src === 'class').map((m) => m.n), [1, 2, 3, 5, 6], 'the From class tags did not move');
  assert.deepStrictEqual(MK.map((m) => m.prereq), ['', '', 'sne-mk1', 'sne-mk2', 'sne-mk2', '', '']);
  for (const m of MK) if (m.prereq) assert.ok(IDS.indexOf(m.prereq) < IDS.indexOf(m.id), m.id + ' stands on an earlier card');
  assert.deepStrictEqual(T.validate(), []);
  // the other topics are untouched: no ids yet
  assert.deepStrictEqual(T.mustKnow('stereo-rs'), []);
});

/* ---- tag integrity ---- */
test('every served question of the topic is tagged: one must-know it tests, a format, a level, a step', () => {
  assert.strictEqual(served.length, 21);
  assert.deepStrictEqual(Object.keys(data.questions).sort(), served.map((it) => it.id).sort(), 'tagged exactly the served items');
  assert.deepStrictEqual(D.validate(T, BANK.items), []);
  for (const it of served) {
    const q = data.questions[it.id];
    assert.ok(IDS.includes(q.tests), it.id + ' tests');
    if (q.also) assert.ok(IDS.includes(q.also) && q.also !== q.tests, it.id + ' also');
    assert.ok(D.FORMATS.includes(q.format), it.id + ' format'); assert.ok([1, 2, 3].includes(q.level), it.id + ' level');
    const steps = SIDE.get(it.id).explain.steps.map(W.plain);
    assert.ok(steps.includes(q.step), it.id + ': the step is a line of its own walk-through');
    if (q.confidence) assert.ok(q.confidence === 'low' && q.note, it.id + ': a low-confidence tag says why');
  }
});

test('every wrong choice has a gap, every gap id is a real must-know, and the keyed choice has none', () => {
  let mk = 0, other = 0;
  for (const it of served) {
    const q = data.questions[it.id];
    assert.deepStrictEqual(Object.keys(q.gaps).sort(), L.split('').filter((x, i) => i !== it.answer), it.id + ': a gap on each wrong choice and only there');
    for (let i = 0; i < 5; i++) {
      const g = RL.gapOf(data, it, i);
      if (i === it.answer) { assert.strictEqual(g, null, it.id + ' key'); continue; }
      assert.ok(g, it.id + ' ' + L[i]);
      if (g.mk) { mk++; assert.ok(IDS.includes(g.mk), it.id + ' ' + L[i] + ' names ' + g.mk); }
      else { other++; const n = g.other.split(/\s+/).length; assert.ok(n >= 2 && n <= 5 && !/[^\x20-\x7e]/.test(g.other), it.id + ' ' + L[i] + ' other label: ' + g.other); }
    }
  }
  assert.strictEqual(mk + other, 84);
  assert.ok(mk >= 40, 'a miss is a diagnosis for at least half of the wrong choices (' + mk + ')');
  // the checks themselves catch a bad tag
  const bad = JSON.parse(JSON.stringify(data.questions['oc:OC_mec001']));
  const withTag = (q) => { const keep = data.questions['oc:OC_mec001']; data.questions['oc:OC_mec001'] = q; const p = D.validate(T, BANK.items); data.questions['oc:OC_mec001'] = keep; return p; };
  assert.ok(withTag({ ...bad, tests: 'sne-mk9' }).length); assert.ok(withTag({ ...bad, gaps: { ...bad.gaps, B: 'nope' } }).length);
  assert.ok(withTag({ ...bad, gaps: { B: 'sne-mk3' } }).length, 'a wrong choice without a gap'); assert.ok(withTag({ ...bad, gaps: { ...bad.gaps, A: 'sne-mk4' } }).length, 'a gap on the key');
});

/* ---- the drafts and coverage ---- */
test('the draft questions carry the same tags, are not served, and are marked as drafts', () => {
  assert.strictEqual(DRAFTS.status, 'draft'); assert.strictEqual(DRAFTS.count, DRAFTS.items.length); assert.ok(DRAFTS.items.length >= 1);
  const ids = new Set(BANK.items.map((it) => it.id));
  for (const it of DRAFTS.items) {
    assert.ok(it.draft === true && !ids.has(it.id), it.id + ' is a draft and not in data/ochem.json');
    assert.ok(it.choices.length === 5 && it.steps.length >= 3 && it.traps.filter(Boolean).length === 4 && it.traps[it.answer] === null && it.check.q && it.check.a, it.id + ' has its walk-through');
    assert.ok(!it.trick, it.id + ': no trick is shown to a student from a draft');
    const r = it.relearn;
    assert.ok(IDS.includes(r.tests) && D.FORMATS.includes(r.format) && [1, 2, 3].includes(r.level) && it.steps.includes(r.step), it.id + ' tags');
    for (let i = 0; i < 5; i++) { const g = RL.gapOf(data, it, i); if (i === it.answer) assert.strictEqual(g, null); else assert.ok(g && (g.other || IDS.includes(g.mk)), it.id + ' ' + L[i]); }
    assert.strictEqual(typeof r.needsDrawing, 'boolean'); if (r.needsDrawing) assert.ok(r.drawingNote && !it.img, it.id); else if (it.img) assert.ok(/^data:image\/svg\+xml;base64,/.test(it.img) && it.imgAlt, it.id);
  }
  assert.ok(new Set(DRAFTS.items.map((it) => it.answer)).size >= 4, 'the key moves around');
});

test('once drafts are counted, every must-know has 3 questions, a level 1 question and 2 formats', () => {
  const all = served.map((it) => data.questions[it.id]).concat(DRAFTS.items.map((it) => it.relearn));
  for (const id of IDS) {
    const mine = all.filter((q) => q.tests === id);
    assert.ok(mine.length >= 3, id + ' has ' + mine.length + ' questions');
    assert.ok(mine.some((q) => q.level === 1), id + ' has a level 1 question');
    assert.ok(new Set(mine.map((q) => q.format)).size >= 2, id + ' has two formats');
  }
  // and the served bank alone does not get there yet: that is what the drafts are for
  const now = (id) => served.filter((it) => data.questions[it.id].tests === id).length;
  assert.strictEqual(now('sne-mk7'), 0); assert.ok(now('sne-mk1') < 3 && now('sne-mk6') < 3);
});

/* ---- the rules of the path ---- */
test('suggested door: first miss, the idea; a second miss or "Didn\'t know it", teach; a trap or a misread, an easier one', () => {
  const s = RL.suggestDoor;
  assert.strictEqual(s({ misses: 1, reason: null, used: {} }), 'idea');
  assert.strictEqual(s({ misses: 0 }), 'idea');
  assert.strictEqual(s({ misses: 2, reason: null, used: {} }), 'teach');
  assert.strictEqual(s({ misses: 1, reason: 'know', used: {} }), 'teach');
  assert.strictEqual(s({ misses: 1, reason: 'trap', used: {} }), 'easier');
  assert.strictEqual(s({ misses: 1, reason: 'misread', used: {} }), 'easier');
  assert.strictEqual(s({ misses: 1, reason: 'time', used: {} }), 'idea');
  assert.strictEqual(s({ misses: 1, reason: 'changed', used: {} }), 'idea');
  assert.strictEqual(s({ misses: 3, reason: 'trap', used: {} }), 'teach', 'a second miss on the card outranks the tag');
  // a door used once in the path is never suggested again
  assert.strictEqual(s({ misses: 1, used: { idea: 1 } }), 'easier');
  assert.strictEqual(s({ misses: 2, used: { teach: 1 } }), 'idea');
  assert.strictEqual(s({ misses: 1, reason: 'trap', used: ['easier'] }), 'idea');
  assert.strictEqual(s({ misses: 1, reason: 'trap', used: { easier: 1, idea: 1 } }), 'teach');
  assert.strictEqual(s({ misses: 2, used: { idea: 1, easier: 1, teach: 1 } }), null);
  for (const reason of [null, 'know', 'trap', 'misread']) for (const misses of [1, 2]) for (const used of [{}, { idea: 1 }, { easier: 1 }, { teach: 1 }, { idea: 1, teach: 1 }]) {
    const d = s({ misses, reason, used }); assert.ok(d && !used[d], 'never a used door');
  }
  assert.deepStrictEqual(RL.DOORS.map((d) => d.label), ['Show me the idea', 'Give me an easier one', 'Teach it from the start']);
});

test('status: New with no evidence, Needs work after a diagnosed miss, Holding after two different questions right', () => {
  const st = RL.statusOf, row = (itemId, right, door) => ({ itemId, right, at: 1, door });
  assert.deepStrictEqual(RL.STATUS, { NEW: 'New', WORK: 'Needs work', HOLD: 'Holding' });
  assert.strictEqual(st([]), 'New'); assert.strictEqual(st(undefined), 'New');
  assert.strictEqual(st([row('a', false, 'miss')]), 'Needs work');
  assert.strictEqual(st([row('a', false, 'miss'), row('b', true, 'prove')]), 'Needs work', 'one right is not Holding');
  assert.strictEqual(st([row('a', false, 'miss'), row('b', true, 'easier'), row('b', true, 'prove')]), 'Needs work', 'the same item twice does not count');
  assert.strictEqual(st([row('a', false, 'miss'), row('b', true, 'easier'), row('c', true, 'prove')]), 'Holding');
  assert.strictEqual(st([row('a', false, 'miss'), row('b', true, 'idea'), row('c', true, 'teach')]), 'Holding');
  assert.strictEqual(st([row('b', true, 'prove'), row('c', true, 'prove'), row('d', false, 'miss')]), 'Needs work', 'a later miss reopens it');
  assert.strictEqual(st([row('b', true, 'prove'), row('d', false, 'prove'), row('c', true, 'prove')]), 'Needs work', 'rights before the last miss do not count');
  // practice: two right on the first try, on different items
  assert.strictEqual(st([row('a', true, 'practice')]), 'New');
  assert.strictEqual(st([row('a', true, 'practice'), row('a', true, 'practice')]), 'New');
  assert.strictEqual(st([row('a', true, 'practice'), row('b', true, 'practice')]), 'Holding');
  assert.strictEqual(st([row('a', true, 'practice'), row('b', true, 'prove')]), 'New', 'one of each is not two of either');
  assert.deepStrictEqual(RL.holdingCount([row('a', false, 'miss'), row('b', true, 'prove'), row('c', true, 'practice')]), { path: 1, practice: 1, missed: true });
  for (const s of Object.values(RL.STATUS)) assert.ok(!/wrong|incorrect|failed/i.test(s));
});

test('the next question: level 1 for the easier door, then one not seen with another format or level', () => {
  const pool = served.map((it) => ({ item: it, tag: data.questions[it.id], draft: false })).concat(DRAFTS.items.map((it) => ({ item: it, tag: it.relearn, draft: true })));
  for (const id of IDS) {
    const e = RL.pick(pool, { mk: id, seen: {}, want: 'easier' });
    assert.ok(e && e.tag.tests === id && e.tag.level === 1, id + ': an easier one exists at level 1');
    const p = RL.pick(pool, { mk: id, seen: { [e.item.id]: 1 }, want: 'prove', last: { format: e.tag.format, level: e.tag.level } });
    assert.ok(p && p.item.id !== e.item.id && p.tag.tests === id, id + ': a fresh question to prove it');
    assert.ok(p.tag.format !== e.tag.format || p.tag.level !== e.tag.level, id + ': another format or level');
    const p2 = RL.pick(pool, { mk: id, seen: { [e.item.id]: 1, [p.item.id]: 1 }, want: 'prove', last: { format: p.tag.format, level: p.tag.level } });
    assert.ok(p2 && ![e.item.id, p.item.id].includes(p2.item.id), id + ': and a third, so two right answers are two questions');
  }
  const seenAll = {}; pool.forEach((q) => { seenAll[q.item.id] = 1; });
  assert.strictEqual(RL.pick(pool, { mk: 'sne-mk4', seen: seenAll, want: 'prove' }), null);
  assert.strictEqual(RL.pick(pool.filter((q) => !q.draft), { mk: 'sne-mk7', seen: {}, want: 'prove' }), null, 'the served bank has no question on card 7 yet');
});

test('diagnosis: the gap of the picked choice, and two or three cards to choose from when it says other', () => {
  const it = served.find((x) => x.id === 'oc:OC_mec004');
  assert.deepStrictEqual(RL.gapOf(data, it, 1), { mk: 'sne-mk4', low: false });
  assert.deepStrictEqual(RL.gapOf(data, it, 2), { mk: 'sne-mk2', low: false });
  assert.deepStrictEqual(RL.gapOf(data, it, 3), { other: 'chose elimination' });
  assert.strictEqual(RL.gapOf(data, it, it.answer), null);
  assert.strictEqual(RL.gapOf(data, { id: 'gc:nope', answer: 0 }, 1), null, 'an untagged item diagnoses nothing');
  for (const x of served.concat(DRAFTS.items)) {
    const t = RL.touches(data, x, MK);
    assert.ok(t.length >= 2 && t.length <= 3 && new Set(t).size === t.length && t.every((id) => IDS.includes(id)), x.id + ' touches ' + t.join(', '));
    assert.strictEqual(t[0], RL.tagOf(data, x).tests, x.id + ': the card it tests comes first');
  }
});

/* ---- gating: status draft and no preview flag changes nothing ---- */
const QUESTION = read('shared/ace-question.js');
function drill(url, withRelearn, pickWrong) {
  const dom = new JSDOM('<!doctype html><body class="aui"><div id="q"></div></body>', { url, runScripts: 'outside-only' }), w = dom.window;
  w.eval(read('shared/ace-record.js').replace(/if \(window\.AceMastery\)[\s\S]*?\n  \}\n/, ''));   // the record, without its lazy script tag
  w.eval(read('shared/oc-topics.js'));
  if (withRelearn) { w.eval(read('shared/oc-relearn.js')); w.eval(read('shared/ace-relearn.js')); }
  w.eval(QUESTION);
  const item = BANK.items.find((i) => i.id === 'oc:OC_mec004');
  w.Math.random = () => 0.5;   // the stem id is the only random thing on the card
  w.AceQuestion.mount(w.document.getElementById('q'), item, { onReason() {}, onAnswer(res) { w.AceRecord.record({ item, picked: res.picked, answer: res.answer, ok: res.ok, ms: 1, src: 'oc-hub', first: res.first, changes: res.changes, change: res.change }); } });
  w.document.querySelectorAll('.aui-q__choice')[pickWrong ? 1 : item.answer].click();
  [...w.document.querySelectorAll('button')].find((b) => /Check answer/.test(b.textContent)).click();
  return w;
}
test('drill, status draft, no preview flag: the question after a miss is exactly what it was, and nothing is stored', () => {
  assert.strictEqual(data.status, 'draft', 'the pilot is a draft until Thomas approves it');
  const base = drill('https://labs.test/oc/?topic=mech-sne', false, true), now = drill('https://labs.test/oc/?topic=mech-sne', true, true);
  assert.strictEqual(now.AceRelearn.preview(), false); assert.strictEqual(now.AceRelearn.enabled(TOPIC), false);
  assert.strictEqual(now.document.querySelector('[data-fix]'), null, 'no Fix this now');
  assert.strictEqual(now.document.getElementById('q').innerHTML, base.document.getElementById('q').innerHTML, 'the same card, node for node');
  assert.ok(now.document.querySelector('a[data-learn]'), 'Learn it is still there');
  assert.strictEqual(now.localStorage.getItem('ace.v1.relearn'), null, 'no evidence is written');
  assert.strictEqual(now.document.getElementById('rl-style'), null, 'no style sheet is added');
  assert.strictEqual(now.AceRelearn.offer(BANK.items.find((i) => i.id === 'oc:OC_mec004'), { picked: 1 }), null);
  assert.strictEqual(now.AceRelearn.open({ topic: TOPIC, mk: 'sne-mk1' }), null, 'the path does not open');
  assert.strictEqual(now.AceRelearn.decorateTopic({ topic: TOPIC }), null);
  assert.ok(now.AceRecord.repairEntry('oc:OC_mec004'), 'the miss still goes to Repair as before');
});

test('drill with ?preview=relearn: Fix this now sits beside Learn it, the miss is evidence on the tagged card, and the flag holds for the tab', () => {
  const w = drill('https://labs.test/oc/?topic=mech-sne&preview=relearn', true, true);
  assert.strictEqual(w.AceRelearn.enabled(TOPIC), true);
  const fix = w.document.querySelector('button[data-fix]');
  assert.ok(fix && fix.textContent === 'Fix this now' && fix.getAttribute('data-fix') === TOPIC);
  assert.strictEqual(fix.parentNode, w.document.querySelector('a[data-learn]').parentNode, 'in the row of See it and Learn it');
  const ev = JSON.parse(w.localStorage.getItem('ace.v1.relearn'));
  assert.deepStrictEqual(Object.keys(ev), ['schema', 'mk']); assert.strictEqual(ev.schema, 1);
  assert.deepStrictEqual(Object.keys(ev.mk), ['sne-mk4']);
  assert.deepStrictEqual(Object.keys(ev.mk['sne-mk4'][0]), ['itemId', 'right', 'at', 'door'], 'the documented evidence shape');
  assert.deepStrictEqual([ev.mk['sne-mk4'][0].itemId, ev.mk['sne-mk4'][0].right, ev.mk['sne-mk4'][0].door], ['oc:OC_mec004', false, 'miss']);
  assert.strictEqual(w.AceRelearn.statuses(TOPIC).find((s) => s.id === 'sne-mk4').status, 'Needs work');
  assert.strictEqual(w.sessionStorage.getItem('ace.relearn.preview'), '1');
  // a right answer, first try, is practice evidence on the card the question tests; untagged sections are ignored
  const r = drill('https://labs.test/oc/?topic=mech-sne&preview=relearn', true, false);
  assert.deepStrictEqual(JSON.parse(r.localStorage.getItem('ace.v1.relearn')).mk['sne-mk4'].map((x) => [x.right, x.door]), [[true, 'practice']]);
  assert.strictEqual(r.document.querySelector('[data-fix]'), null, 'no button after a right answer');
  assert.strictEqual(r.AceRelearn.offer({ id: 'gc:GC_x', topic: 'buffers', section: 'gchem' }, {}), null);
});

const PAGE = read('oc/topic/index.html');
const SCRIPTS = [...PAGE.matchAll(/<script src="(\/shared\/[^"?]+)\?v=\d+"( defer)?><\/script>/g)].map((m) => m[1]).filter((s) => !/ace-ui\.js|ace-tabs\.js/.test(s));
const INLINE = /<script>\n([\s\S]*?)<\/script>/.exec(PAGE)[1];
async function topicPage(query, opts = {}) {
  const dom = new JSDOM(PAGE.replace(/<script[\s\S]*?<\/script>/g, ''), { url: 'https://labs.test/oc/topic/' + query, runScripts: 'outside-only', pretendToBeVisual: true }), w = dom.window;
  w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  w.requestIdleCallback = (f) => f(); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
  w.fetch = (u) => { const f = String(u).split('?')[0]; return Promise.resolve(/^\/data\/(clips\/clips|ochem|oc-relearn\/mech-sne-drafts)\.json$/.test(f) ? { ok: true, json: () => Promise.resolve(JSON.parse(read(f.slice(1)))) } : { ok: false, status: 404 }); };
  if (opts.before) opts.before(w);
  for (const s of SCRIPTS) { if (opts.without && opts.without.test(s)) continue; w.eval(read(s.slice(1))); }
  for (const f of w.AceBoard.files) if (!SCRIPTS.includes('/shared/boards/' + f + '.js')) w.eval(read('shared/boards/' + f + '.js'));
  w.eval(INLINE);
  await new Promise((r) => setTimeout(r, 30));
  return w;
}
test('topic page, status draft, no preview flag: no button, no status, no count; the page is what it was', async () => {
  const base = await topicPage('?t=mech-sne', { without: /oc-relearn|ace-relearn|ace-question/ }), now = await topicPage('?t=mech-sne');
  const d = now.document;
  assert.strictEqual(d.querySelector('[data-act="fix-gaps"]'), null); assert.strictEqual(d.querySelectorAll('.rl-chip').length, 0); assert.strictEqual(d.getElementById('rl-count'), null);
  assert.strictEqual(d.querySelector('[data-mk-status]'), null); assert.strictEqual(d.getElementById('rl-style'), null);
  for (const id of ['must', 'like', 'see', 'traps', 'practice', 'teach']) assert.strictEqual(d.getElementById(id).innerHTML, base.document.getElementById(id).innerHTML, '#' + id + ' is unchanged');
  assert.strictEqual(d.querySelector('.tp-head__you .aui-row').innerHTML, base.document.querySelector('.tp-head__you .aui-row').innerHTML, 'the header buttons are unchanged');
  assert.strictEqual(now.localStorage.getItem('ace.v1.relearn'), null);
  // the page reaches the path only through the gate
  assert.ok(/if \(window\.AceRelearn && AceRelearn\.enabled\(t\.key\)\) AceRelearn\.decorateTopic\(/.test(INLINE));
  assert.strictEqual((INLINE.match(/AceRelearn/g) || []).length, 3, 'one gated call, nothing else');
  now.close(); base.close();
});

test('topic page with ?preview=relearn: a status on all seven cards, the count, and Fix my gaps as the primary button', async () => {
  const w = await topicPage('?t=mech-sne&preview=relearn', { before: (win) => win.localStorage.setItem('ace.v1.relearn', JSON.stringify({ schema: 1, mk: {
    'sne-mk3': [{ itemId: 'oc:OC_mec003', right: false, at: 1, door: 'miss' }],
    'sne-mk4': [{ itemId: 'oc:OC_mec004', right: false, at: 1, door: 'miss' }, { itemId: 'oc:OC_mec019', right: true, at: 2, door: 'easier' }, { itemId: 'oc:OC_mec028', right: true, at: 3, door: 'prove' }] } })) });
  const d = w.document;
  assert.deepStrictEqual([...d.querySelectorAll('.tp-must > li')].map((li) => li.getAttribute('data-mk-status')), ['New', 'New', 'Needs work', 'Holding', 'New', 'New', 'New']);
  assert.deepStrictEqual([...d.querySelectorAll('.tp-must .rl-chip')].map((c) => c.textContent), ['New', 'New', 'Needs work', 'Holding', 'New', 'New', 'New']);
  assert.strictEqual(d.getElementById('rl-count').textContent, '1 of 7 holding');
  const row = d.querySelector('.tp-head__you .aui-row'), fix = row.firstElementChild;
  assert.ok(fix.matches('button[data-act="fix-gaps"]') && fix.textContent === 'Fix my gaps' && !fix.classList.contains('aui-btn--quiet'), 'primary');
  assert.ok([...row.querySelectorAll('a.aui-btn')].every((a) => a.classList.contains('aui-btn--quiet')), 'the other header buttons step back');
  assert.ok(!/\b(wrong|incorrect|failed)\b/i.test(d.getElementById('page').textContent));
  // Fix my gaps opens the path on the first card that needs work
  fix.click(); await new Promise((r) => setTimeout(r, 30));
  const rl = d.querySelector('.rl'); assert.ok(rl && rl.getAttribute('data-screen') === 'diagnose');
  assert.strictEqual(rl.querySelector('.rl-card').getAttribute('data-mk'), 'sne-mk3');
  assert.ok(rl.querySelector('[data-draft]'), 'the path says it is a draft while it is one');
  rl.querySelector('[data-act="doors"]').click();
  assert.deepStrictEqual([...rl.querySelectorAll('.rl-door')].map((b) => b.getAttribute('data-door') + (b.getAttribute('data-suggested') ? '*' : '')), ['idea*', 'easier', 'teach']);
  // the easier door: a level 1 question on the card, and its explanation ends on the card
  rl.querySelector('[data-door="easier"]').click();
  const slot = rl.querySelector('[data-relearn-q]'), id = slot.getAttribute('data-relearn-q'), item = BANK.items.find((i) => i.id === id);
  assert.ok(item && data.questions[id].tests === 'sne-mk3' && data.questions[id].level === 1 && id !== 'oc:OC_mec003');
  rl.querySelectorAll('.aui-q__choice')[item.answer].click(); rl.querySelector('[data-act="check"]').click();
  const fb = rl.querySelector('.aui-q__fb'), must = fb.querySelector('[data-must-know]');
  assert.strictEqual(must.textContent, 'Must know' + T.text(MK[2])); assert.strictEqual(must.nextElementSibling, fb.lastElementChild, 'the last line before the button');
  assert.strictEqual(rl.querySelector('[data-fix]'), null, 'no path inside the path');
  const rows = JSON.parse(w.localStorage.getItem('ace.v1.relearn')).mk['sne-mk3'];
  assert.deepStrictEqual([rows[1].itemId, rows[1].right, rows[1].door], [id, true, 'easier']);
  assert.strictEqual(w.AceRecord.attempts().slice(-1)[0].src, 'relearn', 'a served question is saved through the one record');
  rl.querySelector('[data-act="next"]').click();
  assert.strictEqual(rl.getAttribute('data-screen'), 'result'); assert.ok(/One more/.test(rl.querySelector('[data-line="one-more"]').textContent));
  w.close();
});

/* ---- house rules on every word the path can show ---- */
test('the words of the path and of the tags are plain ASCII, with the status words exact', () => {
  const src = read('shared/ace-relearn.js') + read('shared/oc-relearn.js');
  assert.ok(!/[^\x00-\x7f]/.test(src), 'plain ASCII only');
  const strings = [...src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)].map((m) => m[1]).filter((s) => /[a-z] [a-z]/.test(s) && !/[{};]|^\.|rl-|aui-/.test(s));
  for (const s of strings) assert.ok(!/\b(wrong|incorrect|failed)\b/i.test(s) || /wrong reaction class|wrong stereo term|wrong rearrangement type/.test(s), 'banned word in: ' + s);
  for (const it of DRAFTS.items) assert.ok(!/[^\x20-\x7e]/.test(JSON.stringify([it.stem, it.choices, it.why, it.steps, it.traps, it.check, it.imgAlt || ''])), it.id + ' is plain ASCII');
  assert.ok(src.includes("'This is the one that slipped.'") && src.includes("'Which part lost you?'") && src.includes("'Start one step earlier'") && src.includes("'Fix my gaps'") && src.includes("'Fix this now'") && src.includes("'Suggested'") && src.includes("'Must know'"));
});
