#!/usr/bin/env node
// guard.mjs : PreToolUse hook for shell commands. Asks Tommy before anything that ships, sends or
// spends; denies the few commands that can destroy work. A prompt rule is not a boundary; this is.
import fs from 'node:fs'; import { execSync } from 'node:child_process';
const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
const cmd = String(input?.tool_input?.command || '');
const DENY = [
  [/git\s+push\b[^\n]*(--force\b|\s-f\b|--force-with-lease)/, 'Force push rewrites history.'],
  [/rm\s+-[a-z]*r[a-z]*f?\s+(\/|~|\$HOME|\.\.)(\s|$)/, 'Deletes outside the work folder.'],
  [/gh\s+repo\s+edit[^\n]*--visibility/, 'Repo visibility is Tommy\'s to change.'],
];
const ASK = [
  [/git\s+push\b[^\n]*\b(main|master|HEAD:main)\b/, 'A push to main deploys production.'],
  [/gh\s+pr\s+merge|\/pulls\/\d+\/merge|git\s+merge\b[^\n]*\bmain\b/, 'Merging to main deploys production.'],
  [/netlify\s+(deploy[^\n]*--prod|env:set|env:unset|api\s+createSiteBuild)|@netlify\/mcp/, 'Netlify production deploy or setting.'],
  [/api\.stripe\.com|\bstripe\s+(prices|products|payment_links|checkout)/, 'Stripe change.'],
  [/send-?mail|sendgrid|resend\.com|mailgun|smtp|gmail\.googleapis/i, 'Sends an email.'],
  [/gh\s+secret|netlify\s+env/, 'Secrets.'],
];
function out(decision, reason) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: 'ace-guard: ' + reason + ' Needs Tommy\'s OK.' } }));
  process.exit(0);
}
for (const [re, why] of DENY) if (re.test(cmd)) out('deny', why);
let branch = ''; try { branch = execSync('git rev-parse --abbrev-ref HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { /* not a repo */ }
if (/git\s+push\b/.test(cmd) && /^(main|master)$/.test(branch)) out('ask', 'On main, a plain push deploys production.');
for (const [re, why] of ASK) if (re.test(cmd)) out('ask', why);
process.exit(0);
