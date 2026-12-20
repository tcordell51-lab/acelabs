#!/usr/bin/env node
// lock.mjs : PreToolUse hook for file edits. The active run's progress.md lists the files it may
// edit ("Files this run may edit:"). Anything else is denied, so two runs never edit one file.
import fs from 'node:fs'; import path from 'node:path';
const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const file = path.relative(root, path.resolve(root, String(input?.tool_input?.file_path || ''))).split(path.sep).join('/');
const active = path.join(root, 'harness', 'ACTIVE');
if (!fs.existsSync(active)) process.exit(0); // no run active: plan mode, nothing to lock
const run = fs.readFileSync(active, 'utf8').trim();
const prog = path.join(root, 'harness', 'runs', run, 'progress.md');
const line = (fs.existsSync(prog) ? fs.readFileSync(prog, 'utf8') : '').split('\n').find((l) => l.startsWith('Files this run may edit:')) || '';
const globs = line.replace('Files this run may edit:', '').split(',').map((s) => s.trim()).filter(Boolean);
const toRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*') + '$');
if (file.startsWith('harness/') || file === 'CLAUDE.md' || globs.some((g) => toRe(g).test(file) || file === g)) process.exit(0);
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'lock: ' + file + ' is not in this run\'s file list (harness/runs/' + run + '/progress.md). Add it to the plan first.' } }));
