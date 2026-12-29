/* The quiet update of the screens, the page's side (docs/LIVE-UPDATE.md). The phone asks the server (function `live`) which copy of the screens it should run, lets
   the plugin LiveUpdate (ci/native) fetch and check it, and starts it when nobody is using the app. The technician presses nothing and is told nothing.
   The admin's card in the settings is here too: try the new copy on his own phone, send it to everybody, take it back.
   Nothing is stored here: which copy runs is the plugin's business, which copy everybody gets is the server's.
   Off (every call does nothing) on a sheet app, in the web version, and in an APK that has no update key. */
(function (root) {
  'use strict';
  const GAP = 30 * 60e3, RETRY = 10 * 60e3;      // one question in half an hour while the app is used; after a failure sooner
  const AWAY = 5 * 60e3, HIDDEN = 3000;          // when a waiting copy may start: the app is in the background and idle, or is opened after this long
  // the app was just opened: ask at once and start the new copy in this same opening, in its first minutes and only while he is on the first screen and has not touched it for a moment
  const OPENING = 3 * 60e3, QUIET = 5000, AGAIN = 60e3, POLL = 1000;
  let C = null, last = 0, gap = 0, busy = null, waiting = false, hidAt = 0, hidPlace = '', openAt = 0, touchAt = 0, poll = 0, info = null, infoErr = '', infoAt = 0, acting = false;
  const sb = () => !!(root.CONFIG && root.CONFIG.backend === 'supabase');
  // (Capacitor 6 makes a plugin's page side on demand; the same two ways as BgSync in app.js)
  function P() {
    if (!sb() || root.CONFIG.web) return null; const c = root.Capacitor; if (!c) return null;
    if (c.Plugins && c.Plugins.LiveUpdate) return c.Plugins.LiveUpdate;
    try { if (c.isPluginAvailable && c.isPluginAvailable('LiveUpdate') && c.registerPlugin) return P.p || (P.p = c.registerPlugin('LiveUpdate')); } catch (e) { }
    return null;
  }
  // a question to the function `live`, beside `api` on the same server, with this phone's card. Throws only when there is no network
  async function ask(op, o) {
    const q = root.SYNC.cardReq(op, o || {}); if (!q) return { ok: false, err: 'login' };
    if (root.SYNC.urlKind(q.url) !== 'supabase') return { ok: false, err: 'off' };
    try { return (await root.GATEWAY.call(q.url.replace(/\/functions\/v1\/api(?=\?|$)/, '/functions/v1/live'), JSON.parse(q.body), true)) || { ok: false, err: 'bad' }; }
    catch (e) { if (e.net) throw e; return { ok: false, err: 'bad' }; }   // (a server without the function yet: a 404)
  }

  // -> 'next' a copy waits to start, 'same' nothing to do, 'off', 'apk' (it needs a new APK), 'bad' (it failed on this phone before), or the reason it could not
  async function look(p) {
    const st = await p.state(); if (!st || !st.on) return 'off';
    waiting = !!st.next;
    const r = await ask('get', { native: st.native, run: st.run, ...(st.bad ? { bad: st.bad } : {}) });   // (bad: what did not open on this phone. The server does not remind it of that one)
    if (!r.ok) return r.err || 'bad';
    if (r.need) return 'apk';
    if (!r.id || !root.RULES.newerV(r.v, st.own || '0.0.0')) {   // everybody is on the APK's own screens (or this APK is newer than the update)
      if (st.run ? st.next !== '@app' : st.next) await p.drop();
      waiting = !!st.run; return st.run ? 'next' : 'same';
    }
    if (r.id === st.run) { if (st.next) { await p.use({ id: r.id }); waiting = false; } return 'same'; }
    if (r.id === st.next) return 'next';
    if (String(st.bad || '').split(',').includes(r.id)) { if (st.next) { await p.use({ id: st.run }); waiting = false; } return 'bad'; }
    if (!(await p.use({ id: r.id })).have) {
      const f = await ask('get', { native: st.native, run: st.run, take: r.id }); if (!f.ok || !f.link) return f.err || 'bad';
      const q = root.SYNC.cardReq('get', {}); if (!q) return 'login';
      await p.get({ m: f.m, s: f.s, link: f.link, api: q.url });
    }
    waiting = true; return 'next';
  }
  function check() {
    const p = P(); if (!p || !C) return Promise.resolve('off');
    if (busy) return busy;
    last = Date.now(); gap = RETRY;
    return busy = look(p).then(r => { if (r === 'next' || r === 'same' || r === 'off' || r === 'apk' || r === 'bad') gap = GAP; if (r === 'login') gap = 0; if (r === 'busy') gap = AGAIN; return r; },
      e => { if (e && e.net) gap = 0; return String(e && e.message || e); })   // (gap 0: nobody was asked. The next round with the server that works asks)
      .finally(() => { busy = null; soon(); });
  }
  // after every round with the server that worked
  function tick() { if (C && P() && !(root.document && root.document.hidden) && !(Date.now() - last >= 0 && Date.now() - last < gap)) check(); }

  // ---- starting the waiting copy: the page is loaded again from the new folder. Only when nothing is open, nothing is typed and everything is on the disk
  const typed = () => [...root.document.querySelectorAll('input,textarea')].some(e => !/^(checkbox|radio|button|submit|hidden|file)$/.test(e.type) && e.value !== e.defaultValue);
  const idle = () => !busy && !acting && C.idle() && !typed();
  async function start(quiet) {
    const p = P(); if (!p || !waiting) return false;
    await root.STORE.saveNow();
    if (quiet && !quiet()) return false;
    const r = await p.apply(); waiting = false; return !!(r && r.done);
  }
  // the app was opened, or taken up again: the copy that waits starts, else the server is asked at once. It holds nothing up: the first screen is already there
  function opened() {
    if (!P() || root.document.hidden) return;
    openAt = Date.now(); if (waiting) return soon();
    if (!(last && Date.now() >= last && Date.now() - last < AGAIN)) check();
  }
  // the notification of a new copy came in, or was pressed: ask now, whenever the last time was
  function told() { if (!busy) last = 0; opened(); }
  // may the waiting copy start now, in front of him?
  const calm = () => !root.document.hidden && Date.now() >= openAt && Date.now() - openAt < OPENING && C.home() && idle() && !root.SYNC.status().pending && !(Date.now() >= touchAt && Date.now() - touchAt < QUIET);
  // one copy starts like this once in the life of the page's window: whatever goes wrong with it, the screen does not load again and again (what is left is the next opening)
  const once = id => { try { const s = root.sessionStorage, k = 'live:' + id; if (s.getItem(k)) return false; s.setItem(k, '1'); return true; } catch (e) { return false; } };
  function soon() {
    clearTimeout(poll); if (!waiting || !openAt || !C || !P() || root.document.hidden || !(Date.now() >= openAt && Date.now() - openAt < OPENING)) return;
    const again = () => { poll = setTimeout(soon, POLL); };
    if (!calm()) return again();
    P().state().then(st => {
      if (!st || !st.next || String(st.why || '').startsWith(st.next + ' ')) { openAt = 0; return; }   // (it was slow to come up a moment ago: its second try is the next opening)
      return start(() => calm() && (once(st.next) || (openAt = 0))).then(done => { if (!done) again(); });
    }).catch(() => { });
  }
  function seen() {
    const D = root.document;
    if (D.hidden) {
      hidAt = Date.now(); hidPlace = C.place();
      // in the background: nobody sees it. Not while readings wait: the phone's own job is sending them just now (BgSync), and it must not be taken back
      setTimeout(() => { const q = () => D.hidden && C.home() && idle() && !root.SYNC.status().pending; if (waiting && q()) start(q).catch(() => { }); }, HIDDEN);
    } else if (waiting && hidAt && Date.now() - hidAt >= AWAY) {
      // opened again after a while: as if the app had been closed. (a tapped notification or a first touch moves the place: then not now)
      setTimeout(() => { const q = () => !D.hidden && C.place() === hidPlace && idle(); (waiting && q() ? start(q) : Promise.resolve(false)).then(done => { if (!done) opened(); }, opened); }, 400);
    } else if (!hidAt || Date.now() - hidAt >= AGAIN) opened();   // (!hidAt: the page itself was loaded in the background)
  }

  // ---- the admin's card (settings) ----
  const E = { login: 'أكّد الباسورد الأول', adm: 'للأدمن بس', busy: 'السيرفر مشغول. جرّب بعد شوية', none: 'مفيش نسخة جديدة على السيرفر', trial: 'لازم تشتغل على موبايلك الأول', nokey: 'لسه مفيش مفتاح للتحديث على السيرفر', bad: 'السيرفر لسه مش جاهز للتحديث ده', stopped: 'الموبايل ده متوقف من الأدمن', locked: 'حسابك مقفول' };
  const say = e => E[e] || 'مقدرش: ' + e;
  const ver = v => `<b dir="ltr">${C.esc(v)}</b>`, btn = (a, t, k) => `<button class="btn${k || ''}" data-act="live" data-v="${a}">${t}</button>`;
  function body() {
    const h = '<h3 style="margin:0 0 6px">التحديث من غير تثبيت</h3>';
    if (!info) return h + (infoErr ? `<p class="mute" style="margin:0 0 10px">${C.esc(infoErr)}</p>${btn('load', 'جرّب تاني')}` : '<p class="mute" style="margin:0">بيشوف آخر نسخة…</p>');
    const c = info.cand, on = c && info.trial === c.id;
    let t = `<p class="mute" style="margin:0 0 10px">عند الكل: ${info.all ? ver(info.all.v) : 'النسخة اللي متثبتة على الموبايل'}.</p>`, b = '';
    if (c && !on) { t += `<p style="margin:0 0 10px">نسخة ${ver(c.v)} جاهزة. مفيش حد خدها لسه.</p>`; b += btn('trial', 'جرّبها على موبايلي', ' pen'); }
    else if (c && !info.tried) { t += `<p style="margin:0 0 10px">نسخة ${ver(c.v)} رايحة لموبايلك. لسه مشتغلتش عليه.</p>`; b += btn('load', 'شوف تاني') + btn('stop', 'شيلها من موبايلي'); }
    else if (c) { t += `<p style="margin:0 0 10px">نسخة ${ver(c.v)} شغالة على موبايلك انت بس.</p>`; b += btn('all', 'ابعتها للكل', ' pen') + btn('stop', 'شيلها من موبايلي'); }
    if (info.all) b += btn('back', 'رجّع اللي قبلها');
    return h + t + (b ? `<div class="btns">${b}</div>` : '');
  }
  function draw() { const e = root.document.getElementById('livec'); if (e) e.innerHTML = body(); }
  async function load() {
    try { const r = await ask('adm', { act: 'info' }); if (r.ok) { info = r; infoErr = ''; } else { info = null; infoErr = say(r.err); } } catch (e) { info = null; infoErr = 'مفيش نت'; }
    infoAt = Date.now(); draw();
  }
  function card() {
    if (!C || !sb() || !C.admin()) return '';
    if (Date.now() - infoAt > 15000) { infoAt = Date.now(); setTimeout(load, 0); }
    return `<div class="card" id="livec">${body()}</div>`;
  }
  async function send(a, id) {
    if (acting) return; acting = true;
    try {
      const r = await ask('adm', { act: a, id, ...(a === 'all' && info && info.tell ? { tell: 1 } : {}) });   // (tell: this screen said in its question that the others are notified)
      if (!r.ok) return C.toast(say(r.err));
      info = r; infoErr = ''; infoAt = Date.now(); draw();
      if (a === 'all') return C.toast('اتبعتت ✓ كل موبايل هياخدها لوحده');
      if (a === 'back') C.toast('رجعت ✓ كل موبايل هيرجع لوحده');
      if (!P()) return a === 'trial' ? C.toast('هتنزل على موبايلك أول ما تفتح البرنامج عليه') : undefined;
      if (a === 'trial') C.toast('بتنزل على موبايلك…');
      const w = await check();
      if (w === 'next') { C.toast('البرنامج هيفتح تاني دلوقتي'); return await start(); }
      if (a === 'trial' && w !== 'same') C.toast(w === 'apk' ? 'النسخة دي محتاجة APK جديد' : w === 'bad' ? 'النسخة دي مفتحتش على موبايلك قبل كده، والبرنامج رجع للي قبلها' : w === 'off' ? 'البرنامج اللي على موبايلك مفيهوش مفتاح التحديث' : 'منزلتش: ' + w + '. جرّب تاني');
    } catch (e) { C.toast('مفيش نت'); } finally { acting = false; }
  }
  // who is told by a notification when it goes to everybody (the server counts them; an older server says nothing of it, and then nobody is)
  function tells() {
    const t = info.tell; if (!t || !t.n) return '';
    const n = root.L.cntWord(t.n, 'موبايل واحد', 'موبايلين', 'موبايلات', 'موبايل');
    return `${n} على نسخة أقدم ${t.now ? (t.n === 1 ? 'هيجيله إشعار دلوقتي' : 'هيجيلهم إشعار دلوقتي') : (t.n === 1 ? 'هيجيله إشعار الصبح بعد 8' : 'هيجيلهم إشعار الصبح بعد 8')}، ومرة كل يوم لحد ما ${t.n === 1 ? 'يتحدّث' : 'يتحدّثوا'}. `;
  }
  function act(a) {
    if (a === 'load') { info = null; infoErr = ''; draw(); return load(); }
    if (!info) return; const c = info.cand;
    if (a === 'all' && c) return C.confirm(`نسخة ${c.v} هتوصل لكل الموبايلات لوحدها، ومن غير ما حد يدوس حاجة. ${tells()}تبعتها؟`, 'ابعتها للكل', () => send('all', c.id));
    if (a === 'back' && info.all) return C.confirm(`كل الموبايلات هترجع من ${info.all.v} ${info.prev ? 'لنسخة ' + info.prev.v : 'للنسخة المتثبتة عليها'}. ترجّعها؟`, 'رجّعها', () => send('back', info.all.id));
    if ((a === 'trial' || a === 'stop') && c) return send(a, c.id);
  }

  root.LIVE = {
    // ctx: esc, toast, confirm(text, button, then), admin(), idle() (no form, no box, nobody writing, no round running), home() (the first screen), place() (a text that changes when the screen does)
    init(ctx) {
      C = ctx; if (!P()) return;
      root.document.addEventListener('visibilitychange', seen);
      for (const n of ['pointerdown', 'touchmove', 'wheel', 'keydown', 'input']) root.document.addEventListener(n, () => { touchAt = Date.now(); }, { capture: true, passive: true });
    },
    ready(v) { if (root.GUARD) root.GUARD.up(); const p = P(); if (p) Promise.resolve(p.ready({ v })).then(() => p.state()).then(s => { waiting = !!(s && s.next); opened(); }).catch(() => { }); },
    tick, check, told, card, act, _start: start,
  };
})(typeof window !== 'undefined' ? window : globalThis);
