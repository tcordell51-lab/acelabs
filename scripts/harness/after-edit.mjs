#!/usr/bin/env node
// after-edit.mjs : PostToolUse hook. Runs the house glyph gate (no em dashes, no emoji) and a
// no-dental-school gate on the file just edited. Exit 2 sends the reason back to the session.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import path from 'node:path';
const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const file = String(input?.tool_input?.file_path || '');
if (!file || !fs.existsSync(file) || /node_modules|\.git\//.test(file)) process.exit(0);
const text = fs.readFileSync(file, 'utf8');
const problems = [];
if (!/^(docs|research|specs|harness)\//.test(path.relative(root, file)) && /\u2014/.test(text)) problems.push('em dash');
if (/\b(Kornberg|D1 hub|tommy-d1-hub|dental school lecture)\b/i.test(text)) problems.push('dental school material (keep D1 out of Ace Labs)');
try { execFileSync('node', [path.join(root, 'scripts/gate-house-glyphs.mjs'), root, '--baseline', path.join(root, 'scripts/glyph-baseline.json')], { stdio: 'pipe' }); }
catch (e) { problems.push('house glyph gate: ' + String(e.stdout || '').split('\n').slice(0, 3).join(' ')); }
if (problems.length) { process.stderr.write(path.relative(root, file) + ': ' + problems.join('; ')); process.exit(2); }
