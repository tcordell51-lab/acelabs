// Stripe for the Ace Labs pass. No SDK: two REST calls and the webhook signature check.
//
// TEST MODE ONLY until Thomas decides otherwise: a live key (sk_live_... or restricted rk_live_...)
// is refused unless ACE_LABS_STRIPE_ALLOW_LIVE=yes, the same lock PAT Lab uses. A restricted key
// (rk_test_...) needs only: Checkout Sessions write, Prices read.
//
// Env: STRIPE_SECRET_KEY        rk_test_... or sk_test_... (Thomas pastes it in Netlify; never in chat or code)
//      ACE_LABS_PASS_PRICE_ID   price_... of the "Ace Labs pass" one-time price (everything, $249)
//      ACE_LABS_OCHEM_PRICE_ID  price_... of the Organic Chemistry pass one-time price ($99)
//      ACE_LABS_GCHEM_PRICE_ID  price_... of the General Chemistry pass one-time price ($99)
//      ACE_LABS_UPGRADE_PRICE_ID  price_... of the upgrade one-time price ($150, OChem pass holders only)
//      STRIPE_WEBHOOK_SECRET    whsec_... of the Ace Labs webhook endpoint
//      ACE_LABS_STRIPE_ALLOW_LIVE  "yes" only when Thomas switches to live mode
//
// Payment Link mode (no secret key at all): set ACE_LABS_PASS_LINK to a Stripe Payment Link
// (https://buy.stripe.com/...) for the $249 pass. That link must carry metadata product=acelabs-pass
// and days=90 (Stripe copies Payment Link metadata onto each Checkout Session it makes) and send the
// buyer back to /account/?paid={CHECKOUT_SESSION_ID}. The webhook (STRIPE_WEBHOOK_SECRET) records
// the pass; the buy button only adds client_reference_id (the account id) and prefilled_email.
// A link without /test_ is live and needs ACE_LABS_STRIPE_ALLOW_LIVE=yes, like a live key.
// Subject passes: ACE_LABS_OCHEM_LINK, ACE_LABS_GCHEM_LINK and ACE_LABS_UPGRADE_LINK work the same way,
// each link carrying metadata kind=ochem, gchem or upgrade as well.
import crypto from 'node:crypto';

export const PRODUCT_TAG = 'acelabs-pass';
/** Thomas's refund rule (2026-11-23), shown on the pass page, at Checkout and on the confirmation. */
export const REFUND_RULE = 'Full refund if you ask within 48 hours of purchase (email thomas@acethedat.com). A refund ends the pass.';
const API = 'https://api.stripe.com/v1';

/**
 * Stripe-Signature check over the raw body bytes: t=<unix>,v1=<hex HMAC-SHA256(secret, "t.body")>.
 * Same rule as acethedat-com's stripe-ledger verifySignature (5 minute tolerance).
 */
export function verifyStripeSignature(raw, header, secret, nowMs = Date.now(), toleranceSec = 300) {
  try {
    if (!secret || !header) return false;
    const parts = String(header).split(',').map((p) => p.trim());
    const t = (parts.find((p) => p.startsWith('t=')) || '').slice(2);
    const sigs = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
    if (!/^\d+$/.test(t) || !sigs.length) return false;
    if (Math.abs(nowMs / 1000 - Number(t)) > toleranceSec) return false;
    const body = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw), 'utf8');
    const expected = crypto.createHmac('sha256', secret).update(Buffer.concat([Buffer.from(`${t}.`, 'utf8'), body])).digest('hex');
    return sigs.some((sg) => sg.length === expected.length && crypto.timingSafeEqual(Buffer.from(sg), Buffer.from(expected)));
  } catch {
    return false;
  }
}

/** For tests: a header Stripe would send for this body. */
export function signStripePayload(raw, secret, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${raw}`, 'utf8').digest('hex')}`;
}

const PRICE_ENV = { all: 'ACE_LABS_PASS_PRICE_ID', ochem: 'ACE_LABS_OCHEM_PRICE_ID', gchem: 'ACE_LABS_GCHEM_PRICE_ID', upgrade: 'ACE_LABS_UPGRADE_PRICE_ID' };
/** The configured Stripe price id for a plan (all, ochem, gchem, upgrade). */
export function priceIdFor(env, plan = 'all') { return String((env && env[PRICE_ENV[plan] || PRICE_ENV.all]) || ''); }

// One Payment Link per plan. A subject or upgrade link must also carry metadata kind=ochem, gchem or
// upgrade (paidKind reads it; a link without kind counts as the full pass).
const LINK_ENV = { all: 'ACE_LABS_PASS_LINK', ochem: 'ACE_LABS_OCHEM_LINK', gchem: 'ACE_LABS_GCHEM_LINK', upgrade: 'ACE_LABS_UPGRADE_LINK' };

/** The Payment Link for a plan, or '' when none (or a malformed one) is set. */
export function passLink(env, plan = 'all') {
  const u = String((env && env[LINK_ENV[plan]]) || '').trim();
  return /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_]+$/.test(u) ? u : '';
}

/** True when any plan is sold through a Payment Link. */
export function anyPassLink(env) { return Object.keys(LINK_ENV).some((p) => !!passLink(env, p)); }

/** Why the Payment Link for a plan is not usable right now, or '' when it is. */
export function passLinkProblem(env, plan = 'all') {
  const u = passLink(env, plan);
  if (!u) return 'stripe_not_configured';
  if (!/\/test_/.test(u) && env.ACE_LABS_STRIPE_ALLOW_LIVE !== 'yes') return 'live_mode_locked';
  if (!env.STRIPE_WEBHOOK_SECRET) return 'webhook_not_configured';   // without the webhook a payment would never become a pass
  return '';
}

/** The address the buy button sends this account to: the plan's link plus who is paying. */
export function passLinkUrl(env, { accountId, email }, plan = 'all') {
  const q = new URLSearchParams({ client_reference_id: accountId });
  if (email) q.set('prefilled_email', email);
  return passLink(env, plan) + '?' + q.toString();
}

/** Why Stripe is not usable right now for this plan, or '' when it is. */
export function stripeProblem(env, plan = 'all') {
  const key = String(env.STRIPE_SECRET_KEY || '');
  if (!key) return 'stripe_not_configured';
  if (!/^(sk|rk)_(test|live)_/.test(key)) return 'stripe_not_configured';
  if (!/^(sk|rk)_test_/.test(key) && env.ACE_LABS_STRIPE_ALLOW_LIVE !== 'yes') return 'live_mode_locked';
  if (!PRICE_ENV[plan]) return 'unknown_plan';
  if (!/^price_[A-Za-z0-9]+$/.test(priceIdFor(env, plan))) return 'price_not_configured';
  return '';
}

async function stripe(env, fetchImpl, path, { method = 'GET', form } = {}) {
  const res = await fetchImpl(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error('stripe answered ' + res.status), { status: 502, stripe: j && j.error && j.error.type });
  return j;
}

/**
 * Checks the configured Stripe price before anyone is sent to pay: active, one-time (never a
 * subscription), USD, and exactly the amount the pass page shows: 24900 cents for everything,
 * 9900 for Organic Chemistry, 15000 for the upgrade.
 * Returns '' when it matches, or why not. A wrong or recurring price ID never reaches a student.
 */
export async function passPriceProblem(env, fetchImpl, expectedCents, plan = 'all') {
  let p;
  try { p = await stripe(env, fetchImpl, `/prices/${encodeURIComponent(priceIdFor(env, plan))}`); } catch { return 'price_lookup_failed'; }
  if (!p || p.object !== 'price' || !p.active) return 'price_inactive';
  if (p.type !== 'one_time' || p.recurring) return 'price_recurring';
  if (String(p.currency || '').toLowerCase() !== 'usd' || p.unit_amount !== expectedCents) return 'price_mismatch';
  return '';
}

const WHAT = { all: 'full access to everything in Ace Labs', ochem: 'full access to Organic Chemistry', gchem: 'full access to General Chemistry', upgrade: 'full access to everything in Ace Labs' };
/** One Checkout Session for one account. One-time payment, no subscription, no auto-renew. plan: all | ochem | gchem | upgrade. */
export async function createCheckout(env, fetchImpl, { accountId, email, site, days, plan = 'all' }) {
  const scope = plan === 'ochem' || plan === 'gchem' ? plan : 'all';
  const form = {
    mode: 'payment',
    'line_items[0][price]': priceIdFor(env, plan),
    'line_items[0][quantity]': '1',
    client_reference_id: accountId,
    customer_email: email,
    'metadata[product]': PRODUCT_TAG,
    'metadata[acelabs_account]': accountId,
    'metadata[days]': String(days),
    'metadata[kind]': plan,
    'metadata[scope]': scope,
    'payment_intent_data[metadata][product]': PRODUCT_TAG,
    'payment_intent_data[metadata][acelabs_account]': accountId,
    'payment_intent_data[metadata][kind]': plan,
    success_url: `${site}/account/?paid={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/pass/?canceled=1`,
    'custom_text[submit][message]': `${days} days of ${WHAT[plan] || WHAT.all}. One payment; it does not renew. ${REFUND_RULE}`,
  };
  if (env.ACE_LABS_ALLOW_PROMO_CODES === 'yes') form.allow_promotion_codes = 'true';
  const s = await stripe(env, fetchImpl, '/checkout/sessions', { method: 'POST', form });
  return { id: s.id, url: s.url };
}

export async function retrieveCheckout(env, fetchImpl, id) {
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(String(id || ''))) throw Object.assign(new Error('bad session id'), { status: 400 });
  return stripe(env, fetchImpl, `/checkout/sessions/${id}`);
}

/** What a paid pass session bought: 'all', 'ochem', 'gchem' or 'upgrade'. A session made before per-subject passes has no kind: 'all'. */
export function paidKind(s) {
  const k = s && s.metadata && s.metadata.kind;
  if (!k) return 'all';
  return ['all', 'ochem', 'gchem', 'upgrade'].includes(k) ? k : null;
}

/** A Checkout Session that pays for the Ace Labs pass and is paid. */
export function isPaidPass(s) {
  return !!s && s.object === 'checkout.session' && s.mode === 'payment' && s.payment_status === 'paid'
    && s.metadata && s.metadata.product === PRODUCT_TAG;
}
