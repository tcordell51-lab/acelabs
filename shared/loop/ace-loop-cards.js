/* ace-loop-cards.js : what a student gets after a miss in the mastery loop, chosen by why they missed.

   The five reasons are the shared ones (ace-question.js): know, trap, misread, time, changed.
   Per topic: the board, the lesson page, the one-line rule for each skill, and the shortcut.
   Sources: GuacaMOLE page and trap families (gc/guacamole/guac-walk.js); Thomas's reading habit and
   mastery rule (docs/ace-system-decisions.md); the carbonyl board (shared/boards). The line for
   "changed" is new here and still needs Thomas's OK.

   AceLoopCards.topic(section, topic) -> { name, board, page, pageName, rules, shortcut } or null
   AceLoopCards.fix(reason, item, picked) -> { reason, title, lines: [], twins: n, links: [{ text, href }] } */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.AceLoopCards = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var MOLE_FIX = {
    inverted: 'Into the pit you divide; out of the pit you multiply.',
    skip: 'Go into the pit first: two arrows, never one.',
    stop: 'Moles are halfway, so take the exit they asked for.',
    exit: 'Grams use molar mass, particles use 6.022 × 10²³, liters at STP use 22.4.',
    atoms: 'Count atoms per molecule before the last step.',
    pct: 'Mass of that element in one formula unit, over the whole molar mass, times 100.'
  };
  var TOPICS = {
    'gchem|mole-conv': {
      name: 'Mole Conversions', board: '/see/?b=mole-bridge', page: '/gc/guacamole/', pageName: 'GuacaMOLE',
      shortcut: 'GuacaMOLE: write the pit first. One arrow in, one arrow out.',
      lesson: {
        hook: 'GuacaMOLE: moles are the pit of the avocado. Everything goes through the pit.',
        picture: { src: '/gc/guacamole/img/board-phone.jpg', alt: 'GuacaMOLE trick board: an avocado whose pit is MOLES. Grams connect by molar mass, particles by 6.022 times 10 to the 23rd, liters of gas at STP by 22.4 L per mol.' },
        plain: 'A mole is just a count, like a dozen. A dozen is 12 of anything; a mole is 6.022 × 10²³ of anything.',
        rule: ['Grams and moles: use the molar mass. Into the pit you divide, out of the pit you multiply.', 'Particles and moles: use 6.022 × 10²³.', 'Liters of a gas at STP and moles: use 22.4 L/mol.'],
        example: { ask: 'How many molecules are in 22.0 g of CO₂ (44.0 g/mol)?', steps: ['Into the pit: 22.0 g ÷ 44.0 g/mol = 0.500 mol.', 'Out to particles: 0.500 × 6.022 × 10²³ = 3.01 × 10²³ molecules.'] }
      },
      rules: {
        g2mol: 'Grams to moles: divide by molar mass.',
        mol2g: 'Moles to grams: multiply by molar mass.',
        mol2part: 'Moles to particles: multiply by 6.022 × 10²³.',
        g2part: 'Grams to particles: into the pit (divide by molar mass), then out (multiply by 6.022 × 10²³).',
        g2atoms: 'Atoms of one element: into the pit, multiply by that element\'s subscript, then out to particles.',
        L2g: 'Gas liters at STP to grams: divide by 22.4 L/mol, then multiply by molar mass.',
        pct: 'Percent by mass: (subscript × atomic mass) ÷ molar mass × 100.',
        gc_mole_concept: 'Moles are the pit: grams, particles and liters at STP all go through it.',
        gc_stoichiometry: 'Use the coefficients only between moles of one substance and moles of another.',
        gc_empirical_molecular: 'Empirical formula: grams to moles for each element, then divide by the smallest.',
        gc_density_composition: 'Percent by mass: (subscript × atomic mass) ÷ molar mass × 100.',
        gc_balancing_equations: 'Balance atoms with coefficients, never by changing subscripts.'
      }
    },
    'ochem|carbonyl': {
      name: 'Carbonyl chemistry', board: '/see/?b=carbonyl', page: '/tools/ochem/#carbonyl', pageName: 'Aldehydes and ketones',
      shortcut: 'Find the carbonyl carbon first: the nucleophile always goes there.',
      lesson: {
        hook: 'One attack, two endings: the nucleophile always hits the carbonyl carbon. Then it either stays (addition) or kicks something out (substitution).',
        plain: 'A carbonyl is a carbon double-bonded to an oxygen, C=O. Oxygen pulls the electrons toward itself, so the carbon ends up slightly positive. Anything electron-rich (a nucleophile) goes after that carbon.',
        rule: ['Aldehydes and ketones: addition. The nucleophile adds, and after workup the oxygen becomes OH.', 'Acid derivatives (acid chlorides, esters, amides): substitution. The nucleophile adds, then a leaving group gets kicked out and C=O comes back.'],
        example: { ask: 'Acetaldehyde (CH₃CHO) reacts with CH₃MgBr, then dilute acid. What forms?', steps: ['Find the carbonyl carbon: it is the CHO carbon.', 'The Grignard adds its CH₃ there: an aldehyde, so this is addition.', 'Acid workup turns the O⁻ into OH: propan-2-ol, a secondary alcohol.'] }
      },
      rules: {
        oc_grignard: 'A Grignard adds its R group to the carbonyl carbon; acid workup gives the alcohol. Formaldehyde gives 1°, other aldehydes 2°, ketones 3°. Esters take two and give 3°.',
        oc_alpha_acidity: 'An alpha hydrogen sits on the carbon next to C=O. It is acidic because the enolate\'s negative charge spreads onto oxygen; between two carbonyls it is far more acidic.',
        oc_ketones_aldehydes: 'Aldehydes react faster than ketones: less crowding and one fewer alkyl group pushing electrons onto the carbonyl carbon.',
        oc_reduction_lialh4_nabh4: 'NaBH₄ reduces aldehydes and ketones only. LiAlH₄ also reduces esters and carboxylic acids to primary alcohols, and amides to amines.',
        oc_hemiacetals: 'One ROH gives a hemiacetal (OH and OR on one carbon). Acid, a second ROH and water removal give the acetal (two OR). Acetals survive base, so they protect carbonyls.',
        oc_imines_enamines: 'A primary amine gives an imine (C=N). A secondary amine gives an enamine, because nitrogen has no second H to lose.',
        oc_aldol_condensation: 'An enolate attacks another carbonyl to give a β-hydroxy carbonyl; heat removes water to give the α,β-unsaturated product.',
        oc_wittig: 'A phosphorus ylide swaps C=O for C=C; the oxygen leaves with phosphorus as triphenylphosphine oxide.',
        oc_claisen: 'An ester enolate attacks a second ester and kicks out alkoxide, giving a β-keto ester.'
      }
    }
  };
  var READ = ['What are they asking me?', 'What do I know?', 'What can I do with it?'];

  function topic(section, t) { return TOPICS[section + '|' + t] || null; }
  function ruleFor(T, item) { return (T && (T.rules[item.sub] || T.rules[item.skill])) || null; }

  function fix(reason, item, picked) {
    var T = topic(item.section, item.topic), rule = ruleFor(T, item), links = [];
    if (T) { links.push({ text: 'Open the board', href: T.board }); links.push({ text: T.pageName, href: T.page }); }
    var trap = item.traps && item.traps[picked], fam = item.fams && item.fams[picked];
    if (reason === 'know') return { reason: reason, title: 'Rebuild it', twins: 2, links: links,
      lines: [rule || item.why].concat(item.steps ? item.steps : []).filter(Boolean) };
    if (reason === 'trap') return { reason: reason, title: 'The trap you picked', twins: 2, links: links,
      lines: [trap || 'Look at the choice you picked: what would someone have to believe to pick it?', fam && MOLE_FIX[fam] ? MOLE_FIX[fam] : rule].filter(Boolean) };
    if (reason === 'misread') return { reason: reason, title: 'Read it the way the test wants', twins: 2, links: links,
      lines: ['Read the whole question first, then ask:'].concat(READ, ['Say the ask in your own words before you look at the choices.']) };
    if (reason === 'time') return { reason: reason, title: 'The shortcut', twins: 1, links: links,
      lines: [T ? T.shortcut : null, rule, 'Next round, do one of these untimed first, then at test pace.'].filter(Boolean) };
    return { reason: 'changed', title: 'Your first pick', twins: 1, links: links,
      lines: ['Change an answer only when you can name what is wrong with your first pick.', rule].filter(Boolean) };
  }
  var NAMES = { know: "Didn't know it", trap: 'Fell for a trap', misread: 'Misread it', time: 'Ran short on time', changed: 'Changed my answer' };
  return { topic: topic, fix: fix, REASONS: NAMES, TOPICS: TOPICS };
});
