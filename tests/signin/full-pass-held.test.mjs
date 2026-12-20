// The launch default (Thomas, 2026-12-07): January 1, 2027 sells the two $99 subject passes only.
// The $249 full pass and its $150 upgrade are held unless ACE_LABS_FULL_PASS is on.
// Also: the purchase notice to Thomas (dry run unless ACE_LABS_PURCHASE_NOTICE is on).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { memoryKv, findOrCreate, accountById, resolveAccess, grantPass, offersFor, fullPassOnSale, DAY_MS } from '../../netlify/lib/ace-accounts.mjs';
import { signStripePayload } from '../../netlify/lib/ace-stripe.mjs';
import { handleCheckout } from '../../netlify/functions/ace-checkout.mjs';
import { handleWebhook } from '../../netlify/functions/ace-stripe-webhook.mjs';
import { handleAccount } from '../../netlify/functions/ace-account.mjs';
import { handleSession, accountsInfo } from '../../netlify/functions/ace-session.mjs';
import { purchaseNoticeEmail, purchaseNoticeEnabled, noticeAddress, sendPurchaseNotice, brandProblems } from '../../netlify/lib/ace-mail.mjs';
import { oldBrandProblems } from '../../netlify/functions/_lib/email-brand.mjs';
import { ON, NOW, sessionToken, req } from './helpers.mjs';

const MS = NOW * 1000;
const WHSEC = 'whsec_test_0123456789abcdef';
const HELD = { ...ON, ACE_LABS_ACCOUNTS: 'on', ACE_LABS_SITE_URL: 'https://acelabs.netlify.app', ACE_LABS_COACH_EMAILS: 'coach@acethedat.com',
  STRIPE_SECRET_KEY: 'sk_test_x', ACE_LABS_PASS_PRICE_ID: 'price_ALL', ACE_LABS_OCHEM_PRICE_ID: 'price_OCHEM', ACE_LABS_GCHEM_PRICE_ID: 'price_GCHEM', ACE_LABS_UPGRADE_PRICE_ID: 'price_UPGRADE', STRIPE_WEBHOOK_SECRET: WHSEC };
const noLookups = { student: async () => null, crash: async () => null };
const PRICES = { price_ALL: 24900, price_OCHEM: 9900, price_GCHEM: 9900, price_UPGRADE: 15000 };
function fakeStripe() {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const m = /\/v1\/prices\/([^/?]+)$/.exec(String(url));
    if (m) return new Response(JSON.stringify({ object: 'price', id: m[1], active: true, type: 'one_time', recurring: null, currency: 'usd', unit_amount: PRICES[m[1]] }), { status: 200 });
    return new Response(JSON.stringify({ id: 'cs_test_NEW', url: 'https://checkout.stripe.com/c/pay/cs_test_NEW' }), { status: 200 });
  };
  return { calls, fetchImpl, form: () => new URLSearchParams(calls.filter((c) => c.init.method === 'POST').pop().init.body) };
}
const headersFor = async (a, extra = {}) => ({ 'x-ace-session': await sessionToken({ sub: a.id, acct: a.id, src: 'email', role: 'student', plan: 'free', ent: ['free-account'], ...extra }) });
const checkout = (headers, plan, st, kv, env = HELD) => handleCheckout(req('/.netlify/functions/ace-checkout', { method: 'POST', headers, body: plan === undefined ? {} : { plan } }), { env, kv, lookups: noLookups, fetchImpl: st.fetchImpl, now: MS });
const paid = (id, acct, kind, extra = {}) => ({ object: 'checkout.session', id, mode: 'payment', payment_status: 'paid', status: 'complete', client_reference_id: acct, customer_details: { email: 'buyer@example.com' }, amount_total: 9900, currency: 'usd', livemode: false, created: NOW,
  metadata: { product: 'acelabs-pass', acelabs_account: acct, days: '90', kind }, payment_intent: 'pi_' + id, ...extra });
const hook = (ev, kv, opts = {}) => { const raw = JSON.stringify(ev); return handleWebhook(req('/.netlify/functions/ace-stripe-webhook', { method: 'POST', headers: { 'stripe-signature': signStripePayload(raw, WHSEC, NOW) }, body: raw }), { env: opts.env || HELD, kv, now: MS, mailer: opts.mailer, log: opts.log || (() => {}) }); };

test('the flag: held unless ACE_LABS_FULL_PASS is on', () => {
  for (const v of [undefined, '', 'off', 'no', '0']) assert.equal(fullPassOnSale({ ACE_LABS_FULL_PASS: v }), false, String(v));
  for (const v of ['on', 'ON', 'true', '1', 'yes']) assert.equal(fullPassOnSale({ ACE_LABS_FULL_PASS: v }), true, v);
  assert.equal(fullPassOnSale(undefined), false);
  assert.equal(accountsInfo(HELD).fullPass, false);
  assert.equal(accountsInfo({ ...HELD, ACE_LABS_FULL_PASS: 'on' }).fullPass, true);
});

test('held: a free account is offered the two subject passes and nothing else', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'free@example.com', MS);
  const access = await resolveAccess(a, HELD, { now: MS, lookups: noLookups });
  assert.deepEqual(offersFor(access, HELD), ['ochem', 'gchem']);
  const h = await headersFor(a);
  for (const plan of ['all', 'upgrade', undefined]) {
    const st = fakeStripe(); const r = await checkout(h, plan, st, kv);
    assert.equal(r.status, 409, String(plan)); assert.equal((await r.json()).error, 'not_on_sale', String(plan));
    assert.equal(st.calls.length, 0, 'Stripe is never asked for a held plan');
  }
  for (const plan of ['ochem', 'gchem']) {
    const st = fakeStripe(); const r = await checkout(h, plan, st, kv);
    assert.equal(r.status, 200, plan); assert.match((await r.json()).url, /^https:\/\/checkout\.stripe\.com\//);
    assert.equal(st.form().get('metadata[kind]'), plan);
  }
  const acct = await (await handleAccount(req('/.netlify/functions/ace-account', { headers: h }), { env: HELD, kv, lookups: noLookups, now: MS })).json();
  assert.deepEqual(acct.account.offers, ['ochem', 'gchem']);
});

test('held: an Organic Chemistry pass holder may add General Chemistry, not the upgrade', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'oc@example.com', MS);
  await grantPass(kv, a, { cs: 'cs_test_O', pi: 'pi_O', days: 90, at: MS, kind: 'ochem' });
  const access = await resolveAccess(await accountById(kv, a.id), HELD, { now: MS, lookups: noLookups });
  assert.equal(access.plan, 'ochem');
  assert.deepEqual(offersFor(access, HELD), ['gchem']);
  const h = await headersFor(a, { plan: 'ochem', ent: ['ochem', 'free-account'] });
  assert.equal((await (await checkout(h, 'upgrade', fakeStripe(), kv)).json()).error, 'not_on_sale');
  const again = await checkout(h, 'ochem', fakeStripe(), kv);
  assert.equal(again.status, 409); assert.equal((await again.json()).error, 'already_included');
  assert.equal((await checkout(h, 'gchem', fakeStripe(), kv)).status, 200);
  // both held: nothing left to offer, both scopes open
  await grantPass(kv, await accountById(kv, a.id), { cs: 'cs_test_G', pi: 'pi_G', days: 90, at: MS, kind: 'gchem' });
  const both = await resolveAccess(await accountById(kv, a.id), HELD, { now: MS, lookups: noLookups });
  assert.ok(both.ent.includes('ochem') && both.ent.includes('gchem') && !both.ent.includes('all'));
  assert.deepEqual(offersFor(both, HELD), []);
});

test('held: a full pass already paid for keeps working and is offered nothing more', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'full@example.com', MS);
  await grantPass(kv, a, { cs: 'cs_test_A', pi: 'pi_A', days: 90, at: MS, kind: 'all' });
  const access = await resolveAccess(await accountById(kv, a.id), HELD, { now: MS + DAY_MS, lookups: noLookups });
  assert.equal(access.plan, 'pass'); assert.deepEqual(access.ent, ['all']);
  assert.deepEqual(offersFor(access, HELD), []);
});

test('held: the webhook still records a full pass payment Stripe reports (a payment is never lost)', async () => {
  const kv = memoryKv(); const a = await findOrCreate(kv, 'late@example.com', MS);
  const w = await (await hook({ id: 'evt_1', type: 'checkout.session.completed', data: { object: paid('cs_test_L', a.id, 'all', { amount_total: 24900 }) } }, kv)).json();
  assert.equal(w.granted, true); assert.equal(w.kind, 'all');
});

test('the session answer tells the pass page whether the full pass is on sale', async () => {
  const held = await (await handleSession(req('/.netlify/functions/ace-session'), { env: HELD, now: NOW })).json();
  assert.equal(held.fullPass, false);
  const open = await (await handleSession(req('/.netlify/functions/ace-session'), { env: { ...HELD, ACE_LABS_FULL_PASS: 'on' }, now: NOW })).json();
  assert.equal(open.fullPass, true);
});

test('the pass page hides the $249 card and the upgrade lines until the server says the full pass is on sale', () => {
  const html = fs.readFileSync(new URL('../../pass/index.html', import.meta.url), 'utf8');
  assert.match(html, /<div class="card plan" id="c-all" hidden>/);
  assert.equal((html.match(/<li class="full-only" hidden>/g) || []).length, 2);
  assert.match(html, /st\.fullPass === true/);
  assert.match(html, /Full refund if you ask within 48 hours of purchase/);
  assert.doesNotMatch(html, /crash course/i);
});

/* ------------------------------------------------------------------ the purchase notice */

const INFO = { buyer: 'buyer@example.com', kind: 'ochem', amount: 9900, currency: 'usd', days: 90, paidAt: Date.UTC(2027, 0, 1, 18), until: Date.UTC(2027, 0, 1, 18) + 90 * DAY_MS, livemode: true, accountId: 'ALABCDEFGHJK', cs: 'cs_live_X' };

test('purchase notice: ACE DAT branded, plain facts, goes to Thomas by default', () => {
  const m = purchaseNoticeEmail(INFO);
  assert.equal(m.subject, 'Ace Labs sale: Organic Chemistry pass, $99.00');
  assert.deepEqual(brandProblems(m.html), []); assert.deepEqual(oldBrandProblems(m.html), []);
  for (const s of ['buyer@example.com', '$99.00', 'January 1, 2027', 'April 1, 2027', '48 hours', 'Live payment']) assert.ok(m.html.includes(s) && m.text.includes(s), s);
  assert.doesNotMatch(m.text + m.subject, /[\u2013\u2014!]/);
  assert.match(purchaseNoticeEmail({ ...INFO, livemode: false }).subject, /\(test mode\)$/);
  assert.equal(noticeAddress({}), 'thomas@acethedat.com');
  assert.equal(noticeAddress({ ACE_LABS_NOTICE_EMAIL: 'Other@AceTheDAT.com' }), 'other@acethedat.com');
  assert.equal(noticeAddress({ ACE_LABS_NOTICE_EMAIL: 'not an address' }), 'thomas@acethedat.com');
});

test('purchase notice: dry run by default, sent once per paid session when the flag is on, never fails the webhook', async () => {
  assert.equal(purchaseNoticeEnabled({}), false);
  const sent = []; const mailer = async (m) => { sent.push(m); return true; };
  const logs = [];
  assert.equal(await sendPurchaseNotice({}, INFO, { mailer, log: (l) => logs.push(l) }), 'dry_run');
  assert.equal(sent.length, 0); assert.match(logs[0], /dry run.*would email thomas@acethedat\.com/);

  const kv = memoryKv(); const a = await findOrCreate(kv, 'buyer@example.com', MS);
  const ev = { id: 'evt_n', type: 'checkout.session.completed', data: { object: paid('cs_test_N', a.id, 'gchem') } };
  const off = await (await hook(ev, memoryKv(), { mailer })).json();
  assert.equal(off.notice, 'dry_run'); assert.equal(sent.length, 0);
  const on = { ...HELD, ACE_LABS_PURCHASE_NOTICE: 'on' };
  const first = await (await hook(ev, kv, { env: on, mailer })).json();
  assert.equal(first.granted, true); assert.equal(first.notice, 'sent'); assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'thomas@acethedat.com'); assert.match(sent[0].subject, /General Chemistry pass, \$99\.00 \(test mode\)/);
  const repeat = await (await hook(ev, kv, { env: on, mailer })).json();   // Stripe delivers the same event again
  assert.equal(repeat.granted, false); assert.equal(repeat.notice, 'none'); assert.equal(sent.length, 1, 'never a duplicate');
  const kv2 = memoryKv(); const b = await findOrCreate(kv2, 'b@example.com', MS);
  const boom = await hook({ id: 'evt_b', type: 'checkout.session.completed', data: { object: paid('cs_test_B', b.id, 'ochem') } }, kv2, { env: on, mailer: async () => { throw new Error('mail down'); } });
  assert.equal(boom.status, 200); const bj = await boom.json(); assert.equal(bj.granted, true); assert.equal(bj.notice, 'failed');
});
