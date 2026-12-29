/* The network is cut: the readings go from phone to phone in a small file, with no network at all (the tab «النت قاطع» of the settings: everybody has it).
   Everybody: «ابعت ملف القرايات» writes the file and opens the phone's share list (Quick Share, Bluetooth). The engineer and the admin: «استلم ملف قرايات»
   opens the files the technicians sent, says whose they are and what is new in them, and takes them in under each writer's own name and time; the email and the
   Avocet sheet are then made from them as always. When the network is back everything goes to the backend by itself: a record has one key and one time, whichever
   phone brings it, so nothing is there twice and the newest edit stays.
   What a file may hold and the checks: domain/handfile.js. The records in and out: SYNC.offer / SYNC.takeIn. This file is only the screen. */
(function (root) {
  'use strict';
  const X = () => root.APPX, F = () => root.HANDFILE;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MAXFILE = 12e6;
  const NAMES = { r: 'قراية', e: 'وقفة', d: 'ديزل', s: 'عينة', o: 'حاجة تانية' };
  const adminU = () => ((root.SEED || {}).admin || {}).u || '';
  const today = () => X().curDay();

  // ---------------- the file this phone gives ----------------
  function records() {
    const A = X(), from = A.L.addDays(today(), -1), since = A.L.dayWindow(from, A.S.cfg.prodDayStart)[0], o = { plan: A.canPlan(), from, since };
    const recs = root.SYNC.offer(c => F().kindOk(c.k, o.plan) && F().wanted(c, o)), map = F().cleared(A.S.audit);
    for (const r of recs) {   // the boxes emptied on purpose go along (only those that are still empty)
      const cl = F().clearedOf(map, r.k); if (!cl) continue; const v = (r.d && r.d.v) || {}, out = {};
      for (const f in cl) if (f === '*' || (f === 'n' ? !(r.d && r.d.n) : v[f] == null)) out[f] = cl[f];
      if (Object.keys(out).length) r.cl = out;
    }
    return recs;
  }
  function build() {
    const A = X(), u = A.me(), at = Date.now(), recs = records(), names = {}, nw = A.S.cfg.newWells || {};
    for (const r of recs) { const p = r.k.split('|'), id = (r.d && r.d.w) || p[2]; if (id && nw[id]) names[id] = nw[id].n; }
    return { n: recs.length, wait: F().waiting(recs), name: F().fileName(A.S.me, at), text: F().make({ app: A.version, at, day: today(), by: { u: A.S.me, n: u ? u.name : '' }, recs, names }) };
  }
  async function send() {
    const A = X(); if (!A.me()) return;
    const f = build(); if (!f.n) return A.toast('مفيش قرايات من امبارح والنهارده تتبعت لسه');
    const r = await A.shareFile(f.name, new TextEncoder().encode(f.text), 'text/plain'); if (r !== 'ok') return;
    A.S.ui.hand = { t: Date.now(), n: f.n }; A.save(); const el = $('#hlast'); if (el) el.innerHTML = lastTxt();
  }
  const lastTxt = () => { const h = X().S.ui.hand; return h && h.t ? `آخر ملف عملته: ${esc(X().hmA(h.t))}، فيه ${h.n} سجل. لو كتبت حاجة بعده اعمل ملف جديد.` : ''; };

  // ---------------- the files an engineer takes ----------------
  let IN = null;   // [{ name, err } | { name, file, chk, dry, who }]
  function env(from) {
    const A = X(), S = A.S, now = Date.now(), t = today(), SD = root.SEED || {}, tanks = new Set((SD.tanks || []).map(q => q.id)), pts = new Set((SD.points || []).map(q => q.id));
    const gone = u => !!(S.gone && S.gone[A.L.uhash(u)]);
    return { now, today: t, old: A.L.addDays(t, -60), from, well: id => !!A.WBY[id], tank: id => tanks.has(id) || (/^ta-/.test(id) && !!A.WBY[id.slice(3)]), point: id => pts.has(id), area: id => !!A.areaOf(id),
      may: (u, k) => !!u && !gone(u) && !!S.users[u] && root.PERM.canWrite(root.PERM.rankOf(S.users[u], adminU()), k) };
  }
  const who = u => { const A = X(), S = A.S; return F().sender(S.users[u], { gone: !!(S.gone && S.gone[A.L.uhash(u)]), locked: root.RULES.lockActive(S.locks && S.locks[u], Date.now()), admin: adminU() }); };
  const join = () => { const mine = F().cleared(X().S.audit), side = (k, x) => Object.assign({}, x, { cl: x.own ? F().clearedOf(mine, k) : x.cl }, x.own ? { gone: root.REPO.goneIn(k, x.d) } : {}); return (k, a, b, base) => F().meet(k, side(k, a), side(k, b), base); };
  function look(name, text) {
    const r = F().read(text); if (r.err) return { name, err: r.err };
    const w = who(r.file.by.u); if (w === 'gone' || w === 'wait' || w === 'lock') return { name, file: r.file, who: w, err: w };
    const chk = F().check(r.file, env(r.file.by.u));
    return { name, file: r.file, who: w, chk, dry: root.SYNC.takeIn(chk.take, join(), true) };
  }
  const nameOf = f => f.by.n || f.by.u;
  const ERR = { not: 'ده مش ملف قرايات من هدهد. اسم الملف بيبدأ بـ hudhud', new: 'الملف من نسخة أحدث من اللي عندك. حدّث هدهد الأول', bad: 'الملف ناقص أو اتعدّل بعد ما اتعمل، فمش هيدخل منه حاجة. خلّيه يعمل ملف جديد ويبعته تاني',
    big: 'الملف كبير أوي على ملف قرايات', gone: 'صاحب الملف حسابه اتشال من البرنامج، فمش هيدخل منه حاجة. كلّم الأدمن', wait: 'صاحب الملف حسابه لسه متفعّلش، فمش هيدخل منه حاجة. كلّم الأدمن', lock: 'صاحب الملف حسابه مقفول، فمش هيدخل منه حاجة. كلّم الأدمن' };
  const chips = n => Object.keys(NAMES).filter(k => n[k]).map(k => `<span class="chip"><b>${n[k]}</b> ${NAMES[k]}</span>`).join('');
  const few = l => l.length > 8 ? `${l.slice(0, 8).join(', ')} +${l.length - 8}` : l.join(', ');
  const warn = t => `<div class="banner">${t}</div>`;
  // the records of these keys: who wrote them
  function writers(recs) { const m = new Map(); for (const r of recs) { const n = r.d && (r.d.byn || r.d.by); if (n) m.set(n, (m.get(n) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${esc(n)} (${c})`).join('، '); }
  function fileHtml(x) {
    const A = X(); if (x.err) return `<div class="hfile"><h3>${x.file ? 'ملف من ' + esc(nameOf(x.file)) : esc(x.name)}</h3>${warn(ERR[x.err])}</div>`;
    const f = x.file, put = new Set(x.dry.put), nw = x.chk.take.filter(r => put.has(r.k)), last = F().lastDay(f.recs), same = new Date(f.at).toDateString() === new Date().toDateString(), late = nw.filter(r => { const d = F().lastDay([r]); return d && d < A.L.addDays(today(), -1); }).length;
    let h = `<div class="hfile"><h3>ملف من ${esc(nameOf(f))}</h3><p class="mute">اتعمل ${same ? 'النهارده' : esc(A.arDay(A.L.ymd(new Date(f.at))))} ${esc(A.hmA(f.at))}</p>`;
    if (x.who === 'new') h += warn(`حساب <bdi dir="ltr">${esc(f.by.u)}</bdi> مش موجود على موبايلك. لو تعرف صاحبه كمّل، ولو لأ دوس إلغاء.`);
    if (last && last < today()) h += warn(`الملف ده مفيهوش قرايات للنهارده. أحدث يوم فيه: ${esc(A.arDay(last))}.`);
    h += nw.length ? `<p class="lab">الجديد عليك</p><div class="chips">${chips(F().count(nw))}</div><p class="hwho">كتبها: ${writers(nw) || '—'}</p>` : '<p><b>مفيش حاجة جديدة.</b> كل اللي فيه عندك، أو عندك أحدث منه.</p>';
    if (late) h += `<p class="mute">منهم ${late} من أيام فاتت لسه ما اتبعتوش، وكل واحد هينزل في يومه.</p>`;
    if (x.dry.older.length) h += `<p class="mute">${x.dry.older.length} عندك أحدث منهم، فهيفضل اللي عندك.</p>`;
    if (x.chk.miss.length) h += warn(`آبار مش موجودة على موبايلك، فداتتها مش هتدخل دلوقتي: <bdi dir="ltr">${esc(few(x.chk.miss))}</bdi>. هتوصل لوحدها لما النت يرجع.`);
    if (x.chk.ahead || x.chk.skip.day) h += warn(`ساعة أو تاريخ الموبايل التاني مقدّم عن موبايلك${x.chk.skip.day ? `، و${x.chk.skip.day} سجل تاريخهم لسه مجاش مش هيدخلوا` : ''}. راجع الساعة على الموبايلين.`);
    return h + '</div>';
  }
  function preview() {
    const A = X(), good = IN.filter(x => !x.err), any = good.some(x => x.dry.put.length), odd = good.some(x => x.who === 'new' && x.dry.put.length);
    A.modal(IN.map(fileHtml).join('') + `<div class="btns" style="margin-top:14px">${any ? `<button class="btn" data-act="hno">إلغاء</button><button class="btn pen" data-act="hok">${odd ? 'أعرفه، دخّل القرايات' : 'دخّل القرايات'}</button>` : '<button class="btn pen" data-act="hno">تمام</button>'}</div>`);
  }
  async function open(list) {
    const A = X(), fs = [...(list || [])]; if (!fs.length || !A.canPlan()) return;
    IN = []; for (const f of fs) { if (f.size > MAXFILE) { IN.push({ name: f.name, err: 'big' }); continue; } let t = ''; try { t = new TextDecoder('utf-8').decode(await f.arrayBuffer()); } catch (e) { } IN.push(look(f.name, t)); }
    IN.sort((a, b) => ((a.file || {}).at || 0) - ((b.file || {}).at || 0));   // the older file first
    preview();
  }
  // -> what the person is told: { n: count(), older: [names], joined: [names], clash: [names] }
  function take() {
    const A = X(), S = A.S; if (!IN || !A.canPlan()) return null;
    const files = IN.filter(x => !x.err); IN = null; const all = new Map(), older = new Set(), joined = new Set(), from = [];
    for (const x of files) {
      const chk = F().check(x.file, env(x.file.by.u)), r = root.SYNC.takeIn(chk.take, join()); if (r.put.length) from.push(nameOf(x.file));   // (checked again now, on what the files before it brought)
      const by = new Map(chk.take.map(c => [c.k, c])); for (const k of r.put) all.set(k, by.get(k)); for (const k of r.older) older.add(k); for (const k of r.joined) joined.add(k);
      if (r.put.length) root.REPO.audit('hand', nameOf(x.file), 'استلام ملف قرايات', '', `دخل ${r.put.length} من ${x.file.recs.length} (ملف ${A.L.stamp(x.file.at)})`, today());
    }
    root.REPO.field.endTwins([...all.keys()].filter(k => k.startsWith('e|')).map(k => k.slice(2)));   // (one stop written on two phones, ended on one of them)
    const nm = id => (A.WBY[id] || {}).n || id, label = k => { const p = k.split('|'); return p[0] === 'r' || p[0] === 'c' ? nm(p[2]) : ''; }, names = s => [...new Set([...s].map(label).filter(Boolean))];
    const clash = F().clashes(S.dt, [...all.keys()].filter(k => k.startsWith('e|')).map(k => k.slice(2))).map(nm);
    A.save(); return { n: all.size, count: F().count([...all.values()]), from: [...new Set(from)], older: names(older), joined: names(joined), clash };
  }
  function done(r) {
    const A = X(); A.render(); if (!r || !r.n) { A.closeModal(); return A.toast('مفيش حاجة جديدة دخلت'); }
    let h = `<h3>القرايات دخلت</h3><p>من ${r.from.map(esc).join('، ')}</p><div class="chips">${chips(r.count)}</div>`;
    if (r.joined.length) h += `<p class="mute">فيه أرقام اتكتبت على الموبايلين لنفس البير، فاتجمعت مع بعض، والرقم الأحدث هو اللي فضل: <bdi dir="ltr">${esc(few(r.joined))}</bdi></p>`;
    if (r.older.length) h += `<p class="mute">عندك أحدث، ففضل اللي عندك: <bdi dir="ltr">${esc(few(r.older))}</bdi></p>`;
    if (r.clash.length) h += warn(`آبار متسجل ليها وقفتين في نفس الوقت من موبايلين: <bdi dir="ltr">${esc(few(r.clash))}</bdi>. الساعات بتتحسب مرة واحدة، بس راجع السبب وامسح الزيادة.`);
    A.modal(h + '<p style="margin-top:10px">الميل والأفوزيت دلوقتي بيطلعوا بالقرايات دي. ولما النت يرجع كله بيتبعت لوحده، ومفيش حاجة بتتكرر.</p><div class="btns" style="margin-top:14px"><button class="btn pen" data-act="mclose">تمام</button></div>');
  }

  // ---------------- the tab «النت قاطع» of the settings ----------------
  const ios = () => /iPhone|iPad|iPod/.test((root.navigator || {}).userAgent || '');
  function card() {
    const A = X(), eng = A.canPlan(), sh = A.ic('share');
    return `<div class="card"><h3 style="margin:0 0 6px">${eng ? 'القرايات من موبايل لموبايل' : 'ابعت قراياتك من غير نت'}</h3>` + (eng
      ? `<p class="mute" style="margin:0 0 10px">كل فني يبعتلك ملف قراياته وهو جنبك بـ Quick Share أو البلوتوث، من غير نت. افتح الملفات من هنا، والميل والأفوزيت يطلعوا بيها.</p>
        <button class="btn pen wide" data-act="hopen">${A.ic('dl')} استلم ملف قرايات</button><input type="file" id="hfile" multiple hidden>
        <button class="btn wide" style="margin-top:8px" data-act="hsend">${sh} ابعت ملف بالقرايات اللي عندي</button>`
      : `<p class="mute" style="margin:0 0 10px">ابعت قراياتك في ملف صغير لموبايل المهندس وهو جنبك، من غير نت. دوس الزرار واختار Quick Share أو البلوتوث.</p>
        <button class="btn pen wide" data-act="hsend">${sh} ابعت ملف القرايات</button>`)
      + (ios() ? '<p class="mute" style="margin:8px 0 0">من الآيفون، الملف بيوصل من غير نت بـ AirDrop بس، للأجهزة اللي بتدعمه.</p>' : '')
      + `<p class="mute" id="hlast" style="margin:8px 0 0">${lastTxt()}</p></div>`;
  }
  // what the tab shows: the readings file, and for who makes the email and the Avocet sheet the day's files too
  const view = () => { const A = X(), SD = root.SEED || {}; return card() + (A.canPlan() && root.DAYFILES && root.PMAIL && SD.avocet && SD.wf ? root.DAYFILES.card() : ''); };
  if (root.document && document.addEventListener) {
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-act]'), a = b && b.dataset.act; if (!a || !X()) return;
      if (a === 'netoff') return X().go('settings', { st: 'net' });
      if (a === 'hsend') return send();
      if (a === 'hopen') { const i = $('#hfile'); if (i) { i.value = ''; i.click(); } return; }
      if (a === 'hno') { IN = null; return X().closeModal(); }
      if (a === 'hok') return done(take());
    });
    document.addEventListener('change', e => { const t = e.target; if (t && t.id === 'hfile' && X()) return open(t.files); });
  }
  root.HAND = { view, card, send, open, take, build, records, _in: () => IN };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.HAND;
})(typeof window !== 'undefined' ? window : globalThis);
