// Private-bank items by id, server to server, for the AceTheDAT portal's deck ("Practice this").
//
//   POST { ids: ['bio:bio-mtr-001', 'gc:gc-0001', ...] }   at most MAX_IDS ids
//     200 { ok: true, items: [...] }   in the order asked, in the student item shape (studentItem)
//     400 { ok: false, error }         no ids, too many, an unknown id, a Reading item, or an
//                                      item on the scope-exclusion list
//     401 { ok: false, error }         missing or wrong server key
//     503 { ok: false, error: 'not_configured' }   ACE_BANK_SERVER_KEY is not set here
//
// Who may call: only a server holding the shared key, sent as X-Ace-Bank-Server-Key. The key lives
// in env ACE_BANK_SERVER_KEY on this site and on the portal site (32+ characters, compared in
// constant time, never logged or echoed). There is no browser path: no session, no cookie, no CORS.
//
// Which items: Biology, Gen Chem, OChem and QR from bank-private/ (the same bundle the pool and the
// forms read), never an excluded one. Approval in the review is NOT required here (Thomas,
// 2026-12-13: the portal deck serves every released question in the original banks). The portal
// decides which ids are released and linked to a card (its public/decks/bank-links.json) and asks
// for five at a time; this function only hands over what it is asked for.
import { json } from '../lib/ace-token.mjs';
import { bankOfId, deliverable, itemById, studentItem } from '../lib/ace-bank-store.mjs';

export const MAX_IDS = 5;
export const KEY_HEADER = 'x-ace-bank-server-key';
const SECTIONS = new Set(['bio', 'gchem', 'ochem', 'qr']);
const ID_RE = /^(bio|gc|oc|qr):[A-Za-z0-9_-]{1,48}$/;

function same(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || a.length !== b.length) return false;
  let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

/** Is the server key configured, and did the caller send it? */
export function keyCheck(req, env) {
  const key = env.ACE_BANK_SERVER_KEY;
  if (typeof key !== 'string' || key.length < 32) return 'not_configured';
  return same(req.headers.get(KEY_HEADER), key) ? 'ok' : 'denied';
}

/** Pure: the items for a list of ids, or { error }. */
export function itemsFor(raw, opts) {
  if (!Array.isArray(raw) || !raw.length) return { error: 'ids required' };
  if (raw.length > MAX_IDS) return { error: 'at most ' + MAX_IDS + ' ids' };
  const ids = [...new Set(raw.map((x) => String(x || '').trim()))];
  const items = [];
  for (const id of ids) {
    if (!ID_RE.test(id) || !SECTIONS.has(bankOfId(id))) return { error: 'unknown item' };
    if (!deliverable(id, opts)) return { error: 'unknown item' };
    const it = itemById(id, opts);
    if (!it || it.section !== bankOfId(id)) return { error: 'unknown item' };
    items.push(studentItem(it));
  }
  return { items };
}

export async function handleItems(req, { env = process.env, opts } = {}) {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'POST' });
  const k = keyCheck(req, env);
  if (k === 'not_configured') return json(503, { ok: false, error: 'not_configured' });
  if (k !== 'ok') return json(401, { ok: false, error: 'denied' });
  let body = null;
  try { body = await req.json(); } catch (e) { body = null; }
  const r = itemsFor(body && body.ids, opts);
  if (r.error) return json(400, { ok: false, error: r.error });
  return json(200, { ok: true, items: r.items }, { 'Cache-Control': 'private, no-store' });
}

export default async (req) => {
  try { return await handleItems(req); } catch (e) { return json(500, { ok: false, error: 'server' }); }
};
