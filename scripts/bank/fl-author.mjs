// fl-author.mjs : the authoring format of the Ace Labs full-length tests (FL1 to FL5), its parser
// and its checks. No question text lives in this public repository: the sources sit in the private
// banks, in ace-bank-<bank>/fulllength/ (see scripts/bank/build-full-lengths.mjs).
//
// A source file is fl<N>-<sec>.fl (hand-written) or fl<N>-<sec>.jsonl (written by a generator that
// computes every number in code). Both give the same record:
//   { id, sec, test, n, topic, skill, canon, diff, trap, stem, choices[5], key (0-4),
//     ans, steps[3-5], traps {letter: text}, check {q, a}, trick, calc [], nocalc, quarantine,
//     passage (RC), qtype (RC), proof {para, quote} (RC) }
//
// The .fl format, one block per item:
//   === id: fl1-bio-01 | topic: cell-molecular | skill: bio.mtr | canon: bio_membrane_transport | diff: 2 | trap: reversed-direction
//   Q: the stem (more lines may follow until the first choice)
//   A) choice
//   B)* the key (an asterisk after the letter)
//   C) ... D) ... E) ...
//   ANS: the answer line            STEP: one per step (3 to 5)
//   WHY A: the trap line for A (one per wrong choice)
//   CHECK: question || answer       TRICK: a draft habit line (Thomas approves tricks later)
//   CALC: <expression> => <value as printed in the key>   (every numeric key; computed here)
//   CALCX: <expression> => <value>   (a number the reasoning rests on, checked here, not printed in the key)
//   NOCALC: why a number in the key needs no arithmetic (a counted fact, for example)
//   QUARANTINE: why (kept out of every test until fixed)
// RC adds a passage block and, per question, passage / type / proof fields:
//   === passage: fl1-rc-p1 | title: ... | topic: ...
//   P: paragraph (one P: line per paragraph)
//   === id: fl1-rc-01 | passage: fl1-rc-p1 | type: detail | proof: 3 | diff: 2 | trap: wrong-paragraph
//   PROOF: an exact clause from paragraph 3
// Markup: H_2O, SO_4^{2-}, 10^{-3} become true subscripts and superscripts at build time.
import crypto from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const W = createRequire(import.meta.url)(path.join(ROOT, 'shared/ace-walkthrough.js'));
export const L = 'ABCDE';

/* ---- sub and superscripts ---- */
const SUB = { ' ': '', '−': '₋', 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', '(': '₍', ')': '₎', x: 'ₓ', n: 'ₙ' };
const SUP = { ' ': '', '−': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '(': '⁽', ')': '⁾', n: 'ⁿ', x: 'ˣ', '.': '·' };
function mapChars(s, table, where) {
  return [...s].map((c) => { if (!(c in table)) throw new Error('no ' + where + ' form for "' + c + '" in "' + s + '"'); return table[c]; }).join('');
}
/** H_2O -> H₂O, Fe^{3+} -> Fe³⁺, 10^{-4} -> 10⁻⁴, x^2 -> x². Only digits and signs are touched. */
export function chemText(s) {
  if (s == null) return s;
  return String(s)
    .replace(/_\{([^}]*)\}/g, (_, t) => mapChars(t, SUB, 'subscript'))
    .replace(/\^\{([^}]*)\}/g, (_, t) => mapChars(t, SUP, 'superscript'))
    .replace(/([A-Za-z\)\]])_(\d+)/g, (_, a, d) => a + mapChars(d, SUB, 'subscript'))
    .replace(/\^(\d|[+-](?=[\s,.;:)]|$))/g, (_, d) => mapChars(d, SUP, 'superscript'));
}

/* ---- the .fl parser ---- */
function head(line) {
  const o = {};
  for (const part of line.replace(/^===\s*/, '').split('|')) {
    const i = part.indexOf(':'); if (i < 0) continue;
    o[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return o;
}
export function parseFl(text, file = '') {
  const items = [], passages = [];
  let cur = null, last = null;
  const lines = String(text).replace(/\r/g, '').split('\n');
  const flush = () => { if (cur) (cur.kind === 'passage' ? passages : items).push(cur); cur = null; last = null; };
  lines.forEach((raw, ln) => {
    const line = raw.replace(/\s+$/, '');
    const where = file + ':' + (ln + 1);
    if (/^\s*#/.test(line) && !cur) return;
    if (line.startsWith('===')) {
      flush();
      const h = head(line);
      if (h.passage && !h.id) cur = { kind: 'passage', id: h.passage, title: h.title || '', topic: h.topic || '', group: h.group || '', paragraphs: [], where };
      else cur = { kind: 'item', id: h.id, topic: h.topic || '', skill: h.skill || '', canon: h.canon || '', diff: Number(h.diff || 0), trap: h.trap || '',
        passage: h.passage || '', qtype: h.type || '', proofPara: h.proof ? Number(h.proof) : null, stem: '', choices: [], key: -1, steps: [], traps: {}, calc: [], where };
      return;
    }
    if (!cur) { if (line.trim()) throw new Error(where + ': text outside a block'); return; }
    if (!line.trim()) { last = null; return; }
    let m;
    if (cur.kind === 'passage') {
      if ((m = /^P:\s*(.*)$/.exec(line))) { cur.paragraphs.push(m[1]); last = 'p'; return; }
      if (last === 'p') { cur.paragraphs[cur.paragraphs.length - 1] += ' ' + line.trim(); return; }
      throw new Error(where + ': passage lines start with P:');
    }
    if ((m = /^Q:\s*(.*)$/.exec(line))) { cur.stem = m[1]; last = 'q'; return; }
    if ((m = /^([A-E])\)(\*?)\s*(.*)$/.exec(line))) {
      const i = L.indexOf(m[1]);
      if (i !== cur.choices.length) throw new Error(where + ': choice ' + m[1] + ' out of order');
      cur.choices.push(m[3]); if (m[2]) { if (cur.key >= 0) throw new Error(where + ': two keys'); cur.key = i; }
      last = 'c'; return;
    }
    if ((m = /^ANS:\s*(.*)$/.exec(line))) { cur.ans = m[1]; last = null; return; }
    if ((m = /^STEP:\s*(.*)$/.exec(line))) { cur.steps.push(m[1]); last = null; return; }
    if ((m = /^WHY ([A-E]):\s*(.*)$/.exec(line))) { cur.traps[m[1]] = m[2]; last = null; return; }
    if ((m = /^CHECK:\s*(.*?)\s*\|\|\s*(.*)$/.exec(line))) { cur.check = { q: m[1], a: m[2] }; last = null; return; }
    if ((m = /^TRICK:\s*(.*)$/.exec(line))) { cur.trick = m[1]; last = null; return; }
    if ((m = /^CALC(X?):\s*(.*?)\s*=>\s*(.*)$/.exec(line))) { cur.calc.push({ expr: m[2], want: m[3], loose: !!m[1] }); last = null; return; }
    if ((m = /^NOCALC:\s*(.*)$/.exec(line))) { cur.nocalc = m[1]; last = null; return; }
    if ((m = /^PROOF:\s*(.*)$/.exec(line))) { cur.proofQuote = m[1]; last = null; return; }
    if ((m = /^QUARANTINE:\s*(.*)$/.exec(line))) { cur.quarantine = m[1]; last = null; return; }
    if (last === 'q') { cur.stem += '\n' + line; return; }
    if (last === 'c') { cur.choices[cur.choices.length - 1] += ' ' + line.trim(); return; }
    throw new Error(where + ': unknown line "' + line.slice(0, 40) + '"');
  });
  flush();
  return { items, passages };
}

/* ---- exact-enough arithmetic for CALC lines ---- */
const SAFE = /^[0-9eE+\-*/().,\s%a-zA-Z_]*$/;
const FUNCS = { sqrt: Math.sqrt, log10: Math.log10, ln: Math.log, exp: Math.exp, abs: Math.abs, round: Math.round, min: Math.min, max: Math.max, pow: Math.pow, fact: (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; },
  C: (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; }, P: (n, k) => { let r = 1; for (let i = 0; i < k; i++) r *= n - i; return r; } };
export function evalCalc(expr) {
  const e = String(expr).replace(/\^/g, '**').replace(/×/g, '*').replace(/−/g, '-');
  if (!SAFE.test(e.replace(/\*\*/g, ''))) throw new Error('unsafe CALC expression: ' + expr);
  const names = (e.replace(/\d*\.?\d+e[+-]?\d+/gi, '0').match(/[a-z_][a-z_0-9]*/gi) || []);
  for (const n of names) if (!(n in FUNCS)) throw new Error('unknown name in CALC: ' + n);
  // eslint-disable-next-line no-new-func
  return Function(...Object.keys(FUNCS), '"use strict"; return (' + e + ');')(...Object.values(FUNCS));
}
/** "1.2 x 10^{-3}", "3/8", "45%", "-0.76", "1,250" -> a number (or null). */
export function parseNum(s) {
  let t = String(s).replace(/,(?=\d{3})/g, '').replace(/−/g, '-').replace(/^\+/, '').trim().replace(/(\d)\.$/, '$1');   // "160." marks sig figs
  let m = /^(-?\d*\.?\d+)\s*[x×]\s*10\^?\{?(-?\d+)\}?$/.exec(t);
  if (m) return Number(m[1]) * Math.pow(10, Number(m[2]));
  if ((m = /^(-?\d+)\s*\/\s*(\d+)$/.exec(t))) return Number(m[1]) / Number(m[2]);
  if ((m = /^(-?\d*\.?\d+)\s*%$/.exec(t))) return Number(m[1]);
  if ((m = /^-?\d*\.?\d+$/.exec(t))) return Number(t);
  return null;
}
/** The number a choice leads with ("1.3 x 10^{-5} M" -> 1.3e-5), or null. */
export function leadNum(s) {
  const m = /^\s*([+\-−]?\d[\d,]*\.?\d*(?:\s*[x×]\s*10\^?\{?[+\-−]?\d+\}?)?(?:\s*\/\s*\d+)?)/.exec(String(s));
  return m ? parseNum(m[1]) : null;
}
export function checkCalc(rec) {
  const p = [];
  for (const c of rec.calc || []) {
    let v; try { v = evalCalc(c.expr); } catch (e) { p.push('calc: ' + e.message); continue; }
    const want = parseNum(c.want);
    if (want == null) { p.push('calc: cannot read "' + c.want + '"'); continue; }
    if (!Number.isFinite(v)) { p.push('calc: ' + c.expr + ' is not a number'); continue; }
    const tol = want !== 0 ? Math.abs(want) * 0.006 : 1e-12;   // relative: tiny constants (10^-19) need it
    if (Math.abs(v - want) > tol) p.push('calc: ' + c.expr + ' = ' + v + ', not ' + c.want);
    const keyText = rec.choices[rec.key] || '';
    // no other choice may carry the computed value
    rec.choices.forEach((ch, i) => {
      if (i === rec.key) return;
      const n = leadNum(ch);
      if (!c.loose && n != null && Math.abs(n - want) <= (want !== 0 ? Math.abs(want) * 1e-6 : 1e-12)) p.push('calc: choice ' + L[i] + ' also equals ' + c.want);
    });
    if (!c.loose && !keyText.replace(/\s+/g, ' ').includes(c.want.replace(/\s+/g, ' '))) p.push('calc: the key "' + keyText + '" does not show ' + c.want);
  }
  return p;
}

/* ---- the checks every item must pass ---- */
const DASH = /[\u2012\u2013\u2014\u2015]/;
const EMOJI = /[\u2600-\u27BF\u2B00-\u2BFF]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/;
const NAMES = /\b(?:dat[\s-]?)?booster\b(?!\s+(?:shot|dose|vaccin|immuni|injection))|boot[\s-]?camps?\b|\bkaplan\b(?!-meier)|princeton\s+review|\bdestroyer\b|\bchad'?s\b|\bprep\s*scholar\b/i;
const ABOVE = /\b(all|none|both) of the above\b/i;
const NUMERIC_KEY = /^[\s$~]*-?\d[\d,.\s]*(?:[x×]\s*10\^?\{?-?\d+\}?)?\s*(?:%|[A-Za-z°/·²³⁻⁺µ\s.()]*)?$/;

export function walkOf(rec) {
  const traps = {};
  rec.choices.forEach((_, i) => { if (i !== rec.key) traps[L[i]] = rec.traps[L[i]]; });
  return { answer: rec.ans, trick: { text: rec.trick || '', draft: true }, steps: rec.steps, traps, check: rec.check || null,
    sources: ['ACE DAT original full-length item ' + rec.id + ' (' + (rec.calc && rec.calc.length ? 'numbers computed in code' : rec.gen ? 'generated, numbers computed in code' : 'concept item') + ').', 'Written 2026-12. Review pending: Thomas approves on /coach/bank-review/ (Full lengths).'] };
}

/** Problems with one record (an empty list means it passes). */
export function checkRecord(rec) {
  const p = [];
  if (!rec.id) p.push('no id');
  if (!Array.isArray(rec.choices) || rec.choices.length !== 5) p.push('needs 5 choices, has ' + (rec.choices || []).length);
  if (!(rec.key >= 0 && rec.key < 5)) p.push('no key');
  const norm = (s) => String(s).replace(/\s+/g, ' ').trim();   // case matters: TT and tt are different genotypes
  if (new Set((rec.choices || []).map(norm)).size !== (rec.choices || []).length) p.push('two choices read the same');
  if (!rec.stem || rec.stem.length < 12) p.push('no stem');
  if (![1, 2, 3].includes(rec.diff)) p.push('difficulty must be 1, 2 or 3');
  if (rec.sec !== 'rc' && (!rec.topic || !rec.canon)) p.push('needs topic and canon tags');
  if (rec.sec === 'rc' && (!rec.passage || !rec.qtype)) p.push('RC needs passage and type');
  const all = [rec.stem, ...(rec.choices || []), rec.ans, ...(rec.steps || []), ...Object.values(rec.traps || {}), rec.check && rec.check.q, rec.check && rec.check.a, rec.trick].filter(Boolean).join('\n');
  if (DASH.test(all)) p.push('en or em dash');
  if (EMOJI.test(all)) p.push('emoji or glyph icon');
  if (NAMES.test(all)) p.push('names another prep company');
  if (ABOVE.test(all)) p.push('"of the above" choice');
  for (let i = 0; i < 5; i++) if (i !== rec.key && !(rec.traps || {})[L[i]]) p.push('no trap line for ' + L[i]);
  if (rec.traps && rec.traps[L[rec.key]]) p.push('a trap line on the key');
  p.push(...W.validate(walkOf(rec)).map((x) => 'walk: ' + x));
  p.push(...checkCalc(rec));
  const keyText = (rec.choices || [])[rec.key] || '';
  if (rec.sec !== 'rc' && NUMERIC_KEY.test(keyText) && /\d/.test(keyText) && !(rec.calc && rec.calc.length) && !rec.nocalc && !rec.gen) p.push('numeric key without a CALC line');
  return p;
}

/** After finish(): no markup may be left over. */
export function checkFinished(rec) {
  const all = [rec.stem, ...rec.choices, rec.ans, ...rec.steps, ...Object.values(rec.traps || {}), rec.check && rec.check.q, rec.check && rec.check.a, rec.trick].filter(Boolean).join('\n');
  return /[A-Za-z)]_\d|\^\{|_\{/.test(all) ? ['unconverted sub or superscript markup'] : [];
}

/** Convert markup to text and give the record its final shape. */
export function finish(rec, meta) {
  const t = (s) => chemText(s);
  const out = { ...rec, ...meta };
  out.stem = t(rec.stem); out.choices = rec.choices.map(t); out.ans = t(rec.ans); out.steps = rec.steps.map(t);
  out.traps = Object.fromEntries(Object.entries(rec.traps || {}).map(([k, v]) => [k, t(v)]));
  out.check = rec.check ? { q: t(rec.check.q), a: t(rec.check.a) } : null; out.trick = t(rec.trick || '');
  if (rec.proofQuote) out.proofQuote = t(rec.proofQuote);
  return out;
}

/** The Ace Labs item shape the review page and the full-length runner read. */
export function toAceItem(rec, extra = {}) {
  const walk = walkOf(rec);
  const traps = rec.choices.map((_, i) => (i === rec.key ? null : rec.traps[L[i]]));
  const why = [rec.ans].concat(rec.steps.map((s, i) => (i + 1) + '. ' + s.replace(/\*\*/g, ''))).join(' ');
  const it = { id: 'fl:' + rec.id.replace(/^fl/, 't'), bankId: rec.id, bank: 'full-lengths', section: rec.sec, test: rec.test, n: rec.n,
    topic: rec.topic, topicName: extra.topicName || rec.topic, skill: rec.skill, skillName: extra.skillName || rec.skill, canon: rec.canon, canonName: extra.canonName || rec.canon,
    difficulty: rec.diff, stem: rec.stem, choices: rec.choices, answer: rec.key, why, traps, trick: rec.trick ? rec.trick + ' (draft trick, Thomas to approve)' : '',
    walk, trapTags: rec.trap ? rec.trap.split(/[,\s]+/).filter(Boolean) : [], verify: rec.calc && rec.calc.length ? 'calc' : rec.gen ? 'generator' : 'concept' };
  if (rec.passage) { it.passageId = rec.passage; it.rcType = rec.qtype; if (rec.proofPara) it.proof = { para: rec.proofPara, quote: rec.proofQuote || '' }; }
  it.hash = itemHash(it);
  return it;
}
export function itemHash(it) {
  return crypto.createHash('sha256').update(JSON.stringify([it.stem, it.choices, it.answer, it.why, it.traps, it.walk, it.passageId || ''])).digest('hex').slice(0, 16);
}
export function passageHash(p) { return crypto.createHash('sha256').update(JSON.stringify([p.title, p.paragraphs])).digest('hex').slice(0, 16); }
