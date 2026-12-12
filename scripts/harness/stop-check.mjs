#!/usr/bin/env node
// stop-check.mjs : Stop hook. With a run active, the session may not stop while checks.md has a
// row without a verdict, or progress.md is older than the newest edit in the run's file list.
import fs from 'node:fs'; import path from 'node:path';
const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const active = path.join(root, 'harness', 'ACTIVE');
const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
if (!fs.existsSync(active) || input.stop_hook_active) process.exit(0);
const dir = path.join(root, 'harness', 'runs', fs.readFileSync(active, 'utf8').trim());
const rows = fs.readFileSync(path.join(dir, 'checks.md'), 'utf8').split('\n').filter((l) => /^\|\s*\d/.test(l));
const blank = rows.filter((l) => { const c = l.split('|').map((s) => s.trim()); return !/^(pass|fail|unresolved)$/.test(c[3] || '') || (c[3] === 'pass' && !c[4]); });
const age = (Date.now() - fs.statSync(path.join(dir, 'progress.md')).mtimeMs) / 60000;
const why = [];
if (blank.length) why.push(blank.length + ' check rows have no verdict, or pass with no evidence');
if (age > 30) why.push('progress.md not updated in the last 30 minutes');
if (why.length) { process.stderr.write('Before stopping: ' + why.join('; ') + '. Update harness files, then stop.'); process.exit(2); }
