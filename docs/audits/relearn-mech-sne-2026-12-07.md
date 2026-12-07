# Relearn pilot: Substitution and elimination, coverage of the must-know list

Made 2026-12-07 by `node scripts/build-oc-relearn.mjs` from `shared/oc-topics.js` (the must-know cards), `shared/oc-relearn.js` (the tags on the 21 served questions) and `scripts/bank/ochem-depth.json`, `new` (the 9 draft questions). Everything here is a draft for Thomas: the tags, the new questions and the path are hidden from students until he approves them.

How to read it. **tests**: the one must-know a question tests. **level**: 1 one step and direct, 2 standard, 3 two ideas combined. **diagnosed by**: the number of wrong choices, across the topic, that are tagged with that must-know, so picking one names the gap. **low**: a tag that is a judgment call.

## 1. The must-know cards

| id | card | stands on |
| --- | --- | --- |
| sne-mk1 | Ring the carbon holding the leaving group before you read the reagent. |  |
| sne-mk2 | The carbocation is the key. SN1 and E1 form one. SN2 never does. |  |
| sne-mk3 | Tertiary kills SN2. Primary never makes a carbocation: no SN1, no E1. | sne-mk1 |
| sne-mk4 | SN2 attacks from the back and flips the center. A flat carbocation comes out racemic. | sne-mk2 |
| sne-mk5 | The number is the rate: SN1 rate = k[RX]. SN2 rate = k[RX][Nu]. | sne-mk2 |
| sne-mk6 | Thibeaux (t-BuOK): big, grabs the outside H, Hofmann. Naomi (NaOMe, NaOEt): small, inside H, Zaitsev. |  |
| sne-mk7 | E2 needs the H and the leaving group anti, 180 degrees apart. In a ring: both axial. |  |

Three prerequisite links, each one a card that cannot be used without the other: tertiary and primary (mk3) are read off the carbon you ringed (mk1); inversion and racemic (mk4) follow from whether a carbocation forms (mk2); and the rate law (mk5) counts what is in the slow step, which is the step that forms the carbocation or does not (mk2).

## 2. Coverage today: the 21 served questions

| must-know | questions | levels | formats | diagnosed by | still missing |
| --- | --- | --- | --- | --- | --- |
| sne-mk1 | 1 | 2 | rank | 1 wrong choice | fewer than 3 questions; one level only; one format only; no level 1 question |
| sne-mk2 | 3 | 2, 3 | words | 4 wrong choices | one format only; no level 1 question |
| sne-mk3 | 3 | 1, 2 | words | 9 wrong choices | one format only |
| sne-mk4 | 7 | 1, 2, 3 | predict-product, words | 9 wrong choices | nothing |
| sne-mk5 | 5 | 1, 2 | mechanism-step, words | 15 wrong choices | nothing |
| sne-mk6 | 2 | 1, 2 | predict-product, words | 4 wrong choices | fewer than 3 questions |
| sne-mk7 | 0 | none | none | 0 wrong choices | fewer than 3 questions; no level; no format; no level 1 question |

Thin today (fewer than 3 questions, or one level, or one format, or no level 1): sne-mk1, sne-mk2, sne-mk3, sne-mk6, sne-mk7.

## 3. Coverage once the 9 drafts are counted

| must-know | questions | levels | formats | diagnosed by | still missing |
| --- | --- | --- | --- | --- | --- |
| sne-mk1 | 1 + 3 = 4 | 1, 2 | name-assign, predict-product, rank, words | 12 wrong choices | nothing |
| sne-mk2 | 3 + 1 = 4 | 1, 2, 3 | energy-diagram, words | 6 wrong choices | nothing |
| sne-mk3 | 3 + 1 = 4 | 1, 2 | rank, words | 12 wrong choices | nothing |
| sne-mk4 | 7 + 0 = 7 | 1, 2, 3 | predict-product, words | 9 wrong choices | nothing |
| sne-mk5 | 5 + 0 = 5 | 1, 2 | mechanism-step, words | 17 wrong choices | nothing |
| sne-mk6 | 2 + 1 = 3 | 1, 2 | pick-reagent, predict-product, words | 6 wrong choices | nothing |
| sne-mk7 | 0 + 3 = 3 | 1, 2, 3 | mechanism-step, predict-product, words | 8 wrong choices | nothing |

Every must-know then has at least 3 questions, a level 1 question and 2 formats. Formats no question of the topic uses yet: relationship, multi-step, lab.

## 4. The tags on the served questions

| id | tests | format | level | key | gaps by wrong choice |
| --- | --- | --- | --- | --- | --- |
| oc:OC_mec001 | sne-mk4 | predict-product | 2 | A | B: sne-mk3; C: sne-mk4; D: other: answered a different question; E: other: no real misconception |
| oc:OC_mec002 | sne-mk5 | mechanism-step | 1 | B | A: sne-mk3; C: sne-mk5 (low); D: other: invented a mechanism step; E: sne-mk5 |
| oc:OC_mec003 | sne-mk3 | words | 1 | A | B: sne-mk3; C: other: weak base called strong; D: other: wrong reaction class; E: other: wrong reaction class |
| oc:OC_mec004 | sne-mk4 | predict-product | 2 | A | B: sne-mk4; C: sne-mk2; D: other: chose elimination; E: other: invented a neighboring group |
| oc:OC_mec005 | sne-mk6 | predict-product | 2 | D | A: sne-mk6 (low); B: other: strong base, no cation; C: sne-mk6; E: other: strong base, no cation |
| oc:OC_mec008 | sne-mk3 | words | 1 | B | A: sne-mk3; C: other: weak base called strong; D: other: wrong reaction class; E: other: wrong reaction class |
| oc:OC_mec009 | sne-mk2 | words | 2 | A | B: sne-mk3; C: other: weak base called strong; D: sne-mk2; E: other: wrong reaction class |
| oc:OC_mec010 | sne-mk5 (low) | words | 2 | C | A: sne-mk5; B: sne-mk5; D: sne-mk5; E: sne-mk5 |
| oc:OC_mec011 | sne-mk5 (low) | words | 1 | A | B: sne-mk5; C: other: out of place mechanism; D: sne-mk5; E: other: wrong reaction class |
| oc:OC_mec012 | sne-mk5 (also sne-mk2) | mechanism-step | 1 | A | B: sne-mk5; C: sne-mk2 (low); D: sne-mk5; E: other: invented a mechanism step |
| oc:OC_mec019 | sne-mk4 | predict-product | 1 | D | A: sne-mk4; B: sne-mk4 (low); C: other: misread the question; E: other: wrong stereo term |
| oc:OC_mec022 | sne-mk3 (also sne-mk5) | words | 2 | D | A: sne-mk3; B: other: nucleophile called a base; C: sne-mk3; E: other: wrong reaction class |
| oc:OC_mec023 | sne-mk6 | words | 1 | C | A: sne-mk6 (low); B: other: strong base, no cation; D: sne-mk6; E: other: wrong reaction class |
| oc:OC_mec024 | sne-mk5 | mechanism-step | 2 | A | B: sne-mk3 (low); C: other: answered with elimination; D: sne-mk5; E: other: shift comes after ionization |
| oc:OC_mec027 | sne-mk2 | words | 2 | C | A: sne-mk3; B: other: weak base called strong; D: sne-mk2; E: other: no real misconception |
| oc:OC_mec028 | sne-mk4 | words | 1 | D | A: sne-mk4 (low); B: sne-mk4; C: other: misread the question; E: other: invented a neighboring group |
| oc:OC_mec030 | sne-mk4 (also sne-mk5) | words | 3 | B | A: sne-mk5; C: sne-mk4; D: other: misread the question; E: sne-mk4 (low) |
| oc:OC_lf001 | sne-mk4 (also sne-mk5) | predict-product | 3 | E | A: sne-mk5; B: sne-mk5; C: other: misread the question; D: sne-mk4 |
| oc:OC_lf009 | sne-mk2 (low) | words | 3 | B | A: sne-mk5; C: other: out of place mechanism; D: other: wrong reaction class; E: other: wrong rearrangement type |
| oc:OC_xp001 | sne-mk4 (low) | words | 3 | B | A: other: missed the neighboring group; C: other: wrong reaction class; D: other: wrong reaction class; E: other: missed the bridged ion |
| oc:OC_xp013 | sne-mk1 (low) | rank | 2 | B | A: other: used the SN2 order; C: other: partial order; D: sne-mk1 (low); E: other: partial order |

### Low-confidence tags

- oc:OC_mec002, choice C tagged sne-mk5: "Reversible carbocation formation followed by loss of a beta proton"
- oc:OC_mec005, choice A tagged sne-mk6: "SN2 substitution giving 2-tert-butoxypentane"
- oc:OC_mec010, tests sne-mk5: The card names the SN1 and SN2 rate laws; this item asks the same idea of E1 and E2.
- oc:OC_mec011, tests sne-mk5: The card names the SN1 and SN2 rate laws; this item reads an E2 rate law.
- oc:OC_mec012, choice C tagged sne-mk2: "Loss of a beta-hydrogen from the cation"
- oc:OC_mec019, choice B tagged sne-mk4: "Pure inversion via Walden inversion"
- oc:OC_mec023, choice A tagged sne-mk6: "SN2 displacement of bromide by tert-butoxide"
- oc:OC_mec024, choice B tagged sne-mk3: "Backside attack of water on the alkyl halide"
- oc:OC_mec028, choice A tagged sne-mk4: "Racemization through a planar secondary carbocation"
- oc:OC_mec030, choice E tagged sne-mk4: "Concerted retention through neighboring-group participation"
- oc:OC_lf009, tests sne-mk2: The item turns on a carbocation shift, which is on the like-to-know list. The carbocation card is the nearest must-know.
- oc:OC_xp001, tests sne-mk4: Neighboring-group participation is not on the must-know list. Backside attack is the nearest card, and none of the other choices breaks one.
- oc:OC_xp013, tests sne-mk1: An E2 rate order is not on the must-know list. It is solved by classing each carbon that holds the leaving group, so it sits under the first card.
- oc:OC_xp013, choice D tagged sne-mk1: "All three are equal"

Of the 84 wrong choices on the served questions, 42 diagnose a must-know and 42 are tagged other: they are about something that is not on the must-know list (a wrong reaction class, a weak base called strong, a misread stem), or about nothing a student would really believe. Those 42 are where the served questions could be sharper.

## 5. The draft questions

Written for this pilot, each solved a second time from the stem alone before the key was fixed. They are cards in the question review (`/coach/bank-review/?section=ochem-depth`) and stay out of `data/ochem.json` until the approval of the exact text, drawing included, is recorded.

| id | tests | format | level | key | gaps by wrong choice | drawing |
| --- | --- | --- | --- | --- | --- | --- |
| oc:OC_rl001 | sne-mk1 | name-assign | 1 | C | A: sne-mk1; B: sne-mk1; D: sne-mk1; E: sne-mk1 | attached to the stem |
| oc:OC_rl002 | sne-mk1 | words | 2 | A | B: sne-mk1; C: sne-mk1; D: sne-mk1; E: sne-mk3 | attached to the stem |
| oc:OC_rl003 | sne-mk1 | predict-product | 1 | D | A: sne-mk1; B: sne-mk1; C: other: iodide used as a base; E: other: moved the methyl branch | attached to the stem |
| oc:OC_rl004 | sne-mk2 | energy-diagram | 1 | B | A: sne-mk5; C: sne-mk2; D: sne-mk5; E: sne-mk2 | attached to the stem |
| oc:OC_rl005 | sne-mk3 | rank | 2 | E | A: sne-mk3; B: other: secondary placed first; C: sne-mk3; D: sne-mk1 | attached to the stem |
| oc:OC_rl006 | sne-mk6 | pick-reagent | 2 | D | A: sne-mk6; B: other: weak base, E1 gives Zaitsev; C: other: picked a nucleophile; E: sne-mk6 | attached to the stem |
| oc:OC_rl007 | sne-mk7 | words | 1 | A | B: sne-mk7; C: sne-mk7; D: sne-mk7; E: sne-mk7 | needed: A Newman projection for each of choices A to D. |
| oc:OC_rl008 | sne-mk7 | mechanism-step | 2 | C | A: sne-mk7; B: sne-mk7; D: sne-mk7; E: other: took the alpha hydrogen | needed: A chair for each choice, with the Br and the H that is removed drawn axial or equatorial. |
| oc:OC_rl009 | sne-mk7 | predict-product | 3 | B | A: sne-mk7; C: sne-mk1; D: other: moved the double bond; E: other: substitution with a strong base | attached to the stem |

## 6. Drawings

The question screen (`shared/ace-question.js`) can show one drawing with the stem (`img`, a data: URI) and a predict-then-reveal figure beside it (`figure`). Each choice is plain text. So a question whose choices should be drawn carries one figure on the stem with the structures labeled A to E (drawn in black by RDKit, `scripts/bank/draw-relearn-figs.py`), and the choices keep their names.

Not possible yet: a drawing inside a choice, a chair conformation and a Newman projection. Two drafts wait on those and are marked `needsDrawing`: oc:OC_rl007, oc:OC_rl008.

