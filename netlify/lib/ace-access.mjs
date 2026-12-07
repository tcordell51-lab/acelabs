// What is open and what needs a sign-in. One list, read by the edge gate and by the tests.
//
// Thomas's decision (2026-11-16): "Free taste, rest locked". A few labs and one
// diagnostic stay open to bring in leads; everything else needs a sign-in.
//
// The rule is default deny: a page, script or data file that is not named free here is
// locked. Styles, fonts and drawn pictures (png, gif, webp, avif, svg, ico) never reach the
// gate (see the excludedPath list in netlify/edge-functions/ace-gate.js).
//
// Audio, video, captions and photos (mp3, m4a, wav, ogg, mp4, webm, vtt, jpg, jpeg) are gated
// (2026-11-23: the course narration MP3s were reachable by link). They are locked unless named
// one by one in FREE_FILES; a free folder prefix does NOT open them.

/** Free pages. Paths are normalized: no trailing slash, no .html, no /index. */
export const FREE_PAGES = Object.freeze([
  // the front door and the hubs (a signed-out visitor can see what exists)
  '/', '/ace-labs', '/learn', '/labs', '/tests', '/practice',
  '/scope', '/onboarding', '/for-retakers', '/404', '/sign-in',
  // the free labs: one per science section and one for QR
  '/gc/galvanic',        // Gen Chem: build a galvanic cell
  '/games/chirality',    // OChem: R and S chirality
  '/oc/chirality',       //   (short address, redirects to /games/chirality/)
  '/bio/see',            // Biology: labelled plates
  '/qr/worked',          // QR: worked examples
  // the one free diagnostic (signed-out visitors get the fixed free form, see FREE_FORMS)
  '/diagnostic',
  // where the free diagnostic ends: its question-by-question review (reads this browser's record only)
  '/review',
  // accounts and the pass (2026-11-20). Each page shows a neutral note while ACE_LABS_ACCOUNTS is off.
  '/pass', '/account',
]);

/**
 * Extra pages a FREE ACCOUNT opens (signed in by email, no pass), only while ACE_LABS_ACCOUNTS
 * is on. The four section hubs run on the small sample banks in SAMPLE_FORMS, and Repair and
 * Progress run the whole miss loop on whatever the student has answered. Exact page keys, not
 * prefixes, so /gc/vsepr and the other labs under a hub stay locked.
 */
export const FREE_ACCOUNT_PAGES = Object.freeze(['/gc', '/bio', '/oc', '/qr/drill', '/repair', '/progress']);

/**
 * Banks a free account (and a signed-out visitor who reaches them) gets as a small sample.
 * Built by scripts/build-free-samples.mjs. Holders of the pass get the full file.
 */
export const SAMPLE_FORMS = Object.freeze({
  '/data/bio.json': '/data/free/sample-bio.json',
  '/data/gchem.json': '/data/free/sample-gchem.json',
  '/data/ochem.json': '/data/free/sample-ochem.json',
  '/data/qr-climb.json': '/data/free/sample-qr-climb.json',
  '/data/qr-dat.json': '/data/free/sample-qr-dat.json',
});

/** Pages under this prefix are for coaches only (role master or coach), pass or not. */
export const COACH_PREFIX = '/coach/';

/** Scripts and data a free page needs. Prefix match. */
// The free labs' own folders are free too (the Galvanic lab loads galvanic-walk.js next to it).
export const FREE_FILE_PREFIXES = Object.freeze(['/shared/', '/sign-in/', '/gc/galvanic/', '/games/chirality/', '/bio/see/', '/qr/worked/']);

/** Free single files. */
// /data/topics.json is topic ids and names only (no questions): Labs and the review read it.
// The sample banks are ten questions a section; they are free files so the rewrite can always reach them.
export const FREE_FILES = Object.freeze(['/robots.txt', '/favicon.ico', '/data/free/diagnostic-bank.json', '/data/topics.json', '/gc/galvanic/galvanic-walk.js',
  '/data/free/sample-bio.json', '/data/free/sample-gchem.json', '/data/free/sample-ochem.json', '/data/free/sample-qr-climb.json', '/data/free/sample-qr-dat.json',
  // the photo plates the free pages show: /bio/see (eleven), /gc/galvanic, and the home and Labs hubs (brain, galvanic)
  '/shared/art/plates/alveoli.jpg', '/shared/art/plates/brain.jpg', '/shared/art/plates/chloroplast.jpg', '/shared/art/plates/digestive.jpg',
  '/shared/art/plates/eye.jpg', '/shared/art/plates/flower.jpg', '/shared/art/plates/galvanic.jpg', '/shared/art/plates/leaf.jpg',
  '/shared/art/plates/lungs.jpg', '/shared/art/plates/mitochondrion.jpg', '/shared/art/plates/skin.jpg', '/shared/art/plates/villus.jpg']);

/** Question banks that live under a free prefix but are locked. */
export const LOCKED_FILES = Object.freeze([
  '/shared/dat-mock-tests.js',      // the timed full mock forms
  '/shared/ochem-bank.js',          // OChem bank
  '/shared/qr-formats-bank.js',     // QR formats bank
  '/shared/qr-formats-bank.json',
]);

/**
 * Files a signed-out visitor gets in a smaller free form. The free diagnostic reads the
 * whole mock bank; signed out it is served a fixed 60 question form instead
 * (built by scripts/build-free-diagnostic.mjs).
 */
export const FREE_FORMS = Object.freeze({
  '/scripts/dat-mock-bank.json': '/data/free/diagnostic-bank.json',
});

/**
 * Entitlement scopes. A portal sign-in, a coaching student, a crash course buyer and the full
 * pass carry 'all'. A per-subject pass carries its subject scope: scope -> the path prefixes it
 * opens. A prefix that ends in '/' also opens the bare folder address ('/oc/' opens '/oc').
 *
 * 'ochem' (Thomas, 2026-11-23): the Organic Chemistry pass, $99 for 90 days. It opens every
 * OChem bank and tool and nothing else. The free 10-question OChem sample stays free for
 * everyone (FREE_FILES), so it is not listed here.
 *
 * 'gchem' (Thomas, 2026-11-23): the General Chemistry pass, $99 for 90 days. Polished core only:
 * the Gen Chem hub and its audited public bank (data/gchem.json, after the dedupe and quarantine
 * list in scripts/bank/gchem-served.json), the labs that carry no question bank of their own, and
 * GuacaMOLE and the VSEPR lab (their questions are built in and already walked through). Gen Chem
 * banks not yet audited stay closed to this scope until they are: the tools/gc skill-lesson bank
 * (/tools/gc/ and its trap library and recognition lab), Gen Chem Retold's night checks
 * (/tools/gchem/), games/gchem.json in the game shell (served without the dedupe list) and the
 * private ace-bank-gchem (SCOPE_SECTIONS below). To open one after its audit, add its prefix here.
 */
export const SCOPES = Object.freeze({
  ochem: Object.freeze([
    '/oc/',                       // the OChem hub, the 3D viewer, the daily run
    '/tools/ochem/',              // the OChem engine and its labs (tree, summit, decide, roots, v2, wheel, bank)
    '/tools/organic/',            // OChem Retold
    '/data/ochem.json',           // the OChem practice bank (the audited core)
    '/data/oc-3d.json',           // 3D molecule data
    '/shared/ochem-ledger.js',
  ]),
  gchem: Object.freeze([
    '/gc/',                                // the Gen Chem hub, GuacaMOLE, the VSEPR lab (galvanic is free)
    '/data/gchem.json',                    // the audited public bank
    '/tools/gc/trends',                    // periodic trends: trends.html and trends-data.json (no question bank)
    '/tools/gc/lewis-',                    // Lewis sandbox: lewis-sandbox.html and lewis-molecules.json (no question bank)
    '/see/',                               // whiteboards (2026-11-25): the Gen Chem subtopic boards and their games.
                                           // The board data is in /shared/boards/ (already free files), so this opens
                                           // the gallery page, which also lists the other sections' boards. Thomas to confirm.
  ]),
});

/**
 * Not released to students yet, whatever they hold (pass, comp, coaching, portal): Thomas,
 * 2026-11-23. The OChem pass launches with the audited core only (data/ochem.json). The other
 * three OChem banks stay hidden until each is audited; coaches and Thomas still open them.
 * Data, not code: delete a line here to release it. A file answers 404 { error: 'not_released' };
 * a page sends the student to its fallback.
 */
export const UNRELEASED_FILES = Object.freeze([
  '/shared/ochem-bank.js',        // 1,230 items, not audited (the engine runs without it)
  '/games/ochem-bank-1000.js',    // 1,194 items, not audited
]);
export const UNRELEASED_PAGES = Object.freeze({
  '/tools/ochem/summit': '/oc/',  // runs only on the 1,000 bank
  '/tools/ochem/tree': '/oc/',    // runs only on the 1,000 bank
});
/** Private-bank sections hidden from students (ace-bank-pool, ace-bank-forms). */
export const UNRELEASED_BANK_SECTIONS = Object.freeze(['ochem']);   // ace-bank-ochem, 985 items, not audited

/** Is this path held back from students right now? -> null, { file: true } or { page: fallback } */
export function unreleased(pathname) {
  const p = normalize(pathname).toLowerCase();
  if (UNRELEASED_FILES.includes(p)) return { file: true };
  const k = pageKey(p);
  for (const [pre, to] of Object.entries(UNRELEASED_PAGES)) if (k === pre || k.startsWith(pre + '/')) return { page: to };
  return null;
}

/** The bank sections a scope opens in the private-bank functions (ace-bank-pool). */
// The OChem pass gets no private-bank section until ace-bank-ochem is audited (UNRELEASED_BANK_SECTIONS).
// gchem opens no private section: ace-bank-gchem stays hidden from the Gen Chem pass until audited.
export const SCOPE_SECTIONS = Object.freeze({ ochem: Object.freeze(['ochem']), gchem: Object.freeze([]) });

/** Never gated: styles, fonts, drawn pictures. Keep in step with excludedPath in the edge function. */
export const MEDIA = /\.(css|png|gif|webp|avif|svg|ico|woff2?|ttf|otf)$/i;
/** Gated media: locked unless the exact file is in FREE_FILES. */
export const GATED_MEDIA = /\.(mp3|m4a|wav|ogg|mp4|webm|vtt|jpe?g)$/i;

export function normalize(pathname) {
  let p = String(pathname || '/');
  try { p = decodeURIComponent(p); } catch { /* keep the raw path */ }
  p = p.replace(/\/{2,}/g, '/');
  // resolve . and .. so /shared/../tools/x cannot pass as /shared/
  const out = [];
  for (const seg of p.split('/')) {
    if (seg === '..') out.pop(); else if (seg !== '.' && seg !== '') out.push(seg);
  }
  const trailing = /\/$/.test(p);
  p = '/' + out.join('/') + (trailing && out.length ? '/' : '');
  return p;
}

export function pageKey(pathname) {
  let p = normalize(pathname).replace(/\/index(\.html?)?$/i, '/').replace(/\.html?$/i, '');
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p || '/';
}

export function isPagePath(pathname) {
  const p = normalize(pathname);
  if (/\/$/.test(p) || /\.html?$/i.test(p)) return true;
  const last = p.split('/').pop();
  return !/\.[A-Za-z0-9]{1,6}$/.test(last);
}

/** 'media' | 'free' | 'locked' */
export function classify(pathname) {
  const p = normalize(pathname);
  const lower = p.toLowerCase();
  if (MEDIA.test(lower)) return 'media';
  if (GATED_MEDIA.test(lower)) return FREE_FILES.includes(lower) ? 'free' : 'locked';
  if (LOCKED_FILES.includes(lower)) return 'locked';
  if (Object.prototype.hasOwnProperty.call(FREE_FORMS, lower)) return 'locked';
  if (FREE_FILES.includes(lower)) return 'free';
  if (isPagePath(p)) return FREE_PAGES.includes(pageKey(lower)) ? 'free' : 'locked';
  if (FREE_FILE_PREFIXES.some((pre) => lower.startsWith(pre))) return 'free';
  return 'locked';
}

/**
 * The entitlements a session carries right now. A pass or a comp ends at session.until
 * (seconds); after that the same session is a free account until it is refreshed.
 */
export function effectiveEnt(session, now = Math.floor(Date.now() / 1000)) {
  if (!session) return [];
  const ent = Array.isArray(session.ent) ? session.ent : [];
  if (typeof session.until === 'number' && session.until > 0 && now >= session.until) return session.src === 'email' ? ['free-account'] : [];
  return ent;
}

/** Does this session open this locked path? */
export function entitled(session, pathname, now) {
  if (!session) return false;
  const ent = effectiveEnt(session, now);
  if (ent.includes('all')) return true;
  const p = normalize(pathname).toLowerCase();
  return ent.some((scope) => (SCOPES[scope] || []).some((pre) => p.startsWith(pre) || (pre.endsWith('/') && p === pre.slice(0, -1))));
}

/** The subject scopes (like 'ochem') this session carries right now, without 'all' or 'free-account'. */
export function subjectScopes(session, now) {
  return effectiveEnt(session, now).filter((x) => Object.prototype.hasOwnProperty.call(SCOPES, x));
}

/** Private-bank sections this session may practice from: every section for 'all', the scope's own otherwise. */
export function bankSections(session, all, now) {
  const ent = effectiveEnt(session, now);
  all = all.filter((b) => !UNRELEASED_BANK_SECTIONS.includes(b));
  if (ent.includes('all')) return all.slice();
  const open = new Set();
  for (const sc of ent) for (const b of (SCOPE_SECTIONS[sc] || [])) open.add(b);
  return all.filter((b) => open.has(b));
}

/** A same-site path to come back to after sign-in, or '/' when it is not one. */
export function safeNext(next) {
  const n = String(next || '');
  if (!n.startsWith('/') || n.startsWith('//') || n.includes('\\') || /[\u0000-\u001f]/.test(n)) return '/';
  if (pageKey(n.split(/[?#]/)[0]) === '/sign-in') return '/';
  return n.slice(0, 600);
}
