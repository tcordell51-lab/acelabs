// Ace Labs drill and Repair misses into the portal personal deck, never the Ace Log. node --test tests/signin/
import test from 'node:test';
import assert from 'node:assert/strict';
import { deckEntries, mergeDeckMisses, saveDeckMisses, MAX_KEPT, DECK_TOOL } from '../../netlify/lib/ace-portal-deck.mjs';
import { handleProgress } from '../../netlify/functions/ace-progress.mjs';
import { ON, NOW, sessionToken, req, fakeAirtable } from './helpers.mjs';

const T = NOW * 1000;
const miss = (id, at, extra = {}) => ({ id, section: 'gchem', topic: 'buffers', skill: 'gc_buffers', picked: 1, answer: 0, ok: false, ms: 9000, at, src: 'quick-check', set: 's', kind: 'practice', ...extra });

test('drill, lab, Repair and non-practice-test misses become deck entries; practice-test misses do not (they go to the Ace Log)', () => {
  const e = deckEntries([
    miss('gc-1', T),
    miss('gc-2', T + 1, { src: 'repair', kind: 'repair' }),
    miss('gc-3', T + 2, { src: 'diagnostic', kind: 'test' }),
    miss('gc-4', T + 3, { src: 'full-length', kind: 'test' }),   // Ace Log, not the deck
    miss('gc-5', T + 4, { ok: true }),
    miss('gc-6', T + 5, { assisted: true }),
    miss('gc-7', T + 6, { skill: 'buffers' }),                  // not a canonical subtopic
    miss('bad id!', T + 7),
  ], { now: T + 1e5 });
  assert.deepEqual(e.map((x) => x.id), [`gc-1:${T}`, `gc-2:${T + 1}`, `gc-3:${T + 2}`]);
  assert.deepEqual(e[1], { id: `gc-2:${T + 1}`, sub: 'gc_buffers', at: T + 1, src: 'repair', sec: 'GChem' });
});

test('merge: the same miss twice is one entry; past the cap the oldest go', () => {
  const a = deckEntries([miss('gc-1', T)], { now: T + 1e5 });
  const once = mergeDeckMisses([], a);
  const twice = mergeDeckMisses(once.misses, a);
  assert.equal(once.added, 1); assert.equal(twice.added, 0); assert.equal(twice.misses.length, 1);
  const many = Array.from({ length: MAX_KEPT + 50 }, (_, i) => ({ id: `q${i}:${T + i}`, sub: 'gc_buffers', at: T + i, src: 'x', sec: 'GChem' }));
  const capped = mergeDeckMisses([], many);
  assert.equal(capped.misses.length, MAX_KEPT); assert.equal(capped.misses[0].id, `q50:${T + 50}`);
});

function db() {
  const base = fakeAirtable();
  const deck = []; const aceLog = []; const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url); const method = init.method || 'GET';
    if (u.pathname.endsWith('/Ace%20Log')) { aceLog.push(...JSON.parse(init.body).records); return new Response('{}'); }
    const f = u.searchParams.get('filterByFormula') || '';
    if (/\{Key\}=/.test(f)) { calls.push(['GET', f]); return new Response(JSON.stringify({ records: deck })); }
    if (init.body) {
      const body = JSON.parse(init.body);
      const mine = body.records.filter((r) => r.fields && r.fields['Tool Name'] === DECK_TOOL);
      if (mine.length) {
        calls.push([method]);
        for (const r of mine) { if (method === 'POST') deck.push({ id: 'recDECK0000000001', fields: r.fields }); else Object.assign(deck.find((x) => x.id === r.id).fields, r.fields); }
        return new Response('{}');
      }
    }
    return base.fetchImpl(url, init);
  };
  return { fetchImpl, deck, aceLog, calls };
}
const post = async (d, claims, body) => handleProgress(req('/.netlify/functions/ace-progress', { method: 'POST', headers: { 'x-ace-session': await sessionToken(claims) }, body }), { env: ON, fetchImpl: d.fetchImpl, now: NOW });
const stored = (d) => JSON.parse(d.deck[0].fields['State JSON']).misses;

test('a portal student: drill and Repair misses land in <id>:labs-misses once, however often they are sent; none in the Ace Log', async () => {
  const d = db();
  const body = { attempts: [miss('gc-1', T - 9000), miss('gc-2', T - 8000, { src: 'repair', kind: 'repair' }), miss('gc-3', T - 7000, { ok: true })] };
  const r = await post(d, { sub: 'S22' }, body);
  assert.equal(r.status, 200); assert.equal((await r.json()).deck, 2);
  assert.equal(d.deck[0].fields.Key, 'S22:labs-misses'); assert.equal(d.deck[0].fields['Student Portal ID'], 'S22');
  const again = await post(d, { sub: 'S22' }, body);
  assert.equal((await again.json()).deck, 0);
  assert.equal(stored(d).length, 2); assert.equal(d.aceLog.length, 0);
  await post(d, { sub: 'S22' }, { attempts: [miss('gc-9', T - 1000)] });
  assert.equal(stored(d).length, 3);
  assert.equal(d.calls.filter((c) => c[0] === 'POST').length, 1);   // one row per student, updated after
});

test('a practice-test miss goes to the Ace Log and not the deck', async () => {
  const d = db();
  await post(d, { sub: 'S22' }, { attempts: [miss('gc-4', T - 9000, { src: 'full-length', kind: 'test' })] });
  assert.equal(d.aceLog.length, 1); assert.equal(d.deck.length, 0);
});

test('an email account or a coach never writes a deck row', async () => {
  const d = db();
  await post(d, { sub: 'S22', src: 'email' }, { attempts: [miss('gc-1', T - 9000)] });
  const c = await post(d, { sub: 'coach:chapman', role: 'coach', view: 'S22' }, { attempts: [miss('gc-1', T - 9000)] });
  assert.equal(c.status, 403); assert.equal(d.deck.length, 0);
});

test('Airtable busy on the deck row: 503 so the browser sends again; a refusal does not block progress', async () => {
  const busy = async (url, init = {}) => (String(url).includes('Key') || (init.body && init.body.includes(DECK_TOOL)) ? new Response('{}', { status: 503 }) : fakeAirtable().fetchImpl(url, init));
  assert.equal((await saveDeckMisses('S22', [miss('gc-1', T - 9000)], ON, async () => new Response('{}', { status: 503 }), { now: T }).catch((e) => e.airtableStatus)), 503);
  const r = await handleProgress(req('/.netlify/functions/ace-progress', { method: 'POST', headers: { 'x-ace-session': await sessionToken({}) }, body: { attempts: [miss('gc-1', T - 9000)] } }), { env: ON, fetchImpl: busy, now: NOW });
  assert.equal(r.status, 503);
  const refused = async (url, init = {}) => (String(url).includes('Key') ? new Response('{}', { status: 403 }) : fakeAirtable().fetchImpl(url, init));
  const r2 = await handleProgress(req('/.netlify/functions/ace-progress', { method: 'POST', headers: { 'x-ace-session': await sessionToken({}) }, body: { attempts: [miss('gc-1', T - 9000)] } }), { env: ON, fetchImpl: refused, now: NOW });
  assert.equal(r2.status, 200); assert.equal((await r2.json()).deck, -1);
});
