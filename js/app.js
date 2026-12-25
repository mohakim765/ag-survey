/* AG Survey (سيرفاي الآبار) — UI. Offline-first; all data stays on the phone until the sync step is added. */
(function () {
  'use strict';
  const L = window.L, SEED = window.SEED, VERSION = '0.6.57';
  const $ = s => document.querySelector(s);
  const app = $('#app'), formEl = $('#form'), modalEl = $('#modal'), toastEl = $('#toast');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const Cap = window.Capacitor && window.Capacitor.Plugins ? window.Capacitor.Plugins : null;

  // ---------------- storage: the phone's own copy of the state (the DATA layer, data/store.js) ----------------
  // (the DATA layer, data/store.js: it keeps the state object, it does not know what is in it)
  const loadState = STORE.load, save = STORE.save, saveNow = STORE.saveNow;
  const fresh = () => ({ v: 1, ui: { mode: 'type' }, plan: {}, errs: [], users: {}, me: null, ucode: {}, ureq: {}, uprof: {}, reps: {}, tests: {}, eng: {}, cfg: { prodDayStart: SEED.prodDayStart, dieselMin: SEED.dieselMin, gasDiffPct: SEED.gasDiffPct, edits: {}, newWells: {}, chemMin: {} }, days: {}, dt: [], samples: [], audit: [], jobs: {}, gone: {} });
  let S = fresh();
  STORE.init({ get: () => S, onQuota: () => toast('مساحة التخزين خلصت. صدّر الداتا.') });
  // onStop: a stop a person writes, changes or deletes (any e|id the repository marks): the injectors of a running water source stop with it (admx.js, before it goes out)
  REPO.init({ state: () => S, me: () => me(), uid: () => uid(), onStop: id => { if (window.ADMX) try { ADMX.evMarked(id); } catch (e) { logErr('injectors: ' + e.message); } } });

  // ---------------- config ----------------
  let WELLS = [], WBY = {}, TANKS = SEED.tanks, AVLIST = null;
  const rotNow = () => S.cfg.irot || SEED.irot || null;   // the intermittent wells' groups
  const avList = () => AVLIST || (AVLIST = SEED.avocet ? AVL.list(SEED.avocet, S.cfg.avx, WELLS) : null);   // Avocet's list with the engineer's changes (avl.js)
  // what the engineer has to answer about the wells: Avocet's list, and the hidden ones (avl.js); his answers on the hidden wells come over the seed's
  const hqNow = () => Object.assign({}, SEED.hq || {}, S.cfg.hq || {}), hqFrom = SEED.shut ? SEED.shut.t - 2 * 864e5 : 0;   // (nothing before that is asked about a hidden well)
  const wellAsks = () => SEED.avocet && window.AVL ? AVL.asks({ A: avList(), avx: S.cfg.avx, hq: hqNow(), t0: hqFrom, S, L, wells: WELLS, day: curDay(), now: Date.now(), rot: rotNow(), eng: u => { const x = u && S.users[u]; return !!u && (u === ADM() || !!x && x.role === 'eng'); } }) : [];
  const EDITK = ['t', 'hid', 'int', 'r', 'ch', 'k', 'tg', 'tgd', 'm', 'ci', 'cr', 'g', 'll'];   // what the engineer / admin can change on a well (ll: its place, from a KML; tgd: the day he typed an injector's target)
  function rebuildWells() {
    const pick = e => { const o = {}; if (e) for (const k of EDITK) if (k in e) o[k] = e[k]; return o; };
    const added = Object.values(S.cfg.newWells || {});
    // route order (r) from the coordinates and the KML roads; paper order (o) is kept for the PDF
    WELLS = SEED.wells.concat(added).map(w => L.metered(Object.assign({}, w, pick(S.cfg.edits[w.id])))).sort((a, b) => (a.r ?? a.o) - (b.r ?? b.o) || a.o - b.o);
    WBY = Object.fromEntries(WELLS.map(w => [w.id, w]));
    // the intermittent wells are the two groups of the daily email and nothing else: the app turns them over by itself (Avocet, the email, the report's readings), so
    // the technicians do not follow them: hidden while the groups turn
    { const r = rotNow(), on = new Set(r && r.on ? (r.a || []).concat(r.b || []) : []); for (const w of WELLS) if (on.has(w.id)) { w.int = 1; w.hid = 1; } else delete w.int; }
    AVLIST = null; if (SEED.avocet && window.AVL) for (const w of WELLS) if (w.hid && !w.int) { const x = AVL.steady((AVL.rowOf(avList(), w.id) || {}).r); if (x && x.h > 0) w.run = 1; }   // run: hidden, and running in Avocet
    // every ESP / SRP well gets a diesel tank, also wells the admin added or changed to ESP / SRP.
    // the engineer's generator choice wins: Mantrac or Khalda = diesel (a tank even on another type), Power House or none = no diesel, no tank
    const has = new Set(); for (const t of SEED.tanks) for (const id of t.w) has.add(id);
    const noD = w => !!(w && w.g && !GEN_D(w.g));
    TANKS = SEED.tanks.filter(t => !t.w.length || t.w.some(id => !noD(WBY[id]))).concat(WELLS.filter(w => !has.has(w.id) && (w.g ? GEN_D(w.g) : (w.t === 'ESP' || w.t === 'SRP'))).map(w => ({ id: 'ta-' + w.id, a: w.a, place: w.n, code: '', cap: null, w: [w.id], grp: '', chk: 1, auto: 1 })));
  }
  const GENS = [['', 'مش متحدد'], ['MT', 'Mantrac (إيجار)'], ['KH', 'خالدة'], ['PH', 'Power House'], ['NO', 'مفيش مولد']], GEN_N = Object.fromEntries(GENS), GEN_D = g => g === 'MT' || g === 'KH';
  const SEEDX = () => Object.assign({}, SEED, { tanks: TANKS });
  const H = () => S.cfg.prodDayStart;
  const curDay = () => L.prodDay(Date.now(), H());
  const me = () => S.me && S.users[S.me];
  // four roles: فني، رئيس ورشة، مهندس، أدمن. The admin is one account only (AG admin, from the private seed)
  const ADM = () => (SEED.admin && SEED.admin.u) || '';
  const isAdmin = () => !!(S.me && S.me === ADM() && me());
  // (the DOMAIN rules of who is who and who may do what: domain/perm.js, pure functions; here they are bound to this phone's state)
  const ROLES = PERM.ROLES;
  const roleOf = u => PERM.roleOf(u, ADM());
  const roleName = u => PERM.roleName(u, ADM());
  // a new account waits for the admin (WhatsApp code or his OK). Accounts made before this version stay as they are.
  const isPending = u => PERM.isPending(u, ADM());
  const areaOf = id => SEED.areas.find(a => a.id === id);
  const canStaff = () => PERM.canStaff(me(), isAdmin());   // رئيس الورشة أو المهندس: توزيعة الأفراد
  const canPlan = () => PERM.canPlan(me(), isAdmin());     // المهندس: الصيانات والشغل والمهام
  const canWells = canPlan;   // المهندس: كل حاجة في الآبار (بير جديد، النوع، الخانات الإجبارية، الإعدادات، التقارير، تعديل الأيام اللي فاتت). الأدمن زيادة: الناس والمستخدمين والربط بالشيت
  const planFor = (day, aid) => (S.plan && S.plan[day + '|' + aid]) || { staff: [], maint: [], work: [], tasks: [] };
  const SKN = { O: 'زيت', W: 'مية', D: 'ديزل' };   // the kinds of sample
  const MAINT = { stop: 'صيانة مولد (البير هيقف)', sync: 'صيانة مولد Sync (البير مش هيقف)', other: 'صيانة تانية' };
  const WORK = ['بلوف', 'Slickline', 'Wireline', 'Coil Tubing', 'حفار', 'شغل تاني'];
  // a person in the staff list is kept as "name" or "name · phone" (the sheet shows it as it is)
  // (the rules below are in domain/rules.js: pure functions; here they get this phone's state)
  const staffP = RULES.staffP, staffS = RULES.staffS, digits = RULES.digits;
  const isMe = e => RULES.isMe(e, me());
  const JOBS = ['توزيع سيارة الديزل', 'Treatment'];
  const jobsFor = d => (S.jobs && S.jobs[d]) || [];
  const jobObj = (d, id) => jobsFor(d).find(j => j.id === id);
  const AREA_ORDER = ['east', 'sag', 'hawk', 'wd33']; // two boxes a row: آبار الزيت and ساج, then أبورواش and 33
  const areasOrdered = () => AREA_ORDER.map(areaOf).filter(Boolean).concat(SEED.areas.filter(a => !AREA_ORDER.includes(a.id)));
  const seesFollow = () => canStaff();   // the technician works from the areas: no المتابعة tab
  const myAreas = d => RULES.myAreas(SEED.areas, aid => planFor(d, aid), me());
  const alertAreas = d => { const m = myAreas(d); return m.length ? m : S.ui.lastArea ? [S.ui.lastArea] : []; };
  const PLK = RULES.PLK;
  const planItems = (d, aid) => RULES.planItems(planFor(d, aid), aid);
  // new items from someone else that this phone hasn't opened yet
  const unseen = (d, aids) => { const seen = S.ui.seen || {}; return aids.flatMap(aid => RULES.unseenItems(planItems(d, aid), seen, S.me)); };
  function markSeen(d, aids) { S.ui.seen = S.ui.seen || {}; let ch = false; for (const aid of aids) for (const x of planItems(d, aid)) if (!S.ui.seen[x.it.id]) { S.ui.seen[x.it.id] = 1; ch = true; } if (ch) save(); }
  const sampleArea = s => s.a || (WBY[s.w] ? WBY[s.w].a : '');
  const visibleWells = aid => WELLS.filter(w => w.a === aid && !w.hid);
  const tanksOf = wid => TANKS.filter(t => t.w.includes(wid));
  const dayGet = REPO.dayGet;   // (the DATA layer: data/repo.js; the screens only read a day, the repository writes it)
  const chemOf = (day, wid) => { const x = (dayGet(day).c || {})[wid]; return x && x.v ? x.v : {}; };
  const dataCh = w => (w.ch || []).filter(L.isDataChem), injCh = w => (w.ch || []).filter(c => !L.isDataChem(c));   // the technician's chemicals / the engineers' injection only
  function prevReading(wid, day) { const ds = Object.keys(S.days).filter(d => d < day).sort().reverse(); for (const d of ds) { const r = S.days[d].r[wid]; if (r && L.isDone(r)) return { d, r }; } return null; }
  // the change log and the sync marks are written by the repository (data/repo.js); the screens only call them
  const audit = REPO.audit, sessAudit = REPO.sessAudit;

  async function sha(s) {
    if (window.crypto && crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
    let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return 'f' + (h >>> 0).toString(16);
  }

  // ---------------- view state ----------------
  let V = { v: 'home' }, VDAY = null; // VDAY: production day being viewed (the engineer and the admin open past days)
  const viewDay = () => VDAY || curDay();
  const editable = () => viewDay() === curDay() || canWells();   // a day gone: the engineer and the admin (the morning's fixes)

  // ---------------- icons ----------------
  const P = { sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M4.2 4.2L6 6M18 18l1.8 1.8M2.5 12H5M19 12h2.5M4.2 19.8L6 18M18 6l1.8-1.8"/>', moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    chev: '<path d="M6 9l6 6 6-6"/>', drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>', pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>', tabs: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 4v5"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', 
    back: '<path d="M9 5l7 7-7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>', flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7.5 15h9"/>',
    dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.5a6.5 6.5 0 0 1 3 5.5"/>',
    hist: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5"/><path d="M3.5 3.5v5h5"/><path d="M12 7.5V12l3 2"/>',
    well: '<path d="M12 3v18M8 21h8M9 7h6M10 11h4M7 3h10"/>', share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>', shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  };
  const ic = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k]}</svg>`;
  function toast(m) { toastEl.textContent = m; toastEl.hidden = false; toastEl.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => { toastEl.classList.remove('show'); setTimeout(() => toastEl.hidden = true, 250); }, 2600); }
  function arDay(d) { try { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd, 12).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { return d; } }
  const hm = ts => L.hhmm(ts);
  const hmWords = v => { const [H] = v.split(':').map(Number), night = H >= 18 || H < 6, h = night ? (H >= 18 ? H - 12 : H === 0 ? 12 : H) : (H <= 12 ? H : H - 12); return `${h}:${v.split(':')[1]} ${night ? 'ليلًا' : 'نهارًا'}`; };
  const hmA = ts => hmWords(hm(ts));
  function sinceTxt(ts) { const h = (Date.now() - ts) / 36e5; if (h < 1) return Math.max(1, Math.round(h * 60)) + ' دقيقة'; if (h < 48) return Math.round(h) + ' ساعة'; return Math.round(h / 24) + ' يوم'; }

  // ---------------- status helpers ----------------
  function wellState(w, day) {
    const r = dayGet(day).r[w.id], open = L.openEvent(S.dt, w.id);
    const prev = prevReading(w.id, day);
    const ck = L.checks(w, r, prev && prev.r, S.cfg);
    for (const t of tanksOf(w.id)) { const x = dayGet(day).d[t.id]; const v = x && L.toNum(x.v); if (v != null && v < S.cfg.dieselMin) ck.push(`ديزل ${t.code || t.place} ${v}%`); }
    const cv = chemOf(day, w.id); for (const c of dataCh(w)) { const v = L.toNum(cv[c]); if (v != null && v < L.chemMin(S.cfg, c)) ck.push(`${L.CHEM_N[c] || c} ${v}%`); }
    const after = open ? 0 : restartAt(w.id, day), p = L.progress(w, r, S.cfg, after);
    return { r, open, done: !!open || p.done, p, after, ck };
  }
  /* is the well shut at the end of that day (now, for today)? What is written on a shut well is its shut-in pressure (SIP). A stop is on it; or it is an intermittent
     well of the group that is shut that day; or it is hidden and shut in Avocet, and nobody wrote that it was opened since the engineer last looked. */
  const openedAt = w => AVL.opened(S.dt, w.id, (hqNow()[w.id] || {}).seen || hqFrom);
  const hidOff = w => { if (!w.hid || w.int || !SEED.avocet || !window.AVL || openedAt(w)) return false; const x = AVL.steady((AVL.rowOf(avList(), w.id) || {}).r); return !x || x.h === 0; };
  function isShut(w, d) {
    if (w.int) { const r = L.rotOn(rotNow(), d); return !!r && r.shut.includes(w.id); }
    const e0 = Math.min(L.dayWindow(d, H())[1], Date.now()); return S.dt.some(e => e.w === w.id && e.s < e0 && (e.e == null || e.e >= e0)) || hidOff(w);
  }
  const shutAllDay = (w, d) => { if (w.int || !isShut(w, d)) return isShut(w, d); const [a, b] = L.dayWindow(d, H()), z = Math.min(b, Date.now()); return hidOff(w) || L.downMs(S.dt, w.id, a, z) >= z - a; };
  // the time the well ran again on that day (a stop of that day ended), when it is running now
  function restartAt(wid, day) {
    if (L.openEvent(S.dt, wid)) return 0; const [s0, e0] = L.dayWindow(day, H()), now = Math.min(Date.now(), e0); let t = 0;
    for (const e of S.dt) if (e.w === wid && e.e != null && e.e > s0 && e.e <= now && e.e > t) t = e.e;
    return t;
  }
  const fname = k => (L.FIELDS[k] && (L.FIELDS[k].s || L.FIELDS[k].l)) || k;
  function areaStats(aid, day) {
    let done = 0, total = 0, down = 0, warn = 0;
    for (const w of visibleWells(aid)) { total++; const s = wellState(w, day); if (s.done) done++; if (s.open) down++; if (s.ck.length) warn++; }
    const D = dayGet(day); let dl = 0;
    for (const t of TANKS) if (t.a === aid) { const x = D.d[t.id]; const v = x && L.toNum(x.v); if (v != null && v < S.cfg.dieselMin) dl++; }
    let cl = 0; for (const w of visibleWells(aid)) { const cv = chemOf(day, w.id); for (const c of dataCh(w)) { const v = L.toNum(cv[c]); if (v != null && v < L.chemMin(S.cfg, c)) cl++; } }
    return { done, total, down, warn, dl, cl };
  }

  // ---------------- shell ----------------
  const tabs = cur => { const nb = me() ? unseen(curDay(), alertAreas(curDay())).length : 0, na = nReqs();
    return `<nav class="tabs">${[['home', 'home', 'المناطق'], ['follow', 'list', 'المتابعة'], ['export', 'dl', 'إرسال الداتا'], ['settings', 'gear', 'الإعدادات']].filter(([v]) => v !== 'follow' || seesFollow()).map(([v, i, l]) => `<button class="${cur === v ? 'on' : ''}" data-act="go" data-v="${v}">${ic(i)}${l}${v === 'follow' && nb ? `<b class="nbdg">${nb}</b>` : v === 'settings' && na ? `<b class="nbdg">${na}</b>` : ''}</button>`).join('')}</nav>`; };
  const top = (title, sub, back) => `<header class="top"><div class="wrap">${back ? `<button class="ib" data-act="go" data-v="${back}" aria-label="رجوع">${ic('back')}</button>` : ''}<div class="tt"><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${isAdmin() ? `<span class="tag" style="color:#f2f3f5;border-color:#f2f3f5">أدمن</span>` : ''}</div></header>`;
  const dayLine = () => { const d = viewDay(), past = d !== curDay(); return `${past ? 'يوم قديم: ' : 'يوم الإنتاج: '}${arDay(d)} · من ${H()} الصبح${me() ? ' · ' + esc(me().name) : ''}`; };

  // ---------------- login / register / activation ----------------
  // phone numbers are compared as 01xxxxxxxxx (also when written +20…)
  const phoneKey = RULES.phoneKey;
  const waNum = p => { const d = phoneKey(p); return /^0\d{10}$/.test(d) ? '20' + d.slice(1) : d; };
  const waHref = (p, text) => `https://wa.me/${waNum(p)}?text=${encodeURIComponent(text)}`;
  const waA = (p, text, label, cls) => `<a class="btn wa ${cls || ''}" href="${esc(waHref(p, text))}"${window.CONFIG && CONFIG.web ? ' target="_blank" rel="noopener"' : ''}>${ic('share')} ${label}</a>`;
  const adminPhone = () => (SEED.admin && SEED.admin.phone) || '';
  const firstName = n => String(n || '').trim().split(/\s+/)[0];
  // the accounts that match what was typed: a user name or a phone number
  function findAccounts(idf) {
    const s = String(idf || '').trim(), pk = phoneKey(s);
    if (/^0\d{10}$/.test(pk) && /^[+\d\s٠-٩-]+$/.test(s)) return Object.values(S.users).filter(x => phoneKey(x.phone) === pk);
    const u = s.toLowerCase(); return S.users[u] ? [S.users[u]] : [];
  }
  const pinHash = (u, k) => sha('ws:' + u + ':' + k);
  // the sheet checks the password and gives this phone its own card (also a new phone). Without network: the accounts already on the phone.
  const online = () => !!(window.SYNC && SYNC.url());
  // a Supabase app (the build says so, config.js): its backend has no GitHub key and no sheet; every other build is a sheet app, as before
  const SB = () => !!(window.CONFIG && CONFIG.backend === 'supabase');
  // backend wording: these texts were written for the sheet app and say "الشيت" (the sheet); a Supabase app has no sheet and says "السيرفر" (the server) there.
  // Only the backend: the report sheets (Avocet, the report import, the Excel tabs) keep their words. tests/backend_wording.test.js fails on any other "الشيت" that is not wrapped in BKW.
  const BKW = s => SB() ? s.replace(/للشيت/g, 'للسيرفر').replace(/الشيت/g, 'السيرفر') : s;
  function putUsers(list) { return REPO.accounts.putUsers(list); }   // (the DATA layer: data/repo_accounts.js)
  // a lock with an end time (the sheet's pause on the admin account after wrong passwords) ends by itself; the others wait for the admin
  const lockOf = u => RULES.lockActive(S.locks && S.locks[u], Date.now());
  const TRIES = RULES.TRIES;
  // a wrong password without network: 7 lock the account on this phone too, until the admin opens it
  function offWrong(us) {
    const w = REPO.accounts.offWrong(us);
    save(); return w.locked ? 0 : TRIES - w.n;
  }
  const leftTxt = n => n > 0 ? `. فاضل ${n === 1 ? 'محاولة واحدة' : n === 2 ? 'محاولتين' : n + ' محاولات'} وبعدها الحساب يتقفل` : '';
  function lockedBox(u) {
    const x = u && S.users[u], msg = `السلام عليكم، أنا ${x ? x.name : ''} على AG Survey${u ? ` (${u})` : ''}.\nالحساب اتقفل بعد محاولات غلط في الباسورد، محتاج تفتحه.`;
    modal(`<h3>الحساب مقفول</h3><p>اتقفل بعد ${TRIES} محاولات غلط في الباسورد. الأدمن بس يقدر يفتحه، ولو عاوز باسورد جديد يبعتلك كود.</p>${adminPhone() ? waA(adminPhone(), msg, 'كلّم الأدمن على الواتساب', 'wide') : ''}<div class="btns" style="margin-top:10px"><button class="btn" data-act="mclose">تمام</button></div>`);
  }
  function pickBox(ok) { PICK = new Set(ok.map(x => x.u)); return modal(`<h3>تدخل بأنهي حساب؟</h3>${ok.map(x => `<button class="btn wide" style="margin-top:8px" data-act="loginas" data-u="${esc(x.u)}">${esc(x.name)} <small dir="ltr">${esc(x.u)}</small></button>`).join('')}<div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">إلغاء</button></div>`); }
  const codeHash = (u, t, k) => sha('wscode:' + u + ':' + t + ':' + k);
  function busyBtn(b, txt) { if (!b) return; if (txt) { if (!b.dataset.t0) b.dataset.t0 = b.innerHTML; b.disabled = true; b.textContent = txt; } else { b.disabled = false; if (b.dataset.t0) { b.innerHTML = b.dataset.t0; delete b.dataset.t0; } } }
  // a new phone has no accounts yet, and a password may have changed on another phone: get the latest from the sheet
  async function pull(b, txt) { if (!SYNC.url()) return; busyBtn(b, txt || BKW('بيتأكد من الشيت…')); try { await SYNC.run(false); } catch (e) { } busyBtn(b, ''); }
  // 5 wrong passwords or codes on this phone: wait a minute
  function lockedOut() { const x = S.ui.lock; if (x && x.until > Date.now()) { toast(`استنى ${Math.ceil((x.until - Date.now()) / 1000)} ثانية وجرّب تاني`); return true; } return false; }
  function wrongTry() { const x = S.ui.lock = Object.assign({ n: 0 }, S.ui.lock); x.n++; if (x.n >= 5) { x.n = 0; x.until = Date.now() + 60000; } save(); }
  const okTry = () => { S.ui.lock = { n: 0 }; };
  const pinIn = (id, ph) => `<div class="pinrow"><input id="${id}" type="password" inputmode="numeric" maxlength="4" autocomplete="off"${ph ? ` placeholder="${ph}"` : ''}></div>`;

  function vLogin() {
    if (V.auth === 'reg') return vRegister();
    if (V.auth === 'forgot') return vForgot();
    const here = (S.ui.here || []).filter(u => S.users[u]).map(u => S.users[u]);
    return `<main class="wrap auth"><img class="logoimg" src="img/icon.webp" alt=""><h1 class="center" style="margin:0" dir="ltr">AG Survey</h1><p class="center mute">ادخل بحسابك</p>
    <div class="card"><label class="lab">اسم المستخدم أو رقم الموبايل</label><input class="in" id="lu" dir="ltr" autocapitalize="off" autocomplete="username" value="${esc(V.lu || '')}">
    ${here.length ? `<div class="wpchips">${here.map(u => `<button type="button" class="wpc" data-act="lupick" data-u="${esc(u.u)}"><b>${esc(u.name)}</b></button>`).join('')}</div>` : ''}
    <label class="lab" style="margin-top:12px">الباسورد (4 أرقام)</label>${pinIn('lp')}
    <button class="btn pen wide" data-act="login">دخول</button><button class="linkbtn center" data-act="toforgot">نسيت الباسورد؟</button></div>
    <div class="card center"><p style="margin:0 0 10px">أول مرة تستخدم البرنامج؟</p><button class="btn wide" data-act="toreg">سجّل حساب جديد</button></div>
    <p class="center" data-sync>${syncLine()}</p></main>`;
  }
  function vRegister() {
    return `<main class="wrap auth"><img class="logoimg" src="img/icon.webp" alt=""><h1 class="center" style="margin:0">حساب جديد</h1><p class="center mute">سجّل مرة واحدة. اسمك هيتكتب على كل قراية تدخلها. بعد التسجيل الأدمن هيبعتلك كود التفعيل على الواتساب.</p>
    <div class="card"><label class="lab">الاسم بالكامل</label><input class="in" id="rn" autocomplete="name">
    <div class="two" style="margin-top:10px"><div><label class="lab">الرقم الوظيفي</label><input class="in" id="re" inputmode="numeric"></div><div><label class="lab">رقم الموبايل <em>(الواتساب)</em></label><input class="in" id="rp" inputmode="tel" dir="ltr" placeholder="01xxxxxxxxx"></div></div>
    <label class="lab" style="margin-top:10px">اسم المستخدم <em>(إنجليزي من غير مسافات)</em></label><input class="in" id="ru" dir="ltr" autocapitalize="off" autocomplete="username">
    <div class="two" style="margin-top:10px"><div><label class="lab">باسورد 4 أرقام</label><input class="in" id="rk" type="password" inputmode="numeric" maxlength="4"></div><div><label class="lab">أكّد الباسورد</label><input class="in" id="rk2" type="password" inputmode="numeric" maxlength="4"></div></div>
    <button class="btn pen wide" data-act="register">تسجيل</button></div><button class="btn wide" data-act="tolog">عندي حساب، ادخل</button></main>`;
  }
  async function doRegister() {
    const g = id => ($('#' + id).value || '').trim();
    const name = g('rn').replace(/\s+/g, ' '), emp = L.normNum(g('re')), phone = phoneKey(g('rp')), u = g('ru').toLowerCase(), k = L.normNum(g('rk')), k2 = L.normNum(g('rk2'));
    if (name.length < 3) return toast('اكتب الاسم بالكامل');
    if (!emp) return toast('اكتب الرقم الوظيفي');
    if (!/^01\d{9}$/.test(phone)) return toast('رقم الموبايل لازم 11 رقم ويبدأ بـ 01');
    if (!/^[a-z][a-z0-9._-]{2,19}$/.test(u)) return toast('اسم المستخدم: حروف إنجليزي وأرقام، من 3 لـ 20');
    if (!/^\d{4}$/.test(k)) return toast('الباسورد لازم 4 أرقام');
    if (k !== k2) return toast('الباسوردين مش زي بعض');
    if (online()) {   // the sheet makes the account (it checks the name and the number against every account)
      const b = $('[data-act=register]'); busyBtn(b, BKW('بيسجّل في الشيت…')); let r;
      try { r = await SYNC.authOp('register', { u, name, emp, phone, ph: await pinHash(u, k) }); } catch (e) { busyBtn(b, ''); return toast('التسجيل محتاج نت. جرّب تاني لما يبقى فيه نت'); }
      busyBtn(b, '');
      if (!r.ok) return toast(r.err === 'taken' ? 'اسم المستخدم ده مش متاح، اختار غيره' : r.err === 'phone' ? 'الرقم ده عليه حساب. ادخل بيه، ولو ناسي الباسورد دوس "نسيت الباسورد"' : r.err === 'busy' ? 'فيه حسابات كتير مستنية الأدمن. كلّمه الأول' : 'راجع البيانات وجرّب تاني');
      putUsers(r.users); S.me = u; S.ui.here = [...new Set([...(S.ui.here || []), u])]; audit('user', u, 'تسجيل', '', name, curDay()); await saveNow(); V = { v: 'home' }; return render();
    }
    await pull($('[data-act=register]'));   // the name and the number are checked against every account, also on a new phone
    if (S.users[u] || u === ADM() || (S.gone && S.gone[L.uhash(u)])) return toast('اسم المستخدم ده مش متاح، اختار غيره');
    if (phoneKey(adminPhone()) === phone || findAccounts(phone).length) return toast('الرقم ده عليه حساب. ادخل بيه، ولو ناسي الباسورد دوس "نسيت الباسورد"');
    REPO.accounts.register({ u, name, emp, phone, ph: await pinHash(u, k) });
    S.me = u; S.ui.here = [...new Set([...(S.ui.here || []), u])]; audit('user', u, 'تسجيل', '', name, curDay()); await saveNow(); V = { v: 'home' }; render(); SYNC.run(false);
  }
  let PICK = null; // accounts that matched the phone number and the password (the user chooses one)
  async function doLogin() {
    const idf = (($('#lu') || {}).value || '').trim(), k = L.normNum((($('#lp') || {}).value || '').trim()); V.lu = idf;
    if (!idf) return toast('اكتب اسم المستخدم أو رقم الموبايل');
    if (!/^\d{4}$/.test(k)) return toast('الباسورد 4 أرقام');
    const clr = () => { const p = $('#lp'); if (p) p.value = ''; };
    if (online()) {
      const b = $('[data-act=login]'), la = findAccounts(idf);
      if (la.length && la.every(x => lockOf(x.u))) { await pull(b); if (la.every(x => lockOf(x.u))) return lockedBox(la[0].u); }   // locked on this phone: maybe the admin opened it already
      busyBtn(b, BKW('بيتأكد من الشيت…')); let r = null;
      try { r = await SYNC.authOp('login', { idf, pin: k }); } catch (e) { r = null; }   // no network: the accounts on this phone
      busyBtn(b, '');
      if (r && (r.ok || r.err === 'wait')) { putUsers(r.users); save(); }
      if (r && r.ok) { await pull(b); const ok = r.users.map(x => S.users[x.u]).filter(Boolean); return ok.length > 1 ? pickBox(ok) : loginAs(ok[0].u); }
      if (r && r.err === 'wait') { S.me = r.users[0].u; S.ui.here = [...new Set([...(S.ui.here || []), S.me])]; save(); return render(); }
      if (r && r.err === 'locked') { clr(); const a = findAccounts(idf); return lockedBox(a.length === 1 ? a[0].u : ''); }
      if (r && r.err === 'pin') { clr(); return toast('الباسورد غلط' + leftTxt(r.left)); }
      if (r && r.err === 'stopped') return toast('الموبايل ده متوقف من الأدمن. كلّمه.');
      if (r && r.err === 'admdev') return toast('الموبايل ده بتاع الأدمن. استخدم موبايلك');
      if (r && r.err !== 'nouser') return toast('مقدرش يدخل: ' + r.err);
      if (r && !findAccounts(idf).length) return toast('مفيش حساب بالاسم أو الرقم ده');
    }
    // no network (or the sheet doesn't know the account yet): the passwords already on this phone
    const acc = findAccounts(idf);
    if (!acc.length) { const st = SYNC.status(); return toast(st.linked && st.err && st.net ? 'الحساب لسه منزلش على الموبايل ده ومفيش نت. جرّب تاني لما يبقى فيه نت' : 'مفيش حساب بالاسم أو الرقم ده'); }
    const open = acc.filter(x => !lockOf(x.u)); if (!open.length) return lockedBox(acc[0].u);
    const known = open.filter(x => x.ph); if (!known.length) return toast('مفيش نت. أول دخول لحسابك على الموبايل ده محتاج نت');
    const ok = []; for (const x of known) if (x.ph === await pinHash(x.u, k)) ok.push(x);
    if (!ok.length) { clr(); const left = offWrong(known.map(x => x.u)); return left ? toast('الباسورد غلط' + leftTxt(left)) : lockedBox(known[0].u); }
    REPO.accounts.clearTries(ok.map(x => x.u));
    okTry(); save();
    return ok.length > 1 ? pickBox(ok) : loginAs(ok[0].u);
  }
  function loginAs(u) {
    closeModal(); PICK = null; S.me = u; S.ui.here = [...new Set([...(S.ui.here || []), u])]; VDAY = null; V = { v: 'home' }; save(); render();
    const x = me(); if (x && !isPending(x)) { setTimeout(pushInit, 1500); toast('أهلاً ' + (isAdmin() ? x.name : firstName(x.name))); if (isAdmin() || x.role === 'eng') publishSeed(); }
  }
  // forgot the password: a request goes to the admin, he sends a code on WhatsApp, the code + a new password open the account
  function vForgot() {
    // sent: the request went to the server. Its answer says nothing about the account (the same for every text typed), so the screen shows what was typed and asks for the user name
    const sent = V.finfo, u = sent || (V.fu && S.users[V.fu]);
    let h = `<main class="wrap auth"><img class="logoimg" src="img/icon.webp" alt=""><h1 class="center" style="margin:0">نسيت الباسورد</h1>`;
    if (!u) return h + `<p class="center mute">اكتب اسم المستخدم أو رقم الموبايل اللي سجلت بيه. هيوصل طلب للأدمن، وهو هيبعتلك كود على الواتساب.</p>
      <div class="card"><label class="lab">اسم المستخدم أو رقم الموبايل</label><input class="in" id="fu" dir="ltr" autocapitalize="off" value="${esc(V.lu || '')}"><button class="btn pen wide" data-act="forgot1">كمّل</button></div><button class="btn wide" data-act="tolog">رجوع للدخول</button></main>`;
    const msg = sent ? `السلام عليكم، أنا ${sent.id || 'صاحب حساب'} على AG Survey.\nنسيت الباسورد، محتاج كود.` : `السلام عليكم، أنا ${u.name} على AG Survey (${u.u}).\nنسيت الباسورد، محتاج كود.`;
    const lead = sent
      ? `الطلب اتبعت للأدمن${sent.id ? ` (<bdi dir="ltr">${esc(sent.id)}</bdi>)` : ''}. لو الاسم أو الرقم مظبوط هيبعتلك كود 4 أرقام على الواتساب. لو مفيش حاجة وصلتك، قول للأدمن اسم المستخدم بتاعك.`
      : `حساب ${esc(firstName(u.name))} · اتبعت طلب للأدمن. هيبعتلك كود 4 أرقام على الواتساب على رقمك <bdi dir="ltr">${esc(String(u.phone || '').replace(/^(\d{3})\d+(\d{3})$/, '$1•••••$2'))}</bdi>.`;   // (this phone's own account: its own data)
    // the user name goes in the box next to the code: a person who typed the phone number does not have it (the admin sends it with the code)
    const who = sent ? `<label class="lab" style="margin-top:12px">اسم المستخدم</label><input class="in" id="fn" dir="ltr" autocapitalize="off" autocomplete="username" value="${esc(sent.u)}">${sent.u ? '' : '<p class="mute" style="margin:4px 0 0">لو كتبت رقم الموبايل، اكتب هنا اسم المستخدم. الأدمن بيبعته مع الكود.</p>'}` : '';
    return h + `<p class="center mute">${lead}</p>
      <div class="card">${adminPhone() ? waA(adminPhone(), msg, 'كلّم الأدمن على الواتساب', 'wide') : ''}${who}
      <label class="lab" style="margin-top:12px">الكود اللي وصلك</label><div class="pinrow"><input id="fc" inputmode="numeric" maxlength="4" autocomplete="one-time-code"></div>
      <label class="lab">الباسورد الجديد (4 أرقام)</label>${pinIn('fk')}${pinIn('fk2', 'تأكيد')}
      <button class="btn pen wide" data-act="forgot2">غيّر الباسورد وادخل</button><p class="mute" style="margin:10px 0 0" data-sync>${syncLine()}</p></div><button class="btn wide" data-act="tolog">رجوع للدخول</button></main>`;
  }
  async function forgot1() {
    const idf = (($('#fu') || {}).value || '').trim(); V.lu = idf; if (!idf) return toast('اكتب اسم المستخدم أو رقم الموبايل');
    if (online()) {
      const b = $('[data-act=forgot1]'); busyBtn(b, 'بيدوّر على حسابك…'); let r;
      try { r = await SYNC.authOp('forgot', { idf }); } catch (e) { busyBtn(b, ''); return toast('محتاج نت عشان الطلب يوصل للأدمن'); }
      busyBtn(b, '');
      if (!r.ok) return toast(r.err === 'many' ? 'الرقم ده عليه أكتر من حساب. اكتب اسم المستخدم' : r.err === 'nouser' ? 'مفيش حساب بالاسم أو الرقم ده' : 'مقدرش: ' + (r.err || ''));   // (only a script that is not updated still says `nouser` or `many`; the new one never does)
      // (a script that is not updated yet still answers with the account's real name and phone, and `nouser` / `many`: the two shapes both work here, because nothing of `r.users` is read or shown)
      // id: the typed text as the script gives it back (trimmed, lower case; nothing when it is long or has a control character); u: the user name when what was typed looks like one
      const id = idf.length <= 40 && !/[\u0000-\u001f]/.test(idf) ? idf.toLowerCase() : '';
      V.fu = ''; V.finfo = { id, u: /^[a-z][a-z0-9._-]{2,19}$/.test(id) ? id : '' }; return render();
    }
    let c = findAccounts(idf); if (!c.length) { await pull($('[data-act=forgot1]'), 'بيدوّر على حسابك…'); c = findAccounts(idf); }
    if (!c.length) return toast('مفيش حساب بالاسم أو الرقم ده');
    if (c.length > 1) return toast('الرقم ده عليه أكتر من حساب. اكتب اسم المستخدم');
    const u = c[0].u;
    if (REPO.accounts.askReset(u)) { save(); SYNC.run(false); }   // a code already sent stays good
    V.fu = u; render();
  }
  async function forgot2() {
    if (lockedOut()) return;
    const sent = V.finfo, v = id => L.normNum((($('#' + id) || {}).value || '').trim()), c = v('fc'), k = v('fk'), k2 = v('fk2');
    const u = sent ? (($('#fn') || {}).value || '').trim().toLowerCase() : V.fu;   // a request sent to the server: the user name is the one typed in its box (the answer never gave it; the password is hashed with it)
    if (online() && sent) {   // the sheet checks the admin's code
      if (!u) return toast('اكتب اسم المستخدم. الأدمن بيبعته مع الكود');
      if (!/^\d{4}$/.test(c)) return toast('اكتب الكود اللي وصلك (4 أرقام)');
      if (!/^\d{4}$/.test(k)) return toast('الباسورد الجديد 4 أرقام'); if (k !== k2) return toast('الباسوردين مش زي بعض');
      const b = $('[data-act=forgot2]'); busyBtn(b, 'بيتأكد من الكود…'); let r;
      try { r = await SYNC.authOp('reset', { u, code: c, ph: await pinHash(u, k) }); } catch (e) { busyBtn(b, ''); return toast('محتاج نت عشان يتأكد من الكود'); }
      busyBtn(b, '');
      if (!r.ok) return toast(codeErr(r));
      putUsers(r.users); V.finfo = null; save(); await pull(b);
      audit('user', u, 'الباسورد', '', 'اتغير بكود من الأدمن', curDay()); loginAs(u); SYNC.run(false); return toast('اتغير الباسورد');
    }
    if (!S.users[u]) return sent ? toast('محتاج نت عشان يتأكد من الكود') : undefined;   // (the account is not on this phone: only the server can check the code)
    if (!/^\d{4}$/.test(c)) return toast('اكتب الكود اللي وصلك (4 أرقام)');
    if (!/^\d{4}$/.test(k)) return toast('الباسورد الجديد 4 أرقام'); if (k !== k2) return toast('الباسوردين مش زي بعض');
    await pull($('[data-act=forgot2]'));
    const r = await useCode(u, 'reset', c); if (r !== true) { if (r === CODE_BAD) wrongTry(); return toast(r); }
    okTry(); const x = S.users[u]; REPO.accounts.resetPassword(u, x, await pinHash(u, k), curDay()); loginAs(u); SYNC.run(false); toast('اتغير الباسورد');
  }
  // a code the admin sent: true, or why it can't be used. It works once, for 3 days, 5 wrong tries at most.
  const CODE_BAD = 'الكود غلط';
  const codeErr = r => r.err === 'code' ? CODE_BAD + (r.left ? ` (فاضل ${r.left})` : '') : r.err === 'old' ? 'الكود ده قديم. اطلب كود جديد من الأدمن' : r.err === 'used' ? 'الكود ده اتقفل بعد 5 محاولات غلط. اطلب كود جديد' : r.err === 'nocode' ? BKW('الكود لسه موصلش للشيت. اتأكد إن الأدمن بعته وجرّب تاني') : r.err === 'stopped' ? 'الموبايل ده متوقف من الأدمن' : r.err === 'admdev' ? 'الموبايل ده بتاع الأدمن. استخدم موبايلك' : r.err === 'nouser' ? 'الحساب ده مش موجود' : 'مقدرش: ' + r.err;
  async function useCode(u, p, k) {
    const c = S.ucode[u];
    if (!c || c.p !== p) return 'الكود لسه موصلش للموبايل. اتأكد إن الأدمن بعته وإن فيه نت، وجرّب تاني';
    if (Date.now() - c.t > 3 * 864e5) return 'الكود ده قديم. اطلب كود جديد من الأدمن';
    const T = S.ui.ctry = S.ui.ctry || {}, n = T[u + c.t] || 0;
    if (n >= 5) return 'الكود ده اتقفل بعد 5 محاولات غلط. اطلب كود جديد';
    if (!c.h) return BKW('الكود ده بيتفحص على الشيت بس. اتأكد إن فيه نت وجرّب تاني، أو اطلب كود جديد');   // a code sent to a second admin phone without its hash (nh): only the backend can compare it, so no wrong try is counted
    if (c.h !== await codeHash(u, c.t, k)) { T[u + c.t] = n + 1; save(); return CODE_BAD; }
    REPO.accounts.codeUsed(u); return true;
  }
  // a new account waits for the admin
  function vWait() {
    const u = me(), ap = adminPhone(), msg = `السلام عليكم، أنا ${u.name}، سجلت على AG Survey.\nاسم المستخدم: ${u.u}\nالموبايل: ${u.phone}\nمحتاج كود التفعيل.`;
    return top('AG Survey', esc(u.name)) + `<main class="wrap"><div class="card"><h3 style="margin:0 0 6px">حسابك مستني التفعيل</h3>
      <p class="mute" style="margin-top:0">عشان محدش يدخل باسم حد تاني، الأدمن بيفعّل كل حساب جديد بنفسه. هيبعتلك كود 4 أرقام على الواتساب على رقمك <bdi dir="ltr">${esc(u.phone)}</bdi>.</p>
      ${ap ? waA(ap, msg, 'ابعت للأدمن على الواتساب', 'wide') : ''}
      <label class="lab" style="margin-top:14px">كود التفعيل</label><div class="pinrow"><input id="ac" inputmode="numeric" maxlength="4" autocomplete="one-time-code"></div>
      <button class="btn pen wide" data-act="activate">فعّل</button><p class="mute" style="margin:10px 0 0" data-sync>${syncLine()}</p></div>
      <div class="card"><h3 style="margin:0 0 6px">الأدمن فعّلك من غير كود؟</h3><p class="mute" style="margin-top:0">اكتب الباسورد بتاعك وادخل.</p>
      <div class="pinrow"><input id="awp" type="password" inputmode="numeric" maxlength="4" autocomplete="current-password"></div><button class="btn wide" data-act="waitlogin">ادخل</button></div>
      <button class="btn wide" data-act="logout">خروج</button></main>`;
  }
  // activated by the admin without a code: the sheet checks the password and gives this phone its card
  async function waitLogin() {
    const k = L.normNum((($('#awp') || {}).value || '').trim()); if (!/^\d{4}$/.test(k)) return toast('الباسورد 4 أرقام');
    const b = $('[data-act=waitlogin]'); busyBtn(b, BKW('بيتأكد من الشيت…')); let r;
    try { r = await SYNC.authOp('login', { idf: S.me, pin: k }); } catch (e) { busyBtn(b, ''); return toast('مفيش نت. جرّب تاني لما يبقى فيه نت'); }
    busyBtn(b, ''); const p = $('#awp'); if (p) p.value = '';
    if (r.ok) { putUsers(r.users); save(); WAITING = false; V = { v: 'home' }; render(); SYNC.run(false); setTimeout(pushInit, 1500); return toast('اتفعّل حسابك. أهلاً ' + firstName(me().name)); }
    if (r.err === 'wait') return toast('الأدمن لسه مفعّلش حسابك');
    if (r.err === 'pin') return toast('الباسورد غلط' + leftTxt(r.left));
    if (r.err === 'locked') return lockedBox(S.me);
    return toast('مقدرش: ' + r.err);
  }
  async function doActivate() {
    if (lockedOut()) return;
    const k = L.normNum((($('#ac') || {}).value || '').trim()); if (!/^\d{4}$/.test(k)) return toast('الكود 4 أرقام');
    if (online()) {   // the sheet checks the code and gives this phone its card
      const x = me(); if (!x) return render();
      const b = $('[data-act=activate]'); busyBtn(b, 'بيتأكد من الكود…'); let r;
      try { r = await SYNC.authOp('activate', { u: x.u, code: k }); } catch (e) { busyBtn(b, ''); return toast('التفعيل محتاج نت. جرّب تاني لما يبقى فيه نت'); }
      busyBtn(b, '');
      if (r.err === 'done') { await pull(b); render(); return toast('حسابك اتفعّل. ادخل بالباسورد'); }
      if (!r.ok) return toast(codeErr(r));
      putUsers(r.users); audit('user', x.u, 'تفعيل الحساب', '', 'بكود الواتساب', curDay()); save(); render(); SYNC.run(false); return toast('اتفعّل حسابك. أهلاً ' + firstName(x.name));
    }
    await pull($('[data-act=activate]'));
    const u = me(); if (!u) return render(); if (!isPending(u)) { render(); return toast('حسابك اتفعّل'); }
    const r = await useCode(u.u, 'act', k); if (r !== true) { if (r === CODE_BAD) wrongTry(); return toast(r); }
    okTry(); REPO.accounts.activate(u, curDay()); save(); render(); SYNC.run(false); toast('اتفعّل حسابك. أهلاً ' + firstName(u.name));
  }
  // the account card in the settings: password, a request to change the name / number
  function pinBox() { modal(`<h3>تغيير الباسورد</h3><label class="lab">الباسورد الحالي</label>${pinIn('po')}<label class="lab">الباسورد الجديد</label>${pinIn('pn')}${pinIn('pn2', 'تأكيد')}<div class="btns"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="pinok">غيّر</button></div>`); }
  async function pinOk() {
    if (lockedOut()) return;
    const v = id => L.normNum((($('#' + id) || {}).value || '').trim()), o = v('po'), n = v('pn'), n2 = v('pn2'), u = me();
    if (!u || u.ph !== await pinHash(u.u, o)) { wrongTry(); return toast('الباسورد الحالي غلط'); }
    if (!/^\d{4}$/.test(n)) return toast('الباسورد الجديد 4 أرقام'); if (n !== n2) return toast('الباسوردين مش زي بعض'); if (n === o) return toast('ده نفس الباسورد');
    okTry(); await pull($('[data-act=pinok]'));
    const x = me(); if (!x) return closeModal(); const nh = await pinHash(x.u, n);
    if (online()) {   // the sheet checks the old password itself (the phone's word that it was right is not enough) and logs the person out of his other phones
      const b = $('[data-act=pinok]'); busyBtn(b, BKW('بيتأكد من الشيت…')); let r = null;
      try { r = await SYNC.authOp('chpw', { u: x.u, pin: o, ph: nh }); } catch (e) { r = null; }
      busyBtn(b, '');
      if (!r) return toast('محتاج نت عشان تغيّر الباسورد');
      if (!r.ok) return toast(r.err === 'pin' ? 'الباسورد الحالي غلط' + leftTxt(r.left) : r.err === 'locked' ? 'الحساب مقفول، كلّم الأدمن' : r.err === 'stopped' ? 'الموبايل ده متوقف من الأدمن. كلّمه.' : 'مقدرش يغيّر الباسورد: ' + r.err);
      putUsers(r.users); audit('user', x.u, 'الباسورد', '', 'اتغير', curDay()); save(); closeModal(); toast('اتغير الباسورد. باقي موبايلاتك هتطلب الباسورد الجديد'); SYNC.run(false); return;
    }
    REPO.accounts.setPassword(x, nh, curDay());   // not linked to a sheet: only this phone knows the password
    save(); closeModal(); toast('اتغير الباسورد'); SYNC.run(false);
  }
  const PROF = [['name', 'الاسم'], ['emp', 'الرقم الوظيفي'], ['phone', 'الموبايل']];
  function profBox() {
    const u = me(), q = S.uprof[u.u], v = q && q.st === 'wait' ? q : u;
    modal(`<h3>تعديل بياناتك</h3><p class="mute" style="margin-top:0">التعديل بيروح للأدمن، وبيتغير لما يوافق.</p>
      <label class="lab">الاسم بالكامل</label><input class="in" id="qn" value="${esc(v.name)}">
      <div class="two" style="margin-top:10px"><div><label class="lab">الرقم الوظيفي</label><input class="in" id="qe" inputmode="numeric" value="${esc(v.emp || '')}"></div><div><label class="lab">رقم الموبايل</label><input class="in" id="qp" inputmode="tel" dir="ltr" value="${esc(v.phone || '')}"></div></div>
      <div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">إلغاء</button>${q && q.st === 'wait' ? '<button class="btn danger" data-act="profcancel">الغي الطلب</button>' : ''}<button class="btn pen" data-act="profok">ابعت للأدمن</button></div>`);
  }
  function profOk() {
    const u = me(), name = (($('#qn').value || '').trim()).replace(/\s+/g, ' '), emp = L.normNum(($('#qe').value || '').trim()), phone = phoneKey($('#qp').value);
    if (name.length < 3) return toast('اكتب الاسم بالكامل'); if (!emp) return toast('اكتب الرقم الوظيفي'); if (!/^01\d{9}$/.test(phone)) return toast('رقم الموبايل لازم 11 رقم ويبدأ بـ 01');
    if (name === u.name && emp === String(u.emp || '') && phone === phoneKey(u.phone)) return toast('مفيش حاجة اتغيرت');
    if (phone !== phoneKey(u.phone) && (findAccounts(phone).some(x => x.u !== u.u) || phone === phoneKey(adminPhone()))) return toast('الرقم ده عليه حساب تاني');
    REPO.accounts.requestProfile(u.u, { name, emp, phone }); save(); closeModal(); render(); SYNC.run(false); toast('اتبعت للأدمن');
  }
  // ---------------- the admin: accounts and requests ----------------
  function pendingReqs() {
    const out = [];
    for (const u of Object.values(S.users)) if (isPending(u)) out.push({ k: 'act', u, t: u.at || 0 });
    for (const [id, r] of Object.entries(S.ureq || {})) if (r && S.users[id]) out.push({ k: 'reset', u: S.users[id], r, t: r.t || 0 });
    for (const [id, q] of Object.entries(S.uprof || {})) if (q && q.st === 'wait' && S.users[id]) out.push({ k: 'prof', u: S.users[id], q, t: q.t || 0 });
    return out.sort((a, b) => b.t - a.t);
  }
  const nReqs = () => isAdmin() ? pendingReqs().length : 0;
  function vUsers() {
    const reqs = pendingReqs(), q = latinDigits(V.q || '').trim().toLowerCase(), qd = digits(q), ua = u => esc(u.u);
    let h = top('المستخدمين', `${Object.keys(S.users).length} حساب`, 'settings') + '<main class="wrap">' + devCard(); secSeen();
    if (reqs.length) {
      h += `<section class="sec"><h3>طلبات مستنية <small>${reqs.length}</small></h3>`;
      for (const x of reqs) {
        const u = x.u, sub = `<small><bdi dir="ltr">${esc(u.u)}</bdi> · <bdi dir="ltr">${esc(u.phone)}</bdi> · من ${sinceTxt(x.t)}</small>`;
        if (x.k === 'act') h += `<div class="req"><div class="nm"><b>${esc(u.name)}</b> <span class="tag new">حساب جديد</span>${sub}<small>الرقم الوظيفي ${esc(u.emp || '—')}</small>${S.ucode[u.u] && S.ucode[u.u].p === 'act' ? '<small>الكود اتبعت، مستني يكتبه</small>' : ''}</div><div class="btns"><button class="btn sm wa" data-act="ucode" data-u="${ua(u)}" data-p="act">${S.ucode[u.u] ? 'كود تاني' : 'ابعت كود التفعيل'}</button><button class="btn sm" data-act="uact" data-u="${ua(u)}">فعّل من غير كود</button><button class="btn sm danger" data-act="udel" data-u="${ua(u)}">امسح</button></div></div>`;
        else if (x.k === 'reset') h += `<div class="req"><div class="nm"><b>${esc(u.name)}</b> <span class="tag">نسي الباسورد</span>${sub}${x.r.st === 'sent' ? '<small>الكود اتبعت، مستني يستخدمه</small>' : ''}</div><div class="btns"><button class="btn sm wa" data-act="ucode" data-u="${ua(u)}" data-p="reset">${x.r.st === 'sent' ? 'كود تاني' : 'ابعت كود'}</button><button class="btn sm" data-act="ureqdel" data-u="${ua(u)}">تجاهل</button></div></div>`;
        else { const ch = PROF.filter(([f]) => String(x.q[f] ?? '') !== String(u[f] ?? ''));
          h += `<div class="req"><div class="nm"><b>${esc(u.name)}</b> <span class="tag">تعديل بيانات</span>${sub}${ch.map(([f, l]) => `<small>${l}: <s>${esc(u[f] || '—')}</s> ← <b>${esc(x.q[f])}</b></small>`).join('')}</div><div class="btns"><button class="btn sm pen" data-act="uqok" data-u="${ua(u)}">وافق</button><button class="btn sm" data-act="uqno" data-u="${ua(u)}">ارفض</button></div></div>`; }
      }
      h += '</section>';
    }
    const us = Object.values(S.users).filter(u => !q || String(u.name).toLowerCase().includes(q) || u.u.includes(q) || (qd.length >= 3 && digits(u.phone).includes(qd)))
      .sort((a, b) => (b.u === ADM()) - (a.u === ADM()) || String(a.name).localeCompare(String(b.name), 'ar'));
    h += `<div class="search"><input id="uq" placeholder="ابحث بالاسم أو الرقم" value="${esc(V.q || '')}" autocomplete="off"></div><section class="sec"><h3>كل الحسابات <small>${us.length}</small></h3>`;
    h += us.map(u => `<div class="urow"><div class="nm"><b>${esc(u.name)}</b>${isPending(u) ? ' <span class="tag new">مستني التفعيل</span>' : ''}<small><bdi dir="ltr">${esc(u.u)}</bdi> · <bdi dir="ltr">${esc(u.phone || '')}</bdi>${u.emp ? ' · ' + esc(u.emp) : ''}</small></div>
      <div class="uact">${u.u === ADM() ? '<span class="urole">أدمن · كل الصلاحيات</span>' : `<select class="in" data-role="${ua(u)}" aria-label="الوظيفة">${ROLES.map(([r, l]) => `<option value="${r}" ${roleOf(u) === r ? 'selected' : ''}>${l}</option>`).join('')}</select>`}<button class="btn sm" data-act="uedit" data-u="${ua(u)}">تعديل</button></div></div>`).join('') || '<p class="empty">مفيش حد بالاسم ده</p>';
    h += `</section><p class="mute">فني: القرايات والعينات. رئيس ورشة: وكمان توزيعة الأفراد. مهندس: وكمان كل حاجة في الآبار (بير جديد، النوع، الخانات الإجبارية، الإعدادات، التقارير، Avocet، تعديل الأيام اللي فاتت)، والصيانات والشغل والمهام. الأدمن: كل ده، وزيادة عليه المستخدمين ${BKW('والربط بالشيت')}.</p>`;
    if (isAdmin() && Object.keys(S.gone || {}).length) h += `<section class="sec"><h3>اسم مستخدم اتمسح <small>يتسجل بيه تاني</small></h3><p class="mute" style="margin:0 2px 8px">الأسماء اللي اتمسحت محفوظة متشفّرة، فاكتب الاسم زي ما كان مكتوب. لما تحرّره، أي حد يقدر يعمل حساب جديد بيه.</p><div class="two"><input class="in" id="ufree" dir="ltr" autocapitalize="off" autocomplete="off" placeholder="user name"><button class="btn" data-act="ufree">حرّر الاسم</button></div></section>`;
    return h + '</main>' + tabs('settings');
  }
  function userBox(id) {
    const u = S.users[id]; if (!u || !isAdmin()) return; const adm = u.u === ADM(), pend = isPending(u);
    modal(`<h3>${esc(u.name)}</h3><p class="mute" dir="ltr" style="margin-top:0">${esc(u.u)}</p>
      <label class="lab">الاسم بالكامل</label><input class="in" id="en" value="${esc(u.name)}">
      <div class="two" style="margin-top:10px"><div><label class="lab">الرقم الوظيفي</label><input class="in" id="ee" inputmode="numeric" value="${esc(u.emp || '')}"></div><div><label class="lab">رقم الموبايل</label><input class="in" id="ep" inputmode="tel" dir="ltr" value="${esc(u.phone || '')}"></div></div>
      ${adm ? '' : `<label class="lab" style="margin-top:10px">الوظيفة</label><select class="in" id="er">${ROLES.map(([r, l]) => `<option value="${r}" ${roleOf(u) === r ? 'selected' : ''}>${l}</option>`).join('')}</select>`}
      <div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="ueditok" data-u="${esc(u.u)}">حفظ</button></div>
      ${adm ? '' : `<div class="btns" style="margin-top:8px"><button class="btn sm wa" data-act="ucode" data-u="${esc(u.u)}" data-p="${pend ? 'act' : 'reset'}">${pend ? 'كود التفعيل' : 'كود باسورد جديد'}</button>${u.u === S.me ? '' : `<button class="btn sm danger" data-act="udel" data-u="${esc(u.u)}">امسح الحساب</button>`}</div>`}`);
  }
  function userEditOk(id) {
    const u = S.users[id]; if (!u || !isAdmin()) return;
    const name = (($('#en').value || '').trim()).replace(/\s+/g, ' '), emp = L.normNum(($('#ee').value || '').trim()), phone = phoneKey($('#ep').value), role = $('#er') ? $('#er').value : u.role;
    if (name.length < 2) return toast('اكتب الاسم'); if (!/^01\d{9}$/.test(phone)) return toast('رقم الموبايل لازم 11 رقم ويبدأ بـ 01');
    if (findAccounts(phone).some(x => x.u !== id)) return toast('الرقم ده عليه حساب تاني');
    const rc = u.u !== ADM() && role && roleOf(u) !== role ? { role, from: roleName(u), to: (ROLES.find(r => r[0] === role) || ROLES[0])[1] } : null;
    const ch = REPO.accounts.editUser(u, { name, emp, phone }, PROF, rc, curDay());
    closeModal(); if (!ch) return;
    save(); render(); toast('اتحفظ'); SYNC.run(false);
  }
  async function sendCode(id, p) {
    const u = S.users[id]; if (!u || !isAdmin()) return;
    const a = new Uint32Array(1); if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else a[0] = Math.floor(Math.random() * 1e9);
    const code = String(1000 + a[0] % 9000), t = Date.now();
    REPO.accounts.issueCode(id, p, t, await codeHash(id, t, code), curDay()); save(); render(); SYNC.run(false);
    const msg = p === 'act' ? `كود تفعيل حسابك على AG Survey: ${code}` : `كود تغيير الباسورد على AG Survey: ${code}\nاكتبه في شاشة "نسيت الباسورد".`;
    modal(`<h3>${p === 'act' ? 'كود التفعيل' : 'كود الباسورد الجديد'}</h3><p class="mute" style="margin-top:0">لـ ${esc(u.name)} · <bdi dir="ltr">${esc(u.phone)}</bdi></p><p class="bigcode" dir="ltr">${code}</p><p class="mute">ابعته له على الواتساب. الكود بيشتغل مرة واحدة، ولمدة 3 أيام.</p>${waA(u.phone, msg, 'ابعته على الواتساب', 'wide')}<div class="btns" style="margin-top:10px"><button class="btn" data-act="mclose">تمام</button></div>`);
  }
  function seedAdmin() { // the AG admin account is in the private seed, so it is there on every phone, also before the first sync
    REPO.accounts.seedAdmin(SEED.admin);   // v0.6.35: no password hash in the seed (the sheet checks it); a known one stays
  }

  // ---------------- home ----------------
  function vHome() {
    const d = viewDay();
    let h = top('AG Survey', dayLine()) + '<main class="wrap">';
    if (window.CONFIG && CONFIG.web && !S.ui.noInstall && !(window.matchMedia && matchMedia('(display-mode: standalone)').matches) && !navigator.standalone) {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      h += `<div class="banner info inst"><span>${ios ? 'عشان تثبّته على الآيفون: من Safari دوس زرار المشاركة <b>⬆</b> وبعدين <b>Add to Home Screen</b>.' : window.__installEvt ? 'تقدر تثبّت البرنامج على الكمبيوتر وتفتحه من أيقونة.' : 'تقدر تثبّته من قايمة Chrome أو Edge: <b>Install Hudhud</b>.'}</span>${!ios && window.__installEvt ? '<button class="btn sm pen" data-act="install">ثبّت</button>' : ''}<button class="ib3 xs" data-act="noinst" aria-label="اقفل">×</button></div>`;
    }
    h += cardBanner() + updBanner();
    if (isAdmin()) { const ev = secEvents(); if (ev.length) h += `<button class="banner bad wide" data-act="go" data-v="users">تنبيه أمان: ${esc(ev.map(e => e.short).join(' · '))} ← راجع</button>`; }
    if (isAdmin()) for (const m of SEED.mfd || []) { const n = mfPending(m.id).length; if (n) h += `<button class="banner info wide" data-act="mfopen" data-m="${m.id}">${n === 1 ? 'طلب' : n + ' طلبات'} تغيير بلوف في <bdi dir="ltr">${esc(m.n)}</bdi> ${n === 1 ? 'مستني' : 'مستنيين'} موافقتك ←</button>`; }
    if (isAdmin()) { const n = nReqs(); if (n) h += `<button class="banner info wide" data-act="go" data-v="users">فيه ${n === 1 ? 'طلب' : n + ' طلبات'} من المستخدمين مستني${n === 1 ? '' : 'ة'} ردك ←</button>`; }
    if (canWells() && window.AVP) h += AVP.banner();   // what the app asks about the wells (avpage.js)
    if (canWells()) h += `<div class="card"><label class="lab">اليوم اللي بتشوفه <em>(المهندس والأدمن بس يقدروا يفتحوا أيام فاتت ويعدّلوها)</em></label><input class="in" type="date" id="vday" value="${d}" max="${curDay()}"></div>`;
    else if (d !== curDay()) VDAY = null;
    if (me() && !seesFollow()) { const mine = SEED.areas.filter(a => planFor(d, a.id).staff.some(x => isMe(staffP(x)))).map(a => a.n).concat(jobsFor(d).filter(j => j.staff.some(x => isMe(staffP(x)))).map(j => j.k));
      if (mine.length) h += `<p class="mine">النهارده انت في: <b>${mine.map(esc).join(' و')}</b></p>`; }
    h += `<div class="search hsearch">${ic('search')}<input id="hq" placeholder="دوّر على بير في كل المناطق" value="${esc(V.hq || '')}" autocomplete="off" dir="ltr" enterkeyhint="search"></div>`;
    return h + `<div id="hlist">${homeBody(d)}</div></main>` + tabs('home');
  }
  // under the search box: the areas, or (while typing) the wells found in every area
  function homeBody(d) {
    if (V.hq && V.hq.trim()) return homeFind(d);
    let h = '';
    h += `<p class="homesync" data-sync>${syncLine()}</p><div class="agrid">`;
    for (const a of SEED.areas) {
      const s = areaStats(a.id, d), pct = s.total ? Math.round(s.done / s.total * 100) : 0, pl = planFor(d, a.id), todo = pl.tasks.filter(t => !t.done).length + pl.maint.length + pl.work.length;
      h += `<button class="atile" data-act="area" data-a="${a.id}"><span class="an">${esc(a.n)}</span><span class="af">${esc(a.full)}</span>
        <span class="ac"><b>${s.done}</b> من ${s.total}</span><span class="meter"><i style="width:${pct}%"></i></span>
        <span class="chips">${s.down ? `<span class="chip dn"><b>${s.down}</b> واقف</span>` : ''}${s.warn ? `<span class="chip w"><b>${s.warn}</b> تنبيه</span>` : ''}${s.dl ? `<span class="chip w">ديزل <b>${s.dl}</b></span>` : ''}${todo ? `<span class="chip"><b>${todo}</b> متابعة</span>` : ''}${unseen(d, [a.id]).length ? `<span class="chip new"><b>${unseen(d, [a.id]).length}</b> جديد</span>` : ''}</span></button>`;
    }
    return h + '</div>';
  }
  function homeFind(d) {
    const match = wellMatch(V.hq), ws = WELLS.filter(w => match(w)).sort((x, y) => L.natural(x.n, y.n));
    const vis = ws.filter(w => !w.hid), hid = ws.filter(w => w.hid);
    let h = vis.length ? `<section class="sec"><h3>${vis.length === 1 ? 'بير واحد' : vis.length + ' بير'}${vis.length > 40 ? ' <small>اكتب أكتر عشان تقلّل</small>' : ''}</h3>${vis.slice(0, 40).map(w => wellRow(w, d, { chip: 1, area: 1 })).join('')}</section>` : '';
    if (hid.length) h += `<section class="sec"><h3>آبار مش في القايمة <small>لو لقيت واحد مفتوح سجّله</small></h3>${hid.slice(0, 20).map(w => wellRow(w, d, { chip: 1, area: 1 })).join('')}</section>`;
    if (!ws.length) h += `<p class="empty">مفيش بير بالاسم ده</p>`;
    return h;
  }
  // ---------------- area ----------------
  function vArea() {
    const a = areaOf(V.a); if (!a) { V = { v: 'home' }; return vHome(); }
    const d = viewDay(), st = areaStats(a.id, d), tab = window.ADMX ? ADMX.tabOk(a.id, V.tab || 'wells') : V.tab || 'wells';
    const D = dayGet(d), tks = areaTanks(a.id), pn = pressN(a.id, d);
    const nT = tks.length, tDone = tks.filter(t => D.d[t.id] && D.d[t.id].v !== '').length;
    const chW = visibleWells(a.id).filter(w => dataCh(w).length), nC = chW.reduce((n, w) => n + dataCh(w).length, 0), cDone = chW.reduce((n, w) => { const cv = chemOf(d, w.id); return n + dataCh(w).filter(c => (cv[c] ?? '') !== '').length; }, 0);
    const pl = planFor(d, a.id), todo = pl.tasks.filter(t => !t.done).length + pl.maint.length + pl.work.length;
    const nu = unseen(d, [a.id]).length, smp = S.samples.filter(s => s.day === d && sampleArea(s) === a.id), sW = smp.filter(s => s.kind === 'W').length;
    let h = `<header class="top slim"><div class="wrap"><button class="ib" data-act="go" data-v="home" aria-label="رجوع">${ic('back')}</button><div class="tt"><h1>${esc(a.n)}</h1></div>
      <button class="fbtn ${tab === 'dt' ? 'on' : ''}" data-act="stab" data-v="dt">${ic('list')}المتابعة${nu ? `<b class="nbdg">${nu}</b>` : todo ? `<span class="fcnt">${todo}</span>` : ''}</button>${isAdmin() ? '<span class="tag" style="color:#f2f3f5;border-color:#f2f3f5">أدمن</span>' : ''}</div></header><main class="wrap">`;
    const tile = (k, label, big, sub) => `<button class="atab ${tab === k ? 'on' : ''}" data-act="stab" data-v="${k}"><span class="al">${label}</span><span class="ab">${big}</span>${sub ? `<span class="as">${sub}</span>` : ''}</button>`;
    const T = { wells: tile('wells', 'الآبار', `${st.done}/${st.total}`, st.down ? `${st.down} واقف` : ''), samples: tile('samples', 'العينات', String(smp.length), smp.length ? Object.entries(SKN).map(([k, n]) => [n, smp.filter(s => (s.kind || 'O') === k).length]).filter(([n, c], i) => c || i < 2).map(([n, c]) => `${n} ${c}`).join(' · ') : 'مفيش لسه'), press: tile('press', 'المانيفولد', pn.n ? `${pn.f}/${pn.n}` : '—', ''), diesel: tile('diesel', nC ? 'الديزل والكيميكال' : 'الديزل', nT + nC ? `${tDone + cDone}/${nT + nC}` : '—', [st.dl ? `${st.dl} ديزل تحت ${S.cfg.dieselMin}%` : '', st.cl ? `${st.cl} كيميكال ناقص` : ''].filter(Boolean).join(' · ')) };
    if (window.MEOH && MEOH.on(a.id)) { const m = MEOH.count(d); T.meoh = tile('meoh', 'الميثانول', m.n ? `${m.f}/${m.n}` : '—', ''); }
    h += `<div class="atabs">${window.ADMX ? ADMX.areaTabs(a, d, T, tile) : Object.values(T).join('')}</div>`;   // the admin's order, hidden tabs, his own tabs
    if (!editable()) h += `<div class="banner">ده يوم قديم. التعديل للمهندس والأدمن بس.</div>`;
    if (window.ADMX) h += ADMX.srcBanner(a, d);   // injectors still stopped after their source ran again: is the injection back?
    if (tab.startsWith('c:')) h += ADMX.customTab(a, d, tab.slice(2));
    else if (tab === 'wells') h += areaWells(a, d);
    else if (tab === 'press') h += areaPress(a, d);
    else if (tab === 'diesel') h += areaDiesel(a, d);
    else if (tab === 'samples') h += areaSamples(a, d);
    else if (tab === 'meoh') h += MEOH.view(a, d);
    else { h += areaDown(a, d); markSeen(d, [a.id]); }
    return h + '</main>' + tabs('home');
  }
  const TYPE_AR = { ESP: 'ESP', SRP: 'SRP', GL: 'Gas Lift', NF: 'Natural Flow', PL: 'Plunger Lift', WSW: 'WSW · مصدر مية', WIW: 'WIW · حقن مية', WTU: 'WTU · وحدة معالجة مية' };
  const tchip = t => `<span class="tc t-${t}">${t === 'GL' ? 'GL' : t}</span>`;
  function wellRow(w, d, opt) {
    opt = opt || {}; const s = wellState(w, d); const sum = s.r ? L.summary(w, s.r) : '';
    const pl = planFor(d, w.a), job = pl.maint.some(m => m.w.includes(w.id)) || pl.work.some(x => x.w === w.id);
    const tags = [opt.area ? `<span class="tag ar">${esc((areaOf(w.a) || {}).n || '')}</span>` : '', opt.chip ? tchip(w.t) : '', s.open ? `<span class="tag dn">واقف</span>` : '', w.int ? `<span class="tag int">متقطع</span>` : '', w.hid && !w.int && canWells() ? `<span class="tag hid">مخفي</span>` : '', job ? `<span class="tag job">شغل النهارده</span>` : '', opt.dist != null ? `<span class="tag">${opt.dist}</span>` : ''].join('');
    const part = !s.open && !s.done && s.p.have > 0 && !w.hid;
    let sub = !s.open && w.hid && isShut(w, d) ? (w.int ? 'دوره مقفول' : 'مقفول من زمان') + (sum ? ' · ' + esc(sum) : '') : s.open ? `${s.open.r && s.open.r !== 'SI' ? esc(s.open.r) + ' · ' : ''}من ${sinceTxt(s.open.s)}` : sum ? esc(sum) : 'مستني قراية';
    if (part) sub += ` · ناقص ${s.p.miss.map(fname).join('، ')}`;
    else if (!s.open && !s.done && s.after && !w.hid) sub += ` · محتاج قراية بعد ما رجع ${hmA(s.after)}`;
    if (!s.open) { const [s0, e0] = L.dayWindow(d, H()), dm = L.downMs(S.dt, w.id, s0, Math.min(e0, Date.now())); if (dm > 0) sub += ` · وقف ${durTxt(dm)} النهارده`; }
    return `<button class="wrow" data-act="well" data-w="${w.id}"><span class="wn">${esc(w.n)} ${tags}</span>
      <span class="ws ${s.open || sum ? '' : 'dim'}">${sub}</span>${s.ck.length ? `<span class="wa">${esc(s.ck.join(' · '))}</span>` : ''}
      <span class="wm">${part ? `<i class="mk pt" aria-label="ناقص">${s.p.have}/${s.p.need}</i>` : s.ck.length ? '<i class="mk wn">!</i>' : s.done ? `<i class="mk ok">${ic('check')}</i>` : '<i class="mk"></i>'}</span></button>`;
  }
  const MODES = [['type', 'حسب النوع'], ['route', 'ترتيب الطريق'], ['map', 'الخريطة']];
  function wellMatch(q) { q = latinDigits(q || '').trim().toUpperCase().replace(/[\s-]/g, ''); return w => !q || w.n.toUpperCase().replace(/[\s-]/g, '').includes(q) || (w.p || '').toUpperCase().replace(/[\s-]/g, '').includes(q); }
  function areaWells(a, d) {
    const mode = S.ui.mode || 'type', match = wellMatch(V.q);
    let h = `<div class="seg modes">${MODES.map(([k, l]) => `<button class="${mode === k ? 'on' : ''}" data-act="mode" data-v="${k}">${l}</button>`).join('')}</div>`;
    if (mode !== 'map') h += `<div class="search"><input id="q" placeholder="دوّر على بير" value="${esc(V.q || '')}" autocomplete="off" dir="ltr"></div>`;
    if (mode === 'map') return h + areaMap(a, d);
    return h + `<div id="wlist">${areaWellsList(a, d)}</div>`;
  }
  // the wells under the search box: typing redraws only this part, so the box and the phone's keyboard are left alone
  function areaWellsList(a, d) {
    const mode = S.ui.mode || 'type', match = wellMatch(V.q); let h = '';
    const list = WELLS.filter(w => w.a === a.id && !w.hid && match(w));
    if (mode === 'route') {
      const dn = list.filter(w => wellState(w, d).done).length;
      h += `<section class="sec"><h3>بترتيب الطريق من محطة AG <small>${dn}/${list.length}</small></h3>${list.map(w => wellRow(w, d, { chip: 1 })).join('')}</section>`;
    } else {
      const have = L.TYPE_ORDER.filter(t => WELLS.some(w => w.a === a.id && !w.hid && w.t === t)), tf = !V.q && have.includes(V.tf) ? V.tf : null;
      if (have.length > 1) h += `<div class="tfbar">${[[null, 'الكل']].concat(have.map(t => [t, t])).map(([t, l]) => `<button class="tfb${t === tf ? ' on' : ''}${t ? ' t-' + t : ''}" data-act="tf" data-v="${t || ''}">${l}</button>`).join('')}</div>`;
      for (const t of L.TYPE_ORDER) {
        if (tf && t !== tf) continue;
        const ws = list.filter(w => w.t === t).sort((x, y) => L.natural(x.n, y.n)); if (!ws.length) continue;
        const dn = ws.filter(w => wellState(w, d).done).length;
        h += `<section class="sec ts-${t}"><h3><span class="th">${tchip(t)}${TYPE_AR[t] !== t ? ' ' + esc(TYPE_AR[t]) : ''}</span> <small>${dn}/${ws.length}</small></h3>${ws.map(w => wellRow(w, d)).join('')}</section>`;
      }
    }
    if (V.q) { const hid = WELLS.filter(w => w.hid && match(w)); if (hid.length) h += `<section class="sec"><h3>آبار مش في القايمة <small>لو لقيت واحد مفتوح سجّله</small></h3>${hid.map(w => wellRow(w, d, { chip: 1 })).join('')}</section>`; }
    if (!list.length) h += `<p class="empty">مفيش بير بالاسم ده</p>`;
    return h;
  }
  // ---- map: wells of the area, the roads from the KML, and the phone's position (no internet needed)
  let POS = null, GEO = null, MAPV = null;
  let LOCT = null;
  const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
  // where is the phone: the phone's own location service (Wi-Fi + GPS) through the plugin, the WebView's as a fallback.
  // A quick rough fix first, then the GPS to sharpen it.
  async function getPos(high, maxAge, ms) {
    if (Cap && Cap.Geolocation) {
      try { return await withTimeout(Cap.Geolocation.getCurrentPosition({ enableHighAccuracy: high, timeout: ms, maximumAge: maxAge }), ms + 3000, 'timeout'); }
      catch (e) { if (!/not implemented|unimplemented/i.test(String(e && (e.message || e)))) throw e; }
    }
    if (!navigator.geolocation) throw new Error('الموبايل مش بيدّي الموقع للتطبيق');
    return withTimeout(new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: high, timeout: ms, maximumAge: maxAge })), ms + 3000, 'timeout');
  }
  async function ensurePerm() {
    if (!(Cap && Cap.Geolocation)) return;
    let st = null; try { st = await Cap.Geolocation.checkPermissions(); } catch (e) { return; } // location turned off: getCurrentPosition says so
    const ok = x => x && (x.location === 'granted' || x.coarseLocation === 'granted');
    if (ok(st)) return;
    try { st = await Cap.Geolocation.requestPermissions(); } catch (e) { }
    if (!ok(st)) throw Object.assign(new Error('permission denied'), { code: 1 });
  }
  function geoMsg(e) {
    const m = String(e && (e.message || e) || ''), c = e && e.code;
    if (c === 1 || /denied|permission/i.test(m)) return { k: 'perm', t: 'التطبيق مش واخد إذن الموقع', how: 'من إعدادات الموبايل: التطبيقات ← Hudhud ← الأذونات ← الموقع ← "السماح أثناء استخدام التطبيق"، وشغّل "استخدام الموقع الدقيق".' };
    if (c === 2 || /disabled|not enabled|unavailable|location services|provider/i.test(m)) return { k: 'off', t: 'الموقع مقفول في الموبايل', how: 'افتح "الموقع" (Location) من الشريط اللي فوق في الموبايل، وجرّب تاني.' };
    if (c === 3 || /timeout|timed out|اتأخر/i.test(m)) return { k: 'slow', t: 'الموبايل مجابش مكانه في الوقت', how: 'لو انت جوه مبنى اطلع برة أو جنب شباك، واستنى دقيقة وجرّب تاني.' };
    return { k: 'other', t: 'مشكلة في الموقع', how: m.slice(0, 140) };
  }
  // far from the area (at home, in the office): keep the map on the wells and say how far
  const farKm = () => { if (!POS || !POS.ll || !V.a) return 0; const ws = WELLS.filter(w => w.a === V.a && w.ll); if (!ws.length) return 0; const m = Math.min(...ws.map(w => L.dist(POS.ll, w.ll))); return m > 30000 ? Math.round(m / 1000) : 0; };
  function centerOnMe() {
    if (!MAPV || !POS || !POS.ll) return; const km = farKm();
    if (km) return toast(`انت على بعد ${km} كم من ${areaOf(V.a).n}. الخريطة هتمشي معاك لما توصل.`);
    MAPV.cx = POS.ll[0]; MAPV.cy = POS.ll[1]; MAPV.z = Math.max(MAPV.z, 3);
  }
  async function locate(quiet) {
    if (GEO) return; GEO = { busy: 1 }; if (!quiet) { const b = $('[data-act=mme]'); if (b) b.classList.add('busy'); if (V.v === 'area' && S.ui.mode === 'map' && !FM) drawMapOnly(); }
    const set = p => { POS = { ll: [p.coords.longitude, p.coords.latitude], acc: Math.round(p.coords.accuracy || 0), t: Date.now() }; };
    const redraw = () => { if (V.v === 'area' && S.ui.mode === 'map' && !FM) drawMapOnly(); };
    let got = false;
    try {
      await ensurePerm();
      try { set(await getPos(false, 300000, 8000)); got = true; if (!quiet) centerOnMe(); redraw(); }
      catch (e) { const g = geoMsg(e); if (g.k === 'perm' || g.k === 'off') throw e; }
      set(await getPos(true, 0, 60000)); // offline in the desert the first GPS fix can take a minute
      if (!quiet && !got) centerOnMe(); got = true;
    } catch (e) {
      const g = geoMsg(e); logErr('GPS ' + g.k + ': ' + String(e && (e.code != null ? e.code + ' ' : '') + (e && e.message || e)).slice(0, 160));
      if (!got) { POS = Object.assign({}, POS, { err: g }); if (!quiet) toast('مش قادر أجيب مكانك: ' + g.t); }
    }
    GEO = null; redraw();
    clearTimeout(LOCT); if (POS && POS.ll && !POS.err) LOCT = setTimeout(() => { if (V.v === 'area' && S.ui.mode === 'map' && !FM && !document.hidden) locate(true); }, 30000);
  }
  function stopGeo() { clearTimeout(LOCT); }
  function mapBox(a) {
    const pts = WELLS.filter(w => w.a === a.id && !w.hid && w.ll).map(w => w.ll); if (!pts.length) return null;
    let x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
    const px = (x1 - x0) * 0.08 + 0.003, py = (y1 - y0) * 0.08 + 0.003; return [x0 - px, y0 - py, x1 + px, y1 + py];
  }
  function areaMap(a, d) {
    if (!MAPV || MAPV.a !== a.id) { const b = mapBox(a); MAPV = b ? { a: a.id, b, z: 1, cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2 } : null; }
    if (!MAPV) return '<p class="empty">مفيش إحداثيات للآبار دي</p>';
    return `<div class="mapw"><div id="map">${mapSvg(a, d)}</div><div class="mapbtns"><button class="ib2" data-act="mz" data-v="1" aria-label="تكبير">+</button><button class="ib2" data-act="mz" data-v="-1" aria-label="تصغير">−</button><button class="ib2" data-act="mme" aria-label="مكاني">◎</button><button class="ib2 meas ${MAPV.meas ? 'on' : ''}" data-act="mmeas" aria-label="المسافة من مكاني لبير">📏</button><button class="ib2" data-act="mfit" aria-label="المنطقة كلها">⤢</button><button class="ib2 north" data-act="mnorth" aria-label="الشمال لفوق"><span id="ncomp" style="transform:rotate(${MAPV.rot || 0}deg)">N</span></button></div></div>
      <div id="mapinfo">${mapInfo(a, d)}</div>`;
  }
  function mapScale() { const k = Math.cos(MAPV.cy * Math.PI / 180), b = MAPV.b; return { k, base: Math.min(1000 / ((b[2] - b[0]) * k), 1000 / (b[3] - b[1])) * MAPV.z }; }
  function mapInv(sx, sy) {
    const { k, base } = mapScale(), th = (MAPV.rot || 0) * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th), dx = sx - 500, dy = sy - 500;
    const x = dx * c + dy * sn, y = -dx * sn + dy * c; return [MAPV.cx + x / (k * base), MAPV.cy - y / base];
  }
  function keepAnchor(ll, scr) { // move the map so that the point `ll` sits under the finger at `scr`
    const { k, base } = mapScale(), th = (MAPV.rot || 0) * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th), dx = scr[0] - 500, dy = scr[1] - 500;
    const x = dx * c + dy * sn, y = -dx * sn + dy * c; MAPV.cx = ll[0] - x / (k * base); MAPV.cy = ll[1] + y / base;
  }
  function mapProj() {
    const { k, base } = mapScale(), th = (MAPV.rot || 0) * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th);
    return ll => { const x = (ll[0] - MAPV.cx) * k * base, y = -(ll[1] - MAPV.cy) * base; return [500 + x * c - y * sn, 500 + x * sn + y * c]; };
  }
  function mapContent(a, d) {
    const pr = mapProj(); let g = '';
    for (const r of SEED.roads || []) g += `<polyline points="${r.map(p => pr(p).map(v => v.toFixed(1)).join(',')).join(' ')}" class="road"/>`;
    for (const w of WELLS.filter(x => x.a === a.id && !x.hid && x.ll)) {
      const [x, y] = pr(w.ll); if (x < -60 || x > 1060 || y < -60 || y > 1060) continue; const s = wellState(w, d);
      g += `<g class="wpt t-${w.t}${s.done ? ' done' : ''}${s.open ? ' down' : ''}" data-act="mw" data-w="${w.id}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16"/>${MAPV.z >= 1.5 || MAPV.sel === w.id ? `<text x="${(x + 22).toFixed(1)}" y="${(y + 7).toFixed(1)}">${esc(w.n)}</text>` : ''}</g>`;
    }
    const mw = measWell();
    if (mw) { // arrow from me to the well, with the distance in the middle
      const [x1, y1] = pr(POS.ll), [x2, y2] = pr(mw.ll), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, k = Math.max(0, (len - 24) / len);
      const ex = x1 + dx * k, ey = y1 + dy * k, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      g += `<defs><marker id="arh" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0L10,5L0,10z" class="arh"/></marker></defs><line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" class="mline" marker-end="url(#arh)"/>`;
      if (Math.abs(mx) < 3000 && Math.abs(my) < 3000) g += `<text x="${mx.toFixed(1)}" y="${(my - 14).toFixed(1)}" class="mlab">${fmtDist(L.dist(POS.ll, mw.ll))}</text>`;
    }
    if (POS && POS.ll) { const [x, y] = pr(POS.ll); g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="26" class="me-halo"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" class="me"/>`; }
    return g;
  }
  function mapSvg(a, d) { return `<svg viewBox="0 0 1000 1000" class="map" role="img" aria-label="خريطة الآبار">${mapContent(a, d)}</svg>`; }
  const measWell = () => MAPV && MAPV.meas && POS && POS.ll && MAPV.sel && WBY[MAPV.sel] && WBY[MAPV.sel].ll ? WBY[MAPV.sel] : null;
  const bearTxt = b => ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'][Math.round(b / 45) % 8];
  function fitMeToWell(w) { // show me and the well together
    if (!MAPV || !POS || !POS.ll || !w.ll || farKm()) return;
    const { k, base } = mapScale(), b1 = base / MAPV.z, span = Math.max(Math.abs(w.ll[0] - POS.ll[0]) * k, Math.abs(w.ll[1] - POS.ll[1])) * b1;
    MAPV.cx = (w.ll[0] + POS.ll[0]) / 2; MAPV.cy = (w.ll[1] + POS.ll[1]) / 2; MAPV.z = Math.max(0.5, Math.min(12, 650 / Math.max(span, 1)));
  }
  function mapInfo(a, d) {
    let h = '';
    if (MAPV.meas) {
      const w = measWell();
      h += w ? `<div class="meascard"><span class="ml">من مكانك لـ <b dir="ltr">${esc(w.n)}</b></span><span class="mv">${fmtDist(L.dist(POS.ll, w.ll))} <span class="mar">${arrow(L.bearing(POS.ll, w.ll))}</span></span><span class="ms">ناحية ${bearTxt(L.bearing(POS.ll, w.ll))} · دقة الـ GPS ${POS.acc} متر · المسافة في خط مستقيم</span></div>`
        : `<div class="meascard"><span class="ml">${POS && POS.ll ? 'اضغط على البير اللي عاوز تعرف المسافة ليه' : GEO ? 'بيحدد مكانك… من غير نت أول مرة ممكن تاخد دقيقة' : 'لسه مكانك متحددش. اضغط ◎'}</span><span class="ms">علشان تقفل المسافة اضغط 📏 تاني</span></div>`;
    }
    if (MAPV.sel && WBY[MAPV.sel]) { const w = WBY[MAPV.sel]; h += `<section class="sec"><h3>${esc(w.n)} <small>${esc(TYPE_AR[w.t])}</small></h3>${wellRow(w, d, { chip: 1, dist: POS && POS.ll && w.ll ? fmtDist(L.dist(POS.ll, w.ll)) : null })}</section>`; }
    const km = farKm();
    if (POS && POS.ll && km) h += `<div class="banner" style="margin-top:10px">مكانك اتحدد، بس انت على بعد ${km} كم من ${esc(a.n)}، فالخريطة فاضلة على الآبار. لما توصل المنطقة هتلاقي نفسك على الخريطة وأقرب آبار ليك.</div>`;
    else if (POS && POS.ll) {
      const near = WELLS.filter(w => w.a === a.id && !w.hid && w.ll).map(w => ({ w, m: L.dist(POS.ll, w.ll) })).sort((x, y) => x.m - y.m).slice(0, 6);
      h += `<section class="sec"><h3>أقرب آبار ليك <small>دقة الـ GPS ${POS.acc} متر</small></h3>${near.map(x => wellRow(x.w, d, { chip: 1, dist: fmtDist(x.m) + ' ' + arrow(L.bearing(POS.ll, x.w.ll)) })).join('')}</section>`;
    } else h += `<p class="mute" style="margin:10px 2px">${GEO ? 'بيدوّر على مكانك… لو مفيش نت، أول مرة الـ GPS ممكن ياخد لحد دقيقة، خليك في مكان مكشوف.' : POS && POS.err ? '<b>مش قادر أجيب مكانك: ' + esc(POS.err.t || POS.err) + '.</b> ' + esc(POS.err.how || '') + ' وبعدها اضغط ◎ تاني.' : 'اضغط ◎ علشان تشوف مكانك وأقرب آبار ليك.'}</p>`;
    return h;
  }
  const fmtDist = m => m < 1000 ? Math.round(m / 10) * 10 + ' م' : (m / 1000).toFixed(1) + ' كم';
  const arrow = b => ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][Math.round(b / 45) % 8];
  function drawMapOnly(noInfo) {
    const svg = $('#map svg.map'), i = $('#mapinfo'), a = areaOf(V.a); if (!svg || !a || !MAPV) return;
    svg.innerHTML = mapContent(a, viewDay()); const n = $('#ncomp'); if (n) n.style.transform = `rotate(${MAPV.rot || 0}deg)`;
    if (i && !noInfo) i.innerHTML = mapInfo(a, viewDay());
  }
  const ptAr = hd => { const m = /^Point (\d+)$/.exec(hd || ''); return m ? 'النقطة ' + m[1] : ''; };   // «Point 11» is «النقطة 11» on the phone
  // the readings of a manifold's lines, and of everything in the area's «المانيفولد» tab (with the pressures that live inside a manifold's card, pbox.js): n boxes, f written
  const linesN = (p, d) => { const x = dayGet(d).p[p.id]; return { n: p.h.length, f: p.h.filter(hd => x && (x.h[hd || '-'] ?? '') !== '').length }; };
  function pressN(aid, d) { const l = SEED.points.filter(p => p.a === aid).map(p => linesN(p, d)).concat(window.PBOX ? [PBOX.all(aid, d)] : []); return { n: l.reduce((s, x) => s + x.n, 0), f: l.reduce((s, x) => s + x.f, 0) }; }
  // the numbers on the screen after a box is written (the page is not drawn again: the keyboard stays)
  function pressCounts() {
    if (V.v !== 'area') return; const d = viewDay(), put = (s, c) => { const el = $(s); if (el && c.n) el.textContent = `${c.f}/${c.n}`; }; put('.atab[data-v=press] .ab', pressN(V.a, d));
    if (!window.PBOX || PBOX.area() !== V.a) return; const p = SEED.points.find(q => q.id === PBOX.host()); if (p) put('[data-mc=lines]', linesN(p, d)); for (const k in PBOX.NAME) put(`[data-mc=${k}]`, PBOX.count(k, d));
  }
  function areaPress(a, d) {
    const D = dayGet(d), ro = editable() ? '' : 'disabled';
    const ps = SEED.points.filter(p => p.a === a.id).sort((x, y) => x.o - y.o);
    const mb = mfdsOf(a.id).map(m => `<button class="btn wide mfbtn" data-act="mfopen" data-m="${m.id}"><span>رسمة <bdi dir="ltr">${esc(m.n)}</bdi></span><small>${canPlan() ? 'البلوف والسبريتورات' : 'البلوف'}${isAdmin() && mfPending(m.id).length ? ` · <b class="nbdg">${mfPending(m.id).length}</b> طلب` : ''}</small></button>`).join('');
    if (!ps.length) return mb + '<p class="empty">مفيش نقط ضغط في المنطقة دي</p>';
    let h = mb + `<button class="btn wa2 wide" style="margin-top:12px" data-act="pimg">${ic('share')} ابعت المانيفولد صورة</button>`; const kinds = [...new Set(ps.map(p => p.kind))];
    for (const k of kinds) {
      h += `<section class="sec"><h3>${esc(k)}</h3>`;
      for (const p of ps.filter(x => x.kind === k)) {
        const each = window.PBOX && PBOX.area() === a.id;   // this area's manifolds go out one by one too
        const box = each && PBOX.host() === p.id, sel = box && PBOX.on(a.id, V.mt) ? V.mt : '', ln = linesN(p, d);   // the two pressures of pbox.js are tabs inside their manifold; what is sent is what is on the screen
        if (each) h += `<div class="mfh"><b dir="ltr">${esc(p.n)}</b><button class="btn sm wa2" ${sel ? `data-act="pbshare" data-k="${sel}" aria-label="ابعت ${PBOX.NAME[sel]}"` : `data-act="pimg" data-p="${esc(p.id)}" aria-label="ابعت ${esc(p.n)}"`}>${ic('share')} ابعته</button></div>`;
        if (box) h += PBOX.strip(sel, d, `${ln.f}/${ln.n}`);
        if (sel) { h += PBOX.view(sel, d); continue; }
        for (const hd of p.h) {
        const x = D.p[p.id], v = x && x.h[hd || '-'];
        h += `<div class="irow"><span class="nm">${ptAr(hd) ? `${esc(ptAr(hd))} <small dir="ltr">${esc(p.n)}</small>` : each ? (hd ? `Header ${esc(hd)}` : 'الضغط') : `${esc(p.n)}${hd ? ` <small>Header ${esc(hd)}</small>` : ''}`}</span><input inputmode="decimal" data-pt="${p.id}" data-h="${esc(hd || '-')}" value="${esc(v ?? '')}" ${ro}><span class="u">psi</span></div>`;
        }
      }
      h += '</section>';
    }
    return h;
  }
  // ---------------- a manifold's drawing: the valves as they really are (the admin approves), and the engineers' try ----------------
  const mfdsOf = aid => (SEED.mfd || []).filter(m => m.a === aid);
  const mfOf = id => (SEED.mfd || []).find(m => m.id === id);
  const mfApproved = m => { const x = S.mfv && S.mfv[m.id]; return { v: MF.full(m, x && x.v), t: x ? x.t : 0, byn: x ? x.byn : '', rq: x ? x.rq : '' }; };
  const mfPending = id => Object.values(S.mfq || {}).filter(q => q.m === id && q.st === 'p').sort((a, b) => a.t - b.t);
  const mfTry = m => { const T = (S.ui.mft = S.ui.mft || {}); return MF.full(m, T[m.id] || mfApproved(m).v); };
  const VST = { OP: 'مفتوح', CL: 'مقفول' };
  const mfChList = (m, ch) => Object.keys(ch).map(id => `<bdi dir="ltr" class="vch">${esc(id)} ${ch[id] === 'OP' ? '<b class="op">OP</b>' : '<b class="cl">CL</b>'}</bdi>`).join('، ');
  // a well's oil, water and gas: its newest test (from the reports, or the one that came with the drawing), if it is flowing
  function mfRate(x) {
    const w = WBY[x.w], off = why => ({ on: false, why, oil: 0, water: 0, gas: 0 });
    if (!w) return off('مش في البرنامج');
    if (w.t === 'WIW' || w.t === 'WSW' || w.t === 'WTU') return off('مش بير زيت');
    if (w.hid) return off('مقفول (مخفي عن الفنيين)');
    if (L.openEvent(S.dt, w.id)) return off('واقف دلوقتي');
    const a = S.tests && S.tests[w.id], b = x.t, t = a && (!b || (a.d || '') >= (b.d || '')) ? a : b;
    if (!t || !((t.bfpd || 0) > 0 || (t.bopd || 0) > 0)) return off('مفيش تست');
    const oil = t.src !== 'xl' && t.bopd != null ? t.bopd : (t.bfpd || 0) * (1 - (t.wc || 0) / 100), water = Math.max(0, (t.bfpd || 0) - oil);
    return { on: true, oil, water, gas: t.gas || 0, t };
  }
  const fmtN = (x, dp) => x == null ? '' : Number(x).toLocaleString('en', { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 });
  function mfResults(m, st, ap) {
    const A = MF.alloc(m, st, mfRate), B = ap ? MF.alloc(m, ap, mfRate) : null, sn = k => (m.sinks.find(s => s.k === k) || { n: k }).n;
    const was = (k, f, dp) => { if (!B) return ''; const b = k === '_b' ? B.blocked : B.sinks[k], a = k === '_b' ? A.blocked : A.sinks[k]; return Math.abs(a[f] - b[f]) > 0.005 ? `<small>كان ${fmtN(b[f], dp)}</small>` : ''; };
    const row = (k, nm, x, cls) => { const g = x.oil + x.water; return `<tr class="${cls || ''}"><th>${nm}</th><td>${fmtN(x.oil)}${was(k, 'oil')}</td><td>${fmtN(x.water)}${was(k, 'water')}</td><td>${g ? fmtN(x.water / g * 100, 1) + '%' : ''}</td><td>${fmtN(x.gas, 3)}${was(k, 'gas', 3)}</td><td>${x.n}</td></tr>`; };
    const tot = { oil: 0, water: 0, gas: 0, n: 0 }; for (const k in A.sinks) for (const f in tot) tot[f] += A.sinks[k][f];
    let h = `<section class="sec"><h3>السبريتورات <small>من آخر تست لكل بير</small></h3><div class="mft"><table><thead><tr><th></th><th>BOPD</th><th>BWPD</th><th>W.C</th><th>MMSCFD</th><th>آبار</th></tr></thead><tbody>`;
    for (const s of m.sinks) h += row(s.k, `<bdi dir="ltr">${esc(s.n)}</bdi>`, A.sinks[s.k]);
    if (A.blocked.n || (B && B.blocked.n)) h += row('_b', 'مالهاش مخرج', A.blocked, 'bad');
    h += `<tr class="tot"><th>المجموع</th><td>${fmtN(tot.oil)}</td><td>${fmtN(tot.water)}</td><td>${tot.oil + tot.water ? fmtN(tot.water / (tot.oil + tot.water) * 100, 1) + '%' : ''}</td><td>${fmtN(tot.gas, 3)}</td><td></td></tr></tbody></table></div>`;
    if (A.blocked.n) h += `<div class="banner bad">${A.blocked.n} ${A.blocked.n === 1 ? 'بير مالوش' : 'آبار مالهاش'} مخرج بالبلوف دي: ${A.wells.filter(x => x.go.k === 'blocked').map(x => esc((WBY[x.x.w] || { n: x.x.w }).n)).join('، ')}</div>`;
    h += `</section><section class="sec"><h3>الآبار <small>كل بير رايح فين</small></h3><div class="mft"><table><thead><tr><th>البير</th><th>Inlet</th><th>رايح فين</th><th>BOPD</th><th>التست</th></tr></thead><tbody>`;
    for (const x of A.wells) {
      const w = WBY[x.x.w] || { n: x.x.w }, g = x.go;
      const to = g.k === 'flow' ? g.to.map(k => `<bdi dir="ltr">${esc(sn(k))}</bdi>`).join(' + ') + (g.to.length > 1 ? ' <small>(بالتساوي)</small>' : '')
        : g.k === 'blocked' ? '<b class="cl">مالوش مخرج</b>' : g.k === 'shut' ? `بلف الخط مقفول <small><bdi dir="ltr">${esc(g.why.join(' · '))}</bdi></small>` : `<span class="mute">${esc(g.why)}</span>`;
      h += `<tr class="${g.k === 'flow' ? '' : 'off'}"><th><bdi dir="ltr">${esc(w.n)}</bdi></th><td>${x.x.in}</td><td>${to}</td><td>${x.f.on ? fmtN(x.f.oil) : ''}</td><td>${x.f.t ? `<small>${esc(x.f.t.d ? x.f.t.d.slice(8, 10) + '/' + x.f.t.d.slice(5, 7) : '')}${x.f.t.src === 'xl' ? ' · الإكسل' : ''}</small>` : ''}</td></tr>`;
    }
    return h + '</tbody></table></div></section>';
  }
  let MFTAP = null;   // the valve tapped last (two taps on it change it)
  function mfRedraw() { const w = $('#mfw'), x = w ? w.scrollLeft : 0, y = w ? w.scrollTop : 0, sy = window.scrollY; render(); const w2 = $('#mfw'); if (w2) { w2.scrollLeft = x; w2.scrollTop = y; } window.scrollTo(0, sy); }
  function vMfd() {
    const m = mfOf(V.m); if (!m) { V = { v: 'home' }; return vHome(); }
    const eng = canPlan(), adm = isAdmin(), ap = mfApproved(m), st = eng ? mfTry(m) : ap.v, ch = MF.diff(m, ap.v, st), nch = Object.keys(ch).length;
    const z = S.ui.mfz || (window.innerWidth < 700 ? 2.4 : 1);
    let h = `<header class="top slim"><div class="wrap"><button class="ib" data-act="mfback" aria-label="رجوع">${ic('back')}</button><div class="tt"><h1><bdi dir="ltr">${esc(m.n)}</bdi></h1></div></div></header><main class="wrap mfd">`;
    h += `<p class="mute" style="margin:10px 2px 6px">البلوف زي ما هي في الموقع: ${ap.t ? `اتعدلت ${esc(L.stamp(ap.t))}${ap.byn ? ' · ' + esc(ap.byn) : ''}` : 'زي شيت الإكسل (3 ديسمبر)'}.${eng ? (adm ? ' دوس على أي بلف يتقفل أو يتفتح وتشوف الأرقام، ولما تعتمد يبقى ده الوضع عند الكل.' : ' دوس على أي بلف يتقفل أو يتفتح وتشوف الأرقام. التغيير على موبايلك بس، ولو عاوزه يتعمل ابعت طلب للأدمن.') : ''}</p>`;
    h += `<div class="mfzoom"><button class="btn sm" data-act="mfz" data-v="-1" aria-label="صغّر">−</button><button class="btn sm" data-act="mfz" data-v="0">على قد الشاشة</button><button class="btn sm" data-act="mfz" data-v="1" aria-label="كبّر">+</button></div>`;
    h += `<div class="mfwrap" id="mfw"><div class="mfin" style="width:${Math.round(z * 100)}%">${MF.svg(m, st, { mark: ch, tap: true })}</div></div>`;
    h += `<p class="mfinfo" id="mfinfo">${eng ? 'دوس مرتين على البلف عشان تقفله أو تفتحه، ودوسة واحدة بتقولك اسمه. كبّر وصغّر بصباعين. اللي عليه دايرة صفرا اتغير عن الموقع.' : 'دوس على أي بلف تعرف اسمه. كبّر وصغّر بصباعين.'}</p>`;
    if (eng && nch) h += `<div class="card mfch"><b>غيّرت ${nch === 1 ? 'بلف واحد' : nch + ' بلوف'} عن الموقع:</b> ${mfChList(m, ch)}<div class="btns" style="margin-top:10px"><button class="btn" data-act="mfreset">رجّعها زي الموقع</button>${adm ? '<button class="btn pen" data-act="mfok">اعتمد الوضع ده</button>' : '<button class="btn pen" data-act="mfask">اطلب موافقة الأدمن</button>'}</div></div>`;
    if (eng) {
      const qs = Object.values(S.mfq || {}).filter(q => q.m === m.id && (q.st === 'p' || Date.now() - (q.dt || q.t) < 7 * 864e5)).sort((a, b) => (b.st === 'p') - (a.st === 'p') || b.t - a.t);
      if (qs.length) {
        h += `<section class="sec"><h3>طلبات تغيير البلوف</h3>`;
        for (const q of qs) {
          const tg = q.st === 'p' ? '<span class="tag job">مستني الأدمن</span>' : q.st === 'ok' ? '<span class="tag">اتوافق عليه</span>' : q.st === 'no' ? '<span class="tag bad">اترفض</span>' : '<span class="tag">اتسحب</span>';
          h += `<div class="req"><div class="nm"><b>${esc(q.byn || '')}</b> ${tg}<small>${esc(L.stamp(q.t))} · ${mfChList(m, q.ch || {})}</small>${q.note ? `<small>${esc(q.note)}</small>` : ''}${q.st !== 'p' && q.dbyn ? `<small>${esc(q.dbyn)} · ${esc(L.stamp(q.dt))}</small>` : ''}</div>`;
          if (q.st === 'p') h += `<div class="btns"><button class="btn sm" data-act="mfqview" data-q="${q.id}">شوف الأرقام</button>${adm ? `<button class="btn sm pen" data-act="mfqok" data-q="${q.id}">وافق</button><button class="btn sm danger" data-act="mfqno" data-q="${q.id}">ارفض</button>` : q.by === S.me ? `<button class="btn sm" data-act="mfqdel" data-q="${q.id}">اسحب الطلب</button>` : ''}</div>`;
          h += '</div>';
        }
        h += '</section>';
      }
      h += mfResults(m, st, nch ? ap.v : null);
    }
    return h + '</main>';
  }
  // the admin: the valves as they really are from now on (from a request, or his own try)
  function mfApply(m, v, q) {
    if (!isAdmin()) return; const ap = mfApproved(m), ch = MF.diff(m, ap.v, v);
    REPO.config.approveManifold(m, MF.full(m, v), q, ap.v, ch, curDay());
    save(); render(); toast('اتعتمد. البلوف دي بقت الوضع عند الكل');
  }
  const areaTanks = aid => TANKS.filter(t => t.a === aid && (!t.w.length || t.w.some(id => WBY[id] && !WBY[id].hid)));
  function areaDiesel(a, d) {
    const D = dayGet(d), ro = editable() ? '' : 'disabled';
    const ts = areaTanks(a.id), chW = visibleWells(a.id).filter(w => dataCh(w).length);
    if (!ts.length && !chW.length) return '<p class="empty">مفيش تانكات في المنطقة دي</p>';
    if (!ts.length) return chemSection(chW, d, ro);
    const places = []; for (const t of ts) { let p = places.find(x => x.n === t.place); if (!p) places.push(p = { n: t.place, t: [] }); p.t.push(t); }
    let h = `<p class="mute" style="margin:12px 2px 0">نسبة الديزل في كل تانك من 0 لـ 100. نفس النسبة بتظهر في شاشة البير، وبتروح لشيت الديزل لوحدها.</p><section class="sec"><h3>التانكات <small>تنبيه تحت ${S.cfg.dieselMin}%</small></h3>`;
    for (const p of places) {
      const wl = p.t[0].w.map(id => WBY[id]).filter(Boolean);
      for (const [i, t] of p.t.entries()) {
        const x = D.d[t.id], v = x ? x.v : '', n = L.toNum(v), low = n != null && n < S.cfg.dieselMin;
        h += `<div class="irow"><span class="nm">${esc(p.n)}${p.t.length > 1 ? ` · تانك ${i + 1}` : ''}<small>${esc(t.code || 'من غير كود')}${t.cap ? ' · ' + t.cap.toLocaleString('en') + ' لتر' : ''}${wl.length > 1 ? ' · مشترك: ' + wl.map(w => esc(w.n)).join(' + ') : ''}</small></span><input inputmode="decimal" data-tk="${t.id}" value="${esc(v)}" class="${low ? 'low' : ''}" ${ro}><span class="u">%</span></div>`;
      }
    }
    return h + `</section><button class="btn wa2 wide" style="margin-top:12px" data-act="dimg">${ic('share')} ابعت ورقة الديزل صورة</button>` + chemSection(chW, d, ro);
  }
  function chemSection(ws, d, ro) {
    if (!ws.length) return '';
    let h = `<section class="sec"><h3>الكيميكال <small>التانك، التفويل، البراميل${canWells() ? '، الاستهلاك' : ''}</small></h3>`;
    for (const w of ws) h += `<p class="chwn">${esc(w.n)}</p>` + dataCh(w).map(c => chemBlock(w, c, d, ro)).join('');
    return h + '</section>';
  }
  // ---------------- المتابعة: people, today's maintenance, work on wells, tasks ----------------
  function staffBlock(aid, d, cs, title) {
    const pl = planFor(d, aid), ppl = pl.staff.map(staffP), y = planFor(L.addDays(d, -1), aid).staff.length;
    let h = `<div class="sblock">${title ? `<div class="sbh"><b>${esc(areaOf(aid).n)}</b><small>${ppl.length ? ppl.length + ' فرد' : ''}</small></div>` : ''}`;
    h += ppl.length ? ppl.map((e, i) => `<div class="person"><span class="pn">${esc(e.n)}${isMe(e) ? ' <span class="tag">انت</span>' : ''}</span>${e.ph ? `<a class="tel" href="tel:${esc(digits(e.ph))}" dir="ltr">${esc(e.ph)}</a>` : ''}${cs ? `<button class="ib3" data-act="stdel" data-a="${aid}" data-i="${i}" aria-label="شيل">×</button>` : ''}</div>`).join('')
      : `<p class="mute" style="margin:6px 0">لسه محدش اتوزع هنا</p>`;
    if (cs) h += `<div class="addrow"><button class="btn sm pen" data-act="stadd" data-a="${aid}">+ فرد</button>${!ppl.length && y ? `<button class="btn sm" data-act="stcopy" data-a="${aid}">زي امبارح</button>` : ''}</div>`;
    return h + '</div>';
  }
  // one box of the distribution: an area, or an extra job (سيارة الديزل، Treatment، …)
  function sbox(t, d, cs) {
    const j = t.job ? jobObj(d, t.job) : null; if (t.job && !j) return '';
    const ppl = (j ? j.staff : planFor(d, t.aid).staff).map(staffP), da = j ? `data-j="${j.id}"` : `data-a="${t.aid}"`;
    let h = `<div class="sbox${j ? ' job' : ''}"><div class="sbt"><b>${esc(j ? j.k : areaOf(t.aid).n)}</b>${ppl.length ? `<small>${ppl.length}</small>` : ''}${j && cs ? `<button class="ib3 xs" data-act="jobdel" data-j="${j.id}" aria-label="امسح الخانة">×</button>` : ''}</div>`;
    h += ppl.length ? ppl.map((e, i) => `<div class="sp"><span class="spn"><span class="spt">${esc(e.n)}${isMe(e) ? ' <span class="tag">انت</span>' : ''}</span>${e.ph ? `<a class="tel" href="tel:${esc(digits(e.ph))}" dir="ltr">${esc(e.ph)}</a>` : ''}</span>${cs ? `<button class="ib3 xs" data-act="stdel" ${da} data-i="${i}" aria-label="شيل">×</button>` : ''}</div>`).join('')
      : `<p class="mute sempty">لسه محدش</p>`;
    if (cs) h += `<button class="btn sm pen sbadd" data-act="stadd" ${da}>+ فرد</button>`;
    return h + '</div>';
  }
  const itemText = x => { const nm = id => WBY[id] ? WBY[id].n : id, it = x.it;
    return x.k === 'maint' ? MAINT[it.k] + (it.st ? ' (البير هيقف)' : '') + (it.at ? ' · ' + hmWords(it.at) : '') + ' · ' + it.w.map(nm).join('، ') + (it.n ? ' — ' + it.n : '')
      : x.k === 'work' ? nm(it.w) + ' · ' + it.k + (it.st ? ' (البير هيقف)' : '') + (it.n ? ' — ' + it.n : '') : it.x + (it.w ? ' · ' + nm(it.w) : ''); };
  function planSections(aids, d, cp, many) {
    const seen = S.ui.seen || {}, nm = id => WBY[id] ? esc(WBY[id].n) : id, ar = aid => many ? `<span class="tag">${esc(areaOf(aid).n)}</span> ` : '';
    const fresh = it => !seen[it.id] && it.by !== S.me ? ' nw' : '', del = (k, it, aid) => cp ? `<button class="ib3" data-act="pldel" data-k="${k}" data-a="${aid}" data-i="${it.id}" aria-label="امسح">×</button>` : '';
    const all = k => aids.flatMap(aid => planFor(d, aid)[k].map(it => ({ it, aid })));
    const add = k => cp ? `<button class="linkbtn" data-act="pladd" data-k="${k}"${many ? '' : ` data-a="${aids[0]}"`}>+ ${{ maint: 'صيانة', work: 'شغل على بير', tasks: 'مهمة' }[k]}</button>` : '';
    const M = all('maint'), Wk = all('work'), T = all('tasks');
    let h = `<section class="sec plan"><h3>صيانات اليوم <small>المهندس · ${M.length}</small></h3>`;
    h += M.length ? M.map(({ it, aid }) => `<div class="pitem${fresh(it)}"><span class="pt">${ar(aid)}${esc(MAINT[it.k])}${it.st ? ' · البير هيقف' : ''}${it.at ? ` · ${esc(hmWords(it.at))}` : ''}<small>${it.w.map(nm).join(' · ')}${it.n ? ' — ' + esc(it.n) : ''}</small></span>${del('maint', it, aid)}</div>`).join('') : '<p class="empty">مفيش صيانات النهارده</p>';
    h += add('maint') + `</section><section class="sec plan"><h3>شغل على الآبار <small>${Wk.length}</small></h3>`;
    h += Wk.length ? Wk.map(({ it, aid }) => `<div class="pitem${fresh(it)}"><span class="pt">${ar(aid)}${nm(it.w)} · ${esc(it.k)}${it.st ? ' · البير هيقف' : ''}<small>${it.n ? esc(it.n) : ''}</small></span>${del('work', it, aid)}</div>`).join('') : '<p class="empty">مفيش شغل على آبار النهارده</p>';
    h += add('work') + `</section><section class="sec plan"><h3>مهام مطلوبة <small>${T.filter(x => x.it.done).length}/${T.length}</small></h3>`;
    h += T.length ? T.map(({ it, aid }) => `<div class="pitem${fresh(it)}"><label class="tk"><input type="checkbox" data-task="${it.id}" data-a="${aid}" ${it.done ? 'checked' : ''} ${editable() ? '' : 'disabled'}><span class="pt">${ar(aid)}${esc(it.x)}${it.w ? ' · ' + nm(it.w) : ''}<small>${it.done ? 'خلصت · ' + esc(it.done.byn || '') + ' ' + hmA(it.done.t) : esc(it.byn || '')}</small></span></label>${del('tasks', it, aid)}</div>`).join('') : '<p class="empty">مفيش مهام النهارده</p>';
    return h + add('tasks') + '</section>';
  }
  // the distribution on المتابعة: a small card with the counts; the whole thing opens on its own page
  function staffCard(d) {
    const ids = SEED.areas.map(a => a.id), groups = areasOrdered().map(a => ({ n: a.n, k: planFor(d, a.id).staff.length, me: planFor(d, a.id).staff.some(x => isMe(staffP(x))) }))
      .concat(jobsFor(d).map(j => ({ n: j.k, k: j.staff.length, me: j.staff.some(x => isMe(staffP(x))) })));
    const tot = groups.reduce((n, g) => n + g.k, 0), mine = groups.filter(g => g.me).map(g => g.n);
    const yd = L.addDays(d, -1), copy = canStaff() && editable() && !tot && (ids.some(id => planFor(yd, id).staff.length) || jobsFor(yd).length);
    return `<button class="sec scard" data-act="go" data-v="staff"><span class="sch"><b>توزيعة الأفراد</b><small>${tot ? (tot === 1 ? 'فرد واحد' : tot === 2 ? 'فردين' : tot + (tot <= 10 ? ' أفراد' : ' فرد')) : ''}</small><span class="chev">${ic('back')}</span></span>
      ${tot ? `<span class="scl">${groups.filter(g => g.k).map(g => `<span class="scg"><b>${esc(g.n)}</b> ${g.k}</span>`).join('')}</span>` : `<span class="mute">لسه محدش اتوزع النهارده${copy ? ' · دوس هنا وخد توزيعة امبارح' : ''}</span>`}
      ${mine.length ? `<span class="scme">انت في: <b>${mine.map(esc).join(' و')}</b></span>` : ''}</button>`;
  }
  function vStaff() {
    const d = viewDay(), cs = canStaff() && editable(), ids = SEED.areas.map(a => a.id), yd = L.addDays(d, -1);
    let h = top('توزيعة الأفراد', dayLine(), 'follow') + '<main class="wrap">';
    if (!editable()) h += `<div class="banner">ده يوم قديم. التعديل للمهندس والأدمن بس.</div>`;
    h += `<button class="btn wa wide" style="margin-top:12px" data-act="stshare">${ic('share')} ابعت التوزيعة صورة على الواتساب</button>`;
    h += `<section class="sec plan"><div class="pbody"><div class="sgrid">${areasOrdered().map(a => sbox({ aid: a.id }, d, cs)).join('')}${jobsFor(d).map(j => sbox({ job: j.id }, d, cs)).join('')}${cs ? '<button class="sadd" data-act="jobadd"><b>+</b>خانة تانية<small>سيارة الديزل، Treatment…</small></button>' : ''}</div>`;
    if (cs && ids.every(id => !planFor(d, id).staff.length) && !jobsFor(d).length && (ids.some(id => planFor(yd, id).staff.length) || jobsFor(yd).length)) h += `<button class="btn wide" style="margin-top:10px" data-act="stcopyall">نفس توزيعة امبارح</button>`;
    return h + '</div></section></main>' + tabs('follow');
  }
  function vFollow() {
    const d = viewDay(), cp = canPlan() && editable(), ids = SEED.areas.map(a => a.id), now = Date.now();
    let h = top('المتابعة', dayLine()) + '<main class="wrap">';
    if (!editable()) h += `<div class="banner">ده يوم قديم. التعديل للمهندس والأدمن بس.</div>`;
    h += staffCard(d) + planSections(ids, d, cp, true) + (canPlan() ? rigHtml() : '');
    const open = WELLS.filter(w => !w.hid).map(w => ({ w, e: L.openEvent(S.dt, w.id) })).filter(x => x.e);
    const sp = downSplit(open, now);
    h += `<section class="sec"><h3>واقف دلوقتي <small>${sp.now.length}${downLost(sp.now, d, now)}</small></h3>${downRows(sp.now, d, true, now)}</section>${downCards(sp, '')}`;
    markSeen(d, ids);
    return h + '</main>' + tabs('follow');
  }
  /* the stopped wells: under 24 hours are shown; over 24 hours are behind a card with their count, and open on their own page */
  const DAY_MS = 864e5;
  function downSplit(list, now) { const r = { now: [], long: [] }; for (const x of list) (now - x.e.s > DAY_MS ? r.long : r.now).push(x); return r; }
  function downLost(list, d, now) { if (!canPlan()) return ''; const s0 = L.dayWindow(d, H())[0], v = list.reduce((a, { w, e }) => { const l = loss(w, Math.max(e.s, s0), now); return l ? { b: a.b + l.b, g: a.g + l.g } : a; }, { b: 0, g: 0 });
    return v.b > 0 || v.g > 0 ? ' · ضاع النهارده ' + [v.b > 0 ? bblTxt(v.b) : '', v.g > 0 ? gasTxt(v.g) + ' غاز' : ''].filter(Boolean).join(' و ') : ''; }
  function downRows(list, d, withArea, now, empty) {
    const s0 = L.dayWindow(d, H())[0];
    if (!list.length) return `<p class="empty">${empty || 'مفيش آبار واقفة من أقل من 24 ساعة'}</p>`;
    return list.map(({ w, e }) => `<button class="wrow" data-act="well" data-w="${w.id}"><span class="wn">${esc(w.n)} ${withArea ? `<span class="tag">${esc(areaOf(w.a).n)}</span>` : '<span class="tag dn">واقف</span>'}</span><span class="ws">${esc(e.r)}${evNote(e) ? ' · ' + esc(evNote(e)) : ''}</span><span class="wa">من ${hmA(e.s)} · بقاله ${durTxt(now - e.s)}${testOf(w) ? ' · ' + lossTxt(loss(w, Math.max(e.s, s0), now)) + ' النهارده' : ''}</span><span class="wm"></span></button>`).join('');
  }
  const DOWNS = { long: 'واقف من أكتر من 24 ساعة' };
  function downCards(sp, aid) {
    const card = k => sp[k].length ? `<button class="sec scard dcard" data-act="downs" data-k="${k}"${aid ? ` data-a="${aid}"` : ''}><span class="sch"><b>${DOWNS[k]}</b><small>${sp[k].length}</small><span class="chev">${ic('back')}</span></span></button>` : '';
    return card('long');
  }
  function vDowns() {
    const now = Date.now(), d = viewDay(), aid = V.da || '', k = 'long';
    const open = WELLS.filter(w => !w.hid && (!aid || w.a === aid)).map(w => ({ w, e: L.openEvent(S.dt, w.id) })).filter(x => x.e);
    const list = downSplit(open, now)[k].sort((x, y) => x.e.s - y.e.s);
    let h = top(DOWNS[k], (aid ? esc(areaOf(aid).n) + ' · ' : '') + dayLine(), 'follow');
    if (aid) h = h.replace('data-act="go" data-v="follow"', `data-act="area" data-a="${esc(aid)}" data-t="dt"`);
    h += `<main class="wrap"><section class="sec"><h3>${DOWNS[k]} <small>${list.length}${downLost(list, d, now)}</small></h3>${downRows(list, d, !aid, now, 'مفيش')}</section></main>`;
    return h + tabs('follow');
  }
  // Rig & Rigless from the newest engineering report (engineers and the admin): one card in المتابعة, a page with a row per
  // rig / job (the rig and the well), and a page for each row with the details
  const rigE = () => { const days = Object.keys(S.eng || {}).sort(); return days.length ? S.eng[days[days.length - 1]] : null; };
  const rigEn = (v, cls) => `<span class="${cls || ''}" dir="auto">${esc(v)}</span>`;   // the report's English text keeps its own direction
  const RIGK = { wo: 'Work Over', drill: 'Drilling', next: 'Drilling', rl: 'Rigless' };
  function rigItems(E) {
    const it = [];
    E.wo.forEach((x, i) => it.push({ k: 'wo', i, rig: x.rig, ws: [{ n: x.n, i: x.i }], job: x.job, sub: x.rel ? 'التسليم المتوقع ' + arDay(x.rel) : '' }));
    E.drill.forEach((x, i) => it.push({ k: 'drill', i, rig: x.rig, ws: x.well ? [{ n: x.well }] : [], job: '', sub: '' }));
    if (E.dnext.length) it.push({ k: 'next', i: 0, rig: '', ws: [], job: '', title: 'الآبار الجاية للحفر · ' + E.dnext.length, sub: '' });
    E.rigless.forEach((x, i) => it.push({ k: 'rl', i, rig: '', ws: x.ws, job: x.job || x.what, sub: '' }));
    return it;
  }
  function rigHtml() {
    const E = rigE();
    if (!E) return `<div class="sec scard rgcard"><span class="sch"><span class="rgct"><b>Rig & Rigless</b><small>لسه مفيش تقرير هندسية</small></span></span></div>`;
    return `<button class="sec scard rgcard" data-act="go" data-v="rig"><span class="sch"><span class="rgct"><b>Rig & Rigless</b><small>تقرير الهندسية ${esc(arDay(E.d))}</small></span><span class="chev">${ic('back')}</span></span></button>`;
  }
  function vRig() {
    const E = rigE();
    let h = top('Rig & Rigless', E ? 'تقرير الهندسية ' + esc(arDay(E.d)) : '', 'follow') + '<main class="wrap">';
    if (!E) return h + `<section class="sec"><p class="empty">لسه مفيش تقرير هندسية. ارفعه من الإعدادات ← تحديث من التقارير.</p></section></main>` + tabs('follow');
    const it = rigItems(E), row = x => `<button class="wrow rgrow" data-act="rigi" data-k="${x.k}" data-i="${x.i}"><span class="wn">${x.rig ? `<span class="rgr">${esc(x.rig)}</span>` : ''}${x.title ? esc(x.title) : x.ws.map(y => `<span class="rgw0">${esc(y.n)}</span>`).join('<span class="mute"> · </span>') || '<span class="mute">—</span>'}</span><span class="wm chev">${ic('back')}</span></button>`;
    for (const k of ['wo', 'drill', 'rl']) { const l = it.filter(x => RIGK[x.k] === RIGK[k]); if (l.length) h += `<section class="sec"><h3>${RIGK[k]} <small>${l.filter(x => x.k !== 'next').length}</small></h3>${l.map(row).join('')}</section>`; }
    return h + '</main>' + tabs('follow');
  }
  function vRigI() {
    const E = rigE(), k = V.rk, x = E && (k === 'wo' ? E.wo : k === 'drill' ? E.drill : k === 'rl' ? E.rigless : null);
    const y = k === 'next' ? (E && E.dnext.length ? E.dnext : null) : x && x[V.ri];
    if (!y) return vRig();
    const wl = (n, i) => i && WBY[i] ? `<button class="rgw" data-act="well" data-w="${esc(i)}">${esc(n)}</button>` : `<span class="rgw0">${esc(n)}</span>`;
    const tx = (lab, v) => v ? `<div class="rgt"><b>${lab}</b>${rigEn(v, 'rgx')}</div>` : '';
    let title, b = '';
    if (k === 'wo') {
      title = y.rig + ' · ' + y.n;
      b = `<div class="rgh"><span class="rgr">${esc(y.rig)}</span>${wl(y.n, y.i)}</div>${y.job ? `<div class="rgj">${rigEn(y.job)}</div>` : ''}${tx('النهارده', y.op)}${tx('الخطة', y.plan)}
        <p class="rgm">${[y.rel ? 'التسليم المتوقع ' + esc(arDay(y.rel)) : '', y.fm || y.pfm ? `FM <bdi dir="ltr">${esc(y.fm || '—')} → ${esc(y.pfm || '—')}</bdi>` : '', y.gain ? `زيادة متوقعة ${esc(String(y.gain))} برميل` : ''].filter(Boolean).join(' · ')}</p>
        ${y.next.length ? `<div class="rgt"><b>الآبار الجاية</b><ul class="rgn">${y.next.map(z => `<li>${wl(z.n, z.i)}${z.job ? rigEn(z.job, 'rgx') : ''}</li>`).join('')}</ul></div>` : ''}`;
    } else if (k === 'drill') {
      title = y.rig + (y.well ? ' · ' + y.well : '');
      b = `<div class="rgh"><span class="rgr">${esc(y.rig)}</span>${rigEn(y.well || '', 'rgw0')}</div>${tx('النهارده', y.done)}`;
    } else if (k === 'next') {
      title = 'الآبار الجاية للحفر';
      b = `<ul class="rgn">${y.map(v => `<li>${rigEn(v, 'rgx')}</li>`).join('')}</ul>`;
    } else {
      title = 'Rigless · ' + y.ws.map(z => z.n).join(' · ');
      b = `<div class="rgh">${y.ws.map(z => wl(z.n, z.i)).join('<span class="mute">·</span>')}</div>${y.job || y.what ? `<div class="rgj">${rigEn(y.job || y.what)}</div>` : ''}${tx('الشغل', y.op)}${tx('الخطة', y.plan)}`;
    }
    return top(`<bdi>${esc(title)}</bdi>`, RIGK[k] + ' · تقرير الهندسية ' + esc(arDay(E.d)), 'rig') + `<main class="wrap"><section class="sec rig"><div class="rgi">${b}</div></section></main>` + tabs('follow');
  }
  /* a job that stops the well: today's generator maintenance, and the other maintenance and the work on a well the engineer
     marked «البير هيقف». Its stop starts with the job's reason (the technician changes it if he wants): t the technician's
     word for it, a Avocet's (the engineer's list, and the technician's when he has no word for it, shown as l) */
  const JOBR = { 'بلوف': [null, 'Wellhead/Xtree'], Slickline: [null, 'Elective Slickline And Coil Tubing'], Wireline: ['Wireline', 'Wireline Intervention - Gauging'], 'Coil Tubing': [null, 'Elective Slickline And Coil Tubing'], 'حفار': ['Workover', 'Workover'] };
  const stops = (k, it) => k === 'maint' ? it.k === 'stop' || !!it.st : !!it.st;
  function jobPre(k, it) {
    if (k === 'maint') return it.k === 'stop' ? { t: 'Generator صيانة', a: 'Generator (Planned)', l: '', mid: it.id, o: it.n || '', src: 'maint' } : { t: null, a: 'Equipment Maintenance', l: 'صيانة', mid: it.id, o: it.n || '', src: 'maint' };
    const j = JOBR[it.k] || [null, '']; return { t: j[0], a: j[1], l: it.k, mid: it.id, o: it.n || '', src: 'job' };
  }
  const jobName = (k, it) => (k === 'maint' ? (it.k === 'stop' ? 'صيانة مولد' : 'صيانة') : it.k) + (it.at ? ' · ' + hmWords(it.at) : '');
  /* the technician's stops in an area, in the order the work goes: «محتاج يتقفل النهارده» (the jobs that stop a well, until
     its stop is written) ← «الآبار الواقفة» (stopped today or yesterday, each with «هل اشتغل؟») ← «وقفت ورجعت تشتغل
     النهارده» (so he checks his times). Only the times, from ← to: no hours. The older stops are in the area's wells list. */
  function stopLists(a, d, now) {
    const [s0, e0] = L.dayWindow(d, H()), yd = L.addDays(d, -1), y0 = L.dayWindow(yd, H())[0], T = Math.min(e0, now), act = d === curDay() && editable();
    const mine = new Set(WELLS.filter(w => w.a === a.id && !w.hid).map(w => w.id));
    const at = ts => { const pd = L.prodDay(ts, H()); return (pd === d ? '' : pd === yd ? 'امبارح ' : pd === L.addDays(d, 1) ? 'تاني يوم ' : esc(arDay(pd)) + ' ') + hmA(ts); };
    const why = e => [e.r === 'SI' ? '' : e.r === L.INTERMITTENT ? 'متقطع' : e.r, evNote(e)].filter(Boolean).map(esc).join(' · ');
    const row = (w, sub, when, btn) => `<div class="srow"><button class="srw" data-act="well" data-w="${w.id}"><span class="wn">${esc(w.n)}</span>${sub ? `<span class="ws">${sub}</span>` : ''}${when ? `<span class="wa">${when}</span>` : ''}</button>${btn || ''}</div>`;
    // 1. the jobs that stop a well, until a stop of it is written (the job's, one that started after the job was written, or the well stopped now)
    const pl = planFor(d, a.id), need = [];
    const jobs = pl.maint.filter(m => stops('maint', m)).flatMap(m => m.w.map(id => ({ k: 'maint', it: m, id }))).concat(pl.work.filter(x => stops('work', x)).map(x => ({ k: 'work', it: x, id: x.w })));
    for (const j of jobs) {
      const w = WBY[j.id]; if (!w || w.hid) continue;
      const done = S.dt.some(e => e.w === w.id && (e.mid === j.it.id || (e.s <= T && (e.e == null || e.e > T)) || (e.s >= s0 && e.s < e0 && e.s >= (j.it.t || 0) - 18e5)));
      if (!done) need.push(Object.assign({ w }, j));
    }
    let h = `<section class="sec"><h3>محتاج يتقفل النهارده <small>${need.length}</small></h3>`;
    h += need.length ? need.map(x => row(x.w, esc(jobName(x.k, x.it)) + (x.it.n ? ' · ' + esc(x.it.n) : ''), '', act ? `<button class="btn danger sm sbt" data-act="jdown" data-w="${x.w.id}" data-k="${x.k}" data-i="${x.it.id}">اتقفل</button>` : '')).join('')
      : '<p class="empty">مفيش آبار محتاجة تتقفل النهارده</p>';
    // 2. stopped today or yesterday and still stopped
    const st = S.dt.filter(e => mine.has(e.w) && e.s >= y0 && e.s <= T && (e.e == null || e.e > T)).sort((x, y) => y.s - x.s);
    h += `</section><section class="sec"><h3>الآبار الواقفة <small>${st.length}${downLost(st.map(e => ({ w: WBY[e.w], e })), d, now)}</small></h3>`;
    h += st.length ? st.map(e => row(WBY[e.w], why(e), `من ${at(e.s)} ← ${e.e ? at(e.e) : 'لسه واقف'}`, act && e.e == null ? `<button class="btn sm sbt sup" data-act="jup" data-w="${e.w}">هل اشتغل؟</button>` : '')).join('')
      : '<p class="empty">مفيش آبار واقفة من النهارده أو امبارح</p>';
    // 3. ran again today
    const bk = S.dt.filter(e => mine.has(e.w) && e.e != null && e.e >= s0 && e.e < e0).sort((x, y) => y.e - x.e);
    h += `</section><section class="sec"><h3>وقفت ورجعت تشتغل النهارده <small>${bk.length}</small></h3>`;
    h += bk.length ? bk.map(e => row(WBY[e.w], why(e), `من ${at(e.s)} ← ${at(e.e)}`)).join('') : '<p class="empty">لسه مفيش</p>';
    return h + '</section>';
  }
  function areaDown(a, d) {
    const now = Date.now(), [s0, e0] = L.dayWindow(d, H()), cp = canPlan() && editable(), cs = canStaff() && editable();
    // each section with its key: the admin hides some and puts them in his order (admx.js)
    const P = [], secs = (x, keys) => { const y = x.split('</section>').filter(t => t.trim()); keys.forEach((k, i) => P.push([k, y[i] ? y[i] + '</section>' : ''])); };
    const out = () => window.ADMX ? ADMX.orderSecs(P) : P.map(x => x[1]).join('');
    P.push(['staff', `<section class="sec plan"><h3>المتابعة · الأفراد <small>${esc(a.n)}</small></h3><div class="pbody">${staffBlock(a.id, d, cs, false)}</div></section>`]);
    secs(planSections([a.id], d, cp, false), ['maint', 'work', 'tasks']); secs(stopLists(a, d, now), ['need', 'stopped', 'back']);
    const ws = WELLS.filter(w => w.a === a.id && !w.hid);
    const sp = downSplit(ws.map(w => ({ w, e: L.openEvent(S.dt, w.id) })).filter(x => x.e), now);
    if (!canPlan()) return out();   // the technician: the older stops are in the wells list
    // the engineer and the admin: the stopped for more than a day, every stop of the day with its hours, and the hours online
    P.push(['downs', downCards(sp, a.id)]);
    const today = S.dt.filter(e => WBY[e.w] && WBY[e.w].a === a.id && e.s < e0 && (e.e == null || e.e > s0)).sort((x, y) => y.s - x.s);
    let h = `<section class="sec"><h3>وقفات النهارده <small>${today.length}</small></h3>`;
    h += today.length ? today.map(e => { const w = WBY[e.w]; return `<button class="wrow" data-act="well" data-w="${w.id}"><span class="wn">${esc(w.n)}</span><span class="ws">${esc(e.r)}${evNote(e) ? ' · ' + esc(evNote(e)) : ''}</span><span class="wa">${hmA(e.s)} ← ${e.e ? hmA(e.e) : 'لسه واقف'} · ${durTxt((e.e || now) - e.s)}${testOf(w) ? ' · ' + lossTxt(loss(w, Math.max(e.s, s0), Math.min(e.e || now, e0, now))) : ''}</span><span class="wm"></span></button>`; }).join('') : '<p class="empty">مفيش وقفات النهارده</p>';
    P.push(['today', h + '</section>']);
    h = `<section class="sec"><h3>ساعات التشغيل <small>من ${H()} الصبح لحد دلوقتي · الوقوف بالساعات الكاملة</small></h3>`;
    const rows = visibleWells(a.id).map(w => ({ w, u: L.uptime(S.dt, w.id, d, H(), now, L.hfixOf(S, d, w.id)) })).filter(x => x.u.down > 0);
    h += rows.length ? rows.map(({ w, u }) => `<div class="irow"><span class="nm">${esc(w.n)}<small>شغال ${u.up} من ${u.span} ساعة${u.fix ? ' · اتعدلت من التقرير' : ''}</small></span></div>`).join('') : '<p class="empty">كل الآبار شغالة طول الوقت لحد دلوقتي</p>';
    P.push(['hours', h + '</section>']);
    return out();
  }
  // people: pick from the people registered on the app (list + search, several at once), or type a name (phone optional)
  let PP = null; // { t: {aid}|{job}|{newJob}, sel: [user names], q, have: Set of names already in the box }
  function ppHtml(t, have) {
    PP = { t, sel: [], q: '', have: new Set(have) };
    const any = Object.values(S.users).some(u => u.u !== ADM() && !isPending(u));
    return `${any ? `<label class="lab">من المسجلين على التطبيق</label><div class="wp"><input class="in wpq" id="ppq" placeholder="ابحث بالاسم أو الرقم" autocomplete="off"><div id="pps">${ppSel()}</div><div class="wpl" id="ppl">${ppList()}</div></div>` : ''}
      <label class="lab" style="margin-top:12px">${any ? 'أو اكتب اسم مش مسجل' : 'الاسم'}</label><input class="in" id="stn" placeholder="الاسم" autocomplete="off">
      <input class="in" id="stp" inputmode="tel" dir="ltr" placeholder="رقم التليفون (اختياري)" autocomplete="off" style="margin-top:8px">`;
  }
  function ppList() {
    const q = latinDigits(PP.q).trim().toLowerCase(), qd = digits(q);
    const us = Object.values(S.users).filter(u => u.u !== ADM() && !isPending(u) && !PP.have.has(u.name) && (!q || String(u.name).toLowerCase().includes(q) || (qd.length >= 3 && digits(u.phone).includes(qd))))
      .sort((x, y) => String(x.name).localeCompare(String(y.name), 'ar'));
    return us.map(u => { const on = PP.sel.includes(u.u); return `<button type="button" class="wpi ${on ? 'on' : ''}" data-act="ppk" data-u="${esc(u.u)}"><i class="cb">${on ? ic('check') : ''}</i><b>${esc(u.name)}</b><span class="mute" dir="ltr">${esc(u.phone || '')}</span></button>`; }).join('')
      || `<p class="empty">${q ? 'مفيش حد بالاسم ده' : 'كل المسجلين موجودين هنا'}</p>`;
  }
  function ppSel() { const us = PP.sel.map(u => S.users[u]).filter(Boolean); return us.length ? `<div class="wpchips">${us.map(u => `<button type="button" class="wpc" data-act="ppk" data-u="${esc(u.u)}"><b>${esc(u.name)}</b> ✕</button>`).join('')}</div>` : ''; }
  function ppRefresh(top) { const l = $('#ppl'), x = $('#pps'); if (l) { const st = l.scrollTop; l.innerHTML = ppList(); l.scrollTop = top ? 0 : st; } if (x) x.innerHTML = ppSel(); }
  // the people chosen in the box: [] when none, null when the typed phone is wrong
  function ppPeople() {
    const out = PP.sel.map(u => S.users[u]).filter(Boolean).map(u => staffS(u.name, digits(u.phone)));
    const n = ($('#stn').value || '').trim(), ph = digits($('#stp').value);
    if (n) { if (ph && ph.replace('+', '').length < 7) { toast('رقم التليفون قصير'); return null; } if (!out.some(x => staffP(x).n === n)) out.push(staffS(n, ph)); }
    else if (ph) { toast('اكتب الاسم'); return null; }
    return out;
  }
  function staffBox(t) {
    const d = viewDay(), j = t.job ? jobObj(d, t.job) : null; if (t.job && !j) return;
    const list = j ? j.staff : planFor(d, t.aid).staff;
    modal(`<h3>${j ? 'ناس في ' + esc(j.k) : 'ناس في ' + esc(areaOf(t.aid).n)}</h3>${ppHtml(t, list.map(x => staffP(x).n))}
      <div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="stok">ضيف</button></div>`);
  }
  function staffOk() {
    const ppl = ppPeople(); if (ppl === null) return; if (!ppl.length) return toast('اختار حد أو اكتب اسم');
    const d = viewDay(), t = PP.t, j = t.job ? jobObj(d, t.job) : null; if (t.job && !j) return closeModal();
    const arr = j ? j.staff : planFor(d, t.aid).staff, add = ppl.filter(x => !arr.some(y => staffP(y).n === staffP(x).n));
    if (!add.length) return toast('موجودين بالفعل');
    if (j) REPO.plan.addJobStaff(d, j.id, add); else REPO.plan.addStaff(d, t.aid, add, areaOf(t.aid).n);
    save(); closeModal(); render(); toast(add.length > 1 ? `اتضاف ${add.length}` : 'اتضاف');
  }
  // an extra box: the job, then its people
  function jobBox() {
    modal(`<h3>خانة جديدة في التوزيعة</h3><label class="lab">الشغلانة</label><select class="in" id="jk">${JOBS.map(x => `<option>${esc(x)}</option>`).join('')}<option value="__o">شغلانة تانية…</option></select>
      <div id="jkw" hidden><input class="in" id="jko" placeholder="اسم الشغلانة" autocomplete="off" style="margin-top:8px"></div>
      ${ppHtml({ newJob: 1 }, [])}
      <div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="jobok">ضيف الخانة</button></div>`);
  }
  function jobOk() {
    const sel = $('#jk').value, k = sel === '__o' ? ($('#jko').value || '').trim() : sel; if (!k) return toast('اكتب اسم الشغلانة');
    const ppl = ppPeople(); if (ppl === null) return;
    REPO.plan.addJob(viewDay(), uid(), k, ppl);
    save(); closeModal(); render(); toast('اتضافت الخانة');
  }
  // the distribution as one picture on WhatsApp: every box under the other, so it reads clearly
  async function doStaffImage() {
    const d = viewDay(), groups = areasOrdered().map(a => ({ title: a.n, people: planFor(d, a.id).staff.map(staffP) })).concat(jobsFor(d).map(j => ({ title: j.k, job: 1, people: j.staff.map(staffP) })));
    if (!groups.some(g => g.people.length)) return toast('لسه محدش اتوزع النهارده');
    toast('بيجهز الصورة…');
    try { const jpeg = await PDF.staffImage('توزيعة الأفراد', 'يوم الإنتاج: ' + arDay(d) + ' · من ' + H() + ' الصبح', groups); await shareFile(`tawzee3_${d}.jpg`, jpeg, 'image/jpeg'); }
    catch (e) { toast('حصلت مشكلة في الصورة: ' + (e.message || e)); }
  }
  // remove a registered person completely: from every phone and from the sheet. The user name is kept only as a hash,
  // and the name and phone are wiped from everything they wrote or were written in (readings keep their values).
  function scrubUser(x) { return REPO.accounts.scrubUser(x, L.uhash(x)); }   // (the DATA layer: data/repo_accounts.js)
  // a person removed on another phone
  function onGone(h) {
    REPO.accounts.dropUsers(Object.keys(S.users).filter(u => L.uhash(u) === h));
  }
  // the web version (iPhone, computer) has no field data inside it: the Android app puts the wells' data
  // in the sheet in parts, and the web version takes it from there after the admin's private link
  const SEED_PART = 20000, WEB_URL = 'https://mohakim765.github.io/ag-survey/';
  let SEED_NEW = false;
  const seedText = () => JSON.stringify(SEED);
  function seedPart(ver, i) { if (ver !== SEED.version) return null; const t = seedText(), n = Math.ceil(t.length / SEED_PART); return i < n ? { n, i, s: t.slice(i * SEED_PART, (i + 1) * SEED_PART) } : null; }
  function onSeed(ver, i, d) {
    if (!d || typeof d.s !== 'string' || !(d.n > 0)) return;
    if (!(window.CONFIG && CONFIG.web)) { if (ver === SEED.version) S.seedPub = ver; return; }
    if (!(ver > (SEED.version || ''))) return;
    let P = STORE.seedCache.parts();
    if (!P || P.v !== ver) P = { v: ver, n: d.n, p: {} };
    P.p[i] = d.s;
    if (Object.keys(P.p).length >= P.n) {
      const t = Array.from({ length: P.n }, (_, j) => P.p[j] || '').join('');
      if (STORE.seedCache.put(t, ver)) SEED_NEW = true;
      STORE.seedCache.clearParts();
    } else STORE.seedCache.setParts(P);
  }
  function publishSeed() {
    if ((window.CONFIG && CONFIG.web) || !SYNC.url() || S.seedPub === SEED.version) return;
    const n = Math.ceil(seedText().length / SEED_PART); REPO.config.seedPublished(SEED.version, n);
    save();
  }
  // the private link: opens the web version already tied to the sheet
  const webLink = () => WEB_URL + '#link=' + btoa(unescape(encodeURIComponent(JSON.stringify(Object.assign({ u: SYNC.url() }, window.CONFIG && CONFIG.syncMove && SYNC.url() === CONFIG.syncUrl ? { m: CONFIG.syncMove } : {}))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  // people the admin asked to remove before the delete button existed (by hash only)
  const GONE0 = ['58e77434de587e52'];
  // an alert when something new reaches the area this person works in
  function checkAlerts() {
    if (!me() || isPending(me()) || FM || !modalEl.hidden || VDAY) return;
    const d = curDay(), al = S.ui.alerted || (S.ui.alerted = {}), list = unseen(d, myAreas(d)).filter(x => !al[x.it.id]); // only people placed in the area
    if (!list.length) return;
    for (const x of list) al[x.it.id] = 1; save();
    try { if (navigator.vibrate) navigator.vibrate([250, 120, 250]); } catch (e) { }
    modal(`<h3>${list.length === 1 ? 'في حاجة جديدة في المتابعة' : `في ${list.length} حاجات جديدة في المتابعة`}</h3>${list.slice(0, 6).map(x => `<div class="pitem nw"><span class="pt"><b>${esc(x.lab)}</b> · ${esc(itemText(x))}<small>${esc(areaOf(x.aid).n)}${x.it.byn ? ' · من ' + esc(x.it.byn) : ''}</small></span></div>`).join('')}
      <div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">بعدين</button><button class="btn pen" data-act="gofollow" data-a="${list[0].aid}">افتح المتابعة</button></div>`);
  }
  // ---------------- samples, inside each area ----------------
  function areaSamples(a, d) {
    const list = S.samples.filter(s => s.day === d && sampleArea(s) === a.id).sort((x, y) => y.ts - x.ts), sel = V.sw ? WBY[V.sw] : null;
    let h = '<div class="card" style="margin-top:12px"><h3 style="margin:0 0 8px">عينة جديدة</h3>';
    h += `<label class="lab">البير أو النقطة</label>${sel ? `<div class="picked">${tchip(sel.t)} <b>${esc(sel.n)}</b><button class="btn sm" data-act="sclear">غيّر</button></div>`
      : `<input class="in" id="sq" placeholder="ابحث باسم البير، زي 13 أو NEAG" value="${esc(V.sq || '')}" autocomplete="off" dir="ltr"><div id="sres">${sampleResults(a.id)}</div>`}
      <label class="lab" style="margin-top:12px">نوع العينة</label><div class="seg" id="sk">${Object.entries(SKN).map(([k, n]) => `<button type="button" class="${(V.sk || 'O') === k ? 'on' : ''}" data-act="sk" data-v="${k}">${n}</button>`).join('')}</div>
      <label class="lab" style="margin-top:12px">كومنت</label><input class="in" id="sn" placeholder="اختياري">
      <p class="mute">الوقت واسمك بيتسجلوا لوحدهم.</p><button class="btn pen wide" data-act="ssave" ${editable() ? '' : 'disabled'}>سجّل العينة</button></div>`;
    h += `<p class="h2">عينات النهارده (${list.length})</p><div class="card">${list.length ? list.map(s => { const w = WBY[s.w]; return `<div class="lrow"><span class="nm">${esc(w ? w.n : s.pt)}<small>${SKN[s.kind] || 'زيت'} · ${hmA(s.ts)} · ${esc(s.byn || '')}${s.n ? ' · ' + esc(s.n) : ''}</small></span></div>`; }).join('') : '<p class="empty">مفيش عينات لسه</p>'}</div>`;
    return h;
  }
  // ---------------- a well picker: the search box and the list under it, always both ----------------
  let WP = null; // { ws, multi, sel, q, none, first, many, onPick }
  function wpHtml(o) {
    WP = Object.assign({ multi: false, sel: [], q: '', none: '', first: '', many: false, onPick: null }, o);
    return `<div class="wp"><input class="in wpq" id="wpq" placeholder="ابحث باسم البير، زي 99 أو SWAG" autocomplete="off" dir="ltr"><div id="wps">${wpSel()}</div><div class="wpl" id="wpl">${wpList()}</div></div>`;
  }
  function wpList() {
    const q = WP.q.trim(), ws = WP.ws.filter(wellMatch(q)), on = id => WP.sel.includes(id);
    let h = '';
    if (!q && WP.none) h += `<button type="button" class="wpi none ${WP.sel.length ? '' : 'on'}" data-act="wpk" data-w="">${esc(WP.none)}</button>`;
    if (!q && WP.first) h += `<button type="button" class="wpi none ${on('__first') ? 'on' : ''}" data-act="wpk" data-w="__first">${esc(WP.first)}</button>`;
    h += ws.map(w => `<button type="button" class="wpi ${on(w.id) ? 'on' : ''}" data-act="wpk" data-w="${w.id}">${WP.multi ? `<i class="cb">${on(w.id) ? ic('check') : ''}</i>` : ''}${tchip(w.t)} <b dir="ltr">${esc(w.n)}</b>${WP.many ? `<span class="mute">${esc(areaOf(w.a).n)}</span>` : ''}${w.hid ? '<span class="mute">مخفي</span>' : ''}</button>`).join('');
    if (!ws.length) h += `<p class="empty">مفيش بير بالاسم ده</p>`;
    return h;
  }
  function wpSel() {
    if (WP.sel[0] === '__first') return `<div class="wpchips"><span class="wpc">${esc(WP.first)}</span></div>`;
    const ws = WP.sel.map(id => WBY[id]).filter(Boolean);
    if (!ws.length) return WP.multi ? '<p class="mute wph">اختار بير أو أكتر</p>' : '';
    return `<div class="wpchips">${ws.map(w => WP.multi ? `<button type="button" class="wpc" data-act="wpk" data-w="${w.id}"><b dir="ltr">${esc(w.n)}</b> ✕</button>` : `<span class="wpc"><b dir="ltr">${esc(w.n)}</b></span>`).join('')}${WP.multi && ws.length > 1 ? `<span class="mute">${ws.length} آبار</span>` : ''}</div>`;
  }
  function wpRefresh(top) { const l = $('#wpl'), x = $('#wps'); if (l) { const st = l.scrollTop; l.innerHTML = wpList(); l.scrollTop = top ? 0 : st; } if (x) x.innerHTML = wpSel(); }
  function wpPick(id) {
    if (!WP) return;
    if (WP.multi) WP.sel = WP.sel.includes(id) ? WP.sel.filter(x => x !== id) : WP.sel.concat(id);
    else WP.sel = id ? [id] : [];
    wpRefresh(); if (WP.onPick) WP.onPick();
  }
  // generator maintenance only on wells that have a generator: ESP, SRP, WSW, or a diesel tank
  const hasGen = w => !!w && (w.g ? GEN_D(w.g) : (['ESP', 'SRP', 'WSW'].includes(w.t) || tanksOf(w.id).length > 0));
  let MPA = null, MPK = null;
  function planPool(k, mk) {
    let ws = (MPA ? [MPA] : SEED.areas.map(a => a.id)).flatMap(visibleWells);
    if (k === 'maint' && mk !== 'other') ws = ws.filter(hasGen);
    return ws.sort((x, y) => L.natural(x.n, y.n));
  }
  function planBox(k, aid) {
    MPA = aid || null; MPK = k; const many = !aid;
    const t = { maint: 'صيانة اليوم', work: 'شغل على بير', tasks: 'مهمة' }[k], head = `<h3>${t}${many ? '' : ' · ' + esc(areaOf(aid).n)}</h3>`;
    const btns = `<div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="plok" data-k="${k}">حفظ</button></div>`;
    const stopQ = hide => `<div id="pstw" ${hide ? 'hidden' : ''}><label>البير هيقف؟</label>${tg2('id="pst"', false, 'أيوه، هيقف', 'لأ', 0)}<p class="mute" style="margin:4px 0 0">لو هيقف، الفني بيلاقيه في «محتاج يتقفل النهارده».</p></div>`;
    if (k === 'maint') modal(`${head}<label>نوع الصيانة</label><select class="in" id="mk">${Object.entries(MAINT).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select><p class="mute" id="mkh" style="margin:4px 0 0"></p>
      <label>الآبار</label>${wpHtml({ ws: planPool('maint', 'stop'), multi: true, many, onPick: planArea })}<div id="pla"></div>${stopQ(true)}
      <label>ملاحظة</label><input class="in" id="mn" placeholder="اختياري">${btns}`);
    if (k === 'work') modal(`${head}<label>البير</label>${wpHtml({ ws: planPool('work'), many, onPick: planArea })}<div id="pla"></div>
      <label>نوع الشغل</label><select class="in" id="pwk">${WORK.map(x => `<option>${esc(x)}</option>`).join('')}</select>${stopQ(false)}<label>ملاحظة</label><input class="in" id="pwn">${btns}`);
    if (k === 'tasks') modal(`${head}<label>المطلوب</label><input class="in" id="ptx" placeholder="مثلاً: عينة مية من البير"><label>البير <em class="mute">(لو المهمة على بير)</em></label>${wpHtml({ ws: planPool('tasks'), none: 'من غير بير', many, onPick: planArea })}<div id="pla"></div>${btns}`);
    if (k === 'maint') { const mk = $('#mk'); mk.onchange = () => { const n = WP.sel.length; WP.ws = planPool('maint', mk.value); WP.sel = WP.sel.filter(id => WP.ws.some(w => w.id === id)); wpRefresh(true); planArea(); mkHint(); if (WP.sel.length < n) toast('شلت الآبار اللي مفيهاش مولد'); }; mkHint(); }
    planArea();
  }
  function mkHint() { const h = $('#mkh'), v = ($('#mk') || {}).value, q = $('#pstw'); if (h) h.textContent = v === 'other' ? '' : v === 'stop' ? 'بتظهر آبار المولدات بس: ESP و SRP و WSW. الآبار دي بتظهر للفني في «محتاج يتقفل النهارده».' : 'بتظهر آبار المولدات بس: ESP و SRP و WSW.'; if (q) q.hidden = v !== 'other'; }
  // the area comes from the well; a task with no well needs its area, so the people there get the alert
  function planArea() {
    const el = $('#pla'); if (!el) return;
    if (MPA) { el.innerHTML = ''; return; }
    const aids = [...new Set(WP.sel.map(id => WBY[id] && WBY[id].a).filter(Boolean))];
    if (aids.length) { el.innerHTML = `<p class="autoarea">المنطقة: <b>${aids.map(a => esc(areaOf(a).n)).join('، ')}</b>${aids.length > 1 ? ' <span class="mute">(هتتوزع على متابعة كل منطقة)</span>' : ''}</p>`; return; }
    if (MPK === 'tasks') { const cur = $('#plsa') ? $('#plsa').value : ''; el.innerHTML = `<label>المنطقة <em class="mute">(عشان يوصل تنبيه للي فيها)</em></label><select class="in" id="plsa"><option value="">اختار المنطقة…</option>${SEED.areas.map(a => `<option value="${a.id}" ${a.id === cur ? 'selected' : ''}>${esc(a.n)}</option>`).join('')}</select>`; return; }
    el.innerHTML = '';
  }
  function planOk(k) {
    const d = viewDay(), aOf = id => WBY[id] ? WBY[id].a : null, done = [];
    if (k === 'maint') {
      const w = WP.sel.filter(id => WBY[id]); if (!w.length) return toast('اختار بير على الأقل');
      const mk = $('#mk').value, n = ($('#mn').value || '').trim();
      if (mk !== 'other' && w.some(id => !hasGen(WBY[id]))) return toast('صيانة المولد للآبار اللي عليها مولد بس');
      const by = {}; for (const id of w) (by[aOf(id)] = by[aOf(id)] || []).push(id);
      for (const [aid, ws] of Object.entries(by)) {
        REPO.plan.addMaint(d, aid, uid(), { k: mk, w: ws, n }, !!(mk === 'other' && $('#pst') && $('#pst').checked), areaOf(aid).n, MAINT[mk] + ': ' + ws.map(id => WBY[id].n).join('، ')); done.push(aid);
      }
    }
    if (k === 'work') {
      const w = WP.sel[0]; if (!w || !WBY[w]) return toast('اختار البير'); const aid = aOf(w);
      const wk = $('#pwk').value;
      REPO.plan.addWork(d, aid, uid(), { w, k: wk, n: ($('#pwn').value || '').trim() }, !!($('#pst') && $('#pst').checked), areaOf(aid).n, WBY[w].n + ' ' + wk); done.push(aid);
    }
    if (k === 'tasks') {
      const x = ($('#ptx').value || '').trim(); if (!x) return toast('اكتب المطلوب');
      const w = WP.sel[0] && WBY[WP.sel[0]] ? WP.sel[0] : null, aid = w ? aOf(w) : (MPA || ($('#plsa') ? $('#plsa').value : ''));
      if (!aid) return toast('اختار المنطقة');
      REPO.plan.addTask(d, aid, uid(), x, w, areaOf(aid).n); done.push(aid);
    }
    save(); closeModal(); render(); toast(`اتحفظ ووصل لمتابعة ${done.map(a => areaOf(a).n).join(' و')}`);
  }
  // ---------------- well form ----------------
  // every box saves itself when you leave it (no save button); the back arrow only closes the screen
  let FM = null; // {w, v, n, a0, aud, why, ro}
  function openWell(id, why) {
    const w = WBY[id]; if (!w) return;
    // an old day (the admin only): the reason is asked once, before anything changes
    if (why === undefined && viewDay() !== curDay() && editable()) {
      MCB = () => { const v = ($('#mt').value || '').trim(); if (!v) return toast('اكتب السبب، أو دوس "فرجة بس"'); closeModal(); openWell(id, v); };
      return modal(`<h3>${esc(w.n)} · يوم قديم</h3><p class="mute" style="margin-top:0">${esc(arDay(viewDay()))}. لو هتعدّل، اكتب السبب. بيتسجل في سجل التعديلات.</p><input class="in" id="mt" placeholder="سبب التعديل"><div class="btns" style="margin-top:12px"><button class="btn" data-act="wview" data-w="${w.id}">فرجة بس</button><button class="btn pen" data-act="mok">افتح للتعديل</button></div>`);
    }
    const r = dayGet(viewDay()).r[id];
    FM = { w, v: Object.assign({}, r ? r.v : {}), n: r ? r.n || '' : '', a0: {}, aud: {}, why: why || '', ro: why === null };
    renderForm(); formEl.hidden = false; document.body.classList.add('lock'); history.pushState({ f: 1 }, '');
  }
  const formRo = () => !FM || FM.ro || !editable();
  // the box you are in is saved before the screen closes (the back arrow, the phone's back button, the app going to the background)
  function flushForm() { if (!FM) return true; const a = document.activeElement; if (a && formEl.contains(a) && /INPUT|TEXTAREA/.test(a.tagName)) a.blur(); return !formEl.querySelector('.bad'); }
  function closeForm(force) {
    if (!FM) return;
    if (!flushForm()) { const b = formEl.querySelector('.bad'); if (b) b.focus(); return toast('فيه رقم غلط متحفظش. صلّحه أو امسحه'); }
    if (!force) { const odd = oddNow(); if (odd.length) return oddAsk(odd); }
    FM = null; formEl.hidden = true; formEl.innerHTML = ''; document.body.classList.remove('lock'); render(); setTimeout(() => { checkAlerts(); if (isAdmin()) secCheck(); }, 300);
  }
  // the reading's fields far from the well's last reading that the writer has not said «متأكد» on
  function oddNow() {
    if (!FM || formRo()) return [];
    const w = FM.w, d = viewDay(), r = dayGet(d).r[w.id], prev = prevReading(w.id, d);
    if (!r || !prev) return [];
    const dv = L.deviations(w, r, prev.r, S.cfg);
    return Object.keys(dv).filter(k => !L.devOk(r, k)).map(k => Object.assign({ k, v: r.v[k], b: prev.r.v[k] }, dv[k]));
  }
  // «متأكد؟» before the well's page closes. The technician is not shown the last value (only the engineer and the admin)
  function oddAsk(odd) {
    const eng = canWells();
    const li = odd.map(x => `<li><b dir="ltr">${esc(fname(x.k))} ${esc(x.v)}</b>${eng ? ` <span class="mute">(آخر مرة <bdi dir="ltr">${esc(x.b)}</bdi>)</span>` : ''}${x.typo ? '<br><span class="mute">شكله فيه صفر زيادة أو ناقص</span>' : ''}</li>`).join('');
    MCB = () => oddConfirm(odd);
    modal(`<h3 style="margin:0 0 8px">اتأكد من القراية</h3><p style="margin:0 0 8px">${odd.length > 1 ? 'الأرقام دي بعيدة' : 'الرقم ده بعيد'} أوي عن آخر قراية للبير. بص على العداد تاني.</p><ul class="oddl">${li}</ul><div class="btns"><button class="btn" data-act="oddfix" data-k="${esc(odd[0].k)}">صحّح</button><button class="btn pen" data-act="mok">أيوه متأكد</button></div>`);
  }
  function oddConfirm(odd) {
    if (!FM) return; const w = FM.w, d = viewDay();
    if (REPO.field.confirmOdd(d, w.id, odd)) save();
    closeForm(true);
  }
  function savedTick() { const el = $('#fsv'); if (!el) return; el.innerHTML = ic('check') + 'اتحفظ'; el.classList.add('on'); clearTimeout(savedTick.t); savedTick.t = setTimeout(() => el.classList.remove('on'), 1800); }
  function fieldHtml(w, k, prev, ro, rq) {
    const F = L.FIELDS[k], v = FM.v[k] ?? '', star = rq && rq.includes(k) ? '<b class="rq" title="إجباري">★</b>' : '';
    if (F.k === 'csg') return `<div class="fwide"><span class="lab">CSG Status</span><div class="seg csgb" data-csg>${[['F', 'Open to flare', 'مفتوح فلير'], ['P', 'Open to production', 'مفتوح برودكشن'], ['C', 'Closed', 'مقفول']].map(([c, l, ar]) => `<button type="button" class="${v === c ? 'on' : ''}" data-act="csg" data-v="${c}" ${ro}><b>${ar}</b><small dir="ltr">${l}</small></button>`).join('')}</div></div>`;
    const eng = canWells(), pv = eng && prev ? prev.r.v[k] : null, dx = eng && prev ? L.deviations(w, { v: { [k]: v } }, prev.r, S.cfg)[k] : null;   // the last value: not for the technician (it is not copied)
    const dv = dx ? (dx.p == null ? 'اتغيرت' : (dx.p > 0 ? '+' : '') + dx.p + '%') : '';
    return `<label class="fld${star ? ' must' : ''}"><span class="lab"><span>${star}<bdi dir="ltr">${esc(F.l)}</bdi></span> ${F.u ? `<em dir="ltr">${esc(F.u)}</em>` : ''}${F.sub ? `<small class="lsub" dir="ltr">${esc(F.sub)}</small>` : ''}</span><input inputmode="decimal" data-f="${k}" value="${esc(v)}" ${ro} autocomplete="off"><span class="prev" data-pv="${k}">${pv != null && pv !== '' ? `آخر مرة ${esc(pv)}` : ''}${dv ? ` <span class="w">${dv}</span>` : ''}</span></label>`;
  }
  // what the reading still needs (★ fields), and when the well ran again today: a reading after that time
  function needHtml(w) {
    const d = viewDay(); if (w.int || L.openEvent(S.dt, w.id) || isShut(w, d)) return '';   // a shut well has nothing it must have, nor one that turns over by itself (nobody follows it)
    const st = wellState(w, d), p = st.p;
    let h = '';
    if (st.after && !p.done) h += `<div class="banner info">البير رجع اشتغل الساعة ${hmA(st.after)}. القراية لازم تبقى بعد كده: اكتب الأرقام الجديدة${p.any || (st.r && Object.keys(st.r.v || {}).length) ? ` أو دوس <button class="linkbtn inl" data-act="rdfresh">الأرقام دي بعد ما رجع</button>` : ''}</div>`;
    if (p.need) h += `<p class="needl">${p.done ? `${ic('check')} الخانات الإجبارية كاملة` : `<b class="rq">★</b> إجباري · ناقص ${p.miss.length}: <bdi dir="ltr">${p.miss.map(fname).join(', ')}</bdi>`}</p>`;
    return h;
  }
  // a WIW without a scanner: how the injection was read
  function injmHtml(w, ro) {
    if (w.t !== 'WIW' || w.m !== L.NOSCAN) return '';
    const v = FM.v.INJM || '';
    return `<div class="fwide"><span class="lab">القراية اتاخدت إزاي؟ <small class="mute">البير ده من غير سكانر</small></span><div class="seg tg2x">${Object.entries(L.INJM).map(([c, l]) => `<button type="button" class="${v === c ? 'on' : ''}" data-act="injm" data-v="${c}" ${ro}>${l}</button>`).join('')}</div></div>`;
  }
  // a reading of an old day is shown with the target / factor it was written with
  const w0 = w => w;
  function calcHtml(w) {
    if (viewDay() !== curDay()) w = L.wAt(w, dayGet(viewDay()).r[w.id]);   // (today: the well as it is now, what the next number is saved with)
    if (w.t === 'GL') {
      const q = L.gasValue(w, FM.v), g = L.gasDiff(w, q, S.cfg.gasDiffPct);
      if (w.k > 0) return `<div class="calc"><p class="mute">Gas = √(Diff × (DS + 14.7)) × ${w.k} ÷ 1,000,000</p><div class="qv ${g && g.bad ? 'w' : ''}">${q == null ? '—' : q.toFixed(3)} <small>MMSCFD</small></div><p class="mute">التارجت ${w.tg ?? '—'}${g ? ` · الفرق ${g.d > 0 ? '+' : ''}${g.d}%` : ''}</p></div>`;
      return `<div class="calc"><p class="mute">قراية مباشرة من العداد${w.m ? ` (<bdi dir="ltr">${esc(L.meterName(w.m))}</bdi>)` : ''}</p><p>التارجت <b>${w.tg ?? '—'}</b> MMSCFD${g ? ` · الفرق <b class="${g.bad ? 'w' : ''}">${g.d > 0 ? '+' : ''}${g.d}%</b>` : ''}</p></div>`;
    }
    if (w.t === 'WIW') { const inj = L.toNum(FM.v.INJ); return `<div class="calc"><p>التارجت <b>${w.tg ?? '—'}</b> BWPD${w.tg > 0 && inj != null ? ` · <b>${Math.round(inj / w.tg * 100)}%</b> من التارجت` : ''}</p></div>`; }
    return '';
  }
  function jobsHtml(w, d, e, evs, ro) {
    const pl = planFor(d, w.a), M = pl.maint.filter(m => m.w.includes(w.id)), Wk = pl.work.filter(x => x.w === w.id), T = pl.tasks.filter(x => x.w === w.id);
    if (!M.length && !Wk.length && !T.length) return '';
    const by = (it, n) => (n || it.byn) ? `<small>${n ? esc(n) : ''}${n && it.byn ? ' · ' : ''}${it.byn ? 'من ' + esc(it.byn) : ''}</small>` : '';
    let h = '<div class="jobs"><p class="evh">شغل النهارده على البير</p>';
    const sbtn = (k, it, lab) => { const logged = evs.some(x => x.mid === it.id); return stops(k, it) && !ro && !e && !logged ? `<button class="btn danger sm" data-act="mdown" data-k="${k}" data-i="${it.id}">${lab}</button>` : logged ? '<span class="mute">اتسجلت الوقفة</span>' : ''; };
    for (const m of M) h += `<div class="job"><span class="jt">${esc(MAINT[m.k])}${m.st ? ' · البير هيقف' : ''}${by(m, m.n)}</span>${sbtn('maint', m, 'البير وقف للصيانة')}</div>`;
    for (const x of Wk) h += `<div class="job"><span class="jt">${esc(x.k)}${x.st ? ' · البير هيقف' : ''}${by(x, x.n)}</span>${sbtn('work', x, 'البير وقف للشغل')}</div>`;
    for (const x of T) h += `<div class="job"><span class="jt">${esc(x.x)}${by(x)}</span>${x.done ? '<span class="mute">اتعملت</span>' : ''}</div>`;
    return h + '</div>';
  }
  // the well's oil a day from its newest test (engineers and the admin), and the barrels a stop costs: hours × BOPD / 24
  const testOf = w => { const t = canPlan() && S.tests && S.tests[w.id]; return t && (t.bopd > 0 || (t.gw && t.gas > 0)) ? t : null; };
  const bbl = (w, s0, e0) => { const t = testOf(w); return t ? Math.max(0, e0 - s0) / 3600000 * (t.bopd || 0) / 24 : null; };
  // what a stop costs: { b: barrels (oil, or condensate on a gas well), g: gas MMSCF on a gas well }
  const loss = (w, s0, e0) => { const t = testOf(w); if (!t) return null; const h = Math.max(0, e0 - s0) / 3600000; return { b: h * (t.bopd || 0) / 24, g: t.gw ? h * (t.gas || 0) / 24 : 0 }; };
  const gasTxt = v => (v < 1 ? Math.round(v * 1000) / 1000 : Math.round(v * 100) / 100) + ' MMSCF';
  const lossTxt = x => !x ? '' : x.g > 0 ? gasTxt(x.g) + (x.b > 0 ? ' و ' + bblTxt(x.b) + ' كوندنسيت' : '') : bblTxt(x.b);
  const bblTxt = v => v == null ? '' : (v < 10 ? Math.round(v * 10) / 10 : Math.round(v)) + ' برميل';
  const SRC_AR = { eng: 'تقرير الهندسية', prod: 'تقرير الإنتاج' };
  const evNote = x => x.src === 'rep' ? '' : x.o || '';   // older stops from a report had the report in the note
  function prodHtml(w, d) {
    const t = testOf(w); if (!t) return '';
    const n = v => v == null ? '—' : String(Math.round(v * 100) / 100), [s0, e0] = L.dayWindow(d, H()), now = Date.now(), end = Math.min(e0, now);
    const lost = dayEvents(w.id, d).reduce((a, x) => { const l = loss(w, Math.max(x.s, s0), Math.min(x.e || now, end)); return { b: a.b + l.b, g: a.g + l.g }; }, { b: 0, g: 0 }), rp = S.reps && S.reps[d] && S.reps[d].defm && S.reps[d].defm[w.id];
    const head = t.gw ? `<span><b>${n(t.gas)}</b> MMSCFD غاز${t.bopd > 0 ? ` · ${n(t.bopd)} برميل كوندنسيت` : ''}</span>` : `<span><b>${n(t.bopd)}</b> برميل زيت في اليوم</span>`;
    return `<div class="prod"><div class="prh">${head}<small>${t.gw ? 'بير غاز · ' : ''}آخر تست ${esc(t.d)} · ${esc(SRC_AR[t.src] || '')}</small></div>
      <div class="prs">BFPD ${n(t.bfpd)} · W.C ${n(t.wc)}%${t.gw ? '' : ` · غاز ${n(t.gas)} MMSCFD`}</div>
      <div class="prs">كل ساعة وقوف = <b>${lossTxt(loss(w, 0, 3600000))}</b>${lost.b > 0 || lost.g > 0 ? ` · ضاع النهارده <b>${lossTxt(lost)}</b>` : ''}${rp ? ` · تقرير الإنتاج: ${bblTxt(rp)}` : ''}</div></div>`;
  }
  function statusHtml(w, ro) {
    const e = L.openEvent(S.dt, w.id), d = viewDay(), evs = dayEvents(w.id, d), [s0, e0] = L.dayWindow(d, H()), now = Date.now();
    let h = jobsHtml(w, d, e, evs, ro);
    if (w.int) { const op = !isShut(w, d); return h + `<div class="stbox${op ? '' : ' dn'}"><div class="stq"><span class="stl">${op ? 'بير متقطع: دوره يتفتح (12 ساعة)' : '<span class="dot dn"></span>بير متقطع: دوره مقفول'}</span></div><p class="mute" style="margin:4px 0 0">البرنامج بيعكسه لوحده كل يوم في الميل والأفوسيت، ومش محتاج تفتحه أو تقفله هنا.</p></div>` + prodHtml(w, d); }
    const ran = evs.some(x => x.e);   // the well ran part of today: today's stops are listed
    if (e) h += `<div class="stbox dn"><div class="stq"><span class="stl"><span class="dot dn"></span>واقف من ${L.stamp(e.s)}</span>${!ran && canEditEv(e) ? `<button class="ib3" data-act="evedit" data-e="${e.id}" aria-label="تعديل">✎</button>` : ''}</div><p class="mute" style="margin:4px 0 8px">${esc(e.r)}${evNote(e) ? ' · ' + esc(evNote(e)) : ''} · بقاله ${durTxt(now - e.s)}</p>
      ${ro ? '' : '<div class="stq"><span class="stl">البير رجع اشتغل؟</span><button class="btn pen sm" data-act="up">أيوه، رجع</button></div>'}`;
    else if (hidOff(w)) h += `<div class="stbox dn"><div class="stq"><span class="stl"><span class="dot dn"></span>مقفول من زمان</span></div>${ro ? '' : '<div class="stq"><span class="stl">لقيته مفتوح؟</span><button class="btn pen sm" data-act="hidopen">أيوه، مفتوح</button></div>'}`;
    else h += `<div class="stbox"><div class="stq"><span class="stl">البير شغال؟</span>${ro ? '<span class="mute">أيوه</span>' : `<div class="seg qseg"><button class="on" type="button" disabled>أيوه</button><button type="button" class="no" data-act="down">لأ، واقف</button></div>`}</div>`;
    if (ran) {
      const dm = L.downMs(S.dt, w.id, s0, Math.min(e0, now)), span = Math.min(e0, now) - s0, up = span - dm;
      h += `<div class="evs"><p class="evh">النهارده وقف <b>${durTxt(dm)}</b>${up >= 60000 ? ` · اشتغل ${durTxt(up)}` : ''}</p>${evs.map(x => `<div class="ev"><span class="evt">${esc(x.r)}${evNote(x) ? ' · ' + esc(evNote(x)) : ''}<small>${hmA(x.s)} ← ${x.e ? hmA(x.e) : 'لسه واقف'} · ${durTxt((x.e || now) - x.s)}${testOf(w) ? ' · ' + lossTxt(loss(w, Math.max(x.s, s0), Math.min(x.e || now, e0, now))) : ''}${x.byn ? ' · ' + esc(x.byn) : ''}</small></span>${canEditEv(x) ? `<button class="ib3" data-act="evedit" data-e="${x.id}" aria-label="تعديل">✎</button>` : ''}</div>`).join('')}</div>`;
    }
    { const fx = S.hfix && S.hfix[d] && S.hfix[d][w.id]; if (fx) h += `<p class="hfx">الساعات اتعدلت من التقرير: <b>${esc(String(fx.h))}</b> ساعة تشغيل${fx.byn ? ` <span class="mute">· ${esc(fx.byn)}</span>` : ''}</p>`; }
    if (!ro && !e && !hidOff(w)) h += `<button class="linkbtn" data-act="evadd">+ سجّل وقفة حصلت وخلصت</button>`;
    return h + '</div>' + prodHtml(w, d);
  }
  // chemicals: tank level %, when it was filled, drums on the well, consumption a day (litres)
  const CHP = { v: '%', f: 'وقت التفويل', dr: 'عدد البراميل', rt: 'معدل الاستهلاك' };
  const chemRec = (day, wid) => (dayGet(day).c || {})[wid] || {};
  function prevChem(wid, part, c, day) { const ds = Object.keys(S.days).filter(d => d < day).sort().reverse().slice(0, 60); for (const d of ds) { const x = (S.days[d].c || {})[wid]; if (x && x[part] && (x[part][c] ?? '') !== '') return x[part][c]; } return ''; }
  function tsOfHM(day, v) { if (!/^\d\d:\d\d$/.test(v || '')) return null; const [hh, mm] = v.split(':').map(Number), [a] = L.dayWindow(day, H()), d = new Date(a); d.setHours(hh, mm, 0, 0); if (hh < H()) d.setDate(d.getDate() + 1); return d.getTime(); }
  function chemBlock(w, c, d, ro) {
    const x = chemRec(d, w.id), g = p => (x[p] || {})[c] ?? '', v = g('v'), n = L.toNum(v), mn = L.chemMin(S.cfg, c);
    const pv = p => { const q = prevChem(w.id, p, c, d); return q !== '' ? `آخر مرة ${esc(p === 'f' ? hmWords(q) : q)}` : ''; };
    const da = `data-chw="${w.id}" data-chc="${c}"`, ft = g('f');
    let ti = timeInput(`cft-${w.id}-${c}`, ft ? tsOfHM(d, ft) : null, ro ? '' : `<button type="button" class="btn sm chnow" data-act="chnow" ${da}>دلوقتي</button>`).replace('<div class="tin"', `<div class="tin" ${da} data-chp="f"`); if (ro) ti = ti.replace(/<input /g, '<input disabled ').replace(/<button /g, '<button disabled ');
    const cr = (w.cr || {})[c] ?? '', rtBox = canWells() ? `<label class="chf"><span class="lab">معدل الاستهلاك <em>لتر/يوم</em></span><input class="in" inputmode="decimal" data-chr="${c}" data-chw="${w.id}" value="${esc(cr)}" placeholder="${esc(prevChem(w.id, 'rt', c, d))}" ${canWells() ? '' : 'disabled'}></label>` : '';
    return `<div class="chb"><div class="irow"><span class="nm"><bdi dir="ltr">${esc(L.CHEM_N[c] || c)}</bdi><small>${esc(L.CHEM_AR[c] || '')} · نسبة التانك · تنبيه تحت ${mn}%</small></span><input inputmode="decimal" ${da} data-chp="v" value="${esc(v)}" class="${n != null && n < mn ? 'low' : ''}" ${ro}><span class="u">%</span></div>
      <div class="chx"><div class="chf"><span class="lab">وقت التفويل</span><div class="chtw">${ti}</div><span class="prev">${ft ? '' : pv('f')}</span></div>
      <div class="two"><label class="chf"><span class="lab">عدد البراميل على البير</span><input class="in" inputmode="numeric" ${da} data-chp="dr" value="${esc(g('dr'))}" placeholder="${esc(prevChem(w.id, 'dr', c, d))}" ${ro}></label>
      ${rtBox}</div></div></div>`;
  }
  function renderForm() {
    const w = FM.w, T = L.TYPES[w.t], d = viewDay(), ro = formRo() ? 'disabled' : '';
    const prev = prevReading(w.id, d);
    let fs = L.fieldsOf(w.t, S.cfg); if (w.t === 'GL' && w.k > 0) fs = fs.filter(k => k !== 'GINJ');
    const sub = [T.n, w.sec !== T.n ? w.sec : '', w.p ? 'في الورقة: ' + w.p : ''].filter(Boolean).join(' · ');
    let h = `<header class="fhead"><div class="wrap"><button class="ib" data-act="fclose" aria-label="رجوع">${ic('back')}</button><div class="tt"><h2 class="fname">${esc(w.n)}</h2><p class="sub">${esc(sub)}</p></div><span class="fsv" id="fsv" aria-live="polite"></span></div></header><div class="fbody"><div class="wrap">`;
    h += statusHtml(w, ro);
    if (canWells()) h += `<button class="linkbtn" data-act="wedit" data-w="${w.id}">✎ بيانات البير: النوع، التارجت، الفاكتور، يظهر ولا لأ، المولد، الكيميكال</button>`;
    if (w.hid && !w.int && !canWells()) h += '<div class="banner">البير ده مش في قايمة المنطقة. اللي هتكتبه بيتحفظ عادي، والمهندس هيتسأل يظهره ولا لأ.</div>';
    else if (w.hid && !w.int) h += '<div class="banner">البير ده مخفي عن الفنيين: بيلاقوه بالبحث بس. تقدر تظهره من «بيانات البير».</div>';
    if (w.t === 'GL') h += `<div class="banner info">العداد: <b><bdi dir="ltr">${esc(L.meterName(w.m) || (w.k > 0 ? 'Orifice' : '—'))}</bdi></b>${w.k > 0 ? ` · Factor ${w.k}` : w.disc ? '' : ' · قراية مباشرة'}${w.tg ? ` · التارجت ${w.tg}` : ''}</div>`;
    if (w.disc) h += `<div class="banner">السكانر مفصول (Disconnected). قراية الجاز مش إجبارية، اكتب اللي حصل في الكومنت.</div>`;
    const rq = w.int || isShut(w, d) ? [] : L.reqFields(w, S.cfg);
    // a shut well: the pressure is its shut-in pressure; its running pressure keeps its box only when the well ran part of the day
    if (w.t !== 'WTU' && (isShut(w, d) || (FM.v.SIP ?? '') !== '')) fs = ['SIP'].concat(fs.filter(k => (k !== 'WHP' && k !== 'WHIP') || (FM.v[k] ?? '') !== '' || !shutAllDay(w, d)));
    h += `<div id="need">${needHtml(w)}</div><div class="grid">${fs.map(k => fieldHtml(w, k, prev, ro, rq)).join('')}</div>${injmHtml(w, ro)}<div id="calc">${calcHtml(w)}</div>`;
    const tk = tanksOf(w.id), D = dayGet(d);
    if (tk.length) {
      h += `<p class="flab">الديزل${w.g ? ' · مولد ' + esc(GEN_N[w.g]) : ''}</p><section class="sec" style="margin-top:0">`;
      for (const [i, t] of tk.entries()) { const x = D.d[t.id], v = x ? x.v : '', n = L.toNum(v); h += `<div class="irow"><span class="nm">${tk.length > 1 ? 'تانك ' + (i + 1) : 'التانك'}<small>${esc(t.code || 'من غير كود')}${t.cap ? ' · ' + t.cap.toLocaleString('en') + ' لتر' : ''}${t.w.length > 1 ? ' · مشترك مع ' + t.w.filter(x => x !== w.id).map(x => WBY[x] ? esc(WBY[x].n) : '').join(' + ') : ''}</small></span><input inputmode="decimal" data-ftk="${t.id}" value="${esc(v)}" class="${n != null && n < S.cfg.dieselMin ? 'low' : ''}" ${ro}><span class="u">%</span></div>`; }
      h += '</section>';
    }
    if (dataCh(w).length) h += `<p class="flab">الكيميكال</p><section class="sec" style="margin-top:0">${dataCh(w).map(c => chemBlock(w, c, d, ro)).join('')}</section>`;
    if (canWells() && (w.ch || []).length) h += `<div class="banner info">الحقن على البير: ${(w.ch || []).map(c => `<bdi dir="ltr">${esc(L.CHEM_N[c] || c)}</bdi>${(w.ci || {})[c] ? ` <small>(${L.CHEM_PT[w.ci[c]]})</small>` : ''}`).join(' · ')}</div>`;
    h += `<p class="flab">كومنت</p><textarea class="in" id="fn" ${ro} placeholder="${w.disc ? 'إيه حالة العداد؟' : 'اختياري'}">${esc(FM.n)}</textarea>`;
    if (prev) h += `<p class="mute" style="margin-top:10px">آخر قراية: ${esc(prev.d)}${prev.r.byn ? ' · ' + esc(prev.r.byn) : ''}</p>`;
    h += ro ? (FM.ro ? '<p class="mute center">فتحته فرجة بس، مفيش حاجة هتتغير.</p>' : '') : `<p class="mute center autosv">${ic('check')} كل خانة بتتحفظ لوحدها أول ما تخرج منها. مفيش زرار حفظ.</p>`;
    formEl.innerHTML = h + `</div></div>`;
  }
  function refreshCalc() { const c = $('#calc'); if (c && FM) c.innerHTML = calcHtml(FM.w); }
  // the readings and the comment: one record for the well, written again each time a box is left
  function commitReading() {
    if (formRo()) return;
    const w = FM.w, d = viewDay();
    const v = {}; for (const [k, x] of Object.entries(FM.v)) if (x !== '' && x != null) v[k] = String(x);
    const fn = $('#fn'), n = (fn ? fn.value : FM.n).trim();
    const res = REPO.field.saveReading({ day: d, well: w, v, n, fm: FM, why: FM.why, base: w0(w), now: d === curDay(), noscan: w.t === 'WIW' && w.m === L.NOSCAN });
    if (!res) return;
    if (res.injm) { FM.v.INJM = 'E'; const b = document.querySelector('[data-act=injm][data-v=E]'); if (b) b.classList.add('on'); }
    save(); savedTick(); const nd = $('#need'); if (nd) nd.innerHTML = needHtml(w);
  }
  function setChemPart(wid, part, c, x, d, why, fm) {
    return REPO.field.setChemPart({ day: d, wid, part, c, x, why, fm, refn: (WBY[wid] ? WBY[wid].n : wid) + ' · ' + (L.CHEM_N[c] || c), f: CHP[part], parts: Object.keys(CHP) });
  }
  function setTank(tid, x, d, why, fm) {
    const t = TANKS.find(q => q.id === tid);
    return REPO.field.setTank({ day: d, tid, x, why, fm, refn: 'ديزل ' + (t ? (t.code || t.place) : tid) });
  }
  // one chemical box was left (the form or the area's list)
  const chemBad = RULES.chemBad;
  const CHBAD = { v: 'نسبة الكيميكال لازم تبقى من 0 لـ 100', dr: 'عدد البراميل رقم صحيح', rt: 'معدل الاستهلاك رقم (لتر في اليوم)' };
  function chemSaved(fm, c, part, x) { if (fm) return savedTick(); const mn = L.chemMin(S.cfg, c); toast(part === 'v' && x != null && x < mn ? `اتحفظ. ${L.CHEM_N[c] || c} تحت ${mn}%` : 'اتحفظ'); }
  function saveChemInput(t) {
    const fm = formEl.contains(t) ? FM : null; if (fm ? formRo() : !editable()) return;
    const part = t.dataset.chp, c = t.dataset.chc, v = L.normNum(t.value).trim(), x = L.toNum(v);
    if (v !== '' && chemBad(part, x)) { t.classList.add('bad'); toast(CHBAD[part]); return; }
    t.classList.remove('bad');
    if (setChemPart(t.dataset.chw, part, c, v, viewDay(), fm ? fm.why : undefined, fm)) { save(); chemSaved(fm, c, part, x); }
  }
  function saveChemTime(tin) {
    const fm = formEl.contains(tin) ? FM : null; if (fm ? formRo() : !editable()) return;
    const v = readTime(tin.id), ins = tin.querySelectorAll('input');
    if (v === null) { ins.forEach(i => i.classList.add('bad')); return toast(BADTIME); }
    ins.forEach(i => i.classList.remove('bad'));
    if (setChemPart(tin.dataset.chw, 'f', tin.dataset.chc, v, viewDay(), fm ? fm.why : undefined, fm)) { save(); chemSaved(fm, tin.dataset.chc, 'f', null); }
  }
  function setPoint(pid, hd, x, d) {
    const p = SEED.points.find(q => q.id === pid);
    if (REPO.field.setPoint({ day: d, pid, hd, x, refn: p ? p.n + (hd !== '-' ? ' ' + hd : '') : pid })) save();
  }

  // downtime: time picker limited to now; HH:MM before the day start belongs to the next calendar day
  function tsFromHM(hmv, day) {
    day = day || viewDay(); const [hh, mm] = (hmv || '').split(':').map(Number); if (isNaN(hh) || (hmv === hm(Date.now()) && day === curDay())) return Date.now();
    const [a] = L.dayWindow(day, H()); const d = new Date(a); d.setHours(hh, mm || 0, 0, 0); if (hh < H()) d.setDate(d.getDate() + 1);
    return Math.min(d.getTime(), Date.now());
  }
  // hour 1-12 + minutes + نهارًا (6 الصبح لـ 6 بالليل) / ليلًا (6 بالليل لـ 6 الصبح)
  function timeInput(id, ts, extra) {
    let h = '', m = '', night;
    const H0 = new Date(ts == null ? Date.now() : ts).getHours(); night = H0 >= 18 || H0 < 6;
    if (ts != null) { const dd = new Date(ts), H24 = dd.getHours(); m = String(dd.getMinutes()).padStart(2, '0'); h = night ? (H24 >= 18 ? H24 - 12 : H24 === 0 ? 12 : H24) : (H24 <= 12 ? H24 : H24 - 12); }
    return `<div class="tin" id="${id}"><div class="tnum" dir="ltr"><input class="in th" inputmode="numeric" maxlength="2" placeholder="--" value="${h}" aria-label="الساعة"><b>:</b><input class="in tm" inputmode="numeric" maxlength="2" placeholder="00" value="${m}" aria-label="الدقايق"></div>${extra || ''}
      <div class="seg ampm"><button type="button" data-act="ampm" data-v="d" class="${night ? '' : 'on'}">نهارًا</button><button type="button" data-act="ampm" data-v="n" class="${night ? 'on' : ''}">ليلًا</button></div></div>`;
  }
  function readTime(id) { // '' when empty, null when wrong, else HH:MM (24h)
    const el = document.getElementById(id); if (!el) return '';
    const hs = L.normNum(el.querySelector('.th').value).trim(), ms = L.normNum(el.querySelector('.tm').value).trim();
    if (hs === '' && ms === '') return '';
    const hh = parseInt(hs, 10), mm = ms === '' ? 0 : parseInt(ms, 10);
    if (!(hh >= 1 && hh <= 12) || !(mm >= 0 && mm <= 59)) return null;
    const night = el.querySelector('.ampm .on').dataset.v === 'n';
    const H24 = !night ? (hh >= 6 && hh <= 11 ? hh : hh === 12 ? 12 : hh + 12) : (hh >= 6 && hh <= 11 ? hh + 12 : hh === 12 ? 0 : hh);
    return String(H24).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  }
  const BADTIME = 'الساعة من 1 لـ 12، والدقايق من 0 لـ 59';
  /* which production day a stop's time is on: النهارده / امبارح (6 الصبح لـ 6 الصبح), so the morning shift can write a stop of
     4 الفجر; a line under it says the exact date and time */
  const tsOn = (hmv, day) => RULES.tsOn(hmv, day, H());
  const FUTURE = RULES.MSG.future;
  function dayPick(tid, sel) {
    const vd = viewDay(), days = [vd, L.addDays(vd, -1)]; sel = sel || vd; if (!days.includes(sel)) days.push(sel);
    const lab = d => d === curDay() ? 'النهارده' : d === L.addDays(curDay(), -1) ? 'امبارح' : esc(arDay(d));
    return `<div class="seg dpick" id="${tid}d">${days.map(d => `<button type="button" data-act="dpick" data-v="${d}" class="${d === sel ? 'on' : ''}">${lab(d)}</button>`).join('')}</div><p class="tprev" id="${tid}p"></p>`;
  }
  const pickedDay = tid => { const b = document.querySelector(`#${tid}d .on`); return b ? b.dataset.v : viewDay(); };
  const pickedTs = tid => { const v = readTime(tid); return v ? tsOn(v, pickedDay(tid)) : v; };   // '' empty, null wrong, else the time
  function tPrev(tid) {
    const el = document.getElementById(tid + 'p'); if (!el) return; const t = pickedTs(tid), now = Date.now();
    if (!t) { el.textContent = ''; el.className = 'tprev'; return; }
    const cal = L.prodDay(t, 0), when = `${arDay(cal)} الساعة ${hmA(t)}`;
    el.className = 'tprev' + (t > now + 60000 ? ' bad' : '');
    el.textContent = t > now + 60000 ? FUTURE : 'يعني ' + when + (now - t >= 60000 ? ' · من ' + durTxt(now - t) : '');
  }
  function tWatch(...ids) { for (const id of ids) { const el = document.getElementById(id); if (el) el.addEventListener('input', () => tPrev(id)); tPrev(id); } }
  function dayEvents(wid, d) { const [s0, e0] = L.dayWindow(d, H()); return S.dt.filter(e => e.w === wid && e.s < e0 && (e.e == null || e.e > s0)).sort((a, b) => a.s - b.s); }
  const hrsWord = h => h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h + (h <= 10 ? ' ساعات' : ' ساعة');
  const durTxt = ms => { const m = Math.max(1, Math.round(ms / 60000)); if (m < 60) return m + ' دقيقة'; const h = Math.floor(m / 60), r = m % 60;
    if (h >= 24) { const d = Math.floor(h / 24), rh = h % 24; return (d === 1 ? 'يوم' : d === 2 ? 'يومين' : d + (d <= 10 ? ' أيام' : ' يوم')) + (rh ? ' و' + hrsWord(rh) : ''); }   // a day or more: days and hours
    return hrsWord(h) + (r ? ' و' + r + ' دقيقة' : ''); };
  const canEditEv = x => editable() && (isAdmin() || canPlan() || (x.by === S.me && (L.prodDay(x.s, H()) === curDay() || (x.t && L.prodDay(x.t, H()) === curDay()))));   // own stop, of today or written today
  /* the reasons of a stop: the technician's short list (with "another reason" in his words); the engineer, the head and the
     admin pick from Avocet's list, the one the report uses too, and set the reason of any stop */
  const engReasons = () => canPlan() && SEED.avocet && SEED.avocet.lists && (SEED.avocet.lists.dt || []).length ? SEED.avocet.lists.dt : null;
  const reasonList = w => engReasons() || L.reasonsFor(w.t, SEED);
  const curReason = (x, rs) => { if (!x) return ''; if (rs.includes(x.r)) return x.r; const a = L.avocet(x.r); if (rs.includes(a)) return a; return engReasons() ? '' : L.OTHER; };
  const techSaid = x => x && engReasons() && (x.o || (x.r && !engReasons().includes(L.avocet(x.r)) && x.r !== 'Other' ? x.r : '')) ? `<p class="mute">الفني كتب: ${esc(x.o || x.r)}</p>` : '';
  function evBox(id) {
    const x = id ? S.dt.find(e => e.id === id) : null, w = FM.w, rs = reasonList(w), cur = curReason(x, rs);
    modal(`<h3>${esc(w.n)}: ${x ? 'تعديل الوقفة' : 'وقفة حصلت وخلصت'}</h3><label>السبب</label><select class="in" id="er">${x && cur ? '' : '<option value="">اختار السبب…</option>'}${rs.map(r => `<option ${r === cur ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>${techSaid(x)}
      <div id="ero" ${cur === L.OTHER ? '' : 'hidden'}><label>اكتب السبب</label><input class="in" id="eot" value="${esc(x ? (rs.includes(x.r) ? x.o || '' : (x.o || x.r)) : '')}"></div>
      <label>وقف الساعة</label>${timeInput('efr', x ? x.s : null)}${dayPick('efr', x ? L.prodDay(x.s, H()) : null)}<label>رجع الساعة</label>${timeInput('eto', x && x.e ? x.e : null)}${dayPick('eto', x && x.e ? L.prodDay(x.e, H()) : null)}
      ${x && !x.e ? '<p class="mute">سيب "رجع الساعة" فاضية لو البير لسه واقف.</p>' : ''}
      <div class="btns" style="margin-top:14px">${x ? '<button class="btn danger" data-act="evdel">امسح</button>' : ''}<button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="evok">حفظ</button></div>`);
    MEV = id || null; $('#er').onchange = () => { $('#ero').hidden = $('#er').value !== L.OTHER; }; tWatch('efr', 'eto');
  }
  let MEV = null;
  function evOk() {
    const w = FM.w, x = MEV ? S.dt.find(e => e.id === MEV) : null, r = $('#er').value, o = ($('#eot') ? $('#eot').value : '').trim();
    const re = RULES.stopReasonErr(r, o, L.OTHER); if (re) return toast(re);
    const fv = readTime('efr'), tv = readTime('eto'); if (fv === null || tv === null) return toast(BADTIME);
    if (!fv) return toast('اكتب وقف الساعة كام');
    const s0 = tsOn(fv, pickedDay('efr')), e0 = tv ? tsOn(tv, pickedDay('eto')) : null;
    const te = RULES.stopTimeErr({ s: s0, e: e0, isEdit: !!x, wellId: w.id, editId: MEV, stops: S.dt, now: Date.now() }); if (te) return toast(te);
    const rr = r === L.OTHER ? 'Other' : r;
    if (x) REPO.field.editStop(x.id, { r: rr, o: r === L.OTHER ? o : engReasons() ? x.o || (x.r !== rr && x.r !== 'Other' && !engReasons().includes(L.avocet(x.r)) ? x.r : '') : '', s: s0, e: e0 }, { ref: w.id, refn: w.n, f: 'تعديل وقفة', a: `${x.r} ${hm(x.s)}-${x.e ? hm(x.e) : 'لسه'}`, b: `${rr} ${hm(s0)}-${e0 ? hm(e0) : 'لسه'}`, day: viewDay() });
    else REPO.field.addStop({ id: uid(), w: w.id, s: s0, e: e0, r: rr, o: r === L.OTHER ? o : '', src: 'tech' }, { ref: w.id, refn: w.n, f: 'وقفة', a: '', b: `${rr} ${hm(s0)}-${hm(e0)}`, day: viewDay() });
    save(); closeModal(); renderForm(); toast('اتسجل');
  }
  function evDel() { const x = S.dt.find(e => e.id === MEV), w = FM.w; if (!x) return; confirmBox('تمسح الوقفة دي؟', 'امسح', () => { REPO.field.delStop(x.id, { ref: w.id, refn: w.n, f: 'مسح وقفة', a: `${x.r} ${hm(x.s)}-${x.e ? hm(x.e) : 'لسه'}`, b: '', day: viewDay() }); save(); renderForm(); toast('اتمسحت'); }); }
  let DPRE = null; // jobPre(): the stop comes from a job of today (maintenance, or work the engineer said stops the well)
  let BW = null;   // the well of the stop / ran-again box: from the well screen, or from a row of the area's stops
  const afterBox = () => (FM && !formEl.hidden ? renderForm() : render());
  function downBox(w, pre) {
    BW = w; DPRE = pre || null;
    const rs = reasonList(w); let pr = '', add = '', ot = '';
    if (pre) {
      if (engReasons()) pr = rs.includes(pre.a) ? pre.a : pre.t && rs.includes(L.avocet(pre.t)) ? L.avocet(pre.t) : '';
      else if (pre.t && rs.includes(pre.t)) pr = pre.t;
      else if (pre.a) { pr = pre.a; add = `<option value="${esc(pre.a)}" selected>${esc(pre.l || pre.a)}</option>`; }
      else { pr = L.OTHER; ot = [pre.l, pre.o].filter(Boolean).join(' — '); }
    }
    modal(`<h3>${esc(w.n)}: البير وقف${pre ? (pre.src === 'maint' ? ' للصيانة' : ' لـ ' + esc(pre.l)) : ''}</h3><label>السبب</label><select class="in" id="dr"><option value="">اختار السبب…</option>${add}${rs.map(r => `<option ${!add && pr === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
      <div id="dro" ${pr === L.OTHER ? '' : 'hidden'}><label>اكتب السبب</label><input class="in" id="dot" value="${esc(ot)}"></div><label>وقف الساعة كام؟</label>${timeInput('dts', Date.now())}${dayPick('dts')}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn danger" data-act="downok">سجّل الوقفة</button></div>`);
    $('#dr').onchange = () => { $('#dro').hidden = $('#dr').value !== L.OTHER; }; tWatch('dts');
  }
  function downOk() {
    const w = BW || FM.w, r = $('#dr').value, o = ($('#dot') ? $('#dot').value : '').trim();
    const re = RULES.stopReasonErr(r, o, L.OTHER); if (re) return toast(re);
    const tv = readTime('dts'); if (tv === null) return toast(BADTIME);
    const mt = DPRE;   // from a job: the stop is the job's, whatever reason he picks
    const s = tv ? tsOn(tv, pickedDay('dts')) : Date.now();
    const de = RULES.downErr({ s, wellId: w.id, stops: S.dt, now: Date.now() }); if (de) return toast(de); const rr = r === L.OTHER ? 'Other' : r, f = { id: uid(), w: w.id, s, e: null, r: rr, o: r === L.OTHER ? o : mt ? [mt.l && mt.l !== r ? mt.l : '', mt.o].filter(Boolean).join(' — ') : '', src: mt ? mt.src : 'tech' }; if (mt) f.mid = mt.mid;
    REPO.field.addStop(f, { ref: w.id, refn: w.n, f: 'داون تايم', a: '', b: `${rr} من ${hm(s)}`, day: curDay() }); save(); closeModal(); afterBox(); toast('اتسجلت الوقفة');
  }
  function upBox(w) {
    BW = w;
    modal(`<h3>${esc(w.n)}: ${hidOff(w) && !L.openEvent(S.dt, w.id) ? 'اتفتح' : 'رجع اشتغل'}</h3><label>الساعة كام؟</label>${timeInput('uts', Date.now())}${dayPick('uts')}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="upok">تمام</button></div>`);
    tWatch('uts');
  }
  function upOk() {
    const w = BW || FM.w, e = L.openEvent(S.dt, w.id), found = !e && hidOff(w); if (!e && !found) return closeModal();
    const tv = readTime('uts'); if (tv === null) return toast(BADTIME);
    const t = tv ? tsOn(tv, pickedDay('uts')) : Date.now(); const ue = RULES.upErr(t, e || { s: 0 }, Date.now()); if (ue) return toast(ue);
    // (a hidden well with no stop written on it: it was shut until now; the engineer is asked to show it or not)
    if (found) REPO.field.addStop({ id: uid(), w: w.id, s: Math.min(t - 6e4, L.dayWindow(L.prodDay(t, H()), H())[0]), e: t, r: 'SI', o: '', src: 'hid' }, { ref: w.id, refn: w.n, f: 'رجع اشتغل', a: 'مخفي ومقفول', b: 'مفتوح ' + hm(t), day: curDay() });
    else REPO.field.endStop(w.id, t, '', { ref: w.id, refn: w.n, f: 'رجع اشتغل', a: e.r, b: hm(t), day: curDay() });
    save(); closeModal(); afterBox(); toast(w.hid ? 'اتسجل، والمهندس هيتسأل يظهره ولا لأ' : 'اتسجل');
  }

  // ---------------- samples ----------------
  function sampleResults(aid) {
    const q = latinDigits(V.sq || '').trim();
    const m = WELLS.filter(w => !w.hid && (!aid || w.a === aid) && wellMatch(q)(w)).sort((a, b) => L.natural(a.n, b.n));
    return `<div class="wpl">${m.map(w => `<button type="button" class="wpi" data-act="spick" data-w="${w.id}">${tchip(w.t)} <b dir="ltr">${esc(w.n)}</b>${aid ? '' : `<span class="mute">${esc(areaOf(w.a).n)}</span>`}</button>`).join('')}${q && !m.length ? '<p class="empty">مفيش بير بالاسم ده</p>' : ''}</div>
      ${q ? `<div class="picks"><button class="pick other" data-act="sother">نقطة مش بير: <b dir="auto">${esc(q)}</b> <span class="mute">(محطة، خط، فاصل…)</span></button></div>` : '<p class="mute" style="margin:6px 2px 0">لو العينة من نقطة مش بير (محطة، خط، فاصل) اكتب اسمها فوق.</p>'}`;
  }
  function saveSample() {
    const w = V.sw || null, pt = V.spt || ''; if (!w && !pt) return toast('اختار البير أو النقطة');
    const kind = $('#sk .on').dataset.v; const ts = Date.now();
    const sid = uid(), aid = w && WBY[w] ? WBY[w].a : (V.v === 'area' ? V.a : ''); REPO.field.addSample({ id: sid, ts, day: curDay(), a: aid, w, pt, kind, n: ($('#sn').value || '').trim() });
    V.sw = null; V.spt = ''; V.sq = ''; save(); render(); toast('اتسجلت العينة');
  }
  // ---------------- export ----------------
  function vExport() {
    const d = curDay(), from = V.from || d, to = V.to || d, sel = V.sel || [S.ui.lastArea || SEED.areas[0].id];
    let h = top('إرسال الداتا', BKW('للشيت، أو PDF على الواتساب، أو Excel')) + '<main class="wrap">';
    h += `<div class="card"><h3 style="margin:0 0 6px">${BKW('الشيت')}</h3><p style="margin:0 0 10px" data-sync>${syncLine()}</p>${SYNC.url() ? `<button class="btn pen wide" data-act="syncnow">${canPlan() ? 'Update' : 'ابعت واستلم القرايات'}</button><p class="mute" style="margin-bottom:0">التطبيق بيبعت لوحده كل شوية لما يلاقي نت. الزرار ده لو عاوز تبعت حالًا.</p>` : BKW('<p class="mute" style="margin:0">لما الأدمن يحط رابط الشيت، القرايات هتتبعت لوحدها.</p>')}</div><div class="card">`;
    h += (canPlan() ? `<div class="two"><div><label class="lab">من يوم</label><input class="in" type="date" id="ef" value="${from}" max="${d}"></div><div><label class="lab">لحد يوم</label><input class="in" type="date" id="et" value="${to}" max="${d}"></div></div>` : `<p class="lab" style="margin:0">داتا النهارده: ${esc(arDay(d))}</p>`) + `
      <p class="lab" style="margin-top:14px">المناطق</p>${SEED.areas.map(a => `<label class="ck"><input type="checkbox" data-ea="${a.id}" ${sel.includes(a.id) ? 'checked' : ''}>${esc(a.n)}</label>`).join('')}
      <button class="btn wa wide" style="margin-top:12px" data-act="pdf">${ic('share')} ابعت PDF على الواتساب</button>
      <button class="btn wa2 wide" style="margin-top:8px" data-act="img">${ic('share')} ابعت صور على الواتساب</button>
      <button class="btn wide" style="margin-top:8px" data-act="xlsx">${ic('dl')} طلّع ملف Excel</button></div>
      <p class="mute">الـ PDF فيه صفحة لكل منطقة (صفحتين لو الكومنتات كتير): جدول لكل نوع بير وجنب كل بير نسبة الديزل، والمانيفولد، والكيميكال، ووقفات اليوم، والكومنتات. الآبار المقفولة من قبل اليوم مش بتظهر، وورقة الديزل لوحدها بتتبعت من تابة الديزل. الصور نفس الصفحات بس كل صفحة صورة، أسهل تتفتح على الموبايل. لما تدوس، اختار واتساب من القايمة اللي هتظهر.</p>
      <p class="mute">الـ Excel فيه تابة لكل نوع بير، وتابة للديزل بنفس شكل ورقة الديزل، والكيميكال، والداون تايم وساعات التشغيل، والعينات${isAdmin() ? '، وسجل التعديلات' : ''}.</p>`;
    if (canPlan() && SEED.avocet) h += `<div class="card"><h3 style="margin:0 0 6px">الأفوسيت وقرايات التقرير</h3>
      <label class="lab">يوم الإنتاج</label><input class="in" type="date" id="avd" value="${avDay()}" max="${d}">
      <p class="avs" id="avs">${avStatus(avDay())}</p>
      <button class="btn pen wide" data-act="avocet">${ic('share')} ابعت شيت الأفوسيت</button>
      <div class="btns" style="margin-top:8px"><button class="btn hasb" data-act="go" data-v="avw">آبار الأفوسيت${avAskN() ? ` <b class="nbdg">${avAskN()}</b>` : ''}</button><button class="btn" data-act="repread">قرايات التقرير</button></div>
      <p class="mute" style="margin-bottom:0">شيت الأفوسيت: نفس تابات الأفوسيت وأعمدته وترتيب آباره، ومعاه المانيفولدات. ابعته لميل الشركة وافتحه من ملف الماكرو <bdi dir="ltr">Avocet_Copy.xlsm</bdi>، ودوس COPY لكل تابة. قرايات التقرير: نفس صفوف وأعمدة تقرير الإنتاج، تلزقها في مكانها. البير اللي ملوش قراية في اليوم ده بياخد آخر قراية ليه وبتبقى صفرا، والخانة الحمرا ناقصة لازم تتراجع، وتابة «مراجعة» فيها كل خانة وجت منين. لو طلّعته لنفس اليوم تاني (الصبح مثلا)، اللي اتغير من آخر مرة بيبقى أزرق.</p></div>`;
    if (canPlan() && window.PMAIL && SEED.wf) h += `<div class="card"><h3 style="margin:0 0 6px">ميل الإنتاج اليومي</h3>
      <label class="lab">يوم الإنتاج</label><input class="in" type="date" id="pmd" value="${pmDay()}" max="${d}">
      <p class="avs" id="pms">${pmStatus(pmDay())}</p>
      <button class="btn pen wide" data-act="pmail">${ic('share')} اعمل الميل</button>
      <div class="btns" style="margin-top:8px"><button class="btn" data-act="irot">الآبار المتقطعة</button>${SEED.pmfix && SEED.pmfix.truck ? '<button class="btn" data-act="mtk">التركة</button>' : ''}<button class="btn" data-act="wfx">شبكة الـ WF</button></div>
      <p class="mute" style="margin-bottom:0">بالشكل الجديد أو بالشكل القديم بتاع Outlook، تختار وانت فاتح الميل. فيه: شغل المهندس على الآبار، والمتقطع، والـ Deferred Production، وجدول شبكة الـ WF، والعينات. اللي البرنامج مش عارفه بيفضل ** بالأصفر، تكمّله في Outlook.</p></div>`;
    return h + '</main>' + tabs('export');
  }
  const avAskN = () => window.AVP ? wellAsks().filter(q => q.q === 'new' || q.q === 'type').length : 0;
  // the Avocet sheet: for the production day that ended (the report of a day comes the next morning)
  const avDay = () => { if (V.avd) return V.avd; const h = new Date().getHours(); return h >= H() && h < 12 ? L.addDays(curDay(), -1) : curDay(); };
  function avStatus(d) {
    const [a, b] = L.dayWindow(d, H()), down = new Set(S.dt.filter(e => WBY[e.w] && !WBY[e.w].hid && e.s < b && (e.e == null || e.e > a)).map(e => e.w)).size;
    let s = `ساعات التشغيل وأسباب الوقفات من وقفات البرنامج: <b>${down}</b> بير ${down === 1 ? 'وقف' : 'وقفوا'} في اليوم ده.`;
    if (d >= curDay()) s += '<br><b class="warn">اليوم ده لسه مخلصش</b>: البير الواقف دلوقتي محسوب واقف لحد ' + H() + ' الصبح، والشغال شغال. لو حصل تغيير بالليل طلّع الشيت تاني الصبح.';
    const p = (S.avs || {})[d]; if (p && p.t) s += `<br>آخر مرة طلّعت شيت Avocet لليوم ده: <b>${new Date(p.t).toDateString() === new Date().toDateString() ? hm(p.t) : L.stamp(p.t)}</b>${p.byn && p.by !== S.me ? ' (' + esc(p.byn) + ')' : ''}. اللي اتغير من ساعتها هيبقى أزرق.`;
    return s;
  }
  async function doAvocet() {
    const d = ($('#avd') && $('#avd').value) || avDay();
    if (!/^\d{4}-\d\d-\d\d$/.test(d) || d > curDay()) return toast('راجع اليوم');
    let res;
    const prev = (S.avs || {})[d] || null;
    try { res = AV.build({ S, A: avList(), L, wells: WELLS, day: d, H: H(), now: Date.now(), prev, ref: SEED.ref, rot: rotNow(), net: wfNet() }); }
    catch (e) { return toast('حصلت مشكلة في شيت Avocet: ' + (e.message || e)); }
    const r = await shareFile(`Avocet_${d}.xlsx`, XLSX.buildXlsx(res.sheets), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    if (r !== 'ok') return;
    // what this sheet had: the next sheet of the same day shows what changed since
    REPO.config.saveAvocet(d, res.snap.r, L.addDays(curDay(), -30));
    save(); const s = $('#avs'); if (s) s.innerHTML = avStatus(avDay());
    const msg = [prev ? (res.changes.length ? `اتغير ${res.changes.length} من آخر مرة (أزرق)` : 'مفيش حاجة اتغيرت من آخر مرة') : '', res.stats.r ? `${res.stats.r} خانة حمرا` : ''].filter(Boolean).join('، ');
    if (msg) toast(msg);
  }
  // the readings for the production report: the report of the next morning; on the rows of the newest approved report
  async function doRepRead() {
    const d = ($('#avd') && $('#avd').value) || avDay();
    if (!/^\d{4}-\d\d-\d\d$/.test(d) || d > curDay()) return toast('راجع اليوم');
    const rd = Object.keys(S.reps || {}).filter(k => S.reps[k].ord && (S.reps[k].ord.wd || []).length).sort().pop(), ord = rd ? S.reps[rd].ord : SEED.repord;
    if (!ord) return toast('اعمد تقرير إنتاج الأول عشان البرنامج يعرف ترتيب صفوفه');
    let res;
    try { res = AV.report({ S, A: avList(), L, wells: WELLS, day: d, H: H(), now: Date.now(), ord, ref: SEED.ref, rot: rotNow(), net: wfNet() }); }
    catch (e) { return toast('حصلت مشكلة في قرايات التقرير: ' + (e.message || e)); }
    const r = await shareFile(`AG_OIL_REPORT_readings_${L.addDays(d, 1)}.xlsx`, XLSX.buildXlsx(res.sheets), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    if (r === 'ok' && res.stats.r) toast(`فيه ${res.stats.r} خانة حمرا: راجعها في تابة «مراجعة»`);
  }
  function exportOpts() {
    const from = $('#ef') ? $('#ef').value : curDay(), to = $('#et') ? $('#et').value : curDay(), areas = [...document.querySelectorAll('[data-ea]:checked')].map(x => x.dataset.ea);
    if (!from || !to || from > to) { toast('راجع التاريخ'); return null; } if (!areas.length) { toast('اختار منطقة على الأقل'); return null; }
    if (L.addDays(from, 31) < to) { toast('أقصى مدة شهر'); return null; }
    return { from, to, areas, audit: isAdmin(), now: Date.now() };
  }
  async function doExport() {
    const o = exportOpts(); if (!o) return;
    const sheets = L.exportSheets(S, SEEDX(), WELLS, o);
    if (!sheets.length) return toast('مفيش داتا في الأيام دي');
    const bytes = XLSX.buildXlsx(sheets); const name = `ag-survey_${o.from}${o.to !== o.from ? '_' + o.to : ''}.xlsx`;
    await shareFile(name, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  async function doPdf() {
    const o = exportOpts(); if (!o) return;
    if (L.addDays(o.from, 6) < o.to) return toast('الـ PDF لحد أسبوع بس. للمدة الأطول استخدم Excel');
    toast('بيجهز الـ PDF…');
    try {
      const bytes = await PDF.buildPdf(S, SEEDX(), WELLS, L, o);
      const an = o.areas.length === 1 ? '_' + o.areas[0] : '';
      await shareFile(`survey${an}_${o.from}${o.to !== o.from ? '_' + o.to : ''}.pdf`, bytes, 'application/pdf');
    } catch (e) { toast('حصلت مشكلة في الـ PDF: ' + (e.message || e)); }
  }
  // a picture of pressures, today first and yesterday beside it (yesterday is only in the picture, never on the technician's screen); in Arabic from a technician, in English from an engineer or the admin
  // o = { name: the file, ar / en: { title, sub, cols: the first columns }, rows: [[the first boxes..., today, yesterday]], by: a Set of names }
  async function cmpImage(o, d) {
    toast('بيجهز الصورة…'); const en = canWells(), T = en ? o.en : o.ar, [y, m, dd] = d.split('-').map(Number), n = T.cols.length;
    const day = new Date(y, m - 1, dd, 12).toLocaleDateString(en ? 'en-GB' : 'ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), txt = v => v == null || v === '' ? '—' : String(v);
    const rows = o.rows.map(r => { const a = L.toNum(r[n]), b = L.toNum(r[n + 1]), df = a == null || b == null ? null : Math.round((a - b) * 100) / 100; return r.slice(0, n).concat([txt(r[n]), txt(r[n + 1]), df == null ? '—' : df > 0 ? '+' + df : String(df)]); });
    try {
      const jpeg = await PDF.gridImage({ rtl: !en, title: T.title, sub: `${T.sub} · ${day}`, cols: T.cols.map((h, i) => i ? { h, c: 1 } : { h }).concat((en ? ['Today', 'Yesterday', 'Change'] : ['النهارده', 'امبارح', 'الفرق']).map((h, i) => ({ h: i < 2 ? h + ' (psi)' : h, c: 1, b: i === 0 }))), rows, foot: o.by.size ? [en ? 'By:' : 'بواسطة:', [...o.by].join(' · ')] : null });
      await shareFile(`${o.name}_${d}.jpg`, jpeg, 'image/jpeg');
    } catch (e) { toast('حصلت مشكلة في الصورة: ' + (e.message || e)); }
  }
  // the manifolds of an area, or one of them (pid)
  function doPressImage(aid, d, pid) {
    const a = areaOf(aid), ps = SEED.points.filter(p => p.a === aid && (!pid || p.id === pid)).sort((x, y) => x.o - y.o); if (!ps.length) return;
    const D = dayGet(d), Y = dayGet(L.addDays(d, -1)), g = (Q, p, hd) => { const x = (Q.p || {})[p.id]; return x ? x.h[hd || '-'] ?? '' : ''; }, by = new Set(), en = canWells(); for (const p of ps) { const x = D.p[p.id]; if (x && x.byn) by.add(x.byn); }
    const hn = hd => !hd ? (en ? 'Pressure' : 'الضغط') : en ? (/^[A-Z]$/.test(hd) ? 'Header ' + hd : hd) : ptAr(hd) || 'Header ' + hd;
    const rows = ps.flatMap(p => p.h.map(hd => (pid ? [hn(hd)] : [p.n, hd ? hn(hd).replace('Header ', '') : '—']).concat([g(D, p, hd), g(Y, p, hd)])));
    return cmpImage({ name: pid ? pid.replace(/^p-/, '') : 'manifold_' + aid, by, rows, en: { title: pid ? ps[0].n : 'Manifolds & Lines', sub: a.full, cols: pid ? ['Header'] : ['Point', 'Header'] }, ar: { title: pid ? ps[0].n : 'المانيفولدات والخطوط', sub: a.n, cols: pid ? ['الهيدر'] : ['المانيفولد', 'الهيدر'] } }, d);
  }
  // the diesel sheet of an area: every tank, those of no well too (a power house, a station); in Arabic from a technician, in English from an engineer or the admin
  async function dieselImage(aid, d) {
    const ts = areaTanks(aid); if (!ts.length) return; toast('بيجهز الصورة…');
    const en = canWells(), D = dayGet(d), a = areaOf(aid), num = {}, all = {}, by = new Set(); for (const t of ts) all[t.place] = (all[t.place] || 0) + 1;
    const rows = ts.map(t => { const x = D.d[t.id], v = x ? L.toNum(x.v) : null; if (x && x.byn) by.add(x.byn); num[t.place] = (num[t.place] || 0) + 1;
      return [t.place + (all[t.place] > 1 ? ` (${num[t.place]})` : ''), t.code || '—', t.cap ? t.cap.toLocaleString('en') : '—', v == null ? '—' : { t: v + '%', warn: v < S.cfg.dieselMin }]; });
    const cols = (en ? ['Tank', 'Code', 'Capacity (L)', 'Level'] : ['التانك', 'الكود', 'السعة (لتر)', 'النسبة']).map((h, i) => Object.assign({ h }, i ? { c: 1 } : {}, i === 3 ? { b: 1 } : {})).filter((c, i) => (i !== 1 && i !== 2) || rows.some(r => r[i] !== '—'));
    const keep = [0, 1, 2, 3].filter(i => (i !== 1 && i !== 2) || rows.some(r => r[i] !== '—')), [y, m, dd] = d.split('-').map(Number);
    const day = new Date(y, m - 1, dd, 12).toLocaleDateString(en ? 'en-GB' : 'ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    try {
      const jpeg = await PDF.gridImage({ rtl: !en, title: en ? 'Diesel Tanks' : 'تانكات الديزل', sub: `${en ? a.full : a.n} · ${day}`, cols, rows: rows.map(r => keep.map(i => r[i])), foot: by.size ? [en ? 'By:' : 'بواسطة:', [...by].join(' · ')] : null });
      await shareFile(`diesel_${aid}_${d}.jpg`, jpeg, 'image/jpeg');
    } catch (e) { toast('حصلت مشكلة في الصورة: ' + (e.message || e)); }
  }
  async function doImages() {
    const o = exportOpts(); if (!o) return;
    if (L.addDays(o.from, 6) < o.to) return toast('الصور لحد أسبوع بس');
    toast('بيجهز الصور…');
    try {
      const imgs = await PDF.buildImages(S, SEEDX(), WELLS, L, o);
      if (imgs.length > 30) return toast(`دول ${imgs.length} صورة. قلّل الأيام أو المناطق (لحد 30 صورة)`);
      await shareFiles(imgs.map(x => ({ name: x.name, bytes: x.jpeg, mime: 'image/jpeg' })));
    } catch (e) { toast('حصلت مشكلة في الصور: ' + (e.message || e)); }
  }
  async function shareFiles(list) {
    if (list.length === 1) return shareFile(list[0].name, list[0].bytes, list[0].mime);
    if (Cap && Cap.Filesystem && Cap.Share) {
      try { const uris = []; for (const f of list) { const r = await Cap.Filesystem.writeFile({ path: f.name, data: b64(f.bytes), directory: 'CACHE' }); uris.push(r.uri); } await Cap.Share.share({ title: 'AG Survey', files: uris, dialogTitle: 'ابعت الصور' }); return; }
      catch (e) { if (e && /cancel/i.test(String(e.message || e))) return; toast('مقدرتش أشارك الصور: ' + (e.message || e)); return; }
    }
    if (await webShare(list)) return;
    for (const f of list) { await shareFile(f.name, f.bytes, f.mime, true); await new Promise(r => setTimeout(r, 300)); }
  }
  // iPhone / touch screens: the system share sheet (WhatsApp…); a computer downloads the file
  async function webShare(list) {
    if (Cap || !navigator.canShare || !window.matchMedia || !matchMedia('(pointer:coarse)').matches) return false;
    try {
      const files = list.map(f => new File([f.bytes], f.name, { type: f.mime }));
      if (!navigator.canShare({ files })) return false;
      await navigator.share({ files, title: 'AG Survey' }); return 'ok';
    } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; return false; }
  }
  async function copyText(t) { try { await navigator.clipboard.writeText(t); toast('اتنسخ'); } catch (e) { const x = document.createElement('textarea'); x.value = t; document.body.appendChild(x); x.select(); try { document.execCommand('copy'); toast('اتنسخ'); } catch (e2) { toast('مقدرتش أنسخ'); } x.remove(); } }
  function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
  // the day's files in one folder (dayfiles.js): each one is made by the function its own button uses; while BAG is open what they would share is kept there instead
  let BAG = null;
  async function caught(fn) { const bag = BAG = []; try { await fn(); } finally { BAG = null; } return bag; }
  const dayOut = {
    mail: d => [{ name: `AG_Production_Activity_${PMAIL.dmy(d)}.eml`, bytes: new TextEncoder().encode(PMAIL.eml(pmBuild(d))) }],
    avocet: d => onDay(d, doAvocet), report: d => onDay(d, doRepRead),
    survey: async d => [{ name: `survey_${d}.pdf`, bytes: await PDF.buildPdf(S, SEEDX(), WELLS, L, { from: d, to: d, areas: SEED.areas.map(a => a.id), now: Date.now() }) }],
    diesel: d => caught(async () => { for (const a of SEED.areas) if (areaTanks(a.id).some(t => dayGet(d).d[t.id])) await dieselImage(a.id, d); }),
    excel: d => { const sh = L.exportSheets(S, SEEDX(), WELLS, { from: d, to: d, areas: SEED.areas.map(a => a.id), audit: false, now: Date.now() }); return sh.length ? [{ name: `ag-survey_${d}.xlsx`, bytes: XLSX.buildXlsx(sh) }] : []; },   // (without the change log, whoever makes it: the log is the admin's to see)
  };
  // the Avocet sheet and the report's readings read their day from the screen's own box
  async function onDay(d, fn) { const b = $('#avd'), t = b && b.value, v = V.avd; V.avd = d; if (b) b.value = d; try { return await caught(fn); } finally { V.avd = v; if (b) b.value = t; } }
  // files into a folder of the phone: Documents/Hudhud/<dir>. A folder left by an older install of the app cannot be written in: a new name.
  // Android 10 and older keep Documents closed to an app: its own folder on the storage. -> the folder, as the person will look for it
  async function saveFiles(dir, files) {
    const t = hm(Date.now()).replace(':', ''), own = 'Android/data/com.mohakim.wellsurvey/files/'; let last = null;
    for (const [where, at, show] of [['DOCUMENTS', `Hudhud/${dir}`, 'Documents/'], ['DOCUMENTS', `Hudhud/${dir}_${t}`, 'Documents/'], ['EXTERNAL', `Hudhud/${dir}`, own]]) {
      try { for (const f of files) await Cap.Filesystem.writeFile({ path: `${at}/${f.name}`, data: b64(f.bytes), directory: where, recursive: true }); return show + at; } catch (e) { last = e; }
    }
    throw last;
  }
  // 'ok' shared (or downloaded), 'cancel' the share list was closed, false it did not work
  async function shareFile(name, bytes, mime, noWeb) {
    if (BAG) { BAG.push({ name, bytes, mime }); return 'ok'; }
    if (!noWeb) { const w = await webShare([{ name, bytes, mime }]); if (w) return w; }
    if (Cap && Cap.Filesystem && Cap.Share) {
      try { const r = await Cap.Filesystem.writeFile({ path: name, data: b64(bytes), directory: 'CACHE' }); await Cap.Share.share({ title: name, files: [r.uri], dialogTitle: 'ابعت الملف' }); return 'ok'; }
      catch (e) { if (e && /cancel/i.test(String(e.message || e))) return 'cancel'; toast('مقدرتش أشارك الملف: ' + (e.message || e)); return false; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    return 'ok';
  }

  // ---------------- daily reports: close the wells the report says are stopped, update targets, compare ----------------
  let RP = null; // the files being read: { files, day, plan, rec } or { busy } or { err }
  const repIt = (w, x) => ({ i: w.id, n: w.n, x: x || '' });
  const REP_TB = { gas: 'في شيت الجاز ليفت', water: 'في جدول آبار المية', oil: 'في جدول آبار الزيت' };
  const repXs = c => `الإنتاج: ${c.rp ? REP.desc(c.rp) : 'مش موجود'} · الهندسية: ${REP.desc(c.re)}`;
  const repWhy = a => `في البرنامج ${TYPE_AR[a.from] || a.from} · ${a.why === 'table' ? REP_TB[REP.tableOf(a.r)] : 'في التقرير'}: ${a.r.st || '—'}`;
  // the type a report gives a well it has and the app does not: its status word, else where it is (the water flood
  // injectors and source wells, the engineering report's gas wells); '' when it does not say
  function repType(r) {
    const st = String(r.st || '').trim().toUpperCase(), sh = String(r.sheet || '');
    if (/^G\s*\/\s*L$|^GL$|GAS\s*LIFT/.test(st)) return 'GL'; if (/^ESP$/.test(st)) return 'ESP'; if (/^SRP$|^ROD/.test(st)) return 'SRP';
    if (/^INJ/.test(st)) return 'WIW'; if (/^WSW$/.test(st)) return 'WSW'; if (/^(LIFT|P\.?\s*L)$/.test(st)) return 'PL'; if (/^(NF|N\.F|G\.?\s*W)$/.test(st)) return 'NF';
    if (/water\s*flood/i.test(sh)) return (r.cols || []).includes('req') ? 'WIW' : 'WSW';
    if (r.gt || /gas\s*wells/i.test(sh)) return 'NF';
    return '';
  }
  function repRecord(P, files) {
    const n = v => REP.num(v), u = me();
    return { day: P.day, files: files.map(f => f.name), date: files.map(f => f.date).filter(Boolean).sort().pop() || '', by: S.me, byn: u ? u.name : '', t: Date.now(), stale: P.stale ? 1 : 0, hidStop: P.hidStop,
      close: P.close.map(c => repIt(c.w, c.r.cause || '')), tg: P.tg.map(c => repIt(c.w, `${c.f === 'k' ? 'Factor' : 'التارجت'}: ${c.a || '—'} ← ${c.b || (c.f === 'k' ? 'قراية مباشرة' : '—')}`)),
      running: P.running.map(c => repIt(c.w, `التقرير ${n(c.r.hrs)} ساعة · كان واقف من ${L.stamp(c.e.s)} · اشتغل ${L.stamp(c.at)}`)),
      hidRun: P.hidRun.map(c => repIt(c.w, `${c.r.st} · ${n(c.r.hrs)} ساعة`)),
      hrs: P.hrs.map(c => { const v = hrsPick(c); return repIt(c.w, `التقرير ${c.rep} ساعة · البرنامج ${c.app}${c.r.cause ? ' · ' + c.r.cause : ''}${v == null ? ' · فضلت ساعات البرنامج' : ' · اتعتمد ' + v + ' ساعة'}`); }),
      hrsAsk: P.hrs.map(c => ({ i: c.w.id, n: c.w.n, rep: c.rep, app: c.app, c: c.r.cause || '', pick: RP && RP.hs ? RP.hs[c.w.id] : undefined })),
      types: P.ask.map(a => repIt(a.w, `${repWhy(a)} · ${a.set ? 'اتغير لـ ' + (TYPE_AR[a.set] || a.set) : 'متغيرش، فضل ' + (TYPE_AR[a.from] || a.from)}`)),
      ask: P.ask.map(a => ({ i: a.w.id, n: a.w.n, x: repWhy(a), from: a.from, ty: a.ty, set: a.set })),
      xs: P.xs.map(c => repIt(c.w, `${repXs(c)} · ${c.set ? 'اتقفل' : 'متقفلش'}`)),
      xsAsk: P.xs.map(c => ({ i: c.w.id, n: c.w.n, x: repXs(c), set: c.set })),
      xd: P.xd.map(d => repIt(d.w, d.x)), xdate: P.xdate || null, tgs: P.tgs || null, nt: P.tests.length, gskip: P.gasSkip || 0, gwarn: files.some(f => f.kind === 'oil') && !files.some(f => f.kind === 'eng') && !P.gas ? 1 : 0, defm: P.defm, eng: P.eng ? P.eng.d : null,
      dup: P.dup.map(d => repIt(d.w, d.rows ? 'مرتين في الشيت: ' + d.rows.map(r => `${r.st}${REP.num(r.hrs) != null ? ' ' + REP.num(r.hrs) + ' ساعة' : ''}`).join(' و') + ' · متقفلش'
        : `${d.f === 'k' ? 'Factor' : 'التارجت'} في الشيت مرتين: ${d.v.map(v => v || 'قراية مباشرة').join(' و')} · متغيرش`)),
      keep: P.keep.map(c => repIt(c.w, 'في البرنامج مسجل إنه اشتغل ' + L.stamp(c.e.e))),
      miss: P.miss.map(r => { const t = repType(r), g = t === 'WIW' && n(r.req) > 0 ? n(r.req) : null; return Object.assign({ n: String(r.n).trim(), x: r.st || '', t }, g ? { g } : {}); }), absent: P.absent.map(w => repIt(w)) };
  }
  /* the hours of a well the report and the app differ on: the engineer picks the report's, the app's (the default: a report can
     be of another day, and the intermittent wells are opened one day and shut in the next) or writes the number. Returns the
     hours to set, or null to keep the app's */
  function hrsPick(c) {
    const p = RP && RP.hs ? RP.hs[c.w.id] : undefined;
    if (p === 'rep') return Math.max(0, Math.min(24, c.rep));
    if (typeof p === 'number') return p;
    return null;
  }
  const gasWells = () => { const ds = Object.keys(S.eng || {}).sort(); for (let i = ds.length - 1; i >= 0; i--) if ((S.eng[ds[i]].gw || []).length) return S.eng[ds[i]].gw; return []; };
  function repPlanNow() {
    RP.plan = REP.plan({ files: RP.files, wells: WELLS, alias: SEED.alias, dt: S.dt, day: RP.day, L, h: H(), now: Date.now(), today: curDay(), ty: RP.ty || {}, xs: RP.xs || {}, gasw: gasWells(), engD: Object.keys(S.eng || {}).sort().pop(), hfix: Object.fromEntries(Object.entries((S.hfix || {})[RP.day] || {}).map(([k, v]) => [k, v.h])) });
    RP.rec = repRecord(RP.plan, RP.files);
  }
  async function repRead(list) {
    const fl = [...(list || [])]; if (!fl.length) return;
    RP = { busy: true }; render();
    try {
      const files = [];
      for (const f of fl) files.push(REP.extract(await XL.read(new Uint8Array(await f.arrayBuffer())), f.name));
      const ok = files.filter(f => f.kind !== 'other'); if (!ok.length) throw new Error('مفيش فيها جدول آبار (WELL NAME) البرنامج يعرفه');
      const d = ok.filter(f => f.kind === 'oil').concat(ok).map(f => f.date).filter(Boolean)[0];
      RP = { files: ok, day: d ? L.addDays(d, -1) : L.addDays(curDay(), -1) }; repPlanNow();
    } catch (e) { RP = { err: 'مقدرتش أقرا الملف: ' + (e && e.message || e) }; logErr('report: ' + (e && e.message || e)); }
    render();
  }
  const REPS = rp => [['close', rp ? 'هيتقفلوا: واقفين في التقرير وشغالين في البرنامج' : 'اتقفلوا: كانوا واقفين في التقرير', 'dn'], ['tg', rp ? 'هيتحدّث التارجت' : 'اتحدّث التارجت', ''],
    ['running', rp ? 'هيرجعوا شغالين: شغالين في التقرير وواقفين في البرنامج' : 'رجعوا شغالين: كانوا شغالين في التقرير', 'up'], ['hidRun', rp ? 'شغالين في التقرير ومخفيين عن الفنيين: هتتسأل عليهم بعد ما تعتمد' : 'شغالين في التقرير ومخفيين عن الفنيين', 'w'], ['hrs', 'ساعات التشغيل مختلفة', 'w'], ['types', 'النوع مختلف', 'w'], ['dup', 'مكرر في الشيت بحالتين أو رقمين: متعملهوش حاجة', 'w'], ['xs', 'الإنتاج والهندسية مختلفين: واقف ولا شغال', 'w'], ['xd', 'فروق تانية بين الإنتاج والهندسية', 'w'],
    ['keep', 'واقفين في التقرير ومتقفلوش', 'w'], ['miss', 'في التقرير ومش في البرنامج', ''], ['absent', 'ظاهرين للفنيين ومش في التقرير', '']];
  function repHtml(rec, preview) {
    let h = `<div class="card"><h3 style="margin:0 0 4px">تقرير يوم ${esc(arDay(rec.day))}</h3><p class="mute" style="margin:0">${rec.files.map(esc).join('، ')}${preview ? '' : ` · عمله ${esc(rec.byn || '')} ${esc(L.stamp(rec.t))}`}</p>`;
    if (preview) h += `<label class="lab" style="margin-top:10px">يوم الإنتاج اللي التقرير بيتكلم عنه <em>(تقرير الصبح = اليوم اللي قبله من 6 لـ 6)</em></label><input class="in" type="date" id="rpday" value="${rec.day}" max="${curDay()}">`;
    if (rec.stale) h += `<div class="banner">التقرير ده عن يوم فات عليه أكتر من يوم. الآبار اللي هتتقفل هتبقى واقفة من يومه، ولو فيه بير رجع اشتغل من وقتها، الفني يسجل إنه رجع.</div>`;
    const cnt = k => (rec[k] || []).length, any = ['hidRun', 'hrs', 'types', 'keep', 'dup', 'xs', 'xd'].some(k => cnt(k));
    h += `<div class="rchips">${cnt('close') ? `<span class="chip dn"><b>${cnt('close')}</b> ${preview ? 'هيتقفلوا' : 'اتقفلوا'}</span>` : ''}${cnt('running') ? `<span class="chip up"><b>${cnt('running')}</b> ${preview ? 'هيرجعوا شغالين' : 'رجعوا شغالين'}</span>` : ''}${cnt('tg') ? `<span class="chip"><b>${cnt('tg')}</b> تارجت</span>` : ''}${rec.nt ? `<span class="chip"><b>${rec.nt}</b> تست ${preview ? 'هيتحدّث' : 'اتحدّث'}</span>` : ''}${rec.eng ? `<span class="chip">Rig & Rigless ${esc(rec.eng.slice(5))}</span>` : ''}${any ? `<span class="chip w"><b>${['hidRun', 'hrs', 'types', 'keep', 'dup', 'xs', 'xd'].reduce((n, k) => n + cnt(k), 0)}</b> فرق محتاج مراجعة</span>` : '<span class="chip">مفيش فرق في الحالة والساعات</span>'}</div>`;
    if (rec.gwarn) h += `<div class="banner" style="margin-top:10px">تقرير الإنتاج بيكتب آبار الغاز SI حتى لو شغالة، والبرنامج لسه معندوش قايمة آبار الغاز. ارفع تقرير الهندسية معاه مرة عشان آبار الغاز متتقفلش غلط.</div>`;
    if (rec.gskip) h += `<p class="mute" style="margin:8px 0 0">آبار الغاز حالتها من تقرير الهندسية، فمتقفلتش من تقرير الإنتاج.</p>`;
    if (rec.xdate) h += `<div class="banner" style="margin-top:10px">تقرير الهندسية بتاريخ ${esc(rec.xdate.eng)} وتقرير الإنتاج بتاريخ ${esc(rec.xdate.oil)}. مش نفس اليوم، فمقارنتش بينهم.</div>`;
    if (rec.tgs && rec.tgs.old) h += `<div class="banner" style="margin-top:10px">تقرير الهندسية ده بتاريخ ${esc(rec.tgs.d)}، والبرنامج عنده الأحدث منه (${esc(rec.tgs.old)})، فتارجت الـ Gas Lift متغيرش.</div>`;
    else if (rec.tgs && (rec.tgs.miss || []).length) h += `<p class="mute" style="margin:8px 0 0">تارجت الـ Gas Lift من تقرير الهندسية بتاريخ ${esc(rec.tgs.d)}. ملهمش تارجت فيه وفضلوا زي ما هم: <bdi dir="ltr">${rec.tgs.miss.map(esc).join(', ')}</bdi>.</p>`;
    if (rec.hidStop) h += `<p class="mute" style="margin:8px 0 0">و${rec.hidStop} بير مخفي عن الفنيين واقف في التقرير، دول متقفلوش في البرنامج.</p>`;
    h += preview ? `<div class="btns" style="margin-top:12px"><button class="btn" data-act="repclear">إلغاء</button><button class="btn pen" data-act="repok">${cnt('close') || cnt('running') || cnt('tg') || rec.nt || rec.eng ? 'اعتمد' : 'احفظ المقارنة'}</button></div>`
      : `<button class="btn wa wide" style="margin-top:12px" data-act="repshare" data-d="${rec.day}">${ic('share')} ابعت المقارنة</button>`;
    h += '</div>';
    if (preview && (rec.ask || []).length) h += `<section class="sec rsec w"><h3>نوعه في الشيت غير البرنامج: اتغير؟ <small>${rec.ask.length}</small></h3>
      <p class="mute rnote">لحد ما تقول إن النوع اتغير، البرنامج مش هيقفل البير ولا يغيّر أرقامه من الجدول ده.</p>${rec.ask.map(a => `<div class="rask"><div class="nm">${esc(a.n)}<small>${esc(a.x)}</small></div>
      <div class="tg2"><button type="button" class="${a.set ? '' : 'on'}" data-act="rpty" data-w="${esc(a.i)}" data-t="">متغيرش · ${esc(TYPE_AR[a.from] || a.from)}</button>${a.ty ? `<button type="button" class="${a.set ? 'on' : ''}" data-act="rpty" data-w="${esc(a.i)}" data-t="${esc(a.ty)}">اتغير لـ ${esc(TYPE_AR[a.ty] || a.ty)}</button>` : ''}</div>
      ${a.ty ? '' : '<p class="mute" style="margin:6px 0 0">لو اتغير، غيّره من بيانات البير.</p>'}</div>`).join('')}</section>`;
    if (preview && (rec.xsAsk || []).length) h += `<section class="sec rsec w"><h3>الإنتاج والهندسية مختلفين: واقف ولا شغال؟ <small>${rec.xsAsk.length}</small></h3>
      <p class="mute rnote">لحد ما تختار "اقفله"، البرنامج مش هيقفل البير.</p>${rec.xsAsk.map(a => `<div class="rask"><div class="nm">${esc(a.n)}<small>${esc(a.x)}</small></div>
      <div class="tg2"><button type="button" class="${a.set ? '' : 'on'}" data-act="rpxs" data-w="${esc(a.i)}" data-t="">سيبه زي ما هو</button><button type="button" class="${a.set ? 'on' : ''}" data-act="rpxs" data-w="${esc(a.i)}" data-t="close">واقف، اقفله</button></div></div>`).join('')}</section>`;
    if (preview && canWells() && (rec.hrsAsk || []).length) h += `<section class="sec rsec w"><h3>ساعات التشغيل مختلفة: تعتمد أنهي؟ <small>${rec.hrsAsk.length}</small></h3>
      <p class="mute rnote">اللي تختاره يبقى ساعات البير في اليوم ده، ويطلع في Avocet وقرايات التقرير والـ Excel. وقفات الفني مش بتتمسح.</p>${rec.hrsAsk.map(a => { const p = a.pick, own = typeof p === 'number' || p === 'own';
        return `<div class="rask"><div class="nm">${esc(a.n)}<small>${a.c ? esc(a.c) : ''}</small></div>
      <div class="tg2 tg3"><button type="button" class="${p === 'rep' ? 'on' : ''}" data-act="rphs" data-w="${esc(a.i)}" data-t="rep">التقرير ${esc(String(a.rep))}</button><button type="button" class="${!p || p === 'app' ? 'on' : ''}" data-act="rphs" data-w="${esc(a.i)}" data-t="app">البرنامج ${esc(String(a.app))}</button><button type="button" class="${own ? 'on' : ''}" data-act="rphs" data-w="${esc(a.i)}" data-t="own">اكتب رقم</button></div>
      ${own ? `<div class="rphn"><input class="in" inputmode="numeric" data-rphn="${esc(a.i)}" value="${typeof p === 'number' ? p : ''}" placeholder="ساعات التشغيل من 0 لـ 24"><span class="mute">ساعة</span></div>` : ''}</div>`; }).join('')}</section>`;
    for (const [k, title, cls] of REPS(preview)) {
      if (preview && (k === 'types' || k === 'xs')) continue;
      if (preview && k === 'hrs' && canWells()) continue;
      const a = rec[k] || []; if (!a.length) continue;
      if (k === 'miss' && canWells()) { h += `<section class="sec rsec ${cls}"><h3>${esc(title)} <small>${a.length}</small></h3><p class="mute rnote">لو ده بير جديد دوس «ضيفه»: الاسم والنوع جايين من التقرير، وانت تكمل المنطقة ومكانه في الطريق والإحداثيات.</p>${a.map(x => `<div class="irow"><span class="nm">${esc(x.n)}<small>${esc(x.x)}${x.t ? ' · ' + esc(x.t) : ''}</small></span><button class="btn sm" data-act="repadd" data-n="${esc(x.n)}" data-t="${esc(x.t || '')}" data-g="${x.g || ''}">ضيفه</button></div>`).join('')}</section>`; continue; }
      h += `<section class="sec rsec ${cls}"><h3>${esc(title)} <small>${a.length}</small></h3>${a.map(x => x.i ? `<button class="wrow" data-act="well" data-w="${esc(x.i)}"><span class="wn">${esc(x.n)}</span><span class="ws">${esc(x.x)}</span><span class="wm"></span></button>` : `<div class="irow"><span class="nm">${esc(x.n)}<small>${esc(x.x)}</small></span></div>`).join('')}</section>`;
    }
    return h;
  }
  // ---------------- the daily email «AG Production Activity» (PMAIL builds it) ----------------
  const pmDay = () => V.pmd || curDay();
  // a computer (the web version with a mouse and a wide screen): the email is downloaded and opened in Outlook there
  const pmDesk = () => !Cap && !!window.matchMedia && matchMedia('(pointer:fine)').matches && window.innerWidth >= 900;
  const mtkNow = () => S.cfg.mtk || SEED.mtk || null;   // the EPF's oil truck every other day (the email's line and Deferred row)
  // the water-flood network: the engineer's WF sheet (the seed), with the design capacities and wells supported he changed
  // the network of the email: the running source of each group, the injectors on their running source (wf.js)
  const wfNet = () => WF.net(SEED.wf, S.cfg.wfx, id => !!WBY[id]);
  const pmBuild = d => PMAIL.build({ S, L, AV, A: avList(), ref: SEED.ref, wells: WELLS, day: d, H: H(), now: Date.now(), net: wfNet(), rot: rotNow(), testOf: w => (S.tests && S.tests[w.id]) || null, pmail: SEED.pmail, fix: SEED.pmfix, mtk: mtkNow(), fmt: pmFmt() });
  // the look of the email this phone uses: the new one, or the one the engineers typed in Outlook
  const pmFmt = () => S.ui.pmf === 'old' ? 'old' : 'new';
  function pmStatus(d) {
    const r = PMAIL.rotOn(rotNow(), d, L), nm = ids => PMAIL.names(ids.map(id => WBY[id]).filter(Boolean));
    const tk = PMAIL.truckOn(mtkNow(), d), tn = SEED.pmfix && SEED.pmfix.truck ? SEED.pmfix.truck.n : '';
    return (r ? `الآبار المتقطعة يوم ${esc(arDay(d))}: <b>بتتفتح</b> <bdi dir="ltr">${esc(nm(r.open))}</bdi>، و<b>بتتقفل</b> <bdi dir="ltr">${esc(nm(r.shut))}</bdi>.` : 'حركة الآبار المتقطعة واقفة: مش هتطلع في الميل.')
      + (tn ? `<br>تركة <bdi dir="ltr">${esc(tn)}</bdi>: ${tk == null ? 'واقفة' : tk ? `<b>فيه تركة</b> (${esc(String(mtkNow().bbl))} برميل)` : '<b>مفيش تركة</b>'}.` : '');
  }
  let PM = null;   // the email shown: { d, m }
  function vPmail() {
    const d = pmDay(); let m;
    try { m = pmBuild(d); } catch (e) { return top('ميل الإنتاج', '', 'export') + `<main class="wrap"><div class="banner">حصلت مشكلة في الميل: ${esc(e.message || e)}</div></main>` + tabs('export'); }
    PM = { d, m };
    const n = m.notes;
    const desk = pmDesk();
    let h = top('ميل الإنتاج', `<bdi dir="ltr">${esc(m.subject)}</bdi>`, 'export').replace('data-act="go" data-v="export"', `data-act="pmback"`).replace('<div class="wrap">', `<div class="wrap${desk ? ' pmwide' : ''}">`) + `<main class="wrap${desk ? ' pmwide' : ''}">`;
    h += `<div class="card"><span class="lab">شكل الميل</span><div class="seg" style="margin:0 0 12px">${[['new', 'الجديد'], ['old', 'القديم']].map(([k, l]) => `<button type="button" class="${pmFmt() === k ? 'on' : ''}" aria-pressed="${pmFmt() === k}" data-act="pmfmt" data-v="${k}">${l}</button>`).join('')}</div>
      <p style="margin:0 0 4px">رايح لـ ${m.to.length} في To و${m.cc.length} في Cc، زي آخر ميل.</p>
      ${n.old ? `<p class="hfx" style="margin:0 0 4px">${n.old} بير في جدول الـ WF ملهمش قراية النهارده: متعلّمين بالأصفر بآخر قراية.</p>` : ''}
      <p class="mute" style="margin:0 0 10px">${n.jobs ? `${n.jobs} شغل من مهام المهندس فوق الميل.` : 'مفيش مهام للمهندس اليوم ده: أول الميل فاضي تكتبه.'}</p>
      ${n.loose.length ? `<p class="mute" style="margin:0 0 10px"><b dir="ltr">${esc(n.loose.join(', '))}</b>: ${n.loose.length > 1 ? 'نزلوا' : 'نزل'} في جدول الـ Water Flood لوحد${n.loose.length > 1 ? 'هم، ومش مربوطين' : 'ه، ومش مربوط'} على «شبكة الحقن» لسه.</p>` : ''}
      ${desk ? `<div class="btns pmbtns"><button class="btn pen" data-act="pmsend">${ic('dl')} نزّل الميل وافتحه في Outlook</button><button class="btn" data-act="pmcopy">انسخ الميل</button><button class="btn" data-act="pmsubj">انسخ العنوان</button><button class="btn" data-act="pmgmail">افتحه في الجيميل</button><button class="btn" data-act="pmzip">نزّله ملف مضغوط</button></div>
      <ol class="pmhow"><li>دوس «نزّل الميل»، وافتح الملف اللي نزل (من تحت في المتصفح، أو من Downloads).</li><li>بيفتح في Outlook ميل جديد فيه العنوان والناس والجداول.</li><li>كمّل اللي بالأصفر، وعدّل اللي محتاجه، ودوس Send.</li></ol>
      <p class="mute" style="margin-bottom:0">لو الملف فتح في Outlook كميل للقراية بس: دوس «انسخ الميل»، وافتح ميل جديد في Outlook، والزق بـ Ctrl+V، وحط العنوان بـ «انسخ العنوان» والناس. «افتحه في الجيميل» بينسخ الميل ويفتح ميل جديد بالعنوان: دوس جواه Ctrl+V واكتب رايح لمين.</p></div>`
      : `<button class="btn pen wide" data-act="pmzip">${ic('share')} ابعته ملف مضغوط (ZIP)</button>
      <button class="btn wide" style="margin-top:8px" data-act="pmgmail">افتحه في ميل جديد (Gmail)</button>
      <button class="btn wide" style="margin-top:8px" data-act="pmsend">ابعته ملف Outlook من غير ضغط</button>
      ${Cap ? '' : '<button class="btn wide" style="margin-top:8px" data-act="pmcopy">انسخ الميل وألزقه في Outlook</button>'}
      <p class="mute">«افتحه في ميل جديد» بينسخ الميل ويفتح ميل جديد بالعنوان: دوس دوسة طويلة جواه واختار «لصق»، واكتب رايح لمين. لو الجداول اتلخبطت، ابعته ملف مضغوط.</p>
      <p class="mute" style="margin-bottom:0">الملف المضغوط ابعته لميل الشركة بتاعك، وعلى الكمبيوتر افتحه ودوس دوستين على الملف اللي جواه: بيفتح في Outlook ميل جديد فيه العنوان والناس والجداول. كمّل اللي بالأصفر وعدّل اللي محتاجه ودوس Send.</p></div>`}`;
    h += `<div class="pmv" id="pmv"><iframe id="pmf" title="الميل" sandbox="allow-same-origin" srcdoc="${esc(m.html)}"></iframe></div>`;
    return h + '</main>' + tabs('export');
  }
  // the preview: the email at its width, scaled down to the screen
  function pmFit() {
    const v = $('#pmv'), f = $('#pmf'); if (!v || !f) return;
    // (laid out at the width of a computer screen first: measured narrow, the tables would be squeezed)
    const go = () => { try { const doc = f.contentDocument; if (!doc || !doc.body) return; f.style.width = '1400px';
      const W = Math.max(doc.documentElement.scrollWidth, doc.body.scrollWidth, 1400), k = Math.min(1, v.clientWidth / W); f.style.width = W + 'px';
      const Hh = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight) + 20; f.style.height = Hh + 'px'; f.style.transform = `scale(${k})`; v.style.height = Math.ceil(Hh * k) + 'px'; } catch (e) { } };
    f.addEventListener('load', go); go();
  }
  const pmFile = () => ({ name: `AG_Production_Activity_${PMAIL.dmy(PM.d)}`, bytes: new TextEncoder().encode(PMAIL.eml(PM.m)) });
  async function pmSend() { if (!PM) return; const f = pmFile(); await shareFile(f.name + '.eml', f.bytes, 'message/rfc822'); }
  // the same file inside a .zip: a mail program sends it as any other file (an .eml alone may be taken for an email inside the email, and lost on the way)
  async function pmZip() { if (!PM) return; const f = pmFile(); await shareFile(f.name + '.zip', XLSX.zip([{ name: f.name + '.eml', data: f.bytes }]), 'application/zip'); }
  // the email with its tables on the clipboard; the older way for a browser (or the Android shell) that refuses the new one
  async function pmClip() {
    const html = PM.m.body, text = PMAIL.plain(PM.m);
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]); return true; } catch (e) { }
    let ok = false; const put = e => { e.clipboardData.setData('text/html', html); e.clipboardData.setData('text/plain', text); e.preventDefault(); ok = true; };
    document.addEventListener('copy', put, true); try { document.execCommand('copy'); } catch (e) { } document.removeEventListener('copy', put, true);
    return ok;
  }
  async function pmCopy() { if (PM) toast(await pmClip() ? 'اتنسخ: افتح ميل جديد في Outlook ودوس Ctrl+V' : 'مقدرتش أنسخ: ابعت الملف بدل كده'); }
  // a new email with the title: Gmail in the browser on a computer, the phone's own mail app on a phone. No address is filled in: the engineer writes it.
  async function pmGmail() {
    if (!PM) return; if (!await pmClip()) return toast('مقدرتش أنسخ الميل: ابعته ملف مضغوط بدل كده');
    const su = encodeURIComponent(PM.m.subject);
    if (pmDesk()) window.open('https://mail.google.com/mail/?view=cm&fs=1&su=' + su, '_blank', 'noopener'); else location.href = 'mailto:?subject=' + su;
    toast('اتنسخ: الزقه جوه الميل الجديد');
  }
  async function pmSubj() { if (PM) copyText(PM.m.subject); }
  // the intermittent rotation: two groups, one opened each day; the engineer says which opens that day and edits the groups
  let IR = null;   // the rotation being edited
  function irotBox() {
    if (!canPlan()) return;
    const r = rotNow() || { a: [], b: [], ref: pmDay(), open: 'a', on: 1 }, d = pmDay(), on = PMAIL.rotOn(Object.assign({}, r, { on: 1 }), d, L);
    IR = IR && IR.d === d ? IR : { a: r.a.slice(), b: r.b.slice(), open: on && on.open === r.b && r.b.length ? 'b' : 'a', on: r.on ? 1 : 0, oil: Object.assign({ a: '', b: '' }, r.oil || {}), d };
    const grp = k => `<div class="irg"><div class="irh"><b>المجموعة ${k === 'a' ? 1 : 2}</b><button type="button" class="linkbtn" data-act="irpick" data-k="${k}">عدّل الآبار</button></div><p dir="ltr" class="irw">${esc(PMAIL.names(IR[k].map(id => WBY[id]).filter(Boolean)) || '—')}</p>
      <label class="iro">إنتاجها النظري لما تتفتح <input class="in" inputmode="decimal" data-iroil="${k}" value="${esc(String(IR.oil[k] ?? ''))}"> برميل</label></div>`;
    modal(`<h3>الآبار المتقطعة</h3><p class="mute" style="margin:0 0 8px">المجموعتين بيتبدّلوا كل يوم: واحدة بتتفتح (12 ساعة) والتانية مقفولة. البرنامج بيقلبهم لوحده كل يوم في الميل والأفوسيت وقرايات التقرير، والآبار دي مخفية عن الفنيين طول ما الحركة شغالة. الإنتاج النظري هو الـ Oil Diff في الميل: + يوم ما المجموعة تتفتح، و- يوم ما تتقفل.</p>
      ${grp('a')}${grp('b')}
      <label class="lab">يوم ${esc(arDay(d))} بتتفتح</label>${tg2('id="irop"', IR.open === 'a', 'المجموعة 1', 'المجموعة 2', 0)}
      <label class="lab" style="margin-top:10px">الحركة</label>${tg2('id="iron"', !!IR.on, 'شغالة', 'واقفة', 0)}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="irok">حفظ</button></div>`);
  }
  function irotPick(k) {
    const pool = WELLS.filter(w => w.t !== 'WSW' && w.t !== 'WIW' && w.t !== 'WTU').sort((x, y) => L.natural(x.n, y.n));
    modal(`<h3>المجموعة ${k === 'a' ? 1 : 2}</h3>${wpHtml({ ws: pool, multi: true, sel: IR[k].slice(), many: true })}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="irback">رجوع</button><button class="btn pen" data-act="irpickok" data-k="${k}">تمام</button></div>`);
  }
  function irotOk() {
    const op = $('#irop') && $('#irop').checked ? 'a' : 'b', on = $('#iron') && $('#iron').checked ? 1 : 0;
    if (on && (!IR.a.length || !IR.b.length)) return toast('كل مجموعة لازم يبقى فيها بير على الأقل');
    const oil = {};
    for (const el of document.querySelectorAll('[data-iroil]')) { const v = L.normNum(el.value).trim(), x = parseFloat(v); if (v === '') continue; if (!(x >= 0)) return toast('الإنتاج النظري رقم'); oil[el.dataset.iroil] = x; }
    REPO.config.setIrot({ a: IR.a, b: IR.b, ref: IR.d, open: op, on, oil }, curDay());
    IR = null; rebuildWells(); save(); closeModal(); render(); toast('اتحفظت');
  }
  // the oil truck of the EPF every other day: whether one comes that day, its oil, stopped when it changes
  function mtkBox() {
    if (!canPlan() || !(SEED.pmfix && SEED.pmfix.truck)) return;
    const d = pmDay(), m = mtkNow() || { on: 1, ref: d, yes: 1, bbl: 80 }, tk = PMAIL.truckOn(Object.assign({}, m, { on: 1 }), d);
    modal(`<h3>تركة <bdi dir="ltr">${esc(SEED.pmfix.truck.n)}</bdi></h3><p class="mute" style="margin:0 0 8px">التركة بتيجي يوم ويوم. البرنامج بيقلبها لوحده كل يوم: في الميل «Received one/no oil truck»، وفي الـ Deferred Production + التركة يوم ما تيجي و- يوم ما متجيش.</p>
      <label class="lab">يوم ${esc(arDay(d))} فيه تركة؟</label>${tg2('id="tky"', !!tk, 'أيوه', 'لأ', 0)}
      <label class="lab" style="margin-top:10px">التركة كام برميل؟</label><input class="in" id="tkb" inputmode="decimal" value="${esc(String(m.bbl ?? ''))}">
      <label class="lab" style="margin-top:10px">الحركة</label>${tg2('id="tkon"', !!m.on, 'شغالة', 'واقفة', 0)}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="mtkok">حفظ</button></div>`);
  }
  function mtkOk() {
    const b = parseFloat(L.normNum($('#tkb').value)); if (!(b >= 0)) return toast('التركة رقم بالبراميل');
    REPO.config.setMtk({ on: $('#tkon').checked ? 1 : 0, ref: pmDay(), yes: $('#tky').checked ? 1 : 0, bbl: b });
    save(); closeModal(); render(); toast('اتحفظت');
  }
  // the water-flood network of the email: each injector's wells supported (the sources' design capacities are not shown: not exact)
  function wfxBox() {
    if (!canPlan()) return; const n = wfNet(), free = PMAIL.loose({ wells: WELLS, net: n, L }).inj;
    modal(`<h3>شبكة الـ WF</h3><p class="mute" style="margin:0 0 8px">الآبار اللي كل بير حقن بيدعمها، زي شيت WF بتاعك. بتطلع في جدول الميل.</p>
      ${n.src.map(([sid]) => { const w = WBY[sid]; return `<div class="wfxs"><div class="wfxh"><b dir="ltr">${esc(w ? w.n : sid)}</b></div>
        ${n.inj.filter(x => x[1] === sid).map(([iid, , sup]) => { const x = WBY[iid]; return `<label class="wfxi"><span dir="ltr">${esc(x ? x.n : iid)}</span><input class="in" dir="ltr" data-wfs="${iid}" value="${esc(sup)}" placeholder="Support for wells"></label>`; }).join('')}</div>`; }).join('')}
      ${free.length ? `<div class="wfxs"><div class="wfxh"><b>مش على الشبكة لسه</b></div>${free.map(x => `<label class="wfxi"><span dir="ltr">${esc(x.n)}</span><input class="in" dir="ltr" data-wfs="${x.id}" value="${esc(((S.cfg.wfx || {}).s || {})[x.id] || '')}" placeholder="Support for wells"></label>`).join('')}</div>` : ''}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="wfxok">حفظ</button></div>`);
  }
  function wfxOk() {
    const n = SEED.wf || { src: [], inj: [] }, s = Object.fromEntries(Object.entries((S.cfg.wfx || {}).s || {}).filter(([id]) => !WBY[id]));   // (a well this phone does not have yet keeps what was written for it)
    for (const el of document.querySelectorAll('[data-wfs]')) { const v = el.value.trim(), o = n.inj.find(x => x[0] === el.dataset.wfs); if (!o || o[2] !== v) s[el.dataset.wfs] = v; }
    REPO.config.setWfx(s); save(); closeModal(); toast('اتحفظت');   // (the other keys of the network, f / ns / g, stay: data/repo_config.js setWfx)
  }
  function vRep() {
    let h = top('تحديث من التقارير', 'المهندس والأدمن', 'settings') + '<main class="wrap">';
    h += `<div class="card"><p style="margin:0 0 6px">اختار ملف أو أكتر مرة واحدة:</p>
      <ul class="rl"><li><b>تقرير الإنتاج</b> <bdi dir="ltr">AG OIL REPORT</bdi>: منه البرنامج يعرف مين واقف ومين شغال، ويقفّل الواقفين من أول يوم التقرير، ويحدّث تارجت آبار الحقن (اللي كتبت تارجته بإيدك في نفس يوم التقرير أو بعده مبيتغيرش).</li>
      <li><b>تقرير الهندسية</b> <bdi dir="ltr">WD Dist Eng Activities</bdi>: منه تارجت آبار الـ Gas Lift (الـ <bdi dir="ltr">INJ. GAS</bdi> بتاع آخر تست)، دايمًا من أحدث تقرير. الفاكتور بيتكتب بالإيد من "بيانات البير" ومفيش شيت بيغيّره. والبرنامج بيقارنه بتقرير الإنتاج (الحالة والساعات والـ Lift gas والآبار اللي على الحفار). اللي مختلف بيسألك عليه، ومش بيقفل حاجة لوحده.</li>
      <li>وفي الآخر يقارن كله بالبرنامج ويطلعلك كل فرق، ومحدش بيتغير غير لما تدوس "اعتمد".</li></ul>
      <p class="mute" style="margin:0 0 10px">كل جدول بيأثر على الآبار اللي من نوعه بس. إخفاء البير مش بيحصل لوحده، ده من "بيانات البير".</p>
      <input type="file" id="rpf" accept=".xls,.xlsx,.xlsm,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12" multiple hidden>
      <button class="btn pen wide" data-act="repfile" ${RP && RP.busy ? 'disabled' : ''}>${ic('dl')} ${RP && RP.busy ? 'بيقرا الملفات…' : 'اختار الملفات'}</button></div>`;
    if (RP && RP.err) h += `<div class="banner">${esc(RP.err)}</div>`;
    if (RP && RP.rec) return h + repHtml(RP.rec, true) + '</main>' + tabs('settings');
    if (canWells() && window.AVP) h += AVP.banner();   // what the approved report left to ask (a new well, a hidden one that ran)
    const days = Object.keys(S.reps || {}).sort().reverse(), d = V.rpd && S.reps[V.rpd] ? V.rpd : days[0];
    if (d) {
      if (days.length > 1) h += `<div class="stabs">${days.slice(0, 7).map(x => `<button class="stab ${x === d ? 'on' : ''}" data-act="go" data-v="rep" data-d="${x}">${esc(x.slice(5))}</button>`).join('')}</div>`;
      h += repHtml(S.reps[d], false);
      if (isAdmin()) h += `<div class="card"><h3 style="margin:0 0 4px">مسح التقارير</h3><p class="mute" style="margin:0 0 10px">بيتمسح التقرير والمقارنة بس. الآبار اللي اتقفلت أو رجعت شغالة منه بتفضل زي ما هي.</p>
        <div class="btns"><button class="btn" data-act="repdel" data-d="${d}">امسح تقرير ${esc(d.slice(5))}</button>${days.length > 1 ? `<button class="btn" data-act="repdel" data-d="old">امسح القديم كله (${days.length - 1})</button>` : ''}</div></div>`;
    }
    return h + '</main>' + tabs('settings');
  }
  function repApply() {
    if (!RP || !RP.plan || !canWells()) return; repPlanNow();
    const P = RP.plan, rec = RP.rec, [s0] = L.dayWindow(P.day, H()), lab = rec.date || P.day;
    { const c = P.hrs.find(x => (RP.hs || {})[x.w.id] === 'own'); if (c) return toast('اكتب ساعات ' + c.w.n + ' أو اختار التقرير أو البرنامج'); }
    for (const a of P.ask) if (a.set) setEdit(a.w.id, 't', a.set);
    delete rec.ask; delete rec.xsAsk; delete rec.hrsAsk;
    const by = { by: S.me, byn: (me() || {}).name || '', t: Date.now() };
    REPO.config.repResults(P, by, { lab, s0, ids: P.close.map(() => uid()), today: curDay() });   // the tests, the engineers' sheet, the stops closed and ended
    for (const c of P.tg) setEdit(c.w.id, c.f, c.b || 0, 1);
    REPO.config.repSave(P, rec, by, { lab, picks: P.hrs.map(c => hrsPick(c)), ordFile: (RP.files.find(f => f.kind === 'oil') || {}).name || '' });   // the hours picked, the report
    save(); RP = null; V.rpd = P.day; rebuildWells(); render(); window.scrollTo(0, 0); SYNC.run(false);
    toast(rec.close.length || rec.running.length || rec.tg.length ? [rec.close.length ? `اتقفل ${rec.close.length} بير` : '', rec.running.length ? `رجع ${rec.running.length} بير شغال` : '', rec.tg.length ? `اتحدّث ${rec.tg.length} تارجت` : ''].filter(Boolean).join(' و') : 'اتحفظت المقارنة');
  }
  // the admin deletes saved reports (the report and its comparison); the stops made from them stay
  function repDel(which) {
    if (!isAdmin()) return;
    const days = Object.keys(S.reps || {}).sort().reverse(), del = which === 'old' ? days.slice(1) : days.filter(x => x === which); if (!del.length) return;
    confirmBox(del.length > 1 ? `تمسح ${del.length} تقرير قديم ومقارناتهم؟ آخر تقرير (${days[0].slice(5)}) هيفضل.` : `تمسح تقرير ${del[0].slice(5)} ومقارنته؟`, 'امسح', () => {
      REPO.config.delReports(del, curDay());
      save(); V.rpd = null; render(); SYNC.run(false); toast(del.length > 1 ? `اتمسح ${del.length} تقرير` : 'اتمسح التقرير');
    });
  }
  function repText(rec) {
    const sec = (t, a) => a && a.length ? `\n\n*${t} (${a.length})*\n` + a.map(x => `- ${x.n}${x.x ? ' · ' + x.x : ''}`).join('\n') : '';
    return `مقارنة تقرير الإنتاج مع AG Survey\nيوم ${rec.day}${rec.date ? ' · تقرير ' + rec.date : ''}` + (rec.xdate ? `\n\nتقرير الهندسية (${rec.xdate.eng}) مش نفس يوم تقرير الإنتاج (${rec.xdate.oil})، فمتقارنوش.` : '') + REPS(false).map(([k, t]) => sec(t, rec[k])).join('') + (rec.hidStop ? `\n\nو${rec.hidStop} بير مخفي واقف في التقرير.` : '');
  }
  function repShare(day) {
    const rec = S.reps && S.reps[day]; if (!rec) return; const text = repText(rec);
    if (Cap && Cap.Share) return Cap.Share.share({ text, dialogTitle: 'ابعت المقارنة' }).catch(() => { });
    if (navigator.share) return navigator.share({ text }).catch(() => { });
    copyText(text);
  }
  // ---------------- settings / admin ----------------
  // light or dark, picked here and kept on this phone (theme.js); the phone's own setting changes nothing
  function themeCard() {
    if (!window.THEME) return ''; const t = THEME.get();
    return `<div class="card"><h3 style="margin:0 0 8px">شكل البرنامج</h3><div class="seg thm">${[['light', 'sun', 'نهاري'], ['dark', 'moon', 'ليلي']].map(([k, i, l]) => `<button type="button" class="${t === k ? 'on' : ''}" aria-pressed="${t === k}" data-act="theme" data-v="${k}">${ic(i)} ${l}</button>`).join('')}</div></div>`;
  }
  function vSettings() {
    const u = me(), q = S.uprof[u.u];
    let h = top('الإعدادات', 'نسخة ' + VERSION) + '<main class="wrap">';
    if (window.HAND) { const net = V.st === 'net'; h += `<div class="stabs"><button class="stab ${net ? '' : 'on'}" data-act="go" data-v="settings">عام</button><button class="stab ${net ? 'on' : ''}" data-act="netoff">النت قاطع</button></div>`; if (net) return h + HAND.view() + '</main>' + tabs('settings'); }   // (everybody has the tab: handover.js)
    h += `<div class="card"><h3 style="margin:0 0 8px">${esc(u.name)}</h3><div class="kv"><b>اسم المستخدم</b><span dir="ltr">${esc(u.u)}</span><b>الرقم الوظيفي</b><span>${esc(u.emp || '—')}</span><b>الموبايل</b><span dir="ltr">${esc(u.phone || '—')}</span></div>
      ${q && q.st === 'wait' ? `<p class="banner info" style="margin:10px 0 0">طلب تعديل بياناتك مستني موافقة الأدمن.</p>` : q && q.st === 'no' ? `<p class="banner" style="margin:10px 0 0">الأدمن رفض طلب تعديل بياناتك اللي بعته. <button class="ib3 xs" data-act="profdis" aria-label="اقفل">×</button></p>` : ''}
      <div class="btns" style="margin-top:12px"><button class="btn" data-act="pinchg">غيّر الباسورد</button>${isAdmin() ? '' : '<button class="btn" data-act="profreq">عدّل بياناتي</button>'}<button class="btn" data-act="logout">خروج</button></div></div>`;
    h += themeCard() + bgCard();
    if (isAdmin()) { const n = nReqs(); h += `<div class="card"><h3 style="margin:0 0 8px">الأدمن</h3><div class="adm3"><button class="btn admb" data-act="go" data-v="users">${ic('users')}<span>المستخدمين</span>${n ? `<b class="nbdg">${n}</b>` : ''}</button><button class="btn admb" data-act="go" data-v="admin">${ic('gear')}<span>الآبار والإعدادات</span></button><button class="btn admb" data-act="go" data-v="audit">${ic('hist')}<span>سجل التعديلات</span></button></div><button class="btn wide" style="margin-top:8px" data-act="go" data-v="rep">${ic('dl')} تحديث من التقارير</button></div>`; }
    else if (canWells()) h += `<div class="card"><h3 style="margin:0 0 8px">المهندس</h3><div class="btns"><button class="btn pen" data-act="go" data-v="rep">${ic('dl')} تحديث من التقارير</button><button class="btn" data-act="go" data-v="admin">${ic('gear')} الآبار والإعدادات</button></div></div>`;
    h += updCard() + (window.LIVE ? LIVE.card() : '');
    if ((S.errs || []).length) h += `<div class="card"><h3 style="margin:0 0 6px">سجل الأخطاء (${S.errs.length})</h3><p class="mute" style="margin-top:0">التطبيق قابل مشكلة. ابعتلي السجل ده، وبعد ما يتبعت بيتمسح.</p><button class="btn wide" data-act="errsend">ابعت سجل الأخطاء</button></div>`;
    h += `<div class="card"><h3 style="margin:0 0 6px">نسخة احتياطية</h3><p class="mute" style="margin-top:0">${SYNC.url() ? BKW('الداتا بتتبعت للشيت لوحدها. النسخة دي لو حبيت تحتفظ بملف على جنب.') : BKW('لحد ما الموبايل يتربط بالشيت، الداتا عليه بس. ابعت نسخة كل كام يوم.')}</p><button class="btn wide" data-act="backup">ابعت نسخة احتياطية</button></div>`;
    return h + '</main>' + tabs('settings');
  }
  // how far a reading may move from the last one before «متأكد؟»: per field a percent and a difference (both set: both passed)
  let DEVO = false;
  const DEV_LIST = [...new Set(L.TYPE_ORDER.flatMap(t => L.TYPES[t].f))].filter(k => L.FIELDS[k].k !== 'csg' && k !== 'SPM');
  const limTxt = m => [m.p > 0 ? m.p + '%' : '', m.a > 0 ? 'فرق ' + m.a : ''].filter(Boolean).join(' أو ') || 'من غير';
  function farCard(bare) {
    const row = k => { const m = L.devLim(S.cfg, k), u = L.FIELDS[k].u; return `<div class="dvrow"><b dir="ltr">${esc(fname(k))}</b><label><input class="in" inputmode="decimal" data-devk="${k}" data-devp="p" value="${m.p > 0 ? m.p : ''}" placeholder="—"><span>%</span></label><label><input class="in" inputmode="decimal" data-devk="${k}" data-devp="a" value="${m.a > 0 ? m.a : ''}" placeholder="—"><span dir="ltr">${esc(u || 'فرق')}</span></label></div>`; };
    const top0 = bare ? '' : `<div class="card"><details id="devd"${DEVO ? ' open' : ''}><summary><h3 style="margin:0;display:inline">القراية البعيدة عن آخر قراية</h3></summary>`;
    return `${top0}<p class="mute" style="margin:8px 0">لما الفني يقفل البير والرقم بعيد عن آخر قراية بالنسبة دي <b>أو</b> بالفرق ده (أيهم يحصل)، البرنامج يسأله «متأكد؟». سيب المربع فاضي لو مش عاوزه. الرقم اللي فيه صفر زيادة أو ناقص بيتسأل عنه دايمًا.</p><div class="dvhead"><span></span><span>نسبة</span><span>أو فرق</span></div>${DEV_LIST.filter(k => L.TYPE_ORDER.some(t => L.fieldsOf(t, S.cfg).includes(k))).map(row).join('')}${S.cfg.dev && Object.keys(S.cfg.dev).length ? '<button class="btn sm" style="margin-top:8px" data-act="devdef">رجّع الافتراضي</button>' : ''}${bare ? '' : '</details></div>'}`;
  }
  // the required fields (★) of each well type: the engineer or the admin taps a field to make it required or not
  const reqOf = t => (S.cfg.req && Array.isArray(S.cfg.req[t]) ? S.cfg.req[t] : L.TYPES[t].req).filter(k => L.fieldsOf(t, S.cfg).includes(k));
  // the boxes the engineer shows or takes away on the wells' pages and on the survey sheet
  const optList = () => L.TYPE_ORDER.flatMap(t => (L.TYPES[t].opt || []).map(k => [t, k, L.fieldsOf(t, S.cfg).includes(k)]));
  const optCard = () => `<p class="mute" style="margin:0 0 8px">الخانة المخفية متظهرش عند حد في صفحة البير ولا في ورقة السيرفاي. اللي اتكتب فيها قبل كده بيفضل محفوظ.</p>` + optList().map(([t, k, on]) => `<div class="tbrow${on ? '' : ' off'}"><span class="nm" dir="ltr" style="text-align:right">${esc(t)} · ${esc(L.FIELDS[k].l)}</span><button class="btn sm${on ? ' pen' : ''}" data-act="optt" data-t="${t}" data-k="${k}" aria-pressed="${on}">${on ? 'ظاهرة' : 'مخفية'}</button></div>`).join('');
  const optAcc = () => { const l = optList(), n = l.filter(x => !x[2]).length; return l.length ? acc('opt', `<bdi dir="ltr">${esc([...new Set(l.map(x => x[0]))].join(', '))}: ${esc(l.map(x => fname(x[1])).join(', '))}</bdi>${n ? ` · <bdi>${n} مخفية</bdi>` : ''}`, optCard()) : ''; };
  function reqCard(bare) {
    let h = `${bare ? '' : '<div class="card"><h3 style="margin:0 0 4px">الخانات الإجبارية <small class="mute">★</small></h3>'}<p class="mute" style="margin:0 0 8px">البير ياخد ✓ لما الخانات دي كلها تتكتب. دوس على الخانة تخليها إجبارية أو لأ. في الـ Gas Lift: DS وDiff للآبار اللي ليها فاكتور، وGas للقراية المباشرة.</p>`;
    for (const t of L.TYPE_ORDER) {
      const T = { f: L.fieldsOf(t, S.cfg) }, on = reqOf(t);
      h += `<div class="rqrow"><b>${esc(TYPE_AR[t] || t)}</b><div class="rqcs">${T.f.filter(k => L.FIELDS[k].k !== 'csg').map(k => `<button type="button" class="rqc ${on.includes(k) ? 'on' : ''}" aria-pressed="${on.includes(k)}" data-act="rqt" data-t="${t}" data-k="${k}" dir="ltr">${esc(fname(k))}</button>`).join('')}</div></div>`;
    }
    return h + `${S.cfg.req && Object.keys(S.cfg.req).length ? '<button class="btn sm" style="margin-top:8px" data-act="rqdef">رجّع الافتراضي</button>' : ''}${bare ? '' : '</div>'}`;
  }
  /* the admin's and the engineer's page: the tools on top, then every part in a box that opens and closes (S.ui.acc keeps
     which are open); «افتح الكل» / «اقفل الكل» */
  const ACC = () => [['wells', 'الآبار'], ['gen', 'الإعدادات العامة'], ['req', 'الخانات الإجبارية ★'], ['opt', 'إظهار وإخفاء خانات'], ['far', 'القراية البعيدة عن آخر قراية'], ['sheet', SB() ? 'الربط بالسيرفر' : 'الربط بالشيت'], ['web', 'نسخة الآيفون والكمبيوتر']];   // (a function: the backend is known when the page is drawn)
  function acc(k, sub, body) {
    const open = S.ui.acc && S.ui.acc[k], t = (ACC().find(x => x[0] === k) || [, k])[1];
    return `<details class="acc" data-acc="${k}"${open ? ' open' : ''}><summary><span class="act"><b>${esc(t)}</b><small>${sub}</small></span><span class="chev">${ic('chev')}</span></summary><div class="accb">${body}</div></details>`;
  }
  function vAdmin() {
    const aid = V.a || SEED.areas[0].id, q = (V.q || '').trim().toUpperCase();
    let h = top('الآبار والإعدادات', isAdmin() ? 'الأدمن' : 'المهندس', 'settings') + '<main class="wrap">';
    if (window.ADMX) h += ADMX.adminCard();   // the injection network, the wells' places from a KML, the tabs
    h += `<div class="acctool"><button class="linkbtn" data-act="accall" data-v="1">افتح الكل</button><button class="linkbtn" data-act="accall" data-v="0">اقفل الكل</button></div>`;
    // the wells of an area
    const all = WELLS.filter(w => w.a === aid), ws = all.filter(w => !q || w.n.toUpperCase().includes(q)), nh = all.filter(w => w.hid).length;
    let b = `<div class="stabs">${SEED.areas.map(a => `<button class="stab ${a.id === aid ? 'on' : ''}" data-act="aarea" data-a="${a.id}">${esc(a.n)}</button>`).join('')}</div>
      <div class="search"><input id="aq" placeholder="دوّر على بير" value="${esc(V.q || '')}" dir="ltr"></div>
      <p class="mute" style="margin:10px 0 0">"يظهر" يعني الفنيين يشوفوه في قايمة المنطقة. البير المخفي بيفضل بالداتا بتاعته وترجعه في أي وقت. تغيير النوع بيغيّر الخانات اللي الفني بيشوفها. ${SYNC.url() ? BKW('أي تغيير هنا بيوصل لكل الموبايلات أول ما يتبعت للشيت.') : BKW('التغيير هيوصل لكل الموبايلات لما الموبايل ده يتربط بالشيت.')}</p>
      ${canWells() ? `<button class="btn pen wide" style="margin:10px 0 8px" data-act="nwell">+ بير جديد في ${esc(areaOf(aid).n)}</button>` : ''}<p class="lab" style="margin:8px 0 0">بترتيب الطريق</p>`;
    b += ws.map(w => `<div class="arow"><div class="nm">${esc(w.n)}<small>${w.add ? 'بير جديد' : w.geo ? 'اتنسب بالإحداثيات' : 'من ورقة السيرفاي'}${(w.ch || []).length ? ' · كيميكال ' + w.ch.length : ''}</small></div>
      <select class="in tsel" data-type="${w.id}">${L.TYPE_ORDER.map(t => `<option value="${t}" ${w.t === t ? 'selected' : ''}>${t === 'GL' ? 'Gas Lift' : t}</option>`).join('')}</select>
      ${w.int ? '<div class="tgv"><span class="tag int">متقطع: مخفي ولوحده</span></div>' : `<div class="tgv">${tg2(`data-vis="${w.id}"`, !w.hid, 'ظاهر', 'مخفي', 1)}</div>`}
      <button class="btn sm" data-act="wedit" data-w="${w.id}">تعديل</button></div>`).join('');
    h += acc('wells', `${esc(areaOf(aid).n)} · ${all.length} بير${nh ? ` · ${nh} مخفي` : ''}`, b);
    if (canWells()) {
      h += acc('gen', `يوم الإنتاج من الساعة ${S.cfg.prodDayStart} · الديزل تحت ${S.cfg.dieselMin}% · فرق الجاز ${S.cfg.gasDiffPct}%`, `<div class="two"><div><label class="lab">يوم الإنتاج بيبدأ الساعة</label><input class="in" id="ch" inputmode="numeric" value="${S.cfg.prodDayStart}"></div><div><label class="lab">تنبيه الديزل تحت %</label><input class="in" id="cd" inputmode="numeric" value="${S.cfg.dieselMin}"></div></div>
      <div class="two" style="margin-top:10px"><div><label class="lab">تنبيه فرق الجاز عن التارجت %</label><input class="in" id="cg" inputmode="numeric" value="${S.cfg.gasDiffPct}"></div><div></div></div>
      <p class="lab" style="margin-top:12px">تنبيه الكيميكال تحت %</p><div class="cmins">${L.CHEMS.map(([c, n]) => `<label class="cmin"><bdi dir="ltr">${esc(n)}</bdi><input class="in" data-cmin="${c}" inputmode="numeric" value="${L.chemMin(S.cfg, c)}"></label>`).join('')}</div>
      <button class="btn pen wide" style="margin-top:12px" data-act="cfgsave">حفظ</button>`);
      h += acc('req', `الخانات اللي لازم تتكتب عشان البير ياخد ✓${S.cfg.req && Object.keys(S.cfg.req).length ? ' · متعدلة' : ''}`, reqCard(true)) + optAcc();
      h += acc('far', `«متأكد؟» لما الرقم يبعد عن آخر قراية${S.cfg.dev && Object.keys(S.cfg.dev).length ? ' · متعدلة' : ''}`, farCard(true));
    }
    if (isAdmin()) h += acc('sheet', SYNC.url() ? 'متربط' : 'مش متربط لسه', `<label class="lab">${SB() ? 'رابط السيرفر (Edge Function URL)' : 'رابط الشيت (Web app URL)'}</label><input class="in" id="surl" dir="ltr" value="${esc(SYNC.url())}" placeholder="${SB() ? 'https://…supabase.co/functions/v1/api' : 'https://script.google.com/macros/s/…/exec'}"><button class="btn pen wide" style="margin-top:8px" data-act="surlsave">حفظ وجرّب</button><p style="margin:10px 0 0" data-sync>${syncLine()}</p>`);
    if (isAdmin() && SYNC.url() && !(window.CONFIG && CONFIG.web)) h += acc('web', 'لينك للي بيشتغل من آيفون أو كمبيوتر', `<p class="mute" style="margin:0 0 10px">ابعت اللينك ده للي عاوز يشتغل من آيفون أو كمبيوتر. ${SB() ? 'بيفتح البرنامج مربوط بالسيرفر، وبيانات الآبار بتنزل بعد ما يفتحه. اللينك مفيهوش باسورد: كل واحد بيدخل بالاسم والباسورد بتوعه. ابعته لناس الشغل بس.' : 'بيفتح البرنامج مربوط بالشيت، وبيانات الآبار بتنزل بعد ما يفتحه. اللينك ده زي باسورد للشيت، متبعتوش غير لناس الشغل.'}</p>
      <div class="btns"><button class="btn wa" data-act="weblinkshare">${ic('share')} ابعته</button><button class="btn" data-act="weblinkcopy">انسخ</button></div><p class="mute" style="margin:8px 0 0">${S.seedPub === SEED.version ? BKW('بيانات الآبار متحدثة على الشيت.') : BKW('بيانات الآبار هتتبعت للشيت مع أول إرسال.')}</p>`);
    return h + '</main>' + tabs('settings');
  }

  // a yes / no choice as two buttons with words. yes: the word when the box is checked; first: which word comes first (on the right)
  function tg2(attr, on, yes, no, first) {
    const b = (v, l) => `<button type="button" class="${!!on === v ? 'on' : ''}" aria-pressed="${!!on === v}" data-act="tg2" data-v="${v ? 1 : 0}">${l}</button>`;
    return `<span class="tg2"><input type="checkbox" ${attr} ${on ? 'checked' : ''} hidden>${first ? b(true, yes) + b(false, no) : b(false, no) + b(true, yes)}</span>`;
  }
  function setEdit(id, k, val, rep) {   // rep: the value is a report's, not typed
    if (!canWells()) return;
    const base = SEED.wells.find(w => w.id === id) || (S.cfg.newWells || {})[id] || {}; const old = WBY[id] ? WBY[id][k] : undefined;
    const lab = { hid: 'يظهر للفنيين', int: 'تشغيل متقطع', t: 'النوع', r: 'مكانه في ترتيب الطريق', ch: 'الكيميكال', k: 'Factor', tg: 'التارجت', m: 'العداد', ci: 'مكان حقن الكيميكال', cr: 'معدل استهلاك الكيميكال', g: 'المولد', ll: 'المكان (الإحداثيات)' }[k];
    const fmt = v => k === 'hid' ? (v ? 'مخفي' : 'يظهر') : k === 'int' ? (v ? 'أيوه' : 'لأ') : k === 'ch' ? (v || []).map(c => L.CHEM_N[c] || c).join('، ')
      : k === 'ci' ? Object.entries(v || {}).map(([c, p]) => `${L.CHEM_N[c] || c} ${L.CHEM_PT[p] || p}`).join('، ') : k === 'cr' ? Object.entries(v || {}).map(([c, x]) => `${L.CHEM_N[c] || c} ${x} لتر/يوم`).join('، ') : k === 'g' ? GEN_N[v || ''] : k === 'll' ? (Array.isArray(v) ? `${v[1]}, ${v[0]}` : '—') : v;
    REPO.config.setEdit(id, k, val, { base, keys: EDITK, refn: WBY[id] ? WBY[id].n : id, f: lab, a: k === 'r' ? '' : fmt(old), b: k === 'r' ? 'اتنقل' : fmt(val), day: curDay(), also: k === 'tg' && !rep && WBY[id] && WBY[id].t === 'WIW' ? { tgd: curDay() } : null });   // (the data layer: data/repo_config.js)
    rebuildWells(); if (window.AVP) AVP.edited(id, k, val);   // (a well that is hidden stays in Avocet as it is now)
    if ((k === 'k' || k === 'tg' || k === 'm') && WBY[id]) REPO.config.restampReading(curDay(), WBY[id]);
    save();
  }
  // the admin: where a well comes in the route, its chemicals, a new well
  function rAfter(aid, afterId, selfId) {
    const ws = WELLS.filter(w => w.a === aid && w.id !== selfId), rr = w => w.r ?? w.o;
    if (!ws.length) return 10;
    if (afterId === '__first') return rr(ws[0]) - 5;
    const i = ws.findIndex(w => w.id === afterId); if (i < 0) return rr(ws[ws.length - 1]) + 10;
    return i + 1 < ws.length ? (rr(ws[i]) + rr(ws[i + 1])) / 2 : rr(ws[i]) + 10;
  }
  let MW = null, MNA = null;
  // بيانات البير: the engineer / admin, from the wells page or from the well's own screen
  function wellBox(id) {
    const w = WBY[id]; if (!w) return; const ws = WELLS.filter(x => x.a === w.a), i = ws.findIndex(x => x.id === id);
    MW = id;
    const sw = (k, on, l, yes, no, first) => `<div class="tgl"><span class="lab">${l}</span>${tg2(`id="${k}"`, on, yes, no, first)}</div>`;
    modal(`<h3>${esc(w.n)} <small class="mute">بيانات البير</small></h3>
      <div class="two"><div><label class="lab">النوع</label><select class="in" id="wbt">${L.TYPE_ORDER.map(t => `<option value="${t}" ${w.t === t ? 'selected' : ''}>${t === 'GL' ? 'Gas Lift' : t}</option>`).join('')}</select></div>
      <div class="wbsw">${w.int ? '<p class="mute" style="margin:26px 2px 0">بير متقطع: مخفي عن الفنيين والبرنامج بيعكسه لوحده. عشان تشيله من المتقطع: «الآبار المتقطعة» في صفحة إرسال الداتا.</p>' : sw('wbv', !w.hid, 'يظهر للفنيين', 'ظاهر', 'مخفي', 1)}</div></div>
      ${window.AVP ? AVP.wellBit(w) : ''}
      <div id="wbx"></div>
      <label class="lab" style="margin-top:12px">المولد</label><select class="in" id="wbgen">${GENS.map(([k, n]) => `<option value="${k}" ${(w.g || '') === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <p class="mute" style="margin:4px 2px 0">Mantrac وخالدة: ديزل وتانك. Power House أو مفيش مولد: مفيش ديزل ولا تانكات للبير.</p>
      <p class="lab" style="margin-top:12px">الكيميكال اللي على البير</p><p class="mute" style="margin:0 2px 6px">أول 3 الفني بيكتب التانك بتاعهم. الباقي بيظهر للمهندسين بس، ومعاه مكان الحقن.</p>${L.CHEMS.map(([c, n]) => `<div class="ckrow"><label class="ck"><input type="checkbox" data-wch="${c}" ${(w.ch || []).includes(c) ? 'checked' : ''}><bdi dir="ltr">${esc(n)}</bdi> <small class="mute">${esc(L.CHEM_AR[c] || '')}</small></label><select class="in ci" data-wci="${c}" aria-label="مكان الحقن"><option value="">مكان الحقن</option>${Object.entries(L.CHEM_PT).map(([k, t]) => `<option value="${k}" ${(w.ci || {})[c] === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`).join('')}
      <label class="lab" style="margin-top:12px">مكانه في ترتيب الطريق: ييجي بعد</label>${wpHtml({ ws: ws.filter(x => x.id !== w.id), first: 'أول بير في الطريق', sel: [i > 0 ? ws[i - 1].id : '__first'] })}
      ${w.add && canWells() ? '<button class="btn danger wide" style="margin-top:12px" data-act="wdel">امسح البير ده</button>' : ''}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="weditok">حفظ</button></div>`);
    wbType(); $('#wbt').onchange = wbType;
  }
  function wbType() {
    const w = WBY[MW], t = $('#wbt').value, x = $('#wbx'); if (!x || !w) return;
    const v = k => w.t === t && w[k] != null ? w[k] : '';
    x.innerHTML = t === 'GL' ? `<div class="two" style="margin-top:10px"><div><label class="lab">التارجت <em>MMSCFD</em></label><input class="in" id="wbg" inputmode="decimal" dir="ltr" value="${esc(v('tg'))}"></div><div><label class="lab">العداد</label>${meterSel('wbm', v('m'))}</div></div><div id="wbkx">${factorBox('wbk', w.t === t && w.k > 0 ? w.k : '', lastK(w))}</div><p class="mute" id="wbmh" style="margin:6px 2px 0"></p>`
      : t === 'WIW' ? `<label class="lab" style="margin-top:10px">التارجت <em>BWPD</em></label><input class="in" id="wbg" inputmode="decimal" dir="ltr" value="${esc(v('tg'))}">
        <div class="tgl" style="margin-top:10px"><span class="lab">عداد الحقن</span>${tg2('id="wbsc"', !(w.t === t && w.m === L.NOSCAN), 'سكانر', 'مفيش سكانر', 1)}</div>` : '';
    if (t === 'GL') meterPick('wbm', 'wbk');
  }
  /* the meter of a gas lift well is picked from the list (L.METERS); what is picked says if the factor is there: a scanner reads the gas itself (no
     factor), Barton needs one, a disconnected one may keep its own. A well that has none of them yet (or an old text) keeps that as its first choice. */
  const METER_AR = { read: 'الفني بيكتب قراية الجاز من السكانر على طول، من غير فاكتور.', calc: 'الفني بيكتب DS وDiff، والبرنامج بيحسب الجاز بالفاكتور.', off: 'السكانر مفصول: مفيش قراية جاز مطلوبة من الفني.', '': 'من غير نوع: لو فيه فاكتور البرنامج بيحسب، ولو مفيش تبقى قراية مباشرة.' };
  const meterSel = (id, m) => { const cur = L.meterOf(m), known = L.METERS.some(x => x[0] === cur); return `<select class="in" id="${id}">${known ? '' : `<option value="${esc(cur)}" selected>${esc(cur || 'مش متحدد')}</option>`}${L.METERS.map(([k, n]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${n}</option>`).join('')}</select>`; };
  const factorBox = (id, k, last) => `<label class="lab" style="margin-top:10px">Factor <em id="${id}h"></em></label><input class="in" id="${id}" inputmode="decimal" dir="ltr" value="${esc(k)}" placeholder="${last > 0 ? 'آخر فاكتور ' + esc(last) : ''}">`;
  const lastK = w => { const b = SEED.wells.find(x => x.id === w.id) || (S.cfg.newWells || {})[w.id] || {}; return b.k > 0 && b.k !== w.k ? b.k : 0; };
  function meterPick(mid, kid) {
    const f = () => { const how = L.meterHow($('#' + mid).value), h = $('#' + mid + 'h'); $('#' + kid + 'x').hidden = how === 'read'; $('#' + kid + 'h').textContent = how === 'calc' ? '(لازم)' : '(لو بيتحسب)'; if (h) h.textContent = METER_AR[how]; };
    $('#' + mid).onchange = f; f();
  }
  // the meter and the factor of the box: { m, k }, or null (and it is said) when Barton has no factor or the factor is no number
  function meterRead(mid, kid) {
    const m = $('#' + mid).value, how = L.meterHow(m), s = L.normNum($('#' + kid).value).trim(), k = how === 'read' || s === '' ? 0 : L.toNum(s);
    if (k == null || k < 0) { toast('اكتب أرقام صح'); return null; }
    if (how === 'calc' && !(k > 0)) { toast('اكتب الفاكتور بتاع الـ Barton'); $('#' + kid).focus(); return null; }
    return { m, k };
  }
  function wellEditOk() {
    const w = WBY[MW]; if (!w) return closeModal();
    const num = id => { const el = $('#' + id); if (!el) return undefined; const x = L.normNum(el.value).trim(); return x === '' ? 0 : L.toNum(x); };
    const t = $('#wbt').value, tg = num('wbg'), mk = $('#wbm') ? meterRead('wbm', 'wbk') : {}; if (!mk) return;
    const k = mk.k, m = $('#wbm') ? mk.m : $('#wbsc') ? ($('#wbsc').checked ? '' : L.NOSCAN) : undefined;
    if (tg !== undefined && (tg == null || tg < 0)) return toast('اكتب أرقام صح');
    const ch = [...document.querySelectorAll('[data-wch]:checked')].map(x => x.dataset.wch);
    const ws = WELLS.filter(x => x.a === w.a), i = ws.findIndex(x => x.id === w.id), prevId = i > 0 ? ws[i - 1].id : '__first', sel = WP.sel[0] || prevId;
    const hid = !$('#wbv') ? (w.hid ? 1 : 0) : $('#wbv').checked ? 0 : 1;
    if (t !== w.t) setEdit(w.id, 't', t);
    if (hid !== (w.hid ? 1 : 0)) setEdit(w.id, 'hid', hid);
    if (tg !== undefined && tg !== (w.tg || 0)) setEdit(w.id, 'tg', tg || 0);
    if (k !== undefined && k !== (w.k || 0)) setEdit(w.id, 'k', k || 0);
    if (m !== undefined && m !== (w.m || '')) setEdit(w.id, 'm', m);
    if (JSON.stringify(ch) !== JSON.stringify(w.ch || [])) setEdit(w.id, 'ch', ch);
    const ci = {}; for (const el of document.querySelectorAll('[data-wci]')) if (el.value && ch.includes(el.dataset.wci)) ci[el.dataset.wci] = el.value;
    if (JSON.stringify(ci) !== JSON.stringify(w.ci || {})) setEdit(w.id, 'ci', ci);
    const g = $('#wbgen') ? $('#wbgen').value : undefined; if (g !== undefined && g !== (w.g || '')) setEdit(w.id, 'g', g);
    if (sel !== prevId) setEdit(w.id, 'r', rAfter(w.a, sel, w.id));
    closeModal(); if (FM && FM.w.id === w.id) { FM.w = WBY[w.id]; renderForm(); } else render(); toast('اتحفظ');
  }
  function wellDel() {
    const w = WBY[MW]; if (!w || !w.add) return;
    const on = window.WF ? wfNet().inj.filter(i => i[3] === w.id).map(i => WBY[i[0]].n) : [], grp = on.length && wfNet().group(w.id);
    confirmBox(BKW(`تمسح ${w.n}؟ القرايات اللي اتسجلت عليه هتفضل في الشيت.`) + (on.length ? (grp ? ' آبار الحقن اللي بتاخد منه هتبقى على المصدر التاني اللي معاه: ' : ' آبار الحقن اللي بتاخد منه هتبقى من غير مصدر لحد ما تحطها على مصدر تاني: ') + on.join('، ') + '.' : ''), 'امسح', () => {
      REPO.config.delWell(w.id, w.n, curDay()); rebuildWells(); save(); render(); toast('اتمسح');
    });
  }
  let NWREP = null;   // the new well comes from a report's list (its name, its type)
  const nwRoute = aid => { const ws = WELLS.filter(w => w.a === aid); return wpHtml({ ws, first: 'أول بير في الطريق', sel: [ws.length ? ws[ws.length - 1].id : '__first'] }); };
  function newWellBox(aid, pre) {
    MNA = aid; NWREP = pre || null;
    modal(`<h3>${pre ? 'بير جديد من التقرير' : 'بير جديد في ' + esc(areaOf(aid).n)}</h3>
      ${pre ? `<label class="lab">المنطقة</label><select class="in" id="nwa">${pre.a ? '' : '<option value="">اختار المنطقة…</option>'}${areasOrdered().map(a => `<option value="${a.id}" ${a.id === pre.a ? 'selected' : ''}>${esc(a.n)}</option>`).join('')}</select>` : ''}
      <label class="lab" ${pre ? 'style="margin-top:10px"' : ''}>اسم البير</label><input class="in" id="nwn" dir="ltr" autocapitalize="characters" autocomplete="off" placeholder="AG-160" value="${esc(pre ? pre.n : '')}">
      <label class="lab" style="margin-top:10px">النوع${pre && !pre.t ? ' <em class="mute">(التقرير مقالش، اختاره)</em>' : ''}</label><select class="in" id="nwt">${pre && !pre.t ? '<option value="">اختار النوع…</option>' : ''}${L.TYPE_ORDER.map(t => `<option value="${t}" ${pre && pre.t === t ? 'selected' : ''}>${t === 'GL' ? 'Gas Lift' : t}</option>`).join('')}</select><div id="nwx"></div>
      <label class="lab" style="margin-top:10px">ييجي بعد أنهي بير في ترتيب الطريق</label><div id="nwr">${aid ? nwRoute(aid) : '<p class="mute" style="margin:4px 0">اختار المنطقة الأول.</p>'}</div>
      <label class="lab" style="margin-top:10px">الإحداثيات <em class="mute">(اختياري، عشان يظهر على الخريطة)</em></label><input class="in" id="nwll" dir="ltr" autocomplete="off" placeholder="29.79138, 28.55316">
      <p class="mute" style="margin:4px 0 0">خط العرض وبعده خط الطول، زي ما بتطلع من خرايط جوجل.</p>
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="nwellok">إضافة</button></div>`);
    nwType(); $('#nwt').onchange = nwType;
    if (pre && pre.g && $('#nwg')) $('#nwg').value = pre.g;   // the injector's target from the report (REQ INJ QTY)
    if (pre) $('#nwa').onchange = () => { MNA = $('#nwa').value || null; $('#nwr').innerHTML = MNA ? nwRoute(MNA) : '<p class="mute" style="margin:4px 0">اختار المنطقة الأول.</p>'; };
  }
  function nwType() {
    const t = $('#nwt').value, x = $('#nwx'); if (!x) return;
    x.innerHTML = t === 'GL' ? `<div class="two" style="margin-top:10px"><div><label class="lab">التارجت <em>MMSCFD</em></label><input class="in" id="nwg" inputmode="decimal" dir="ltr"></div><div><label class="lab">العداد</label>${meterSel('nwm', '')}</div></div><div id="nwkx">${factorBox('nwk', '', 0)}</div><p class="mute" id="nwmh" style="margin:6px 2px 0"></p>`
      : t === 'WIW' ? `<label class="lab" style="margin-top:10px">التارجت BWPD <em class="mute">(اختياري)</em></label><input class="in" id="nwg" inputmode="decimal" dir="ltr">`
      : t === 'ESP' || t === 'SRP' ? '<p class="mute" style="margin:8px 0 0">هيتعمله خانة ديزل لوحده.</p>' : '';
    if (t === 'GL') meterPick('nwm', 'nwk');
  }
  function parseLL(raw) { // "lat, lon" -> [lon, lat]
    const s = String(raw || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').trim(); if (!s) return null;
    const m = s.split(/[\s,،;]+/).filter(Boolean).map(Number); if (m.length !== 2 || m.some(isNaN)) return false;
    const [la, lo] = m; return la > 28 && la < 32 && lo > 25 && lo < 31 ? [lo, la] : false;
  }
  function newWellOk() {
    const aid = MNA, n = ($('#nwn').value || '').trim().toUpperCase().replace(/\s+/g, ' '), t = $('#nwt').value;
    if (!aid) return toast('اختار المنطقة');
    if (n.length < 3) return toast('اكتب اسم البير');
    if (!t) return toast('اختار نوع البير');
    const key = x => String(x || '').toUpperCase().replace(/[\s_-]/g, ''), dup = WELLS.find(w => key(w.n) === key(n) || (w.p && key(w.p) === key(n)));
    if (dup) return toast(`البير ده موجود في ${areaOf(dup.a).n}${dup.hid ? ' (مخفي، تقدر تظهره)' : ''}`);
    const ll = parseLL($('#nwll').value); if (ll === false) return toast('الإحداثيات: خط العرض وبعده خط الطول، زي 29.79138, 28.55316');
    const num = id => { const el = $('#' + id); return el ? L.toNum(L.normNum(el.value)) : null; };
    const id = 'n-' + uid(), r = rAfter(aid, WP.sel[0] || '__first', null), o = Math.max(9000, ...WELLS.filter(w => w.a === aid).map(w => w.o || 0)) + 10;
    const w = { id, n, a: aid, t, sec: L.TYPES[t].n, o, r };
    if (ll) w.ll = ll;
    if (t === 'GL') { const mk = meterRead('nwm', 'nwk'), g = num('nwg'); if (!mk) return; if (mk.m) w.m = mk.m; if (mk.k) w.k = mk.k; if (g) w.tg = g; }
    if (t === 'WIW') { const g = num('nwg'); if (g) w.tg = g; }
    REPO.config.addWell(w, areaOf(aid).n, curDay());
    rebuildWells(); save(); closeModal();
    if (NWREP && RP && RP.files) { NWREP = null; repPlanNow(); }   // the report's comparison again: the well is the app's now
    render(); toast('اتضاف البير');
  }
  function vAudit() {
    const list = S.audit.slice(-300).reverse();
    let h = top('سجل التعديلات', 'مين عدّل إيه وامتى', 'settings') + '<main class="wrap"><div class="card">';
    h += list.length ? list.map(x => `<div class="alog"><b>${esc(x.refn || x.ref)}</b> · ${esc(x.f || '')}: ${esc(x.a ?? '')} ← ${esc(x.b ?? '')}<br><span class="mute">${L.stamp(x.ts)} · ${esc(x.byn || x.by || '')}${x.why ? ' · السبب: ' + esc(x.why) : ''}</span></div>`).join('') : '<p class="empty">مفيش تعديلات لسه</p>';
    return h + '</div></main>' + tabs('settings');
  }
  // the file goes by chat / mail: it carries the data, never what lets somebody in (the phone's card, the notification token, anybody's password hash, the activation codes)
  function backupState() {
    const c = JSON.parse(JSON.stringify(S));
    if (c.sync) for (const f of ['tok', 'push', 'adm', 'dev', 'url', 'at']) delete c.sync[f];
    for (const u in c.users || {}) delete c.users[u].ph;
    delete c.ucode;
    return c;
  }
  async function backup() { const bytes = new TextEncoder().encode(JSON.stringify({ app: 'well-survey', version: VERSION, at: new Date().toISOString(), state: backupState() })); await shareFile(`well-survey-backup_${curDay()}.json`, bytes, 'application/json'); }

  // ---------------- modal helpers ----------------
  function modal(html) { modalEl.innerHTML = `<div class="mcard" role="dialog" aria-modal="true">${html}</div>`; modalEl.hidden = false; const f = modalEl.querySelector('[data-nofocus]') ? null : modalEl.querySelector('input,select'); if (f) setTimeout(() => f.focus(), 50); }   // (data-nofocus: a long box to read first: no keyboard over it)
  function closeModal() { modalEl.hidden = true; modalEl.innerHTML = ''; MCB = null; }
  let MCB = null;
  function confirmBox(msg, ok, cb) { MCB = cb; modal(`<p style="font-size:17px;margin:4px 0 12px">${esc(msg)}</p><div class="btns"><button class="btn" data-act="mclose">لأ</button><button class="btn danger" data-act="mok">${esc(ok)}</button></div>`); }
  function askText(title, ph, cb) { MCB = () => { const v = ($('#mt').value || '').trim(); if (!v) return toast('اكتب السبب'); closeModal(); cb(v); }; modal(`<h3>${esc(title)}</h3><input class="in" id="mt" placeholder="${esc(ph)}"><div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="mok">تمام</button></div>`); }

  // ---------------- render + events ----------------
  const viewHtml = v => window.ADMX && ADMX.has(v) ? ADMX.view(v) : window.AVP && AVP.has(v) ? AVP.view(v) : v === 'mfd' ? vMfd() : v === 'area' ? vArea() : v === 'follow' ? (seesFollow() ? vFollow() : vHome()) : v === 'staff' ? vStaff() : v === 'downs' ? vDowns() : v === 'rig' ? (canPlan() ? vRig() : vFollow()) : v === 'rigi' ? (canPlan() ? vRigI() : vFollow()) : v === 'export' ? vExport() : v === 'settings' ? vSettings() : v === 'admin' && canWells() ? vAdmin() : v === 'rep' && canWells() ? vRep() : v === 'pmail' && canPlan() ? vPmail() : v === 'audit' && isAdmin() ? vAudit() : v === 'users' && isAdmin() ? vUsers() : vHome();
  // the list under a search box, drawn again without touching the box: the keyboard stays, and a word it is still writing is not cut
  function drawUnder(t) {
    const box = t.closest('.search'), d = document.createElement('div'); d.innerHTML = viewHtml(V.v); const n = d.querySelector('#' + t.id), nb = n && n.closest('.search'); if (!box || !nb) return;
    while (box.nextSibling) box.nextSibling.remove(); while (nb.nextSibling) box.parentNode.appendChild(nb.nextSibling);
  }
  function render() {
    if (!me()) { stopGeo(); app.innerHTML = vLogin(); return; }
    if (isPending(me())) { stopGeo(); WAITING = true; app.innerHTML = vWait(); return; }
    if (!(V.v === 'area' && (V.tab || 'wells') === 'wells' && S.ui.mode === 'map')) stopGeo();
    const v = V.v;
    app.innerHTML = viewHtml(v);
    if (v === 'pmail') pmFit();
  }
  let WAITING = false; // the waiting screen of a new account was shown
  // this phone has no card yet (or the sheet asks for the password again): the person confirms the password once
  function cardBanner() {
    if (!window.SYNC || !me()) return ''; const st = SYNC.status(); if (!st.linked) return '';
    const msg = `السلام عليكم، أنا ${me().name} على AG Survey (${S.me}).`;
    if (st.auth === 'locked') return `<div class="banner bad">حسابك اتقفل بعد ${TRIES} محاولات غلط في الباسورد. الداتا محفوظة على الموبايل وهتتبعت أول ما الأدمن يفتح الحساب.${adminPhone() && !isAdmin() ? waA(adminPhone(), msg + '\nالحساب اتقفل، محتاج تفتحه.', 'كلّم الأدمن', 'sm') : ''}</div>`;
    if (st.auth === 'stopped') return `<div class="banner bad">الموبايل ده متوقف من الأدمن، والداتا مش بتتبعت. ${adminPhone() && !isAdmin() ? waA(adminPhone(), msg + '\nالموبايل اتوقف، محتاج ترجّعه.', 'كلّم الأدمن', 'sm') : ''}</div>`;
    if (st.card && !st.auth) return '';
    return `<div class="card cardok"><h3 style="margin:0 0 6px">أكّد الباسورد مرة واحدة</h3><p class="mute" style="margin:0 0 8px">${st.auth === 'login' ? 'الداتا مش بتتبعت لحد ما تكتب الباسورد.' : BKW('عشان الأمان، الموبايل ده ياخد كارنيه خاص بيه من الشيت.')} محتاج نت.</p>${pinIn('cfp')}<button class="btn pen wide" data-act="cardok">تأكيد</button></div>`;
  }
  async function cardOk() {
    const k = L.normNum((($('#cfp') || {}).value || '').trim()); if (!/^\d{4}$/.test(k)) return toast('الباسورد 4 أرقام');
    const b = $('[data-act=cardok]'); busyBtn(b, BKW('بيتأكد من الشيت…')); let r;
    try { r = await SYNC.authOp('login', { idf: S.me, pin: k }); } catch (e) { busyBtn(b, ''); return toast('مفيش نت. جرّب تاني لما يبقى فيه نت'); }
    busyBtn(b, ''); const p = $('#cfp'); if (p) p.value = '';
    if (r.ok) { putUsers(r.users); save(); render(); return toast('تمام، الموبايل ده بقى معاه كارنيه'); }
    if (r.err === 'locked') return lockedBox(S.me);
    if (r.err === 'pin') return toast('الباسورد غلط' + leftTxt(r.left));
    if (r.err === 'nouser') return toast(BKW('الشيت لسه ميعرفش حسابك. جرّب تاني بعد شوية'));
    if (r.err === 'stopped') return toast('الموبايل ده متوقف من الأدمن');
    if (r.err === 'admdev') return toast('الموبايل ده بتاع الأدمن. استخدم موبايلك');
    return toast('مقدرش: ' + r.err);
  }
  // the admin: the devices that talk to the sheet, the locked accounts, the old shared key
  function devCard() {
    if (!SYNC.url()) return '';
    const ai = SYNC.admInfo(), nm = u => (S.users[u] && S.users[u].name) || u;
    if (!ai) return `<section class="sec"><h3>الأجهزة والدخول</h3><p class="mute">هتظهر هنا بعد ما تأكّد الباسورد على موبايلك ${BKW('ويتصل بالشيت')}.</p></section>`;
    const devs = (ai.devs || []).slice().sort((a, b) => b.last - a.last), mine = S.sync && S.sync.dev, now = Date.now();
    let h = `<section class="sec"><h3>الأجهزة والدخول <small>${devs.length}</small></h3>`;
    h += (ai.locked || []).map(u => `<div class="urow"><div class="nm"><b>${esc(nm(u))}</b> <span class="tag bad">مقفول</span><small>${TRIES} محاولات غلط في الباسورد</small></div><div class="uact"><button class="btn sm pen" data-act="unlock" data-u="${esc(u)}">افتح الحساب</button></div></div>`).join('');
    const seen = (S.ui.sec || {}).devs || {}, isNew = d => S.ui.sec && d.dev !== mine && !d.old && (seen[d.dev] === undefined || d.users.some(u => !String(seen[d.dev]).split(',').includes(u)));
    h += devs.map(d => `<div class="urow"><div class="nm"><b>${esc(d.users.map(nm).join('، ') || 'من غير اسم')}</b>${isNew(d) ? ' <span class="tag new">جديد</span>' : ''}${d.st === 'stop' ? ' <span class="tag bad">متوقف</span>' : d.old ? ' <span class="tag">من غير كارنيه</span>' : ''}${d.dev === mine ? ' <span class="tag">الموبايل ده</span>' : ''}<small>${d.app ? 'نسخة ' + esc(d.app) + ' · ' : ''}آخر اتصال من ${sinceTxt(d.last)}</small></div><div class="uact">${d.dev === mine ? '' : `<button class="btn sm" data-act="devst" data-d="${esc(d.dev)}" data-s="${d.st === 'stop' ? 'ok' : 'stop'}">${d.st === 'stop' ? 'رجّعه' : 'وقّفه'}</button>`}</div></div>`).join('');
    return h + `<p class="mute">الكارنيه بيتجدد لوحده كل شهر. الجهاز اللي يغيب 3 شهور لازم صاحبه يكتب الباسورد تاني.</p></section>`;
  }
  // the admin: an account locked after wrong passwords, a new device (or a new person on a device): a warning once, a banner until he looks
  function secEvents() {
    const ai = SYNC.admInfo && SYNC.admInfo(); if (!ai) return [];
    const sec = S.ui.sec, mine = S.sync && S.sync.dev, nm = u => (S.users[u] && S.users[u].name) || u, out = [];
    for (const u of ai.locked || []) if (!(sec && sec.locks && sec.locks[u])) out.push({ k: 'lk:' + u, short: `حساب ${nm(u)} اتقفل`, long: `حساب <b>${esc(nm(u))}</b> اتقفل بعد ${TRIES} محاولات غلط في الباسورد.` });
    if (sec) for (const d of ai.devs || []) {
      if (d.dev === mine || d.old) continue;
      const was = sec.devs[d.dev], who = d.users.map(nm).join('، ') || 'من غير اسم';
      if (was === undefined) out.push({ k: 'dv:' + d.dev, short: `جهاز جديد (${who})`, long: `<b>${esc(who)}</b> دخل من جهاز جديد${d.app ? ' · نسخة ' + esc(d.app) : ''} · من ${sinceTxt(d.last)}.` });
      else { const add = d.users.filter(u => !String(was).split(',').includes(u)); if (add.length) out.push({ k: 'du:' + d.dev + ':' + add.join(','), short: `${add.map(nm).join('، ')} دخل على جهاز تاني`, long: `<b>${esc(add.map(nm).join('، '))}</b> دخل على جهاز ${esc(d.users.filter(u => !add.includes(u)).map(nm).join('، ') || 'تاني')}.` }); }
    }
    return out;
  }
  function secCheck() {
    const ai = SYNC.admInfo && SYNC.admInfo(); if (!ai) return;
    if (!S.ui.sec) { secSeen(true); }   // the first time: the devices already there are known, a locked account still warns
    const al = S.ui.secAl || (S.ui.secAl = {});
    for (const k in al) if (k.startsWith('lk:') && !(ai.locked || []).includes(k.slice(3))) delete al[k];   // opened: a new lock warns again
    const fresh = secEvents().filter(e => !al[e.k]); save();
    if (!fresh.length) return;
    if (V.v === 'home' && !FM) render();   // the banner
    if (FM || !modalEl.hidden) return;     // busy: the next sync (or closing the form) warns
    for (const e of fresh) al[e.k] = 1; save();
    try { if (navigator.vibrate) navigator.vibrate([250, 120, 250]); } catch (e) { }
    modal(`<h3>تنبيه أمان</h3>${fresh.slice(0, 6).map(e => `<p class="secev">${e.long}</p>`).join('')}${fresh.some(e => e.k[0] === 'd') ? '<p class="mute">لو ده مش حد تعرفه، وقّف الجهاز من صفحة المستخدمين.</p>' : ''}${fresh.some(e => e.k.startsWith('lk:')) ? '<p class="mute">كلّم صاحب الحساب واتأكد إنه هو اللي غلط قبل ما تفتحه.</p>' : ''}
      <div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">بعدين</button><button class="btn pen" data-act="secgo">افتح المستخدمين</button></div>`);
  }
  // what the admin has looked at in the users page
  function secSeen(first) {
    const ai = SYNC.admInfo && SYNC.admInfo(); if (!ai) return;
    const s = S.ui.sec || { devs: {}, locks: {} };
    for (const d of ai.devs || []) s.devs[d.dev] = d.users.join(',');
    s.locks = {}; if (!first) for (const u of ai.locked || []) s.locks[u] = 1;
    S.ui.sec = s; save();
  }
  function devAct(b) {
    const ai = SYNC.admInfo(), now = Date.now(), act = b.dataset.act;
    if (act === 'unlock') { const u = b.dataset.u, nm = (S.users[u] && S.users[u].name) || u;
      return confirmBox(`تفتح حساب ${nm}؟`, 'افتح', () => { REPO.accounts.unlock(u, now, curDay()); if (ai) ai.locked = (ai.locked || []).filter(x => x !== u); save(); render(); SYNC.run(false); toast('اتفتح'); }); }
    if (act === 'devst') { const d = b.dataset.d, stp = b.dataset.s === 'stop', v = ai && (ai.devs || []).find(x => x.dev === d), who = v ? v.users.map(u => (S.users[u] && S.users[u].name) || u).join('، ') : '';
      return confirmBox(stp ? `توقّف موبايل ${who}؟ مش هيبعت ولا يستلم لحد ما ترجّعه.` : `ترجّع موبايل ${who}؟`, stp ? 'وقّفه' : 'رجّعه', () => { REPO.accounts.setDevice(d, stp, now, who, curDay()); if (v) v.st = stp ? 'stop' : 'ok'; save(); render(); SYNC.run(false); }); }
  }
  function go(v, extra) { V = Object.assign({ v }, extra || {}); render(); window.scrollTo(0, 0); }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) { if (e.target === modalEl) closeModal(); return; }
    const a = b.dataset.act;
    switch (a) {
      case 'go': return go(b.dataset.v, b.dataset.d ? { rpd: b.dataset.d } : null);
      case 'mfopen': { const m = mfOf(b.dataset.m); if (m) go('mfd', { m: m.id, a: m.a }); return; }
      case 'mfback': { const m = mfOf(V.m); V = m ? { v: 'area', a: m.a, tab: 'press' } : { v: 'home' }; render(); return window.scrollTo(0, 0); }
      case 'mfz': { const z0 = S.ui.mfz || (window.innerWidth < 700 ? 2.4 : 1), d = +b.dataset.v; S.ui.mfz = d === 0 ? 1 : Math.max(1, Math.min(8, Math.round((z0 + d * 0.6) * 10) / 10)); save(); return mfRedraw(); }
      case 'mfv': {
        const m = mfOf(V.m), id = b.dataset.mv; if (!m || !id) return; const info = $('#mfinfo'), desc = (m.desc || {})[id] || id;
        if (!canPlan()) { const v = mfApproved(m).v[id]; if (info) info.innerHTML = `<bdi dir="ltr"><b>${esc(id)}</b> · ${esc(desc)}</bdi> · ${VST[v]}`; return; }
        const now = Date.now(), twice = MFTAP && MFTAP.id === id && now - MFTAP.t < 500; MFTAP = twice ? null : { id, t: now };
        if (!twice) { if (info) info.innerHTML = `<bdi dir="ltr"><b>${esc(id)}</b> · ${esc(desc)}</bdi> · ${VST[mfTry(m)[id]]} · دوس عليه تاني عشان تغيّره`; return; }
        const T = (S.ui.mft = S.ui.mft || {}), cur = mfTry(m); cur[id] = cur[id] === 'OP' ? 'CL' : 'OP'; T[m.id] = cur; save(); mfRedraw();
        const i2 = $('#mfinfo'); if (i2) i2.innerHTML = `<bdi dir="ltr"><b>${esc(id)}</b> · ${esc(desc)}</bdi> · بقى ${cur[id] === 'OP' ? '<b class="op">مفتوح</b>' : '<b class="cl">مقفول</b>'}`; return;
      }
      case 'mfreset': { const m = mfOf(V.m); if (m && S.ui.mft) delete S.ui.mft[m.id]; save(); return mfRedraw(); }
      case 'mfask': {
        const m = mfOf(V.m); if (!m || !canPlan()) return; const ch = MF.diff(m, mfApproved(m).v, mfTry(m)); if (!Object.keys(ch).length) return;
        modal(`<h3>اطلب موافقة الأدمن</h3><p>${mfChList(m, ch)}</p><label class="lab">السبب <em>اختياري</em></label><textarea class="in" id="mfnote" rows="2"></textarea><div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="mfsend">ابعت الطلب</button></div>`); return;
      }
      case 'mfsend': {
        const m = mfOf(V.m); if (!m || !canPlan()) return closeModal(); const ap = mfApproved(m), ch = MF.diff(m, ap.v, mfTry(m)); if (!Object.keys(ch).length) return closeModal();
        const id = 'q' + uid();
        REPO.config.requestManifold({ id, m, ch, base: ap.t, note: (($('#mfnote') || {}).value || '').trim().slice(0, 300) }, curDay());
        closeModal(); save(); render(); SYNC.run(false); return toast('الطلب اتبعت للأدمن');
      }
      case 'mfok': { const m = mfOf(V.m); if (!m || !isAdmin()) return; const n = Object.keys(MF.diff(m, mfApproved(m).v, mfTry(m))).length; return confirmBox(`تعتمد ${n === 1 ? 'البلف ده' : n + ' بلوف'}؟ ده هيبقى الوضع عند كل الموبايلات.`, 'اعتمد', () => mfApply(m, mfTry(m))); }
      case 'mfqview': { const m = mfOf(V.m), q = (S.mfq || {})[b.dataset.q]; if (!m || !q || !canPlan()) return; (S.ui.mft = S.ui.mft || {})[m.id] = Object.assign(mfApproved(m).v, q.ch); save(); mfRedraw(); return toast('دي البلوف لو الطلب اتوافق عليه'); }
      case 'mfqok': { const m = mfOf(V.m), q = (S.mfq || {})[b.dataset.q]; if (!m || !q || !isAdmin() || q.st !== 'p') return; const ap = mfApproved(m);
        return confirmBox(`توافق على طلب ${q.byn || ''}؟${q.base !== ap.t ? ' البلوف في الموقع اتغيرت بعد الطلب، والطلب هيتطبق على الوضع الحالي.' : ''}`, 'وافق', () => mfApply(m, Object.assign({}, ap.v, q.ch), q)); }
      case 'mfqno': case 'mfqdel': { const q = (S.mfq || {})[b.dataset.q]; if (!q || q.st !== 'p') return; const no = a === 'mfqno'; if (no ? !isAdmin() : q.by !== S.me) return;
        REPO.config.decideManifold(q, no ? 'no' : 'x'); save(); render(); return toast(no ? 'اترفض' : 'الطلب اتسحب'); }
      case 'area': S.ui.lastArea = b.dataset.a; save(); return go('area', { a: b.dataset.a, tab: b.dataset.t || 'wells' });
      case 'downs': return go('downs', { dk: b.dataset.k, da: b.dataset.a || '' });
      case 'rigi': return go('rigi', { rk: b.dataset.k, ri: +b.dataset.i || 0 });
      case 'stab': V.tab = b.dataset.v; V.mt = ''; return render();
      case 'mtab': V.mt = b.dataset.v; return render();
      case 'mode': S.ui.mode = b.dataset.v; save(); return render();
      case 'tf': { V.tf = b.dataset.v || null; const box = $('#wlist'), a = V.v === 'area' && areaOf(V.a); if (box && a) box.innerHTML = areaWellsList(a, viewDay()); return; }
      case 'mmeas': if (MAPV) { MAPV.meas = !MAPV.meas; b.classList.toggle('on', MAPV.meas);
          if (MAPV.meas) { toast('اضغط على أي بير تعرف المسافة من مكانك ليه'); if (!POS || !POS.ll || POS.err || Date.now() - POS.t > 60000) locate(false); else if (MAPV.sel && WBY[MAPV.sel]) fitMeToWell(WBY[MAPV.sel]); }
          drawMapOnly(); } return;
      case 'mw': if (MAPV) { MAPV.sel = b.dataset.w; if (MAPV.meas && WBY[MAPV.sel]) { if (POS && POS.ll) fitMeToWell(WBY[MAPV.sel]); else toast('لسه مكانك متحددش، استنى ثواني'); } drawMapOnly(); const i = MAPV.meas ? $('.mapw') : $('#mapinfo'); if (i) i.scrollIntoView({ behavior: 'smooth', block: MAPV.meas ? 'center' : 'nearest' }); } return;
      case 'mz': if (MAPV) { MAPV.z = Math.max(0.5, Math.min(40, MAPV.z * (b.dataset.v === '1' ? 1.6 : 1 / 1.6))); drawMapOnly(); } return;
      case 'mnorth': if (MAPV) { MAPV.rot = 0; drawMapOnly(); } return;
      case 'mme': if (MAPV && POS && POS.ll && Date.now() - POS.t < 60000 && !POS.err) { centerOnMe(); drawMapOnly(); } else { toast('بيدوّر على مكانك…'); locate(false); } return;
      case 'mfit': if (MAPV) { MAPV.z = 1; MAPV.rot = 0; MAPV.cx = (MAPV.b[0] + MAPV.b[2]) / 2; MAPV.cy = (MAPV.b[1] + MAPV.b[3]) / 2; drawMapOnly(); } return;
      case 'spick': V.sw = b.dataset.w; V.spt = ''; return render();
      case 'sother': V.sw = null; V.spt = (V.sq || '').trim(); { const r = $('#sres'); if (r) r.innerHTML = `<div class="picked">نقطة: <b dir="auto">${esc(V.spt)}</b></div>`; } return;
      case 'sclear': V.sw = null; V.spt = ''; return render();
      case 'pdf': return doPdf();
      case 'img': return doImages();
      case 'nwell': return canWells() ? newWellBox(V.a || SEED.areas[0].id) : null;
      case 'nwellok': return canWells() ? newWellOk() : null;
      case 'repadd': return canWells() ? newWellBox(null, { n: b.dataset.n, t: b.dataset.t || '', g: b.dataset.g || '' }) : null;
      case 'wedit': return canWells() ? wellBox(b.dataset.w) : null;
      case 'weditok': return canWells() ? wellEditOk() : null;
      case 'wdel': return canWells() ? wellDel() : null;
      case 'repfile': { const i = $('#rpf'); if (i) i.click(); return; }
      case 'repok': return repApply();
      case 'repclear': RP = null; return render();
      case 'rpxs': { if (!RP || !RP.plan || !canWells()) return; RP.xs = RP.xs || {}; if (b.dataset.t) RP.xs[b.dataset.w] = b.dataset.t; else delete RP.xs[b.dataset.w]; const y = window.scrollY; repPlanNow(); render(); window.scrollTo(0, y); return; }
      case 'rpty': { if (!RP || !RP.plan || !canWells()) return; RP.ty = RP.ty || {}; if (b.dataset.t) RP.ty[b.dataset.w] = b.dataset.t; else delete RP.ty[b.dataset.w]; const y = window.scrollY; repPlanNow(); render(); window.scrollTo(0, y); return; }
      case 'tg2': { const g = b.closest('.tg2'), box = g && g.querySelector('input'); if (!box) return; const v = b.dataset.v === '1';
        g.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        if (box.checked !== v) { box.checked = v; box.dispatchEvent(new Event('change', { bubbles: true })); } return; }
      case 'rphs': { if (!RP || !RP.plan || !canWells()) return; RP.hs = RP.hs || {}; const t = b.dataset.t, w = b.dataset.w; if (t === 'own') { if (typeof RP.hs[w] !== 'number') RP.hs[w] = 'own'; } else RP.hs[w] = t;
        const y = window.scrollY; RP.rec = repRecord(RP.plan, RP.files); render(); window.scrollTo(0, y); if (t === 'own') { const i = document.querySelector(`[data-rphn="${CSS.escape(w)}"]`); if (i) i.focus(); } return; }
      case 'repshare': return repShare(b.dataset.d);
      case 'repdel': return repDel(b.dataset.d);
      case 'repday': return;
      case 'syncnow': { document.querySelectorAll('[data-sync]').forEach(el => el.innerHTML = '<span class="sy run">بيبعت…</span>'); SYNC.run(true); return; }
      case 'surlsave': {
        const u = ($('#surl').value || '').trim();
        if (u && !SYNC.urlOk(u)) return toast(SB() ? 'الرابط لازم يبقى بالشكل ده: https://…supabase.co/functions/v1/api (والمشروع لازم يبقى بتاع البرنامج ده)' : 'الرابط لازم يبقى بالشكل ده: https://script.google.com/macros/s/…/exec');
        audit('sync', BKW('رابط الشيت'), 'URL', SYNC.url() ? 'كان فيه رابط' : '', u ? 'اتحط رابط' : 'اتشال', curDay()); SYNC.setUrl(u); toast(u ? 'اتحفظ. بيجرب يبعت…' : 'اتشال الرابط'); if (u) SYNC.run(true); return render();
      }
      case 'theme': THEME.set(b.dataset.v); return render();
      case 'errsend': { const n = (S.errs || []).length; return shareFile(`ag-survey-errors_${curDay()}.txt`, new TextEncoder().encode(`v${VERSION}\n` + (S.errs || []).map(x => `${L.stamp(x.t)} [${x.v}] ${x.m}`).join('\n')), 'text/plain').then(r => { if (r === 'ok') { S.errs = (S.errs || []).slice(n); save(); render(); toast('اتبعت السجل واتمسح من الموبايل'); } }); }
      case 'well': return openWell(b.dataset.w);
      case 'fclose': return closeForm();
      case 'oddfix': { closeModal(); const el = FM && formEl.querySelector(`[data-f="${b.dataset.k}"]`); if (el) { el.focus(); try { el.select(); } catch (x) { } } return; }
      case 'wview': closeModal(); return openWell(b.dataset.w, null);
      case 'rqt': { if (!canWells()) return; const t = b.dataset.t, k = b.dataset.k, cur = reqOf(t), nx = cur.includes(k) ? cur.filter(x => x !== k) : L.TYPES[t].f.filter(x => x === k || cur.includes(x));
        REPO.config.setRequired(t, nx, cur.map(fname).join(', '), nx.map(fname).join(', '), curDay()); save(); const y = window.scrollY; render(); window.scrollTo(0, y); return; }
      case 'devdef': { if (!canWells()) return; REPO.config.resetDev(curDay()); save(); DEVO = true; const y = window.scrollY; render(); window.scrollTo(0, y); return toast('رجعت الافتراضي'); }
      case 'optt': { if (!canWells()) return; const t = b.dataset.t, k = b.dataset.k, on = L.fieldsOf(t, S.cfg).includes(k); if (!(L.TYPES[t].opt || []).includes(k) || !REPO.config.setBoxOff(t, k, on, L.FIELDS[k].l, curDay())) return;
        save(); const y = window.scrollY; render(); window.scrollTo(0, y); return toast(on ? 'اتخفت' : 'ظهرت'); }
      case 'rqdef': { if (!canWells()) return; REPO.config.resetRequired(curDay()); save(); const y = window.scrollY; render(); window.scrollTo(0, y); return toast('رجعت الافتراضي'); }
      case 'injm': if (!FM || formRo()) return; FM.v.INJM = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); return commitReading();
      case 'rdfresh': { if (!FM || formRo()) return; const w = FM.w, d = viewDay(); if (!REPO.field.freshReading(d, w.id, w.n)) return; save(); const nd = $('#need'); if (nd) nd.innerHTML = needHtml(w); return toast('اتسجلت إن القراية بعد ما البير رجع'); }
      case 'csg': if (!FM || formRo()) return; FM.v.CSG = FM.v.CSG === b.dataset.v ? '' : b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === FM.v.CSG)); return commitReading();
      case 'chnow': { const tin = document.getElementById(`cft-${b.dataset.chw}-${b.dataset.chc}`); if (!tin) return; const now = new Date(), H0 = now.getHours(), night = H0 >= 18 || H0 < 6;
        tin.querySelector('.th').value = night ? (H0 >= 18 ? H0 - 12 : H0 === 0 ? 12 : H0) : (H0 <= 12 ? H0 : H0 - 12); tin.querySelector('.tm').value = String(now.getMinutes()).padStart(2, '0');
        tin.querySelectorAll('.ampm button').forEach(x => x.classList.toggle('on', x.dataset.v === (night ? 'n' : 'd'))); return saveChemTime(tin); }
      case 'down': return downBox(FM.w);
      case 'mdown': { const k = b.dataset.k === 'work' ? 'work' : 'maint', it = planFor(viewDay(), FM.w.a)[k].find(x => x.id === b.dataset.i); return it ? downBox(FM.w, jobPre(k, it)) : null; }
      case 'jdown': { const w = WBY[b.dataset.w], k = b.dataset.k === 'work' ? 'work' : 'maint', it = w && planFor(viewDay(), w.a)[k].find(x => x.id === b.dataset.i); return it && editable() ? downBox(w, jobPre(k, it)) : null; }
      case 'jup': { const w = WBY[b.dataset.w]; return w && editable() && L.openEvent(S.dt, w.id) ? upBox(w, false) : null; }
      case 'wpk': return wpPick(b.dataset.w);
      case 'downok': return downOk();
      case 'up': return upBox(FM.w);
      case 'hidopen': return upBox(FM.w);
      case 'upok': return upOk();
      case 'pladd': return canPlan() ? planBox(b.dataset.k, b.dataset.a || null) : null;
      case 'gofollow': closeModal(); S.ui.lastArea = b.dataset.a; return go('area', { a: b.dataset.a, tab: 'dt' });
      case 'pimg': return doPressImage(V.a, viewDay(), b.dataset.p || '');
      case 'dimg': return dieselImage(V.a, viewDay());
      case 'ppk': { if (!PP) return; const u = b.dataset.u; PP.sel = PP.sel.includes(u) ? PP.sel.filter(x => x !== u) : PP.sel.concat(u); return ppRefresh(); }
      case 'stok': return staffOk();
      case 'jobadd': return canStaff() ? jobBox() : null;
      case 'jobok': return jobOk();
      case 'jobdel': { if (!canStaff()) return; const d = viewDay(), j = jobObj(d, b.dataset.j); if (!j) return; return confirmBox(`تمسح خانة ${j.k}؟`, 'امسح', () => { REPO.plan.delJob(d, j); save(); render(); }); }
      case 'stshare': return doStaffImage();
      case 'weblinkshare': { const t = 'AG Survey للآيفون والكمبيوتر:\n' + webLink(); if (navigator.share && !Cap) { navigator.share({ text: t }).catch(() => { }); return; } if (Cap && Cap.Share) { Cap.Share.share({ text: t, dialogTitle: 'ابعت اللينك' }).catch(() => { }); return; } return copyText(t); }
      case 'install': { const e = window.__installEvt; if (e) { e.prompt(); e.userChoice.finally(() => { window.__installEvt = null; render(); }); } return; }
      case 'noinst': S.ui.noInstall = 1; save(); return render();
      case 'weblinkcopy': return copyText(webLink());
      case 'waitlogin': return waitLogin();
      case 'ufree': {
        if (!isAdmin()) return; const x = latinDigits(($('#ufree') || {}).value || '').trim().toLowerCase(), h = x ? L.uhash(x) : ''; if (!x) return toast('اكتب اسم المستخدم');
        if (!(S.gone && S.gone[h])) return toast(S.users[x] ? 'الاسم ده لسه عليه حساب' : 'الاسم ده مش من الأسماء اللي اتمسحت');
        return confirmBox(`تحرّر الاسم ${x}؟ أي حد هيقدر يعمل بيه حساب جديد، والحساب القديم مش هيرجع.`, 'حرّر', () => { REPO.accounts.freeName(h, curDay()); save(); render(); SYNC.run(false); toast('اتحرر. يقدر يتسجل بيه تاني'); });
      }
      case 'udel': { if (!isAdmin()) return; const u = S.users[b.dataset.u]; if (!u) return; closeModal(); if (u.u === S.me || u.u === ADM()) return toast('مينفعش تمسح حساب الأدمن');
        return confirmBox(BKW(`تمسح ${u.name} من التطبيق خالص؟ اسمه ورقمه هيتشالوا من كل الموبايلات ومن الشيت. القرايات اللي كتبها هتفضل من غير اسم.`), 'امسح', () => { scrubUser(u.u); audit('user', '', 'مسح مستخدم', '', '', curDay()); save(); render(); toast('اتمسح'); }); }
      case 'stcopyall': { if (!canStaff()) return; const d = viewDay(); REPO.plan.copyDay(d, L.addDays(d, -1), SEED.areas.map(a => a.id), uid);
        save(); return render(); }
      case 'plok': return planOk(b.dataset.k);
      case 'pldel': { const k = b.dataset.k, id = b.dataset.i, aid = b.dataset.a || V.a; return confirmBox('تمسحها؟', 'امسح', () => { REPO.plan.del(viewDay(), aid, k, id, areaOf(aid).n); save(); render(); }); }
      case 'stadd': return canStaff() ? staffBox(b.dataset.j ? { job: b.dataset.j } : { aid: b.dataset.a || V.a }) : null;
      case 'stdel': { if (!canStaff()) return; const d = viewDay();
        if (b.dataset.j) { const j = jobObj(d, b.dataset.j); if (!j) return; REPO.plan.removeJobStaff(d, j.id, +b.dataset.i); save(); return render(); }
        const aid = b.dataset.a || V.a; REPO.plan.removeStaff(d, aid, +b.dataset.i, areaOf(aid).n); save(); return render(); }
      case 'stcopy': { if (!canStaff()) return; const aid = b.dataset.a || V.a; REPO.plan.copyStaff(viewDay(), aid, L.addDays(viewDay(), -1)); save(); return render(); }
      case 'evadd': return evBox(null);
      case 'evedit': return evBox(b.dataset.e);
      case 'evok': return evOk();
      case 'ampm': { b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); const tin = b.closest('.tin[data-chp]'); if (tin && readTime(tin.id)) saveChemTime(tin); const tp = b.closest('.tin'); if (tp) tPrev(tp.id); return; }
      case 'dpick': { b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); return tPrev(b.parentNode.id.slice(0, -1)); }
      case 'evdel': return evDel();
      case 'mclose': return closeModal();
      case 'mok': { const cb = MCB; if (!cb) return; if ($('#mt')) return cb(); closeModal(); cb(); return; }   // a box with a reason to write: it reads it, then closes itself
      case 'login': return doLogin();
      case 'register': return doRegister();
      case 'toreg': V = { v: 'home', auth: 'reg' }; render(); return window.scrollTo(0, 0);
      case 'tolog': V = { v: 'home', lu: V.lu }; render(); return window.scrollTo(0, 0);
      case 'toforgot': V = { v: 'home', auth: 'forgot', lu: (($('#lu') || {}).value || '').trim() }; return render();
      case 'forgot1': return forgot1();
      case 'forgot2': return forgot2();
      case 'lupick': { const x = S.users[b.dataset.u]; if (!x) return; V.lu = x.u; const i = $('#lu'); if (i) i.value = x.u; const p = $('#lp'); if (p) p.focus(); return; }
      case 'loginas': { const u = b.dataset.u; if (!PICK || !PICK.has(u)) return closeModal(); return loginAs(u); }
      case 'activate': return doActivate();
      case 'cardok': return cardOk();
      case 'secgo': closeModal(); return go('users');
      case 'unlock': case 'devst': return isAdmin() ? devAct(b) : null;
      case 'logout': if (FM) closeForm(true); S.me = null; VDAY = null; save(); V = { v: 'home' }; return render();
      case 'pinchg': return pinBox();
      case 'bgbat': { const B = BG(); if (B) within(B.askBattery(), 4000).then(r => { if (!r || !r.opened) toast('افتح إعدادات الموبايل ← التطبيقات ← هدهد ← البطارية ← من غير قيود'); }, () => toast('افتح إعدادات الموبايل ← التطبيقات ← هدهد ← البطارية ← من غير قيود')); return; }
      case 'bgauto': { const B = BG(); if (B) within(B.openAutostart(), 5000).then(r => toast(r && r.opened === 'auto' ? 'فعّل «هدهد» وارجع' : 'دوّر على «التشغيل التلقائي» أو «البطارية» وفعّلهم لهدهد'), () => toast('افتح إعدادات الموبايل ← التطبيقات ← هدهد')); return; }
      case 'bgautook': S.ui.autoOk = 1; save(); return bgModal();
      case 'bgnotif': { const B = BG(); if (B) within(B.openNotif(), 4000).catch(() => toast('افتح إعدادات الموبايل ← التطبيقات ← هدهد ← الإشعارات')); return; }
      case 'bgclose': closeModal(); return render();
      case 'bgset': return bgAsk(true);
      case 'updnow': return updNow(false);
      case 'updsend': return updSend();
      case 'live': return LIVE.act(b.dataset.v);
      case 'pinok': return pinOk();
      case 'profreq': return profBox();
      case 'profok': return profOk();
      case 'profcancel': case 'profdis': { const u = me(); if (!u || !REPO.accounts.cancelProfile(u.u)) return closeModal(); save(); closeModal(); render(); return SYNC.run(false); }
      case 'uedit': return userBox(b.dataset.u);
      case 'ueditok': return userEditOk(b.dataset.u);
      case 'ucode': closeModal(); return sendCode(b.dataset.u, b.dataset.p === 'reset' ? 'reset' : 'act');
      case 'uact': { const u = S.users[b.dataset.u]; if (!u || !isAdmin()) return; return confirmBox(`تفعّل حساب ${u.name} من غير كود؟ اعمل كده لو متأكد إنه هو صاحب الرقم.`, 'فعّل', () => { REPO.accounts.activateByAdmin(u, curDay()); save(); render(); SYNC.run(false); toast('اتفعّل'); }); }
      case 'uqok': case 'uqno': { const id = b.dataset.u, u = S.users[id], q = S.uprof[id]; if (!u || !q || !isAdmin()) return;
        if (a === 'uqok') { if (findAccounts(q.phone).some(x => x.u !== id)) return toast('الرقم الجديد عليه حساب تاني'); }
        REPO.accounts.decideProfile(id, a === 'uqok', PROF, curDay()); save(); render(); SYNC.run(false); return toast(a === 'uqok' ? 'اتغيرت البيانات' : 'اترفض الطلب'); }
      case 'ureqdel': { const id = b.dataset.u; if (!isAdmin() || !REPO.accounts.dropResetRequest(id)) return; save(); return render(); }
      case 'sk': V.sk = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); return;
      case 'ssave': return saveSample();
      case 'xlsx': return doExport();
      case 'avocet': return canPlan() ? doAvocet() : null;
      case 'pmail': return canPlan() ? go('pmail', { pmd: ($('#pmd') && $('#pmd').value) || pmDay() }) : null;
      case 'pmback': return go('export', { pmd: V.pmd });
      case 'pmsend': return canPlan() ? pmSend() : null;
      case 'pmfmt': S.ui.pmf = b.dataset.v === 'old' ? 'old' : 'new'; save(); return render();
      case 'pmzip': return canPlan() ? pmZip() : null;
      case 'pmgmail': return canPlan() ? pmGmail() : null;
      case 'pmcopy': return canPlan() ? pmCopy() : null;
      case 'pmsubj': return canPlan() ? pmSubj() : null;
      case 'irot': IR = null; return irotBox();
      case 'irpick': { if (!IR) return; IR.op = $('#irop') && $('#irop').checked ? 'a' : 'b'; IR.on = $('#iron') && $('#iron').checked ? 1 : 0; IR.open = IR.op; for (const el of document.querySelectorAll('[data-iroil]')) IR.oil[el.dataset.iroil] = el.value; return irotPick(b.dataset.k); }
      case 'irpickok': { if (!IR || !WP) return; const k = b.dataset.k === 'b' ? 'b' : 'a', o = k === 'a' ? 'b' : 'a'; IR[k] = WP.sel.filter(id => id && id !== '__first'); IR[o] = IR[o].filter(id => !IR[k].includes(id)); return irotBox(); }
      case 'irback': return irotBox();
      case 'irok': return canPlan() && IR ? irotOk() : null;
      case 'wfx': return wfxBox();
      case 'mtk': return mtkBox();
      case 'mtkok': return canPlan() ? mtkOk() : null;
      case 'wfxok': return canPlan() ? wfxOk() : null;
      case 'repread': return canPlan() ? doRepRead() : null;
      case 'backup': return backup();
      case 'aarea': V.a = b.dataset.a; V.q = ''; return render();
      case 'accall': { S.ui.acc = {}; if (b.dataset.v === '1') for (const el of document.querySelectorAll('details.acc')) S.ui.acc[el.dataset.acc] = 1; save(); return render(); }
      case 'cfgsave': { if (!canWells()) return;
        const h = parseInt(L.normNum($('#ch').value), 10), dm = parseFloat(L.normNum($('#cd').value)), g = parseFloat(L.normNum($('#cg').value));
        if (!(h >= 0 && h <= 23)) return toast('الساعة من 0 لـ 23'); if (!(dm > 0 && dm < 100) || !(g > 0 && g < 100)) return toast('راجع النسب');
        const cm = {}; for (const el of document.querySelectorAll('[data-cmin]')) { const v = parseFloat(L.normNum(el.value)); if (!(v >= 0 && v < 100)) return toast('نسب الكيميكال من 0 لـ 99'); cm[el.dataset.cmin] = v; }
        REPO.config.saveSettings([['prodDayStart', h], ['dieselMin', dm], ['gasDiffPct', g]], cm, curDay);   // (curDay itself: the first setting can move the day)
        save(); return toast('اتحفظ');
      }
    }
  });
  /* Arabic digits: the phone's keyboard writes a word in steps (a "composition"); changing the box while it writes makes it
     write again (٤٥ became 4545). So the box's text is changed only after the keyboard is done; the value kept is already
     in English digits. */
  let COMPOSING = false;
  const latinDigits = v => String(v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  document.addEventListener('compositionstart', () => { COMPOSING = true; }, true);
  document.addEventListener('compositionend', e => { COMPOSING = false; const t = e.target; if (t && typeof t.value === 'string') t.dispatchEvent(new Event('input', { bubbles: true })); }, true);
  const NUMBOX = t => !!(t.dataset && (t.dataset.f || t.dataset.ftk || t.dataset.chw || t.dataset.pt || t.dataset.tk)) || !!(t.closest && t.closest('.tin'));
  document.addEventListener('input', e => {
    const t = e.target, comp = COMPOSING || e.isComposing;
    const setV = n => { if (comp || n === t.value) return; let p = null; try { p = t.selectionStart; } catch (x) { } t.value = n; try { if (p != null) t.setSelectionRange(Math.min(p, n.length), Math.min(p, n.length)); } catch (x) { } };
    if (!comp && typeof t.value === 'string' && t.type !== 'file' && !NUMBOX(t) && /[٠-٩۰-۹]/.test(t.value)) setV(latinDigits(t.value));   // names, search, notes: English digits
    if (t.dataset.f && FM) { const n = L.normNum(t.value); setV(n); FM.v[t.dataset.f] = n; if (['DS', 'DIFF', 'GINJ', 'INJ'].includes(t.dataset.f)) refreshCalc(); return; }
    if (t.dataset.ftk && FM) { const n = L.normNum(t.value); setV(n); const x = L.toNum(n); t.classList.toggle('bad', n !== '' && (x == null || x < 0 || x > 100)); t.classList.toggle('low', x != null && x <= 100 && x < S.cfg.dieselMin); return; }
    if (t.dataset.chw && t.dataset.chp) { const n = L.normNum(t.value); setV(n); const x = L.toNum(n), part = t.dataset.chp; t.classList.toggle('bad', n.trim() !== '' && chemBad(part, x)); if (part === 'v') t.classList.toggle('low', x != null && x >= 0 && x <= 100 && x < L.chemMin(S.cfg, t.dataset.chc)); return; }
    if (t.closest && t.closest('.tin[data-chp]')) { const n = L.normNum(t.value); setV(n); t.classList.remove('bad'); return; }
    if (t.id === 'ppq' && PP) { PP.q = t.value; ppRefresh(true); return; }
    if (t.id === 'wpq' && WP) { WP.q = t.value; wpRefresh(true); return; }
    if (t.id === 'sq') { V.sq = t.value; V.spt = ''; const r = $('#sres'); if (r) r.innerHTML = sampleResults(V.v === 'area' ? V.a : null); return; }
    if (t.id === 'fn' && FM) { FM.n = t.value; return; }
    if (t.dataset.pt || t.dataset.tk) { const n = L.normNum(t.value); setV(n); if (t.dataset.tk) { const x = L.toNum(n); t.classList.toggle('bad', n !== '' && (x == null || x < 0 || x > 100)); t.classList.toggle('low', x != null && x <= 100 && x < S.cfg.dieselMin); } return; }
    if (t.id === 'hq') { V.hq = t.value; const box = $('#hlist'); if (box && V.v === 'home') box.innerHTML = homeBody(viewDay()); return; }
    if (t.id === 'q') { V.q = t.value; if (V.q) V.tf = null; const box = $('#wlist'), a = V.v === 'area' && areaOf(V.a); if (box && a) box.innerHTML = areaWellsList(a, viewDay()); return; }
    if (t.id === 'aq' || t.id === 'uq') { V.q = t.value; return drawUnder(t); }
    if (t.id === 'lu') { V.lu = t.value; return; }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (typeof t.value === 'string' && t.type !== 'file' && /[٠-٩۰-۹٫،]/.test(t.value)) { const n = NUMBOX(t) ? L.normNum(t.value) : latinDigits(t.value); if (n !== t.value) t.value = n; }
    if (t.dataset.pt) { const x = L.toNum(t.value); if (t.value !== '' && x == null) { toast('اكتب رقم'); return; } setPoint(t.dataset.pt, t.dataset.h, t.value, viewDay()); pressCounts(); return toast('اتحفظ'); }
    if (t.dataset.tk) { const x = L.toNum(t.value); if (t.value !== '' && (x == null || x < 0 || x > 100)) { t.classList.add('bad'); return toast('نسبة الديزل لازم تبقى من 0 لـ 100'); } t.classList.remove('bad'); if (!setTank(t.dataset.tk, t.value, viewDay())) return; save(); return toast(x != null && x < S.cfg.dieselMin ? `اتحفظ. الديزل تحت ${S.cfg.dieselMin}%` : 'اتحفظ'); }
    if (t.dataset.chw && t.dataset.chp) return saveChemInput(t);
    if (t.dataset.chw && t.dataset.chr) {
      if (!canWells()) return; const w = WBY[t.dataset.chw], c = t.dataset.chr, v = L.normNum(t.value).trim(), x = L.toNum(v); if (!w) return;
      if (v !== '' && (x == null || x < 0 || x > 100000)) { t.classList.add('bad'); return toast('معدل الاستهلاك رقم (لتر في اليوم)'); }
      t.classList.remove('bad'); const cr = Object.assign({}, w.cr || {}); if (v === '') delete cr[c]; else cr[c] = x;
      setEdit(w.id, 'cr', cr); if (FM && FM.w.id === w.id) { FM.w = WBY[w.id]; savedTick(); } else toast('اتحفظ'); return;
    }
    { const tin = t.closest && t.closest('.tin[data-chp]'); if (tin) return saveChemTime(tin); }
    // the well screen: each box is saved when it is left
    if (t.dataset.devk) {
      if (!canWells()) return; const k = t.dataset.devk, f = t.dataset.devp, raw = L.normNum(t.value).trim(), x = raw === '' ? null : L.toNum(raw);
      if (raw !== '' && (x == null || x < 0 || (f === 'p' && x > 1000))) { t.classList.add('bad'); return toast(f === 'p' ? 'النسبة رقم من 1 لـ 1000' : 'الفرق رقم موجب'); }
      t.classList.remove('bad'); if (raw !== t.value) t.value = raw;
      const cur = L.devLim(S.cfg, k), nx = { p: cur.p > 0 ? cur.p : null, a: cur.a > 0 ? cur.a : null }; nx[f] = x > 0 ? x : null;
      if (nx.p === (cur.p > 0 ? cur.p : null) && nx.a === (cur.a > 0 ? cur.a : null)) return;
      REPO.config.setDevLimit(k, nx, fname(k), limTxt(cur), limTxt(nx), curDay()); save();
      return toast(`${fname(k)}: ${nx.p || nx.a ? 'يسأل لو ' + limTxt(nx) : 'مش هيسأل (غير الصفر الزيادة)'}`);
    }
    if (FM && formEl.contains(t)) {
      if (t.dataset.f || t.id === 'fn') return commitReading();
      if (t.dataset.ftk) { if (formRo()) return; const v = L.normNum(t.value).trim(), x = L.toNum(v); if (v !== '' && (x == null || x < 0 || x > 100)) { t.classList.add('bad'); return toast('نسبة الديزل لازم تبقى من 0 لـ 100'); }
        t.classList.remove('bad'); if (setTank(t.dataset.ftk, v, viewDay(), FM.why, FM)) { save(); savedTick(); if (x != null && x < S.cfg.dieselMin) toast(`الديزل تحت ${S.cfg.dieselMin}%`); } return; }
    }
    if (t.id === 'vday') { if (!canWells()) return; VDAY = t.value && t.value !== curDay() ? t.value : null; return render(); }
    if (t.dataset.vis) { if (!canWells()) return; return setEdit(t.dataset.vis, 'hid', t.checked ? 0 : 1); }
    if (t.dataset.type) { if (!canWells()) return; setEdit(t.dataset.type, 't', t.value); return toast('اتغير النوع'); }
    if (t.id === 'rpf') return repRead(t.files);
    if (t.id === 'pmd') { V.pmd = t.value || V.pmd; const p = $('#pms'); if (p) p.innerHTML = pmStatus(pmDay()); return; }
    if (t.id === 'rpday') { if (RP) { RP.day = t.value || RP.day; RP.hs = {}; repPlanNow(); render(); } return; }
    if (t.dataset.rphn) { if (!RP || !RP.plan || !canWells()) return; const v = L.normNum(t.value).trim(), x = L.toNum(v); RP.hs = RP.hs || {};
      if (v === '') { RP.hs[t.dataset.rphn] = 'own'; t.classList.remove('bad'); return; }
      if (x == null || x < 0 || x > 24) { t.classList.add('bad'); RP.hs[t.dataset.rphn] = 'own'; return toast('الساعات من 0 لـ 24'); }
      if (x !== Math.round(x)) { t.classList.add('bad'); RP.hs[t.dataset.rphn] = 'own'; return toast('من غير كسور: ساعات كاملة'); }
      t.classList.remove('bad'); RP.hs[t.dataset.rphn] = x; RP.rec = repRecord(RP.plan, RP.files); return; }
    if (t.id === 'avd') { V.avd = t.value || null; const s = $('#avs'); if (s) s.innerHTML = avStatus(avDay()); return; }
    if (t.dataset.task) { const aid = t.dataset.a || V.a; if (!REPO.plan.taskDone(viewDay(), aid, t.dataset.task, t.checked, areaOf(aid).n)) return; save(); return render(); }
    if (t.id === 'jk') { const w = $('#jkw'); if (w) { w.hidden = t.value !== '__o'; if (!w.hidden) $('#jko').focus(); } return; }
    if (t.dataset.role) { const u = S.users[t.dataset.role]; if (!u || !isAdmin() || u.u === ADM() || !ROLES.some(r => r[0] === t.value)) return; REPO.accounts.setRole(u, t.value, roleName(u), (ROLES.find(r => r[0] === t.value) || ROLES[0])[1], curDay()); save(); SYNC.run(false); return toast('اتغيرت الوظيفة'); }
  });
  // map gestures: one finger moves the map, two fingers zoom and turn it
  const PTRS = new Map(); let GST = null, RAF = 0, NOCLICK = false;
  const mapEl = () => $('#map svg.map');
  function svgPt(e) { const m = mapEl(); if (!m) return null; const r = m.getBoundingClientRect(); return [(e.clientX - r.left) * 1000 / r.width, (e.clientY - r.top) * 1000 / r.height]; }
  function gesture() {
    const pts = [...PTRS.values()];
    if (pts.length === 1) GST = { kind: 'pan', p0: pts[0], anchor: mapInv(pts[0][0], pts[0][1]), moved: GST ? GST.moved : false };
    else if (pts.length >= 2) { const [a, b] = pts, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; GST = { kind: 'pinch', d0: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, a0: Math.atan2(b[1] - a[1], b[0] - a[0]), z0: MAPV.z, r0: MAPV.rot || 0, anchor: mapInv(mid[0], mid[1]), moved: true }; }
  }
  function redraw() { if (RAF) return; RAF = requestAnimationFrame(() => { RAF = 0; drawMapOnly(true); }); }
  document.addEventListener('pointerdown', e => { if (!MAPV || !e.target.closest('svg.map')) return; const p = svgPt(e); if (!p) return; PTRS.set(e.pointerId, p); gesture(); });
  document.addEventListener('pointermove', e => {
    if (!GST || !PTRS.has(e.pointerId) || !MAPV) return; const p = svgPt(e); if (!p) return; PTRS.set(e.pointerId, p); const pts = [...PTRS.values()];
    if (GST.kind === 'pan' && pts.length === 1) { if (!GST.moved && Math.hypot(p[0] - GST.p0[0], p[1] - GST.p0[1]) < 14) return; GST.moved = true; keepAnchor(GST.anchor, p); }
    else if (GST.kind === 'pinch' && pts.length >= 2) {
      const [a, b] = pts, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dd = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      MAPV.z = Math.max(0.5, Math.min(40, GST.z0 * dd / GST.d0)); MAPV.rot = ((GST.r0 + (ang - GST.a0) * 180 / Math.PI) % 360 + 360) % 360; keepAnchor(GST.anchor, mid);
    } else return;
    e.preventDefault(); redraw();
  }, { passive: false });
  function pointerEnd(e) {
    if (!PTRS.has(e.pointerId)) return; PTRS.delete(e.pointerId);
    if (PTRS.size) { gesture(); return; }
    const moved = GST && GST.moved; GST = null;
    if (moved) { NOCLICK = true; setTimeout(() => NOCLICK = false, 80); const i = $('#mapinfo'), a = areaOf(V.a); if (i && a) i.innerHTML = mapInfo(a, viewDay()); }
  }
  document.addEventListener('pointerup', pointerEnd); document.addEventListener('pointercancel', pointerEnd);
  document.addEventListener('click', e => { if (NOCLICK && e.target.closest('svg.map')) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('wheel', e => { if (!MAPV || !e.target.closest('svg.map')) return; e.preventDefault(); const p = svgPt(e), an = mapInv(p[0], p[1]); MAPV.z = Math.max(0.5, Math.min(40, MAPV.z * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); keepAnchor(an, p); redraw(); }, { passive: false });
  // the manifold drawing: one finger moves it (past its edge the page moves), two fingers zoom it in and out around them
  const MFP = new Map(); let MFG = null, MFNOCLICK = false;
  const mfZ = () => S.ui.mfz || (window.innerWidth < 700 ? 2.4 : 1);
  function mfGest() {
    const w = $('#mfw'), inn = w && w.querySelector('.mfin'), pts = [...MFP.values()];
    if (!w || !inn || !pts.length) return (MFG = null);
    const z = MFG ? MFG.z : mfZ(), moved = MFG ? MFG.moved : false, r = w.getBoundingClientRect();
    if (pts.length === 1) MFG = { w, inn, z, moved, last: pts[0], start: pts[0] };
    else { const [a, b] = pts, mx = (a[0] + b[0]) / 2 - r.left, my = (a[1] + b[1]) / 2 - r.top;
      MFG = { w, inn, z, z0: z, moved: true, pinch: true, d0: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, fx: (w.scrollLeft + mx) / inn.offsetWidth, fy: (w.scrollTop + my) / inn.offsetHeight }; }
  }
  document.addEventListener('pointerdown', e => { if (!e.target.closest || !e.target.closest('#mfw')) return; MFP.set(e.pointerId, [e.clientX, e.clientY]); mfGest(); });
  document.addEventListener('pointermove', e => {
    if (!MFG || !MFP.has(e.pointerId)) return; MFP.set(e.pointerId, [e.clientX, e.clientY]); const pts = [...MFP.values()], w = MFG.w, inn = MFG.inn;
    if (MFG.pinch && pts.length >= 2) {
      const [a, b] = pts, r = w.getBoundingClientRect(), mx = (a[0] + b[0]) / 2 - r.left, my = (a[1] + b[1]) / 2 - r.top;
      MFG.z = Math.max(1, Math.min(8, MFG.z0 * Math.hypot(b[0] - a[0], b[1] - a[1]) / MFG.d0)); inn.style.width = (MFG.z * 100).toFixed(1) + '%';
      w.scrollLeft = MFG.fx * inn.offsetWidth - mx; w.scrollTop = MFG.fy * inn.offsetHeight - my;
    } else if (!MFG.pinch && pts.length === 1) {
      const p = pts[0]; if (!MFG.moved && Math.hypot(p[0] - MFG.start[0], p[1] - MFG.start[1]) < 8) return; MFG.moved = true;
      const dx = p[0] - MFG.last[0], dy = p[1] - MFG.last[1]; MFG.last = p;
      w.scrollLeft -= dx; const y0 = w.scrollTop; w.scrollTop -= dy; const rest = dy - (y0 - w.scrollTop); if (Math.abs(rest) >= 1) window.scrollBy(0, -rest);
    } else return;
    e.preventDefault();
  }, { passive: false });
  function mfEnd(e) {
    if (!MFP.has(e.pointerId)) return; MFP.delete(e.pointerId);
    if (MFP.size) return mfGest();
    const g = MFG; MFG = null; if (!g) return;
    if (Math.abs(g.z - mfZ()) > 0.01) { S.ui.mfz = Math.round(g.z * 100) / 100; save(); }
    if (g.moved) { MFNOCLICK = true; setTimeout(() => MFNOCLICK = false, 120); }
  }
  document.addEventListener('toggle', e => { if (e.target && e.target.id === 'devd') DEVO = e.target.open;
    const k = e.target && e.target.dataset && e.target.dataset.acc; if (k) { S.ui.acc = S.ui.acc || {}; if (e.target.open) S.ui.acc[k] = 1; else delete S.ui.acc[k]; save(); } }, true);   // the admin page's boxes stay as he left them
  document.addEventListener('pointerup', mfEnd); document.addEventListener('pointercancel', mfEnd);
  document.addEventListener('click', e => { if (MFNOCLICK && e.target.closest && e.target.closest('#mfw')) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const id = e.target.id; if (id === 'lp') doLogin(); else if (id === 'ac') doActivate(); else if (id === 'fk2') forgot2(); else if (id === 'fu') forgot1(); });
  // a tap or a key press: the person is using the app, so the quiet poll goes back to every minute (it asks nothing by itself: SYNC.touch)
  document.addEventListener('pointerdown', () => SYNC.touch(), { capture: true, passive: true });
  document.addEventListener('keydown', () => SYNC.touch(), { capture: true, passive: true });
  window.addEventListener('popstate', () => { if (FM) { closeForm(); if (FM) history.pushState({ f: 1 }, ''); } });   // «متأكد؟» kept the page open
  // Android back button
  if (Cap && Cap.App) Cap.App.addListener('backButton', () => { if (!modalEl.hidden) return closeModal(); if (FM) return closeForm();
    if (!me()) { if (V.auth) { V = { v: 'home', lu: V.lu }; return render(); } return Cap.App.exitApp(); }
    if (V.v === 'downs' && V.da) return go('area', { a: V.da, tab: 'dt' });
    if (V.v === 'rigi') return go('rig');
    if (V.v === 'pmail') return go('export', { pmd: V.pmd });
    if (V.v === 'settings' && V.st) return go('settings');
    if (V.v === 'avw') return go('export');
    if (window.ADMX && ADMX.has(V.v)) return go('admin');
    if (V.v !== 'home' && !isPending(me())) return go(['admin', 'audit', 'users', 'rep'].includes(V.v) ? 'settings' : ['staff', 'downs', 'rig'].includes(V.v) ? 'follow' : 'home'); Cap.App.exitApp(); });
  // a new production day starts while the app is open
  setInterval(() => { if (!FM && modalEl.hidden && me() && !VDAY && V.v !== 'pmail' && document.activeElement === document.body) render(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { flushForm(); bgStash(); saveNow(); } });

  // ---------------- notifications like WhatsApp's (Android, Firebase) ----------------
  // the build has Firebase (CONFIG.push): ask once for the permission, give the sheet this phone's token; the sheet sends the
  // notifications (a stopped well, an area's maintenance…). A notification tapped opens where it is about.
  function PN() { if (!(window.CONFIG && CONFIG.push) || CONFIG.web) return null; const C0 = window.Capacitor; return C0 && C0.Plugins && C0.Plugins.PushNotifications || null; }
  let PNON = false;
  async function pushInit() {
    if (!me() || isPending(me())) return;
    const P = PN(); if (!P) return setTimeout(() => bgAsk(false), 1500);
    if (PNON || !S.sync) return setTimeout(() => bgAsk(false), 1500); PNON = true;
    try {
      await P.createChannel({ id: 'hudhud', name: 'هدهد', description: 'الآبار الواقفة والصيانات والمهام', importance: 5, visibility: 1, vibration: true, lights: true });
      await P.addListener('registration', t => { if (t && t.value && S.sync.push !== t.value) { S.sync.push = t.value; save(); SYNC.schedule(800); } });
      await P.addListener('registrationError', e => logErr('push: ' + JSON.stringify(e)));
      await P.addListener('pushNotificationReceived', n => { toast([n.title, n.body].filter(Boolean).join(': ')); try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) { } SYNC.run(false); });
      await P.addListener('pushNotificationActionPerformed', a => pushGo((a && a.notification && a.notification.data) || {}));
      let st = await P.checkPermissions(); if (st.receive === 'prompt' || st.receive === 'prompt-with-rationale') st = await P.requestPermissions();
      if (st.receive === 'granted') await P.register(); else S.ui.pushNo = 1;
    } catch (e) { logErr('push: ' + (e && e.message || e)); }
    setTimeout(() => bgAsk(false), 1500);
  }
  function pushGo(d) {
    if (!me() || FM) return; closeModal(); SYNC.run(false);
    if (d.go === 'downs' && canPlan()) return go('downs');
    if (d.go === 'mfd' && mfOf(d.m) && canPlan()) return go('mfd', { m: d.m, a: mfOf(d.m).a });
    if (d.go === 'users' && isAdmin()) return go('users');
    if (d.go === 'area' && areaOf(d.a)) { V = { v: 'area', a: d.a, tab: 'dt' }; render(); return window.scrollTo(0, 0); }
    go('home');
    if (d.go === 'update') Promise.resolve(SYNC.run(false)).catch(() => { }).then(() => { if (updOn()) { render(); updNow(false); } });   // the update's notification: the download starts
  }

  // ---------------- sending in the background (Android) ----------------
  // the app goes to the background with changes still waiting: the phone keeps them and sends them by itself
  // as soon as it has a network, also if the app is closed. When the app is back, it takes over again.
  function BG() {
    if (window.CONFIG && CONFIG.web) return null; const C0 = window.Capacitor; if (!C0) return null;
    if (C0.Plugins && C0.Plugins.BgSync) return C0.Plugins.BgSync;
    try { if (C0.isPluginAvailable && C0.isPluginAvailable('BgSync') && C0.registerPlugin) return BG.p || (BG.p = C0.registerPlugin('BgSync')); } catch (e) { }
    return null;
  }
  const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
  async function bgStash() {
    const B = BG(); if (!B || !window.SYNC || !S.sync || !me()) return;
    const ob = SYNC.outbox(1000);   // at most 1000 changes and about 2 MB (SYNC.reqBytes): ob.keys is what is in the box, the rest stays queued for the app's next round
    if (!ob) { if (S.sync.bg) { S.sync.bg = null; within(B.take(), 3000).catch(() => { }); } return; }
    const id = uid(); S.sync.bg = { id, keys: ob.keys, t: Date.now() };
    try { await within(B.stash({ id, url: ob.url, body: ob.body }), 5000); } catch (e) { S.sync.bg = null; logErr('bg stash: ' + (e && e.message || e)); }
    saveNow();
  }
  let BGT = null;
  function bgTake() {
    const B = BG(); if (!B || !S.sync || !S.sync.bg) return Promise.resolve();
    return BGT || (BGT = (async () => {
      const bg = S.sync.bg;
      try { const r = await within(B.take(), 4000); if (bg && r && Array.isArray(r.sent) && r.sent.includes(bg.id)) SYNC.sentBy(bg.keys); } catch (e) { }
      S.sync.bg = null; save();
    })().finally(() => { BGT = null; }));
  }

  // ---------------- the phone must let Hudhud work when it is closed (Android) ----------------
  // many phones stop an app that is closed: no notifications and no sending until it is opened again. Until it is set, once a day
  // the app asks for it: notifications on, the battery not optimized (the phone's own question) and, on the phones that have it, autostart.
  const AUTO_MK = /xiaomi|redmi|poco|oppo|realme|oneplus|vivo|iqoo|huawei|honor|infinix|tecno|itel|transsion|asus|letv|meizu/;
  const PUSHB = () => !!(window.CONFIG && CONFIG.push);
  let BGST = null, BGASK = false, BGPOLL = null, BGBUSY = null;
  const needAuto = st => !!st && AUTO_MK.test((st.maker || '') + ' ' + (st.brand || ''));
  const bgAllOk = st => !!st && !!st.battery && (!PUSHB() || !!st.notif) && (!needAuto(st) || !!S.ui.autoOk);
  function bgPower() {
    const B = BG(); if (!B) return Promise.resolve(null);
    return BGBUSY || (BGBUSY = within(B.power(), 3000).then(r => (BGST = r && typeof r.battery === 'boolean' ? r : null), () => (BGST = null)).finally(() => { BGBUSY = null; }));
  }
  async function bgAsk(force) {
    if (!force && (BGASK || !me() || isPending(me()))) return; if (!force) BGASK = true;
    const st = await bgPower(); if (!st) return;
    if (!force && (bgAllOk(st) || (S.ui.bgAskT && Date.now() - S.ui.bgAskT < 20 * 3600e3) || !modalEl.hidden || FM)) return;
    if (!force) { S.ui.bgAskT = Date.now(); save(); }
    bgModal();
  }
  function bgModal() {
    const st = BGST; if (!st) return;
    const auto = needAuto(st), ok = bgAllOk(st); let n = 0;
    const row = (t, done, act, btn, how) => `<div class="bgrow${done ? ' ok' : ''}"><span class="bgn">${++n}</span><div class="bgt"><b>${t}</b>${done ? '' : `<small>${how}</small>`}</div>${done ? '<span class="bgok">✓ تمام</span>' : `<button class="btn sm pen" data-act="${act}">${btn}</button>`}</div>`;
    let h = `<h3 style="margin:0 0 6px">${ok ? 'الموبايل جاهز ✓' : 'عشان الإشعارات توصل والبرنامج يبعت وهو مقفول'}</h3><p class="mute" style="margin:0 0 6px">${ok ? 'هدهد هيبعت الداتا ويوصّلك الإشعارات حتى وهو مقفول.' : 'الموبايل بيقفل البرامج اللي في الخلفية عشان يوفّر البطارية. اعمل الخطوات دي مرة واحدة بس:'}</p>`;
    if (PUSHB()) h += row('الإشعارات', !!st.notif, 'bgnotif', 'افتح', 'شغّل الإشعارات لهدهد وارجع هنا');
    h += row('البطارية', !!st.battery, 'bgbat', 'اسمح', 'هيطلع سؤال من الموبايل: دوس «سماح»');
    if (auto) h += row('التشغيل التلقائي', !!S.ui.autoOk, 'bgauto', 'افتح', 'فعّل «هدهد» في الصفحة اللي هتفتح، وارجع دوس «فعّلته»') + (S.ui.autoOk ? '' : '<div class="btns" style="margin-top:8px"><button class="btn sm" data-act="bgautook">فعّلته ✓</button></div>');
    h += `<div class="btns" style="margin-top:14px"><button class="btn${ok ? ' pen' : ''}" data-act="bgclose">${ok ? 'تمام' : 'بعدين'}</button></div>`;
    modal(h); bgPoll();
  }
  // back from the phone's settings: the steps tick themselves
  function bgPoll() {
    clearInterval(BGPOLL); let n = 0;
    BGPOLL = setInterval(async () => {
      if (modalEl.hidden || !modalEl.querySelector('.bgrow') || ++n > 120) return clearInterval(BGPOLL);
      const a = JSON.stringify(BGST), st = await bgPower();
      if (st && JSON.stringify(st) !== a && !modalEl.hidden && modalEl.querySelector('.bgrow')) bgModal();
    }, 1500);
  }
  function bgCard() {
    if (!BG()) return '';
    if (!BGST) { bgPower().then(st => { if (st && V.v === 'settings') render(); }); return ''; }
    const ok = bgAllOk(BGST);
    return `<div class="card"><h3 style="margin:0 0 6px">الإشعارات والإرسال وهو مقفول</h3><p class="mute" style="margin:0 0 10px">${ok ? '✓ الموبايل سايب هدهد يبعت الداتا ويوصّل الإشعارات وهو مقفول.' : 'لسه فيه خطوة عشان الإشعارات توصل والبرنامج يبعت وهو مقفول.'}</p><button class="btn${ok ? '' : ' pen'}" data-act="bgset">ظبط الموبايل</button></div>`;
  }

  // ---------------- the app's update (Android) ----------------
  // the admin presses «ابعت التحديث» (the newest version on GitHub; on Supabase, in the project's Storage): every phone with an older version gets a
  // notification and «حدّث». The phone takes the APK from the backend (with its card; on Supabase through a short-lived link) and opens Android's
  // installer; the person taps «تثبيت».
  const newerV = RULES.newerV;
  const UPD = { st: '', wait: 0 };
  const updOn = () => !!(BG() && S.upd && newerV(S.upd.v, VERSION));
  function updBanner() {
    if (!updOn()) return '';
    if (UPD.st) return `<div class="banner info wide">بينزّل نسخة <bdi dir="ltr">${esc(S.upd.v)}</bdi>… سيبه يكمّل</div>`;
    return `<button class="banner info wide" data-act="updnow">فيه نسخة جديدة <bdi dir="ltr">${esc(S.upd.v)}</bdi>. دوس هنا عشان تحدّث ←</button>`;
  }
  const UPD_ERR = { login: 'أكّد الباسورد الأول وبعدين حدّث', stopped: 'الموبايل ده متوقف من الأدمن', locked: 'حسابك مقفول، كلّم الأدمن', nokey: 'الأدمن لسه محطش مفتاح GitHub في الشيت',
    noapk: 'آخر نسخة على GitHub ملهاش ملف APK', key: 'مفتاح GitHub اللي في الشيت خلص أو اتلغى. كلّم الأدمن', 'bad apk': 'الملف اللي نزل مش سليم. جرّب تاني', 'bad link': 'لينك التحميل مش سليم. كلّم الأدمن', adm: 'للأدمن بس' };
  // the same errors on a Supabase app: its backend has no GitHub key (it can still say nokey when no release is set up in Storage, or fail to make the link)
  const UPD_ERR_SB = { nokey: 'لسه مفيش نسخة جديدة متجهزة على السيرفر. كلّم الأدمن', noapk: 'آخر نسخة على السيرفر ملهاش ملف APK', key: 'السيرفر مش قادر يجيب آخر نسخة دلوقتي. جرّب بعد شوية', 'gh redirect': 'السيرفر مقدرش يجهّز لينك التحميل. جرّب بعد شوية' };
  const updErr = e => (SB() && UPD_ERR_SB[e]) || UPD_ERR[e];
  async function updNow(auto) {
    const B = BG(); if (!updOn() || UPD.st) return;
    if (typeof B.update !== 'function') return toast('النسخة دي متقدرش تحدّث نفسها. خد الملف من الأدمن');
    const q = SYNC.cardReq('apk', { v: S.upd.v }); if (!q) return toast(UPD_ERR.login);
    UPD.st = 'dl'; if (V.v === 'home' && !FM) render(); toast('بينزّل التحديث…');
    let r = null, err = '';
    try {
      // v0.6.54: the Supabase app (and an address that is not the sheet's) keeps the strict path: the plugin's BgSync.download asks the backend and checks the link;
      // the lenient BgSync.fetch below takes any link it is given, so only an address that is a sheet may get one
      if (SB() || SYNC.urlKind(q.url) !== 'sheet') r = await within(B.update({ url: q.url, body: q.body, v: S.upd.v }), 300000);
      else {
        // v0.6.53: the sheet gives GitHub's signed link and the phone downloads the file itself; a sheet not updated yet: the old way
        let j = null; try { j = await SYNC.cardOp('apk', { v: S.upd.v, direct: 1 }); } catch (e) { err = 'net'; }
        if (!err && j && j.ok && j.url) r = await within(B.update({ get: j.url, size: j.size || 0, v: S.upd.v }), 300000);
        else if (!err && j && j.err && UPD_ERR[j.err]) err = j.err;
        else if (!err) r = await within(B.update({ url: q.url, body: q.body, v: S.upd.v }), 300000);
      }
    } catch (e) { err = String((e && e.message) || e); }
    UPD.st = ''; if (V.v === 'home' && !FM) render();
    if (err) { logErr('update: ' + err); if (/^bad apk/.test(err)) { const d = err.slice(8).trim(); return toast(UPD_ERR['bad apk'] + (d ? ` (${d})` : '')); } if (err === 'link') return toast('رابط التحميل خلص. جرّب تاني'); return toast(updErr(err) || (/timeout|net|http|unable|failed|socket|connect/i.test(err) ? 'النت فصل والتحميل وقف. جرّب تاني' : 'مقدرش يحدّث: ' + err)); }
    if (r && r.need === 'perm') {
      if (auto) return toast('لسه مسمحتش لهدهد يثبّت التحديث. دوس «حدّث» تاني');
      return confirmBox('عشان هدهد يثبّت التحديث لازم تسمحله مرة واحدة بس: هتفتحلك صفحة، فعّل «السماح من المصدر ده» وارجع للبرنامج.', 'افتح الصفحة', () => {
        UPD.wait = 1; within(B.allowInstall(), 4000).catch(() => toast('افتح الإعدادات ← التطبيقات ← هدهد ← تثبيت تطبيقات غير معروفة')); });
    }
    toast(r && r.opened ? 'دوس «تثبيت» عشان تخلّص التحديث' : 'مقدرش يفتح التثبيت. جرّب تاني');
  }
  // back from the page that lets Hudhud install: go on by itself (once)
  document.addEventListener('visibilitychange', () => { if (!document.hidden && UPD.wait) { UPD.wait = 0; setTimeout(() => updNow(true), 700); } });
  // the admin: send the newest version to everybody
  function updCard() {
    if (!isAdmin() || !window.SYNC || !SYNC.url()) return '';
    const u = S.upd;
    return `<div class="card"><h3 style="margin:0 0 6px">تحديث البرنامج</h3><p class="mute" style="margin:0 0 10px">${u ? `آخر تحديث اتبعت: <b dir="ltr">${esc(u.v)}</b> من ${sinceTxt(u.t)}.` : (SB() ? 'بعد ما نسخة جديدة تتحط على السيرفر دوس هنا: كل موبايل عليه نسخة أقدم يجيله إشعار وزرار «حدّث».' : 'بعد ما نسخة جديدة تنزل على GitHub دوس هنا: كل موبايل عليه نسخة أقدم يجيله إشعار وزرار «حدّث».')}</p><button class="btn pen" data-act="updsend">ابعت التحديث للكل</button></div>`;
  }
  let UPDB = false;
  async function updSend() {
    if (UPDB) return; UPDB = true; toast('بيشوف آخر نسخة…');
    let j; try { j = await SYNC.cardOp('ver', {}); } catch (e) { j = { ok: false, err: 'net' }; } finally { UPDB = false; }
    if (!j.ok) return toast(j.err === 'net' ? 'مفيش نت' : SB() ? updErr(j.err) || 'مقدرش يعرف آخر نسخة: ' + j.err : j.err === 'nokey' ? 'حط مفتاح GitHub في الشيت الأول: سيرفاي ← مفتاح GitHub (لتحديث البرنامج)' : j.err === 'key' ? 'مفتاح GitHub خلص أو اتلغى. اعمل واحد جديد وحطه في الشيت' : UPD_ERR[j.err] || 'مقدرش يعرف آخر نسخة: ' + j.err);
    if (!/^\d+\.\d+\.\d+$/.test(String(j.v || ''))) return toast(SB() ? 'آخر نسخة على السيرفر ملهاش رقم. ابنيها تاني' : 'آخر نسخة على GitHub ملهاش رقم. ابنيها تاني');
    const again = S.upd && S.upd.v === j.v;
    confirmBox(again ? `نسخة ${j.v} اتبعتت قبل كده. تبعت الإشعار تاني؟` : `آخر نسخة ${j.v}. هيتبعت إشعار لكل موبايل عليه نسخة أقدم، ويظهرله زرار «حدّث». تبعت؟`, 'ابعت', () => {
      REPO.config.sendUpdate(j.v, me().name); save(); SYNC.run(false);
      toast('اتبعت ✓'); render();
    });
  }

  function syncMeta(k, d) {
    if (d == null || typeof d !== 'object' || Array.isArray(d)) return d;
    const [p, a, b] = k.split('|'), o = Object.assign({}, d), an = id => (areaOf(id) || {}).n || id || '';
    if (p === 'r') { const w = WBY[b] && L.wAt(WBY[b], d); if (w) { o._n = w.n; o._a = an(w.a); o._ty = w.t; if (w.t === 'GL' && w.k > 0) { const q = L.gasValue(w, d.v); if (q != null) o._q = Math.round(q * 1000) / 1000; } } }
    if (p === 'c') { const w = WBY[b]; if (w) { o._n = w.n; o._a = an(w.a); o._ty = w.t; } }
    if (p === 'nw') { o._a = an(d.a); }
    if (p === 'wt') { const w = WBY[a]; if (w) { o._n = w.n; o._a = an(w.a); } }
    if (p === 'd') { const t = TANKS.find(x => x.id === b); if (t) { o._place = t.place; o._code = t.code; o._cap = t.cap; o._a = an(t.a); } }
    if (p === 'p') { const x = SEED.points.find(q => q.id === b); if (x) { o._n = x.n; o._a = an(x.a); } }
    if (p === 'e') { const w = WBY[d.w]; if (w) { o._n = w.n; o._a = an(w.a); } o._av = L.avocet(d.r); }
    if (p === 's') { const w = WBY[d.w]; o._n = w ? w.n : d.pt; o._a = w ? an(w.a) : d.a ? an(d.a) : ''; }
    if (p === 'pm' || p === 'pw' || p === 'pt') o._an = an(b);
    if (p === 'pm') o._txt = MAINT[d.k] + ': ' + (d.w || []).map(id => WBY[id] ? WBY[id].n : id).join('، ') + (d.n ? ' — ' + d.n : '');
    if (p === 'pw') o._txt = (WBY[d.w] ? WBY[d.w].n : d.w) + ' · ' + d.k + (d.n ? ' — ' + d.n : '');
    if (p === 'pt') o._txt = d.x + (d.w && WBY[d.w] ? ' · ' + WBY[d.w].n : '');
    if (p === 'cw') { const w = WBY[a] || SEED.wells.find(x => x.id === a); if (w) o._n = w.n; }
    return o;
  }
  // the engineer changed the meter, the factor, the target or the type of the well that is open on this phone: its page asks for the new fields
  // (not while a box is being written in: the next round does it; what is written stays)
  function formWell() {
    const w = FM && WBY[FM.w.id], f = document.activeElement;
    if (!w || !['t', 'm', 'k', 'tg'].some(k => (w[k] || '') !== (FM.w[k] || '')) || (f && formEl.contains(f) && /INPUT|TEXTAREA|SELECT/.test(f.tagName))) return;
    FM.w = w; renderForm();
  }
  function syncDone(r) {
    if (r.cfgChanged) rebuildWells();
    if (me() && !SYNC.status().err) { shutOnce(); onceNow(); }
    formWell();
    if (r.usersChanged) seedAdmin();
    const quiet = !FM && modalEl.hidden && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
    if (WAITING && me() && !isPending(me())) { WAITING = false; V = { v: 'home' }; render(); setTimeout(pushInit, 1500); toast('اتفعّل حسابك. أهلاً ' + firstName(me().name)); }
    else if (!me() && !app.querySelector('.auth')) { if (FM) { FM = null; formEl.hidden = true; formEl.innerHTML = ''; document.body.classList.remove('lock'); } closeModal(); V = { v: 'home' }; render(); }   // this account was removed on another phone
    else if (r.got && me() && quiet) render();
    if (r.repChanged && canWells()) { const last = Object.values(S.reps || {}).sort((a, b) => b.t - a.t)[0]; if (last && last.t > (S.ui.rpSeen || 0)) { S.ui.rpSeen = last.t; save(); toast(`${last.byn || 'حد'} عمل مقارنة مع تقرير يوم ${last.day}: اتقفل ${last.close.length} بير`); } }
    if (isAdmin()) { const n = nReqs(); if (n > (S.ui.nreq || 0)) toast(n === 1 ? 'فيه طلب جديد في المستخدمين' : `فيه ${n} طلبات في المستخدمين`); if (n !== (S.ui.nreq || 0)) { S.ui.nreq = n; save(); } }
    document.querySelectorAll('[data-sync]').forEach(el => el.innerHTML = syncLine());
    if (isAdmin()) secCheck();   // security first
    if (r.got) checkAlerts();
    if (SEED_NEW) { SEED_NEW = false; toast('بيانات الآبار اتحدثت. اقفل البرنامج وافتحه تاني'); }
    if (window.LIVE && !SYNC.status().err) LIVE.tick();
    if (r.manual) { const st = SYNC.status(); toast(st.err ? 'مقدرتش أبعت: ' + st.err : `اتبعت ${r.sent} واستلمت ${r.got}`); }
  }
  function syncLine() {
    if (!window.SYNC) return '';
    const st = SYNC.status();
    if (!st.linked) return `<span class="sy off">${BKW('مش متربط بالشيت لسه')}</span>`;
    if (st.running) return `<span class="sy run">بيبعت…</span>`;
    if (st.err && st.net) return `<span class="sy off">${esc(st.err)}${st.pending ? ` · ${st.pending} مستني يتبعت لما النت يرجع` : ''}</span>`;
    if (st.err) return `<span class="sy bad">مقدرش يبعت: ${esc(st.err)}${st.pending ? ` · ${st.pending} مستني` : ''}</span>`;
    const ar = /^ar/i.test(navigator.language || 'ar'), last = st.last ? (ar ? 'آخر تحديث ' + hmA(st.last) : 'Last update ' + new Date(st.last).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })) : '';
    return `<span class="sy ok">${[st.pending ? (ar ? `${st.pending} مستني يتبعت` : `${st.pending} waiting to send`) : '', last].filter(Boolean).join(' · ') || (ar ? BKW('متربط بالشيت') : 'Linked')}</span>`;
  }
  // keep the last errors so they can be sent from the settings screen
  const HARMLESS = /cancel(l)?ed|AbortError|ResizeObserver loop|^Script error\.?/i;
  function logErr(m) { try { m = String(m); if (HARMLESS.test(m)) return; S.errs = (S.errs || []).concat([{ t: Date.now(), m: m.slice(0, 400), v: V.v + '/' + (V.tab || '') + '/' + S.ui.mode }]).slice(-30); save(); } catch (e) { } }
  window.addEventListener('error', e => { const m = (e.message || 'error') + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno; if (HARMLESS.test(m)) return; logErr(m); toast('حصلت مشكلة. اتسجلت في الإعدادات.'); });
  window.addEventListener('unhandledrejection', e => { logErr('promise: ' + (e.reason && e.reason.message || e.reason)); });
  // what admx.js (the network, the KML, the tabs) uses of the app. mark = a person's change of a record (a stop goes through the hook of the injectors);
  // put = the app's own write (the injectors' stops: no hook); stampBy / audit = the repository's. BKW = the backend's name in a text (admx.js wraps its one text that names the backend).
  // admx.js writes S.cfg.tabs, D.cv[k] and S.cfg.wfx itself: a known exception to the layers, see docs/migration/ADMX-EXCEPTION.md
  window.APPX = { get S() { return S; }, get V() { return V; }, get WELLS() { return WELLS; }, get WBY() { return WBY; }, SEED, L, esc, ic, top, tabs, modal, closeModal, toast, confirmBox, render, go, save,
    mark: REPO.mark, put: REPO.put, stampBy: REPO.stamp, BKW, uid, audit, curDay, viewDay, editable, canPlan, canWells, isAdmin, areaOf, hmA, durTxt, tchip, arDay, rebuildWells, rAfter, setEdit, me, shareFile, cmpImage, pressCounts, avList, avDirty: () => { AVLIST = null; }, wellAsks,
    version: VERSION, avDay, dayOut, saveFiles, canSave: () => !!(Cap && Cap.Filesystem),   // (handover.js: the file of readings; dayfiles.js: the day's files)
    shareText: (text, title) => { if (Cap && Cap.Share) return Cap.Share.share({ text, dialogTitle: title }).catch(() => { }); if (navigator.share) return navigator.share({ text }).catch(() => { }); copyText(text); } };
  /* the wells the engineer asked to hide and shut (SEED.shut): the seed hides them; the stop is written once, from the admin's own device and after it has heard
     from the server, on the ones with no stop. The stop's id is the well's, so two devices do not write two. */
  function shutOnce() {
    const q = SEED.shut; if (!q || !isAdmin() || S.ui.shutv === q.v) return;
    for (const id of q.w) { const w = WBY[id], k = `sh${q.v}~${id}`; if (w && w.hid && !L.openEvent(S.dt, id) && !S.dt.some(e => e.id === k)) REPO.field.addStop({ id: k, w: id, s: Date.now(), e: null, r: 'SI', o: '', src: 'hid' }, { ref: id, refn: w.n, f: 'داون تايم', a: '', b: 'مخفي ومقفول', day: curDay() }); }
    S.ui.shutv = q.v; save();
  }
  /* what the engineer asked for between two versions (SEED.once): tg: { well: [the injection target as it was, the new one] }, dn: { well: [when it was shut, the cause] }.
     Written once, like a change he makes himself, and only where nobody has changed it since */
  function onceNow() {
    const q = SEED.once; if (!q || !isAdmin() || S.ui.oncev === q.v) return; S.ui.oncev = q.v;
    for (const id in q.tg || {}) if (WBY[id] && (WBY[id].tg || 0) === q.tg[id][0]) setEdit(id, 'tg', q.tg[id][1]);
    for (const id in q.dn || {}) { const [s, r] = q.dn[id], w = WBY[id]; if (w && !S.dt.some(e => e.w === id && (e.e == null || e.e > s))) REPO.field.addStop({ id: `on${q.v}~${id}`, w: id, s, e: null, r, o: '', src: 'tech' }, { ref: id, refn: w.n, f: 'داون تايم', a: '', b: `${r} من ${L.stamp(s)}`, day: curDay() }); }
    save();
  }
  // the quiet update of the screens (live.js): what it may know of the app. idle = no form, no box, nobody writing, nothing on its way
  if (window.LIVE) LIVE.init({ esc, toast, confirm: confirmBox, admin: () => !!me() && isAdmin(), home: () => V.v === 'home', place: () => JSON.stringify(V),
    idle: () => !FM && modalEl.hidden && !UPD.st && !SYNC.status().running && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) });
  (async function init() {
    const st = await loadState(); if (st && st.v === 1) S = Object.assign(fresh(), st, { cfg: Object.assign(fresh().cfg, st.cfg || {}), ui: Object.assign(fresh().ui, st.ui || {}) });
    S.ui.mode = 'type'; // the app opens on the list by type
    if (S.ui.errv !== VERSION) { S.errs = []; S.ui.errv = VERSION; } // a new version starts with an empty error log
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
    if (!S.ui.here) S.ui.here = Object.keys(S.users);
    for (const m of ['ucode', 'ureq', 'uprof', 'reps']) if (!S[m] || typeof S[m] !== 'object') S[m] = {};
    REPO.field.srpFixAll();   // v0.6.37: SPM is the pump speed
    for (const d in S.reps) if (d < L.addDays(curDay(), -60)) delete S.reps[d];
    delete S.admin; seedAdmin();
    SYNC.init({ getS: () => S, save, meta: syncMeta, onDone: syncDone, onGone, seedPart, onSeed, cutDay: () => L.addDays(curDay(), -60), version: VERSION, bgOn: () => !!BG(), before: bgTake, hold: () => WAITING });
    // the web version: the person already logged in on the first screen (the sheet gave this computer its card)
    if (window.CONFIG && CONFIG.web && Array.isArray(CONFIG.syncUsers) && CONFIG.syncUsers.length && !S.me && S.sync.tok === CONFIG.syncTok) { putUsers(CONFIG.syncUsers); S.me = CONFIG.syncUsers[0].u; S.ui.here = [...new Set([...(S.ui.here || []), S.me])]; save(); }
    for (const h of GONE0) if (!(S.gone && S.gone[h]) && !(S.freed && S.freed[h])) { const x = Object.keys(S.users).find(u => L.uhash(u) === h); if (x) { scrubUser(x); save(); } else { REPO.accounts.rememberGone(h); } } // a phone that never had the person only remembers the hash
    // forget "seen" marks of plan items older than a few days
    { const keep = new Set(); for (let i = 0; i < 4; i++) for (const a of SEED.areas) for (const x of planItems(L.addDays(curDay(), -i), a.id)) keep.add(x.it.id);
      for (const m of ['seen', 'alerted']) if (S.ui[m]) for (const id in S.ui[m]) if (!keep.has(id)) delete S.ui[m][id]; }
    rebuildWells(); render(); if (window.LIVE) LIVE.ready(VERSION); setTimeout(checkAlerts, 1500); setTimeout(pushInit, 2500);
    setTimeout(() => { const B = BG(); if (B && !updOn()) try { const p = typeof B.updClean === 'function' && B.updClean(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }, 4000);   // the update is installed: its file goes
    if (me() && (isAdmin() || me().role === 'eng')) publishSeed();
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__installEvt = e; if (V.v === 'home' && !FM) render(); });
  })();
  window.__ws = { get S() { return S; }, get V() { return V; }, get TANKS() { return TANKS; }, get MAPV() { return MAPV; }, get FM() { return FM; }, get WELLS() { return WELLS; }, get SEEDX() { return SEEDX(); }, L, rebuildWells, render, timeInput, readTime, saveNow, isAdmin, isPending, nReqs };
})();
