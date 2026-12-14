// Ace Labs drill, lab and Repair misses into the portal's personal deck (2026-12-13, Thomas).
//
// A portal student's misses that do NOT belong in the Ace Log (everything except practice-test
// misses, see isAceLogMiss in ace-portal-acelog.mjs) are kept in ONE Tool State row the portal
// reads as an extra miss source for the personal deck (portal src/hooks/useAutoDeck.js):
//
//   Key                 "<Portal ID>:labs-misses"
//   Student Portal ID   the verified session's id, never the body's
//   Tool Name           "labs-misses"
//   State JSON          { v: 1, updated, misses: [{ id, sub, at, src, sec }] }   newest last
//     id   "<question id>:<answered at>"  stable, so a retried push or a second device never
//          counts the same miss twice
//     sub  canonical subtopic id (portal curriculum, scripts/bank/taxonomy.json); a miss without
//          one is not kept (the deck could not place it)
//
// Capped at MAX_KEPT (the newest win), so the cell stays far under Airtable's 100,000 characters.
// Never the Ace Log: Thomas's rule (2026-11-27) keeps that for practice tests only.

import { taxonomy, isAceLogMiss, SECTION_LABEL } from './ace-portal-acelog.mjs';

export const DECK_TOOL = 'labs-misses';
export const MAX_KEPT = 400;
const AIRTABLE = 'https://api.airtable.com/v0';
const BASE_ID = 'appDXSpdJuc3WvtYU';
const TABLE = 'Tool State';
const ID_RE = /^[A-Za-z0-9_.:-]{1,160}$/;

/** The deck entries for one push. Pure; every value is checked again here. */
export function deckEntries(attempts, { subtopics = taxonomy(), now = Date.now() } = {}) {
  const out = []; const seen = new Set();
  for (const a of Array.isArray(attempts) ? attempts : []) {
    if (!a || typeof a !== 'object' || a.ok === true || a.assisted === true || isAceLogMiss(a)) continue;
    const qid = String(a.id || '');
    if (!ID_RE.test(qid)) continue;
    const at = Number(a.at);
    if (!Number.isFinite(at) || at < 1.6e12 || at > now + 864e5) continue;
    const sub = String(a.skill || '');
    if (!Object.prototype.hasOwnProperty.call(subtopics, sub)) continue;
    const sec = SECTION_LABEL[String(a.section || '')];
    if (!sec) continue;
    const id = `${qid}:${Math.round(at)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, sub, at: Math.round(at), src: String(a.src || '').replace(/[^a-z0-9-]/gi, '').slice(0, 40), sec });
  }
  return out;
}

/** Stored list plus new entries: de-duplicated on id, oldest dropped past MAX_KEPT. Pure. */
export function mergeDeckMisses(stored, fresh) {
  const old = (Array.isArray(stored) ? stored : []).filter((m) => m && typeof m.id === 'string');
  const had = new Set(old.map((m) => m.id));
  const byId = new Map();
  for (const m of [...old, ...fresh]) if (!byId.has(m.id)) byId.set(m.id, m);
  const kept = [...byId.values()].sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0)).slice(-MAX_KEPT);
  const keptIds = new Set(kept.map((m) => m.id));
  return { misses: kept, added: fresh.filter((m) => !had.has(m.id) && keptIds.has(m.id)).length };
}

async function call(env, fetchImpl, path, init = {}, retry = 1) {
  const res = await fetchImpl(`${AIRTABLE}/${env.ACE_LABS_AIRTABLE_BASE || BASE_ID}/${encodeURIComponent(TABLE)}${path}`, {
    method: init.method || 'GET', headers: { Authorization: `Bearer ${env.AIRTABLE_PAT}`, 'Content-Type': 'application/json' }, body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (res && res.status === 429 && retry > 0) { await new Promise((r) => setTimeout(r, 1200)); return call(env, fetchImpl, path, init, retry - 1); }
  if (!res || !res.ok) throw Object.assign(new Error(`Tool State ${res && res.status}`), { airtableStatus: res ? res.status : 0 });
  return res.json();
}

/** Add this push's deck misses to the student's labs-misses row. Returns how many were new. */
export async function saveDeckMisses(studentId, attempts, env, fetchImpl = fetch, { now = Date.now() } = {}) {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(studentId) || !env.AIRTABLE_PAT) return 0;
  const fresh = deckEntries(attempts, { now });
  if (!fresh.length) return 0;
  const key = `${studentId}:${DECK_TOOL}`;
  const data = await call(env, fetchImpl, `?maxRecords=5&filterByFormula=${encodeURIComponent(`{Key}='${key}'`)}`);
  // checked again: only this student's own row is ever read or changed
  const row = (data.records || []).find((r) => r && r.fields && r.fields.Key === key && r.fields['Student Portal ID'] === studentId);
  let stored = [];
  if (row) { try { stored = (JSON.parse(row.fields['State JSON'] || '{}') || {}).misses || []; } catch { stored = []; } }
  const { misses, added } = mergeDeckMisses(stored, fresh);
  if (!added) return 0;
  const fields = { Key: key, 'Student Portal ID': studentId, 'Tool Name': DECK_TOOL, 'State JSON': JSON.stringify({ v: 1, updated: now, misses }), 'Updated At': new Date(now).toISOString() };
  if (row) await call(env, fetchImpl, '', { method: 'PATCH', body: { records: [{ id: row.id, fields }] } });
  else await call(env, fetchImpl, '', { method: 'POST', body: { records: [{ fields }] } });
  return added;
}
