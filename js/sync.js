/* The sync ENGINE. Local-first: every change is marked with the time it happened and queued; when there is a network the queue is
   sent, and the changes of the other phones are pulled (the newest edit of a record wins; an edit that never met this phone's own is put together with it, C.join).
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
    if (y.mt[k] > t && !(k[0] === 'a' && k[1] === '|')) t = y.mt[k] + 1;   // (made on a version whose writer's clock was ahead: it is still the newer one)
    const b = y.base && y.base[k], here = b && b.m === (y.mt[k] || 0);
    from(k, y.dev); y.dirty[k] = t; if (force || k[0] !== 'a' || k[1] !== '|') y.mt[k] = t;
    if (b) { if (b.h || b.un || here) { b.m = t; b.un = 1; delete b.h; } else delete y.base[k]; }   // (changed with no hold before it: what was kept is not what it had)
    schedule(1500);   // a change goes out right away (a few changes in a row go together)
  }
  /* What this phone had before its own edits of a record, kept for a few days (S.sync.base[k]), so that an edit of another phone that never met them can be put together with them:
       { d: the record then, t: when that one was edited, m: this phone's last edit of it, un: 1 waiting to be sent, 2 sent and not seen back in the log yet }.
     The log says who met whom: a row of another phone that comes before this phone's own row was written without it (un), and so was one that comes after it with an older time.
     hold(k): called by the repository just before it changes a record (only the kinds the app's join knows have one). The version kept is the last one of somebody else: more edits of this phone on it are all its own. */
  const KEEP = 3 * 864e5;
  // S.sync.base, made the first time: what waits to be sent then was written before the phone had this code (x: nobody kept what was there before it)
  function bases(y) { if (!y.base) { y.base = {}; for (const k in y.dirty) if (C.joins(k)) y.base[k] = { d: null, t: 0, m: y.dirty[k], un: 1, x: 1 }; } return y.base; }
  const fixd = (k, d) => root.RECORDS.fix ? root.RECORDS.fix(k, d) : d;
  const before = (b, k) => b && b.m && !b.x ? { t: b.t, d: fixd(k, b.d), dev: b.dv } : null;
  // the device the record here came from (S.sync.dv), for a few days and for the kinds whose boxes are compared: a person with a phone and a computer is one name in the record, and two that may not have met
  function from(k, dev) { const y = st(); if (!C.shows || !C.shows(k)) return; y.dv = y.dv || {}; if (dev) y.dv[k] = dev; else delete y.dv[k]; }
  function hold(k) {
    if (!C || !C.join || !C.joins(k)) return; const y = st(); if (!y) return;
    const b = bases(y)[k], lt = y.mt[k] || 0; if (b && b.m && (b.un || (b.m === lt && !b.x))) return;
    const d = get(k); y.base[k] = { d, t: lt || (d && Number(d.t)) || 0, m: 0, h: 1 }; if (y.dv && y.dv[k]) y.base[k].dv = y.dv[k];
  }
  // did this phone write in this record in the last days?
  const own = k => { const y = st(), b = y && y.base && y.base[k]; return !!(b && b.m); };
  /* a change c of another phone and this phone's own edits of the same record -> false: nothing to put together, the newest wins as always; true: it was dealt with here */
  function meet(c, replay) {
    const y = st(), b = C.join && y.base && y.base[c.k], lt = y.mt[c.k] || 0; if (!b || !b.m || (replay && c.t <= lt && (!b.un || c.t <= b.t))) return false;   // (replay: a row newer than what is here was never seen)
    const here = b.m === lt, newer = c.t > lt; if (c.t === lt || c.t === b.t) return c.t === lt && !!b.un && !same(fixd(c.k, c.d), get(c.k));   // (the same time as this phone's own, which comes later in the log: its own stays)
    const sure = !!b.un || (!newer && here); if (!sure && !(newer && C.shows(c.k))) return false;
    const x = { t: c.t, d: fixd(c.k, root.RECORDS.strip(c.d)), u: c.u, dev: c.dev }, mine = { t: lt, d: get(c.k), u: S().me || '', mine: true, here, dev: y.dv && y.dv[c.k] }, r = C.join(c.k, newer ? x : mine, newer ? mine : x, { base: before(b, c.k), sure });
    if (r.t == null) return !newer;   // (the newer one lacks nothing: it stays, or it is taken as always)
    set(c.k, r.d); from(c.k, y.dev); y.mt[c.k] = b.m = r.t; y.dirty[c.k] = r.t; b.un = 1; return true;
  }
  const same = (x, z) => { const s = v => Array.isArray(v) ? v.map(s) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(f => f[0] !== '_').map(f => [f, s(v[f])])) : v; return JSON.stringify(s(x)) === JSON.stringify(s(z)); };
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
    let got = 0, sent = 0, cfgChanged = false, usersChanged = false, repChanged = false, replay = !y.cursor; const stops = [];   // (replay: the log is read from its start: what it says was known already)
    try {
      if (C.before) await C.before();   // what the background job already sent is not sent again
      if (C.join) bases(y);
      if (!y.seeded) seedAll();
      for (let loop = 0; loop < 40; loop++) {
        const changes = batch(300, REQ_BYTES);
        if (!auth(y)) throw Object.assign(new Error('محتاج تكتب الباسورد مرة'), { auth: 'login' });
        const ck = root.CLOCK, left = ck && ck.real();
        const res = await root.GATEWAY.exchange(url(), { session: { tok: y.tok, dev: y.dev }, app: C.version, user: S().me || '', cursor: y.cursor, changes, push: y.push });   // push: where Firebase sends this phone's notifications
        y.auth = '';
        if (res.renew) y.tok = res.renew;   // the card renews itself every 30 days
        if (res.admin) y.adm = { devs: res.admin.devs, locked: res.admin.locked, t: Date.now() };
        const regen = !!(res.epoch && y.gen && res.epoch !== y.gen); if (res.epoch) y.gen = res.epoch;
        for (const c of changes) if (y.dirty[c.k] === c.t) { delete y.dirty[c.k]; const b = y.base && y.base[c.k]; if (b && b.un) b.un = 2; }
        sent += changes.length;
        if (ck && res.now) { ck.learn(res.now, left, ck.real()); y.clk = ck.keep(); ahead(res.now + ck.SKEW); }
        if (regen || res.reset) replay = true;
        if (regen) { y.cursor = 0; continue; }   // the sheet cleaned its log: read it again from the start (nothing to send again)
        if (res.reset) { y.cursor = 0; seedAll(); continue; }
        const log = c => c.k.startsWith('a|'), rows = res.changes || [];   // (the change log's lines first: the join asks them who emptied a box)
        for (const c of C.join ? rows.filter(log).concat(rows.filter(c => !log(c))) : rows) {
          const b = y.base && y.base[c.k]; if (c.dev === y.dev) { if (b && b.un === 2 && c.t >= b.m) delete b.un; continue; }
          const lt = y.mt[c.k] || 0, pend = y.dirty[c.k], met = !!b && meet(c, replay);
          if (!met && pend && pend > c.t) continue;
          if (met ? y.mt[c.k] !== lt : c.t >= lt || (c.k.startsWith('a|') && !lt)) {
            if (!met) {
              set(c.k, c.d); from(c.k, c.dev); if (!c.k.startsWith('a|')) y.mt[c.k] = c.t;
              if (pend && pend <= c.t) { delete y.dirty[c.k]; if (b && b.un === 1) delete b.un; }
            }
            got++; if (C.join && c.k.startsWith('e|')) stops.push(c.k.slice(2));
            if (c.k.startsWith('cw|') || c.k.startsWith('nw|') || c.k === 'cs' || c.k === 'ir') cfgChanged = true;   // (ir: the intermittent wells are hidden)
            if (/^u[xcrq]?\|/.test(c.k)) usersChanged = true;
            if (c.k.startsWith('rp|')) repChanged = true;
          }
        }
        y.cursor = res.cursor; if (!res.more) replay = false;
        if (!res.more && !Object.keys(y.dirty).length) break;
      }
      y.last = Date.now(); y.err = ''; y.net = false; prune();
      return { ok: true, got, sent };
    } catch (e) { y.err = e.message || String(e); y.net = !!e.net; if (e.auth) { y.auth = e.auth; if (e.auth === 'login' && !e.keep) y.tok = ''; } return { ok: false, err: y.err, auth: e.auth || '' }; }   // keep: the sheet only asks for the password, the card is still good (it is shown with it)
    finally {
      running = false; const m = manual || manualAsk; manualAsk = false; C.save(); C.onDone(Object.assign({ got, sent, cfgChanged, usersChanged, repChanged, manual: m }, stops.length ? { stops } : {}));
      // still something to send: try again soon (no network: every 10 seconds, so it goes as soon as the network is back)
      // (Supabase: from the third failed round in a row the wait doubles, up to 5 minutes; the `online` event still tries at once when the network is back)
      fails = y.err && Object.keys(y.dirty).length ? fails + 1 : 0;
      const wait = y.net ? 10000 : 30000;
      if (Object.keys(y.dirty).length && !y.auth) schedule(!y.err ? 1500 : slow() ? Math.min(RETRY_CAP, wait * Math.pow(2, Math.max(0, fails - 2))) : wait);
    }
  }
  // a time further ahead than the server takes: it wrote the record down with the most it does (`top`), and so does this phone, or the others' corrections would look older here than they are
  function ahead(top) {
    const y = st(); for (const k in y.mt) if (y.mt[k] > top && !y.dirty[k]) { const b = y.base && y.base[k]; if (b) { if (b.m > top) b.m = top; if (b.t > top) b.t = top; } y.mt[k] = top; }
  }
  // forget modification times of old days (only recent days can still be edited)
  function prune() {
    const y = st(), cut = C.cutDay(); if (!cut) return;
    for (const k in y.mt) { const p = k.split('|'); if ((DAY_KEYS[p[0]] || p[0] === 'ps' || p[0] === 'pj' || p[0] === 'rp' || p[0] === 'en' || p[0] === 'as' || p[0] === 'hf' || PLAN[p[0]]) && p[1] < cut && !y.dirty[k]) delete y.mt[k]; }
    for (const k in y.dv || {}) if (!((y.mt[k] || 0) > Date.now() - KEEP)) delete y.dv[k];
    for (const k in y.base || {}) if (!y.dirty[k] && Math.max(y.base[k].m, y.base[k].t) < Date.now() - KEEP) delete y.base[k];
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
      if (root.CLOCK && root.CLOCK.look()) { s.sync.clk = root.CLOCK.keep(); C.save(); idle = 0; go(false); return; }   // (somebody set the phone's clock: ask the server again)
      const ago = Date.now() - lastRun;   // (negative: the clock was set back since the last round. A Supabase build then polls at once instead of waiting for the clock to catch up)
      if (slow() ? ago >= 0 && ago <= pollGap(idle, POLL_BASE, POLL_CAP) : ago <= 60000) return;
      if (slow() && !(C.hold && C.hold())) idle++;   // (hold: an account waiting for the admin's activation does not slow down)
      go(false);
    }, 15000);
    window.addEventListener('online', () => { idle = 0; schedule(300); });
    // back in the app: sooner than the poll, but not once per switch. With nothing waiting to go out, a Supabase build waits until 30 s have passed since the last round
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { idle = 0; if (root.CLOCK && root.CLOCK.look()) { s.sync.clk = root.CLOCK.keep(); C.save(); schedule(300); return; } const ago = Date.now() - lastRun; schedule(slow() && ago >= 0 && !Object.keys((st() || {}).dirty || {}).length ? Math.max(1500, 30000 - ago) : 1500); } });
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
  function sentBy(keys) { const y = st(); let n = 0; if (!y) return 0; for (const k in keys || {}) if (y.dirty[k] === keys[k]) { delete y.dirty[k]; n++; const b = y.base && y.base[k]; if (b && b.un) b.un = 2; } if (n) { y.last = Date.now(); y.err = ''; y.net = false; } return n; }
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
     join(k, newer, older, base) -> { d: one record of two edits that never met }, or null (the caller's rule; { t, d, own: it is this phone's, here: written last on this phone }; base: what this phone
     had before its own edits). Such a record is new to everybody: its time is a moment after the newer one, so it takes the place of both and an edit made after them still beats it.
     dry: only say what would happen. -> { put: [k...], same, older: [k...], joined: [k...] } */
  function takeIn(list, join, dry) {
    const y = st(), r = { put: [], same: 0, older: [], joined: [] }; if (C.join) bases(y);
    for (const c of list) {
      const mine = get(c.k), lt = y.mt[c.k] || (mine && Number(mine.t || mine.ts)) || 0, h = y.base && y.base[c.k];
      if (c.t === lt) { r.same++; continue; }
      const newer = c.t > lt, a = { t: c.t, d: fixd(c.k, c.d), cl: c.cl }, b = { t: lt, d: mine, own: true, here: !!h && h.m === lt };
      const m = join && (mine || lt) && (mine || c.d) && !(h && h.m && c.t === h.t) ? join(c.k, newer ? a : b, newer ? b : a, before(h, c.k)) : null;
      if (m) r.joined.push(c.k); else if (!newer) { r.older.push(c.k); continue; }
      r.put.push(c.k); if (dry) continue;
      const t = m ? Math.max(c.t, lt) + 1 : c.t;
      set(c.k, m ? m.d : c.d); from(c.k, m ? y.dev : ''); y.mt[c.k] = t;
      if (m || c.q) y.dirty[c.k] = t; else delete y.dirty[c.k];
      if (h && m) { h.m = t; h.un = 1; } else if (h && h.un === 1) delete h.un;
    }
    if (!dry && r.put.length) { idle = 0; C.save(); schedule(1500); }
    return r;
  }
  function forget(k) { const y = st(); if (y) { delete y.dirty[k]; delete y.mt[k]; if (y.base) delete y.base[k]; } }
  // touch: the person is using the app (a tap, a key): the quiet spell ends, with no request of its own (the next poll comes at the base rate)
  root.SYNC = { init, mark, hold, own, run, status, setUrl, url, urlKind, urlOk: u => urlKind(u) !== '', reqBytes: REQ_BYTES, each, forget, outbox, sentBy, offer, takeIn, schedule, authOp, admInfo, cardReq, cardOp, touch: () => { idle = 0; }, _get: get, _set: set, _pollGap: pollGap };   // (_get/_set: one record, for app.js's scrub of a removed person; _pollGap: for tests)
})(typeof self !== 'undefined' ? self : this);
