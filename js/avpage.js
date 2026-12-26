/* The engineer's two pages about Avocet and the hidden wells (the rules are in avl.js, the sheet in av.js):
   - «محتاج ردك»: what the app cannot decide by itself. A well in a report and not in Avocet; a well whose lift changed; a hidden well that a report or a technician
     says was opened; a well shut for a month. An answer is kept and the question goes away on every phone.
   - «آبار الأفوسيت»: Avocet's list, tab by tab, as the daily sheet will write it: add a well, take one out, move it to another tab, link it to the app's well, change
     its fixed data. A well goes in Avocet's own place by its name.
   - before the daily sheet is made (app.js doAvocet): a well of the app that is in no tab of Avocet is asked about first (ask()): in which tab, not there yet (asked again with the
     next day's sheet), or never.
   What he changes is a record for each row (REPO.config.setAvx), his answers on the hidden wells setHq and setHours. The app gives X (window.APPX). */
(function (root) {
  'use strict';
  const X = () => root.APPX, V_ = () => root.AVL, CFG = () => root.REPO.config;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ltr = s => `<bdi dir="ltr">${esc(s)}</bdi>`;
  const can = () => X() && X().canWells() && !!X().SEED.avocet;
  const VIEWS = ['asks', 'avw'];
  const day = d => X().arDay(d).replace(/^[^،,]*[،,]\s*/, '');   // «23 ديسمبر» without the week day
  const TYPE_W = { ESP: 'ESP', SRP: 'SRP', GL: 'Gas Lift', NF: 'Natural Flow', PL: 'Plunger Lift', WSW: 'WSW', WIW: 'WIW' };
  const lists = () => X().avList().lists || {};
  // the engineer's own saves: the list is made again and the page drawn
  function done(msg, stay) { const A = X(); A.avDirty(); A.save(); if (!stay) A.closeModal(); A.render(); if (msg) A.toast(msg); if (root.SYNC) root.SYNC.run(false); }

  // ================= «محتاج ردك» =================
  const count = () => can() ? X().wellAsks().length : 0;
  const words = n => n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالين' : n <= 10 ? n + ' أسئلة' : n + ' سؤال';
  const banner = () => { const n = count(); return n ? `<button class="banner info wide" data-act="go" data-v="asks">فيه ${words(n)} عن الآبار محتاج${n === 1 ? '' : 'ة'} ردك ←</button>` : ''; };
  const btn = (a, q, l, pen, more) => `<button class="btn ${pen ? 'pen' : ''}" data-act="avq" data-a="${a}" data-w="${esc(q.w.id)}" data-q="${q.q}"${q.d ? ` data-d="${q.d}"` : ''}${more || ''}>${l}</button>`;
  const reading = v => Object.keys(v).filter(k => X().L.FIELDS[k] && !X().L.FIELDS[k].k && String(v[k]) !== '').slice(0, 3).map(k => `${X().L.FIELDS[k].s || X().L.FIELDS[k].l} ${v[k]}`).join(' · ');
  function askRow(q) {
    const A = X(), n = ltr(q.w.n), who = q.by ? esc(q.by) : 'الفني'; let t = '', b = '';
    if (q.q === 'new') { t = `${n} موجود في تقرير ${esc(day(A.L.addDays(q.d, 1)))}، ومش في الأفوسيت. أضيفه؟`; b = btn('add', q, `ضيفه في ${q.tab}`, 1) + btn('no', q, 'لأ، لسه'); }
    else if (q.q === 'type') { t = `${n} بقى <b>${esc(TYPE_W[q.w.t] || q.w.t)}</b> هنا، ولسه في تابة <b>${q.tab}</b> في الأفوسيت. اتنقل هناك؟`; b = btn('move', q, `أيوه، اتنقل لـ ${q.to}`, 1) + btn('still', q, `لسه في ${q.tab}`); }
    else if (q.q === 'run' && q.h < 24) { t = `${n} مخفي، والتقرير بيقول إنه اشتغل <b>${q.h} ساعة</b> يوم ${esc(day(q.d))}. ينزل بكام في الميل والأفوسيت؟`; b = btn('hrs', q, `${q.h} ساعة`, 1, ` data-h="${q.h}"`) + btn('hrs', q, q.base ? `${q.base} زي ما هو` : '0، يفضل واقف', 0, ` data-h="${q.base}"`); }
    else if (q.q === 'run') { t = `${n} مخفي، والتقرير بيقول إنه اشتغل <b>اليوم كله</b> يوم ${esc(day(q.d))}. أظهره للفنيين؟`; b = btn('show', q, 'أظهره', 1) + btn('hrs', q, 'مخفي، وينزل 24', 0, ' data-h="24"') + btn('hrs', q, 'مخفي وواقف', 0, ' data-h="0"'); }
    else if (q.q === 'open') { t = `${who} سجل إن ${n} اتفتح (${esc(A.L.stamp(q.t))}). أظهره للفنيين؟`; b = btn('show', q, 'أظهره', 1) + btn('keep', q, 'سيبه مخفي ومقفول'); }
    else if (q.q === 'read') { const r = reading(q.v); t = `${who} كتب على ${n} وهو مخفي ومقفول${r ? `: <b dir="ltr">${esc(r)}</b>` : ''}${q.n ? ` · «${esc(q.n.slice(0, 80))}»` : ''}. أظهره للفنيين؟`; b = btn('show', q, 'أظهره', 1) + btn('keep', q, 'سيبه مخفي'); }
    else { const dn = Math.floor((Date.now() - q.t) / 864e5); t = `${n} واقف من ${dn} يوم ومحصلش فيه جديد. أخفيه عن الفنيين؟`; b = btn('hide', q, 'أخفيه', 1) + btn('stay', q, 'سيبه ظاهر'); }
    return `<div class="rask avq"><p>${t}</p><div class="btns">${b}</div></div>`;
  }
  const GRP = [['الأفوسيت', ['new', 'type'], ''], ['آبار مخفية اتفتحت أو اتكتب عليها', ['run', 'open', 'read'], 'أي حاجة بتتكتب على بير مقفول بتتحسب Shut-in pressure.'], ['واقفة من 30 يوم أو أكتر', ['hide'], 'المخفي بيفضل في الميل والأفوسيت وتقرير الإنتاج بآخر داتا، وأي حد بيبحث عنه بيلاقيه.']];
  function vAsks() {
    const A = X(), Q = A.wellAsks(); let h = A.top('محتاج ردك', 'أسئلة عن الآبار', 'home') + '<main class="wrap">';
    if (!Q.length) return h + '<section class="sec"><p class="empty">مفيش أسئلة دلوقتي</p></section></main>' + A.tabs('home');
    for (const [t, ks, note] of GRP) {
      const l = Q.filter(q => ks.includes(q.q)); if (!l.length) continue;
      h += `<section class="sec"><h3>${t} <small>${l.length}</small></h3>${note ? `<p class="mute rnote">${note}</p>` : ''}${l.map(askRow).join('')}${ks[0] === 'hide' && l.length > 2 ? `<div class="rask"><button class="btn wide" data-act="avhide">أخفي الـ ${l.length} كلهم</button></div>` : ''}</section>`;
    }
    return h + '</main>' + A.tabs('home');
  }
  function answer(b) {
    const A = X(), w = A.WBY[b.dataset.w], a = b.dataset.a, q = A.wellAsks().find(x => x.w.id === b.dataset.w && x.q === b.dataset.q && (x.d || '') === (b.dataset.d || '')); if (!w || !q || !can()) return;
    const now = Date.now();
    if (a === 'add') return rowBox({ add: 1, w });
    if (a === 'move') return rowBox({ add: 1, w, from: { tab: q.tab, n: q.n } });
    if (a === 'no') { CFG().setAvx('?n~' + w.id, { no: 1 }, { ref: w.id, refn: w.n, f: 'الأفوسيت', a: '', b: 'مش في الأفوسيت لسه', day: A.curDay() }); return done('تمام. تقدر تضيفه بعدين من بيانات البير'); }
    if (a === 'still') { CFG().setAvx('?t~' + w.id, { tab: q.tab, t: w.t }, { ref: w.id, refn: w.n, f: 'الأفوسيت', a: '', b: 'لسه في تابة ' + q.tab, day: A.curDay() }); return done('تمام، هيفضل زي ما هو هناك'); }
    if (a === 'hrs') { CFG().setHours(q.d, w, +b.dataset.h, { rep: q.h, base: q.base, c: +b.dataset.h < 24 ? q.c : '' }); return done('اتحفظ لليوم ده'); }
    if (a === 'show') { if (q.q === 'run') for (const d of A.wellAsks().filter(x => x.q === 'run' && x.w.id === w.id)) CFG().setHours(d.d, w, d.h, { rep: d.h, base: d.base, c: d.c }); CFG().setHq(w.id, { seen: now, keep: A.curDay() }); if (q.q === 'run') openIt(w, q); A.setEdit(w.id, 'hid', 0); return done('بقى ظاهر للفنيين'); }
    if (a === 'keep') { CFG().setHq(w.id, { seen: now, pr: q.q === 'read' ? 1 : 0 }); if (q.q === 'open') shutIt(w); return done('فضل مخفي'); }
    if (a === 'hide') { hide([w]); return done('اتخفى عن الفنيين'); }
    if (a === 'stay') { CFG().setHq(w.id, { keep: A.curDay() }); return done('تمام، هسألك تاني بعد 30 يوم لو لسه واقف'); }
  }
  const hide = ws => { for (const w of ws) X().setEdit(w.id, 'hid', 1); };   // (edited() below keeps it in Avocet as it is now)
  // a hidden well is shut in the app too: a stop on it when it has none. shown again while a report has it running: its old stop ends at the start of that day
  function shutIt(w) { const A = X(); if (!A.L.openEvent(A.S.dt, w.id)) root.REPO.field.addStop({ id: A.uid(), w: w.id, s: Date.now(), e: null, r: 'SI', o: '', src: 'hid' }, { ref: w.id, refn: w.n, f: 'داون تايم', a: '', b: 'مخفي ومقفول', day: A.curDay() }); }
  function openIt(w, q) { const A = X(), e = A.L.openEvent(A.S.dt, w.id); if (e) root.REPO.field.endStop(w.id, Math.max(e.s + 6e4, A.L.dayWindow(q.d, A.S.cfg.prodDayStart)[0]), '', { ref: w.id, refn: w.n, f: 'رجع اشتغل', a: e.r, b: 'شغال في تقرير ' + A.L.addDays(q.d, 1), day: A.curDay() }); }

  // ---------------- a new well, asked about while the sheet of a day is being made ----------------
  let GO = null;   // { day, make }: the sheet that waits for the answers
  const fresh = d => can() ? V_().fresh({ A: X().avList(), avx: X().S.cfg.avx, wells: X().WELLS, day: d }) : [];
  // the wells the technicians see that are not in the sheet, whatever he answered (but never): their names are written on its first page
  const out = d => can() ? V_().fresh({ A: X().avList(), avx: Object.fromEntries(Object.entries(X().S.cfg.avx || {}).filter(([, v]) => v && v.no !== 1)), wells: X().WELLS, day: d }).map(x => x.w.n) : [];
  // -> true: there is a question, and make() is called when the last one is answered. false: nothing to ask
  function ask(d, make) {
    const A = X(), l = fresh(d); GO = null; if (!l.length) return false; GO = { day: d, make };
    const b = (a, x, t, pen) => `<button class="btn ${pen ? 'pen' : ''}" data-act="avnew" data-a="${a}" data-w="${esc(x.w.id)}">${t}</button>`, one = l.length === 1;
    A.modal(`<h3>${one ? 'بير جديد' : 'آبار جديدة'} مش في الأفوسيت</h3><p class="mute" style="margin:0">في البرنامج ومش في أي تابة، فمش هينزل${one ? '' : 'وا'} في شيت ${esc(day(d))}. «لسه»: هسألك تاني مع شيت اليوم اللي بعده.</p>
      ${l.map(x => `<div class="rask avq"><p>${ltr(x.w.n)} <b>${esc(TYPE_W[x.w.t] || x.w.t)}</b>${A.areaOf(x.w.a) ? ' · ' + esc(A.areaOf(x.w.a).n) : ''}</p><div class="btns">${b('add', x, `ضيفه في ${x.tab || 'الأفوسيت'}`, 1)}${b('yet', x, 'لسه')}${b('never', x, 'مش هيدخل')}</div></div>`).join('')}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button>${one ? '' : '<button class="btn" data-act="avnew" data-a="all">كلهم لسه، طلّع الملف</button>'}</div>`);
    return true;
  }
  const next = g => ask(g.day, g.make) ? null : g.make();
  function said(b) {
    const A = X(), g = GO, a = b.dataset.a, l = g ? fresh(g.day).filter(x => a === 'all' || x.w.id === b.dataset.w) : []; if (!l.length) return A.closeModal();
    if (a === 'add') { rowBox({ add: 1, w: l[0].w }); BX.go = g; return; }
    for (const { w } of l) CFG().setAvx('?n~' + w.id, a === 'never' ? { no: 2 } : { no: 1, d: g.day }, { ref: w.id, refn: w.n, f: 'الأفوسيت', a: '', b: a === 'never' ? 'مش هيدخل الأفوسيت' : 'مش في الأفوسيت لسه', day: A.curDay() });
    done(''); return next(g);
  }

  // ---------------- what follows a change of a well's own data (app.js setEdit) ----------------
  // a part of a row's record that the app writes by itself, over what he has on it; a value that is Avocet's own again is not kept
  function patch(x, p) {
    const A = X(), id = x.t.id + '~' + x.r.n, o = Object.assign({}, (A.S.cfg.avx || {})[id]), base = (A.SEED.avocet.tabs.find(t => t.id === x.t.id) || { rows: [] }).rows.find(r => r.n === x.r.n); for (const f of ['by', 'byn', 'at']) delete o[f];
    if (p.h) { if (base && base.h && base.h[0] === p.h[0] && (base.h[1] || '') === p.h[1]) delete o.h; else o.h = p.h; }
    CFG().setAvx(id, Object.keys(o).length ? o : null, null); A.avDirty();
  }
  /* a well that is hidden now stands in Avocet as it is now (its open stop: 0 hours and its cause; else 24): nobody follows it any more; and what was written on it before
     is not asked about */
  function edited(id, k, v) {
    const A = X(); if (!A || !A.SEED.avocet || k !== 'hid' || !v) return; const w = A.WBY[id]; if (!w || w.t === 'WTU' || w.int) return;
    CFG().setHq(id, { seen: Date.now() }); const x = V_().rowOf(A.avList(), id), e = A.L.openEvent(A.S.dt, id), was = V_().steady(x && x.r), c = e ? A.L.avocet(e.r) : '';
    if (x && (!was || (was.h > 0) === !!e)) patch(x, { h: e ? [0, (lists().dt || []).includes(c) ? c : ''] : [24, ''] });
  }

  // ================= «آبار الأفوسيت» =================
  const tabNow = () => { const v = X().V.at; return V_().TABS.includes(v) ? v : 'NF'; };
  function rowTags(t, r, w) {
    const A = X(), g = []; if (!r.w) g.push('<span class="tag">مش في البرنامج</span>'); if (w && w.int) g.push('<span class="tag int">متقطع</span>'); else if (w && w.hid) g.push('<span class="tag hid">مخفي</span>');
    if (r.mis && w) g.push(`<span class="tag dn">هنا ${esc(w.t)}</span>`); if (r.add) g.push('<span class="tag new">ضفته</span>'); else if (r.ed) g.push('<span class="tag ar">عدّلته</span>');
    return g.join('');
  }
  function rowSub(t, r, w) {
    const A = X(), F = V_().FIX[t.id], v = c => r.k && r.k[c] != null ? r.k[c] : '', st = V_().steady(r), hold = !w || w.hid && !w.int || r.mis;
    return [w && V_().key(w.n) !== V_().key(r.n) ? 'في البرنامج ' + ltr(w.n) : '', hold && st ? (st.h === 0 ? 'واقف' + (st.c ? ' · ' + ltr(st.c) : '') : `ثابت ${st.h} ساعة`) : F.slice(0, t.id === 'INJ' ? 2 : 1).map(([c]) => v(c) !== '' ? ltr(v(c)) : '').filter(Boolean).join(' · ')].filter(Boolean).join(' · ');
  }
  function body() {
    const A = X(), L = A.avList(), t = V_().tab(L, tabNow()), q = String(A.V.avq || '').trim().toUpperCase().replace(/[\s-]/g, ''), hit = r => !q || r.n.toUpperCase().replace(/[\s-]/g, '').includes(q) || (r.w && A.WBY[r.w] && A.WBY[r.w].n.toUpperCase().replace(/[\s-]/g, '').includes(q));
    const ts = q ? L.tabs.filter(x => x.rows.some(hit)) : [t]; let h = '';
    for (const x of ts) { const rows = x.rows.filter(hit); h += `<section class="sec"><h3><span>${esc(V_().TABAR[x.id])}</span> <small>${rows.length}${q ? '' : ' بير'}</small></h3>${rows.map(r => { const w = r.w ? A.WBY[r.w] : null; return `<button class="wrow" data-act="avrow" data-t="${x.id}" data-n="${esc(r.n)}"><span class="wn">${ltr(r.n)} ${rowTags(x, r, w)}</span><span class="ws">${rowSub(x, r, w)}</span><span class="wm"></span></button>`; }).join('')}</section>`; }
    return h || '<p class="empty">مفيش بير بالاسم ده في الأفوسيت</p>';
  }
  function vList() {
    const A = X(), L = A.avList(), n = L.tabs.reduce((a, t) => a + t.rows.length, 0), qs = A.wellAsks().filter(q => q.q === 'new' || q.q === 'type'), cur = tabNow();
    let h = A.top('آبار الأفوسيت', `${n} بير بترتيب الأفوسيت نفسه`, 'export') + '<main class="wrap">';
    if (qs.length) h += `<section class="sec"><h3>محتاج ردك <small>${qs.length}</small></h3>${qs.map(askRow).join('')}</section>`;
    h += `<div class="stabs avt">${L.tabs.map(t => `<button class="stab ${t.id === cur ? 'on' : ''}" data-act="avtab" data-t="${t.id}">${t.id} <b>${t.rows.length}</b></button>`).join('')}</div>
      <div class="search"><input id="avq" placeholder="دوّر على بير في كل التابات" value="${esc(A.V.avq || '')}" autocomplete="off" dir="ltr"></div>`;
    h += `<div id="avlist">${body()}</div><button class="btn pen wide" style="margin-top:12px" data-act="avadd">+ ضيف بير للأفوسيت</button>`;
    h += `<details class="acc" style="margin-top:12px"><summary><span class="act"><b>قارن بملف نازل من الأفوسيت</b><small>اختياري</small></span><span class="chev">${A.ic('chev')}</span></summary><div class="accb"><p class="mute" style="margin:0 0 8px">لو نزّلت أي تابة من الأفوسيت Excel، ارفعها هنا والبرنامج يقولك إيه الزيادة وإيه الناقص، ومتتغيرش حاجة غير لما توافق.</p><input type="file" id="avfile" accept=".xlsx,.xls" multiple></div></details>`;
    return h + '</main>' + A.tabs('export');
  }

  // ---------------- one row: its place, its well, its fixed data ----------------
  let BX = null;   // the open box: { add, from: { tab, n }, t: the tab, r: the row as it is, w: the well for a new row }
  const label = (t, c) => { const i = t.hdr.findIndex((x, j) => V_().letter(j) === c); return t.hdr[i] || c; };
  const opts = (l, v, blank) => `${blank ? '<option value=""></option>' : ''}${(v !== '' && v != null && !l.includes(v) ? [v] : []).concat(l).map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}`;
  function fixHtml(t, k, w) {
    const LS = lists(), own = t.id === 'INJ' && w && w.t === 'WIW' && w.tg > 0;   // (the target is the app's own: changed in the well's data, not here)
    return (own ? `<p class="wide">التارجت <b>${esc(w.tg)}</b> BWPD، من بيانات البير</p>` : '') + V_().FIX[t.id].filter(([c]) => !(own && c === V_().TARGET)).map(([c, kind]) => {
      const v = k[c] == null ? '' : k[c], lb = `<span class="lab" dir="ltr">${esc(label(t, c))}</span>`, wide = kind === 't' ? ' wide' : '';
      if (LS[kind]) return kind === 'et' ? `<label class="chf">${lb}<input class="in" dir="ltr" list="avet" data-avk="${c}" value="${esc(v)}"></label>` : `<label class="chf">${lb}<select class="in" dir="ltr" data-avk="${c}">${opts(LS[kind], v, 1)}</select></label>`;
      return `<label class="chf${wide}">${lb}<input class="in" dir="ltr" ${kind === 'n' ? 'inputmode="decimal"' : ''} data-avk="${c}" data-kind="${kind}" value="${esc(v)}"></label>`;
    }).join('') + `<datalist id="avet">${(LS.et || []).map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
  }
  // the fixed data of the old tab that means the same in the new one (the same title), over the neighbours' values
  function carry(L, from, to) { const a = V_().find(L, from.tab, from.n), t = V_().tab(L, to), o = {}; if (!a || !t) return o; for (const [c] of V_().FIX[to]) { const i = a.t.hdr.indexOf(label(t, c)), v = i >= 0 ? a.r.k[V_().letter(i)] : null; if (v != null && v !== '') o[c] = v; } return o; }
  const sysOf = w => { const S = X().S, ds = Object.keys(S.eng || {}).sort().reverse(); for (const d of ds) if (S.eng[d].sy && S.eng[d].sy[w.id]) return S.eng[d].sy[w.id]; return ''; };
  function newK(tab, w) { const A = X(), L = A.avList(), k = V_().defaults(L, tab, w, w ? sysOf(w) : '', A.WELLS); return Object.assign(k, BX && BX.from ? carry(L, BX.from, tab) : {}); }
  function rowBox(o) {
    const A = X(), L = A.avList(); BX = o;
    if (o.add) { o.tab = o.tab || (o.w ? V_().tabFor(o.w) : tabNow()) || 'NF'; const old = o.from && V_().find(L, o.from.tab, o.from.n); o.r = { n: o.from ? o.from.n : o.w ? o.w.n.toUpperCase() : '', w: o.w ? o.w.id : null, k: newK(o.tab, o.w), st: V_().ST[o.tab], h: old && !o.w ? old.r.h : null }; }
    else { const x = V_().find(L, o.tab, o.n); if (!x) return; o.r = x.r; }
    draw();
  }
  const wellName = id => { const w = id && X().WBY[id]; return w ? w.n : ''; };
  function draw() {
    const A = X(), L = A.avList(), o = BX, t = V_().tab(L, o.tab), r = o.r, w = r.w ? A.WBY[r.w] : null, hold = !w || (w.hid && !w.int) || !V_().TYPES[t.id].includes(w.t), st = V_().steady(r) || { h: 0, c: '' };
    A.modal(`<h3${r.n ? ' data-nofocus' : ''}>${o.from ? `انقل ${ltr(o.from.n)} في الأفوسيت` : o.add ? 'ضيف بير للأفوسيت' : `${ltr(o.n)} <small class="mute">في الأفوسيت</small>`}</h3>
      <div class="two"><label class="chf"><span class="lab">اسمه في الأفوسيت</span><input class="in" id="avn" dir="ltr" autocomplete="off" value="${esc(r.n)}"></label>
      <label class="chf"><span class="lab">التابة</span><select class="in" id="avt">${V_().TABS.map(x => `<option value="${x}" ${x === o.tab ? 'selected' : ''}>${esc(V_().TABAR[x])}</option>`).join('')}</select></label></div>
      <p class="mute" id="avpl" style="margin:6px 2px 0">${placeTxt(o.tab, r.n)}</p>
      <label class="chf" style="margin-top:10px"><span class="lab">البير في البرنامج <em>(منه القرايات والساعات)</em></span><input class="in" id="avwn" dir="ltr" list="avwl" autocomplete="off" value="${esc(wellName(r.w))}" placeholder="من غير بير"></label>
      <datalist id="avwl">${A.WELLS.filter(x => x.t !== 'WTU').map(x => x.n).sort(A.L.natural).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <p class="mute" style="margin:4px 2px 0">لو البير ليه Sidetrack (ST1 أو ST2): اختار اسم البير الشغال بنفسك.</p>
      ${hold ? `<span class="lab" style="margin-top:12px">ساعاته في الأفوسيت <em>(محدش بيقراه في البرنامج)</em></span><div class="two"><select class="in" id="avh"><option value="0" ${st.h === 0 ? 'selected' : ''}>واقف: 0 ساعة</option><option value="24" ${st.h >= 24 ? 'selected' : ''}>شغال: 24 ساعة</option>${st.h > 0 && st.h < 24 ? `<option value="${st.h}" selected>${st.h} ساعة</option>` : ''}</select><select class="in" id="avc" dir="ltr" aria-label="سبب الوقفة">${opts(lists().dt || [], st.c, 1)}</select></div>` : ''}
      ${['NF'].includes(o.tab) ? `<label class="chf" style="margin-top:12px"><span class="lab">الحالة وهو شغال</span><select class="in" id="avst" dir="ltr">${opts(['Natural Flow', 'Gas Well', 'Intermittent Flow'], r.st || 'Natural Flow')}</select></label>` : ''}
      <p class="lab" style="margin-top:14px">بيانات ثابتة بتتكتب كل يوم زي ما هي</p><div class="avk">${fixHtml(t, r.k || {}, w)}</div>
      ${o.add ? '' : '<button class="btn danger wide" style="margin-top:14px" data-act="avdel">شيله من الأفوسيت</button>'}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="avsave">${o.from ? 'انقله' : o.add ? 'ضيفه' : 'حفظ'}</button></div>`);
  }
  function placeTxt(tab, n) { n = String(n || '').trim(); if (!n) return 'اكتب الاسم زي الأفوسيت بالظبط، والبرنامج يحطه في مكانه.'; const p = V_().place(X().avList(), tab, n); return `مكانه رقم ${p.i + 1}${p.before ? `، بعد ${ltr(p.before)}` : ''}${p.after ? ` وقبل ${ltr(p.after)}` : ''}.`; }
  // what the box says now
  function readBox() {
    const A = X(), n = $('#avn').value.trim().replace(/\s+/g, ' '), nm = $('#avwn').value.trim(), t = V_().tab(A.avList(), $('#avt').value), k = {}; let bad = '', w = '';
    if (!n) bad = 'اكتب اسم البير زي الأفوسيت'; else if (n.includes('|') || n.length > 80) bad = 'راجع اسم البير: طويل أو فيه علامة |';   // (it is a part of the record's key)
    if (nm) { const x = A.WELLS.find(y => y.n.toUpperCase() === nm.toUpperCase()) || A.WELLS.find(y => V_().key(y.n) === V_().key(nm)); if (x) w = x.id; else bad = bad || 'البير ده مش في البرنامج: اختاره من القايمة أو سيبها فاضية'; }
    for (const el of document.querySelectorAll('[data-avk]')) { const c = el.dataset.avk, v = el.value.trim(); if (el.dataset.kind === 'n' && v !== '') { const y = A.L.toNum(A.L.normNum(v)); el.classList.toggle('bad', y == null); if (y == null) { bad = bad || label(t, c) + ': اكتب رقم'; continue; } k[c] = y; } else k[c] = v; }
    const h = $('#avh') ? [+$('#avh').value, +$('#avh').value < 24 ? $('#avc').value : ''] : null;
    return { bad, n, w, t: t.id, k, h, st: $('#avst') ? $('#avst').value : '' };
  }
  function save() {
    const A = X(), o = BX, x = readBox(); if (!o || !can()) return; if (x.bad) return A.toast(x.bad);
    const L = A.avList(), dup = V_().find(L, x.t, x.n), same = !o.add && x.t === o.tab && x.n === o.n; if (dup && !same) return A.toast(`${x.n} موجود في تابة ${x.t} قبل كده`);
    const other = x.w && V_().rowOf(L, x.w), mine = other && ((!o.add && other.t.id === o.tab && other.r.n === o.n) || (o.from && other.t.id === o.from.tab && other.r.n === o.from.n));
    if (other && !mine) return A.toast(`${wellName(x.w)} مربوط بـ ${other.r.n} في تابة ${other.t.id}: شيل الربط من هناك الأول`);
    const base = (A.SEED.avocet.tabs.find(t => t.id === x.t) || { rows: [] }).rows.find(r => r.n === x.n), ref = x.w || '', log = (a, b) => ({ ref, refn: x.n, f: 'الأفوسيت', a, b, day: A.curDay() });
    // the row as it is written: over Avocet's own row only what is different
    const rec = {}, k = {}; for (const c in x.k) { const v = x.k[c], was = base && base.k ? base.k[c] : undefined; if (base ? String(was == null ? '' : was) !== String(v) : v !== '') k[c] = v; }
    if (!base) { rec.add = 1; for (const c of Object.keys(o.r.k || {})) if (!(c in x.k) && !(c in k) && x.t === o.tab) k[c] = o.r.k[c]; }
    if (Object.keys(k).length) rec.k = k;
    if (base ? (base.w || '') !== x.w || (!x.w && o.r.auto) : true) rec.w = x.w; if (x.st && x.st !== (base ? base.st : '')) rec.st = x.st;
    if (x.h && (!base || !base.h || base.h[0] !== x.h[0] || (base.h[1] || '') !== x.h[1])) rec.h = x.h;
    const src = o.from || (!o.add && !same ? { tab: o.tab, n: o.n } : null);
    if (src) { const b0 = (A.SEED.avocet.tabs.find(t => t.id === src.tab) || { rows: [] }).rows.some(r => r.n === src.n); CFG().setAvx(src.tab + '~' + src.n, b0 ? { del: 1 } : null, null); }
    CFG().setAvx(x.t + '~' + x.n, Object.keys(rec).length ? rec : null, log(src ? `${src.n} في ${src.tab}` : '', src ? `اتنقل: ${x.n} في ${x.t}` : o.add ? 'اتضاف في ' + x.t : 'اتعدّلت بياناته في ' + x.t));
    if (x.w && (A.S.cfg.avx || {})['?n~' + x.w]) CFG().setAvx('?n~' + x.w, null, null);
    if (!o.go) A.V.at = x.t; BX = null; done(src ? 'اتنقل' : o.add ? 'اتضاف للأفوسيت' : 'اتحفظ'); if (o.go) return next(o.go);
  }
  function del() {
    const A = X(), o = BX; if (!o || o.add || !can()) return; const b0 = (A.SEED.avocet.tabs.find(t => t.id === o.tab) || { rows: [] }).rows.some(r => r.n === o.n), w = o.r.w;
    A.confirmBox(`تشيل ${o.n} من تابة ${o.tab}؟ ملف الأفوسيت هيطلع من غيره.`, 'شيله', () => {
      CFG().setAvx(o.tab + '~' + o.n, b0 ? { del: 1 } : null, { ref: w || '', refn: o.n, f: 'الأفوسيت', a: 'في ' + o.tab, b: 'اتشال', day: A.curDay() });
      if (w && A.WBY[w]) CFG().setAvx('?n~' + w, { no: 2 }, null);   // (he took it out: he is not asked to add it)
      BX = null; done('اتشال من الأفوسيت');
    });
  }

  // ---------------- a file Avocet gave, against the list ----------------
  let CMP = null;
  async function files(list) {
    const A = X(), out = []; A.toast('بيقرا الملفات…');
    for (const f of list) { try { const x = V_().readExport(await root.XL.read(new Uint8Array(await f.arrayBuffer()))); if (x) out.push({ f: f.name, x, c: V_().compare(A.avList(), x) }); else out.push({ f: f.name }); } catch (e) { out.push({ f: f.name }); } }
    CMP = out; const nm = l => l.map(ltr).join('، '), ch = out.filter(o => o.c && (o.c.add.length || o.c.del.length));
    A.modal(`<h3>مقارنة بالأفوسيت</h3>${out.map(o => !o.x ? `<p>${ltr(o.f)}: مش ملف آبار من الأفوسيت.</p>` : `<p><b>${esc(V_().TABAR[o.x.id])}</b>: ${o.c.n} بير في الملف${o.c.said != null && o.c.said !== o.c.n ? ` <span class="w">(الأفوسيت كاتب ${o.c.said})</span>` : ''}.${o.c.add.length ? `<br>في الأفوسيت ومش عندك: ${nm(o.c.add)}` : ''}${o.c.del.length ? `<br>عندك ومش في الأفوسيت: ${nm(o.c.del)}` : ''}${o.c.add.length || o.c.del.length ? '' : ' مطابق للي عندك.'}</p>`).join('')}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">${ch.length ? 'سيب ليستتي زي ما هي' : 'تمام'}</button>${ch.length ? '<button class="btn pen" data-act="avapply">ظبط ليستتي على الأفوسيت</button>' : ''}</div>`);
  }
  function apply() {
    const A = X(); if (!CMP || !can()) return;
    for (const o of CMP) {
      if (!o.c) continue; const t = A.SEED.avocet.tabs.find(y => y.id === o.x.id), rows = V_().toRows(o.x, t.roles, null), inBase = n => t.rows.some(r => r.n === n), say = (n, b) => ({ refn: n, f: 'الأفوسيت', a: '', b, day: A.curDay() });
      for (const n of o.c.add) { const r = rows.find(y => y.n === n); CFG().setAvx(o.x.id + '~' + n, inBase(n) ? null : { add: 1, k: r.k, st: r.st, h: r.h }, say(n, 'اتضاف في ' + o.x.id + ' من ملف الأفوسيت')); }
      for (const n of o.c.del) CFG().setAvx(o.x.id + '~' + n, inBase(n) ? { del: 1 } : null, say(n, 'اتشال من ' + o.x.id + ' زي ملف الأفوسيت'));
    }
    CMP = null; done('ليستتك بقت زي الأفوسيت');
  }

  // ---------------- the line in a well's own data box ----------------
  function wellBit(w) {
    if (!can() || w.t === 'WTU') return ''; const x = V_().rowOf(X().avList(), w.id);
    return `<div class="tgl avb"><span class="lab">الأفوسيت</span>${x ? `<span>موجود في تابة <b>${x.t.id}</b> باسم ${ltr(x.r.n)}</span><button type="button" class="btn sm" data-act="avopen" data-t="${x.t.id}" data-n="${esc(x.r.n)}">افتحه</button>` : `<span>مش في الأفوسيت</span><button type="button" class="btn sm pen" data-act="avaddw" data-w="${esc(w.id)}">ضيفه</button>`}</div>`;
  }

  if (root.document && document.addEventListener) {
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-act]'); if (!b || !can()) return; const A = X(), a = b.dataset.act;
      if (a === 'avq') return answer(b);
      if (a === 'avnew') return said(b);
      if (a === 'avhide') return A.confirmBox('تخفي الآبار دي كلها عن الفنيين؟ هتفضل في الميل والأفوسيت وتقرير الإنتاج، والبحث بيلاقيها.', 'أخفيهم', () => { hide(A.wellAsks().filter(q => q.q === 'hide').map(q => q.w)); done('اتخفوا'); });
      if (a === 'avtab') { A.V.at = b.dataset.t; A.V.avq = ''; return A.render(); }
      if (a === 'avrow' || a === 'avopen') return rowBox({ tab: b.dataset.t, n: b.dataset.n });
      if (a === 'avadd') return rowBox({ add: 1 });
      if (a === 'avaddw') return rowBox({ add: 1, w: A.WBY[b.dataset.w] });
      if (a === 'avsave') return save();
      if (a === 'avdel') return del();
      if (a === 'avapply') return apply();
    });
    document.addEventListener('input', e => {
      const t = e.target; if (!t || !can()) return;
      if (t.id === 'avq') { X().V.avq = t.value; const l = $('#avlist'); if (l) l.innerHTML = body(); }
      if (t.id === 'avn' && BX) {
        const p = $('#avpl'), l = $('#avwn'); if (p) p.innerHTML = placeTxt($('#avt').value, t.value);
        if (BX.add && !BX.w && l && (!l.value || l.dataset.auto)) { const w = X().WELLS.find(y => y.t !== 'WTU' && V_().key(y.n) === V_().key(t.value)); l.value = w ? w.n : ''; l.dataset.auto = 1; }   // the app's well of the same name
      }
    });
    document.addEventListener('change', e => {
      const t = e.target; if (!t || !can()) return;
      if (t.id === 'avfile' && t.files && t.files.length) return files([...t.files]);
      if (!BX || (t.id !== 'avt' && t.id !== 'avwn')) return;
      // another tab, or another well: the boxes that belong to it (a new row takes the neighbours' data again)
      const A = X(), nm = $('#avwn').value.trim(), w = A.WELLS.find(y => y.n.toUpperCase() === nm.toUpperCase()), n = $('#avn').value, tab = t.id === 'avt' ? t.value : BX.add && w ? V_().tabFor(w) || $('#avt').value : $('#avt').value, moved = tab !== BX.tab;
      const typed = readBox(), now = { n: n || (w ? w.n.toUpperCase() : ''), w: w ? w.id : null, auto: w ? 0 : BX.r.auto, h: typed.h || BX.r.h, st: moved ? V_().ST[tab] : typed.st || BX.r.st }; if (moved && !BX.add) { BX.from = { tab: BX.tab, n: BX.n }; BX.add = 1; }
      BX.tab = tab; now.k = moved || (BX.add && t.id === 'avwn') ? newK(tab, w) : Object.assign({}, BX.r.k, typed.k); BX.r = now; draw();
    });
  }
  root.AVP = { has: v => VIEWS.includes(v), view: v => !can() ? X().top('للمهندس بس', '', 'home') + '<main class="wrap"><p class="empty">للمهندس والأدمن بس</p></main>' + X().tabs('home') : v === 'asks' ? vAsks() : vList(), banner, count, wellBit, edited, words, ask, out };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.AVP;
})(typeof window !== 'undefined' ? window : globalThis);
