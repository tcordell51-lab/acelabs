// Walk-through sign-off: what ships, what a sitting holds, and where its decisions live.
// Used by scripts/build-ace-banks.mjs, scripts/build-free-samples.mjs,
// scripts/bank/apply-walk-review.mjs and netlify/functions/ace-bank-review.mjs (?walk=<section>).
//
// The rule (docs/ace-system-decisions.md, "Sign-off"): one 10-minute sitting per batch covers every
// flagged item, every item changed after its audit, and a random sample of 8. If the sample
// passes, the rest of the batch is approved. Any Hold sends the whole batch back.
//
//   batch     every record of one section's sidecar that could ship: status rewritten, not held
//             back (served: false), walk done where the section tracks it, its item in the served
//             bank, and a walk-through that fits the item (same key, a trap for each other choice).
//   cards     flagged records (sidecar flag) + changed records (scripts/bank/walk-review-must.json)
//             + 8 of the rest, drawn by a seed that only moves when a sitting is completed.
//   hash      each record is approved for the exact text a student would see (stem, choices, key,
//             answer line, steps, traps, check, an approved trick). Edit any of it and the
//             approval no longer counts: the build serves nothing for that record until it is
//             reviewed again.
//
// Decisions: Netlify Blobs, the same store as the question review (ace-bank-review).
//   key "walk/<section>"            { sitting, decisions: { [id]: { d, note, at, by, h, sitting } }, history: [...] }
//   key "log/<at>-walk-<id>"        one entry per tap, never overwritten
// Access: the reviewer only, checked by the caller (netlify/lib/ace-bank-store.mjs caller()).
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { json } from './ace-token.mjs';
import { findFile } from './ace-bank-store.mjs';

export const WALK_SECTIONS = {
  ochem: { name: 'Organic Chemistry', short: 'OChem', bank: 'data/ochem.json', sidecar: 'scripts/bank/out/ochem-explanations-standard.json' },
  gchem: { name: 'General Chemistry', short: 'Gen Chem', bank: 'data/gchem.json', sidecar: 'scripts/bank/out/gchem-explanations-standard.json' }
};
export const WALK_ALIAS = { ochem: 'ochem', oc: 'ochem', gchem: 'gchem', gc: 'gchem' };
export const MUST_FILE = 'scripts/bank/walk-review-must.json';
export const SAMPLE_SIZE = 8;
export const WALK_DECISIONS = ['approve', 'hold'];
const LETTERS = ['A', 'B', 'C', 'D', 'E'];

/* ---- the text a student sees ---- */
// Text marks from the standard (**bold**, x_2, x^{2+}) shown as plain text: the question card
// writes text only. Sub and superscript digits and signs become their Unicode forms.
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻', n: 'ⁿ', x: 'ˣ', y: 'ʸ' };
const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', '−': '₋' };
function script(s, map, mark) { return [...s].every((c) => map[c]) ? [...s].map((c) => map[c]).join('') : mark + '(' + s + ')'; }
export function plainText(s) {
  return String(s == null ? '' : s)
    .replace(/\*\*/g, '')
    .replace(/\^\{([^}]*)\}/g, (_, x) => script(x, SUP, '^'))
    .replace(/\^([0-9A-Za-z+\-−])/g, (_, x) => script(x, SUP, '^'))
    .replace(/_\{([^}]*)\}/g, (_, x) => ([...x].every((c) => SUB[c]) ? script(x, SUB, '_') : x))
    .replace(/([A-Za-z)\]])_([0-9])/g, (_, a, x) => a + SUB[x]);
}

/**
 * The item with its walk-through attached in the fields shared/ace-question.js shows, or null
 * when the record has none it may show. opts.check adds the check question (the served banks;
 * the free samples add it once the record is approved). A draft trick is never attached.
 */
export function withWalk(item, rec, opts = {}) {
  if (!rec || rec.status !== 'rewritten' || !rec.explain) return null;
  const ex = rec.explain;
  if (rec.key && rec.key !== LETTERS[item.answer]) return null;            // written for another key: never show
  const steps = (ex.steps || []).map((s) => plainText(typeof s === 'string' ? s : s.text));
  const traps = LETTERS.slice(0, item.choices.length).map((L, i) => (i === item.answer ? null : (ex.traps && ex.traps[L] ? plainText(ex.traps[L]) : null)));
  if (!ex.answer || steps.length < 3 || traps.some((t, i) => i !== item.answer && !t)) return null;
  const out = { ...item, why: plainText(ex.answer), steps, traps, walk: 'standard' };
  if (opts.check) {
    if (!ex.check || !ex.check.q || !ex.check.a) return null;
    out.check = { q: plainText(ex.check.q), a: plainText(ex.check.a) };
  }
  const t = ex.trick;
  if (t && t.approved && t.src && !t.draft && !t.pending) out.trick = plainText(t.text); else delete out.trick;
  return out;
}

/** May this record ship at all (before any approval)? */
export function eligible(rec) {
  return !!(rec && rec.status === 'rewritten' && rec.explain && rec.served !== false && (rec.walk == null || rec.walk === 'done'));
}
/** The hash of exactly what a student would see for this item with this walk-through, or null. */
export function walkHash(item, rec) {
  const w = item && withWalk(item, rec, { check: true });
  if (!w) return null;
  return createHash('sha256').update(JSON.stringify([w.stem, w.choices, w.answer, w.why, w.steps, w.traps, w.check, w.trick || null])).digest('hex').slice(0, 16);
}
/** Approved by a recorded sitting, for the text the record has now. */
export function isApproved(item, rec) {
  return !!(eligible(rec) && rec.review === 'approved' && rec.reviewedBy && rec.reviewedAt && rec.reviewHash && rec.reviewHash === walkHash(item, rec));
}
/**
 * The serving step: approved walk-throughs are attached, everything else passes through untouched.
 * Returns { items, served: [ids], stale: [ids marked approved whose text changed since] }.
 */
export function serveWalks(items, records) {
  const byId = new Map((records || []).map((r) => [r.id, r]));
  const served = [], stale = [];
  const out = items.map((it) => {
    const rec = byId.get(it.id);
    if (!rec || rec.review !== 'approved') return it;
    if (!isApproved(it, rec)) { stale.push(it.id); return it; }
    served.push(it.id);
    return withWalk(it, rec, { check: true });
  });
  return { items: out, served, stale };
}
/**
 * The gate on a served bank file: no walk-through without an approval, no approval without its
 * walk-through. sittings: the committed sitting records (scripts/bank/walk-reviews/), when given,
 * must back every approval.
 */
export function checkServed(section, items, records, sittings) {
  const problems = [];
  const byId = new Map((records || []).map((r) => [r.id, r]));
  const ok = new Set((sittings || []).filter((s) => s.section === section && s.outcome === 'approved').map((s) => s.sitting));
  for (const it of items) {
    const rec = byId.get(it.id);
    const approved = !!rec && isApproved(it, rec);
    if (it.walk === 'standard' && !approved) problems.push(`${it.id}: carries a walk-through but its record is not approved (review: ${rec ? rec.review : 'no record'})`);
    if (approved && it.walk !== 'standard') problems.push(`${it.id}: approved but served without its walk-through (run node scripts/build-ace-banks.mjs)`);
    if (approved) {
      const w = withWalk(it, rec, { check: true });
      for (const k of ['why', 'steps', 'traps', 'check']) if (it.walk === 'standard' && JSON.stringify(it[k]) !== JSON.stringify(w[k])) problems.push(`${it.id}: served ${k} is not the approved text`);
      if (sittings && !ok.has(rec.reviewSitting)) problems.push(`${it.id}: approved without a recorded sitting (scripts/bank/walk-reviews/${section}-sitting-${rec.reviewSitting}.json)`);
    }
    if (rec && rec.review === 'approved' && !approved) problems.push(`${it.id}: marked approved but the item or walk-through changed since (run node scripts/bank/apply-walk-review.mjs --reset-stale, then review again)`);
  }
  return problems;
}

/* ---- the sitting ---- */
const rank = (seed, id) => createHash('sha256').update(seed + '|' + id).digest('hex');
/**
 * The cards of one sitting. items: the served bank; records: the sidecar; must: { id: reason }.
 * Returns { cards: [{ id, why: ['flagged' | 'changed' | 'sample'], reason, h }], batch: { id: h },
 *           counts: { flagged, changed, sample, cards, batch }, blocked: [{ id, reason }] }.
 */
export function buildSitting(section, { items, records, must = {}, sitting = 1 }) {
  const byId = new Map(items.map((it) => [it.id, it]));
  const batch = {}, flagged = [], changed = [], rest = [], blocked = [];
  for (const rec of records) {
    const it = byId.get(rec.id);
    if (!it || !eligible(rec)) continue;
    const h = walkHash(it, rec);
    if (!h) { blocked.push({ id: rec.id, reason: rec.key && rec.key !== LETTERS[it.answer] ? `walk-through written for key ${rec.key}, the item is keyed ${LETTERS[it.answer]}` : 'walk-through is incomplete for this item (answer line, 3 steps, a trap for each other choice, check question)' }); continue; }
    batch[rec.id] = h;
    // a record held in an earlier sitting comes back as a must-review card until it is approved
    const why = must[rec.id] || (rec.review === 'hold' ? 'Held in sitting ' + (rec.reviewSitting || '') + (rec.reviewNote ? ': ' + rec.reviewNote : '') + '.' : '');
    if (rec.flag) flagged.push({ id: rec.id, why: why ? ['flagged', 'changed'] : ['flagged'], reason: [String(rec.flag), why].filter(Boolean).join(' | '), h });
    else if (why) changed.push({ id: rec.id, why: ['changed'], reason: String(why), h });
    else rest.push(rec.id);
  }
  const seed = section + ':' + sitting;
  const sample = rest.map((id) => [rank(seed, id), id]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, SAMPLE_SIZE).map(([, id]) => ({ id, why: ['sample'], reason: '', h: batch[id] }));
  const cards = [...flagged, ...changed, ...sample];
  return { cards, batch, blocked, seed,
    counts: { flagged: flagged.length, changed: cards.filter((c) => c.why.includes('changed')).length, changedOnly: changed.length, sample: sample.length, cards: cards.length, batch: Object.keys(batch).length } };
}
/** Where one card stands in this sitting: open | approve | hold | changed (edited since the tap). */
export function cardStatus(card, state) {
  const d = state.decisions && state.decisions[card.id];
  if (!d || d.sitting !== state.sitting) return 'open';
  return d.h === card.h ? d.d : 'changed';
}
/** The outcome by the rule, once every card is decided: { done, outcome, held: [{ id, note }], open }. */
export function outcomeOf(cards, state) {
  const held = [], open = [];
  for (const c of cards) { const s = cardStatus(c, state); if (s === 'hold') held.push({ id: c.id, note: state.decisions[c.id].note || '' }); else if (s !== 'approve') open.push(c.id); }
  return { done: open.length === 0 && cards.length > 0, outcome: held.length ? 'back' : 'approved', held, open: open.length };
}

/* ---- files (function bundle or repo) ---- */
const cache = {};
function readJson(rel) { const f = findFile(rel); return f ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; }
export function loadSection(section, opts) {
  if (opts && opts.walk && opts.walk[section]) return opts.walk[section];
  if (cache[section]) return cache[section];
  const cfg = WALK_SECTIONS[section];
  const bank = readJson(cfg.bank), side = readJson(cfg.sidecar), must = readJson(MUST_FILE);
  if (!bank || !side || !must) return null;                                  // fail closed: no list, no sitting
  return (cache[section] = { items: bank.items || [], records: side.records || [], must: (must[section] && must[section].ids) || {} });
}

/* ---- decisions (Blobs) ---- */
const stateKey = (section) => 'walk/' + section;
export async function readWalkState(store, section) {
  const v = await store.get(stateKey(section), { type: 'json' });
  const s = v && typeof v === 'object' ? v : {};
  return { sitting: Number.isInteger(s.sitting) && s.sitting > 0 ? s.sitting : 1, decisions: s.decisions && typeof s.decisions === 'object' ? s.decisions : {}, history: Array.isArray(s.history) ? s.history : [] };
}
const summaryOf = (h) => (h ? { sitting: h.sitting, completedAt: h.completedAt, outcome: h.outcome, held: h.held, cards: h.cards.length, batchSize: h.batchSize } : null);

/**
 * The walk-through sitting endpoints. The caller has already checked that this is the reviewer.
 *   GET  ?walk=ochem            the sitting: its cards (each with the item as it would ship) and status
 *   GET  ?walk=ochem&export=1   every completed sitting, the file scripts/bank/apply-walk-review.mjs reads
 *   POST ?walk=ochem { sitting, id, decision: approve | hold, note }
 *   POST ?walk=ochem { sitting, action: 'complete' }   only when every card is decided
 */
export async function handleWalk(req, { url, who, store, now = Date.now(), opts } = {}) {
  const section = WALK_ALIAS[url.searchParams.get('walk')];
  if (!section) return json(400, { ok: false, error: 'bad_section' });
  const data = loadSection(section, opts);
  if (!data) return json(503, { ok: false, error: 'walks_not_bundled' });
  const state = await readWalkState(store, section);
  const sit = buildSitting(section, { ...data, sitting: state.sitting });
  const cfg = WALK_SECTIONS[section];
  const by = who.session ? who.session.sub : 'review-key';

  if (req.method === 'GET') {
    if (url.searchParams.get('export')) {
      return json(200, { ok: true, format: 1, kind: 'ace-walk-review', section, exportedAt: now, sittings: state.history });
    }
    const byId = new Map(data.items.map((it) => [it.id, it])), recs = new Map(data.records.map((r) => [r.id, r]));
    const cards = sit.cards.map((c) => {
      const d = state.decisions[c.id];
      return { id: c.id, why: c.why, reason: c.reason, h: c.h, status: cardStatus(c, state), note: d && d.sitting === state.sitting ? d.note || '' : '',
        item: withWalk(byId.get(c.id), recs.get(c.id), { check: true }) };
    });
    const approved = data.records.filter((r) => byId.has(r.id) && isApproved(byId.get(r.id), r)).length;
    return json(200, { ok: true, section, name: cfg.name, short: cfg.short, sitting: state.sitting, counts: sit.counts, blocked: sit.blocked, cards,
      result: outcomeOf(sit.cards, state), last: summaryOf(state.history[state.history.length - 1]), approvedNow: approved, how: who.how });
  }

  if (req.method === 'POST') {
    let body; try { body = JSON.parse((await req.text()) || '{}'); } catch { return json(400, { ok: false, error: 'bad_json' }); }
    if (Number(body.sitting) !== state.sitting) return json(409, { ok: false, error: 'sitting_moved', sitting: state.sitting });
    if (body.action === 'complete') {
      const res = outcomeOf(sit.cards, state);
      if (!res.done) return json(409, { ok: false, error: 'cards_open', open: res.open });
      const entry = { sitting: state.sitting, section, completedAt: now, by, outcome: res.outcome, held: res.held, counts: sit.counts, batchSize: sit.counts.batch,
        cards: sit.cards.map((c) => { const d = state.decisions[c.id]; return { id: c.id, why: c.why, d: d.d, note: d.note || '', at: d.at, h: c.h }; }), batch: sit.batch };
      const next = { sitting: state.sitting + 1, decisions: {}, history: state.history.concat([entry]) };
      await store.setJSON(stateKey(section), next);
      await store.setJSON('log/' + now + '-walk-' + section + '-sitting-' + entry.sitting, { section, sitting: entry.sitting, outcome: entry.outcome, held: entry.held, by, at: now });
      return json(200, { ok: true, section, completed: summaryOf(entry), sitting: next.sitting });
    }
    const id = String(body.id || ''), d = String(body.decision || ''), note = String(body.note || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 500);
    if (!WALK_DECISIONS.includes(d)) return json(400, { ok: false, error: 'bad_decision' });
    const card = sit.cards.find((c) => c.id === id);
    if (!card) return json(404, { ok: false, error: 'not_in_sitting' });
    const entry = { d, note: d === 'hold' ? note : '', at: now, by, h: card.h, sitting: state.sitting };
    state.decisions[id] = entry;
    await store.setJSON(stateKey(section), state);
    await store.setJSON('log/' + now + '-walk-' + id, Object.assign({ id, section }, entry));
    return json(200, { ok: true, id, status: d, result: outcomeOf(sit.cards, state) });
  }
  return json(405, { ok: false, error: 'GET or POST' });
}
