// The Organic Chemistry pass (Thomas, 2026-11-23): $99 for 90 days opens OChem only; $150 upgrades
// to everything while it is active ($99 credited toward $249); a refund takes back only that scope;
// comp rules (coach, coaching, crash, comp) are unchanged and still open everything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../../netlify/lib/ace-gate-core.mjs';
import { SESSION_COOKIE } from '../../netlify/lib/ace-token.mjs';
import { SCOPES, FREE_FILES, entitled, bankSections, subjectScopes } from '../../netlify/lib/ace-access.mjs';
import { memoryKv, findOrCreate, accountById, resolveAccess, grantPass, passUntil, offersFor, planCents, PLANS, DAY_MS } from '../../netlify/lib/ace-accounts.mjs';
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
const STRIPE = { STRIPE_SECRET_KEY: 'sk_test_x', ACE_LABS_PASS_PRICE_ID: 'price_ALL', ACE_LABS_OCHEM_PRICE_ID: 'price_OCHEM', ACE_LABS_UPGRADE_PRICE_ID: 'price_UPGRADE', STRIPE_WEBHOOK_SECRET: WHSEC };
const ENV = { ...ACC, ...STRIPE };
const noLookups = { student: async () => null, crash: async () => null };
const go = (r, env = ACC) => decide(r, env, { now: NOW });
const cookieReq = async (p, claims) => req(p, { headers: { cookie: `${SESSION_COOKIE}=${await sessionToken(claims)}` } });
const ochem = { sub: 'ALABCDEFGHJK', src: 'email', acct: 'ALABCDEFGHJK', plan: 'ochem', ent: ['ochem', 'free-account'], until: NOW + 30 * 86400 };

const OCHEM_LOCKED = ['/oc/', '/oc', '/oc/3d/', '/tools/ochem/', '/tools/ochem/decide/', '/tools/organic/', '/data/ochem.json', '/data/oc-3d.json'];
const HELD_FILES = ['/shared/ochem-bank.js', '/games/ochem-bank-1000.js'];   // not audited: hidden from every student
const HELD_PAGES = ['/tools/ochem/summit/', '/tools/ochem/tree/'];
const OTHER_LOCKED = ['/gc/vsepr/', '/tools/gchem/', '/tools/bio/', '/tools/qr/', '/tools/mock/full.html', '/shared/dat-mock-tests.js', '/tools/rc/data/bank.js', '/prometric-mock.html'];

const PRICES = { price_ALL: 24900, price_OCHEM: 9900, price_UPGRADE: 15000 };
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

/* ------------------------------------------------------------------ scope gating */

test('scope ochem opens every OChem bank and tool, and nothing else', async () => {
  for (const p of OCHEM_LOCKED) { const d = await go(await cookieReq(p, ochem)); assert.equal(d.action, 'pass', p); assert.equal(d.private, true, p); }
  for (const p of OTHER_LOCKED) {
    const d = await go(await cookieReq(p, ochem));
    if (d.action === 'redirect') assert.match(d.location, /^\/pass\/\?next=/, p); else { assert.equal(d.action, 'deny', p); assert.equal(d.status, 402, p); }
  }
  // the other sections stay the free sample for an OChem buyer
  assert.deepEqual(await go(await cookieReq('/data/gchem.json', ochem)), { action: 'rewrite', to: '/data/free/sample-gchem.json' });
  assert.equal((await go(await cookieReq('/gc/', ochem))).action, 'pass');
});

test('without scope ochem the OChem banks stay locked; the free 10-question OChem sample stays free', async () => {
  const free = { ...ochem, plan: 'free', ent: ['free-account'] };
  for (const p of HELD_FILES) assert.equal((await go(await cookieReq(p, free))).status, 404, p);
  for (const p of ['/data/ochem.json', ...HELD_FILES]) assert.equal((await go(req(p))).status, 401, 'signed out: ' + p);
  assert.deepEqual(await go(await cookieReq('/data/ochem.json', free)), { action: 'rewrite', to: '/data/free/sample-ochem.json' });
  assert.ok(FREE_FILES.includes('/data/free/sample-ochem.json'));
  assert.equal((await go(req('/data/free/sample-ochem.json'))).action, 'pass', 'signed out: the sample is a free file');
  assert.equal((await go(req('/games/chirality/'))).action, 'pass', 'the free chirality lab stays free');
  assert.equal(SCOPES.ochem.some((p) => p.startsWith('/data/free/')), false, 'the sample is never inside the paid scope');
});

test('scope ochem ends with its window: the same session falls back to the free account', async () => {
  const ended = { ...ochem, until: NOW - 1 };
  assert.equal((await go(await cookieReq('/data/oc-3d.json', ended))).status, 402);
  assert.deepEqual(await go(await cookieReq('/data/ochem.json', ended)), { action: 'rewrite', to: '/data/free/sample-ochem.json' });
  assert.deepEqual(subjectScopes(ended, NOW), []);
  assert.equal(entitled({ ent: ['ochem'] }, '/oc'), true, 'the bare folder address opens too');
  assert.equal(entitled({ ent: ['ochem'] }, '/ocx/'), false, 'a look-alike prefix does not');
  assert.equal(entitled({ ent: ['ochem'] }, '/tools/ochem/../gchem/'), false, 'dot segments are resolved first');
});

test('private-bank sections and full-length forms follow the scope', () => {
  const all = ['bio', 'gchem', 'ochem', 'qr'];
  // ace-bank-ochem is not audited: no student gets it yet, pass or comp (UNRELEASED_BANK_SECTIONS)
  assert.deepEqual(bankSections({ ent: ['all'] }, all), ['bio', 'gchem', 'qr']);
  assert.deepEqual(bankSections({ ent: ['ochem', 'free-account'] }, all), []);
  assert.deepEqual(bankSections({ ent: ['free-account'] }, all), []);
});

/* ------------------------------------------------------------------ buying */

test('checkout: OChem $99 and everything $249 are sold to a free account, each against its own exact price', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'buyer@x.com', MS); const h = await emailHeaders(a);
  for (const [plan, price, cents, scope] of [['ochem', 'price_OCHEM', '9900', 'ochem'], ['all', 'price_ALL', '24900', 'all'], [undefined, 'price_ALL', '24900', 'all']]) {
    const st = fakeStripe(); const r = await checkout(h, plan, st, kv);
    assert.equal(r.status, 200, String(plan));
    assert.match(st.calls[0].url, new RegExp(`/v1/prices/${price}$`));
    const f = st.form(); assert.equal(f.get('line_items[0][price]'), price); assert.equal(f.get('metadata[scope]'), scope); assert.equal(f.get('metadata[kind]'), plan || 'all');
    assert.match(f.get('custom_text[submit][message]'), /does not renew/);
    assert.equal(planCents({}, plan || 'all'), Number(cents));
  }
  const st = fakeStripe(); assert.equal((await checkout(h, 'upgrade', st, kv)).status, 409, 'no upgrade without an OChem pass');
  assert.equal(st.calls.length, 0);
  assert.equal((await checkout(h, 'bio', fakeStripe(), kv)).status, 400, 'unknown plan');
});

test('checkout: refuses unless the price is exactly 9900, 15000 or 24900 cents', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'buyer@x.com', MS); const h = await emailHeaders(a);
  for (const [plan, wrong] of [['ochem', { ...PRICES, price_OCHEM: 9999 }], ['all', { ...PRICES, price_ALL: 9900 }]]) {
    const st = fakeStripe({}, wrong); const r = await checkout(h, plan, st, kv);
    assert.equal(r.status, 503); assert.equal((await r.json()).error, 'price_mismatch');
    assert.equal(st.calls.filter((c) => c.init.method === 'POST').length, 0);
  }
  await grantPass(kv, a, { cs: 'cs_test_O', pi: 'pi_O', days: 90, at: MS - DAY_MS, kind: 'ochem' });
  const st = fakeStripe({}, { ...PRICES, price_UPGRADE: 24900 });
  assert.equal((await (await checkout(h, 'upgrade', st, kv)).json()).error, 'price_mismatch', 'an upgrade price that is not $150 is refused');
  assert.equal(stripeProblem({ ...STRIPE, ACE_LABS_UPGRADE_PRICE_ID: '' }, 'upgrade'), 'price_not_configured');
  assert.equal(stripeProblem({ ...STRIPE, ACE_LABS_OCHEM_PRICE_ID: 'nope' }, 'ochem'), 'price_not_configured');
  assert.equal(stripeProblem(STRIPE, 'all'), '');
});

test('upgrade: an active OChem pass sees only "$150 to unlock everything"; it opens everything for 90 days from the upgrade', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'up@x.com', MS);
  await grantPass(kv, a, { cs: 'cs_test_O', pi: 'pi_O', days: 90, at: MS - 10 * DAY_MS, kind: 'ochem' });
  const access = await resolveAccess(a, ACC, { now: MS, lookups: noLookups });
  assert.equal(access.plan, 'ochem'); assert.deepEqual(access.ent, ['ochem', 'free-account']); assert.equal(access.until, MS + 80 * DAY_MS);
  assert.deepEqual(offersFor(access), ['upgrade']);
  const h = await emailHeaders(a, { plan: 'ochem', ent: ['ochem', 'free-account'] });
  assert.equal((await checkout(h, 'all', fakeStripe(), kv)).status, 409, 'the $249 price is not offered over an active OChem pass');
  assert.equal((await checkout(h, 'ochem', fakeStripe(), kv)).status, 409);
  const st = fakeStripe(); const r = await checkout(h, 'upgrade', st, kv);
  assert.equal(r.status, 200); assert.equal(st.form().get('line_items[0][price]'), 'price_UPGRADE'); assert.equal(st.form().get('metadata[scope]'), 'all');
  // the webhook records the upgrade
  const up = paidSession('cs_test_U', a.id, 'upgrade', { created: NOW });
  const w = await (await hook({ id: 'evt_u', type: 'checkout.session.completed', data: { object: up } }, kv)).json();
  assert.equal(w.granted, true); assert.equal(w.kind, 'upgrade');
  const after = await resolveAccess(await accountById(kv, a.id), ACC, { now: MS, lookups: noLookups });
  assert.equal(after.plan, 'pass'); assert.deepEqual(after.ent, ['all']); assert.equal(after.until, MS + 90 * DAY_MS);
  assert.deepEqual(offersFor(after), ['all']);
  // the account page shows both windows
  const acc = await (await handleAccount(req('/.netlify/functions/ace-account', { headers: h }), { env: ACC, kv, lookups: noLookups, now: MS })).json();
  assert.equal(acc.account.plan, 'pass'); assert.equal(acc.account.ochemUntil, MS + 80 * DAY_MS); assert.equal(acc.account.passUntil, MS + 90 * DAY_MS);
});

test('upgrade window: once the OChem pass has ended, the upgrade is no longer sold', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'late@x.com', MS);
  await grantPass(kv, a, { cs: 'cs_test_O', pi: 'pi_O', days: 90, at: MS - 91 * DAY_MS, kind: 'ochem' });
  const access = await resolveAccess(a, ACC, { now: MS, lookups: noLookups });
  assert.equal(access.plan, 'free'); assert.deepEqual(offersFor(access), ['ochem', 'gchem', 'all']);
  assert.equal((await (await checkout(await emailHeaders(a), 'upgrade', fakeStripe(), kv)).json()).error, 'no_subject_pass');
});

test('webhook and confirm: an OChem purchase grants scope ochem only; an old session with no kind is the full pass', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'oc@x.com', MS);
  const r = await (await hook({ id: 'evt_o', type: 'checkout.session.completed', data: { object: paidSession('cs_test_O', a.id, 'ochem') } }, kv)).json();
  assert.equal(r.granted, true); assert.equal(r.kind, 'ochem');
  const acct = await accountById(kv, a.id);
  assert.equal(acct.pass.grants[0].scope, 'ochem'); assert.equal(acct.pass.until, 0); assert.equal(acct.pass.ochemUntil, MS + 90 * DAY_MS);
  assert.equal(passUntil(acct.pass.grants, 'all'), 0);
  assert.equal(paidKind({ metadata: {} }), 'all'); assert.equal(paidKind({ metadata: { kind: 'bio' } }), null);
  assert.equal((await (await hook({ id: 'evt_x', type: 'checkout.session.completed', data: { object: paidSession('cs_test_X', a.id, null, { metadata: { product: 'acelabs-pass', acelabs_account: a.id, kind: 'bogus' } }) } }, kv)).json()).ignored, 'unknown_kind');
  // confirm on the return page records the same grant once
  const b = await findOrCreate(kv, 'oc2@x.com', MS); const hb = await emailHeaders(b);
  const st = fakeStripe({ cs_test_C: paidSession('cs_test_C', b.id, 'ochem') });
  const c = await handleCheckout(req('/.netlify/functions/ace-checkout?confirm=1', { method: 'POST', headers: hb, body: { session_id: 'cs_test_C' } }), { env: ENV, kv, lookups: noLookups, fetchImpl: st.fetchImpl, now: MS });
  const body = await c.json(); assert.equal(c.status, 200); assert.equal(body.plan, 'ochem');
  assert.equal((await go(req('/data/ochem.json', { headers: { cookie: `${SESSION_COOKIE}=${body.token}` } }))).private, true, 'the fresh session opens the OChem bank');
  assert.equal((await go(req('/data/bio.json', { headers: { cookie: `${SESSION_COOKIE}=${body.token}` } }))).action, 'rewrite', 'and only the Biology sample');
});

/* ------------------------------------------------------------------ refunds */

test('refund: a refunded OChem pass removes scope ochem', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'r@x.com', MS);
  await hook({ id: 'e1', type: 'checkout.session.completed', data: { object: paidSession('cs_test_O', a.id, 'ochem') } }, kv);
  assert.equal((await resolveAccess(await accountById(kv, a.id), ACC, { now: MS, lookups: noLookups })).plan, 'ochem');
  const r = await (await hook({ id: 'e2', type: 'charge.refunded', data: { object: { refunded: true, payment_intent: 'pi_cs_test_O' } } }, kv, MS + 3600 * 1000)).json();
  assert.equal(r.revoked, true);
  const after = await resolveAccess(await accountById(kv, a.id), ACC, { now: MS + 3600 * 1000, lookups: noLookups });
  assert.equal(after.plan, 'free'); assert.deepEqual(after.ent, ['free-account']);
});

test('refund: refunding the upgrade takes back everything but leaves the OChem pass; refunding OChem leaves a separate full pass', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'r2@x.com', MS);
  await grantPass(kv, a, { cs: 'cs_test_O', pi: 'pi_O', days: 90, at: MS - DAY_MS, kind: 'ochem' });
  await grantPass(kv, a, { cs: 'cs_test_U', pi: 'pi_U', days: 90, at: MS, kind: 'upgrade' });
  assert.equal((await resolveAccess(await accountById(kv, a.id), ACC, { now: MS, lookups: noLookups })).plan, 'pass');
  await hook({ id: 'e3', type: 'charge.refunded', data: { object: { refunded: true, payment_intent: 'pi_U' } } }, kv);
  const back = await resolveAccess(await accountById(kv, a.id), ACC, { now: MS, lookups: noLookups });
  assert.equal(back.plan, 'ochem'); assert.equal(back.until, MS + 89 * DAY_MS);
  // and the reverse order: a full pass bought on its own survives an OChem refund
  const b = await findOrCreate(kv, 'r3@x.com', MS);
  await grantPass(kv, b, { cs: 'cs_test_O2', pi: 'pi_O2', days: 90, at: MS, kind: 'ochem' });
  await grantPass(kv, b, { cs: 'cs_test_A2', pi: 'pi_A2', days: 90, at: MS, kind: 'all' });
  await hook({ id: 'e4', type: 'charge.refunded', data: { object: { refunded: true, payment_intent: 'pi_O2' } } }, kv);
  const bb = await accountById(kv, b.id);
  assert.equal(bb.pass.ochemUntil, 0); assert.equal((await resolveAccess(bb, ACC, { now: MS, lookups: noLookups })).plan, 'pass');
});

/* ------------------------------------------------------------------ comp rules unchanged */

test('comp rules unchanged: coach, coaching, crash and comp open everything, even with an OChem purchase on file', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'kid@x.com', MS);
  await grantPass(kv, a, { cs: 'cs_test_O', pi: 'pi_O', days: 90, at: MS, kind: 'ochem' });
  const coaching = await resolveAccess(a, ACC, { now: MS, lookups: { ...noLookups, student: async () => ({ portalId: 'S35' }) } });
  assert.equal(coaching.plan, 'coaching'); assert.deepEqual(coaching.ent, ['all']); assert.deepEqual(offersFor(coaching), [], 'coaching students are offered nothing');
  const crash = await resolveAccess(a, ACC, { now: MS, lookups: { ...noLookups, crash: async () => ({ since: MS - DAY_MS }) } });
  assert.equal(crash.plan, 'crash'); assert.deepEqual(crash.ent, ['all']);
  a.comp = { until: 0 }; const comp = await resolveAccess(a, ACC, { now: MS, lookups: noLookups });
  assert.equal(comp.plan, 'comp'); assert.deepEqual(offersFor(comp), []);
  const coach = await findOrCreate(kv, 'coach@acethedat.com', MS);
  assert.deepEqual((await resolveAccess(coach, ACC, { now: MS, lookups: noLookups })).ent, ['all']);
  // a coaching student is never sent to Checkout for any plan
  a.comp = null; const h = await emailHeaders(a);
  for (const plan of ['ochem', 'all', 'upgrade']) {
    const r = await checkout(h, plan, fakeStripe(), kv, { lookups: { ...noLookups, student: async () => ({ portalId: 'S35' }) } });
    assert.equal(r.status, 409, plan); assert.equal((await r.json()).error, 'already_included', plan);
  }
  // coach list shows the OChem pass
  assert.equal(planNow({ lastPlan: 'free', pass: { grants: [{ cs: 'x', at: MS, days: 90, scope: 'ochem' }] } }, MS), 'ochem');
  assert.equal(planNow({ lastPlan: 'coaching', pass: { grants: [{ cs: 'x', at: MS, days: 90, scope: 'ochem' }] } }, MS), 'coaching');
});

test('session status: the pass page learns the two prices, the upgrade price and the buyer\'s scope', async () => {
  const s = await (await handleSession(await cookieReq('/.netlify/functions/ace-session', ochem), { env: ACC, now: NOW })).json();
  assert.deepEqual(s.scopes, ['ochem']); assert.equal(s.full, false); assert.equal(s.plan, 'ochem');
  assert.deepEqual(s.plans, { ochem: { price: '$99', days: 90 }, gchem: { price: '$99', days: 90 }, all: { price: '$249', days: 90 }, upgrade: { price: '$150', days: 90 } });
  const full = await (await handleSession(await cookieReq('/.netlify/functions/ace-session', { ent: ['all'] }), { env: ACC, now: NOW })).json();
  assert.deepEqual(full.scopes, ['all']);
  const off = await (await handleSession(await cookieReq('/.netlify/functions/ace-session', ochem), { env: ON, now: NOW })).json();
  assert.equal(off.plans, undefined, 'nothing about prices while accounts are off');
});

test('unaudited OChem banks are hidden from every student, pass or comp; coaches still open them', async () => {
  const students = [ochem, { ...ochem, plan: 'pass', ent: ['all'] }, { sub: 'S35', role: 'student', ent: ['all'], src: 'portal' }];
  for (const s of students) {
    for (const p of HELD_FILES) assert.deepEqual(await go(await cookieReq(p, s)), { action: 'deny', status: 404, body: { error: 'not_released' } }, p);
    for (const p of HELD_PAGES) assert.deepEqual(await go(await cookieReq(p, s)), { action: 'redirect', location: '/oc/' }, p);
    assert.equal((await go(await cookieReq('/data/ochem.json', s))).private, true, 'the audited core is served');
  }
  const coach = { sub: 'ALCOACHCOACH', role: 'master', src: 'email', ent: ['all'] };
  for (const p of [...HELD_FILES, ...HELD_PAGES]) assert.equal((await go(await cookieReq(p, coach))).private, true, 'coach: ' + p);
});
