/* AG Survey web (iPhone, computer). The site has no field data: the admin's private link (#link=…) brings the
   backend's link (the sheet's web app, or the `api` function of a Supabase project), then the wells' data comes from there once and stays on the
   device. Then the app starts. Which backend the app uses follows from the link's address (CONFIG.backend), as no config.js is shipped here. */
(function () {
  'use strict';
  const app = document.getElementById('app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  // the project refs a Supabase link may name: anybody can deploy a function at some ref, and a link must not be able to send a name and a password to it.
  // ci/build_web.py writes this line from www/js/config.js (CONFIG.refs) in every web build; an empty list accepts no Supabase link.
  const REFS = ["jllvudrozpkbsqmjjffv"]; // set by ci/build_web.py (backend supabase)
  // the same rule as www/js/sync.js urlKind (tests/urls.test.js keeps them equal); the sheet's is the looser one this page always had
  const SHEET_LINK = /^https:\/\/script\.google(usercontent)?\.com\//, SUPABASE_LINK = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/functions\/v1\/api(\?forceFunctionRegion=[a-z0-9-]+)?$/;
  const kindOf = u => { if (typeof u !== 'string') return ''; if (SHEET_LINK.test(u)) return 'sheet'; const m = SUPABASE_LINK.exec(u); return m && REFS.includes(m[1]) ? 'supabase' : ''; };
  function b64d(t) { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; return decodeURIComponent(escape(atob(t))); }
  function readLink(text) {
    const m = String(text || '').match(/link=([A-Za-z0-9_-]+)/); if (!m) return null;
    try { const L = JSON.parse(b64d(m[1])), kind = L && kindOf(L.u); return kind ? Object.assign({ u: L.u, k: L.k ? String(L.k) : '' }, kind === 'sheet' && L.m && Array.isArray(L.m.from) ? { m: { from: L.m.from.map(String), rows: Number(L.m.rows) || 0, t: Number(L.m.t) || 0 } } : {}) : null; } catch (e) { return null; }   // (m: the sheet's own move, a sheet thing)
  }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });

  // 1) a private link in the address: keep it, and take it out of the address bar
  const fromHash = readLink(location.hash);
  if (fromHash) { const o = get('ags_link'); if (!o || o.u !== fromHash.u) localStorage.removeItem('ags_card'); localStorage.setItem('ags_link', JSON.stringify(fromHash)); history.replaceState(null, '', location.pathname + location.search); }
  else if (/link=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  window.addEventListener('hashchange', () => { if (readLink(location.hash)) location.reload(); }); // a new link opened while the page is open
  const link = (l => l && kindOf(l.u) ? l : null)(get('ags_link'));   // a stored link is checked again: the site may have been rebuilt with other refs
  // the backend's name in a text: a Supabase link has no sheet and says "السيرفر" there. The same words and rule as BKW in www/js/app.js (tests/backend_wording.test.js keeps them equal).
  const BKW = s => link && kindOf(link.u) === 'supabase' ? s.replace(/للشيت/g, 'للسيرفر').replace(/الشيت/g, 'السيرفر') : s;
  // the person logs in here (name + password): the sheet gives this computer its own card. Old links still carry the shared key.
  let card = get('ags_card');
  const setConfig = () => { window.CONFIG = { syncUrl: link ? link.u : '', syncKey: link ? link.k : '', syncTok: card ? card.tok : '', syncDev: card ? card.dev : '', syncUsers: card ? card.users : null, syncMove: (link && link.m) || null, backend: (link && kindOf(link.u)) || 'sheet', refs: REFS, web: true }; };
  setConfig();
  window.SEED = get('ags_seed');
  if (link && (card || link.k) && window.SEED && window.SEED.wells) return start();
  screen(link);

  function start() {
    for (const f of ['lib', 'domain/perm', 'domain/rules', 'domain/handfile', 'domain/people', 'data/keys', 'data/store', 'data/gateway_sheet', 'data/gateway_supabase', 'data/repo', 'data/repo_field', 'data/repo_plan', 'data/repo_config', 'data/repo_accounts', 'data/records', 'xlsx', 'xl', 'rep', 'pdf', 'avl', 'av', 'copymacro', 'avbook', 'repfill', 'pmail', 'repday', 'mfd', 'sync', 'wf', 'kmlx', 'meoh', 'pbox', 'avpage', 'handover', 'dayfiles', 'users', 'reports', 'admx', 'live', 'app']) { const s = document.createElement('script'); s.src = 'js/' + f + '.js'; s.async = false; document.body.appendChild(s); }
  }
  function shell(body) {
    app.innerHTML = `<main class="wrap"><img class="logoimg" src="img/icon-192.png" alt=""><h1 class="center" style="margin:0" dir="ltr">AG Survey</h1>${body}
      ${ios && !standalone ? '<div class="banner info" style="margin-top:14px">بعد ما يفتح: من Safari دوس زرار المشاركة <b>⬆</b> وبعدين <b>Add to Home Screen</b>، عشان يبقى أيقونة ويشتغل من غير نت.</div>' : ''}</main>`;
  }
  function screen(L, err) {
    if (!L) {
      shell(`<p class="center mute">البرنامج محتاج اللينك الخاص اللي بيبعته الأدمن.</p><div class="card">${err ? `<div class="banner">${esc(err)}</div>` : ''}
        <p style="margin:0 0 10px">افتح اللينك من رسالة الواتساب، أو انسخه والزقه هنا:</p>
        <input class="in" id="lk" dir="ltr" autocomplete="off" placeholder="https://…#link=…"><button class="btn pen wide" style="margin-top:10px" id="lkok">ربط</button></div>`);
      const go = () => { const x = readLink(document.getElementById('lk').value); if (!x) return screen(null, 'اللينك ده مش مظبوط. انسخه كله من الرسالة.'); localStorage.setItem('ags_link', JSON.stringify(x)); location.reload(); };
      document.getElementById('lkok').onclick = go; document.getElementById('lk').onkeydown = e => { if (e.key === 'Enter') go(); };
      return;
    }
    if (!card && !L.k) return get('ags_reg') ? activate(L, err) : login(L, err);
    shell(BKW(`<div class="card" style="margin-top:14px"><p style="margin:0" id="st">بينزّل بيانات الآبار من الشيت…</p></div>`));
    loadSeed(L).then(seed => { localStorage.setItem('ags_seed', JSON.stringify(seed)); window.SEED = seed; app.innerHTML = ''; start(); })
      .catch(e => {
        if (e.login) { card = null; localStorage.removeItem('ags_card'); setConfig(); return login(L, e.message); }
        shell(`<div class="card" style="margin-top:14px"><div class="banner">${esc(e.message || e)}</div><button class="btn pen wide" id="rt">جرّب تاني</button><button class="btn wide" style="margin-top:8px" id="nl">لينك تاني</button></div>`);
        document.getElementById('rt').onclick = () => location.reload();
        document.getElementById('nl').onclick = () => { localStorage.removeItem('ags_link'); location.reload(); };
      });
  }
  const post = (u, body) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: kindOf(u) === 'supabase' ? 'error' : 'follow' }).then(r => r.text()).then(t => JSON.parse(t));
  const newDev = () => 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function login(L, err) {
    shell(`<p class="center mute">ادخل بحسابك في AG Survey</p><div class="card">${err ? `<div class="banner">${esc(err)}</div>` : ''}
      <label class="lab">اسم المستخدم أو رقم الموبايل</label><input class="in" id="lu" dir="ltr" autocapitalize="off" autocomplete="username">
      <label class="lab" style="margin-top:12px">الباسورد (4 أرقام)</label><div class="pinrow"><input id="lp" type="password" inputmode="numeric" maxlength="4" autocomplete="current-password"></div>
      <button class="btn pen wide" id="lok">دخول</button><button class="linkbtn center" id="tofg">نسيت الباسورد؟</button></div>
      <div class="card center"><p style="margin:0 0 10px">أول مرة تستخدم البرنامج؟</p><button class="btn wide" id="toreg">سجّل حساب جديد</button></div>`);
    document.getElementById('toreg').onclick = () => register(L); document.getElementById('tofg').onclick = () => forgot(L);
    const go = async () => {
      const idf = (document.getElementById('lu').value || '').trim(), pin = (document.getElementById('lp').value || '').trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
      if (!idf || !/^\d{4}$/.test(pin)) return login(L, 'اكتب اسم المستخدم أو الرقم، والباسورد 4 أرقام.');
      const b = document.getElementById('lok'); b.disabled = true; b.textContent = BKW('بيتأكد من الشيت…');
      const dev = (card && card.dev) || newDev(); let j;
      try { j = await post(L.u, { op: 'login', idf, pin, dev, app: 'web' }); } catch (e) { return login(L, BKW('مفيش نت، أو الشيت مش بيرد. جرّب تاني.')); }
      if (!j || !j.ok) return login(L, !j ? BKW('الشيت رد برد غلط.') : j.err === 'pin' ? `الباسورد غلط${j.left ? `. فاضل ${j.left} محاولات وبعدها الحساب يتقفل` : ''}.` : j.err === 'locked' ? 'الحساب اتقفل بعد 7 محاولات غلط. كلّم الأدمن يفتحه.' : j.err === 'nouser' ? 'مفيش حساب بالاسم أو الرقم ده.' : j.err === 'wait' ? 'حسابك لسه مستني تفعيل الأدمن. فعّله من الموبايل الأول.' : j.err === 'stopped' ? 'الجهاز ده متوقف من الأدمن.' : 'مقدرش يدخل: ' + j.err);
      gotCard(L, j, dev);
    };
    document.getElementById('lok').onclick = go; document.getElementById('lp').onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  function gotCard(L, j, dev) { card = { tok: j.tok, dev, users: j.users }; localStorage.setItem('ags_card', JSON.stringify(card)); localStorage.removeItem('ags_reg'); setConfig(); screen(L); }
  const num = v => String(v || '').trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const val = id => (document.getElementById(id).value || '').trim();
  const sha = async t => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))).map(b => b.toString(16).padStart(2, '0')).join('');
  const pinBox = (id, ph) => `<div class="pinrow"><input id="${id}" type="password" inputmode="numeric" maxlength="4" autocomplete="off"${ph ? ` placeholder="${ph}"` : ''}></div>`;
  const busy = (id, t) => { const b = document.getElementById(id); if (b) { b.disabled = true; b.textContent = t; } };
  // a new account from the iPhone / computer: the sheet makes it, the admin sends the activation code on WhatsApp
  function register(L, err) {
    shell(`<p class="center mute">حساب جديد. اسمك هيتكتب على كل قراية تدخلها، والأدمن بيفعّل الحساب بكود على الواتساب.</p><div class="card">${err ? `<div class="banner">${esc(err)}</div>` : ''}
      <label class="lab">الاسم بالكامل</label><input class="in" id="rn" autocomplete="name">
      <div class="two" style="margin-top:10px"><div><label class="lab">الرقم الوظيفي</label><input class="in" id="re" inputmode="numeric"></div><div><label class="lab">رقم الموبايل (الواتساب)</label><input class="in" id="rp" inputmode="tel" dir="ltr"></div></div>
      <label class="lab" style="margin-top:10px">اسم المستخدم (إنجليزي من غير مسافات)</label><input class="in" id="ru" dir="ltr" autocapitalize="off" autocomplete="username">
      <div class="two" style="margin-top:10px"><div><label class="lab">باسورد 4 أرقام</label>${pinBox('rk')}</div><div><label class="lab">أكّد الباسورد</label>${pinBox('rk2')}</div></div>
      <button class="btn pen wide" id="rok">تسجيل</button></div><button class="btn wide" id="back">عندي حساب، ادخل</button>`);
    document.getElementById('back').onclick = () => login(L);
    document.getElementById('rok').onclick = async () => {
      const name = val('rn').replace(/\s+/g, ' '), emp = num(val('re')), phone = num(val('rp')).replace(/[^\d]/g, '').replace(/^20(?=1\d{9}$)/, '0'), u = val('ru').toLowerCase(), k = num(val('rk')), k2 = num(val('rk2'));
      if (name.length < 3) return register(L, 'اكتب الاسم بالكامل');
      if (!emp) return register(L, 'اكتب الرقم الوظيفي');
      if (!/^01\d{9}$/.test(phone)) return register(L, 'رقم الموبايل لازم 11 رقم ويبدأ بـ 01');
      if (!/^[a-z][a-z0-9._-]{2,19}$/.test(u)) return register(L, 'اسم المستخدم: حروف إنجليزي وأرقام، من 3 لـ 20');
      if (!/^\d{4}$/.test(k)) return register(L, 'الباسورد لازم 4 أرقام'); if (k !== k2) return register(L, 'الباسوردين مش زي بعض');
      busy('rok', BKW('بيسجّل في الشيت…')); const dev = newDev(); let j;
      try { j = await post(L.u, { op: 'register', u, name, emp, phone, ph: await sha('ws:' + u + ':' + k), dev, app: 'web' }); } catch (e) { return register(L, BKW('مفيش نت، أو الشيت مش بيرد. جرّب تاني.')); }
      if (!j || !j.ok) return register(L, !j ? BKW('الشيت رد برد غلط.') : j.err === 'taken' ? 'اسم المستخدم ده مش متاح، اختار غيره' : j.err === 'phone' ? 'الرقم ده عليه حساب. ادخل بيه، ولو ناسي الباسورد دوس "نسيت الباسورد"' : j.err === 'busy' ? 'فيه حسابات كتير مستنية الأدمن. كلّمه الأول' : 'راجع البيانات وجرّب تاني');
      localStorage.setItem('ags_reg', JSON.stringify({ u, name, dev })); activate(L);
    };
  }
  function activate(L, err) {
    const R = get('ags_reg') || {};
    shell(`<div class="card"><h3 style="margin:0 0 6px">حسابك مستني التفعيل</h3>${err ? `<div class="banner">${esc(err)}</div>` : ''}
      <p class="mute" style="margin-top:0">${esc(R.name || '')} (<bdi dir="ltr">${esc(R.u || '')}</bdi>). الأدمن هيبعتلك كود 4 أرقام على الواتساب. ابعتله رسالة إنك سجلت.</p>
      <label class="lab">كود التفعيل</label><div class="pinrow"><input id="ac" inputmode="numeric" maxlength="4" autocomplete="one-time-code"></div>
      <button class="btn pen wide" id="aok">فعّل</button></div><button class="btn wide" id="back">خروج</button>`);
    document.getElementById('back').onclick = () => { localStorage.removeItem('ags_reg'); login(L); };
    document.getElementById('aok').onclick = async () => {
      const c = num(val('ac')); if (!/^\d{4}$/.test(c)) return activate(L, 'الكود 4 أرقام');
      busy('aok', 'بيتأكد من الكود…'); let j;
      try { j = await post(L.u, { op: 'activate', u: R.u, code: c, dev: R.dev || newDev(), app: 'web' }); } catch (e) { return activate(L, 'مفيش نت. جرّب تاني.'); }
      if (j && j.err === 'done') { localStorage.removeItem('ags_reg'); return login(L, 'حسابك اتفعّل. ادخل بالباسورد.'); }
      if (!j || !j.ok) return activate(L, codeErr(j));
      gotCard(L, j, R.dev || newDev());
    };
  }
  const codeErr = j => !j ? BKW('الشيت رد برد غلط.') : j.err === 'code' ? `الكود غلط${j.left ? ` (فاضل ${j.left})` : ''}` : j.err === 'old' ? 'الكود ده قديم. اطلب كود جديد من الأدمن' : j.err === 'used' ? 'الكود ده اتقفل بعد 5 محاولات غلط. اطلب كود جديد' : j.err === 'nocode' ? BKW('الكود لسه موصلش للشيت. اتأكد إن الأدمن بعته وجرّب تاني') : j.err === 'stopped' ? 'الجهاز ده متوقف من الأدمن' : j.err === 'nouser' ? 'الحساب ده مش موجود' : 'مقدرش: ' + j.err;
  // forgotten password: a request to the admin, his code + a new password.
  // The script's answer to `forgot` says nothing about the account (the same for every text typed: docs/migration/HARDENING-FORGOT.md), and this page never reads `users`
  // out of it: `info` ({id, u}) is made of what was typed. id: the typed text in lower case, only when it is at most 40 characters with no control character (else ''); u: id
  // when it looks like a user name, else ''. Step 2 asks for the user name in a box next to the code (prefilled with u only), and the reset goes with THAT name.
  // The same screens and rules as vForgot / forgot1 / forgot2 of www/js/app.js (tests/web_boot_forgot.test.js, tests/forgot_screen.test.js).
  function forgot(L, err, info) {
    if (!info) {
      shell(`<p class="center mute">اكتب اسم المستخدم أو رقم الموبايل. هيوصل طلب للأدمن، وهو هيبعتلك كود على الواتساب.</p><div class="card">${err ? `<div class="banner">${esc(err)}</div>` : ''}
        <label class="lab">اسم المستخدم أو رقم الموبايل</label><input class="in" id="fu" dir="ltr" autocapitalize="off"><button class="btn pen wide" id="fok">كمّل</button></div><button class="btn wide" id="back">رجوع للدخول</button>`);
      document.getElementById('back').onclick = () => login(L);
      document.getElementById('fok').onclick = async () => {
        const idf = val('fu'); if (!idf) return forgot(L, 'اكتب اسم المستخدم أو رقم الموبايل');
        busy('fok', 'بيدوّر على حسابك…'); let j;
        try { j = await post(L.u, { op: 'forgot', idf, dev: newDev(), app: 'web' }); } catch (e) { return forgot(L, 'مفيش نت. جرّب تاني.'); }
        if (!j || !j.ok) return forgot(L, !j ? BKW('الشيت رد برد غلط.') : j.err === 'many' ? 'الرقم ده عليه أكتر من حساب. اكتب اسم المستخدم' : j.err === 'nouser' ? 'مفيش حساب بالاسم أو الرقم ده' : 'مقدرش: ' + (j.err || ''));   // (only a script that is not updated still says `nouser` or `many`; the new one never does)
        const id = idf.length <= 40 && !/[\u0000-\u001f]/.test(idf) ? idf.toLowerCase() : '';
        forgot(L, '', { id, u: /^[a-z][a-z0-9._-]{2,19}$/.test(id) ? id : '' });
      };
      return;
    }
    // the typed text is shown only through esc, and only when it is short and plain (id is '' otherwise); the user name box starts with what looks like one, and for a phone number it is empty
    shell(`<p class="center mute">الطلب اتبعت للأدمن${info.id ? ` (<bdi dir="ltr">${esc(info.id)}</bdi>)` : ''}. لو الاسم أو الرقم مظبوط هيبعتلك كود 4 أرقام على الواتساب. لو مفيش حاجة وصلتك، قول للأدمن اسم المستخدم بتاعك.</p><div class="card">${err ? `<div class="banner">${esc(err)}</div>` : ''}
      <label class="lab">اسم المستخدم</label><input class="in" id="fn" dir="ltr" autocapitalize="off" autocomplete="username" value="${esc(info.u)}">${info.u ? '' : '<p class="mute" style="margin:4px 0 0">لو كتبت رقم الموبايل، اكتب هنا اسم المستخدم. الأدمن بيبعته مع الكود.</p>'}
      <label class="lab" style="margin-top:12px">الكود اللي وصلك</label><div class="pinrow"><input id="fc" inputmode="numeric" maxlength="4" autocomplete="one-time-code"></div>
      <label class="lab">الباسورد الجديد (4 أرقام)</label>${pinBox('fk')}${pinBox('fk2', 'تأكيد')}<button class="btn pen wide" id="fok">غيّر الباسورد وادخل</button></div><button class="btn wide" id="back">رجوع للدخول</button>`);
    document.getElementById('back').onclick = () => login(L);
    document.getElementById('fok').onclick = async () => {
      const u = val('fn').toLowerCase(), c = num(val('fc')), k = num(val('fk')), k2 = num(val('fk2'));
      const again = e => forgot(L, e, { id: info.id, u });   // (the screen is drawn again with the message: the user name typed in its box stays there)
      if (!u) return again('اكتب اسم المستخدم. الأدمن بيبعته مع الكود');
      if (!/^\d{4}$/.test(c)) return again('اكتب الكود اللي وصلك (4 أرقام)');
      if (!/^\d{4}$/.test(k)) return again('الباسورد الجديد 4 أرقام'); if (k !== k2) return again('الباسوردين مش زي بعض');
      busy('fok', 'بيتأكد من الكود…'); const dev = (card && card.dev) || newDev(); let j;
      try { j = await post(L.u, { op: 'reset', u, code: c, ph: await sha('ws:' + u + ':' + k), dev, app: 'web' }); } catch (e) { return again('مفيش نت. جرّب تاني.'); }
      if (!j || !j.ok) return again(codeErr(j));
      gotCard(L, j, dev);
    };
  }
  // the wells' data: the newest complete set of parts the Android app put in the sheet
  async function loadSeed(L) {
    let cur = 0, more = true, n = 0; const V = {};
    while (more && n++ < 200) {
      let j;
      try {
        j = await post(L.u, Object.assign({ cursor: cur, changes: [] }, card ? { tok: card.tok, dev: card.dev } : { key: L.k, dev: 'web-setup' }));
      } catch (e) { throw new Error(BKW('مفيش نت، أو الشيت مش بيرد. أول مرة لازم يبقى فيه نت.')); }
      if (j && !j.ok && (j.err === 'login' || (j.err === 'key' && !card))) throw Object.assign(new Error(j.err === 'key' ? 'اللينك ده من غير كارنيه. ادخل بحسابك.' : 'ادخل بحسابك تاني.'), { login: true });
      if (!j || !j.ok) throw new Error(j && j.err === 'locked' ? 'الحساب اتقفل بعد 7 محاولات غلط. كلّم الأدمن يفتحه.' : j && j.err === 'stopped' ? 'الجهاز ده متوقف من الأدمن.' : BKW('الشيت رد برد غلط.'));
      if (j.renew && card) { card.tok = j.renew; localStorage.setItem('ags_card', JSON.stringify(card)); setConfig(); }
      for (const c of j.changes || []) {
        const p = String(c.k).split('|'); if (p[0] !== 'sd' || !c.d || typeof c.d.s !== 'string') continue;
        const v = V[p[1]] || (V[p[1]] = { n: c.d.n, p: {} }); v.p[+p[2]] = c.d.s;
      }
      cur = j.cursor; more = j.more; const st = document.getElementById('st'); if (st && more) st.textContent = BKW(`بينزّل من الشيت… (${cur})`);
    }
    const vers = Object.keys(V).filter(v => Object.keys(V[v].p).length >= V[v].n).sort();
    if (!vers.length) throw new Error(BKW('بيانات الآبار لسه موصلتش للشيت. الأدمن يفتح برنامج الأندرويد وهو متصل بالنت، وبعدين جرّب تاني.'));
    const v = V[vers[vers.length - 1]], seed = JSON.parse(Array.from({ length: v.n }, (_, i) => v.p[i]).join(''));
    if (!seed || !seed.wells) throw new Error('بيانات الآبار ناقصة. جرّب تاني.');
    return seed;
  }
})();
