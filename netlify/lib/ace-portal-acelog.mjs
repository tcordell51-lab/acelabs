// Ace Labs practice-test misses into the portal's Ace Log (2026-12-13).
//
// A coaching student who signs in from the portal takes Ace Labs tests. Each wrong answer on a
// practice test is written to the portal's Ace Log, so the portal (the personal deck, Focus Two,
// the plan, the coach's views) sees it with the rest of their practice test misses.
//
// Thomas's standing rule (portal, 2026-11-27): the Ace Log is for PRACTICE TESTS ONLY. Question
// bank, drill, lab and Repair misses are never written there. So only answers that Ace Labs records
// as a test (kind 'test') from one of the practice tests in TEST_SOURCES count. Drill misses stay in
// the student's Ace Labs record (Tool State), which the coach already reads.
//
// Row (Ace Log, base appDXSpdJuc3WvtYU, existing fields only, no schema change):
//   Student Portal ID   the verified session's id, never the body's
//   Client Submit ID    acelabs:<Portal ID>:<question id>:<answered at>  (the de-dupe key)
//   Concept ID          the canonical subtopic id (portal curriculum, scripts/bank/taxonomy.json)
//   Concept             the subtopic's name
//   Section             Bio | GChem | OChem | QR | PAT | RC
//   Question Source     "Ace Labs: <test name>"
//   Date / Created At   the day and time it was answered
//   My Answer / Correct Answer   letters
// Nothing a coach or the student edits later (review status, notes, Resolved) is ever sent, so an
// upsert of the same miss never undoes their work.
//
// Idempotent: Airtable upsert on Client Submit ID (performUpsert), so a retried push, a second
// device or a replayed outbox never adds a second row. A miss without a canonical subtopic is not
// written (the portal could not place it). At most MAX_ROWS per push.

import { loadJson } from './ace-bank-store.mjs';

export const ACE_LOG_TABLE = 'Ace Log';
export const MAX_ROWS = 120;
const AIRTABLE = 'https://api.airtable.com/v0';
const BASE_ID = 'appDXSpdJuc3WvtYU';

/** The Ace Labs tests that are practice tests, and the name the Ace Log shows. */
export const TEST_SOURCES = Object.freeze({
  'full-length': 'Full-length test',
  'pat-test': 'PAT test',
  rc: 'Reading section',
  'ochem-summit': 'The Summit, timed',
});

export const SECTION_LABEL = Object.freeze({ bio: 'Bio', gchem: 'GChem', ochem: 'OChem', qr: 'QR', pat: 'PAT', rc: 'RC' });
const LETTERS = 'ABCDEFGH';

let taxonomyCache = null;
export function taxonomy() {
  if (!taxonomyCache) {
    const t = loadJson('scripts/bank/taxonomy.json');
    taxonomyCache = (t && t.subtopics) || {};
  }
  return taxonomyCache;
}

function letter(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < LETTERS.length) return LETTERS[v];
  const s = String(v).trim().toUpperCase();
  return /^[A-H]$/.test(s) ? s : '';
}
// The Ace Log Date is a calendar day as the portal shows it. Students are in the US, so the day is
// taken in US Eastern time (an answer at 9 pm in the evening is not filed under tomorrow).
const DAY_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
function day(at) { return DAY_FMT.format(new Date(at)); }

/**
 * The Ace Log rows for one push. Pure. `attempts` is the raw push (before the Tool State
 * cleaner drops fields); every value is checked again here.
 */
/** True for an answer the Ace Log takes: a practice-test miss (the rest go to the portal deck only). */
export function isAceLogMiss(a) {
  return !!a && typeof a === 'object' && a.ok !== true && a.kind === 'test' && a.assisted !== true
    && Object.prototype.hasOwnProperty.call(TEST_SOURCES, String(a.src || ''));
}

export function aceLogRows(studentId, attempts, { subtopics = taxonomy(), now = Date.now() } = {}) {
  const out = []; const seen = new Set();
  for (const a of Array.isArray(attempts) ? attempts : []) {
    if (!isAceLogMiss(a)) continue;
    const src = String(a.src || '');
    const id = String(a.id || '');
    if (!id || id.length > 160 || /[^A-Za-z0-9_.:-]/.test(id)) continue;
    const at = Number(a.at);
    if (!Number.isFinite(at) || at < 1.6e12 || at > now + 864e5) continue;
    const skill = String(a.skill || '');
    const sub = Object.prototype.hasOwnProperty.call(subtopics, skill) ? subtopics[skill] : null;
    if (!sub) continue;
    const section = SECTION_LABEL[String(a.section || '')];
    if (!section) continue;
    const key = `acelabs:${studentId}:${id}:${Math.round(at)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      'Student Portal ID': studentId,
      'Client Submit ID': key,
      'Concept ID': skill,
      Concept: String(sub.name || skill).slice(0, 160),
      Section: section,
      'Question Source': `Ace Labs: ${TEST_SOURCES[src]}`,
      Date: day(at),
      'Created At': new Date(at).toISOString(),
      'My Answer': letter(a.picked),
      'Correct Answer': letter(a.answer),
    });
    if (out.length >= MAX_ROWS) break;
  }
  return out;
}

/** Upsert the rows on Client Submit ID, ten at a time. Returns how many were sent. */
export async function upsertAceLog(rows, env, fetchImpl = fetch) {
  if (!rows.length) return 0;
  const pat = env.AIRTABLE_PAT;
  if (!pat) return 0;
  const url = `${AIRTABLE}/${env.AIRTABLE_BASE_ID || BASE_ID}/${encodeURIComponent(ACE_LOG_TABLE)}`;
  let sent = 0;
  for (let i = 0; i < rows.length; i += 10) {
    const part = rows.slice(i, i + 10);
    const res = await fetchImpl(url, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${pat}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ performUpsert: { fieldsToMergeOn: ['Client Submit ID'] }, records: part.map((fields) => ({ fields })) }),
    });
    if (!res || !res.ok) throw Object.assign(new Error(`Ace Log ${res && res.status}`), { airtableStatus: res ? res.status : 0 });
    sent += part.length;
  }
  return sent;
}
