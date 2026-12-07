/* ace-clips.js : the shared class-clip library (2026-11-24). One file for Ace Labs and Ace of Realms.

   A clip is Thomas teaching one trap or concept for 30 to 90 seconds, cut from the student-free crash
   course edits. The list lives in /data/clips/clips.json; this file only reads it. Video is hosted on
   Cloudflare Stream as private, signed playback: the page never holds a video id, it asks
   /api/clip-token for a short-lived player address and the server decides.

     AceClips.use(manifest)              set the list (node, tests, or a page that already has it)
     AceClips.load([url])                fetch /data/clips/clips.json once -> Promise<manifest>
     AceClips.getClipsForTopic(topic, [opts])
                                         clips for a canonical subtopic (gc_buffers), a parent topic
                                         (gc_acids_bases) or an Ace Labs topic key (buffers). Free clip
                                         first. Only live clips unless opts.all (coach preview, tests).
                                         opts.section ('bio' | 'gchem' | 'qr' ...) narrows a bare
                                         Ace Labs key that two sections share.
     AceClips.isUnlocked(clip, user)     true for a free clip, for coaches, for anyone whose session
                                         opens the full pass (coaching students, pass holders, crash
                                         course buyers: the ace-session "full" flag), and for a replay
                                         buyer of that clip's course. user = the /ace-session answer
                                         plus optional replays: ['bio'] or [{ course, until }].
     AceClips.forMiss(miss, [opts])      the clip to offer after a miss tagged as a content gap
                                         (reason 'know', "Didn't know it"), or null.
     AceClips.hintAfterMisses(count, topic, [opts])
                                         Ace of Realms: the clip to play as a hint once a topic has
                                         2 misses (opts.threshold), or null.
     AceClips.mount(host, clip, user, [opts])
                                         the player stub: locked card, "on its way" note, or a
                                         "Watch Thomas explain" button that fetches a signed address
                                         and swaps in the Stream player. Resolves to the state shown.
     AceClips.validate(manifest)         problems with a manifest, [] when clean (tests use it).

   No dependencies. Runs in the browser and in node (tests/clips/ace-clips.test.js). */
(function (root) {
  'use strict';

  var MANIFEST_URL = '/data/clips/clips.json';
  var TOKEN_URL = '/api/clip-token';
  var LOCKED_LABEL = 'Get the full class replay';
  var WATCH_LABEL = 'Watch Thomas explain';
  var REPLAY_URL = 'https://acethedat.com/crash-course/';
  var STATUSES = ['proposed', 'approved', 'rendered', 'uploaded', 'live', 'retired'];
  var COACH_ROLES = ['master', 'coach'];
  var MIN_S = 30, MAX_S = 90;
  /* Ace Labs section ids and the clip course each one reads (OChem, PAT and RC have no clips yet). */
  var SECTION_COURSE = { bio: 'bio', gchem: 'gchem', gc: 'gchem', qr: 'qr', ochem: 'ochem', oc: 'ochem', pat: 'pat', rc: 'rc' };

  var state = { manifest: null, loading: null };

  function list(m) { m = m || state.manifest; return m && Array.isArray(m.clips) ? m.clips : []; }
  function use(manifest) { state.manifest = manifest || null; return state.manifest; }

  function load(url) {
    if (state.manifest) return Promise.resolve(state.manifest);
    if (state.loading) return state.loading;
    var f = root.fetch ? root.fetch.bind(root) : null;
    if (!f) return Promise.reject(new Error('AceClips.load needs fetch'));
    state.loading = f(url || MANIFEST_URL, { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('clips manifest ' + r.status); return r.json(); })
      .then(use)
      .catch(function (e) { state.loading = null; throw e; });
    return state.loading;
  }

  function nowMs(opts) { return opts && typeof opts.now === 'number' ? opts.now : Date.now(); }
  function primary(clip) { return clip && clip.subtopics && clip.subtopics[0] || null; }

  function matches(clip, topic, section) {
    if (!clip || !topic) return false;
    var t = String(topic);
    if ((clip.subtopics || []).indexOf(t) >= 0) return true;
    if (clip.topic === t) return true;
    if ((clip.labsTopics || []).indexOf(t) >= 0) return !section || SECTION_COURSE[section] === clip.course;
    return false;
  }
  function playable(clip) { return clip.status === 'live' && typeof clip.streamUid === 'string' && clip.streamUid.length > 0; }

  function getClipsForTopic(topic, opts) {
    opts = opts || {};
    var out = list(opts.manifest).filter(function (c) {
      if (c.status === 'retired') return false;
      if (!opts.all && !playable(c)) return false;
      return matches(c, topic, opts.section);
    });
    // The free clip of the asked subtopic first, then clips whose primary subtopic is the one asked,
    // then the rest, each group in manifest order.
    function rank(c) { return (c.free && primary(c) === topic ? 0 : 2) + (primary(c) === topic ? 0 : 1); }
    return out.map(function (c, i) { return { c: c, i: i }; })
      .sort(function (a, b) { return rank(a.c) - rank(b.c) || a.i - b.i; })
      .map(function (x) { return x.c; });
  }

  function replayOwned(user, course, opts) {
    var r = user && user.replays;
    if (!Array.isArray(r)) return false;
    var t = nowMs(opts);
    return r.some(function (x) {
      if (typeof x === 'string') return x === course;
      return x && x.course === course && (!x.until || x.until > t);
    });
  }

  function isUnlocked(clip, user, opts) {
    if (!clip) return false;
    if (clip.free === true) return true;
    if (!user || user.signedIn === false) return false;
    if (COACH_ROLES.indexOf(user.role) >= 0) return true;
    if (user.full === true) return true;                       // the server's own pass decision
    if (Array.isArray(user.ent) && user.ent.indexOf('all') >= 0) {   // a raw session payload (same rule as effectiveEnt)
      var until = typeof user.until === 'number' ? user.until : 0;   // ms, 0 = no end (ace-accounts)
      if (!until || until > nowMs(opts)) return true;
    }
    return replayOwned(user, clip.course, opts);
  }

  /* Ace Labs: after a miss tagged "Didn't know it" (the content gap), offer the matching clip. */
  function forMiss(miss, opts) {
    opts = opts || {};
    if (!miss || miss.reason !== 'know') return null;
    var keys = [miss.canon, miss.skill, miss.topic].filter(Boolean);
    for (var i = 0; i < keys.length; i++) {
      var hit = getClipsForTopic(keys[i], { manifest: opts.manifest, all: opts.all, section: miss.section });
      if (hit.length) return hit[0];
    }
    return null;
  }

  /* Ace of Realms: after `threshold` misses on one topic, one clip plays as a hint. A clip already
     shown for this topic in this run (opts.shown) is not repeated; the next one is offered instead. */
  function hintAfterMisses(count, topic, opts) {
    opts = opts || {};
    var threshold = opts.threshold || 2;
    if (!(count >= threshold)) return null;
    var shown = opts.shown || [];
    var pool = getClipsForTopic(topic, { manifest: opts.manifest, all: opts.all, section: opts.section })
      .filter(function (c) { return shown.indexOf(c.id) < 0; });
    if (!pool.length) return null;
    if (opts.user) {
      var open = pool.filter(function (c) { return isUnlocked(c, opts.user, opts); });
      if (open.length) return open[0];
    }
    return pool[0];
  }

  /* ---------------- the player stub ---------------- */
  function el(doc, tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function lockedCard(doc, clip, opts) {
    var box = el(doc, 'div', 'acl-clip acl-clip--locked'); box.setAttribute('data-clip', clip.id); box.setAttribute('data-state', 'locked');
    box.appendChild(el(doc, 'p', 'acl-clip__title', clip.title));
    if (clip.hook) box.appendChild(el(doc, 'p', 'acl-clip__hook', clip.hook));
    var a = el(doc, 'a', 'acl-clip__cta', (state.manifest && state.manifest.lockedLabel) || LOCKED_LABEL);
    a.href = (opts && opts.replayUrl) || REPLAY_URL; a.setAttribute('data-act', 'replay');
    box.appendChild(a);
    return box;
  }

  function mount(host, clip, user, opts) {
    opts = opts || {};
    var doc = opts.document || host.ownerDocument || root.document;
    host.textContent = '';
    if (!clip) return Promise.resolve('none');
    if (!isUnlocked(clip, user, opts)) { host.appendChild(lockedCard(doc, clip, opts)); return Promise.resolve('locked'); }
    if (!playable(clip)) {
      var soon = el(doc, 'div', 'acl-clip acl-clip--soon'); soon.setAttribute('data-clip', clip.id); soon.setAttribute('data-state', 'soon');
      soon.appendChild(el(doc, 'p', 'acl-clip__title', clip.title));
      soon.appendChild(el(doc, 'p', 'acl-clip__hook', 'This clip is on its way.'));
      host.appendChild(soon); return Promise.resolve('soon');
    }
    var box = el(doc, 'div', 'acl-clip'); box.setAttribute('data-clip', clip.id); box.setAttribute('data-state', 'ready');
    box.appendChild(el(doc, 'p', 'acl-clip__title', clip.title));
    var btn = el(doc, 'button', 'acl-clip__play', opts.label || WATCH_LABEL); btn.type = 'button'; btn.setAttribute('data-act', 'watch');
    var msg = el(doc, 'p', 'acl-clip__msg'); msg.hidden = true; msg.setAttribute('aria-live', 'polite');
    box.appendChild(btn); box.appendChild(msg); host.appendChild(box);

    function play() {
      var f = opts.fetch || (root.fetch && root.fetch.bind(root));
      btn.disabled = true;
      var headers = { 'content-type': 'application/json' };
      if (opts.sessionToken) headers['x-ace-session'] = opts.sessionToken;
      return f(opts.tokenUrl || TOKEN_URL, { method: 'POST', credentials: 'include', headers: headers, body: JSON.stringify({ id: clip.id }) })
        .then(function (r) {
          if (r.status === 401 || r.status === 403) { host.textContent = ''; host.appendChild(lockedCard(doc, clip, opts)); return 'locked'; }
          if (!r.ok) throw new Error('token ' + r.status);
          return r.json().then(function (j) {
            if (!j || typeof j.src !== 'string' || !/^https:\/\/[a-z0-9.-]+\.cloudflarestream\.com\//i.test(j.src)) throw new Error('bad token answer');
            var frame = el(doc, 'iframe', 'acl-clip__frame');
            frame.src = j.src; frame.title = clip.title; frame.setAttribute('allow', 'accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture');
            frame.setAttribute('allowfullscreen', ''); frame.setAttribute('loading', 'lazy');
            box.replaceChild(frame, btn); box.setAttribute('data-state', 'playing');
            if (opts.onPlay) { try { opts.onPlay(clip); } catch (e) { /* the page decides */ } }
            return 'playing';
          });
        })
        .catch(function () { btn.disabled = false; msg.textContent = 'The clip did not load. Try again in a moment.'; msg.hidden = false; return 'error'; });
    }
    btn.addEventListener('click', function () { play(); });
    box.play = play;            // tests and autoplay-as-hint (Realms) call this directly
    if (opts.autoplay) return play();
    return Promise.resolve('ready');
  }

  /* ---------------- manifest checks ---------------- */
  function secs(hms) {
    if (typeof hms !== 'string') return null;
    var m = /^(\d+):(\d\d):(\d\d(?:\.\d+)?)$/.exec(hms); if (!m) return NaN;
    return (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]);
  }
  function validate(manifest, opts) {
    opts = opts || {};
    var p = [], ids = {}, freeBy = {}, clips = list(manifest), known = opts.subtopics || null;
    if (!clips.length) p.push('no clips');
    clips.forEach(function (c) {
      var at = c && c.id ? c.id : '(no id)';
      if (!c || !/^[a-z0-9]+(-[a-z0-9]+)+$/.test(c.id || '')) p.push(at + ': id must be kebab-case');
      if (ids[c.id]) p.push(at + ': duplicate id'); ids[c.id] = 1;
      ['course', 'title', 'hook', 'topic'].forEach(function (k) { if (!c[k] || typeof c[k] !== 'string') p.push(at + ': missing ' + k); });
      if (!Array.isArray(c.subtopics) || !c.subtopics.length) p.push(at + ': needs at least one subtopic');
      else if (known) c.subtopics.forEach(function (s) { if (!known[s]) p.push(at + ': unknown subtopic ' + s); });
      if (typeof c.free !== 'boolean') p.push(at + ': free must be true or false');
      if (STATUSES.indexOf(c.status) < 0) p.push(at + ': unknown status ' + c.status);
      if (c.status === 'live' ? !c.streamUid : c.streamUid !== null && c.status !== 'uploaded') p.push(at + ': streamUid only once uploaded or live');
      if (!(c.seconds >= MIN_S && c.seconds <= MAX_S)) p.push(at + ': ' + c.seconds + ' s is outside 30 to 90 s');
      if (c.timeline === 'edited-replay') {
        var a = secs(c.editIn), b = secs(c.editOut);
        if (!(b > a)) p.push(at + ': editOut must come after editIn');
        else if (Math.abs((b - a) - c.seconds) > 0.6) p.push(at + ': seconds does not match editIn to editOut');
      } else if (c.status !== 'proposed') p.push(at + ': only a proposed clip may lack an edited-replay time');
      var texts = [c.title, c.hook].join(' ');
      if (/[—–!]/.test(texts)) p.push(at + ': no em dashes, en dashes or exclamation marks in copy');
      if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(texts)) p.push(at + ': no emoji in copy');
      if (c.free === true && Array.isArray(c.subtopics)) { var k = c.subtopics[0]; freeBy[k] = (freeBy[k] || 0) + 1; }
    });
    var primaries = {};
    clips.forEach(function (c) { if (c.subtopics && c.subtopics[0]) primaries[c.subtopics[0]] = 1; });
    Object.keys(primaries).forEach(function (s) { if ((freeBy[s] || 0) !== 1) p.push(s + ': needs exactly one free clip, has ' + (freeBy[s] || 0)); });
    return p;
  }

  var api = {
    version: '1', MANIFEST_URL: MANIFEST_URL, TOKEN_URL: TOKEN_URL, LOCKED_LABEL: LOCKED_LABEL, WATCH_LABEL: WATCH_LABEL,
    use: use, load: load, list: function () { return list(); },
    getClipsForTopic: getClipsForTopic, isUnlocked: isUnlocked, forMiss: forMiss, hintAfterMisses: hintAfterMisses,
    mount: mount, validate: validate, _secs: secs
  };
  root.AceClips = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
