// The OChem topic pages (/oc/topic/?t=<key>): the data in shared/oc-topics.js is complete, every
// board, Chalk Talk, clip, model and tool it names exists, the words follow the house rules, and the
// one template draws all 14 topics. Also the two wires into the hub: the topic name link and the
// "Learn it" link after a miss. node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

global.window = global;
const B = require(path.join(ROOT, 'shared/ace-board.js'));
B.files.forEach((f) => require(path.join(ROOT, 'shared/boards/' + f + '.js')));
const T = require(path.join(ROOT, 'shared/oc-topics.js'));
const CLIPS = JSON.parse(read('data/clips/clips.json'));
const BANK = JSON.parse(read('data/ochem.json'));

/* the 14 hub topics, key and name, as the hub lists them */
const HUB = { 'mech-sne': 'Substitution and elimination', 'stereo-rs': 'Stereochemistry', 'alkene-add': 'Alkene additions', alkyne: 'Alkynes',
  'arom-eas': 'Aromaticity and EAS', 'alc-eth': 'Alcohols and ethers', carbonyl: 'Carbonyl chemistry', acids: 'Carboxylic acids and derivatives', amines: 'Amines',
  'spec-ir-nmr': 'IR and NMR', synth: 'Synthesis', lab: 'Lab techniques', 'mech-arrows': 'Arrow pushing', 'ab-ochem': 'Acids and bases in OChem' };
/* the Chalk Talks, in the crash-course list of /oc/chalk/ */
const chalk = read('oc/chalk/index.html');
const CHALK = [...chalk.slice(chalk.indexOf('var UNITS'), chalk.indexOf('function el(')).matchAll(/\['([a-z0-9-]+)'(?:, '[a-z0-9]+')?\]/g)].map((m) => m[1]);
const MODELS = ['hybrid', 'newman', 'chair', 'stereo', 'sn2', 'e2', 'benzene'];

function words(t) {
  const out = [['summary', t.summary], ['teach.tip', t.teach.tip]];
  t.mustKnow.forEach((x, i) => out.push(['mustKnow ' + (i + 1), T.text(x)]));
  t.likeToKnow.forEach((x, i) => out.push(['likeToKnow ' + (i + 1), T.text(x)]));
  t.traps.forEach((x, i) => ['name', 'looks', 'why'].forEach((k) => out.push(['trap ' + (i + 1) + ' ' + k, T.text(x[k])])));
  (t.models || []).concat(t.tools || []).forEach((x) => out.push(['label', T.text(x.label)]));
  return out;
}
function served(href) {
  let p = href.split('#')[0].split('?')[0];
  const f = path.join(ROOT, p);
  return fs.existsSync(f) && (fs.statSync(f).isDirectory() ? fs.existsSync(path.join(f, 'index.html')) : true);
}

test('all 14 hub topics have a page entry, with the hub name, and nothing extra', () => {
  assert.deepStrictEqual(T.list().map((t) => t.key).sort(), Object.keys(HUB).sort());
  for (const k of Object.keys(HUB)) assert.strictEqual(T.get(k).name, HUB[k], k);
  assert.strictEqual(T.get('nope'), null);
  assert.deepStrictEqual(T.validate(), []);
});

test('every topic of the question bank resolves to a topic page with the same name', () => {
  const seen = {};
  for (const it of BANK.items) { if (seen[it.topic]) continue; seen[it.topic] = 1; const t = T.get(it.topic); assert.ok(t, 'no topic page for bank topic ' + it.topic); assert.strictEqual(t.name, it.topicName); }
  assert.strictEqual(Object.keys(seen).length, 14);
});

test('status is draft or approved, and the tiers hold their sizes', () => {
  for (const t of T.list()) {
    assert.ok(t.status === 'draft' || t.status === 'approved', t.key + ' status ' + t.status);
    assert.ok(t.mustKnow.length >= 4 && t.mustKnow.length <= 7, t.key + ' mustKnow ' + t.mustKnow.length);
    assert.ok(t.likeToKnow.length >= 2 && t.likeToKnow.length <= 5, t.key + ' likeToKnow ' + t.likeToKnow.length);
    assert.ok(t.traps.length >= 3 && t.traps.length <= 5, t.key + ' traps ' + t.traps.length);
    // an item is a string, a class line { t, src: 'class' }, or a must-know with a stable id
    // { id, t, src?, prereq? } (the relearn path tags questions with the id, shared/oc-relearn.js)
    for (const x of t.mustKnow.concat(t.likeToKnow)) if (typeof x !== 'string') {
      assert.ok(x.t && Object.keys(x).every((k) => ['id', 'prereq', 'src', 't'].includes(k)), t.key + ' item keys ' + Object.keys(x));
      if ('src' in x) assert.strictEqual(x.src, 'class'); else assert.ok(/^[a-z]+-mk\d$/.test(x.id), t.key + ': an item without a class tag is an object only to carry an id');
      if ('prereq' in x) assert.ok(x.id && t.mustKnow.some((y) => y.id === x.prereq), t.key + ' prereq');
    }
    for (const x of t.likeToKnow) assert.ok(typeof x === 'string' || !x.id, t.key + ': only must-knows carry ids');
  }
});

test('house rules: short lines, plain ASCII, no banned words, balanced chemistry marks', () => {
  for (const t of T.list()) for (const [where, s] of words(t)) {
    const at = t.key + ' ' + where + ': ' + s;
    assert.ok(s && s.length <= 140, 'over 140 characters: ' + at);
    assert.ok(/^[\x20-\x7e]+$/.test(s), 'not plain ASCII: ' + at);
    assert.ok(!/\b(wrong|incorrect|failed)\b/i.test(s), 'banned word: ' + at);
    assert.ok(!/[_^]\{|[{}]/.test(s), 'unclosed mark: ' + at);
    assert.ok(!/\d\s?%|\bpercent\b|\bout of (ten|\d+) (questions|students)\b/i.test(s), 'a statistic: ' + at);
  }
  for (const t of T.list()) for (const x of t.mustKnow.concat(t.likeToKnow)) assert.ok(!/SN[12]\b|\bH2O\b|\bpKa\b/.test(T.line(x)), t.key + ' chemistry not marked up: ' + T.line(x));
});

test('every Chalk Talk and whiteboard a topic names exists, and lessons are in the Chalk Talks list', () => {
  assert.strictEqual(CHALK.length, 19);
  const used = new Set();
  for (const t of T.list()) {
    const ids = t.lessons.concat(t.boards);
    assert.ok(ids.length >= 1, t.key + ' has nothing to see');
    assert.strictEqual(new Set(ids).size, ids.length, t.key + ' names a board twice');
    for (const id of ids) { const b = B.get(id); assert.ok(b && b.svg && b.predict && b.steps.length, t.key + ' board missing: ' + id); }
    for (const id of t.lessons) { assert.ok(CHALK.includes(id), t.key + ' lesson is not a Chalk Talk: ' + id); assert.strictEqual(B.get(id).section, 'ochem'); used.add(id); }
    const open = B.get(t.teach.open);
    assert.ok(open && open.predict && open.predict.q && open.predict.choices[open.predict.answer], t.key + ' teach.open has no predict question');
  }
  assert.ok(used.size >= 15, 'Chalk Talks linked from a topic: ' + used.size);
});

test('every clip reference resolves, and matches the clip list both ways', () => {
  const byId = Object.fromEntries(CLIPS.clips.map((c) => [c.id, c]));
  global.window = global; const C = require(path.join(ROOT, 'shared/ace-clips.js')); C.use(CLIPS);
  for (const t of T.list()) {
    for (const id of t.clips) { assert.ok(byId[id], t.key + ' clip missing: ' + id); assert.ok(byId[id].labsTopics.includes(t.key), id + ' does not name ' + t.key); }
    const fromList = C.getClipsForTopic(t.key, { all: true, section: 'ochem' }).map((c) => c.id).sort();
    assert.deepStrictEqual(fromList, t.clips.slice().sort(), t.key);
  }
});

test('every model and tool link lands on a page that is served', () => {
  for (const t of T.list()) for (const x of (t.models || []).concat(t.tools || [])) {
    assert.ok(x.label && /^\//.test(x.href), t.key + ' link ' + JSON.stringify(x));
    assert.ok(served(x.href), t.key + ' link lands nowhere: ' + x.href);
    const m = /^\/oc\/models\/\?m=([a-z0-9]+)$/.exec(x.href); if (/^\/oc\/models\//.test(x.href)) assert.ok(m && MODELS.includes(m[1]), 'unknown model ' + x.href);
    const frag = x.href.split('#')[1]; if (frag) assert.ok(new RegExp('id=["\']' + frag + '["\']').test(read(x.href.split('#')[0].split('?')[0] + 'index.html')), 'no #' + frag + ' on ' + x.href);
  }
  const lab = read('oc/models/lab.js'); for (const m of MODELS) assert.ok(new RegExp('\\b' + m + ':\\s*\\{').test(lab), 'model ' + m);
});

/* ---- the page itself, drawn in jsdom for every key ---- */
const PAGE = read('oc/topic/index.html');
const SCRIPTS = [...PAGE.matchAll(/<script src="(\/shared\/[^"?]+)\?v=\d+"( defer)?><\/script>/g)].map((m) => m[1]).filter((s) => !/ace-ui\.js|ace-tabs\.js/.test(s));
const INLINE = /<script>\n([\s\S]*?)<\/script>/.exec(PAGE)[1];
async function open(query, opts = {}) {
  const dom = new JSDOM(PAGE.replace(/<script[\s\S]*?<\/script>/g, ''), { url: 'https://labs.test/oc/topic/' + query, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = (q) => ({ matches: opts.wide ? /min-width/.test(q) : false, addListener() {}, addEventListener() {} });
  w.requestIdleCallback = (f) => f(); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
  w.fetch = (u) => { const f = String(u).split('?')[0]; return Promise.resolve(/^\/data\/(clips\/clips|ochem)\.json$/.test(f) ? { ok: true, json: () => Promise.resolve(JSON.parse(read(f.slice(1)))) } : { ok: false, status: 404 }); };
  if (opts.before) opts.before(w);
  for (const s of SCRIPTS) w.eval(read(s.slice(1)));
  // the browser fetches the other sections' board files on demand (AceBoard.ready); here they are simply loaded
  for (const f of w.AceBoard.files) if (!SCRIPTS.includes('/shared/boards/' + f + '.js')) w.eval(read('shared/boards/' + f + '.js'));
  w.eval(INLINE);
  await new Promise((r) => setTimeout(r, 30));
  return w;
}

test('the page loads only shared files that exist, and holds no topic words of its own', () => {
  assert.ok(SCRIPTS.includes('/shared/oc-topics.js') && SCRIPTS.includes('/shared/ace-clips.js') && SCRIPTS.includes('/shared/ace-board.js'));
  for (const s of SCRIPTS) assert.ok(fs.existsSync(path.join(ROOT, s)), s);
  assert.ok(!/Thibeaux|CARDIO|Markovnikov/.test(PAGE), 'topic words belong in shared/oc-topics.js');
});

test('every one of the 14 keys draws the full page, in order, with the draft tag', async () => {
  for (const t of T.list()) {
    const w = await open('?t=' + t.key), d = w.document, q = (s) => d.querySelectorAll(s);
    assert.strictEqual(d.querySelector('h1').textContent, t.name, t.key);
    assert.strictEqual(d.querySelector('.tp-asks').textContent, t.summary);
    assert.deepStrictEqual([...q('#page > section')].map((s) => s.id), ['must', 'like', 'see', 'watch', 'traps', 'practice', 'teach'], t.key);
    assert.strictEqual(q('#must .tp-must > li').length, t.mustKnow.length);
    assert.strictEqual(q('#like .tp-like > li').length, t.likeToKnow.length);
    assert.strictEqual(d.querySelector('#like details').open, false, 'Like to know is folded on a phone');
    assert.strictEqual(d.querySelector('#teach details').open, false, 'Teaching this topic is folded');
    assert.strictEqual(q('#traps .tp-trap').length, t.traps.length);
    assert.deepStrictEqual([...q('#see .tp-talk')].map((n) => n.getAttribute('data-board')), t.lessons.concat(t.boards), t.key);
    for (const n of q('#see .tp-talk')) assert.ok(n.querySelector('.tp-talk__art svg'), 'a drawn preview, not a text link');
    assert.ok(d.querySelector('#hero svg'), t.key + ' header board');
    assert.strictEqual(q('#see [data-model]').length, (t.models || []).length);
    assert.strictEqual(q('#teach .tp-teach > li').length, 5, t.key + ' teach steps');
    assert.ok(d.querySelector('#teach').textContent.includes(w.AceBoard.get(t.teach.open).predict.q.replace(/[_^]\{([^}]*)\}/g, '$1')), t.key + ' predict question');
    assert.deepStrictEqual([...q('#practice a')].map((a) => a.getAttribute('href')), ['/oc/?check=' + t.key, '/oc/?topic=' + t.key, '/repair/']);
    const tags = q('[data-draft]').length; assert.strictEqual(tags, t.status === 'draft' ? 4 : 0, t.key + ' draft tags');
    assert.ok(d.querySelector('#status [data-mastery]'), 'the hub mastery ring'); assert.ok(d.querySelector('#mastery [data-xp]'), 'the XP strip');
    assert.ok(/ of \d+ seen/.test(d.querySelector('#seen').textContent), 'seen count with the bank total');
    const text = d.querySelector('#page').textContent;
    assert.ok(!/[_^]\{/.test(text), t.key + ' raw chemistry marks on the page');
    assert.ok(!/\b(wrong|incorrect|failed)\b/i.test(text), t.key + ' banned word on the page');
    const watch = d.querySelector('#watch');
    if (t.clips.length) { assert.strictEqual(watch.hidden, false); assert.strictEqual(watch.getAttribute('data-clip-state'), 'soon', 'no clip is live yet: an honest coming note'); assert.strictEqual(q('#watch iframe, #watch button').length, 0); }
    else assert.strictEqual(watch.hidden, true, t.key + ' has no clip: nothing is shown');
    w.close();
  }
});

test('chemistry is drawn with real subscripts and superscripts', async () => {
  const w = await open('?t=mech-sne'), first = w.document.querySelectorAll('#must .tp-must__t')[1];
  assert.ok(first.querySelector('sub') && first.querySelector('sub').textContent === 'N');
  const w2 = await open('?t=stereo-rs'); assert.ok([...w2.document.querySelectorAll('#must sup')].some((n) => n.textContent === 'n'));
  w.close(); w2.close();
});

test('a wide screen opens Like to know; an unknown key shows the list of topics', async () => {
  const w = await open('?t=carbonyl', { wide: true }); assert.strictEqual(w.document.querySelector('#like details').open, true); assert.strictEqual(w.document.querySelector('#teach details').open, false); w.close();
  const w2 = await open('?t=not-a-topic'); assert.strictEqual(w2.document.querySelectorAll('.tp-pick a').length, 14); assert.strictEqual(w2.document.querySelector('.tp-pick a').getAttribute('href'), '/oc/topic/?t=mech-sne'); w2.close();
});

test('the page shows the student their own numbers from the hub storage, and adds no key of its own', async () => {
  const w = await open('?t=alkyne', { before: (win) => win.localStorage.setItem('ace.v1.mastery', JSON.stringify({ schema: 1, checks: { 'ochem|alkyne': { best: 5, last: 5, tries: 1, at: 1, mastered: 1 } } })) });
  assert.strictEqual(w.document.querySelector('#status [data-mastery]').getAttribute('data-mastery'), 'mastered');
  assert.strictEqual(w.document.querySelector('#status b').textContent, 'Mastered');
  const keys = []; for (let i = 0; i < w.localStorage.length; i++) keys.push(w.localStorage.key(i));
  assert.ok(keys.every((k) => /^ace\.v1\./.test(k) || k === 'acelabs.boards'), 'unexpected storage keys: ' + keys.join(', '));
  assert.ok(!/setItem\(/.test(INLINE), 'the page writes no storage of its own');
  w.close();
});

/* ---- the two wires ---- */
test('the hub links each topic name to its page and keeps Quick check and Practice', () => {
  const hub = read('oc/index.html'), js = read('shared/ace-hub.js');
  assert.ok(/<script src="\/shared\/oc-topics\.js\?v=\d+"><\/script>/.test(hub) && /topicHref:/.test(hub));
  assert.ok(/o\.topicHref/.test(js) && /data-topic-page/.test(js) && /data-check/.test(js) && /data-topic'/.test(js));
  assert.strictEqual(T.href('mech-sne', 'hub'), '/oc/topic/?t=mech-sne&from=hub');
});

test('after a miss the question shows "Learn it: <topic>" beside See it; after a right answer it does not', () => {
  const run = (pick) => {
    const dom = new JSDOM('<!doctype html><body class="aui"><div id="q"></div></body>', { url: 'https://labs.test/oc/?topic=mech-sne', runScripts: 'outside-only' }), w = dom.window;
    w.eval(read('shared/oc-topics.js')); w.eval(read('shared/ace-question.js'));
    const item = BANK.items.find((i) => i.topic === 'mech-sne');
    w.AceQuestion.mount(w.document.getElementById('q'), item, {});
    const wanted = pick === 'right' ? item.answer : (item.answer + 1) % item.choices.length;
    w.document.querySelectorAll('.aui-q__choice')[wanted].click();
    const chip = w.document.querySelector('.aui-q__conf .aui-chip'); if (chip) chip.click();
    [...w.document.querySelectorAll('button')].find((b) => /Check answer/.test(b.textContent)).click();
    return w.document.querySelector('a[data-learn]');
  };
  const a = run('miss');
  assert.ok(a, 'the Learn it link'); assert.strictEqual(a.textContent, 'Learn it: Substitution and elimination');
  assert.strictEqual(a.getAttribute('href'), '/oc/topic/?t=mech-sne&from=miss'); assert.strictEqual(a.target, '_blank');
  assert.strictEqual(run('right'), null);
  assert.strictEqual(T.get('mech-sne') && window.AceLearn.link({ section: 'gchem', topic: 'mech-sne' }), null, 'only OChem items get the link');
});
