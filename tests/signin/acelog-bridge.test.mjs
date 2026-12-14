// Ace Labs practice-test misses into the portal's Ace Log (2026-12-13). node --test tests/signin/
import test from 'node:test';
import assert from 'node:assert/strict';
import { aceLogRows, upsertAceLog, TEST_SOURCES } from '../../netlify/lib/ace-portal-acelog.mjs';
import { handleProgress } from '../../netlify/functions/ace-progress.mjs';
import { ON, NOW, sessionToken, req, fakeAirtable } from './helpers.mjs';

const T = NOW * 1000;
const testMiss = (id, at, extra = {}) => ({ id, section: 'gchem', topic: 'buffers', skill: 'gc_buffers', picked: 2, answer: 0, ok: false, ms: 50000, at, src: 'full-length', set: 'full-length-x', kind: 'test', ...extra });

test('only practice-test misses with a known subtopic become rows (Ace Log is practice tests only)', () => {
  const rows = aceLogRows('S22', [
    testMiss('gc-1', T),
    testMiss('gc-2', T + 1, { ok: true }),                       // right: no
    testMiss('gc-3', T + 2, { kind: 'practice', src: 'quick-check' }),   // drill: no
    testMiss('gc-4', T + 3, { kind: 'repair', src: 'repair' }),  // repair: no
    testMiss('gc-5', T + 4, { src: 'diagnostic' }),              // the free diagnostic is not a practice test: no
    testMiss('gc-6', T + 5, { src: 'climb' }),                   // mini test: no
    testMiss('gc-7', T + 6, { skill: 'gchem' }),                 // no canonical subtopic: no
    testMiss('gc-8', T + 7, { assisted: true }),                 // opened a lesson first: no
    testMiss('pat-9', T + 8, { src: 'pat-test', section: 'pat', skill: 'pat_keyhole_3d' }),
  ], { now: T + 1e5 });
  assert.deepEqual(rows.map((r) => r['Client Submit ID']), [`acelabs:S22:gc-1:${T}`, `acelabs:S22:pat-9:${T + 8}`]);
  assert.equal(rows[1].Section, 'PAT'); assert.equal(rows[1]['Question Source'], 'Ace Labs: PAT test');
  const r = rows[0];
  assert.equal(r['Student Portal ID'], 'S22');
  assert.equal(r['Concept ID'], 'gc_buffers');
  assert.equal(r.Concept, 'Buffers & Henderson-Hasselbalch');
  assert.equal(r.Section, 'GChem');
  assert.equal(r['Question Source'], 'Ace Labs: Full-length test');
  assert.equal(r['My Answer'], 'C'); assert.equal(r['Correct Answer'], 'A');
  assert.equal(r.Date, new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(T)));
  assert.equal(aceLogRows('S22', [testMiss('gc-1', Date.UTC(2026, 11, 14, 1, 40))], { now: Date.UTC(2026, 11, 15) })[0].Date, '2026-12-13');   // 8:40 pm Eastern
  assert.equal('Coach Review Status' in r, false);   // never overwrite a coach's review
  assert.ok(Object.keys(TEST_SOURCES).includes('full-length'));
});

test('the same miss twice in one push is one row; bad ids and times are dropped', () => {
  const rows = aceLogRows('S22', [testMiss('gc-1', T), testMiss('gc-1', T), testMiss('bad id!', T), testMiss('gc-2', 5)], { now: T + 1e5 });
  assert.equal(rows.length, 1);
});

test('upsert merges on Client Submit ID, ten at a time', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, body: JSON.parse(init.body), method: init.method }); return new Response('{}', { status: 200 }); };
  const rows = aceLogRows('S22', Array.from({ length: 23 }, (_, i) => testMiss(`gc-${i}`, T + i)), { now: T + 1e5 });
  assert.equal(await upsertAceLog(rows, { AIRTABLE_PAT: 'p' }, fetchImpl), 23);
  assert.equal(calls.length, 3);
  assert.ok(calls.every((c) => c.method === 'PATCH' && c.url.includes('/appDXSpdJuc3WvtYU/Ace%20Log')));
  assert.deepEqual(calls[0].body.performUpsert, { fieldsToMergeOn: ['Client Submit ID'] });
  assert.equal(calls[0].body.records.length, 10);
});

function db() {
  const base = fakeAirtable();
  const aceLog = new Map();
  const fetchImpl = async (url, init = {}) => {
    if (String(url).includes('/Ace%20Log')) {
      const body = JSON.parse(init.body);
      for (const r of body.records) aceLog.set(r.fields['Client Submit ID'], r.fields);   // upsert
      return new Response('{}', { status: 200 });
    }
    return base.fetchImpl(url, init);
  };
  return { ...base, fetchImpl, aceLog };
}
const post = async (d, claims, body) => handleProgress(req('/.netlify/functions/ace-progress', { method: 'POST', headers: { 'x-ace-session': await sessionToken(claims) }, body }), { env: ON, fetchImpl: d.fetchImpl, now: NOW });

test('a portal student pushing a test: misses land in the Ace Log under their own id, once, however often it is sent', async () => {
  const d = db();
  const body = { student: 'S22', attempts: [testMiss('gc-1', T - 5000), testMiss('gc-2', T - 4000), testMiss('gc-3', T - 3000, { ok: true })] };
  const a = await post(d, { sub: 'S22' }, body);
  assert.equal(a.status, 200); assert.equal((await a.json()).aceLog, 2);
  await post(d, { sub: 'S22' }, body);   // a retry
  assert.equal(d.aceLog.size, 2);
  assert.ok([...d.aceLog.values()].every((f) => f['Student Portal ID'] === 'S22'));
});

test('a student cannot write another id, and an email account writes no Ace Log rows', async () => {
  const d = db();
  const res = await post(d, { sub: 'S22' }, { student: 'S35', attempts: [testMiss('gc-1', T - 5000)] });
  assert.equal(res.status, 403); assert.equal(d.aceLog.size, 0);
  const e = await post(d, { sub: 'S22', src: 'email' }, { attempts: [testMiss('gc-1', T - 5000)] });
  assert.equal(e.status, 200); assert.equal(d.aceLog.size, 0);
});

test('Airtable busy: the push answers 503 so the browser keeps its outbox and sends again', async () => {
  const base = fakeAirtable();
  const fetchImpl = async (url, init = {}) => (String(url).includes('/Ace%20Log') ? new Response('{}', { status: 503 }) : base.fetchImpl(url, init));
  const res = await handleProgress(req('/.netlify/functions/ace-progress', { method: 'POST', headers: { 'x-ace-session': await sessionToken({}) }, body: { attempts: [testMiss('gc-1', T - 5000)] } }), { env: ON, fetchImpl, now: NOW });
  assert.equal(res.status, 503);
  const refused = async (url, init = {}) => (String(url).includes('/Ace%20Log') ? new Response('{}', { status: 422 }) : base.fetchImpl(url, init));
  const r2 = await handleProgress(req('/.netlify/functions/ace-progress', { method: 'POST', headers: { 'x-ace-session': await sessionToken({}) }, body: { attempts: [testMiss('gc-1', T - 5000)] } }), { env: ON, fetchImpl: refused, now: NOW });
  assert.equal(r2.status, 200); assert.equal((await r2.json()).aceLog, -1);
});
