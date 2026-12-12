# Run: mastery loop pilot, Gen Chem mole conversions

Task: the 10-question loop (quiz, fix by miss reason, fresh 10, pass at 8 of 10, next-day check, retention check) on one topic, behind ?preview=loop.
Output: branch harness/mastery-pilot, draft PR, Netlify deploy preview. Nothing merged.
Sources: Ace Labs Mastery Loop plan (Dec 2), docs/perfect-topic.md, shared/ace-mastery.js, shared/ace-question.js, shared/ace-record.js, data/gchem.json (mole-conv, 30 items).
Scope: new files under shared/loop/, scripts/gen/, tests/loop/; small edits to gc/index.html and shared/ace-question.js only.
Limit: 2 fix passes per failed check; stop at the PR.

| # | Step | Output | Reads | Writes | Check | Parallel |
|---|---|---|---|---|---|---|
| 0 | Baseline | branch from main; baseline test log | repo | harness/runs/.../logs/baseline.txt | npm test result recorded; known failures listed | none |
| 1 | Loop engine | shared/loop/ace-loop.js | ace-mastery.js, ace-record.js | shared/loop/ace-loop.js, tests/loop/engine.test.js | Replayed student days pass: fail at 6/10, pass at 8/10 in round 2, help offered after round 3, no repeated question | after 0 |
| 2 | Miss routing | reason to fix map + auto-guess | ace-question.js | shared/loop/ace-fix.js, tests/loop/fix.test.js | Each of the 5 reasons opens its fix; a trap pick and a slow answer are auto-guessed | with 3 |
| 3 | Mole generator | scripts/gen/mole-conv.mjs | data/gchem.json mole-conv items | scripts/gen/mole-conv.mjs, tests/loop/mole-gen.test.js | 500 generated items: key matches an independent solver on all 500, each wrong choice maps to a named mistake, scope and glyph gates pass, no giveaway stems | with 2 |
| 4 | Fix cards | 5 skill cards, GuacaMOLE naming, board links | gc mole board, his trick notes | shared/loop/cards/mole-conv.json | lint-explanations --strict passes; every card links a board that exists | after 3 |
| 5 | Wire the page | loop on the mole topic behind ?preview=loop | gc/index.html | gc/index.html (small edit) | e2e: a student fails, gets fixes, passes; screenshots at 390 and 1280 saved; audit:phone shows 0 issues on the page | after 1, 2, 4 |
| 6 | Next-day and retention | hooks onto the current review schedule (FSRS not in the browser yet) | ace-record.js | shared/loop/ace-loop.js | Faked-clock test: mastered only after 3 in a row on a later day; recheck lands 7 to 21 days later | after 1 |
| 7 | Full checks and preview | draft PR, deploy preview URL | all | checks.md, progress.md | npm test, test:e2e, audit:phone, scorecard all run on the final commit; preview URL loads at 390 and 1280; main untouched | last |

Stop after step 7 and bring Tommy the preview, screenshots and checks.md.
