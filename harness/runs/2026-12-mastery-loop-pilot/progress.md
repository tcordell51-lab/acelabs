# Progress: mastery loop pilot

Status: built and on a deploy preview (draft PR #40). Waiting on Tommy's review. Nothing merged.
Files this run may edit: shared/loop/**, tests/loop/**, loop/index.html, package.json, .gitignore, _redirects, CLAUDE.md, .claude/settings.json, scripts/harness/**, harness/**
Done: steps 0 to 4, 6 and 7. Step 5 done by hand on the preview, without the automated phone audit.
Running: none
Blocked: the e2e run and the 390 px phone audit need `npm ci` (playwright, jsdom, css-tree), which needs Tommy's OK in a cloud session.
Outputs: shared/loop/ace-loop-core.js, ace-loop-gen-mole.js, ace-loop-cards.js, ace-loop.js; loop/index.html; tests/loop/*.test.js; preview https://deploy-preview-40--acelabs.netlify.app/loop/?preview=loop
Decisions:
- Pass at 8 of 10 (Tommy, Dec 2). Mastered = his OChem rule: 3 in a row, first try, on a later day, then a recheck.
- Two topics (Tommy, Dec 11, "Both"): Gen Chem mole conversions and OChem carbonyl chemistry.
- Mole rounds use generated questions only. The bank's mole items include stems that work the answer for the student (GC_m1, GC_m3).
- 2 fix passes (his convention), not the template's 3.
- New page /loop/ behind ?preview=loop instead of editing the hubs, so nothing collides with the chat that owns Ace Labs.
Assumed, needs Tommy's OK: 90 seconds per proof question; 6 of 10 on missed skills; help after 3 rounds; the "changed my answer" fix line; recheck at 7 days, then 14.
Open issues:
- Carbonyl has 24 bank items. A slow student sees repeats from round 3 (the page says so).
- Generated mole answers count toward "seen" on the Gen Chem hub row ("10 of 27 seen").
- The coach clip slot reads "coming soon" until videos exist.
Next action: Tommy reviews the preview. Then: npm ci (with his OK), e2e test for the loop page, the phone audit at 390 px.
