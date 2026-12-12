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
    },
    'gchem|solutions': {
      name: 'Solutions and Concentration', board: '/see/?b=mole-bridge', page: '/tools/gchem/?night=2', pageName: 'Gen Chem Retold, night 2',
      shortcut: 'Molarity is moles over LITERS: turn mL into L before you divide.',
      lesson: {
        hook: 'Molarity is a party headcount: how many guests (moles) per room (liters).',
        plain: 'A solution is a solute dissolved in a solvent. Concentration says how much solute is packed into how much solution. Add water and the guests stay the same; the room just gets bigger.',
        rule: ['Molarity: M = moles of solute ÷ liters of solution.', 'Dilution: M₁V₁ = M₂V₂, because adding water does not change the moles.', 'Freezing and boiling point changes: ΔT = i × K × m, where i is how many particles each unit splits into (NaCl gives 2, CaCl₂ gives 3, glucose gives 1).'],
        example: { ask: '0.250 mol of NaCl is dissolved to make 500 mL of solution. Then 50.0 mL of it is diluted to 250 mL. What is the final molarity?', steps: ['Liters first: 500 mL = 0.500 L.', 'Molarity: 0.250 mol ÷ 0.500 L = 0.500 M.', 'Dilution: 0.500 M × 50.0 mL = M₂ × 250 mL, so M₂ = 0.100 M.'] }
      },
      rules: {
        gc_molarity_molality: 'Molarity is moles per liter of solution; molality is moles per kilogram of solvent.',
        gc_dilution: 'Dilution: M₁V₁ = M₂V₂. The moles of solute stay the same; only the water changes.',
        gc_colligative: 'ΔT = i × K × m. Count particles: NaCl gives 2, CaCl₂ gives 3, glucose gives 1. More particles, bigger change.',
        gc_solutions: 'Like dissolves like: polar dissolves polar, nonpolar dissolves nonpolar.'
      }
    },
    'gchem|gas-laws': {
      name: 'Gas Laws', board: '/see/?b=gases', page: '/gc/?topic=gas-laws', pageName: 'Gas Laws drill',
      shortcut: 'Cross out what is held still in PV = nRT. What is left is the law you need.',
      lesson: {
        hook: 'PV = nRT. Every other gas law is this one with some letters held still.',
        plain: 'Gas particles fly around and hit the walls of their container. Pressure is how hard and how often they hit. Heat them up and they move faster; squeeze them into less room and they hit more often.',
        rule: ['Always use kelvin: K = °C + 273.', 'Same gas, conditions change: P₁V₁/T₁ = P₂V₂/T₂. Cross out whatever stays the same.', 'Mixtures: each gas\'s partial pressure = its mole fraction × the total pressure.'],
        example: { ask: '2.00 mol of a gas fills a 10.0 L tank at 300 K. What is the pressure? (R = 0.0821 L·atm/(mol·K))', steps: ['Solve PV = nRT for P: P = nRT ÷ V.', 'P = 2.00 × 0.0821 × 300 ÷ 10.0.', 'P = 4.93 atm.'] }
      },
      rules: {
        gc_ideal_gas: 'PV = nRT with T in kelvin. Pick the R that matches your units: 0.0821 L·atm/(mol·K).',
        gc_gas_laws: 'P₁V₁/T₁ = P₂V₂/T₂ in kelvin. Cross out what is held constant before you solve.',
        gc_partial_pressure: 'Partial pressure = mole fraction × total pressure, and the partial pressures add up to the total.',
        gc_kinetic_molecular: 'Average kinetic energy depends only on temperature. At the same temperature, lighter gases move faster.'
      }
    },
    'gchem|ph-basics': {
      name: 'Acid-Base: pH/pOH/Ka/Kb', board: '/see/?b=acid-base', page: '/tools/gchem/?night=13', pageName: 'Gen Chem Retold, night 13',
      shortcut: 'A strong acid at 1 × 10⁻ⁿ M has pH n. Then pOH is 14 minus that.',
      lesson: {
        hook: 'pH is a countdown: every step down means 10 times more acid.',
        plain: 'pH measures how much H⁺ is floating around. Lots of H⁺ means low pH (acidic), very little means high pH (basic), and 7 is neutral at 25°C.',
        rule: ['pH = −log[H⁺], and pH + pOH = 14 at 25°C.', 'Strong acids split all the way, so [H⁺] equals the acid concentration.', 'Weak acids: bigger Ka (smaller pKa) means a stronger acid. For a conjugate pair, Ka × Kb = 1.0 × 10⁻¹⁴.'],
        example: { ask: 'What are the pH and pOH of 0.010 M HCl at 25°C?', steps: ['HCl is a strong acid, so [H⁺] = 0.010 M = 1 × 10⁻² M.', 'pH = −log(1 × 10⁻²) = 2.', 'pOH = 14 − 2 = 12.'] }
      },
      rules: {
        gc_ph_poh: 'pH = −log[H⁺], pOH = −log[OH⁻], and pH + pOH = 14 at 25°C.',
        gc_ka_kb: 'Bigger Ka means a stronger acid; pKa = −log Ka. For a conjugate pair, Ka × Kb = 1.0 × 10⁻¹⁴ at 25°C.',
        gc_bronsted_lewis: 'Brønsted acids donate H⁺ and bases accept it. Lewis acids accept an electron pair and bases donate one.'
      }
    },
    'bio|membranes': {
      name: 'Membranes and transport', board: '/see/?b=cell-membrane', page: '/tools/bio-retold/?night=3', pageName: 'Bio Retold, night 3',
      shortcut: 'Ask two things: is it moving down its gradient, and can it cross the oily middle on its own?',
      lesson: {
        hook: 'The membrane is a bouncer: small, nonpolar molecules walk right in. Everyone else needs a door, and going against the crowd costs energy.',
        plain: 'A cell membrane is two layers of phospholipids with an oily, water-hating middle. Things that dissolve in oil slip through. Ions and big polar molecules need a protein channel or carrier.',
        rule: ['Down the gradient, no energy: passive (simple diffusion, or facilitated through a channel or carrier).', 'Against the gradient: active. The Na⁺/K⁺ pump uses ATP to move 3 Na⁺ out and 2 K⁺ in.', 'Water moves toward more solute. Hypertonic outside: the cell shrinks. Hypotonic outside: it swells.'],
        example: { ask: 'Red blood cells are dropped into pure water. What happens?', steps: ['Pure water has less solute than the inside of the cell, so the outside is hypotonic.', 'Water moves toward more solute, so it rushes into the cells.', 'The cells swell and can burst (hemolysis).'] }
      },
      rules: {
        bio_membrane_transport: 'Down the gradient is passive, against it costs energy. Water moves toward more solute: hypertonic outside shrinks the cell, hypotonic outside swells it.'
      }
    },
    'bio|krebs-etc': {
      name: 'Krebs cycle and electron transport', board: '/see/?b=respiration', page: '/tools/bio-retold/?night=4', pageName: 'Bio Retold, night 4',
      shortcut: 'Krebs: matrix. ETC: inner membrane. Oxygen: the very last stop.',
      lesson: {
        hook: 'Krebs loads the delivery trucks (NADH and FADH₂). The electron transport chain unloads them to make most of the ATP.',
        plain: 'After glycolysis, pyruvate goes into the mitochondria. The Krebs cycle strips its carbons off as CO₂ and stores the energy in NADH and FADH₂. Those carriers then drop their electrons at the electron transport chain.',
        rule: ['Krebs cycle: in the mitochondrial matrix. Each acetyl-CoA gives 3 NADH, 1 FADH₂, 1 ATP (or GTP) and 2 CO₂.', 'The ETC sits in the inner membrane and pumps H⁺ into the intermembrane space.', 'H⁺ flows back through ATP synthase to make ATP. Oxygen is the final electron acceptor and becomes water.'],
        example: { ask: 'Cyanide blocks Complex IV of the ETC. Why does ATP production crash?', steps: ['Complex IV hands electrons to oxygen.', 'Blocked there, electrons back up and the chain stops pumping H⁺.', 'With no H⁺ gradient, ATP synthase cannot make ATP.'] }
      },
      rules: {
        bio_krebs: 'Krebs runs in the matrix. Per acetyl-CoA: 3 NADH, 1 FADH₂, 1 ATP or GTP and 2 CO₂.',
        bio_etc_oxphos: 'The ETC pumps H⁺ out of the matrix; ATP synthase uses the flow back in to make ATP. Oxygen takes the electrons at the end and becomes water.'
      }
    },
    'bio|enzymes': {
      name: 'Enzymes', board: null, page: '/tools/bio/bio-cell.html#node-enzymes', pageName: 'Enzymes on the cell map',
      shortcut: 'More substrate fixes it? Competitive. Vmax drops? Noncompetitive.',
      lesson: {
        hook: 'Enzymes lower the hill, not the finish line. Activation energy drops; ΔG stays the same.',
        plain: 'Enzymes are catalysts, mostly proteins. They speed up a reaction by holding the substrate in just the right spot, and they come out unchanged at the end.',
        rule: ['Km is the substrate concentration at half of Vmax. Lower Km means the enzyme grabs its substrate more tightly.', 'Competitive inhibitor: fights for the active site. Km goes up, Vmax stays the same.', 'Noncompetitive inhibitor: binds somewhere else. Vmax goes down, Km stays the same.'],
        example: { ask: 'An inhibitor slows an enzyme, but adding lots of substrate brings Vmax all the way back. What kind of inhibitor is it?', steps: ['Extra substrate can only win if it is competing for the same spot.', 'So the inhibitor sits in the active site.', 'Competitive: Km goes up, Vmax is unchanged.'] }
      },
      rules: {
        bio_enzymes: 'Enzymes lower activation energy, not ΔG. Competitive inhibitors raise Km with the same Vmax; noncompetitive inhibitors lower Vmax with the same Km.'
      }
    },
    'ochem|mech-sne': {
      name: 'Substitution and elimination', board: '/see/?b=sn-e-decide', page: '/oc/?topic=mech-sne', pageName: 'Substitution and elimination drill',
      shortcut: 'Look at the carbon first (methyl, 1°, 2°, 3°), then the reagent, then the solvent.',
      lesson: {
        hook: 'Read the carbon first, then the reagent. Those two pick the path almost every time.',
        plain: 'An alkyl halide has a leaving group stuck to a carbon. Either a nucleophile swaps in for it (substitution) or a base pulls off a nearby H and a double bond forms (elimination).',
        rule: ['SN2: one step, backside attack, inversion. Best at methyl and primary carbons with a strong nucleophile in a polar aprotic solvent.', 'SN1 and E1: the leaving group goes first to make a carbocation. Best at tertiary carbons in a polar protic solvent; heat pushes toward E1.', 'E2: one step with a strong base. A bulky base like t-BuOK favors elimination.'],
        example: { ask: '1-Bromobutane reacts with NaCN in DMSO. Which mechanism, and what forms?', steps: ['Primary carbon: SN1 is out, because a primary carbocation is too unstable.', 'CN⁻ is a strong nucleophile and DMSO is polar aprotic: SN2.', 'CN replaces Br in one step: pentanenitrile, CH₃CH₂CH₂CH₂CN.'] }
      },
      rules: {
        oc_sn_e_solvent: 'Polar aprotic solvents (DMSO, DMF, acetone) favor SN2. Polar protic solvents (water, alcohols) stabilize carbocations and favor SN1 and E1.',
        oc_sn2_mechanism: 'SN2 is one step: backside attack and inversion. Rate depends on both the substrate and the nucleophile; methyl and primary are fastest.',
        oc_e2_mechanism: 'E2 is one step: a strong base pulls an H anti to the leaving group. A bulky base gives the less substituted alkene.',
        oc_sub_elim: 'Tertiary with a strong base: E2. Tertiary with a weak nucleophile: SN1 or E1. Primary with a strong nucleophile: SN2, unless the base is bulky.',
        oc_sn1_mechanism: 'SN1: the leaving group leaves first, giving a flat carbocation. The nucleophile adds from either face, so a stereocenter racemizes.'
      }
    },
    'ochem|ab-ochem': {
      name: 'Acids and bases in OChem', board: '/see/?b=pka-ladder', page: '/tools/organic/?night=1', pageName: 'OChem Retold, night 1',
      shortcut: 'Draw the conjugate base and ask where the negative charge sits and how spread out it is.',
      lesson: {
        hook: 'A strong acid leaves behind a comfortable conjugate base. Find where the negative charge ends up, and ask how happy it is there.',
        plain: 'An acid gives away H⁺ and leaves a negative charge behind. The more stable that leftover base is, the more willing the acid was to let go. Lower pKa means a stronger acid.',
        rule: ['Lower pKa, stronger acid. Each pKa unit is a factor of 10.', 'What stabilizes the charge: a bigger or more electronegative atom, resonance, nearby electron-withdrawing groups, and more s character (sp beats sp² beats sp³).', 'Equilibrium favors the side with the weaker acid.'],
        example: { ask: 'Which is more acidic: ethanol or acetic acid?', steps: ['Draw both conjugate bases: ethoxide and acetate.', 'Ethoxide keeps the charge on one oxygen. Acetate spreads it over two oxygens by resonance.', 'Acetate is more stable, so acetic acid is more acidic (pKa about 5, versus about 16 for ethanol).'] }
      },
      rules: {
        oc_amine_basicity: 'Amines are basic because of the nitrogen lone pair. Alkyl groups raise basicity; resonance, as in aniline or amides, ties up the lone pair and lowers it.',
        oc_pka: 'Lower pKa means a stronger acid, and each unit is a factor of 10. Equilibrium favors the weaker acid.',
        oc_inductive_resonance_acidity: 'Resonance and nearby electron-withdrawing groups stabilize the conjugate base and lower pKa. The closer the group, the bigger the effect.',
        oc_acidity_stability: 'The more stable the conjugate base, the stronger the acid.'
      }
    },
    'qr|pct-of': {
      name: 'Percent of a number', board: '/see/?b=number-line', page: '/tools/qr-retold/?night=4', pageName: 'QR Retold, night 4',
      shortcut: 'Build it from 10%: move the decimal one place, then halve or double.',
      lesson: {
        hook: '"Of" means times. "Percent" means out of 100.',
        plain: 'A percent is just a fraction of 100. So 15% is 15 out of 100, which is 0.15. To take a percent of a number, turn the percent into a decimal and multiply.',
        rule: ['Percent to decimal: move the decimal two places left (15% = 0.15).', '10% is the number with its decimal moved one place. 5% is half of that, 20% is double.', 'x% of y equals y% of x: 4% of 50 is the same as 50% of 4.'],
        example: { ask: 'What is 15% of 80?', steps: ['10% of 80 = 8.', '5% is half of that: 4.', '15% = 8 + 4 = 12.'] }
      },
      rules: {
        qr_percentages: 'Turn the percent into a decimal and multiply, or build it from 10% and 1%.'
      }
    },
    'qr|rate-time': {
      name: 'Distance, rate and time', board: '/see/?b=algebra-setup', page: '/tools/qr-retold/?night=7', pageName: 'QR Retold, night 7',
      shortcut: 'Write D = RT for each mover, line up the units, then add or subtract rates.',
      lesson: {
        hook: 'D = RT. Say it like "dirt": distance is rate times time.',
        plain: 'Every motion problem is one formula. Cover the one you want and the other two tell you what to do: D = R × T, R = D ÷ T, T = D ÷ R.',
        rule: ['Units must match: miles per hour goes with hours, so minutes ÷ 60 first.', 'Moving toward each other: add the speeds. Chasing in the same direction: subtract them.', 'Average speed = total distance ÷ total time, never the average of the two speeds.'],
        example: { ask: 'Two trains start 300 miles apart and head toward each other at 70 mph and 80 mph. How long until they meet?', steps: ['Toward each other, so add the speeds: 70 + 80 = 150 mph.', 'T = D ÷ R = 300 ÷ 150.', 'They meet in 2 hours.'] }
      },
      rules: {
        qr_rate_problems: 'D = RT with matching units. Add speeds when moving toward each other; subtract when one chases the other.'
      }
    }
  };
  var READ = ['What are they asking me?', 'What do I know?', 'What can I do with it?'];

  function topic(section, t) { return TOPICS[section + '|' + t] || null; }
  function ruleFor(T, item) { return (T && (T.rules[item.sub] || T.rules[item.skill])) || null; }

  function fix(reason, item, picked) {
    var T = topic(item.section, item.topic), rule = ruleFor(T, item), links = [];
    if (T) { if (T.board) links.push({ text: 'Open the board', href: T.board }); if (T.page) links.push({ text: T.pageName, href: T.page }); }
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
