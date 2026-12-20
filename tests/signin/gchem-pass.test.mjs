// The General Chemistry pass (Thomas, 2026-11-23): $99 for 90 days opens the audited Gen Chem core
// only (hub, public bank, the labs with no bank of their own); unaudited Gen Chem banks stay closed;
// $150 upgrades to everything from either subject pass; a refund takes back only that scope;
// comp rules are unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../../netlify/lib/ace-gate-core.mjs';
import { SESSION_COOKIE } from '../../netlify/lib/ace-token.mjs';
import { SCOPES, entitled, bankSections, subjectScopes } from '../../netlify/lib/ace-access.mjs';
import { memoryKv, findOrCreate, accountById, resolveAccess, grantPass, passUntil, offersFor, planCents, PLANS, SUBJECTS, sessionBody, mintAccountSession, DAY_MS } from '../../netlify/lib/ace-accounts.mjs';
import { signStripePayload, stripeProblem, paidKind } from '../../netlify/lib/ace-stripe.mjs';
import { handleCheckout } from '../../netlify/functions/ace-checkout.mjs';
import { handleWebhook } from '../../netlify/functions/ace-stripe-webhook.mjs';
import { handleAccount } from '../../netlify/functions/ace-account.mjs';
import { handleSession } from '../../netlify/functions/ace-session.mjs';
import { planNow } from '../../netlify/functions/ace-coach.mjs';
import { ON, NOW, sessionToken, req } from './helpers.mjs';

// ACE_LABS_FULL_PASS on: this file covers the rules for when the $249 pass and the $150 upgrade are on sale.
// The launch default (held) is covered by tests/signin/full-pass-held.test.mjs.
const ACC = { ...ON, ACE_LABS_ACCOUNTS: 'on', ACE_LABS_FULL_PASS: 'on', ACE_LABS_SITE_URL: 'https://acelabs.netlify.app', ACE_LABS_COACH_EMAILS: 'coach@acethedat.com' };
const MS = NOW * 1000;
const WHSEC = 'whsec_test_0123456789abcdef';
const STRIPE = { STRIPE_SECRET_KEY: 'sk_test_x', ACE_LABS_PASS_PRICE_ID: 'price_ALL', ACE_LABS_OCHEM_PRICE_ID: 'price_OCHEM', ACE_LABS_GCHEM_PRICE_ID: 'price_GCHEM', ACE_LABS_UPGRADE_PRICE_ID: 'price_UPGRADE', STRIPE_WEBHOOK_SECRET: WHSEC };
const ENV = { ...ACC, ...STRIPE };
const noLookups = { student: async () => null, crash: async () => null };
const go = (r, env = ACC) => decide(r, env, { now: NOW });
const cookieReq = async (p, claims) => req(p, { headers: { cookie: `${SESSION_COOKIE}=${await sessionToken(claims)}` } });
const gchem = { sub: 'ALABCDEFGHJK', src: 'email', acct: 'ALABCDEFGHJK', plan: 'gchem', ent: ['gchem', 'free-account'], until: NOW + 30 * 86400 };

const GCHEM_OPEN = ['/gc/', '/gc', '/gc/guacamole/', '/gc/vsepr/', '/data/gchem.json', '/tools/gc/trends.html', '/tools/gc/trends-data.json', '/tools/gc/lewis-sandbox.html', '/tools/gc/lewis-molecules.json'];
// not yet audited: stay closed to the Gen Chem pass (rule 1, polished core only)
const GCHEM_UNAUDITED = ['/tools/gc/', '/tools/gc/index.html', '/tools/gc/traps.html', '/tools/gc/traps-library.json', '/tools/gc/recognition-lab.html', '/tools/gc/recognition-stimuli.json', '/tools/gchem/', '/games/gchem.json'];
const OTHER_LOCKED = ['/oc/vsepr-not-here/', '/tools/ochem/', '/tools/organic/', '/tools/bio/', '/tools/qr/', '/shared/dat-mock-tests.js', '/prometric-mock.html'];

const PRICES = { price_ALL: 24900, price_OCHEM: 9900, price_GCHEM: 9900, price_UPGRADE: 15000 };
function fakeStripe(sessions = {}, amounts = PRICES) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const m = /\/v1\/prices\/([^/?]+)$/.exec(String(url));
    if (m) return amounts[m[1]] != null ? new Response(JSON.stringify({ object: 'price', id: m[1], active: true, type: 'one_time', recurring: null, currency: 'usd', unit_amount: amounts[m[1]] }), { status: 200 }) : new Response('{}', { status: 404 });
    if ((init.method || 'GET') === 'POST') return new Response(JSON.stringify({ id: 'cs_test_NEW', url: 'https://checkout.stripe.com/c/pay/cs_test_NEW' }), { status: 200 });
    const id = String(url).split('/').pop();
    return sessions[id] ? new Response(JSON.stringify(sessions[id]), { status: 200 }) : new Response('{}', { status: 404 });
  };
  return { calls, fetchImpl, form: () => new URLSearchParams(calls.filter((c) => c.init.method === 'POST').pop().init.body) };
}
async function emailHeaders(a, extra = {}) { return { 'x-ace-session': await sessionToken({ sub: a.id, acct: a.id, src: 'email', role: 'student', plan: 'free', ent: ['free-account'], ...extra }) }; }
const checkout = (headers, plan, st, kv, { now = MS, lookups = noLookups, env = ENV } = {}) => handleCheckout(req('/.netlify/functions/ace-checkout', { method: 'POST', headers, body: plan === undefined ? {} : { plan } }), { env, kv, lookups, fetchImpl: st.fetchImpl, now });
const paidSession = (id, acct, kind, extra = {}) => ({ object: 'checkout.session', id, mode: 'payment', payment_status: 'paid', client_reference_id: acct, metadata: { product: 'acelabs-pass', acelabs_account: acct, days: '90', ...(kind ? { kind } : {}) }, payment_intent: 'pi_' + id, amount_total: kind ? PLANS[kind].cents : 24900, currency: 'usd', livemode: false, created: NOW, ...extra });
const hook = (ev, kv, now = MS) => { const raw = JSON.stringify(ev); return handleWebhook(req('/.netlify/functions/ace-stripe-webhook', { method: 'POST', headers: { 'stripe-signature': signStripePayload(raw, WHSEC, Math.floor(now / 1000)) }, body: raw }), { env: ENV, kv, now }); };
async function denied(p, claims) {
  const d = await go(await cookieReq(p, claims));
  if (d.action === 'redirect') assert.match(d.location, /^\/pass\/\?next=/, p); else { assert.equal(d.action, 'deny', p); assert.equal(d.status, 402, p); }
}

/* ------------------------------------------------------------------ scope gating */

test('scope gchem opens the Gen Chem hub, the audited bank and the bank-free labs', async () => {
  for (const p of GCHEM_OPEN) { const d = await go(await cookieReq(p, gchem)); assert.equal(d.action, 'pass', p); }
  const bank = await go(await cookieReq('/data/gchem.json', gchem));
  assert.equal(bank.private, true, 'the full Gen Chem bank, not the sample');
  assert.equal((await go(await cookieReq('/gc/galvanic/', gchem))).action, 'pass', 'the galvanic lab stays free');
});

test('scope gchem keeps unaudited Gen Chem banks and every other section closed', async () => {
  for (const p of GCHEM_UNAUDITED) await denied(p, gchem);
  for (const p of OTHER_LOCKED) await denied(p, gchem);
  // the unaudited OChem banks are held back from every student (UNRELEASED_FILES in ace-access.mjs): 404, not a pass offer
  assert.deepEqual(await go(await cookieReq('/shared/ochem-bank.js', gchem)), { action: 'deny', status: 404, body: { error: 'not_released' } });
  assert.deepEqual(await go(await cookieReq('/data/ochem.json', gchem)), { action: 'rewrite', to: '/data/free/sample-ochem.json' });
  assert.deepEqual(await go(await cookieReq('/data/bio.json', gchem)), { action: 'rewrite', to: '/data/free/sample-bio.json' });
  assert.equal(SCOPES.gchem.some((p) => p.startsWith('/data/free/')), false, 'the sample is never inside the paid scope');
  assert.equal(entitled({ ent: ['gchem'] }, '/tools/gc/../gchem/'), false, 'dot segments are resolved first');
  assert.equal(entitled({ ent: ['gchem'] }, '/gcx/'), false, 'a look-alike prefix does not open');
});

test('scope gchem: the private ace-bank-gchem stays hidden; ends with its window', async () => {
  const all = ['bio', 'gchem', 'ochem', 'qr'];
  assert.deepEqual(bankSections({ ent: ['gchem', 'free-account'] }, all), [], 'no private section until ace-bank-gchem is audited');
  // ace-bank-ochem is not audited either: no student gets it yet (UNRELEASED_BANK_SECTIONS)
  assert.deepEqual(bankSections({ ent: ['gchem', 'ochem', 'free-account'] }, all), []);
  const ended = { ...gchem, until: NOW - 1 };
  assert.deepEqual(await go(await cookieReq('/data/gchem.json', ended)), { action: 'rewrite', to: '/data/free/sample-gchem.json' });
  assert.deepEqual(subjectScopes(ended, NOW), []);
  assert.deepEqual(subjectScopes(gchem, NOW), ['gchem']);
});

/* ------------------------------------------------------------------ buying */

test('checkout: a free account is offered OChem $99, Gen Chem $99 and everything $249, each at its exact price', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'gc@x.com', MS); const h = await emailHeaders(a);
  const access = await resolveAccess(a, ACC, { now: MS, lookups: noLookups });
  assert.deepEqual(offersFor(access), ['ochem', 'gchem', 'all']);
  assert.deepEqual(SUBJECTS, ['ochem', 'gchem']);
  const st = fakeStripe(); const r = await checkout(h, 'gchem', st, kv);
  assert.equal(r.status, 200);
  assert.match(st.calls[0].url, /\/v1\/prices\/price_GCHEM$/);
  const f = st.form();
  assert.equal(f.get('line_items[0][price]'), 'price_GCHEM'); assert.equal(f.get('metadata[scope]'), 'gchem'); assert.equal(f.get('metadata[kind]'), 'gchem');
  assert.match(f.get('custom_text[submit][message]'), /General Chemistry.*does not renew/);
  assert.equal(planCents({}, 'gchem'), 9900);
});

test('checkout: the Gen Chem price must be exactly 9900 cents and configured', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'gc@x.com', MS); const h = await emailHeaders(a);
  for (const wrong of [9999, 15000, 24900]) {
    const st = fakeStripe({}, { ...PRICES, price_GCHEM: wrong }); const r = await checkout(h, 'gchem', st, kv);
    assert.equal(r.status, 503); assert.equal((await r.json()).error, 'price_mismatch');
    assert.equal(st.calls.filter((c) => c.init.method === 'POST').length, 0, 'no Checkout Session is made');
  }
  assert.equal(stripeProblem({ ...STRIPE, ACE_LABS_GCHEM_PRICE_ID: '' }, 'gchem'), 'price_not_configured');
  assert.equal(stripeProblem(STRIPE, 'gchem'), '');
  assert.equal((await checkout(h, 'gchem', fakeStripe(), kv, { env: { ...ENV, ACE_LABS_GCHEM_PRICE_ID: '' } })).status, 503);
});

test('upgrade: an active Gen Chem pass sees only the $150 upgrade (same as OChem); no second subject, no $249', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'gup@x.com', MS);
  await grantPass(kv, a, { cs: 'cs_test_G', pi: 'pi_G', days: 90, at: MS - 10 * DAY_MS, kind: 'gchem' });
  const access = await resolveAccess(a, ACC, { now: MS, lookups: noLookups });
  assert.equal(access.plan, 'gchem'); assert.deepEqual(access.ent, ['gchem', 'free-account']); assert.equal(access.until, MS + 80 * DAY_MS);
  assert.deepEqual(offersFor(access), ['upgrade']);
  const h = await emailHeaders(a, { plan: 'gchem', ent: ['gchem', 'free-account'] });
  for (const plan of ['all', 'ochem', 'gchem']) {
    const r = await checkout(h, plan, fakeStripe(), kv);
    assert.equal(r.status, 409, plan); assert.equal((await r.json()).error, 'use_upgrade', plan);
  }
  const st = fakeStripe(); const r = await checkout(h, 'upgrade', st, kv);
  assert.equal(r.status, 200); assert.equal(st.form().get('line_items[0][price]'), 'price_UPGRADE'); assert.equal(st.form().get('metadata[scope]'), 'all');
  assert.equal(planCents({}, 'upgrade'), 15000);
  const w = await (await hook({ id: 'evt_gu', type: 'checkout.session.completed', data: { object: paidSession('cs_test_GU', a.id, 'upgrade') } }, kv)).json();
  assert.equal(w.granted, true);
  const after = await resolveAccess(await accountById(kv, a.id), ACC, { now: MS, lookups: noLookups });
  assert.equal(after.plan, 'pass'); assert.deepEqual(after.ent, ['all']); assert.equal(after.until, MS + 90 * DAY_MS);
  const acc = await (await handleAccount(req('/.netlify/functions/ace-account', { headers: h }), { env: ACC, kv, lookups: noLookups, now: MS })).json();
  assert.equal(acc.account.gchemUntil, MS + 80 * DAY_MS); assert.equal(acc.account.passUntil, MS + 90 * DAY_MS); assert.equal(acc.account.ochemUntil, 0);
});

test('webhook and confirm: a Gen Chem purchase grants scope gchem only', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'g1@x.com', MS);
  const r = await (await hook({ id: 'evt_g', type: 'checkout.session.completed', data: { object: paidSession('cs_test_G', a.id, 'gchem') } }, kv)).json();
  assert.equal(r.granted, true); assert.equal(r.kind, 'gchem');
  const acct = await accountById(kv, a.id);
  assert.equal(acct.pass.grants[0].scope, 'gchem'); assert.equal(acct.pass.until, 0); assert.equal(acct.pass.ochemUntil, 0); assert.equal(acct.pass.gchemUntil, MS + 90 * DAY_MS);
  assert.equal(passUntil(acct.pass.grants, 'all'), 0);
  assert.equal(paidKind({ metadata: { kind: 'gchem' } }), 'gchem');
  const b = await findOrCreate(kv, 'g2@x.com', MS); const hb = await emailHeaders(b);
  const st = fakeStripe({ cs_test_GC: paidSession('cs_test_GC', b.id, 'gchem') });
  const c = await handleCheckout(req('/.netlify/functions/ace-checkout?confirm=1', { method: 'POST', headers: hb, body: { session_id: 'cs_test_GC' } }), { env: ENV, kv, lookups: noLookups, fetchImpl: st.fetchImpl, now: MS });
  const body = await c.json(); assert.equal(c.status, 200); assert.equal(body.plan, 'gchem'); assert.deepEqual(body.scopes, ['gchem']);
  const ck = { headers: { cookie: `${SESSION_COOKIE}=${body.token}` } };
  assert.equal((await go(req('/data/gchem.json', ck))).private, true, 'the fresh session opens the Gen Chem bank');
  assert.equal((await go(req('/data/ochem.json', ck))).action, 'rewrite', 'and only the OChem sample');
  assert.equal((await go(req('/tools/gchem/', ck))).action === 'pass', false, 'Retold stays closed until audited');
});

/* ------------------------------------------------------------------ refunds */

test('refund: a refunded Gen Chem pass removes scope gchem and nothing else', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'gr@x.com', MS);
  await hook({ id: 'e1', type: 'checkout.session.completed', data: { object: paidSession('cs_test_G', a.id, 'gchem') } }, kv);
  assert.equal((await resolveAccess(await accountById(kv, a.id), ACC, { now: MS, lookups: noLookups })).plan, 'gchem');
  const r = await (await hook({ id: 'e2', type: 'charge.refunded', data: { object: { refunded: true, payment_intent: 'pi_cs_test_G' } } }, kv, MS + 3600 * 1000)).json();
  assert.equal(r.revoked, true);
  const after = await resolveAccess(await accountById(kv, a.id), ACC, { now: MS + 3600 * 1000, lookups: noLookups });
  assert.equal(after.plan, 'free'); assert.deepEqual(after.ent, ['free-account']);
  // refunding the upgrade leaves the Gen Chem pass; refunding Gen Chem leaves an OChem pass on the same account
  const b = await findOrCreate(kv, 'gr2@x.com', MS);
  await grantPass(kv, b, { cs: 'cs_test_G2', pi: 'pi_G2', days: 90, at: MS - DAY_MS, kind: 'gchem' });
  await grantPass(kv, b, { cs: 'cs_test_U2', pi: 'pi_U2', days: 90, at: MS, kind: 'upgrade' });
  await hook({ id: 'e3', type: 'charge.refunded', data: { object: { refunded: true, payment_intent: 'pi_U2' } } }, kv);
  const back = await resolveAccess(await accountById(kv, b.id), ACC, { now: MS, lookups: noLookups });
  assert.equal(back.plan, 'gchem'); assert.equal(back.until, MS + 89 * DAY_MS);
  const c = await findOrCreate(kv, 'gr3@x.com', MS);
  await grantPass(kv, c, { cs: 'cs_test_G3', pi: 'pi_G3', days: 90, at: MS, kind: 'gchem' });
  await grantPass(kv, c, { cs: 'cs_test_O3', pi: 'pi_O3', days: 90, at: MS - DAY_MS, kind: 'ochem' });
  const both = await resolveAccess(await accountById(kv, c.id), ACC, { now: MS, lookups: noLookups });
  assert.deepEqual(both.ent, ['ochem', 'gchem', 'free-account'], 'both subjects open at once');
  assert.equal(both.plan, 'gchem', 'plan names the one that runs longest');
  await hook({ id: 'e4', type: 'charge.refunded', data: { object: { refunded: true, payment_intent: 'pi_G3' } } }, kv);
  const cc = await resolveAccess(await accountById(kv, c.id), ACC, { now: MS, lookups: noLookups });
  assert.equal(cc.plan, 'ochem'); assert.deepEqual(cc.ent, ['ochem', 'free-account']);
});

/* ------------------------------------------------------------------ comp rules unchanged */

test('comp rules unchanged with a Gen Chem purchase on file; coach list and session status know gchem', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'gkid@x.com', MS);
  await grantPass(kv, a, { cs: 'cs_test_G', pi: 'pi_G', days: 90, at: MS, kind: 'gchem' });
  const coaching = await resolveAccess(a, ACC, { now: MS, lookups: { ...noLookups, student: async () => ({ portalId: 'S35' }) } });
  assert.equal(coaching.plan, 'coaching'); assert.deepEqual(coaching.ent, ['all']); assert.deepEqual(offersFor(coaching), []);
  const crash = await resolveAccess(a, ACC, { now: MS, lookups: { ...noLookups, crash: async () => ({ since: MS - DAY_MS }) } });
  assert.equal(crash.plan, 'crash'); assert.deepEqual(crash.ent, ['all']);
  a.comp = { until: 0 }; assert.equal((await resolveAccess(a, ACC, { now: MS, lookups: noLookups })).plan, 'comp');
  a.comp = null;
  for (const plan of ['gchem', 'upgrade']) {
    const r = await checkout(await emailHeaders(a), plan, fakeStripe(), kv, { lookups: { ...noLookups, student: async () => ({ portalId: 'S35' }) } });
    assert.equal(r.status, 409, plan); assert.equal((await r.json()).error, 'already_included', plan);
  }
  assert.equal(planNow({ lastPlan: 'free', pass: { grants: [{ cs: 'x', at: MS, days: 90, scope: 'gchem' }] } }, MS), 'gchem');
  assert.equal(planNow({ lastPlan: 'coaching', pass: { grants: [{ cs: 'x', at: MS, days: 90, scope: 'gchem' }] } }, MS), 'coaching');
  const s = await (await handleSession(await cookieReq('/.netlify/functions/ace-session', gchem), { env: ACC, now: NOW })).json();
  assert.deepEqual(s.scopes, ['gchem']); assert.equal(s.full, false); assert.equal(s.plan, 'gchem');
  assert.deepEqual(s.plans.gchem, { price: '$99', days: 90 });
  // the stored browser session carries the subject list (hasScope in sign-in/ace-session.js)
  const m = await mintAccountSession(a, { plan: 'gchem', role: 'student', ent: ['gchem', 'free-account'], until: MS + DAY_MS, sub: a.id }, ACC, NOW);
  assert.deepEqual(sessionBody(m).scopes, ['gchem']);
});
