/* ace-relearn.js : the relearn path. A miss is a diagnosis, then a short choose-your-own path
   around the one must-know that slipped (2026-12-07, pilot: OChem, Substitution and elimination).

   Data. A topic's must-know cards carry ids (shared/oc-topics.js). A relearn data file
   (shared/oc-relearn.js) tags every question with the card it tests and every wrong choice with
   the card a student has broken by picking it. Another section follows by adding its own data
   file to SOURCES below; nothing else here is OChem.

   Gating. A data file with status 'draft' is invisible: no button, no status on a card, nothing
   stored. '?preview=relearn' turns the path on for the tab (kept in sessionStorage, so it holds
   from the topic page into a set; '?preview=off' ends it). In preview the path may also use the
   draft questions the data file points to (data.drafts). status 'approved' shows the path to
   everyone, with the served questions only.

   The path, one screen at a time:
     1 Diagnose   the card that slipped, from the gap tag of the choice picked. No tag, or the
                  tag says "other": one tap, "Which part lost you?".
     2 Door       Show me the idea | Give me an easier one | Teach it from the start. One is
                  marked Suggested (suggestDoor); the student picks any.
     3 Prove it   a fresh question on the same card, another format or level where one exists.
                  Every explanation in the path ends with "Must know: <the card>".
     4 Result     right: the card is Holding after two different questions answered right in
                  the path. Not right: back to the doors not yet used, and "Start one step
                  earlier" when the card stands on another.
     5 Exit       what is Holding, what still needs work, one next action.

   Status of a card (statusOf): New (no evidence), Needs work (a miss diagnosed to it, not yet
   fixed), Holding (since its last miss: two different questions right in a path, or two
   different questions right on the first try in practice).

   Storage: ace.v1.relearn (the ace.v1. family of shared/ace-record.js), localStorage only:
     { schema: 1, mk: { <must-know id>: [ { itemId, right, at, door } ] } }
     door: 'miss' (a practice answer that diagnosed it) | 'practice' (right, first try, in a set) |
           'idea' | 'easier' | 'teach' | 'prove' (answered inside the path, right or not, and
           which door came just before the question)
   Nothing is sent anywhere. The shape is flat on purpose, so it can sync to the portal later.

   Repair. No second scheduler. A served question answered in the path is saved through
   AceRecord.record (src 'relearn'), so a miss opens its Repair entry on the usual 1, 3, 7 day
   returns and a right answer earns the usual XP. The missed question that started the path is
   already in Repair; "Teach it from the start" marks its lesson as read (AceRecord.repairLesson).
   A draft question, seen in preview only, is never saved to the record.

   AceRelearn.enabled(topic), .preview(), .offer(item, ctx) (the "Fix this now" button of
   shared/ace-question.js), .open(opts), .decorateTopic(opts) (the topic page), .statuses(topic)
   Pure, also in node: suggestDoor, statusOf, gapOf, touches, pick, holdingCount. */
(function (root) {
  'use strict';
  var NS = 'ace.v1.', KEY = 'relearn', PREVIEW_KEY = 'ace.relearn.preview';
  var LETTERS = ['A', 'B', 'C', 'D', 'E'];
  var STATUS = { NEW: 'New', WORK: 'Needs work', HOLD: 'Holding' };
  var DOORS = [
    { id: 'idea', label: 'Show me the idea', sub: 'The card, the step that uses it, and the board.' },
    { id: 'easier', label: 'Give me an easier one', sub: 'One direct question on this card.' },
    { id: 'teach', label: 'Teach it from the start', sub: 'The Chalk Talk for this topic, from the top.' }
  ];
  var PATH_DOORS = { idea: 1, easier: 1, teach: 1, prove: 1 };
  var MAX_ROWS = 40;

  /* the data files that can be on a page */
  function sources() { return [root.AceOcRelearn].filter(Boolean); }
  function dataFor(topic) { var s = sources(); for (var i = 0; i < s.length; i++) { var d = s[i].get(topic); if (d) return d; } return null; }
  function dataForItem(id) { var s = sources(); for (var i = 0; i < s.length; i++) { var l = s[i].list(); for (var j = 0; j < l.length; j++) if (l[j].questions[id]) return l[j]; } return null; }
  function readGap(g) {
    if (typeof g === 'string' && g) return { mk: g, low: false };
    if (g && typeof g.mk === 'string') return { mk: g.mk, low: g.confidence === 'low' };
    if (g && typeof g.other === 'string') return { other: g.other };
    return null;
  }

  /* ---------------- pure rules ---------------- */

  /* The tags of an item: from the data file (served) or from the item itself (a draft). */
  function tagOf(data, item) { return (item && data && data.questions[item.id]) || (item && item.relearn) || null; }
  /* What picking this choice says: { mk, low } | { other } | null (no tag, or the keyed choice). */
  function gapOf(data, item, picked) {
    var t = tagOf(data, item); if (!t || picked == null || picked === item.answer) return null;
    return readGap((t.gaps || {})[LETTERS[picked]]);
  }
  /* The two or three cards a question touches, for "Which part lost you?": the one it tests, its
     second card, the cards its wrong choices break, then what the tested card stands on. */
  function touches(data, item, mustKnow) {
    var t = tagOf(data, item), out = [], ids = {};
    (mustKnow || []).forEach(function (m) { ids[m.id] = m; });
    function add(id) { if (id && ids[id] && out.indexOf(id) < 0 && out.length < 3) out.push(id); }
    if (t) {
      add(t.tests); add(t.also);
      LETTERS.forEach(function (x) { var g = readGap((t.gaps || {})[x]); if (g && g.mk) add(g.mk); });
      if (ids[t.tests]) add(ids[t.tests].prereq);
    }
    (mustKnow || []).forEach(function (m) { if (out.length < 2) add(m.id); });
    return out;
  }
  /* Which door to mark Suggested. o = { misses, reason, used }:
       misses  how many misses are on file for this card (1 = this is the first)
       reason  the student's own tag for the miss: know | trap | misread | time | changed | null
       used    the doors already taken in this path; a used door is never suggested again
     "Didn't know it", or a second miss on the card: Teach it from the start.
     "Fell for a trap" or "Misread it": Give me an easier one.
     Otherwise, a first miss: Show me the idea. */
  function suggestDoor(o) {
    o = o || {}; var used = o.used || {}, has = function (d) { return Array.isArray(used) ? used.indexOf(d) >= 0 : !!used[d]; };
    var want = o.reason === 'know' || (o.misses || 0) >= 2 ? 'teach' : (o.reason === 'trap' || o.reason === 'misread') ? 'easier' : 'idea';
    if (!has(want)) return want;
    var rest = ['idea', 'easier', 'teach'].filter(function (d) { return !has(d); });
    return rest.length ? rest[0] : null;
  }
  /* Different questions answered right since the card's last miss: { path, practice }. */
  function holdingCount(rows) {
    rows = rows || []; var last = -1, i, path = {}, practice = {};
    for (i = 0; i < rows.length; i++) if (!rows[i].right) last = i;
    for (i = last + 1; i < rows.length; i++) { var r = rows[i]; if (!r.right) continue; if (PATH_DOORS[r.door]) path[r.itemId] = 1; else if (r.door === 'practice') practice[r.itemId] = 1; }
    return { path: Object.keys(path).length, practice: Object.keys(practice).length, missed: last >= 0 };
  }
  function statusOf(rows) {
    var c = holdingCount(rows);
    if (c.path >= 2 || c.practice >= 2) return STATUS.HOLD;
    return c.missed ? STATUS.WORK : STATUS.NEW;
  }
  /* The next question on a card. pool: items with tags; o = { mk, seen: { id: 1 }, want: 'easier'
     | 'prove', last: { format, level } }. Easier: level 1 first, then the lowest level left.
     Prove: not seen in this path, and another format or level than the last question where one
     exists. Questions that test the card come before questions that only use it as a second card,
     and a question whose tests tag is low-confidence comes after the ones that are sure. */
  function pick(pool, o) {
    o = o || {}; var seen = o.seen || {}, last = o.last || {};
    var c = (pool || []).filter(function (q) { return q && q.tag && !seen[q.item.id] && (q.tag.tests === o.mk || q.tag.also === o.mk); });
    if (!c.length) return null;
    function score(q, i) {
      var s = q.tag.tests === o.mk ? 0 : 10;
      if (q.tag.confidence === 'low') s += 3;   // a question whose own tag is a judgment call waits behind the rest
      if (o.want === 'easier') s += (q.tag.level || 2) - 1;
      else { if (last.format && q.tag.format === last.format) s += 1; if (last.level && q.tag.level === last.level) s += 0.5; }
      return s + i / 1000;
    }
    return c.map(function (q, i) { return { q: q, s: score(q, i) }; }).sort(function (a, b) { return a.s - b.s; })[0].q;
  }

  var api = { version: 1, STATUS: STATUS, DOORS: DOORS, suggestDoor: suggestDoor, statusOf: statusOf, holdingCount: holdingCount, gapOf: gapOf, tagOf: tagOf, touches: touches, pick: pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (!root) return;
  root.AceRelearn = api;

  /* ---------------- storage ---------------- */
  var mem = null;
  function ls() { try { return root.localStorage; } catch (e) { return null; } }
  function load() {
    var v = null; try { var s = ls(); v = s ? s.getItem(NS + KEY) : null; } catch (e) { v = null; }
    var d = null; try { d = v ? JSON.parse(v) : null; } catch (e) { d = null; }
    if (!d && mem) d = JSON.parse(mem);
    if (!d || d.schema !== 1 || !d.mk || typeof d.mk !== 'object') d = { schema: 1, mk: {} };
    return d;
  }
  function save(d) { mem = JSON.stringify(d); try { var s = ls(); if (s) s.setItem(NS + KEY, mem); } catch (e) { /* storage blocked: memory only */ } }
  function rowsOf(mk) { var r = load().mk[mk]; return Array.isArray(r) ? r : []; }
  function addRow(mk, row) {
    var d = load(), list = Array.isArray(d.mk[mk]) ? d.mk[mk] : [];
    list.push({ itemId: String(row.itemId), right: !!row.right, at: row.at || Date.now(), door: row.door });
    d.mk[mk] = list.slice(-MAX_ROWS); save(d);
  }
  api.evidence = function (mk) { return mk ? rowsOf(mk).slice() : load(); };
  api.addEvidence = addRow;

  /* ---------------- gating ---------------- */
  function session() { try { return root.sessionStorage; } catch (e) { return null; } }
  function preview() {
    var q = null; try { q = new URLSearchParams(root.location.search).get('preview'); } catch (e) { q = null; }
    var s = session();
    try {
      if (q === 'relearn') { if (s) s.setItem(PREVIEW_KEY, '1'); return true; }
      if (q === 'off') { if (s) s.removeItem(PREVIEW_KEY); return false; }
      return !!(s && s.getItem(PREVIEW_KEY) === '1');
    } catch (e) { return q === 'relearn'; }
  }
  function enabled(topic) { var d = dataFor(topic); return !!(d && (d.status === 'approved' || preview())); }
  api.preview = preview; api.enabled = enabled;

  function mustKnow(topic) { var T = root.AceOcTopics; return T && T.mustKnow ? T.mustKnow(topic) : []; }
  function statuses(topic) {
    return mustKnow(topic).map(function (m) { return { id: m.id, n: m.n, t: m.t, src: m.src, prereq: m.prereq, status: statusOf(rowsOf(m.id)) }; });
  }
  api.statuses = statuses;

  /* ---------------- practice answers become evidence ---------------- */
  /* Every saved answer on a tagged question, outside the path: a miss names the card its choice
     breaks; a right answer on the first try counts toward Holding. Off while the data is hidden. */
  function onRecord(what) {
    if (!what || what.type !== 'record' || !what.attempt) return;
    var a = what.attempt; if (a.src === 'relearn') return;
    var data = dataForItem(a.id); if (!data || !enabled(data.topic)) return;
    var tag = data.questions[a.id];
    if (a.ok) { if ((a.change || 'none') === 'none') addRow(tag.tests, { itemId: a.id, right: true, at: a.at, door: 'practice' }); return; }
    var g = readGap((tag.gaps || {})[LETTERS[a.picked]]);
    if (g && g.mk) addRow(g.mk, { itemId: a.id, right: false, at: a.at, door: 'miss' });
  }
  if (root.AceRecord && root.AceRecord.onChange) root.AceRecord.onChange(onRecord);

  if (typeof document === 'undefined') return;

  /* ---------------- drawing helpers ---------------- */
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  /* chemistry marks: _{x} is a subscript, ^{x} a superscript. Built as nodes, never as markup. */
  function rich(node, s) {
    var re = /([_^])\{([^}]*)\}/g, at = 0, m; s = String(s == null ? '' : s);
    while ((m = re.exec(s))) {
      if (m.index > at) node.appendChild(document.createTextNode(s.slice(at, m.index)));
      node.appendChild(el(m[1] === '_' ? 'sub' : 'sup', null, m[2])); at = m.index + m[0].length;
    }
    if (at < s.length) node.appendChild(document.createTextNode(s.slice(at)));
    return node;
  }
  function plain(s) { return String(s == null ? '' : s).replace(/[_^]\{([^}]*)\}/g, '$1'); }
  var CSS = [
    '.rl{position:fixed;inset:0;z-index:1100;background:var(--aui-cream,#F5F0E8);color:var(--aui-ink,#0d2018);font-family:var(--aui-font,system-ui,sans-serif);overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
    'html.rl-lock,html.rl-lock body{overflow:hidden}',
    '.rl sub,.rl sup{font-size:.72em;line-height:0}',
    '.rl__bar{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:12px;padding:8px 16px;background:rgba(245,240,232,.96);border-bottom:1px solid var(--aui-line,rgba(27,58,45,.16))}',
    '.rl__where{flex:1;min-width:0;display:grid;gap:2px}',
    '.rl__kick{font:700 13px/1.3 var(--aui-font,system-ui);letter-spacing:.1em;text-transform:uppercase;color:var(--aui-gold-ink,#7c6113);margin:0}',
    '.rl__steps{display:flex;gap:6px;margin:0;padding:0;list-style:none}',
    '.rl__steps li{width:28px;height:6px;border-radius:3px;background:var(--aui-line-2,rgba(27,58,45,.3))}',
    '.rl__steps li[data-on="true"]{background:var(--aui-forest,#1B3A2D)}',
    '.rl__draft{font:700 13px/1.4 var(--aui-font,system-ui);padding:1px 10px;border:1px dashed var(--aui-line-2,rgba(27,58,45,.3));border-radius:999px;color:var(--aui-ink-2,#3a4a42);white-space:nowrap}',
    '.rl__close{min-height:44px;min-width:44px;padding:8px 16px;border-radius:999px;border:1.5px solid var(--aui-forest,#1B3A2D);background:transparent;color:var(--aui-forest,#1B3A2D);font:700 15px/1.2 var(--aui-font,system-ui);cursor:pointer}',
    '.rl__body{max-width:720px;margin:0 auto;padding:24px 16px 96px;display:grid;gap:24px}',
    '.rl__h{font-family:var(--aui-display,Georgia,serif);font-weight:600;font-size:32px;line-height:1.1;letter-spacing:-.01em;margin:0}',
    '.rl__h:focus{outline:none}',
    '.rl__p{font-size:19px;line-height:1.45;margin:0;color:var(--aui-ink-2,#3a4a42);max-width:44ch}',
    '.rl__note{font-size:15px;line-height:1.45;margin:0;color:var(--aui-ink-2,#3a4a42)}',
    '.rl-card{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr);gap:16px;align-items:start;padding:24px 20px;background:#FDFCF8;border:2px solid #d9d2c3;border-radius:18px;box-shadow:var(--aui-shadow,0 8px 24px rgba(13,32,24,.06))}',
    '.rl-card__n{display:grid;place-items:center;width:52px;height:52px;border-radius:50% 46% 52% 48%;border:3px solid var(--aui-forest,#1B3A2D);color:var(--aui-forest,#1B3A2D);font:700 28px/1 "Kalam ACE",var(--aui-font,system-ui);padding-top:3px;box-sizing:border-box;transform:rotate(-4deg)}',
    '.rl-card__t{font-size:24px;line-height:1.3;font-weight:600;margin:0}',
    '.rl-card__from{display:inline-block;margin-top:8px;font:700 13px/1.3 var(--aui-font,system-ui);letter-spacing:.06em;text-transform:uppercase;color:var(--aui-gold-ink,#7c6113)}',
    '.rl-card--sm{padding:16px;gap:12px;border-radius:14px}.rl-card--sm .rl-card__n{width:40px;height:40px;font-size:22px}.rl-card--sm .rl-card__t{font-size:19px}',
    '.rl-slip{font-family:var(--aui-display,Georgia,serif);font-size:24px;line-height:1.2;margin:0;color:var(--aui-forest,#1B3A2D)}',
    '.rl-doors{display:grid;gap:12px;margin:0;padding:0;list-style:none}',
    '.rl-door{position:relative;display:grid;gap:4px;width:100%;min-height:84px;padding:18px 20px;text-align:left;border-radius:16px;border:2px solid var(--aui-forest,#1B3A2D);background:var(--aui-paper,#FCFAF6);color:var(--aui-ink,#0d2018);font:inherit;cursor:pointer}',
    '.rl-door b{font-size:22px;line-height:1.2;font-family:var(--aui-display,Georgia,serif);font-weight:600}',
    '.rl-door span{font-size:15px;line-height:1.4;color:var(--aui-ink-2,#3a4a42)}',
    '.rl-door[data-suggested="true"]{background:var(--aui-forest,#1B3A2D);color:var(--aui-cream,#F5F0E8)}',
    '.rl-door[data-suggested="true"] span{color:#e9e4d8}',
    '.rl-door .rl-door__tag{justify-self:start;font:700 13px/1.3 var(--aui-font,system-ui);letter-spacing:.1em;text-transform:uppercase;color:var(--aui-ink,#0d2018);background:var(--aui-gold,#C9A84C);border-radius:999px;padding:3px 12px;margin-bottom:4px}',
    '.rl-door[data-suggested="true"] .rl-door__tag{color:var(--aui-ink,#0d2018)}',
    '.rl-door--plain{border-style:dashed;min-height:64px}',
    '.rl-pick{display:grid;gap:12px;margin:0;padding:0;list-style:none}',
    '.rl-pick button{display:block;width:100%;text-align:left;padding:0;border:0;background:none;font:inherit;color:inherit;cursor:pointer;border-radius:18px}',
    '.rl-step{padding:16px 20px;border-left:6px solid var(--aui-gold,#C9A84C);background:var(--aui-paper,#FCFAF6);border-radius:14px;display:grid;gap:6px}',
    '.rl-step dt{font:700 13px/1.3 var(--aui-font,system-ui);letter-spacing:.08em;text-transform:uppercase;color:var(--aui-ink-2,#3a4a42)}',
    '.rl-step dd{margin:0;font-size:20px;line-height:1.35;font-weight:600}',
    '.rl-board{display:block;width:100%;padding:0;border:1px solid var(--aui-line,rgba(27,58,45,.16));border-radius:16px;background:#fdfbf6;cursor:pointer;overflow:hidden;text-align:left;font:inherit;color:inherit}',
    '.rl-board .bd-board{pointer-events:none;border:0;box-shadow:none;border-radius:0;padding:8px 10px 0;transform:none}',
    '.rl-board svg{display:block;width:100%;height:auto}',
    '.rl-board [data-step]{display:inline !important}',
    '.rl-board__cap{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;min-height:44px;font-weight:700;font-size:15px;border-top:1px solid var(--aui-line,rgba(27,58,45,.16))}',
    '.rl-board__cap span:last-child{color:var(--aui-gold-ink,#7c6113);white-space:nowrap}',
    '.rl-clip{display:grid;gap:8px;padding:20px;border-radius:18px;background:var(--aui-forest,#1B3A2D);color:var(--aui-cream,#F5F0E8)}',
    '.rl-clip__tag{justify-self:start;font:700 13px/1.3 var(--aui-font,system-ui);letter-spacing:.1em;text-transform:uppercase;color:var(--aui-gold-hi,#E2C97A);border:1px dashed var(--aui-gold-hi,#E2C97A);border-radius:999px;padding:3px 12px;margin:0}',
    '.rl-clip__title{font:600 22px/1.2 var(--aui-display,Georgia,serif);margin:0}',
    '.rl-clip__p{font-size:16px;line-height:1.45;margin:0;color:#e7e2d6}',
    '.rl__acts{display:flex;flex-wrap:wrap;gap:12px;align-items:center}',
    '.rl-btn{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:12px 26px;border-radius:999px;border:1.5px solid var(--aui-forest,#1B3A2D);background:var(--aui-forest,#1B3A2D);color:var(--aui-cream,#F5F0E8);font:700 17px/1.2 var(--aui-font,system-ui);cursor:pointer;text-decoration:none}',
    '.rl-btn--quiet{background:transparent;color:var(--aui-forest,#1B3A2D)}',
    '.rl-must{font-weight:700}',
    '.rl-chip{display:inline-flex;align-items:center;gap:6px;min-height:28px;padding:2px 12px;border-radius:999px;font:700 13px/1.3 var(--aui-font,system-ui);letter-spacing:.02em;border:1.5px solid var(--aui-line-2,rgba(27,58,45,.3));color:var(--aui-ink-2,#3a4a42);background:transparent;white-space:nowrap}',
    '.rl-chip::before{content:"";width:10px;height:10px;border-radius:50%;border:2px solid currentColor;box-sizing:border-box}',
    '.rl-chip[data-status="Needs work"]{border-color:var(--aui-gold-ink,#7c6113);color:var(--aui-gold-ink,#7c6113);background:var(--aui-gold-soft,rgba(201,168,76,.16))}',
    '.rl-chip[data-status="Needs work"]::before{background:linear-gradient(90deg,currentColor 50%,transparent 50%)}',
    '.rl-chip[data-status="Holding"]{border-color:var(--aui-forest,#1B3A2D);color:var(--aui-cream,#F5F0E8);background:var(--aui-forest,#1B3A2D)}',
    '.rl-chip[data-status="Holding"]::before{background:var(--aui-gold,#C9A84C);border-color:var(--aui-gold,#C9A84C)}',
    '.rl-count{font:700 15px/1.3 var(--aui-font,system-ui);color:var(--aui-forest,#1B3A2D)}',
    '.rl-list{display:grid;gap:10px;margin:0;padding:0;list-style:none}',
    '.rl-list li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--aui-line,rgba(27,58,45,.16));font-size:16px;line-height:1.4}',
    '.rl-list li[data-here="true"]{font-weight:700}',
    '.rl-sum{display:flex;flex-wrap:wrap;gap:8px 20px;margin:0;font:700 19px/1.3 var(--aui-font,system-ui)}',
    '.tp-must .rl-chip{display:flex;width:max-content;margin-top:10px}',
    '@keyframes rl-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}',
    '.rl__body{animation:rl-in .24s ease-out both}',
    '@media (prefers-reduced-motion:reduce){.rl__body{animation:none}}',
    '@media (min-width:900px){.rl__body{padding-top:48px;gap:28px}.rl__h{font-size:44px}.rl-card__t{font-size:30px}.rl-card{padding:32px 28px}.rl-card--sm .rl-card__t{font-size:20px}.rl-doors{grid-template-columns:1fr 1fr 1fr}.rl-door{align-content:start;min-height:150px}}'
  ].join('\n');
  function style() { if (document.getElementById('rl-style')) return; var s = el('style'); s.id = 'rl-style'; s.textContent = CSS; document.head.appendChild(s); }
  function chip(status) { var c = el('span', 'rl-chip', status); c.setAttribute('data-status', status); return c; }
  function card(m, small) {
    var c = el('div', 'rl-card' + (small ? ' rl-card--sm' : '')); c.setAttribute('data-mk', m.id);
    c.appendChild(el('span', 'rl-card__n', String(m.n)));
    var box = el('div'); box.appendChild(rich(el('p', 'rl-card__t'), m.t));
    if (m.src === 'class') box.appendChild(el('span', 'rl-card__from', 'From class'));
    c.appendChild(box); return c;
  }

  /* a shared script that is not on the page yet, at the version the pages use */
  var VERSIONS = { 'ace-board.js': '8', 'ace-clips.js': '1' };
  function need(file, test, cb) {
    if (test()) { cb(); return; }
    var have = document.querySelector('script[src*="/shared/' + file + '"]');
    if (have) { have.addEventListener('load', cb); have.addEventListener('error', cb); return; }
    var s = el('script'); s.src = '/shared/' + file + '?v=' + VERSIONS[file]; s.onload = cb; s.onerror = cb; document.head.appendChild(s);
  }

  /* ---------------- the questions of a topic ---------------- */
  var pools = {};
  function loadPool(data) {
    var key = data.topic + (preview() ? '+drafts' : '');
    if (pools[key]) return pools[key];
    function json(u) { return fetch(u, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
    pools[key] = Promise.all([json(data.bank), preview() && data.drafts ? json(data.drafts) : Promise.resolve(null)]).then(function (got) {
      var out = [];
      ((got[0] && got[0].items) || []).forEach(function (it) { if (it.topic === data.topic && data.questions[it.id]) out.push({ item: it, tag: data.questions[it.id], draft: false }); });
      ((got[1] && got[1].items) || []).forEach(function (it) { if (it.relearn) out.push({ item: it, tag: it.relearn, draft: true }); });
      return out;
    });
    return pools[key];
  }

  /* ---------------- the path ---------------- */
  var openPath = null;
  function open(o) {
    o = o || {};
    var data = dataFor(o.topic || (o.item && o.item.topic)); if (!data || !enabled(data.topic)) return null;
    if (openPath) openPath.close(true);
    style();
    var T = root.AceOcTopics, topic = T ? T.get(data.topic) : null, mks = mustKnow(data.topic), byId = {};
    mks.forEach(function (m) { byId[m.id] = m; });
    var R = root.AceRecord, draft = data.status !== 'approved';
    var st = { mk: null, used: {}, seen: {}, last: {}, taught: false, xp: 0, sent: 0, touched: [], pool: [], entry: o.item || null, reason: null, earlier: false };
    if (st.entry) { st.seen[st.entry.id] = 1; var et = tagOf(data, st.entry); if (et) st.last = { format: et.format, level: et.level }; }
    try { st.reason = typeof o.reason === 'function' ? o.reason() : (o.reason || null); } catch (e) { st.reason = null; }

    var rootEl = el('div', 'rl'); rootEl.setAttribute('role', 'dialog'); rootEl.setAttribute('aria-modal', 'true'); rootEl.setAttribute('aria-label', 'Fix this now'); rootEl.setAttribute('data-topic', data.topic);
    var bar = el('div', 'rl__bar'), where = el('div', 'rl__where');
    where.appendChild(el('p', 'rl__kick', (topic ? topic.name : 'Relearn')));
    var dots = el('ol', 'rl__steps'); dots.setAttribute('aria-hidden', 'true'); for (var i = 0; i < 4; i++) dots.appendChild(el('li')); where.appendChild(dots);
    bar.appendChild(where);
    if (draft) { var dt = el('span', 'rl__draft', 'Draft, in review'); dt.setAttribute('data-draft', 'true'); bar.appendChild(dt); }
    var x = el('button', 'rl__close', 'Close'); x.type = 'button'; x.setAttribute('data-act', 'close'); bar.appendChild(x);
    var body = el('div', 'rl__body'); rootEl.appendChild(bar); rootEl.appendChild(body);
    var opener = document.activeElement;
    document.body.appendChild(rootEl); document.documentElement.classList.add('rl-lock');

    function close(silent) {
      if (!rootEl.parentNode) return;
      document.removeEventListener('keydown', onKey, true);
      rootEl.parentNode.removeChild(rootEl); document.documentElement.classList.remove('rl-lock');
      if (openPath === ctl) openPath = null;
      if (opener && opener.focus) { try { opener.focus(); } catch (e) { /* gone */ } }
      if (!silent && o.onClose) o.onClose({ statuses: statuses(data.topic) });
    }
    function onKey(e) { if (e.key === 'Escape' && !document.querySelector('.bd-sheet')) { e.stopPropagation(); close(); } }
    document.addEventListener('keydown', onKey, true);
    x.addEventListener('click', function () { close(); });

    function screen(name, step, title) {
      body.textContent = ''; body.setAttribute('data-screen', name); rootEl.setAttribute('data-screen', name);
      // restart the entry motion (off under prefers-reduced-motion, in the style sheet)
      body.style.animation = 'none'; void body.offsetWidth; body.style.animation = '';
      Array.prototype.forEach.call(dots.children, function (d, k) { d.setAttribute('data-on', k < step ? 'true' : 'false'); });
      var h = el('h2', 'rl__h', title); h.tabIndex = -1; body.appendChild(h);
      rootEl.scrollTop = 0; try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); }
      if (R && R.event) R.event('relearn-screen', { topic: data.topic, screen: name, mk: st.mk || '' });
      return h;
    }
    function btn(label, act, quiet) { var b = el('button', 'rl-btn' + (quiet ? ' rl-btn--quiet' : ''), label); b.type = 'button'; b.setAttribute('data-act', act); return b; }
    function acts() { var d = el('div', 'rl__acts'); body.appendChild(d); return d; }
    function touch(id) { if (st.touched.indexOf(id) < 0) st.touched.push(id); }
    function misses(id) { return rowsOf(id).filter(function (r) { return !r.right; }).length; }

    /* 1. Diagnose */
    function diagnose(line) {
      var m = byId[st.mk]; touch(st.mk);
      // the question whose miss put this card on the list is not asked again in this path
      var missed = rowsOf(st.mk).filter(function (r) { return !r.right; }).slice(-1)[0]; if (missed) st.seen[missed.itemId] = 1;
      screen('diagnose', 1, st.entry && !st.earlier ? 'Here is the gap' : st.earlier ? 'One step earlier' : 'Start here');
      body.appendChild(card(m));
      var p = el('p', 'rl-slip', line); p.setAttribute('data-line', 'slip'); body.appendChild(p);
      var a = acts(), go = btn('Choose how to fix it', 'doors'); go.addEventListener('click', function () { doors(false); }); a.appendChild(go);
    }
    function ask() {
      screen('ask', 1, 'Which part lost you?');
      body.appendChild(el('p', 'rl__p', 'One tap. The path is built around the card you pick.'));
      var ul = el('ul', 'rl-pick');
      touches(data, st.entry, mks).forEach(function (id) {
        var li = el('li'), b = el('button'); b.type = 'button'; b.setAttribute('data-pick-mk', id); b.appendChild(card(byId[id], true));
        b.addEventListener('click', function () {
          st.mk = id; addRow(id, { itemId: st.entry.id, right: false, door: 'miss' });
          doors(false);
        });
        li.appendChild(b); ul.appendChild(li);
      });
      body.appendChild(ul);
    }

    /* 2. Choose a door */
    function doors(after) {
      var m = byId[st.mk], left = DOORS.filter(function (d) { return !st.used[d.id]; });
      if (!left.length) { exit(); return; }
      screen('doors', 2, after ? 'Try another way in' : 'Choose a door');
      body.appendChild(card(m, true));
      var want = suggestDoor({ misses: misses(st.mk), reason: st.reason, used: st.used });
      var ul = el('ul', 'rl-doors');
      left.forEach(function (d) {
        var li = el('li'), b = el('button', 'rl-door'); b.type = 'button'; b.setAttribute('data-door', d.id);
        if (d.id === want) { b.setAttribute('data-suggested', 'true'); b.appendChild(el('span', 'rl-door__tag', 'Suggested')); }
        b.appendChild(el('b', null, d.label)); b.appendChild(el('span', null, d.sub));
        b.addEventListener('click', function () { st.used[d.id] = 1; if (R && R.event) R.event('relearn-door', { topic: data.topic, mk: st.mk, door: d.id, suggested: d.id === want }); ({ idea: idea, easier: easier, teach: teach })[d.id](); });
        li.appendChild(b); ul.appendChild(li);
      });
      body.appendChild(ul);
      if (after && m.prereq && byId[m.prereq]) {
        var e = el('button', 'rl-door rl-door--plain'); e.type = 'button'; e.setAttribute('data-door', 'earlier');
        e.appendChild(el('b', null, 'Start one step earlier')); e.appendChild(rich(el('span'), 'This card stands on card ' + byId[m.prereq].n + ': ' + byId[m.prereq].t));
        e.addEventListener('click', function () { st.mk = m.prereq; st.used = {}; st.earlier = true; diagnose('This one comes first.'); });
        body.appendChild(e);
      }
    }

    function boardButton(id, label) {
      var B = root.AceBoard, b = B && B.get ? B.get(id) : null; if (!b) return null;
      var bt = el('button', 'rl-board'); bt.type = 'button'; bt.setAttribute('data-board', id); bt.setAttribute('aria-label', label + ': ' + plain(b.title));
      var bd = el('div', 'bd-board'); bd.innerHTML = b.svg;   // board drawings are files in this repo (shared/boards/)
      var svg = bd.querySelector('svg'); if (svg) { svg.setAttribute('aria-hidden', 'true'); svg.removeAttribute('role'); }
      bt.appendChild(bd);
      var cap = el('span', 'rl-board__cap'); cap.appendChild(rich(el('span'), b.title)); cap.appendChild(el('span', null, label)); bt.appendChild(cap);
      bt.addEventListener('click', function () { B.open(id, { from: 'labs', backLabel: 'Back to the path' }); if (R && R.event) R.event('relearn-board', { topic: data.topic, mk: st.mk, board: id }); });
      return bt;
    }
    function withBoards(cb) { need('ace-board.js', function () { return !!root.AceBoard; }, function () { if (root.AceBoard && root.AceBoard.ready) root.AceBoard.ready(cb); else cb(); }); }
    function proveButton(label) { var a = acts(), go = btn(label || 'Prove it', 'prove'); go.addEventListener('click', function () { prove('prove'); }); a.appendChild(go); return a; }

    /* door: Show me the idea */
    function idea() {
      var m = byId[st.mk]; st.taught = true; st.lastDoor = 'idea';
      screen('idea', 2, 'The idea');
      body.appendChild(card(m));
      var et = st.entry ? tagOf(data, st.entry) : null, mine = et && et.tests === st.mk && et.step;
      // no step of the missed question states this card: borrow the plainest one on file for it
      var other = mine ? null : st.pool.filter(function (q) { return q.tag.tests === st.mk && q.tag.step; })
        .sort(function (x, y) { return ((x.tag.confidence ? 10 : 0) + x.tag.level) - ((y.tag.confidence ? 10 : 0) + y.tag.level); })[0];
      var stepText = mine ? et.step : other ? other.tag.step : '';
      if (stepText) {
        var dl = el('dl', 'rl-step'); dl.setAttribute('data-part', 'step');
        dl.appendChild(el('dt', null, mine ? 'The step that uses it, in the question you missed' : 'The step that uses it, in a question on this card'));
        dl.appendChild(rich(el('dd'), stepText)); body.appendChild(dl);
      }
      var slot = el('div'); body.appendChild(slot);
      var bid = (data.boards && data.boards[st.mk]) || (topic && topic.teach && topic.teach.open) || (topic && (topic.lessons || [])[0]);
      withBoards(function () { var b = bid ? boardButton(bid, 'Open the board') : null; if (b && slot.parentNode) slot.appendChild(b); });
      proveButton('Prove it');
    }
    /* door: Teach it from the start */
    function teach() {
      var m = byId[st.mk]; st.taught = true; st.lastDoor = 'teach';
      if (st.entry && R && R.repairLesson && R.repairEntry && R.repairEntry(st.entry.id)) R.repairLesson(st.entry.id);
      screen('teach', 2, 'From the start');
      body.appendChild(el('p', 'rl__p', 'The Chalk Talk draws the whole topic, one step at a time. Then come back and prove this card.'));
      body.appendChild(card(m, true));
      var slot = el('div'); slot.style.cssText = 'display:grid;gap:16px'; body.appendChild(slot);
      withBoards(function () { ((topic && topic.lessons) || []).forEach(function (id) { var b = boardButton(id, 'Start the talk'); if (b && slot.parentNode) slot.appendChild(b); }); });
      var clipSlot = el('div'); body.appendChild(clipSlot);
      need('ace-clips.js', function () { return !!root.AceClips; }, function () {
        var C = root.AceClips; if (!C || !C.load) return;
        C.load().then(function () {
          var clip = C.getClipsForTopic(data.topic, { all: true, section: data.section })[0]; if (!clip || !clipSlot.parentNode) return;
          var box = el('div', 'rl-clip'); box.setAttribute('data-clip', clip.id);
          var live = clip.status === 'live' || !!clip.streamUid;
          box.appendChild(el('p', 'rl-clip__tag', live ? 'Class clip' : 'Coming'));
          box.appendChild(el('p', 'rl-clip__title', clip.title));
          box.appendChild(el('p', 'rl-clip__p', live ? 'Thomas teaches this in the crash course. The clip plays on the topic page.' : 'Thomas teaches this in the crash course. The clip is still being cut, so there is nothing to play yet.'));
          clipSlot.appendChild(box);
        }).catch(function () { /* no clip list: the card is left out */ });
      });
      proveButton('Prove it');
    }
    /* door: Give me an easier one */
    function easier() { st.lastDoor = 'easier'; prove('easier'); }

    /* 3. Prove it (and the easier one): one question on the card */
    function prove(kind) {
      var m = byId[st.mk], q = pick(st.pool, { mk: st.mk, seen: st.seen, want: kind === 'easier' ? 'easier' : 'prove', last: st.last });
      if (!q) { exit('There is no fresh question on this card yet.'); return; }
      st.seen[q.item.id] = 1; st.last = { format: q.tag.format, level: q.tag.level };
      screen(kind === 'easier' ? 'easier' : 'prove', 3, kind === 'easier' ? 'An easier one' : 'Prove it');
      body.appendChild(card(m, true));
      var slot = el('div'); slot.setAttribute('data-relearn-q', q.item.id); if (q.draft) slot.setAttribute('data-draft', 'true'); body.appendChild(slot);
      var door = kind === 'easier' ? 'easier' : (st.lastDoor === 'idea' || st.lastDoor === 'teach' ? st.lastDoor : 'prove');
      var result = null;
      root.AceQuestion.mount(slot, q.item, {
        label: q.draft ? 'Draft question' : (q.item.topicName || ''), confidence: false, seeIt: false, learn: false, fix: false,
        nextLabel: 'See where you stand',
        onAnswer: function (res) {
          result = res;
          addRow(st.mk, { itemId: q.item.id, right: res.ok, door: door });
          // the diagnosis keeps working inside the path: a wrong choice that breaks another card is evidence on that card
          if (!res.ok) { var g = gapOf(data, q.item, res.picked); if (g && g.mk && g.mk !== st.mk && byId[g.mk]) { addRow(g.mk, { itemId: q.item.id, right: false, door: 'miss' }); touch(g.mk); } }
          // a served question goes through the one record: Repair on a miss, XP on a right answer
          if (!q.draft && R && R.record) {
            try { R.record({ item: q.item, picked: res.picked, answer: res.answer, ok: res.ok, ms: res.ms, src: 'relearn', assisted: st.taught, first: res.first, changes: res.changes, change: res.change }); if (res.ok) st.xp += 10; else st.sent += 1; } catch (e) { /* the path goes on without the record */ }
          }
          if (R && R.event) R.event('relearn-answer', { topic: data.topic, mk: st.mk, id: q.item.id, ok: res.ok, door: door });
          // every explanation in the path ends on the card
          var fb = slot.querySelector('.aui-q__fb');
          if (fb) {
            var dl = el('dl', 'aui-q__block rl-must'); dl.setAttribute('data-must-know', st.mk);
            dl.appendChild(el('dt', null, 'Must know')); dl.appendChild(rich(el('dd'), m.t));
            var row = fb.lastElementChild; fb.insertBefore(dl, row && /aui-q__actions/.test(row.className) ? row : null);
          }
        },
        onNext: function () { if (result) outcome(result.ok); }
      });
      st.lastDoor = 'prove';
    }

    /* 4. Result */
    function outcome(ok) {
      var m = byId[st.mk], status = statusOf(rowsOf(st.mk));
      if (ok && status === STATUS.HOLD) { exit(); return; }
      if (ok) {
        screen('result', 4, 'Right');
        body.appendChild(card(m, true));
        var p = el('p', 'rl__p', 'One more, on a different question, and this card is Holding.'); p.setAttribute('data-line', 'one-more'); body.appendChild(p);
        proveButton('Next question');
        return;
      }
      if (!DOORS.some(function (d) { return !st.used[d.id]; })) { exit(); return; }
      doors(true);
      var note = el('p', 'rl__p', 'Not yet. That is what this is for.'); note.setAttribute('data-line', 'not-yet');
      body.insertBefore(note, body.children[1] || null);
    }

    /* 5. Exit */
    function exit(note) {
      var all = statuses(data.topic), m = byId[st.mk], mine = statusOf(rowsOf(st.mk));
      screen('exit', 4, mine === STATUS.HOLD ? 'Holding' : 'Where you stand');
      body.setAttribute('data-result', mine);
      body.appendChild(card(m));
      if (note) body.appendChild(el('p', 'rl__p', note));
      var hold = all.filter(function (s) { return s.status === STATUS.HOLD; }), work = all.filter(function (s) { return s.status === STATUS.WORK; });
      var sum = el('p', 'rl-sum'); sum.setAttribute('data-sum', hold.length + '/' + all.length);
      sum.appendChild(el('span', null, hold.length + ' of ' + all.length + ' holding')); if (work.length) sum.appendChild(el('span', null, work.length + (work.length === 1 ? ' needs work' : ' need work')));
      body.appendChild(sum);
      var ul = el('ul', 'rl-list');
      all.forEach(function (s) {
        if (s.status === STATUS.NEW && st.touched.indexOf(s.id) < 0) return;
        var li = el('li'); li.setAttribute('data-mk', s.id); if (st.touched.indexOf(s.id) >= 0) li.setAttribute('data-here', 'true');
        li.appendChild(rich(el('span'), s.n + '. ' + s.t)); li.appendChild(chip(s.status)); ul.appendChild(li);
      });
      body.appendChild(ul);
      // what comes back in review: read from the one Repair schedule
      var e = st.entry && R && R.repairEntry ? R.repairEntry(st.entry.id) : null, back = el('p', 'rl__note'); back.setAttribute('data-line', 'review');
      if (e && !e.cleared) back.textContent = 'In review: the question you missed comes back in Repair ' + when(e.due) + ', as a new version.' + (st.sent ? ' So does each question you missed here.' : '');
      else if (st.sent) back.textContent = 'In review: ' + (st.sent === 1 ? 'the question you missed here is in Repair and comes back tomorrow.' : 'the ' + st.sent + ' questions you missed here are in Repair and come back tomorrow.');
      else back.textContent = mine === STATUS.HOLD ? 'In review: nothing new went to Repair. This card comes up again in your practice sets.' : 'In review: nothing new went to Repair.';
      body.appendChild(back);
      if (st.xp) { var xp = el('p', 'rl__note', '+' + st.xp + ' XP for the answers you got right.'); xp.setAttribute('data-line', 'xp'); body.appendChild(xp); }
      if (R && R.event) R.event('relearn-exit', { topic: data.topic, mk: st.mk, status: mine });
      // one next action
      var a = acts(), next = work.filter(function (s) { return s.id !== st.mk; })[0], b;
      if (mine === STATUS.HOLD && next) { b = btn('Fix the next one', 'next'); b.addEventListener('click', function () { st.mk = next.id; st.used = {}; st.entry = null; st.earlier = false; st.reason = null; diagnose('This one still needs work.'); }); }
      else { b = btn(o.from === 'topic' ? 'Back to the topic' : 'Back to my set', 'done'); b.addEventListener('click', function () { close(); }); }
      a.appendChild(b);
    }
    function when(due) {
      var d0 = new Date(); d0.setHours(0, 0, 0, 0); var n = Math.round((new Date(due).setHours(0, 0, 0, 0) - d0.getTime()) / 864e5);
      return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days';
    }

    var ctl = { close: close, root: rootEl, state: st };
    openPath = ctl;
    screen('loading', 0, 'One moment');
    loadPool(data).then(function (pool) {
      if (!rootEl.parentNode) return;
      st.pool = pool;
      if (o.mk && byId[o.mk]) { st.mk = o.mk; diagnose(o.line || (statusOf(rowsOf(o.mk)) === STATUS.WORK ? 'This one still needs work.' : 'Start with this one.')); return; }
      var g = st.entry ? gapOf(data, st.entry, o.picked) : null;
      if (g && g.mk && byId[g.mk]) {
        st.mk = g.mk;
        var rows = rowsOf(g.mk), lastRow = rows[rows.length - 1];
        if (!(lastRow && !lastRow.right && lastRow.itemId === String(st.entry.id))) addRow(g.mk, { itemId: st.entry.id, right: false, door: 'miss' });
        diagnose('This is the one that slipped.');
      } else if (st.entry) ask();
      else close();
    });
    return ctl;
  }
  api.open = open;

  /* The "Fix this now" button after a miss (shared/ace-question.js asks). null while hidden. */
  api.offer = function (item, ctx) {
    if (!item) return null;
    var data = dataForItem(item.id); if (!data || !enabled(data.topic)) return null;
    ctx = ctx || {};
    return { label: 'Fix this now', topic: data.topic, open: function () { return open({ topic: data.topic, item: item, picked: ctx.picked, reason: ctx.reason, from: ctx.from || 'drill', onClose: ctx.onClose }); } };
  };

  /* The topic page: a status on every must-know card, the count, and "Fix my gaps".
     o = { topic, list (the cards, in order), head (where the count goes), actions (the button row) } */
  api.decorateTopic = function (o) {
    if (!o || !enabled(o.topic)) return null;
    style();
    var mks = mustKnow(o.topic), chips = {}, count = el('span', 'rl-count'); count.id = 'rl-count';
    var cards = o.list ? o.list.children : [];
    mks.forEach(function (m) {
      var li = cards[m.n - 1]; if (!li) return;
      li.setAttribute('data-mk', m.id);
      var c = chip(STATUS.NEW); chips[m.id] = c; (li.lastElementChild || li).appendChild(c);
    });
    if (o.head) o.head.appendChild(count);
    function paint() {
      var all = statuses(o.topic), hold = 0;
      all.forEach(function (s) { if (s.status === STATUS.HOLD) hold += 1; var c = chips[s.id]; if (c) { c.textContent = s.status; c.setAttribute('data-status', s.status); c.parentNode.parentNode.setAttribute('data-mk-status', s.status); } });
      count.textContent = hold + ' of ' + all.length + ' holding'; count.setAttribute('data-holding', String(hold));
    }
    function go() {
      var all = statuses(o.topic);
      var t = all.filter(function (s) { return s.status === STATUS.WORK; })[0] || all.filter(function (s) { return s.status === STATUS.NEW; })[0] || all[0];
      if (t) open({ topic: o.topic, mk: t.id, from: 'topic', onClose: paint, line: t.status === STATUS.HOLD ? 'All of them are holding. Run this one again.' : null });
    }
    var b = el('button', 'aui-btn', 'Fix my gaps'); b.type = 'button'; b.setAttribute('data-act', 'fix-gaps'); b.addEventListener('click', go);
    if (o.actions) {
      Array.prototype.forEach.call(o.actions.querySelectorAll('.aui-btn'), function (x) { x.classList.add('aui-btn--quiet'); });
      o.actions.insertBefore(b, o.actions.firstChild);
    }
    paint();
    return { paint: paint, open: go };
  };
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
