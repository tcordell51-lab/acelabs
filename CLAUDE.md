# Ace Labs: rules for every build session

Ace Labs is Tommy Cordell's DAT study site (acelabs.netlify.app). Static site, Netlify functions in netlify/functions, no build step. This file is read first by every session. Keep it short; add a rule only when a mistake or a correction earns it.

## Never without Tommy's explicit OK in this conversation
- Push or merge to main. A push to main deploys production on its own.
- Any Netlify production deploy, env var change, or credit spend.
- Stripe, pricing, checkout, emails, or anything a student or customer receives.
- Making the repo private or public, or changing secrets.
These are enforced by the guard hook below, not by memory. A blocked step is a stop: report it, never route around it.

## House rules
- DAT scope only. Nothing from dental school (D1, Kornberg courses, lectures) ever goes in this repo.
- No em dashes and no emoji in anything a student reads.
- Every page works on a phone (390 px) and a desktop (1280 px).
- Questions: zero wrong keys, no stem that gives the answer away, every wrong choice has a trap line.
- Moles are GuacaMOLE wherever they appear.
- Work on a branch and a draft PR. Netlify deploy previews are fine; production is not.
- At most two fix passes per failed check, then stop and report.

## Hooks (in .claude/settings.json, scripts in scripts/harness/)
| Hook | When | What it does |
|---|---|---|
| guard.mjs | Before every shell command | Asks Tommy before push or merge to main, Netlify deploys, Stripe, email sends, secrets, repo visibility. Denies force pushes and rm -rf outside the work folder. |
| lock.mjs | Before every file edit | Denies edits to files outside the current run's "Files" list in progress.md, so two sessions never edit the same file. |
| after-edit.mjs | After every file edit | Runs the em dash and emoji gate and the no-D1 gate on the changed file. |
| stop-check.mjs | When a session stops | Blocks the stop if checks.md has a row with no verdict or progress.md was not updated this session. |
Outside the repo: Tommy's own ace-guard hook on his Mac does the same job for his local sessions. Cloud sessions only get the repo copy.

## Checks that already exist (run them, never weaken them to pass)
- npm test: gates (house glyphs, dead links, internal pages blocked, placeholders, bank build, explanation lint), banks (answer bias, scope, RC, mocks), unit tests.
- npm run test:e2e: the study loop, start to finish.
- npm run audit:phone: every student page at 390 px plus a 1280 px spot check.
- npm run scorecard: the 10-check "perfect topic" score per topic.
- npm run test:loop: the mastery loop rules, the GuacaMOLE generator against a separate solver, the fix cards.
- npm run test:pat, test:rc, test:fullmock: section players.

## How a run works (harness/)
1. Plan first. harness/runs/<run>/plan.md: steps, each with one output, the files it reads and writes, and one check. Checks are written before the work. Pause for Tommy's yes.
2. Load only what a step needs. Long logs go to harness/runs/<run>/logs/ (git-ignored), not the chat.
   New run files are served by Netlify unless blocked: run `node scripts/gate-internal-blocked.mjs --write` after adding them.
   To turn the file lock on for a run, write the run's folder name to harness/ACTIVE.
3. Verify with real signals: test output, screenshots at 390 and 1280, the preview URL. Confidence is not evidence.
4. checks.md: step | requirement | verdict (pass, fail, unresolved) | evidence. Missing evidence stays visible.
5. A failed check goes back with its reason and "fix this step only". Two passes, then report.
6. After each step update progress.md: done, running, blocked, output paths, decisions, open issues, next step.
7. On resume: read this file, plan.md and progress.md, then continue from the recorded next step.
8. When a mistake is caught or Tommy corrects something, add the rule here in one line.

## Lessons (append one line each, newest last)
- Nov 24, 2026: a push to main deploys production by itself; earlier misses were Netlify credits, not a broken hook.
- Nov 24, 2026: practice tests are not rebuilt from the source bank; fix both copies of a question.
- Dec 11, 2026: the internal-pages gate caught CLAUDE.md and the harness files being served publicly; regenerate _redirects whenever a doc file is added.
- Dec 11, 2026: unit tests that need jsdom or css-tree fail until `npm ci` runs; installing needs Tommy's OK in cloud sessions.
