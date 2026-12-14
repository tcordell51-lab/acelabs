// POST /.netlify/functions/ace-session-exchange   Body: { token }
//
// Step two of the portal sign-in. The portal minted a two minute handoff token for the
// student who is signed in there. This function checks it on the server (signature with
// the shared secret, type, expiry, that it was minted for THIS site, and that it has not
// been used before) and answers with an Ace Labs session: a signed token for page scripts
// (X-Ace-Session) and the same token as an HttpOnly cookie for page and bank requests.
//
// The student id comes only from the verified token. Nothing in the URL or the body is
// trusted as an identity.
//
// Portal mode (2026-12-13): this works whenever a handoff key exists (ACE_LABS_HANDOFF_SECRET, or
// the key derived from ACE_BANK_SERVER_KEY, see handoffKey), with or without the gate
// (ACE_LABS_SIGN_IN). A portal student is signed in; every other visitor sees the site as before.
//
// The token may carry the student's profile from the portal (first name, test date, coach first
// name). It is cleaned here, kept in the signed session and handed back, so Ace Labs can show the
// student's name and use the portal's test date and plan instead of asking again.
//
// Env: ACE_LABS_HANDOFF_SECRET or ACE_BANK_SERVER_KEY (shared with the portal),
//      ACE_LABS_SIGN_IN (the gate, optional), ACE_LABS_SESSION_HOURS (optional, default 12).
import { json, signInEnabled, portalHandoffEnabled, handoffKey, usableSecret, verifyToken, signToken, sessionSecret, cleanProfile, HANDOFF_TYP, SESSION_TYP, SESSION_COOKIE, STUDENT_ID, TokenError } from '../lib/ace-token.mjs';
import { portalOrigin } from './ace-session.mjs';

// Who may hand a visitor to Ace Labs. A later pass (crash course buyers) is one more row:
// its own token type, its own secret, and the entitlement it grants.
const ISSUERS = {
  [HANDOFF_TYP]: { iss: 'acethedat-portal', key: handoffKey, ent: () => ['all'], src: 'portal' },
};

async function defaultJtiStore() {
  try {
    const { getStore } = await import('@netlify/blobs');
    const store = getStore('ace-labs-handoff');
    return {
      async used(jti) { return (await store.get(jti)) != null; },
      async mark(jti, exp) { await store.set(jti, String(exp)); },
    };
  } catch { return null; }   // local runs without the blob store: expiry alone limits replay
}

export function sessionCookie(token, maxAge) {
  // SameSite=None + Partitioned so the cookie also works when the portal frames Ace Labs.
  // It only ever authorizes GETs of pages and banks; every write needs the header token.
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export async function handleExchange(req, { env = process.env, now = Math.floor(Date.now() / 1000), jtiStore } = {}) {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'POST only' });
  if (!signInEnabled(env) && !portalHandoffEnabled(env)) return json(404, { ok: false, error: 'sign_in_off' });
  const secret = await handoffKey(env);
  if (!usableSecret(secret)) return json(503, { ok: false, error: 'not_configured' });

  let body; try { body = JSON.parse((await req.text()).slice(0, 8192) || '{}'); } catch { return json(400, { ok: false, error: 'bad_json' }); }
  const issuer = ISSUERS[HANDOFF_TYP];
  let claim;
  try {
    claim = await verifyToken(String(body.token || ''), await issuer.key(env), { typ: HANDOFF_TYP, aud: new URL(req.url).host, now });
  } catch (e) {
    return json(401, { ok: false, error: e instanceof TokenError ? e.reason : 'invalid' });
  }
  if (claim.iss !== issuer.iss) return json(401, { ok: false, error: 'wrong_issuer' });
  const role = String(claim.role || '');
  if (!['student', 'coach', 'master'].includes(role)) return json(401, { ok: false, error: 'wrong_role' });
  if (role === 'student' && !STUDENT_ID.test(String(claim.sub || ''))) return json(401, { ok: false, error: 'no_student' });
  if (!claim.sub || !claim.jti) return json(401, { ok: false, error: 'malformed' });
  const view = role !== 'student' && STUDENT_ID.test(String(claim.view || '')) ? String(claim.view) : null;

  const store = jtiStore === undefined ? await defaultJtiStore() : jtiStore;
  if (store) {
    try {
      if (await store.used(String(claim.jti))) return json(401, { ok: false, error: 'already_used' });
      await store.mark(String(claim.jti), claim.exp);
    } catch { /* the store is down: the two minute expiry still limits replay */ }
  }

  const hours = Math.max(1, Math.min(72, Number(env.ACE_LABS_SESSION_HOURS) || 12));
  const exp = now + hours * 3600;
  const profile = role === 'student' ? cleanProfile(claim.prof) : null;
  const session = { v: 1, typ: SESSION_TYP, sub: String(claim.sub), role, view, ent: issuer.ent(claim), src: issuer.src, iat: now, exp };
  if (profile) session.prof = profile;
  const token = await signToken(session, await sessionSecret(secret));
  return json(200, { ok: true, token, exp, sub: session.sub, role, view, src: issuer.src, profile, portal: portalOrigin(env), gate: signInEnabled(env) },
    { 'Set-Cookie': sessionCookie(token, hours * 3600) });
}

export default async (req) => {
  try { return await handleExchange(req); } catch { return json(500, { ok: false, error: 'server' }); }
};
