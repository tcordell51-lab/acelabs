# OChem depth audit, 2026-12-07

Goal: check 3 of docs/perfect-topic.md asks for at least 20 DAT-style questions per topic.
The served OChem bank (data/ochem.json) holds 192 items in 14 topics and two topics reach 20.
This audit asked how many of the hidden source items can honestly come back.

Short answer: 3 of them. The hidden pool is almost entirely rewordings of questions that are
already served, so it cannot fill the gap. Eleven topics stay under 20 and need 90 new questions
between them (list at the end). No new question was written here.

Nothing in this audit is served. The 3 candidates wait for Thomas at
/coach/bank-review/?section=ochem-depth (3 cards). data/ochem.json is unchanged: 192 items.

## Why the hidden items are hidden

Source bank: scripts/dat-mock-bank.json, 386 OChem items. 192 are served, 194 are not.

| Group | Count | Why | Where it is recorded |
|---|---|---|---|
| Near duplicates | 191 | Thomas, 2026-11-23: each group of rewordings serves one or two items, the clearest, and hides the rest (73 groups) | scripts/bank/ochem-dedupe.json |
| Quarantined by the accuracy audit | 2 | OC_sp019 (mass spectrometry, outside the 2026 outline) and OC_xp009 (no workable synthesis among the choices) | _quarantine on the item, scripts/bank/ochem-fixes.json |
| Four choices | 1 | OC_arr006 has four choices; the build serves five-choice items only | scripts/build-ace-banks.mjs |

Two more items were taken out of the source bank itself, so they are not among the 194:
OC_lf003 (defective NMR data, 2026-11-23) and OC_xp006 (out of scope, launch audit 2026-11-24).
Both are listed in scripts/bank/scope-exclusions.json.

None of the 194 is "never audited". All 386 source items went through the accuracy audit of
2026-11-23 (commit f6d13ad) and the launch audit of 2026-11-24 (docs/audits/2026-11-24-launch-audit.md).
The banks that were never audited are different files: shared/ochem-bank.js (1,230 items),
games/ochem-bank-1000.js (1,194 items) and the private ace-bank-ochem (985 items). They are held
back by netlify/lib/ace-access.mjs and were not part of this audit.

One thing to know: "hidden" means hidden from data/ochem.json (the OChem hub and Repair). The same
source items still sit in shared/dat-mock-tests.js, which the Prometric practice tests read.

## Method

1. Read every hidden item in the 12 topics under 20 against the items its group serves (162 items).
   Substitution and elimination (21) and Carbonyl chemistry (24) already pass check 3, so their
   30 hidden items were left alone.
2. An item was a candidate only if it tests a visibly different skill or trap than the served
   item, and only in a group that serves one item today. Thomas's rule is one or two per group,
   so a group that already serves two got nothing more.
3. Each candidate was solved before looking at the key, then checked: one defensible answer, key
   right, no give-away in the stem, five choices, every wrong choice from a real misconception,
   2026 DAT scope, chemistry formatting, topic and canonical subtopic tag.
4. Outcomes: PASS, FIX (reworded, key never moved), KEY DISPUTE, QUARANTINE, DUPLICATE.
5. Each PASS or FIX got a walk-through to docs/EXPLANATION-STANDARD.md
   (scripts/bank/out/rewrite-ochem/batch-07.jsonl, review pending, strict lint 0 fail).

## Result by topic

"Read" = hidden items read against the served item of their group. "Solved" = audited in full.

| Topic | Served now | Hidden | Read | Solved | Pass | Fix | Key dispute | Quarantine | Duplicate | After approval | Short of 20 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Carbonyl chemistry | 24 | 17 | 0 | 0 | 0 | 0 | 0 | 0 | 17 (not read) | 24 | 0 |
| Substitution and elimination | 21 | 13 | 0 | 0 | 0 | 0 | 0 | 0 | 13 (not read) | 21 | 0 |
| Acids and bases in OChem | 19 | 12 | 12 | 1 | 0 | 1 | 0 | 0 | 11 | 20 | 0 |
| Alkene additions | 19 | 19 | 19 | 0 | 0 | 0 | 0 | 0 | 19 | 19 | 1 |
| IR and NMR | 18 | 17 | 16 | 0 | 0 | 0 | 0 | 0 | 16 | 18 | 2 |
| Aromaticity and EAS | 17 | 19 | 19 | 0 | 0 | 0 | 0 | 0 | 19 | 17 | 3 |
| Lab techniques | 17 | 13 | 13 | 1 | 0 | 0 | 0 | 1 | 12 | 17 | 3 |
| Stereochemistry | 15 | 15 | 15 | 0 | 0 | 0 | 0 | 0 | 15 | 15 | 5 |
| Arrow pushing | 9 | 1 | 1 | 1 | 0 | 0 | 0 | 1 | 0 | 9 | 11 |
| Synthesis | 8 | 16 | 15 | 0 | 0 | 0 | 0 | 0 | 15 | 8 | 12 |
| Carboxylic acids and derivatives | 7 | 11 | 11 | 1 | 1 | 0 | 0 | 0 | 10 | 8 | 12 |
| Amines | 6 | 12 | 12 | 1 | 1 | 0 | 0 | 0 | 11 | 7 | 13 |
| Alkynes | 6 | 12 | 12 | 0 | 0 | 0 | 0 | 0 | 12 | 6 | 14 |
| Alcohols and ethers | 6 | 17 | 17 | 0 | 0 | 0 | 0 | 0 | 17 | 6 | 14 |
| Total | 192 | 194 | 162 | 5 | 2 | 1 | 0 | 2 | 187 | 195 | 90 |

IR and NMR and Synthesis each hold one item quarantined on 2026-11-23 (OC_sp019, OC_xp009);
those two were not reopened and are not in the Read column.

## The three candidates

- **oc:OC_aci184** (PASS, Carboxylic acids and derivatives, oc_acyl_reactivity). Rank the acid
  derivatives by reactivity. Solved: acid chloride > anhydride > ester > amide. Key A agrees.
  Different from the served OC_aci175: choice E swaps only anhydride and ester, so the middle of
  the order has to be known. In the served item every other order starts with the wrong compound.
- **oc:OC_ami196** (PASS, Amines, oc_amine_basicity). Order four amines from measured pKaH values
  (9.3, 10.6, 10.8, 9.8). Solved: 2 deg > 1 deg > 3 deg > NH3 in water. Key B agrees. Different
  from the served OC_ami192: the order is read from data; the served item reasons from induction
  and solvation with no numbers.
- **oc:OC_abo281** (FIX, Acids and bases in OChem, oc_pka). Benzoic acid in ether shaken with
  aqueous NaOH: where does the acid go? Solved: sodium benzoate, in the water layer. Key D agrees.
  Different from the served OC_abo277: it asks which layer, not only the acid-base outcome.

## Every FIX, before and after

**oc:OC_abo281**. Key unchanged (D). The fix is a proposal: it is shown to Thomas on his review
card and goes into the source bank only after he approves it.

| Part | Before | After | Why |
|---|---|---|---|
| Stem | "...shaken with a saturated aqueous NaOH layer." | "...shaken with 1 M aqueous NaOH." | Saturated NaOH is not an extraction wash; 1 M is. |
| Choice C | "A benzoyl ether forms by SN2 displacement of hydroxide" | "Sodium benzoate forms but stays in the ether layer" | The old choice came from no real misconception. The new one is the layer mistake: the salt forms, but a charged species does not stay in ether. |
| Choice E | "The acid is reduced to benzaldehyde by the NaOH" | "Benzoic acid moves into the aqueous layer without being deprotonated" | Same reason. The new one is the "polar means water soluble" mistake: neutral benzoic acid prefers ether. |

Still one defensible answer after the fix: only D has both the salt and the water layer.

## Key disputes

None. The independent answer matched the key on all five items solved in full. No key concern
came up while reading the 157 duplicates either, but those were read, not re-solved.

## Quarantined

- **oc:OC_lb029** (Lab techniques, recrystallization procedure). The key is right, but the keyed
  choice is several times longer than the other four, and three of them (mix with sand, distill
  the solid, sublime the impurities) come from no real misconception. Making it sound means
  rebuilding four of five choices, which is a new question, not a rewording.
- **oc:OC_arr006** (Arrow pushing, proton transfer). Four choices, and its figure already draws
  the two arrows the stem asks for. Needs a fifth choice and a new figure.

Seen while reading the duplicates (they stay hidden, so nothing was changed): OC_ste049 calls a
drawing with a wedge "Fischer-style"; OC_lb024, OC_alc136, OC_alc142 and OC_alk098 state the
answer in the stem.

## How Thomas reviews these

1. Questions: open /coach/bank-review/?section=ochem-depth (the "OChem depth" tab). 3 cards.
   Each shows the stem, five choices, the key, the bank explanation and a reason beside each
   other choice. Approve, Fix (with a note) or Reject. Then "Download the decisions file".
2. Record it: `node scripts/bank/apply-depth-review.mjs depth-review-ochem-depth.json`, then the
   steps it prints. An approved item moves from hide to keep in its group, its fix (if any) goes
   to scripts/bank/ochem-fixes.json, and the next bank build serves it. Fix and Reject serve nothing.
3. Walk-throughs: each approved item joins scripts/bank/walk-review-must.json, so its
   walk-through is a must-review card in the next OChem sitting at /coach/bank-review/walk/
   (3 cards on top of that sitting's own). Until that sitting it is served with the bank
   explanation only, like every item whose walk-through is still pending.

The gate: scripts/build-ace-banks.mjs leaves a listed candidate out of data/ochem.json unless
scripts/bank/ochem-depth.json holds his approval of the exact text (stem, choices, key,
explanation). Edit the item after approval and it drops out again. tests/bank/ochem-depth.test.mjs
holds the bank at 192 plus the approved candidates.

## Topics still under 20, and what to commission

No question was written in this task. Counts are items per canonical subtopic
(shared/ace-skills.js) once the 3 candidates are approved, thinnest first.
"Parent only" = tagged to the topic, no subtopic.

| Topic | After approval | Short | Thinnest skills (served count) |
|---|---|---|---|
| Alkynes | 6 | 14 | oc_keto_enol 1, oc_terminal_alkyne 2, oc_alkyne_reduction 2, parent only 1 |
| Alcohols and ethers | 6 | 14 | oc_lucas_test 0, oc_williamson 1, oc_alcohol_dehydration 1, oc_alcohol_oxidation 2, oc_epoxide_opening 2 |
| Amines | 7 | 13 | oc_reductive_amination 1, oc_amine_basicity 6. No other amine subtopic exists in the skill list: amine synthesis and reactions have no tag yet |
| Carboxylic acids and derivatives | 8 | 12 | oc_fischer_esterification 0, oc_hydrolysis 0, oc_saponification 2, oc_acyl_reactivity 4, parent only 2 |
| Synthesis | 8 | 12 | No synthesis subtopic exists. One item each on oc_carbocation, oc_dihydroxylation, oc_eas_nitration, oc_reduction_lialh4_nabh4, oc_hydration, oc_sn2_mechanism; 2 untagged. Multi-step routes are the gap |
| Arrow pushing | 9 | 11 | oc_thermo_kinetic 0, oc_resonance 0, oc_formal_charge 0, oc_carbocation 1, oc_reaction_energy 2, oc_arrow_pushing 6 |
| Stereochemistry | 15 | 5 | oc_fischer 0, oc_newman 0, oc_chair_conformations 0, oc_meso 1, oc_optical_activity 1, oc_e_z 1, oc_enantiomers_diastereomers 2 |
| Aromaticity and EAS | 17 | 3 | oc_eas_sulfonation 0, oc_eas_nitration 1, oc_fc_acylation 1 |
| Lab techniques | 17 | 3 | oc_imfs 0, oc_tlc_column 4. Recrystallization, distillation and extraction have no OChem subtopic id (5 parent only) |
| IR and NMR | 18 | 2 | oc_c_nmr 1, oc_ihd 3 |
| Alkene additions | 19 | 1 | oc_markovnikov 1, oc_epoxidation 1, oc_hydration 0 in this topic |

## Files

- scripts/bank/ochem-depth.json: the batch (candidates, the proposed fix, quarantine list, approvals).
- scripts/bank/out/ochem-depth.json: the candidates as the review page shows them.
- scripts/bank/out/rewrite-ochem/batch-07.jsonl and
  scripts/bank/out/ochem-depth-explanations-standard.json: the 3 walk-throughs, review pending.
- scripts/bank/apply-depth-review.mjs, scripts/bank/depth.mjs, tests/bank/ochem-depth.test.mjs.
