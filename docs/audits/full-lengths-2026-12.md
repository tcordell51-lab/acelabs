# Ace Labs full-length tests FL1 to FL5, December 2026

Five original DAT-style full-length tests, queued for Thomas's review. Nothing here is served:
a test reaches students only after he approves every one of its items and the approvals are
recorded in `scripts/bank/full-lengths.json` (see "How Thomas reviews these").

## Where things are

| What | Where | Public? |
|---|---|---|
| Question sources (hand-written `.fl`, one file per test and section) | `ace-bank-<bank>/fulllength/fl<N>-<sec>.fl` on branch `feat/full-lengths-1-5` of the five private bank repositories | No |
| Authoring format, parser and checks | `scripts/bank/fl-author.mjs` | Yes, no content |
| Build (checks, blueprint, hashes) | `scripts/bank/build-full-lengths.mjs`, writes `bank-private/full-lengths.json` (git-ignored) and `scripts/bank/full-lengths.json` (ids, hashes, tags) | Manifest only |
| PAT forms audit | `scripts/pat/audit-full-lengths.js`, writes `scripts/bank/out/full-lengths-pat-audit.json` | Yes |
| Review tab | `/coach/bank-review/?section=fl` (Full lengths), function `ace-bank-review?section=fl` | Coach only |
| Apply step | `scripts/bank/apply-full-length-review.mjs` | Yes |
| Serving gate | `netlify/functions/ace-bank-forms.mjs` (FL tests listed with the other forms; students see a test only when every item is approved in the manifest with its current hash) | |
| Tests | `tests/bank/full-lengths.test.mjs`; `npm test` runs `build-full-lengths.mjs --check` | |

This repository is public, so no question text is committed here (same rule as `build-private.mjs`).

## Blueprint per test

ADA section totals: Biology 40, General Chemistry 30, Organic Chemistry 30, Perceptual Ability 90
(six subtests of 15), Reading Comprehension 3 passages and about 50 questions, Quantitative
Reasoning 40. ADA publishes no topic counts below that, so the topic splits are the house working
estimates the six earlier forms use (`scripts/bank/compose-ace-forms.mjs`), labelled as AceTheDAT numbers:

- Biology: cell and molecular 11, genetics 10, structure and function 10, diversity 5, evolution and ecology 4
- Gen Chem: stoichiometry, acids and bases, equilibrium, thermodynamics, atomic structure 3 each; lab,
  solutions, kinetics, liquids and solids, redox, periodic properties, gases 2 each; nuclear 1
- OChem: mechanisms 6, reactions 5, synthesis 3, stereochemistry 3, acid-base 3, aromatics and bonding 3,
  physical properties and lab 3, spectroscopy 2, nomenclature 2
- QR (2026 outline only: no geometry, trigonometry or logarithms): applied problems 10, algebra 12,
  probability 6, statistics 5, data analysis 4, data sufficiency 3. Quantitative comparison is left
  out because it has four choices and every item here has five.
- RC: three original passages per test in the ADA length of about 1,100 to 1,400 words (built: FL1 1,126
  to 1,265; FL2 1,105 to 1,116; FL3 1,107 to 1,117; FL4 1,107 to 1,121; FL5 1,128 to 1,153; the build now
  warns on any passage outside 1,100 to 1,400), 16 or 17 questions each. FL2 and FL3 were lengthened by
  adding sentences only; every proof line is unchanged and re-verified verbatim by the build;
  types detail, inference, EXCEPT, function, main idea and tone.

The build fails a test that misses a quota, and warns when an answer letter keys more than 30 percent
or under 10 percent of a section, when difficulty drifts from about 25 / 55 / 20 percent, or when the
key is the longest choice too often.

## How every item is checked (in code, at every build)

- Five choices A to E, all different, exactly one key, a trap line for every wrong choice and none on the key.
- Walk-through in the explanation standard (`docs/EXPLANATION-STANDARD.md`), validated by the same
  function the lint uses (`shared/ace-walkthrough.js validate()`): answer line, 3 to 5 steps of about
  12 words, one trap per wrong choice, a check question, sources, line limits. Tricks are marked
  "draft trick, Thomas to approve" (none is presented as his recorded words).
- Numbers: every numeric key carries a `CALC` line that the build evaluates; the value must match the
  key as printed, and no other choice may print the same value. Numbers the reasoning rests on but the
  key does not print (Q against K, particle counts, percent changes) carry `CALCX` lines, also evaluated.
- RC: every detail, inference and function item quotes its proof line, and the build checks the quote is
  verbatim in the named paragraph.
- House rules: no en or em dashes, no emoji, no other prep company named, no "of the above" choices,
  true subscripts and superscripts (H₂O, SO₄²⁻, 10⁻³), DAT scope only.
- Anything uncertain gets a `QUARANTINE:` line: it is kept out of every test and listed in the manifest.

Self-verified means: passed every check above, and the science was worked through by hand while writing
(mechanisms, definitions and facts) and by code (every number). It is AI-checked only. Thomas's review is
the human gate.

## Counts

| Test | Bio | Gen Chem | OChem | QR | RC (passages) | PAT | Quarantined | Status |
|---|---|---|---|---|---|---|---|---|
| FL1 | 40 | 30 | 30 | 40 | 50 (3) | 90, seed F20261224 | 0 | built, awaiting review |
| FL2 | 40 | 30 | 30 | 40 | 50 (3) | 90, seed F20261220 | 0 | built, awaiting review |
| FL3 | 40 | 30 | 30 | 40 | 50 (3) | 90, seed F20261227 | 0 | built, awaiting review |
| FL4 | 40 | 30 | 30 | 40 | 50 (3) | 90, seed F20261222 | 0 | built, awaiting review |
| FL5 | 40 | 30 | 30 | 40 | 50 (3) | 90, seed F20261308 | 0 | built, awaiting review |

## PAT generator audit

`node scripts/pat/audit-full-lengths.js --sample 35` builds each PAT form exactly as the runner does
(`PAT.test.build(seed)`, engine v2) and runs every item through the independent verifiers
(`tests/pat/helpers.js checkItem`, which never call generator code).

- 450 form items (5 forms × 90) plus 210 random-seed items (35 per subtest): **0 verifier problems**
  (keys, distractors, hidden-cube rule, folds, outlines, views).
- Key letters: the generators place the key uniformly (300 voxel TFE items: 67/75/88/70; 120 machined:
  26/25/38/31). But a 15-item subtest often clusters by chance: of 26 seeds scanned, only 5 had no letter
  keying more than 6 of 15 in any subtest (first-choice seeds F20261219, F20261221 and F20261223 had runs
  of 7 or 8). The five seeds above were chosen to be balanced, and the audit now fails a form with a run
  over 6. Finding: the test engine does nothing to balance key letters within a subtest.
- No new correctness bug was found. The known fidelity gaps in `docs/PAT-GENERATOR-AUDIT.md` still stand
  (voxel-style TFE and keyhole families, cube and simple-polyhedron nets only, half-holes only on diagonal
  folds, plain angle drawings).
- A form's approval is tied to its seed and an engine fingerprint; any change to the engine files sends
  all five PAT forms back for review.

## How Thomas reviews these

1. Open `/coach/bank-review/?section=fl` (Full lengths tab). It opens on the first subject with open
   items: Biology, then Gen Chem, OChem, QR, Reading and the PAT forms, each Test 1 to Test 5 in order.
   Each subject button shows the open count and a review-time estimate.
2. Approve, Fix (with a note) or Reject each item. The PAT card shows the seed and its audit; the figures
   are previewed in `/tools/mock/full.html` as the master coach (each FL test appears there as a preview).
3. Download the decisions file, then `node scripts/bank/build-full-lengths.mjs` (needs the private banks)
   and `node scripts/bank/apply-full-length-review.mjs fl-review.json`. Commit the manifest; a test unlocks
   for students in the next release once all of its items are approved.

Estimated review time for all five tests (about 1 minute per question, 1.2 for chemistry, 6 minutes per
RC passage, 12 per PAT form): Biology about 200 minutes, Gen Chem 180, OChem 180, QR 200, Reading 340
(two sittings), PAT 60.
