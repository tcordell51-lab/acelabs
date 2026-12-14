// The coach review queue for the private banks (page: /coach/bank-review/, unlisted, not linked).
//
//   GET  ?section=bio                 the queue: ids in review order with their status, the counts,
//                                     and how far each new full-length form is from unlocking
//   GET  ?id=bio:bio-mtr-014          one item in full (stem, choices, key, the explanation for
//                                     every choice, skill tag, difficulty; RC adds the passage)
//   POST { id, decision, note }       decision: approve | fix | reject. A Fix needs a note.
//   GET  ?section=ochem-depth         the OChem depth batch: public source items hidden from students
//                                     and queued for his item-by-item review (scripts/bank/ochem-depth.json)
//   GET  ?section=ochem-depth&export=1   his decisions on that batch, the file
//                                     scripts/bank/apply-depth-review.mjs reads
//   GET  ?section=fl[&sub=bio|gc|oc|qr|rc|pat]   the five Ace Labs full-length tests, one subject at a
//                                     time, Test 1 to 5 in order, with review-minute estimates per subject
//   GET  ?section=fl&export=1         his decisions on them, the file scripts/bank/apply-full-length-review.mjs reads
//   GET or POST ?walk=ochem | gchem   the walk-through sign-off sitting (page: /coach/bank-review/walk/),
//                                     same reviewer check, see netlify/lib/ace-walk-review.mjs
//
// Thomas only (see netlify/lib/ace-bank-store.mjs for the access rules). Decisions are saved in
// Netlify Blobs (store ace-bank-review). Only approved items enter the student pool; nothing
// changes for students until he approves.
import { json } from '../lib/ace-token.mjs';
import { handleWalk } from '../lib/ace-walk-review.mjs';
import { BANKS, DEPTH_BANKS, DECISIONS, FL_BANK, blobStore, caller, flApproved, flFormStatus, flManifest, formStatus, itemById, loadBank, loadFlPassages, loadJson, loadPassages, readDecisions, reviewConfigured, statusOf, writeDecision } from '../lib/ace-bank-store.mjs';

const SECTION_BANK = { bio: 'bio', gc: 'gchem', gchem: 'gchem', ochem: 'ochem', qr: 'qr', rc: 'rc', 'ochem-depth': 'ochem-depth', fl: FL_BANK };
const QUEUE_SECTION = { bio: 'bio', gchem: 'gc', ochem: 'ochem', qr: 'qr', rc: 'rc', 'ochem-depth': 'ochem-depth', [FL_BANK]: 'fl' };
// Full lengths: one subject at a time (Thomas reviews about 3 hours a day, a subject a day), and inside a
// subject Test 1 to Test 5 in question order. Minutes are an estimate of review time, not test time.
export const FL_SUBJECTS = [
  { key: 'bio', name: 'Biology', perItem: 1.0 }, { key: 'gc', name: 'Gen Chem', perItem: 1.2 }, { key: 'oc', name: 'OChem', perItem: 1.2 },
  { key: 'qr', name: 'QR', perItem: 1.0 }, { key: 'rc', name: 'Reading', perItem: 1.0, perPassage: 6 }, { key: 'pat', name: 'PAT forms', perItem: 12 }
];
const FL_SEC = { bio: 'bio', gc: 'gc', oc: 'oc', qr: 'qr', rc: 'rc', pat: 'pat' };
export function flQueue(items, decisions, sub) {
  const subs = sub ? FL_SUBJECTS.filter((s) => s.key === sub) : FL_SUBJECTS;
  const rows = [];
  for (const s of subs) {
    items.filter((x) => x.section === FL_SEC[s.key]).sort((a, b) => a.test - b.test || a.n - b.n)
      .forEach((it) => rows.push({ id: it.id, part: s.key, test: it.test, status: statusOf(it, decisions), skill: it.canonName || it.skillName || it.rcType || 'PAT', difficulty: it.difficulty }));
  }
  const subjects = FL_SUBJECTS.map((s) => {
    const list = items.filter((x) => x.section === FL_SEC[s.key]);
    const passages = new Set(list.map((x) => x.passageId).filter(Boolean)).size;
    const open = list.filter((x) => ['open', 'changed'].includes(statusOf(x, decisions))).length;
    return { key: s.key, name: s.name, items: list.length, open, minutes: Math.round(list.length * s.perItem + passages * (s.perPassage || 0)) };
  });
  return { rows, subjects };
}

export async function handleReview(req, { env = process.env, store, now = Date.now(), opts } = {}) {
  if (!reviewConfigured(env)) return json(503, { ok: false, error: 'not_configured' });
  const write = req.method === 'POST';
  const who = await caller(req, env, { write });
  if (!who.reviewer) return json(who.session ? 403 : 401, { ok: false, error: who.session ? 'reviewer_only' : 'sign_in_required' });
  store = store || await blobStore(env);
  const url = new URL(req.url);
  if (url.searchParams.has('walk')) return handleWalk(req, { url, who, store, now, opts });
  const decisions = await readDecisions(store);

  if (req.method === 'GET') {
    const id = url.searchParams.get('id');
    if (id) {
      const it = itemById(id, opts);
      if (!it) return json(404, { ok: false, error: 'no_item' });
      const out = { ok: true, item: it, status: statusOf(it, decisions), decision: decisions[id] || null };
      if (it.passageId) { const p = (it.bank === FL_BANK ? loadFlPassages(opts) : loadPassages(opts))[it.passageId]; if (p) out.passage = { id: p.id, title: p.title, paragraphs: p.paragraphs }; }
      if (it.bank === FL_BANK) out.recorded = flApproved(it, flManifest(opts));
      return json(200, out);
    }
    const bank = SECTION_BANK[url.searchParams.get('section') || 'bio'];
    if (!bank) return json(400, { ok: false, error: 'bad_section' });
    const byId = Object.fromEntries(loadBank(bank, opts).map((x) => [x.id, x]));
    if (bank === FL_BANK) {
      const all = Object.values(byId);
      if (url.searchParams.get('export')) {
        return json(200, { ok: true, format: 1, kind: 'ace-fl-review', section: 'fl', exportedAt: now,
          decisions: Object.fromEntries(all.filter((x) => decisions[x.id]).map((x) => [x.id, decisions[x.id]])) });
      }
      const sub = url.searchParams.get('sub');
      if (sub && !FL_SUBJECTS.some((s) => s.key === sub)) return json(400, { ok: false, error: 'bad_sub' });
      const q = flQueue(all, decisions, sub);
      const counts = { open: 0, approve: 0, fix: 0, reject: 0, changed: 0 };
      q.rows.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
      const manifest = flManifest(opts);
      const tests = (manifest.tests || []).map((t) => flFormStatus(t, manifest, opts));
      return json(200, { ok: true, section: 'fl', fl: true, sub: sub || null, subjects: q.subjects, seedSize: q.rows.length, seedDone: q.rows.filter((r) => r.status !== 'open' && r.status !== 'changed').length,
        counts, items: q.rows, forms: tests, how: who.how });
    }
    if (DEPTH_BANKS[bank] && url.searchParams.get('export')) {
      // every decision on the batch, with the hash it was made for; the apply step checks each one
      return json(200, { ok: true, format: 1, kind: 'ace-depth-review', section: QUEUE_SECTION[bank], exportedAt: now,
        decisions: Object.fromEntries(Object.keys(byId).filter((id) => decisions[id]).map((id) => [id, decisions[id]])) });
    }
    // a depth batch is one short list, every item shown: the whole batch is the seed
    const q = DEPTH_BANKS[bank] ? { seed: Object.keys(byId), forms: [], bank: [] }
      : ((opts && opts.queue) || loadJson('scripts/bank/review-queue.json') || { sections: {} }).sections[QUEUE_SECTION[bank]] || { seed: [], forms: [], bank: [] };
    const row = (id, part) => { const it = byId[id]; return it ? { id, part, status: statusOf(it, decisions), skill: it.canonName || it.skillName, conf: it.conf, difficulty: it.difficulty } : null; };
    const list = [].concat(q.seed.map((id) => row(id, 'seed')), q.forms.map((id) => row(id, 'forms')), q.bank.map((id) => row(id, 'bank'))).filter(Boolean);
    const counts = { open: 0, approve: 0, fix: 0, reject: 0, changed: 0 };
    list.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
    const seedDone = list.filter((r) => r.part === 'seed' && r.status !== 'open' && r.status !== 'changed').length;
    const forms = DEPTH_BANKS[bank] ? [] : (((opts && opts.forms) || loadJson('scripts/bank/forms.json') || {}).forms || []).map((f) => formStatus(f, decisions, opts));
    return json(200, { ok: true, section: QUEUE_SECTION[bank], depth: !!DEPTH_BANKS[bank], seedSize: q.seed.length, seedDone, counts, items: list, forms, how: who.how });
  }

  if (req.method === 'POST') {
    let body; try { body = JSON.parse((await req.text()) || '{}'); } catch { return json(400, { ok: false, error: 'bad_json' }); }
    const id = String(body.id || ''), d = String(body.decision || ''), note = String(body.note || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 2000);
    if (!DECISIONS.includes(d)) return json(400, { ok: false, error: 'bad_decision' });
    if (d === 'fix' && !note) return json(400, { ok: false, error: 'fix_needs_note' });
    const it = itemById(id, opts);
    if (!it || !BANKS[it.bank.replace('ace-bank-', '')]) return json(404, { ok: false, error: 'no_item' });
    const entry = { d, note, at: now, by: who.session ? who.session.sub : 'review-key', h: it.hash };
    await writeDecision(store, id, entry);
    return json(200, { ok: true, id, status: d, decision: entry });
  }
  return json(405, { ok: false, error: 'GET or POST' });
}

export default async (req) => {
  try { return await handleReview(req); } catch (e) { return json(500, { ok: false, error: 'server' }); }
};
