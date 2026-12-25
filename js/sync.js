/* The sync ENGINE. Local-first: every change is marked with the time it happened and queued; when there is a network the queue is
   sent, and the changes of the other phones are pulled (the newest edit of a record wins).
   It owns the queue (dirty / mt / cursor in S.sync), the schedule and the loop. It knows nothing of the records' shape
   (data/records.js) or of the backend's protocol (GATEWAY: data/gateway_sheet.js, or data/gateway_supabase.js when CONFIG.backend says so;
   GATEWAY.exchange / call / opBody / bgBody). */
(function (root) {
  'use strict';
  let C = null, timer = 0, running = false, lastRun = 0, current = null, manualAsk = false;
  // Supabase builds only: the quiet poll slows down while nothing happens (the platform counts every call against a monthly quota, a refused one too).
  // idle = how many quiet polls in a row (the 15 s tick below counts them; anything a person or a push does sets it back to 0), fails = failed rounds in a row
  // that had something to send. The sheet keeps its old rhythm.
  const POLL_BASE = 60000, POLL_CAP = 300000, RETRY_CAP = 300000;
  const pollGap = (idle, base, cap) => Math.min(cap, base * Math.pow(2, Math.max(0, Math.floor(Number(idle)) || 0)));
  const slow = () => !!(root.CONFIG && root.CONFIG.backend === 'supabase');
  let idle = 0, fails = 0;
  const S = () => C.getS();
  const st = () => S().sync;
  const { get, set, eachKey, DAY_KEYS, PLAN } = root.RECORDS;   // data/records.js (loaded before this file)
  // force: keep the time for an audit record too (a rewritten audit must not be undone by an older copy)
  function mark(k, t, force) {
    if (!C) return; const y = st(); if (!y) return; t = t || Date.now(); idle = 0;
    y.dirty[k] = t; if (force || k[0] !== 'a' || k[1] !== '|') y.mt[k] = t;
    schedule(1500);   // a change goes out right away (a few changes in a row go together)
  }
  // first link (or the sheet was emptied): send everything on this phone
  function seedAll() {
    const y = st(), now = Date.now();
    // the edit time of a record that was never sent = the time written on it (so an old record doesn't beat a newer one from another phone)
    eachKey((k, rt) => { const v = y.mt[k] || Number(rt) || now; if (!y.dirty[k]) y.dirty[k] = v; if (!(k[0] === 'a' && k[1] === '|') && !y.mt[k]) y.mt[k] = v; });
    y.seeded = true;
  }

  // the backend's name in the "not linked" text: a Supabase app has no sheet (tests/backend_wording.test.js)
  const unlinked = () => (root.CONFIG && root.CONFIG.backend === 'supabase') ? 'مش متربط بالسيرفر' : 'مش متربط بالشيت';
  const url = () => ((st() && st().url) || (root.CONFIG && root.CONFIG.syncUrl) || '').trim();
  // which backend an address belongs to: 'sheet' (an Apps Script web app), 'supabase' (the `api` function of a project of THIS build:
  // anybody can deploy a function at some ref, so the ref has to be in CONFIG.refs) or '' (neither). ci/web/boot.js keeps its own copy of this rule
  // (it runs before any of these files); tests/urls.test.js fails when the two differ.
  const SHEET_URL = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
  const SUPABASE_URL = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/functions\/v1\/api(\?forceFunctionRegion=[a-z0-9-]+)?$/;
  function urlKind(u) {
    u = typeof u === 'string' ? u : '';
    if (SHEET_URL.test(u)) return 'sheet';
    const m = SUPABASE_URL.exec(u), refs = root.CONFIG && root.CONFIG.refs;
    return m && Array.isArray(refs) && refs.includes(m[1]) ? 'supabase' : '';
  }
  // the most one request carries: about 2 MB. The Supabase platform documents no limit for a request body and reports failures above ~4 MiB (a stall,
  // not an error), so the phone keeps well under it (the backend itself takes more). Bytes of UTF-8 as sent (an Arabic letter is 2 of them), counted
  // by hand: the engine runs where there is no TextEncoder as well.
  const REQ_BYTES = 1900000;
  function bytes(s) { let n = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xD800 && c < 0xDC00 ? (i++, 4) : 3; } return n; }
  // the changes of one request: the oldest `max` of the queue, cut where `cap` bytes run out. Only ever a prefix (a big record never lets a newer one
  // pass it), and always at least one (a record over the cap goes alone: the queue cannot stall). What is cut off stays dirty for the next round.
  function batch(max, cap) {
    const y = st(), keys = Object.keys(y.dirty).sort((a, b) => y.dirty[a] - y.dirty[b]).slice(0, max), changes = []; let n = 0;
    for (const k of keys) {
      const c = { k, t: y.dirty[k], u: S().me || '', d: C.meta(k, get(k)) }, b = bytes(JSON.stringify(c)) + 1;
      if (changes.length && n + b > cap) break;
      changes.push(c); n += b;
    }
    return changes;
  }
  // who the phone is: its own card (from the sheet, after the password). The shared key of the old versions is gone from the sheet, so it is not sent any more.
  const auth = y => y.tok ? { tok: y.tok } : null;
  function schedule(ms) { if (!url()) return; clearTimeout(timer); timer = setTimeout(() => go(false), ms); }   // (go, not run: a timer, a retry above all, is not the person; whatever really is activity sets idle back to 0 itself)
  const post = (body, raw) => root.GATEWAY.call(url(), body, raw);   // any request to the backend (errors: .net = try again later, .auth = log in)

  // a second call while sending just waits for the one in progress. run is what the app calls (a person, a push, a round after a write): it ends the
  // quiet spell. go is the same without that, for the timers (the quiet poll of init(), the retry after a failed round)
  function go(manual) {
    if (running) { if (manual) manualAsk = true; return current; }
    current = doRun(manual); return current;
  }
  function run(manual) { idle = 0; return go(manual); }
  // the sheet link changed. A copy of the old sheet (CONFIG.syncMove: the old links, the rows its log had and the time of the copy):
  // keep reading from where the copy starts, and send again what changed after the copy (it may have gone to the old sheet only).
  // Any other new sheet: read it from the start and send everything on this phone.
  function moved() {
    const y = st(), m = root.CONFIG && root.CONFIG.syncMove, from = (m && m.from) || [];
    if (y.url && from.includes(y.url)) y.url = '';   // the link saved on this phone was the old sheet
    const u = url(); if (!u || y.at === u) return;
    if (m && from.length && u === String(root.CONFIG.syncUrl || '').trim() && y.seeded && (!y.at || from.includes(y.at))) {
      y.cursor = Math.min(y.cursor, Number(m.rows) || 0);
      eachKey((k, rt) => { const v = y.mt[k] || Number(rt) || 0; if (v >= m.t && !y.dirty[k]) y.dirty[k] = v; });
    } else if (y.at) { y.cursor = 0; y.seeded = false; y.tok = ''; y.gen = 0; }
    y.at = u;
  }
  async function doRun(manual) {
    const y = st(); if (y) moved(); if (!y || !url()) return { ok: false, err: unlinked() };
    // the app is in the background on Android: the phone's own background job sends the changes (when there is a network)
    if (!manual && typeof document !== 'undefined' && document.hidden && C.bgOn && C.bgOn()) return { ok: false, err: '' };
    running = true; lastRun = Date.now(); clearTimeout(timer);
    let got = 0, sent = 0, cfgChanged = false, usersChanged = false, repChanged = false;
    try {
      if (C.before) await C.before();   // what the background job already sent is not sent again
      if (!y.seeded) seedAll();
      for (let loop = 0; loop < 40; loop++) {
        const changes = batch(300, REQ_BYTES);
        if (!auth(y)) throw Object.assign(new Error('محتاج تكتب الباسورد مرة'), { auth: 'login' });
        const res = await root.GATEWAY.exchange(url(), { session: { tok: y.tok, dev: y.dev }, app: C.version, user: S().me || '', cursor: y.cursor, changes, push: y.push });   // push: where Firebase sends this phone's notifications
        y.auth = '';
        if (res.renew) y.tok = res.renew;   // the card renews itself every 30 days
        if (res.admin) y.adm = { devs: res.admin.devs, locked: res.admin.locked, t: Date.now() };
        const regen = !!(res.epoch && y.gen && res.epoch !== y.gen); if (res.epoch) y.gen = res.epoch;
        for (const c of changes) if (y.dirty[c.k] === c.t) delete y.dirty[c.k];
        sent += changes.length;
        if (regen) { y.cursor = 0; continue; }   // the sheet cleaned its log: read it again from the start (nothing to send again)
        if (res.reset) { y.cursor = 0; seedAll(); continue; }
        for (const c of res.changes || []) {
          if (c.dev === y.dev) continue;
          const lt = y.mt[c.k] || 0, pend = y.dirty[c.k];
          if (pend && pend > c.t) continue;
          if (c.t >= lt || (c.k.startsWith('a|') && !lt)) {
            set(c.k, c.d); got++;
            if (!c.k.startsWith('a|')) y.mt[c.k] = c.t;
            if (pend && pend <= c.t) delete y.dirty[c.k];
            if (c.k.startsWith('cw|') || c.k.startsWith('nw|') || c.k === 'cs' || c.k === 'ir') cfgChanged = true;   // (ir: the intermittent wells are hidden)
            if (/^u[xcrq]?\|/.test(c.k)) usersChanged = true;
            if (c.k.startsWith('rp|')) repChanged = true;
          }
        }
        y.cursor = res.cursor;
        if (!res.more && !Object.keys(y.dirty).length) break;
      }
      y.last = Date.now(); y.err = ''; y.net = false; prune();
      return { ok: true, got, sent };
    } catch (e) { y.err = e.message || String(e); y.net = !!e.net; if (e.auth) { y.auth = e.auth; if (e.auth === 'login' && !e.keep) y.tok = ''; } return { ok: false, err: y.err, auth: e.auth || '' }; }   // keep: the sheet only asks for the password, the card is still good (it is shown with it)
    finally {
      running = false; const m = manual || manualAsk; manualAsk = false; C.save(); C.onDone({ got, sent, cfgChanged, usersChanged, repChanged, manual: m });
      // still something to send: try again soon (no network: every 10 seconds, so it goes as soon as the network is back)
      // (Supabase: from the third failed round in a row the wait doubles, up to 5 minutes; the `online` event still tries at once when the network is back)
      fails = y.err && Object.keys(y.dirty).length ? fails + 1 : 0;
      const wait = y.net ? 10000 : 30000;
      if (Object.keys(y.dirty).length && !y.auth) schedule(!y.err ? 1500 : slow() ? Math.min(RETRY_CAP, wait * Math.pow(2, Math.max(0, fails - 2))) : wait);
    }
  }
  // forget modification times of old days (only recent days can still be edited)
  function prune() {
    const y = st(), cut = C.cutDay(); if (!cut) return;
    for (const k in y.mt) { const p = k.split('|'); if ((DAY_KEYS[p[0]] || p[0] === 'ps' || p[0] === 'pj' || p[0] === 'rp' || p[0] === 'en' || p[0] === 'as' || p[0] === 'hf' || PLAN[p[0]]) && p[1] < cut && !y.dirty[k]) delete y.mt[k]; }
  }
  function status() { const y = st() || {}; return { linked: !!url(), pending: Object.keys(y.dirty || {}).length, last: y.last || 0, err: y.err || '', net: !!y.net, running, auth: y.auth || (url() && !auth(y) ? 'login' : ''), card: !!y.tok }; }
  // log in, new account, activation, forgotten password: asked of the sheet (no card needed). Throws only when there is no network.
  async function authOp(op, o) {
    const y = st(); if (!y || !url()) throw Object.assign(new Error(unlinked()), { net: true });
    let j;
    try { j = await post(root.GATEWAY.opBody(op, o, { tok: y.tok, dev: y.dev }, C.version), true); }   // the card it holds now: only a phone that shows it may add a person to the ones on it
    catch (e) { if (e.net) throw e; j = { ok: false, err: String(e.message || e) }; }
    if (j.ok && j.tok) { y.tok = j.tok; y.auth = ''; y.err = ''; if (!y.seeded) seedAll(); C.save(); schedule(300); }
    return j;
  }
  const admInfo = () => (st() && st().adm) || null;
  // asked of the sheet with this phone's card, outside the queue (the app's update). cardReq: the request (the phone's own download)
  function cardReq(op, o) { const y = st(); if (!y || !url() || !y.tok || y.auth) return null; return { url: url(), body: JSON.stringify(root.GATEWAY.opBody(op, o, { tok: y.tok, dev: y.dev }, C.version)) }; }
  async function cardOp(op, o) {
    const q = cardReq(op, o); if (!q) return { ok: false, err: 'login' };
    try { return await post(JSON.parse(q.body), true); } catch (e) { if (e.net) throw e; return { ok: false, err: String(e.message || e) }; }
  }

  function init(ctx) {
    C = ctx; root.RECORDS.init(ctx); const s = S();
    s.sync = Object.assign({ url: '', dev: '', cursor: 0, last: 0, dirty: {}, mt: {}, seeded: false, err: '', tok: '', gen: 0, auth: '' }, s.sync || {});
    if (!s.sync.dev) s.sync.dev = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const W = root.CONFIG || {}; if (W.syncTok && W.syncDev && !s.sync.tok) { s.sync.tok = W.syncTok; s.sync.dev = W.syncDev; }   // the web version logged in before the app started
    moved();
    // the app open: what the other phones sent comes every minute at first (Google counts the sheet's reads a day, so not faster). On a Supabase build
    // the poll then slows down while nothing is touched (about 1, 2, 4, then 5 minutes: every call counts against the project's monthly quota) and goes back
    // to every minute at the next touch, write, push or return to the app. It is checked on a 15 s grid, so the real gaps are a little longer.
    setInterval(() => {
      if (document.hidden) return;
      const ago = Date.now() - lastRun;   // (negative: the clock was set back since the last round. A Supabase build then polls at once instead of waiting for the clock to catch up)
      if (slow() ? ago >= 0 && ago <= pollGap(idle, POLL_BASE, POLL_CAP) : ago <= 60000) return;
      if (slow() && !(C.hold && C.hold())) idle++;   // (hold: an account waiting for the admin's activation does not slow down)
      go(false);
    }, 15000);
    window.addEventListener('online', () => { idle = 0; schedule(300); });
    // back in the app: sooner than the poll, but not once per switch. With nothing waiting to go out, a Supabase build waits until 30 s have passed since the last round
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { idle = 0; const ago = Date.now() - lastRun; schedule(slow() && ago >= 0 && !Object.keys((st() || {}).dirty || {}).length ? Math.max(1500, 30000 - ago) : 1500); } });
    schedule(2000);
  }
  function setUrl(u) { st().url = (u || '').trim(); st().seeded = false; st().cursor = 0; st().at = url(); st().tok = ''; st().gen = 0; C.save(); schedule(500); }
  function each(fn) { const ks = []; eachKey(k => ks.push(k)); for (const k of ks) fn(k); }
  // for the phone's background job: the request the app would send now (the oldest changes first, at most `max` of them and REQ_BYTES; `keys` is
  // exactly what the body holds, so sentBy() clears only that: the rest goes with the app's next round)
  function outbox(max) {
    const y = st(); if (!y || !url() || !y.seeded) return null;
    const changes = batch(max || 1000, REQ_BYTES), sent = {}; if (!changes.length) return null;
    for (const c of changes) sent[c.k] = c.t;
    if (!auth(y) || y.auth) return null;
    return { url: url(), body: JSON.stringify(root.GATEWAY.bgBody({ session: { tok: y.tok, dev: y.dev }, app: C.version, user: S().me || '', cursor: y.cursor, changes })), keys: sent };
  }
  // the background job sent these: they are not waiting any more (unless they changed again since)
  function sentBy(keys) { const y = st(); let n = 0; if (!y) return 0; for (const k in keys || {}) if (y.dirty[k] === keys[k]) { delete y.dirty[k]; n++; } if (n) { y.last = Date.now(); y.err = ''; y.net = false; } return n; }
  /* the network is cut: the records go from phone to phone in a file (domain/handfile.js says which, js/handover.js is the screen).
     offer: the records the caller wants, as the queue knows them: { k, t: when it was edited, q: 1 while it waits to be sent, d (null: it was deleted) }. */
  function offer(want) {
    const y = st(), out = [], seen = new Set(), add = (k, rt) => { const d = get(k), c = { k, t: y.mt[k] || Number(rt) || 0, q: y.dirty[k] ? 1 : 0, d }; seen.add(k); if (want(c)) out.push(c); };
    eachKey((k, rt) => { if (k[0] !== 'a' || k[1] !== '|') add(k, rt); });
    for (const k in y.mt) if (!seen.has(k) && get(k) === null) add(k);   // (deleted here: a record of its own, or the other phone would keep it)
    return out;
  }
  /* takeIn: records from such a file, by the rule of the sync itself: the newest edit of a record wins, an equal one is the same edit. What the other phone had not
     sent yet waits here too, with its own time: whichever phone meets a network first delivers it, and the second time it is the same record again.
     join(k, newer, older) -> one record of two edits that never met, or null (the caller's rule; { t, d, own: it is this phone's }). Such a record is new to everybody: its time
     is a moment after the newer one, so it takes the place of both and an edit made after them still beats it.
     dry: only say what would happen. -> { put: [k...], same, older: [k...], joined: [k...] } */
  function takeIn(list, join, dry) {
    const y = st(), r = { put: [], same: 0, older: [], joined: [] };
    for (const c of list) {
      const mine = get(c.k), lt = y.mt[c.k] || (mine && Number(mine.t || mine.ts)) || 0;
      if (c.t === lt) { r.same++; continue; }
      const newer = c.t > lt, a = { t: c.t, d: c.d, cl: c.cl }, b = { t: lt, d: mine, own: true };
      const m = join && mine && c.d ? join(c.k, newer ? a : b, newer ? b : a) : null;
      if (m) r.joined.push(c.k); else if (!newer) { r.older.push(c.k); continue; }
      r.put.push(c.k); if (dry) continue;
      const t = m ? Math.max(c.t, lt) + 1 : c.t;
      set(c.k, m || c.d); y.mt[c.k] = t;
      if (m || c.q) y.dirty[c.k] = t; else delete y.dirty[c.k];
    }
    if (!dry && r.put.length) { idle = 0; C.save(); schedule(1500); }
    return r;
  }
  function forget(k) { const y = st(); if (y) { delete y.dirty[k]; delete y.mt[k]; } }
  // touch: the person is using the app (a tap, a key): the quiet spell ends, with no request of its own (the next poll comes at the base rate)
  root.SYNC = { init, mark, run, status, setUrl, url, urlKind, urlOk: u => urlKind(u) !== '', reqBytes: REQ_BYTES, each, forget, outbox, sentBy, offer, takeIn, schedule, authOp, admInfo, cardReq, cardOp, touch: () => { idle = 0; }, _get: get, _set: set, _pollGap: pollGap };   // (_get/_set: one record, for app.js's scrub of a removed person; _pollGap: for tests)
})(typeof self !== 'undefined' ? self : this);
