/* oc-topics.js : the OChem topic pages, as data (2026-12-07). One entry per hub topic; the page
   /oc/topic/?t=<key> draws every entry with the same template (oc/topic/index.html).

   Where the words come from. Every line is drawn from material already in the repo or in class:
     - the 19 OChem Chalk Talk boards (shared/boards/oc.js, oc2.js, oc3.js)
     - the OChem question bank's own worked reasons (data/ochem.json)
     - the trap families Thomas approved on 2026-11-17 (names and fixes)
     - Thomas's crash course boards and trick list (OChem class of Dec 2). A line that is his own
       wording carries src: 'class' and is shown with a small "From class" tag. Nothing else is
       attributed to him, and no new mnemonic is written in his name.

   status: every topic is 'draft' until Thomas approves it; the page shows a "Draft, in review" tag
   on the content blocks while it is. The only other value is 'approved' (tests/oc-topics/ holds that).

   Markup in the text: _{...} is a subscript and ^{...} a superscript (the board kit's own marks),
   so S_{N}2, H_{2}O, CN^{-} and 2^{n} draw properly. Plain ASCII otherwise.

   Shape of a topic:
     key, name, status, summary        one plain sentence on what the DAT asks
     mustKnow[4..7], likeToKnow[2..5]  a string, or { t, src: 'class' }. A must-know may also carry
                                       id (stable, for the relearn path) and prereq (another id)
     traps[3..5]                       { name, looks, why }: the tempting choice and why it fails
     lessons[]                         Chalk Talk ids (boards in the crash-course list at /oc/chalk/)
     boards[]                          other whiteboards worth opening for this topic
     models[], tools[]                 { label, href }: 3D models, wheels and labs that exist today
     clips[]                           ids in /data/clips/clips.json whose labsTopics name this topic
     teach                             { open: board id, mix: [i, j] into mustKnow, tip, drill }
                                       the tutor's 15 minutes, built only from what is on the page

   AceOcTopics.get(key), .list(), .text(s) (markup removed), .href(key), .validate()
   AceOcTopics.mustKnow(key): [{ id, t, src, prereq, n }] for the must-knows that carry an id
   AceLearn.link(item): the "Learn it" link the question component shows after a miss.
   Loads in the browser and in node (tests/oc-topics/). */
(function (root) {
  'use strict';

  function c(t) { return { t: t, src: 'class' }; }
  /* a must-know with a stable id (the relearn path tags questions with it, shared/oc-relearn.js).
     prereq: the id of the one must-know this one stands on, when it truly does. */
  function mk(id, x, prereq) {
    var o = typeof x === 'string' ? { t: x } : { t: x.t, src: x.src };
    o.id = id; if (prereq) o.prereq = prereq; return o;
  }
  var WHEEL = '/tools/ochem/?game=wheel&wheel=';

  var TOPICS = [
    {
      key: 'mech-sne', name: 'Substitution and elimination', status: 'draft',
      summary: 'The DAT hands you a carbon and a reagent and asks which of the four paths runs, and what comes out.',
      mustKnow: [
        mk('sne-mk1', c('Ring the carbon holding the leaving group before you read the reagent.')),
        mk('sne-mk2', c('The carbocation is the key. S_{N}1 and E1 form one. S_{N}2 never does.')),
        mk('sne-mk3', c('Tertiary kills S_{N}2. Primary never makes a carbocation: no S_{N}1, no E1.'), 'sne-mk1'),
        mk('sne-mk4', 'S_{N}2 attacks from the back and flips the center. A flat carbocation comes out racemic.', 'sne-mk2'),
        mk('sne-mk5', c('The number is the rate: S_{N}1 rate = k[RX]. S_{N}2 rate = k[RX][Nu].'), 'sne-mk2'),
        mk('sne-mk6', c('Thibeaux (t-BuOK): big, grabs the outside H, Hofmann. Naomi (NaOMe, NaOEt): small, inside H, Zaitsev.')),
        mk('sne-mk7', 'E2 needs the H and the leaving group anti, 180 degrees apart. In a ring: both axial.')
      ],
      likeToKnow: [
        c('Solvent: polar protic (water, alcohol) goes with S_{N}1. Polar aprotic (DMSO, acetone) goes with S_{N}2.'),
        c('Cross out the metal: NaN_{3} is just N_{3}^{-}, NaOEt is EtO^{-}.'),
        'Tertiary with a weak nucleophile gives S_{N}1 and E1 together. Heat tips it toward E1.',
        'A carbocation next to a more substituted carbon can shift a hydride or a methyl first.',
        c('Energy diagram: S_{N}2 is one hump. S_{N}1 is two, with the carbocation in the valley.')
      ],
      traps: [
        { name: 'S_{N}2 at a tertiary carbon', looks: 'A strong nucleophile, so the choice says S_{N}2.', why: 'Three groups block the back side. Tertiary never does S_{N}2.' },
        { name: 'Zaitsev with a bulky base', looks: 'The more substituted alkene, as usual.', why: 'Thibeaux cannot fit inside. He takes the outside H: Hofmann.' },
        { name: 'Forgot the flip', looks: 'The same R or S letter after S_{N}2.', why: 'Backside attack inverts the center. Check the new group took the old rank, then write the letter.' },
        { name: 'Read the name as the step count', looks: 'S_{N}1 is one step and S_{N}2 is two.', why: 'Backwards. The 1 and 2 count the molecules in the slow step.' },
        { name: 'A clean flip from a carbocation', looks: 'S_{N}1 drawn with full inversion.', why: 'The carbocation is flat. Both faces get attacked: racemic.' }
      ],
      lessons: ['sn-e-decide', 'sn2-e2-shape'], boards: ['arrow-pushing'],
      models: [{ label: 'S_{N}2 in 3D', href: '/oc/models/?m=sn2' }, { label: 'E2 in 3D', href: '/oc/models/?m=e2' }],
      tools: [{ label: 'The Two Decisions', href: '/tools/ochem/decide/' }, { label: 'Alkyl halide wheel', href: WHEEL + 'halide' }],
      clips: ['ochem-chapter-sne'],
      teach: { open: 'sn-e-decide', mix: [5, 3], tip: 'Call out a base and have them answer Thibeaux or Naomi, then inversion or racemic.', drill: 'check' }
    },
    {
      key: 'stereo-rs', name: 'Stereochemistry', status: 'draft',
      summary: 'The DAT asks you to call R or S, count stereoisomers, and say how two drawings are related.',
      mustKnow: [
        c('Rank the four groups by atomic number. Tie on the first atom? Go one atom out.'),
        'Trace 1 to 2 to 3. Clockwise is R. Counterclockwise is S.',
        c('H on a dash: keep it. H on a wedge: flip it.'),
        c('Every center flips: enantiomers. Even one stays: diastereomers.'),
        'Meso: stereocenters with a mirror line inside. Achiral, so it does not rotate light.',
        c('2^{n} is the maximum number of stereoisomers. A meso form merges two of them.'),
        'A 50:50 mix of enantiomers is racemic: the two rotations cancel to zero.'
      ],
      likeToKnow: [
        'E or Z: pick the higher group on each alkene carbon. Same side is Z. Opposite sides is E.',
        'Enantiomers share boiling point, melting point and solubility. Diastereomers do not.',
        'Cis and trans alkenes are diastereomers of each other.',
        c('Chairs: biggest group equatorial first. A ring flip swaps the slot, never the face.'),
        'Newman: staggered is lower than eclipsed, and the big groups want to be anti.'
      ],
      traps: [
        { name: 'H on the wedge', looks: 'Clockwise on paper, so the choice says R.', why: 'The lowest group points at you. Flip it: S.' },
        { name: 'Called it a mirror image too early', looks: 'Two drawings with one center changed: enantiomers.', why: 'Check each center. One stayed, so they are diastereomers.' },
        { name: 'Meso counted as chiral', looks: 'It has two stereocenters, so it must rotate light.', why: 'The mirror line inside cancels it. Meso is achiral.' },
        { name: 'A meso form hiding in 2^{n}', looks: 'Two centers, so four stereoisomers.', why: '2^{n} is only the maximum. A meso form merges two: three.' },
        { name: 'Ranked by size', looks: 'A long carbon chain placed above OH.', why: 'The first atom decides. O beats C, however long the chain is.' }
      ],
      lessons: ['stereo'], boards: ['chair-flip', 'newman'],
      models: [{ label: 'A stereocenter in 3D', href: '/oc/models/?m=stereo' }, { label: 'Chair flip in 3D', href: '/oc/models/?m=chair' }, { label: 'Newman in 3D', href: '/oc/models/?m=newman' }],
      tools: [{ label: 'Chirality Bench', href: '/games/chirality/' }, { label: '3D beside the drawing', href: '/oc/3d/' }],
      clips: ['ochem-chapter-stereo'],
      teach: { open: 'stereo', mix: [2, 3], tip: 'Draw one center twice, H on a dash and H on a wedge, then flip one center of a pair and ask what they are now.', drill: 'check' }
    },
    {
      key: 'alkene-add', name: 'Alkene additions', status: 'draft',
      summary: 'The DAT shows an alkene and a reagent and asks which carbon gets the new group, and on which face.',
      mustKnow: [
        c('Two separate questions: which carbon first, then which face.'),
        c('Rich get richer: H joins the carbon that already has more H. That is Markovnikov.'),
        c('Peroxide + HBr = anti-Mark. HBr only: HCl and HI still go Markovnikov.'),
        c('BH_{3} tells us anti-Mark, and it is syn: H and OH on one face.'),
        c('Syn, same face: BH_{3}, OsO_{4}, H_{2}/Pd, mCPBA. Anti: Br_{2} bridges one face first.'),
        'Cold, dilute KMnO_{4} adds two OH groups to the same face: a syn diol.',
        'Ozonolysis cuts the C=C and caps each carbon with O. A ring opens into one chain.'
      ],
      likeToKnow: [
        'HX, and water with acid, go through a carbocation: watch for a shift to a more stable one.',
        'Ozonolysis workup: Zn keeps the aldehydes. H_{2}O_{2} takes them on to acids.',
        'mCPBA then H_{3}O^{+} gives the anti diol: O adds to one face, water opens from the other.',
        'NBS with light swaps the allylic H for Br. The double bond stays.',
        'Diels-Alder: the diene must be s-cis, and cis groups on the dienophile stay cis.'
      ],
      traps: [
        { name: 'Anti-Mark read as anti', looks: 'BH_{3} is anti-Markovnikov, so the choice draws anti addition.', why: 'Anti-Mark is the carbon. Anti is the face. BH_{3} is syn.' },
        { name: 'Peroxide with another acid', looks: 'HCl with peroxide drawn anti-Markovnikov.', why: 'The peroxide switch is HBr only.' },
        { name: 'Syn pinned on the other pair', looks: 'The ring group and the new OH drawn cis.', why: 'Syn means the new H and the OH. The H lands by the old group, so OH ends up trans to it.' },
        { name: 'Br_{2} drawn syn', looks: 'Both Br on the same face of the ring.', why: 'The bridge blocks one face. The second Br comes in from the other: trans.' },
        { name: 'Ring ozonolysis in two pieces', looks: 'Two small aldehydes from cyclohexene.', why: 'The C=C was part of the ring. Cutting it leaves one chain with a C=O on each end.' }
      ],
      lessons: ['alkene-map'], boards: ['synthesis'],
      models: [],
      tools: [{ label: 'Alkene wheel', href: WHEEL + 'alkene' }, { label: 'Diels-Alder', href: '/tools/ochem/#diels-alder' }],
      clips: ['ochem-chapter-alkenes'],
      teach: { open: 'alkene-map', mix: [3, 4], tip: 'Give a reagent and make them answer two things every time: which carbon, then which face.', drill: 'check' }
    },
    {
      key: 'alkyne', name: 'Alkynes', status: 'draft',
      summary: 'The DAT asks what a triple bond turns into: which alkene, which carbonyl, or a longer chain.',
      mustKnow: [
        'H_{2} with Lindlar catalyst stops at the cis alkene. Na in liquid NH_{3} gives the trans alkene.',
        'H_{2} with Pd/C goes all the way to the alkane.',
        'The H on a terminal alkyne is acidic: an sp carbon, pK_{a} about 25.',
        'NaNH_{2} takes that H off. Hydroxide cannot: water is the stronger acid.',
        'The acetylide attacks a methyl or primary halide by S_{N}2: a new C-C bond.',
        'HgSO_{4}, H_{2}SO_{4} and water: a Markovnikov enol, which turns into a ketone.'
      ],
      likeToKnow: [
        'Hydroboration then oxidation of a terminal alkyne gives the aldehyde instead.',
        'Two HX put both halogens on the same carbon: a geminal dihalide.',
        'The enol turns into the keto form because the C=O bond is stronger.',
        c('Orbital: sp > sp^{2} > sp^{3}. The alkyne C-H is the most acidic: 25, then 44, then 50.')
      ],
      traps: [
        { name: 'Lindlar and Na/NH_{3} swapped', looks: 'The trans alkene drawn from Lindlar.', why: 'Lindlar puts both H on one face: cis. Na in NH_{3} gives trans.' },
        { name: 'Hydroxide as the base', looks: 'NaOH used to make the acetylide.', why: 'Water (15.7) is a stronger acid than the alkyne (25). It takes NaNH_{2}.' },
        { name: 'Stopped at the enol', looks: 'A product with OH on a C=C.', why: 'The enol does not last. It becomes the ketone.' },
        { name: 'Pd/C stopping halfway', looks: 'H_{2} with Pd/C drawn as the alkene.', why: 'Plain Pd/C keeps going to the alkane. Only Lindlar stops at the alkene.' },
        { name: 'Acetylide on a crowded halide', looks: 'Acetylide plus a tertiary halide gives the longer alkyne.', why: 'S_{N}2 needs a methyl or primary carbon. A crowded halide gives elimination.' }
      ],
      lessons: ['alkynes'], boards: ['pka-ladder', 'alkene-map'],
      models: [],
      tools: [{ label: 'Alkyne wheel', href: WHEEL + 'alkyne' }],
      clips: [],
      teach: { open: 'alkynes', mix: [0, 1], tip: 'Three reductions, three products. Name the reagent, they name alkane, cis or trans.', drill: 'check' }
    },
    {
      key: 'arom-eas', name: 'Aromaticity and EAS', status: 'draft',
      summary: 'The DAT asks whether a ring is aromatic, and where the next group lands on a benzene ring.',
      mustKnow: [
        c('Aromatic: ring, planar, a p orbital on every ring atom, then a magic number of pi electrons: 2, 6, 10.'),
        c('Fail ring, flat or conjugated: nonaromatic. Fail only the count (4 or 8): antiaromatic.'),
        c('LPOP: lone pair on the atom bonded to the ring, ortho, para. R groups push in too.'),
        c('A group that pulls out is a W. Flip the W to M: meta. NO_{2}, C=O, CN, SO_{3}H, CF_{3}.'),
        c('Halogens: lone pairs send ortho, para, but they slow the ring down.'),
        'EAS swaps an H for the new group. The ring stays aromatic: substitution, not addition.',
        'Br_{2} needs FeBr_{3}. HNO_{3} with H_{2}SO_{4} makes NO_{2}^{+}, the group that attacks.'
      ],
      likeToKnow: [
        c('Pyrrole: the N pair counts. Pyridine: the N pair is in the plane, skip it. Furan: one O pair counts.'),
        'Friedel-Crafts does not run on a strongly deactivated ring such as nitrobenzene.',
        c('Ortho or para? Para: elbow room. The big group crowds the spot next to it.'),
        'Building a ring with two groups: the first group decides where the second one lands.',
        'Phenol is so activated that Br_{2} needs no catalyst.'
      ],
      traps: [
        { name: 'Cl withdraws, so meta', looks: 'A halogen treated like NO_{2}.', why: 'Halogens are the exception: a slower ring, still ortho, para.' },
        { name: 'Counted the pair in the plane', looks: 'Pyridine with 8 pi electrons.', why: 'The pair in the plane never counts: 6.' },
        { name: '4 or 8 called aromatic', looks: 'A flat, conjugated ring with 4 pi electrons marked aromatic.', why: 'Aromatic counts are 2, 6, 10. With 4 or 8 a flat ring is antiaromatic.' },
        { name: 'Ortho, para on nitrobenzene', looks: 'The new group drawn next to NO_{2}.', why: 'Ortho or para attack puts plus by the plus. Meta is the least bad spot.' },
        { name: 'Added across the ring', looks: 'Br_{2} adds to benzene the way it adds to an alkene.', why: 'Benzene keeps its ring. One H leaves and one Br stays.' }
      ],
      lessons: ['aromaticity', 'eas-directors'], boards: [],
      models: [{ label: 'Benzene in 3D', href: '/oc/models/?m=benzene' }],
      tools: [{ label: 'Benzene wheel', href: WHEEL + 'benzene' }, { label: 'Toluene wheel', href: WHEEL + 'toluene' }],
      clips: ['ochem-chapter-rings'],
      teach: { open: 'eas-directors', mix: [2, 4], tip: 'Name a group on the ring. They answer two things: faster or slower, then ortho, para or meta.', drill: 'check' }
    },
    {
      key: 'alc-eth', name: 'Alcohols and ethers', status: 'draft',
      summary: 'The DAT asks what an alcohol becomes with each reagent, and how to build or open an ether.',
      mustKnow: [
        c('Count the bonds to oxygen: 0 alkane, 1 alcohol, 2 aldehyde or ketone, 3 acid or ester.'),
        c('PCC stops at the aldehyde. Chromium Jones goes all the way: a primary alcohol to the acid.'),
        c('Secondary alcohol: a ketone, weak or strong. Tertiary: no H on that carbon, no reaction.'),
        'Williamson ether: an alkoxide plus a methyl or primary halide, by S_{N}2.',
        'Strong acid and heat take water off an alcohol: an alkene.',
        'Epoxide in base: attack at the less substituted carbon. In acid: the more substituted one.'
      ],
      likeToKnow: [
        'OH is a poor leaving group. SOCl_{2}, PBr_{3} or TsCl turns it into a good one.',
        'An epoxide opens from the back either way, so the two groups end up anti.',
        'Jones goes further because its water turns the aldehyde into a form it can oxidize again.',
        'Dehydration of a tertiary alcohol is E1: expect the Zaitsev alkene and watch for shifts.'
      ],
      traps: [
        { name: 'PCC to the acid', looks: 'A primary alcohol with PCC drawn as a carboxylic acid.', why: 'PCC is the weak one. It docks at 2 bonds to O: the aldehyde.' },
        { name: 'Oxidized a tertiary alcohol', looks: 'A ketone drawn from a tertiary alcohol.', why: 'No H on the carbon that holds the OH. Nothing to take off.' },
        { name: 'Williamson with the crowded halide', looks: 'Methoxide plus a tertiary halide gives the ether.', why: 'An alkoxide is a strong base. A crowded halide gives elimination, not the ether.' },
        { name: 'Epoxide carbon swapped', looks: 'In base, attack drawn at the more substituted carbon.', why: 'Base is plain S_{N}2: the less crowded carbon. Acid flips it.' },
        { name: 'Pushed the ketone further', looks: 'A secondary alcohol with Jones drawn as an acid.', why: 'A ketone has no H left on that carbon. It stops there.' }
      ],
      lessons: ['alcohols-ethers'], boards: ['synthesis', 'sn-e-decide'],
      models: [],
      tools: [{ label: 'Alcohol wheel', href: WHEEL + 'alcohol' }, { label: 'Epoxide wheel', href: WHEEL + 'epoxide' }],
      clips: ['ochem-chapter-redox'],
      teach: { open: 'alcohols-ethers', mix: [1, 2], tip: 'Say an alcohol class and a reagent. They count bonds to O and name where it stops.', drill: 'check' }
    },
    {
      key: 'carbonyl', name: 'Carbonyl chemistry', status: 'draft',
      summary: 'The DAT asks what attacks a C=O carbon and what comes out: an alcohol, an acetal, or a new C-C bond.',
      mustKnow: [
        c('Oxygen hogs the electrons, so the C=O carbon is partial plus. Nucleophiles attack the carbon.'),
        c('Grignard, say it green yard: it grows your carbon chain. Count carbons: one R is added.'),
        'Grignard on formaldehyde: primary alcohol. On another aldehyde: secondary. On a ketone: tertiary.',
        c('Keep the sprinkler off: water kills a Grignard. No water, no O-H, no N-H.'),
        c('NaBH_{4}: Na, N, nice guy: aldehydes and ketones. LiAlH_{4}: lithium means strong: esters and acids too.'),
        'An aldehyde with two alcohols and acid: a hemiacetal first, then an acetal.',
        'Base takes an alpha H to make an enolate. Enolate plus a C=O is the aldol: a beta-hydroxy carbonyl.'
      ],
      likeToKnow: [
        'Heat the aldol product and it loses water: an alpha,beta-unsaturated carbonyl.',
        'A primary amine gives an imine (C=N). A secondary amine gives an enamine.',
        'Two esters with an alkoxide base: Claisen, a beta-keto ester.',
        'Wittig swaps the C=O for a C=C.',
        'A CH_{2} between two C=O groups is the most acidic C-H around.'
      ],
      traps: [
        { name: 'NaBH_{4} adds H, not carbon', looks: 'NaBH_{4} picked to build a bigger alcohol.', why: 'Hydride adds an H. Only the Grignard adds a carbon. Count the carbons.' },
        { name: 'Too strong', looks: 'LiAlH_{4} to reduce an aldehyde when an ester must stay.', why: 'It takes the ester down too. Stronger is not always better.' },
        { name: 'Grignard with an acidic H around', looks: 'A Grignard used on a molecule that carries an OH.', why: 'It is a strong base first. The acidic H kills it.' },
        { name: 'Alcohol class off by one', looks: 'A ketone plus a Grignard drawn as a secondary alcohol.', why: 'The ketone carbon already holds two carbons. One more makes it tertiary.' },
        { name: 'Stopped at the hemiacetal', looks: 'One OR and one OH on the carbon, with extra alcohol and acid.', why: 'With two alcohols and acid it goes on: two OR groups, an acetal.' }
      ],
      lessons: ['carbonyl', 'enolates'], boards: ['synthesis'],
      models: [],
      tools: [{ label: 'Aldehyde wheel', href: WHEEL + 'aldehyde' }, { label: 'Ketone wheel', href: WHEEL + 'ketone' }],
      clips: ['ochem-chapter-redox'],
      teach: { open: 'carbonyl', mix: [1, 4], tip: 'Ask what each reagent adds: a carbon or an H. Then have them count carbons in the product.', drill: 'check' }
    },
    {
      key: 'acids', name: 'Carboxylic acids and derivatives', status: 'draft',
      summary: 'The DAT asks you to rank the acid derivatives and to say what a nucleophile turns each one into.',
      mustKnow: [
        'Reactivity ladder: acid chloride > anhydride > ester > amide.',
        'You go down that ladder easily, not up.',
        'The better the leaving group, the more reactive. Cl^{-} leaves best. The amide N leaves worst.',
        'One pattern: attack the C=O carbon, then the C=O reforms and pushes the leaving group out.',
        'Saponification: an ester with NaOH gives a carboxylate salt and an alcohol. It does not go back.',
        'Fischer esterification: an acid plus an alcohol with H^{+} gives an ester and water.',
        'An acid chloride plus an amine gives an amide.'
      ],
      likeToKnow: [
        'A carboxylic acid is acidic because the carboxylate shares its charge over two oxygens.',
        'Fischer is an equilibrium: taking the water away pushes it to the ester.',
        'Amides are the least reactive because the N lone pair feeds into the C=O.',
        'LiAlH_{4} reduces an amide all the way to an amine.'
      ],
      traps: [
        { name: 'Climbed the ladder', looks: 'An amide turned straight into an acid chloride.', why: 'Acyl substitution runs downhill. Cl^{-} cannot push out the amide N.' },
        { name: 'A free acid out of NaOH', looks: 'An ester with NaOH drawn as RCOOH.', why: 'In base the acid loses its H at once. The product is the carboxylate salt.' },
        { name: 'Ladder upside down', looks: 'The amide ranked most reactive.', why: 'N donates the most into the C=O. Amides come last.' },
        { name: 'Ester read as a ketone', looks: 'CO_{2}R treated as a ketone.', why: 'Name what sits on the C=O carbon first. OR makes it an ester.' }
      ],
      lessons: ['carbonyl'], boards: ['pka-ladder'],
      models: [],
      tools: [{ label: 'Carboxylic acid wheel', href: WHEEL + 'acid' }, { label: 'Ester wheel', href: WHEEL + 'ester' }, { label: 'Amide wheel', href: WHEEL + 'amide' }],
      clips: [],
      teach: { open: 'carbonyl', mix: [4, 5], tip: 'Have them say the ladder top to bottom, then ask: base or acid, salt or ester?', drill: 'check' }
    },
    {
      key: 'amines', name: 'Amines', status: 'draft',
      summary: 'The DAT asks which nitrogen is the stronger base, and how an amine is made.',
      mustKnow: [
        'It is all the lone pair on nitrogen. The more available the pair, the stronger the base.',
        'A lone pair shared with a ring is harder to give: aniline is a much weaker base than an alkyl amine.',
        'An amide nitrogen is not basic: its pair is shared with the C=O.',
        'Strongest to weakest base: alkyl amine > ammonia > aniline > amide.',
        'Class is counted on the nitrogen. (CH_{3})_{3}N is tertiary. tert-Butylamine is primary.',
        'Reductive amination: a carbonyl plus an amine, then NaBH_{3}CN, gives the amine.'
      ],
      likeToKnow: [
        'In water the order is secondary > primary > tertiary > ammonia.',
        'Gabriel synthesis makes only the primary amine, with no over-alkylation.',
        'IR: a primary amine shows two N-H stretches, a secondary amine one, a tertiary amine none.',
        'An amine plus an acid chloride gives an amide.'
      ],
      traps: [
        { name: 'Classed by the carbon', looks: 'tert-Butylamine called a tertiary amine.', why: 'Count the carbons on N. It has one: primary.' },
        { name: 'Aniline as the stronger base', looks: 'The ring makes nitrogen electron rich, so more basic.', why: 'The ring borrows the lone pair. Less available means a weaker base.' },
        { name: 'Amide treated like an amine', looks: 'The amide N picked as the most basic site.', why: 'Its pair is spread onto the C=O oxygen. Little is left to give.' },
        { name: 'Reduced the ketone instead', looks: 'NaBH_{3}CN drawn making the alcohol.', why: 'It is mild. It reduces the C=N that forms and leaves the ketone alone.' }
      ],
      lessons: ['amines'], boards: ['pka-ladder'],
      models: [],
      tools: [{ label: 'Aniline wheel', href: WHEEL + 'aniline' }],
      clips: [],
      teach: { open: 'amines', mix: [1, 2], tip: 'Show two nitrogens and ask one thing each time: where is the lone pair, and is it free?', drill: 'check' }
    },
    {
      key: 'spec-ir-nmr', name: 'IR and NMR', status: 'draft',
      summary: 'The DAT gives a formula or a few peaks and asks which structure fits.',
      mustKnow: [
        c('Tongue and dagger. Tongue: broad O-H near 3400. Dagger: sharp C=O near 1700.'),
        'A carboxylic acid shows both: a very broad O-H (2500 to 3300) and the C=O.',
        c('NMR: count the peaks first. Cross out every choice whose count does not match.'),
        c('Split: n + 1. Neighbors plus one.'),
        'Shift landmarks: COOH 10 to 12, aldehyde H 9 to 10, aromatic 7 to 8.',
        'Unsaturation = pi bonds + rings. For C_{x}H_{y} it is (2x + 2 - y) / 2.',
        c('Integration is how many H. Use it last.')
      ],
      likeToKnow: [
        'Triple bonds, C-C or C-N, show up near 2100 to 2260.',
        'A triplet with a quartet means an ethyl group.',
        'C-H stretch: just under 3000 on an sp^{3} carbon, just over on an sp^{2} carbon.',
        'Carbon NMR: a C=O carbon sits far downfield, about 160 to 220.',
        'Symmetry cuts the count: the six H of acetone give one signal.'
      ],
      traps: [
        { name: 'Matching the integration first', looks: 'Choosing by the H counts before anything else.', why: 'The peak count crosses out most choices. Integration comes last.' },
        { name: 'Missed the symmetry', looks: 'Two methyl signals drawn for acetone.', why: 'Equivalent H give one signal. Look for the mirror plane first.' },
        { name: 'Split by its own H', looks: 'A CH_{3} called a quartet because it has three H.', why: 'Splitting counts the neighbors: n + 1.' },
        { name: 'Alcohol or acid', looks: 'A broad O-H, so the choice says carboxylic acid.', why: 'No dagger near 1700 means no C=O. It is an alcohol.' },
        { name: 'Forgot that a ring counts', looks: 'One degree of unsaturation read as a C=C only.', why: 'A ring costs two H as well. One degree is one pi bond or one ring.' }
      ],
      lessons: ['spectroscopy'], boards: [],
      models: [],
      tools: [{ label: 'Spec trainer', href: '/tools/ochem/#spec-trainer' }],
      clips: ['ochem-chapter-spectra'],
      teach: { open: 'spectroscopy', mix: [3, 6], tip: 'Give a small molecule. They say the peak count, then each split, before any integration.', drill: 'check' }
    },
    {
      key: 'synth', name: 'Synthesis', status: 'draft',
      summary: 'The DAT gives a start and a target and asks which reagent, or which order of steps, gets you there.',
      mustKnow: [
        'Write what each reagent does next to it before you read the choices.',
        'Work backward from the target, one bond at a time.',
        'New C-C bond: a Grignard on a carbonyl, or an acetylide on a methyl or primary halide.',
        c('Up the ladder: PCC stops at the aldehyde, Chromium Jones goes to the acid. Down: NaBH_{4} or LiAlH_{4}.'),
        'Alcohol to chloride: SOCl_{2}. Primary halide to alcohol: NaOH, by S_{N}2.',
        'Alkyne to the cis alkene: Lindlar. Terminal alkyne to a methyl ketone: HgSO_{4}, H_{2}SO_{4}, water.',
        'Alkene to a syn diol: cold, dilute KMnO_{4} or OsO_{4}.'
      ],
      likeToKnow: [
        'Count carbons in the start and in the target. The difference tells you what was added.',
        'On a benzene ring the first group decides where the second lands, so the order matters.',
        'The way into an alkane is Br_{2} and light: Br lands on the most substituted carbon.',
        'Nitration is HNO_{3} with H_{2}SO_{4}.'
      ],
      traps: [
        { name: 'Steps out of order', looks: 'Bromine first, then nitro, for a meta target.', why: 'Br sends ortho, para. Put the meta director on first.' },
        { name: 'Reagent too strong', looks: 'Jones when the target is the aldehyde.', why: 'Jones goes on to the acid. PCC stops at the aldehyde.' },
        { name: 'Carbon count off', looks: 'A Grignard product with the same number of carbons as the start.', why: 'A Grignard adds its R group. Count the carbons before you pick.' },
        { name: 'Alkene geometry swapped', looks: 'Na in NH_{3} when the target is the cis alkene.', why: 'Na in NH_{3} gives trans. Lindlar gives cis.' }
      ],
      lessons: ['synthesis'], boards: ['alkene-map', 'carbonyl', 'alkynes', 'eas-directors'],
      models: [],
      tools: [{ label: 'Synthesis lab', href: '/tools/ochem/#synthesis-lab' }, { label: 'Reaction wheels', href: '/tools/ochem/?game=wheel' }],
      clips: [],
      teach: { open: 'synthesis', mix: [0, 1], tip: 'Cover the choices. They label every reagent, then walk back from the target out loud.', drill: 'practice' }
    },
    {
      key: 'lab', name: 'Lab techniques', status: 'draft',
      summary: 'The DAT asks which technique separates a mixture, and which compound boils higher or travels farther.',
      mustKnow: [
        'Extraction: charge it to move it. A charged compound goes into the water layer.',
        'NaHCO_{3} pulls out a carboxylic acid only. NaOH pulls out a phenol too.',
        'TLC on silica: polar sticks and stays low. Nonpolar travels far.',
        'R_{f} = distance of the spot / distance of the solvent front.',
        'Distillation separates liquids by boiling point: simple when far apart, fractional when close.',
        'Recrystallization: the minimum of hot solvent, cool slowly, pure crystals form.',
        'Boiling point follows the forces: hydrogen bonding > dipole > London. More surface, higher still.'
      ],
      likeToKnow: [
        'An amine moves into the water layer with dilute HCl.',
        'Simple distillation wants boiling points about 25 degrees C apart or more.',
        'Gas chromatography: the lower boiling compound comes out first.',
        'Tollens reagent picks out an aldehyde: silver metal forms. A ketone does nothing.',
        'Br_{2} loses its color when it meets an alkene.'
      ],
      traps: [
        { name: 'NaOH when only the acid should move', looks: 'NaOH used to pull the acid away from a phenol.', why: 'NaOH takes both. NaHCO_{3} is weak enough to take only the acid.' },
        { name: 'R_{f} upside down', looks: 'The polar compound given the high R_{f}.', why: 'Polar sticks to the silica and stays near the start.' },
        { name: 'Simple distillation for close boilers', looks: 'Two liquids 10 degrees C apart, simple distillation.', why: 'Too close. That takes a fractionating column.' },
        { name: 'Water always on the bottom', looks: 'The lower layer assumed to be water.', why: 'The denser layer sinks. Ether floats on water. Dichloromethane sinks below it.' },
        { name: 'Extra solvent to be safe', looks: 'Dissolving the solid in plenty of hot solvent.', why: 'Too much solvent keeps the product dissolved when it cools.' }
      ],
      lessons: [], boards: ['cs-gc-lab-extraction', 'cs-gc-lab-chromatography', 'cs-gc-lab-recrystallization', 'cs-gc-intermolecular-forces'],
      models: [],
      tools: [{ label: 'Lab techniques hub', href: '/tools/ochem/#lab-techniques' }],
      clips: [],
      teach: { open: 'cs-gc-lab-extraction', mix: [0, 1], tip: 'Give a mixture of an acid, a phenol and a neutral compound. They choose each wash and say which layer.', drill: 'check' }
    },
    {
      key: 'mech-arrows', name: 'Arrow pushing', status: 'draft',
      summary: 'The DAT shows curved arrows and asks what they make, or which arrow comes first.',
      mustKnow: [
        'An arrow starts at electrons: a lone pair or a bond. It never starts at an H^{+}.',
        'The head points to where the electrons go.',
        'Find the two players. The nucleophile is electron rich. The electrophile is electron poor.',
        'A full head moves two electrons. A half head, the fishhook, moves one.',
        'Check the charges: the total before equals the total after.',
        'A carbon that loses a bonding pair is left with a plus: a carbocation.'
      ],
      likeToKnow: [
        'Carbocations: tertiary > secondary > primary. Benzylic and allylic get help from resonance.',
        'A carbocation shifts a hydride or a methyl when that makes it more stable.',
        c('Hump = transition state. Valley = intermediate. The tallest hump is the slow step.'),
        c('Radicals follow carbocation rules: the most stable radical wins.'),
        'Resonance arrows move electrons only. No atom moves.'
      ],
      traps: [
        { name: 'Arrow from the proton', looks: 'An arrow drawn from H^{+} to the base.', why: 'H^{+} has no electrons to give. Draw it from the base to the H.' },
        { name: 'Five bonds on carbon', looks: 'A new bond to carbon with nothing leaving.', why: 'Carbon holds four bonds. A second arrow has to push a pair off.' },
        { name: 'Carbocation at a peak', looks: 'The intermediate marked on top of a hump.', why: 'Valley, not peak. Peaks are transition states.' },
        { name: 'Skipped the shift', looks: 'The new group lands where the leaving group was.', why: 'The plus moved to the more substituted carbon first. The group lands there.' }
      ],
      lessons: ['arrow-pushing'], boards: ['sn-e-decide', 'hybridization'],
      models: [],
      tools: [{ label: 'Mechanism library', href: '/tools/ochem/#mech-library' }],
      clips: [],
      teach: { open: 'arrow-pushing', mix: [0, 1], tip: 'They draw every arrow tail first, on electrons, before they are allowed to draw a head.', drill: 'practice' }
    },
    {
      key: 'ab-ochem', name: 'Acids and bases in OChem', status: 'draft',
      summary: 'The DAT asks which acid is stronger, which base is stronger, and which way an acid-base reaction runs.',
      mustKnow: [
        c('CARDIO: judge the base it leaves. Pull the H off, then walk the letters on the base.'),
        c('Charge, Atom, Resonance, Dipole and Induction, Orbital. Stop at the first letter that differs.'),
        c('Atom: down a column, size wins: HI > HF. Across a row, electronegativity wins.'),
        c('Resonance: more places to store the charge means a more stable base and a stronger acid.'),
        c('Dipole, induction: withdrawing groups pull the charge. More of them, closer: more acidic.'),
        c('Orbital: more s holds the charge closer. sp > sp^{2} > sp^{3}: 25, 44, 50.'),
        'Lower pK_{a} is the stronger acid. An acid-base reaction favors the side with the weaker acid.'
      ],
      likeToKnow: [
        'Rungs to know: carboxylic acid about 5, phenol about 10, water and alcohols about 16, alkyne 25.',
        'Each pK_{a} unit is a factor of ten.',
        'The strongest base is the one with the weakest conjugate acid.',
        c('Down a column, size wins: S beats O, so a thiol is more acidic than an alcohol.'),
        'A Lewis acid accepts an electron pair. A Lewis base donates one.'
      ],
      traps: [
        { name: 'HF, because F pulls hardest', looks: 'HF ranked above HI.', why: 'Across a row is not down a column. Down a column size wins: HI.' },
        { name: 'Judged the acid, not the base', looks: 'Comparing the two acids as drawn.', why: 'Take the H off first. The more stable anion belongs to the stronger acid.' },
        { name: 'pK_{a} backwards', looks: 'The higher pK_{a} picked as the stronger acid.', why: 'Lower is stronger. Each unit is ten times.' },
        { name: 'Kept walking past the first letter', looks: 'Induction used to overrule resonance.', why: 'Stop at the first CARDIO letter that differs. The rest never vote.' },
        { name: 'Hydroxide on an alkyne', looks: 'OH^{-} drawn taking the H off a terminal alkyne.', why: 'That would make the stronger acid, water. It runs the other way.' }
      ],
      lessons: ['pka-ladder', 'hybridization'], boards: ['arrow-pushing', 'acid-base'],
      models: [{ label: 'sp, sp^{2}, sp^{3} in 3D', href: '/oc/models/?m=hybrid' }],
      tools: [{ label: 'Acid-base cardio', href: '/tools/ochem/#acid-base-cardio' }],
      clips: ['ochem-chapter-acids'],
      teach: { open: 'pka-ladder', mix: [2, 3], tip: 'Give two acids. They pull the H off both and say which CARDIO letter decides, out loud.', drill: 'check' }
    }
  ];

  var STATUSES = ['draft', 'approved'];
  var BY = {};
  TOPICS.forEach(function (t) { BY[t.key] = t; });

  function get(key) { return BY[String(key || '')] || null; }
  function list() { return TOPICS.slice(); }
  function href(key, from) { return '/oc/topic/?t=' + encodeURIComponent(key) + (from ? '&from=' + encodeURIComponent(from) : ''); }
  /* an item is a string or { t, src }; line() gives the words, text() gives them with the markup removed */
  function line(x) { return typeof x === 'string' ? x : (x && x.t) || ''; }
  function text(x) { return line(x).replace(/[_^]\{([^}]*)\}/g, '$1'); }

  /* problems with the data, [] when clean (tests/oc-topics/ runs the same checks and more) */
  function validate() {
    var p = [], seen = {};
    function len(arr, lo, hi, what, k) { if (!Array.isArray(arr) || arr.length < lo || arr.length > hi) p.push(k + ': ' + what + ' needs ' + lo + ' to ' + hi + ' items'); }
    TOPICS.forEach(function (t) {
      var k = t.key;
      if (!k || seen[k]) p.push('duplicate or missing key: ' + k); seen[k] = 1;
      if (STATUSES.indexOf(t.status) < 0) p.push(k + ': status must be draft or approved');
      if (!t.name || !t.summary) p.push(k + ': name and summary are required');
      len(t.mustKnow, 4, 7, 'mustKnow', k); len(t.likeToKnow, 2, 5, 'likeToKnow', k); len(t.traps, 3, 5, 'traps', k);
      (t.traps || []).forEach(function (x) { if (!x || !x.name || !x.looks || !x.why) p.push(k + ': a trap needs name, looks and why'); });
      var ids = {}; (t.mustKnow || []).forEach(function (x) { if (x && x.id) { if (ids[x.id]) p.push(k + ': duplicate must-know id ' + x.id); ids[x.id] = x; } });
      Object.keys(ids).forEach(function (id) { var hop = 0, at = ids[id]; while (at && at.prereq && hop < 9) { if (!ids[at.prereq]) { p.push(k + ': ' + at.id + ' names a prereq that is not on the page'); break; } at = ids[at.prereq]; hop++; } if (hop >= 9) p.push(k + ': prereq loop at ' + id); });
      var te = t.teach || {};
      if (!te.open || (t.lessons || []).concat(t.boards || []).indexOf(te.open) < 0) p.push(k + ': teach.open must be a board on the page');
      if (!Array.isArray(te.mix) || te.mix.length !== 2 || te.mix[0] === te.mix[1] || !te.mix.every(function (i) { return t.mustKnow && t.mustKnow[i]; })) p.push(k + ': teach.mix must name two different mustKnow items');
      if (te.drill !== 'check' && te.drill !== 'practice') p.push(k + ': teach.drill must be check or practice');
    });
    return p;
  }

  /* the must-knows of a topic that carry an id, in page order: [{ id, t, src, prereq, n }] (n: the card number) */
  function mustKnow(key) {
    var t = get(key), out = [];
    ((t && t.mustKnow) || []).forEach(function (x, i) { if (x && typeof x === 'object' && x.id) out.push({ id: x.id, t: x.t, src: x.src || '', prereq: x.prereq || '', n: i + 1 }); });
    return out;
  }

  var api = { version: 2, STATUSES: STATUSES, get: get, list: list, href: href, line: line, text: text, validate: validate, mustKnow: mustKnow };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) {
    root.AceOcTopics = api;
    /* After a miss the question component asks AceLearn for the lesson that goes with the item. */
    if (!root.AceLearn) root.AceLearn = { link: function (item) {
      var t = item && (item.section === 'ochem' || item.section === 'oc') ? get(item.topic) : null;
      return t ? { href: href(t.key, 'miss'), label: 'Learn it: ' + t.name, topic: t.key } : null;
    } };
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
