// The Ace Labs sign-in email. ACE DAT branded (the one approved layout, netlify/functions/_lib/
// email-brand.mjs), sent through Resend, the same sender the trick-sheet capture uses.
// It is a transactional email (the visitor asked for it), so it carries why they got it and the
// postal line, and no marketing.
//
// Env: RESEND_API_KEY, ACE_LABS_EMAIL_FROM (default "ACE DAT <team@acethedat.com>").
//
// The purchase notice (Thomas, 2026-11-22: purchase notices go to thomas@acethedat.com) is an
// internal email to the coach, one per paid Checkout Session, sent by the Stripe webhook. It is
// OFF unless ACE_LABS_PURCHASE_NOTICE is on; while off the webhook only logs what it would send.
// Env: ACE_LABS_PURCHASE_NOTICE (on to send), ACE_LABS_NOTICE_EMAIL (default thomas@acethedat.com).
import { fillShell, p, button, esc, checkBrand, POSTAL } from '../functions/_lib/email-brand.mjs';

export function signInEmail({ link, minutes }) {
  const bodyHtml = [
    p('Here is your link to sign in to Ace Labs.'),
    button(link, 'Sign in to Ace Labs'),
    p(`The link works once and lasts ${minutes} minutes. If the button does not work, copy this address into your browser:`),
    p(`<span style="word-break:break-all;">${esc(link)}</span>`),
    p('If you did not ask for this, you can ignore this email. Nobody can sign in without the link.'),
  ].join('\n');
  const html = fillShell({
    preheader: 'Your Ace Labs sign-in link',
    greeting: 'Hi,',
    bodyHtml,
    signoff: 'See you in Ace Labs,',
    fineHtml: `${esc('You got this email because someone asked to sign in to Ace Labs with this address.')}<br>${esc(POSTAL)}`,
  });
  const text = [
    'Hi,', 'Here is your link to sign in to Ace Labs:', link,
    `The link works once and lasts ${minutes} minutes.`,
    'If you did not ask for this, you can ignore this email. Nobody can sign in without the link.',
    'See you in Ace Labs,', 'Thomas Cordell', 'Founder, ACE DAT. 510 AA, 99th percentile', 'acethedat.com', POSTAL,
  ].join('\n\n');
  return { subject: 'Your Ace Labs sign-in link', html, text };
}

export const NOTICE_EMAIL = 'thomas@acethedat.com';
const PLAN_NAMES = { all: 'Ace Labs pass (everything)', ochem: 'Organic Chemistry pass', gchem: 'General Chemistry pass', upgrade: 'Upgrade to everything' };
export function purchaseNoticeEnabled(env) { const v = String((env && env.ACE_LABS_PURCHASE_NOTICE) || '').trim().toLowerCase(); return v === 'on' || v === 'true' || v === '1' || v === 'yes'; }
/** Where the notice goes: ACE_LABS_NOTICE_EMAIL when it is a plain address, else Thomas. */
export function noticeAddress(env) { const e = String((env && env.ACE_LABS_NOTICE_EMAIL) || '').trim().toLowerCase(); return /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,180}\.[a-z]{2,24}$/.test(e) ? e : NOTICE_EMAIL; }
const dayOf = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' });
const money = (cents, currency) => (String(currency || 'usd').toLowerCase() === 'usd' ? '$' : '') + (Number(cents || 0) / 100).toFixed(2) + (String(currency || 'usd').toLowerCase() === 'usd' ? '' : ' ' + String(currency).toUpperCase());

/**
 * The internal "someone bought a pass" email. Facts from the Checkout Session only.
 * { buyer, kind, amount (cents), currency, days, paidAt (ms), until (ms), livemode, accountId, cs }
 */
export function purchaseNoticeEmail({ buyer, kind, amount, currency, days, paidAt, until, livemode, accountId, cs }) {
  const name = PLAN_NAMES[kind] || PLAN_NAMES.all;
  const mode = livemode ? 'Live payment' : 'Test mode payment (no money moved)';
  const lines = [
    ['Pass', name], ['Buyer', buyer || 'no email on the Checkout Session'], ['Amount', money(amount, currency)],
    ['Paid', dayOf(paidAt)], ['Access', `${days} days, ends ${dayOf(until)}`], ['Refund window', '48 hours from purchase'],
    ['Mode', mode], ['Ace Labs account', accountId || ''], ['Checkout Session', cs || ''],
  ];
  const bodyHtml = [
    p(`${esc(name)} sold on Ace Labs.`),
    p(lines.map(([k, v]) => `<strong>${esc(k)}:</strong> ${esc(v)}`).join('<br>')),
    p('The pass opened on its own. Nothing is waiting on you. The account is on the coach accounts page in Ace Labs.'),
  ].join('\n');
  const html = fillShell({ preheader: `${name}: ${money(amount, currency)}`, greeting: 'Thomas,', bodyHtml, signoff: 'Ace Labs', fineHtml: esc('Internal notice from the Ace Labs purchase webhook. One per paid Checkout Session.') });
  const text = ['Thomas,', `${name} sold on Ace Labs.`, ...lines.map(([k, v]) => `${k}: ${v}`), 'The pass opened on its own. Nothing is waiting on you.', 'Ace Labs'].join('\n');
  return { subject: `Ace Labs sale: ${name}, ${money(amount, currency)}${livemode ? '' : ' (test mode)'}`, html, text };
}

/**
 * Send (or, while the flag is off, only log) the purchase notice. Never throws: a mail problem
 * must not make the webhook fail, or Stripe would retry a payment that is already recorded.
 * -> 'sent' | 'dry_run' | 'failed'
 */
export async function sendPurchaseNotice(env, info, { mailer, log = console.log } = {}) {
  try {
    const to = noticeAddress(env);
    const mail = purchaseNoticeEmail(info);
    if (!purchaseNoticeEnabled(env)) { log(`[ace-labs] purchase notice (dry run, ACE_LABS_PURCHASE_NOTICE is off): would email ${to}: ${mail.subject}`); return 'dry_run'; }
    const ok = await (mailer || resendMailer(env))({ to, ...mail });
    if (!ok) log('[ace-labs] purchase notice was not accepted by the mail service');
    return ok ? 'sent' : 'failed';
  } catch { return 'failed'; }
}

export function brandProblems(html) { return checkBrand(html).filter((x) => !/unsubscribe/i.test(x)); }

/** Send through Resend. Returns true when Resend accepted it. */
export function resendMailer(env, fetchImpl = fetch) {
  return async ({ to, subject, html, text }) => {
    if (!env.RESEND_API_KEY) return false;
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.ACE_LABS_EMAIL_FROM || 'ACE DAT <team@acethedat.com>', to: [to], subject, html, text }),
    });
    return res.ok;
  };
}
