/* ace-portal.js : Ace Labs for a coaching student who came in from the ACE DAT Portal.

   A portal student is one whose browser holds an Ace Labs session from the portal handoff
   (sign-in/ace-session.js keeps it under ace.v1.session with src 'portal'). For them:
     - a slim cream bar sits above the Ace Labs bar: "ACE DAT Portal", their first name, and
       "Back to my portal". The link goes to a fixed page on the portal origin the server named
       at sign-in. Nothing in the address can change where it goes.
     - the home page and /plan/ use the portal's test date and point to the portal's week
       instead of asking for a test date and a diagnostic (AcePortal.current()).
     - the session script is loaded so answers and Repair sync to the student's record, even
       while the site-wide gate is off.
   Everyone else: current() is null, nothing is drawn and nothing else is loaded.

   Loaded by shared/ace-ui.js and shared/ace-shell.js (every page with the Ace Labs bar), and
   directly by index.html and plan/index.html, which read current() while they draw. */
(function () {
  'use strict';
  if (window.AcePortal) return;
  var DEFAULT_PORTAL = 'https://acethedat-portal.netlify.app';
  var PATHS = { home: '/student/dashboard', week: '/student/weekly-plan', coach: '/coach/cockpit' };

  function framed() { try { return window.top !== window.self; } catch (e) { return true; } }
  function session() {
    try {
      var s = JSON.parse(localStorage.getItem('ace.v1.session') || 'null');
      if (!s || !s.token || !s.exp || s.exp * 1000 <= Date.now()) return null;
      return s;
    } catch (e) { return null; }
  }
  function origin(s) { return s && /^https:\/\/[a-z0-9.-]+$/i.test(String(s.portal || '')) ? s.portal : DEFAULT_PORTAL; }

  /** The portal student on this browser, or null. */
  function current() {
    var s = session();
    if (!s || s.src !== 'portal') return null;
    var p = s.profile || {};
    var td = /^\d{4}-\d{2}-\d{2}$/.test(String(p.testDate || '')) ? p.testDate : '';
    return { sub: s.sub, role: s.role, first: String(p.first || ''), testDate: td, coach: String(p.coach || ''), portal: origin(s) };
  }
  /** A fixed portal page: 'home' (the student's portal home) or 'week' (this week's plan). */
  function link(where) {
    var c = current(); if (!c) return DEFAULT_PORTAL + PATHS.home;
    var path = c.role === 'student' ? (PATHS[where] || PATHS.home) : PATHS.coach;
    return c.portal + path;
  }
  /** Whole days from today (local) to the portal test date, or null when there is none. */
  function daysToTest(c) {
    c = c || current(); if (!c || !c.testDate) return null;
    var p = c.testDate.split('-'), t = new Date(+p[0], +p[1] - 1, +p[2]), n = new Date();
    n.setHours(0, 0, 0, 0);
    return Math.round((t - n) / 864e5);
  }

  function timed() { try { var v = JSON.parse(localStorage.getItem('acelabs.timed') || 'null'); return !!(v && typeof v.until === 'number' && v.until > Date.now()); } catch (e) { return false; } }

  function bar(c) {
    var host = document.createElement('div');
    host.id = 'ace-portal-bar';
    host.setAttribute('data-role', c.role || '');
    var sr = host.attachShadow ? host.attachShadow({ mode: 'open' }) : null;
    var who = c.role === 'student' ? c.first : 'Coach view';
    var css =
      ':host{display:block}' +
      '.b{background:#F5F0E8;border-bottom:1px solid #e3dccd;font:500 15px/1.3 "DM Sans",system-ui,sans-serif;color:#16261d}' +
      '.i{max-width:1080px;margin:0 auto;display:flex;align-items:center;gap:12px;min-height:44px;padding:0 16px}' +
      '.k{font-weight:800;letter-spacing:.02em;color:#1f4d3a;white-space:nowrap}' +
      '.n{color:#4c5a51;padding-left:12px;border-left:1px solid #d8cfbd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}' +
      'a{margin-left:auto;display:inline-flex;align-items:center;min-height:44px;padding:0 4px;color:#1f4d3a;font-weight:700;text-decoration:underline;text-underline-offset:3px;white-space:nowrap}' +
      'a:focus-visible{outline:3px solid #C9A84C;outline-offset:2px;border-radius:6px}' +
      '@media (max-width:380px){.n{display:none}}' +
      '@media print{.b{display:none}}';
    var html = '<style>' + css + '</style><div class="b" role="navigation" aria-label="ACE DAT Portal"><div class="i">' +
      '<span class="k">ACE DAT Portal</span>' + (who ? '<span class="n"></span>' : '') +
      '<a href="">Back to my portal</a></div></div>';
    if (sr) sr.innerHTML = html; else host.innerHTML = html;
    var scope = sr || host;
    var n = scope.querySelector('.n'); if (n) n.textContent = who;   // text, never markup
    scope.querySelector('a').href = link('home');
    return host;
  }

  function mount() {
    var c = current();
    if (!c || framed() || document.getElementById('ace-portal-bar')) return;
    try { if (new URLSearchParams(location.search).has('embed')) return; } catch (e) { /* old browser */ }
    if (/^\/sign-in(\/|$)/.test(location.pathname)) return;
    var root = document.documentElement, host = bar(c);
    // always the top line of the page, above the Ace Labs bar (ace-shell.js sits before <body>,
    // ace-ui.js at the top of <body>, and ace-ui.js puts its bar under this one if it mounts later)
    var shell = document.getElementById('ace-shell'), uiBar = document.getElementById('ace-bar');
    if (shell && shell.parentNode === root) root.insertBefore(host, shell);
    else if (uiBar && uiBar.parentNode) uiBar.parentNode.insertBefore(host, uiBar);
    else if (document.body) document.body.insertBefore(host, document.body.firstChild);
    else return;
    var sync = function () { host.hidden = timed(); };
    sync();
    window.addEventListener('acelabs:timed', sync);
    window.addEventListener('storage', function (e) { if (!e.key || e.key === 'acelabs.timed') sync(); });
  }

  /* Answers and Repair sync to the student's record. With the gate on the edge adds the script;
     with it off (portal mode) this does, and only for a browser that holds a portal sign-in. */
  function ensureSession() {
    if (!current() || window.AceSession || document.querySelector('script[src*="/sign-in/ace-session.js"]')) return;
    var s = document.createElement('script'); s.src = '/sign-in/ace-session.js?v=3'; s.defer = true;
    (document.head || document.documentElement).appendChild(s);
  }

  window.AcePortal = { version: 1, current: current, link: link, daysToTest: daysToTest, mount: mount };

  function boot() { mount(); ensureSession(); }
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
