// Portal mode (2026-12-13): a coaching student from the portal is signed in while the gate is off.
// node --test tests/signin/
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { handoffKey, portalHandoffEnabled, sessionFromRequest, verifyToken, sessionSecret, cleanProfile, SESSION_TYP, SESSION_COOKIE } from '../../netlify/lib/ace-token.mjs';
import { handleExchange } from '../../netlify/functions/ace-session-exchange.mjs';
import { handleSession } from '../../netlify/functions/ace-session.mjs';
import { decide } from '../../netlify/lib/ace-gate-core.mjs';
import { HOST, NOW, portalHandoff, req } from './helpers.mjs';

const BANK = 'bank-server-key-shared-by-both-sites-0123456789';
const DERIVED = crypto.createHmac('sha256', BANK).update('ace-labs-handoff-v1').digest('base64url');   // what the portal signs with
const PORTAL_MODE = { ACE_BANK_SERVER_KEY: BANK };   // no ACE_LABS_SIGN_IN, no ACE_LABS_HANDOFF_SECRET
const post = (token) => req('/.netlify/functions/ace-session-exchange', { method: 'POST', body: { token } });
const memoryJti = () => { const seen = new Set(); return { used: async (j) => seen.has(j), mark: async (j) => { seen.add(j); } }; };

test('the handoff key is derived from the bank key the same way the portal derives it, and is not the bank key', async () => {
  assert.equal(await handoffKey(PORTAL_MODE), DERIVED);
  assert.notEqual(DERIVED, BANK);
  assert.equal(await handoffKey({ ACE_BANK_SERVER_KEY: BANK, ACE_LABS_HANDOFF_SECRET: 'x'.repeat(40) }), 'x'.repeat(40));
  assert.equal(await handoffKey({ ACE_BANK_SERVER_KEY: 'short' }), '');
  assert.equal(portalHandoffEnabled(PORTAL_MODE), true);
  assert.equal(portalHandoffEnabled({}), false);
});

test('gate off: a portal token signs the student in and carries the profile', async () => {
  const tok = portalHandoff({ prof: { first: 'Thomas', testDate: '2027-01-09', coach: 'Sarah' } }, DERIVED);
  const res = await handleExchange(post(tok), { env: PORTAL_MODE, now: NOW, jtiStore: memoryJti() });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.sub, 'S22'); assert.equal(body.src, 'portal'); assert.equal(body.gate, false);
  assert.deepEqual(body.profile, { first: 'Thomas', testDate: '2027-01-09', coach: 'Sarah' });
  assert.equal(body.portal, 'https://acethedat-portal.netlify.app');
  const s = await verifyToken(body.token, await sessionSecret(DERIVED), { typ: SESSION_TYP, now: NOW });
  assert.deepEqual(s.ent, ['all']); assert.deepEqual(s.prof, body.profile);
  // the session is recognised by every function
  assert.equal((await sessionFromRequest(req('/x', { headers: { 'x-ace-session': body.token } }), PORTAL_MODE, { now: NOW })).sub, 'S22');
  const st = await (await handleSession(req('/s', { headers: { 'x-ace-session': body.token } }), { env: PORTAL_MODE, now: NOW })).json();
  assert.equal(st.enabled, false); assert.equal(st.handoff, true); assert.equal(st.signedIn, true); assert.deepEqual(st.profile, body.profile);
});

test('gate off: a token signed with the raw bank key (or anything else) is refused', async () => {
  for (const key of [BANK, 'another-secret-0123456789-abcdefghijklmnop']) {
    const res = await handleExchange(post(portalHandoff({}, key)), { env: PORTAL_MODE, now: NOW, jtiStore: null });
    assert.equal(res.status, 401); assert.equal(res.headers.get('set-cookie'), null);
  }
});

test('gate off: replay, expiry and audience still hold', async () => {
  const jti = memoryJti();
  const tok = portalHandoff({}, DERIVED);
  assert.equal((await handleExchange(post(tok), { env: PORTAL_MODE, now: NOW, jtiStore: jti })).status, 200);
  const again = await handleExchange(post(tok), { env: PORTAL_MODE, now: NOW, jtiStore: jti });
  assert.equal(again.status, 401); assert.equal((await again.json()).error, 'already_used');
  const late = await handleExchange(post(portalHandoff({}, DERIVED)), { env: PORTAL_MODE, now: NOW + 121, jtiStore: null });
  assert.equal((await late.json()).error, 'expired');
  const other = await handleExchange(post(portalHandoff({ aud: 'evil.example' }, DERIVED)), { env: PORTAL_MODE, now: NOW, jtiStore: null });
  assert.equal((await other.json()).error, 'wrong_audience');
});

test('profile claims are cleaned: no markup, no odd dates, no profile for a coach', async () => {
  assert.deepEqual(cleanProfile({ first: '<img src=x>Tom', testDate: '2027-1-9', coach: 'Sarah;drop' }), { first: 'img srcxTom', testDate: '', coach: 'Sarahdrop' });
  assert.equal(cleanProfile({}), null);
  const coach = portalHandoff({ sub: 'coach:chapman', role: 'coach', view: 'S22', prof: { first: 'X' } }, DERIVED);
  const body = await (await handleExchange(post(coach), { env: PORTAL_MODE, now: NOW, jtiStore: null })).json();
  assert.equal(body.profile, null);
});

test('standalone visitors: with the gate off, the gate still passes every page and file', async () => {
  for (const p of ['/', '/tools/bio/', '/data/bio.json', '/prometric-mock.html']) {
    assert.deepEqual(await decide(new Request(`https://${HOST}${p}`), PORTAL_MODE), { action: 'pass' });
  }
  const anon = await (await handleSession(req('/s'), { env: PORTAL_MODE, now: NOW })).json();
  assert.equal(anon.enabled, false); assert.equal(anon.signedIn, false);
});

test('gate on with only the bank key: sessions from the derived key pass the gate', async () => {
  const env = { ...PORTAL_MODE, ACE_LABS_SIGN_IN: 'on' };
  const body = await (await handleExchange(post(portalHandoff({}, DERIVED)), { env, now: NOW, jtiStore: null })).json();
  const s = await sessionFromRequest(req('/x', { headers: { cookie: `${SESSION_COOKIE}=${body.token}` } }), env, { now: NOW });
  assert.equal(s.sub, 'S22');
});
