/* oc-relearn.js : the relearn data for one OChem topic, Substitution and elimination (2026-12-07).
   The pilot for "a miss is a diagnosis": every served question of the topic is tagged with the
   must-know it tests, and every wrong choice with the must-know a student has broken by picking
   it. shared/ace-relearn.js reads this and runs the path.

   status: 'draft' until Thomas approves the tags and the path. While it is 'draft' nothing here is
   shown to a visitor: no button, no status, no storage. '?preview=relearn' on /oc/ or /oc/topic/
   turns the path on for that tab so it can be reviewed. The only other value is 'approved'.

   Must-know ids are the ones in shared/oc-topics.js (mech-sne: sne-mk1 .. sne-mk7).

   questions[<item id in data/ochem.json>]:
     tests       the one must-know the question tests
     also        a second must-know, only where the question cannot be solved without it
     format      what the item is today: words | predict-product | pick-reagent | mechanism-step |
                 rank | name-assign | relationship | energy-diagram | multi-step | lab
     level       1 one step, direct  |  2 standard  |  3 two ideas combined
     gaps        for each wrong choice (by letter), what picking it says:
                   'sne-mk3'                                the must-know it breaks
                   { mk: 'sne-mk3', confidence: 'low' }     the same, as a judgment call
                   { other: 'two to five words' }           it is not about a must-know
     step        the line of the question's walk-through that states the must-know (copied from
                 scripts/bank/out/ochem-explanations-standard.json, bold marks removed)
     confidence  'low' when the tests tag itself is a judgment call; note says why

   The questions written for the pilot are not here: they wait for approval in
   scripts/bank/ochem-depth.json ("new") and reach the path, in preview only, through
   drafts (built by scripts/build-oc-relearn.mjs).

   AceOcRelearn.get(topic), .list(), .validate(topicsApi, bankItems)
   Loads in the browser and in node (tests/visuals/oc-relearn.test.js). */
(function (root) {
  'use strict';

  function low(mk) { return { mk: mk, confidence: 'low' }; }
  function other(label) { return { other: label }; }

  var FORMATS = ['words', 'predict-product', 'pick-reagent', 'mechanism-step', 'rank', 'name-assign', 'relationship', 'energy-diagram', 'multi-step', 'lab'];

  var SNE = {
    topic: 'mech-sne', section: 'ochem', status: 'draft',
    bank: '/data/ochem.json',
    drafts: '/data/oc-relearn/mech-sne-drafts.json',
    /* the board "Show me the idea" opens for a card, when it is not the topic's own first board */
    boards: { 'sne-mk4': 'sn2-e2-shape', 'sne-mk7': 'sn2-e2-shape' },
    questions: {
      'oc:OC_mec001': { tests: 'sne-mk4', format: 'predict-product', level: 2,
        gaps: { B: 'sne-mk3', C: 'sne-mk4', D: other('answered a different question'), E: other('no real misconception') },
        step: 'Water adds to either face about equally.' },
      'oc:OC_mec002': { tests: 'sne-mk5', format: 'mechanism-step', level: 1,
        gaps: { A: 'sne-mk3', C: low('sne-mk5'), D: other('invented a mechanism step'), E: 'sne-mk5' },
        step: 'Rate depends on [RX] and [CN-]: second order.' },
      'oc:OC_mec003': { tests: 'sne-mk3', format: 'words', level: 1,
        gaps: { B: 'sne-mk3', C: other('weak base called strong'), D: other('wrong reaction class'), E: other('wrong reaction class') },
        step: 'Substrate is tertiary: the back side is blocked.' },
      'oc:OC_mec004': { tests: 'sne-mk4', format: 'predict-product', level: 2,
        gaps: { B: 'sne-mk4', C: 'sne-mk2', D: other('chose elimination'), E: other('invented a neighboring group') },
        step: 'HS- attacks 180 degrees from the C-Br bond.' },
      'oc:OC_mec005': { tests: 'sne-mk6', format: 'predict-product', level: 2,
        gaps: { A: low('sne-mk6'), B: other('strong base, no cation'), C: 'sne-mk6', E: other('strong base, no cation') },
        step: 'The internal beta H is crowded; the terminal CH3 is open.' },
      'oc:OC_mec008': { tests: 'sne-mk3', format: 'words', level: 1,
        gaps: { A: 'sne-mk3', C: other('weak base called strong'), D: other('wrong reaction class'), E: other('wrong reaction class') },
        step: 'Substrate is tertiary; methanol is protic and weak.' },
      'oc:OC_mec009': { tests: 'sne-mk2', format: 'words', level: 2,
        gaps: { B: 'sne-mk3', C: other('weak base called strong'), D: 'sne-mk2', E: other('wrong reaction class') },
        step: 'One cation, two fates.' },
      'oc:OC_mec010': { tests: 'sne-mk5', format: 'words', level: 2, confidence: 'low',
        note: 'The card names the S_{N}1 and S_{N}2 rate laws; this item asks the same idea of E1 and E2.',
        gaps: { A: 'sne-mk5', B: 'sne-mk5', D: 'sne-mk5', E: 'sne-mk5' },
        step: 'E2 is one concerted step: base, C-H and C-Br together.' },
      'oc:OC_mec011': { tests: 'sne-mk5', format: 'words', level: 1, confidence: 'low',
        note: 'The card names the S_{N}1 and S_{N}2 rate laws; this item reads an E2 rate law.',
        gaps: { B: 'sne-mk5', C: other('out of place mechanism'), D: 'sne-mk5', E: other('wrong reaction class') },
        step: 'Both substrate and base are in the slow step.' },
      'oc:OC_mec012': { tests: 'sne-mk5', also: 'sne-mk2', format: 'mechanism-step', level: 1,
        gaps: { B: 'sne-mk5', C: low('sne-mk2'), D: 'sne-mk5', E: other('invented a mechanism step') },
        step: 'Rate = k[RX]: only the substrate is in the slow step.' },
      'oc:OC_mec019': { tests: 'sne-mk4', format: 'predict-product', level: 1,
        gaps: { A: 'sne-mk4', B: low('sne-mk4'), C: other('misread the question'), E: other('wrong stereo term') },
        step: 'Water adds to both faces about equally.' },
      'oc:OC_mec022': { tests: 'sne-mk3', also: 'sne-mk5', format: 'words', level: 2,
        gaps: { A: 'sne-mk3', B: other('nucleophile called a base'), C: 'sne-mk3', E: other('wrong reaction class') },
        step: 'Primary iodide: no stable cation, so no SN1 or E1.' },
      'oc:OC_mec023': { tests: 'sne-mk6', format: 'words', level: 1,
        gaps: { A: low('sne-mk6'), B: other('strong base, no cation'), D: 'sne-mk6', E: other('wrong reaction class') },
        step: 'The terminal CH3 hydrogens are easiest to reach.' },
      'oc:OC_mec024': { tests: 'sne-mk5', format: 'mechanism-step', level: 2,
        gaps: { B: low('sne-mk3'), C: other('answered with elimination'), D: 'sne-mk5', E: other('shift comes after ionization') },
        step: 'Rate = k[RX]: only the substrate is in the slow step.' },
      'oc:OC_mec027': { tests: 'sne-mk2', format: 'words', level: 2,
        gaps: { A: 'sne-mk3', B: other('weak base called strong'), D: 'sne-mk2', E: other('no real misconception') },
        step: 'Cl leaves: one tertiary carbocation.' },
      'oc:OC_mec028': { tests: 'sne-mk4', format: 'words', level: 1,
        gaps: { A: low('sne-mk4'), B: 'sne-mk4', C: other('misread the question'), E: other('invented a neighboring group') },
        step: 'Three groups flip: (R) becomes (S).' },
      'oc:OC_mec030': { tests: 'sne-mk4', also: 'sne-mk5', format: 'words', level: 3,
        gaps: { A: 'sne-mk5', C: 'sne-mk4', D: other('misread the question'), E: low('sne-mk4') },
        step: 'Each I- attack is an SN2: one molecule inverts, S to R.' },
      'oc:OC_lf001': { tests: 'sne-mk4', also: 'sne-mk5', format: 'predict-product', level: 3,
        gaps: { A: 'sne-mk5', B: 'sne-mk5', C: other('misread the question'), D: 'sne-mk4' },
        step: 'The carbon flips.' },
      'oc:OC_lf009': { tests: 'sne-mk2', format: 'words', level: 3, confidence: 'low',
        note: 'The item turns on a carbocation shift, which is on the like-to-know list. The carbocation card is the nearest must-know.',
        gaps: { A: 'sne-mk5', C: other('out of place mechanism'), D: other('wrong reaction class'), E: other('wrong rearrangement type') },
        step: 'Cl leaves: a secondary cation next to a quaternary carbon.' },
      'oc:OC_xp001': { tests: 'sne-mk4', format: 'words', level: 3, confidence: 'low',
        note: 'Neighboring-group participation is not on the must-know list. Backside attack is the nearest card, and none of the other choices breaks one.',
        gaps: { A: other('missed the neighboring group'), C: other('wrong reaction class'), D: other('wrong reaction class'), E: other('missed the bridged ion') },
        step: 'The Br on C3 pushes in from the back: bromonium ion.' },
      'oc:OC_xp013': { tests: 'sne-mk1', format: 'rank', level: 2, confidence: 'low',
        note: 'An E2 rate order is not on the must-know list. It is solved by classing each carbon that holds the leaving group, so it sits under the first card.',
        gaps: { A: other('used the SN2 order'), C: other('partial order'), D: low('sne-mk1'), E: other('partial order') },
        step: 'E2 rate rises with substitution.' }
    }
  };

  var TOPICS = [SNE], BY = {};
  TOPICS.forEach(function (t) { BY[t.topic] = t; });
  var LETTERS = ['A', 'B', 'C', 'D', 'E'];

  function get(topic) { return BY[String(topic || '')] || null; }
  function list() { return TOPICS.slice(); }
  /* one gap tag, read: { mk, low } for a must-know, { other } for anything else, null when absent */
  function gap(g) {
    if (typeof g === 'string' && g) return { mk: g, low: false };
    if (g && typeof g.mk === 'string') return { mk: g.mk, low: g.confidence === 'low' };
    if (g && typeof g.other === 'string') return { other: g.other };
    return null;
  }

  /* problems with the data, [] when clean. topics: shared/oc-topics.js; bank: the served items. */
  function validate(topics, bank) {
    var p = [];
    TOPICS.forEach(function (t) {
      var k = t.topic, ids = {};
      if (t.status !== 'draft' && t.status !== 'approved') p.push(k + ': status must be draft or approved');
      (topics && topics.mustKnow ? topics.mustKnow(k) : []).forEach(function (m) { ids[m.id] = 1; });
      if (!Object.keys(ids).length) p.push(k + ': the topic has no must-know ids');
      var served = (bank || []).filter(function (it) { return it.topic === k; });
      served.forEach(function (it) { if (!t.questions[it.id]) p.push(k + ': served item ' + it.id + ' has no tags'); });
      Object.keys(t.questions).forEach(function (id) {
        var q = t.questions[id], it = served.filter(function (x) { return x.id === id; })[0];
        if (bank && !it) { p.push(id + ': tagged but not a served item of ' + k); return; }
        if (!ids[q.tests]) p.push(id + ': tests names no must-know');
        if (q.also && (!ids[q.also] || q.also === q.tests)) p.push(id + ': also must be a different must-know');
        if (FORMATS.indexOf(q.format) < 0) p.push(id + ': unknown format ' + q.format);
        if ([1, 2, 3].indexOf(q.level) < 0) p.push(id + ': level is 1, 2 or 3');
        if (q.confidence && (q.confidence !== 'low' || !q.note)) p.push(id + ': a low-confidence tag says why in note');
        if (!q.step) p.push(id + ': no walk-through step');
        var n = it ? it.choices.length : 5, key = it ? it.answer : -1;
        for (var i = 0; i < n; i++) {
          var g = gap((q.gaps || {})[LETTERS[i]]);
          if (i === key) { if (g) p.push(id + ': a gap on the keyed choice ' + LETTERS[i]); continue; }
          if (!g) { if (it) p.push(id + ': choice ' + LETTERS[i] + ' is not the key and has no gap'); continue; }
          if (g.mk && !ids[g.mk]) p.push(id + ': gap ' + LETTERS[i] + ' names no must-know');
          if (g.other != null) { var w = g.other.trim().split(/\s+/).length; if (w < 2 || w > 5) p.push(id + ': the other label on ' + LETTERS[i] + ' is 2 to 5 words'); }
        }
      });
    });
    return p;
  }

  var api = { version: 1, FORMATS: FORMATS, LETTERS: LETTERS, get: get, list: list, gap: gap, validate: validate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.AceOcRelearn = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
