/* v0.6.50, the engineer's and the admin's extras:
   - شبكة الحقن: the water sources and the injectors each one feeds; sources tied to the same injectors (a WSW and a water
     treatment unit) with one running; the injectors stop by themselves when their running source stops (wf.js).
   - مواقع الآبار: the wells' places from a Google Earth file (KML / KMZ) or a GPS file (GPX): new wells and moved wells, each
     applied only when the admin ticks it (kmlx.js).
   - التابات والأقسام: the area tabs and the follow-up sections shown, hidden and in order, and the admin's own tabs (a list of
     boxes the technicians fill every day, sent on WhatsApp like the diesel).
   The app gives X (window.APPX): its state and its helpers. A person's change is written with X.mark(key), one the app makes
   by itself (an injector stopped with its source) with X.put(key). Records: 'wx' (the network, as before), 'tb' (the tabs),
   'cv|day|area~tab~box' (a box of the admin's tabs), 'cw' (a well's place: ll), 'nw' (a new well), 'e' (the stops). */
(function (root) {
  'use strict';
  const X = () => root.APPX, WF = () => root.WF, KM_ = () => root.KMLX;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const nm = id => { const w = X().WBY[id]; return w ? w.n : id; };
  const findEv = (dt, id) => { for (let i = dt.length - 1; i >= 0; i--) if (dt[i] && dt[i].id === id) return i; return -1; };

  // ================= the water-flood network =================
  const isW = id => !!X().WBY[id];   // a well of the app (a deleted one can stay in the saved network: it is passed over)
  const netNow = () => WF().net(X().SEED.wf, X().S.cfg.wfx, isW);
  function wfxSet(fn, what, b) {
    const A = X(), S = A.S, x = clone(S.cfg.wfx); A.hold('wx'); fn(x);
    for (const k of ['d', 's', 'f', 'ns', 'g']) if (x[k] && !Object.keys(x[k]).length) delete x[k];
    S.cfg.wfx = Object.assign(x, A.stampBy(), { at: Date.now() }); A.mark('wx');
    A.audit('wf', 'شبكة الحقن', what, '', b || '', A.curDay()); A.save(); A.closeModal(); A.render(); A.toast('اتحفظت');
  }
  // the wells that can be a source: WSW and the water treatment units not on the network yet
  const freeSources = n => X().WELLS.filter(w => (w.t === 'WSW' || w.t === 'WTU') && !n.srcIds.includes(w.id)).sort((a, b) => X().L.natural(a.n, b.n));
  const membersOf = (n, sid) => { const g = n.group(sid); return g ? (n.groups[g].m || []).filter(y => n.srcIds.includes(y)) : [sid]; };

  function vNet() {
    const A = X(); if (!A.canPlan()) return A.top('شبكة الحقن', '', 'admin') + '<main class="wrap"><p class="empty">للمهندس والأدمن بس</p></main>' + A.tabs('settings');
    const n = netNow(), done = new Set();
    let h = A.top('شبكة الحقن', 'المصادر وآبار الحقن اللي بتاخد منها', 'admin') + '<main class="wrap">';
    h += `<p class="mute" style="margin:12px 2px 0">كل مصدر وآبار الحقن اللي بتاخد منه. المصادر المربوطة على نفس الآبار: كل واحد «شغال» أو «احتياطي»، وممكن أكتر من واحد يشتغلوا مع بعض. لما كل المصادر الشغالة تقف، آبار الحقن بتقف لوحدها بسبب <bdi dir="ltr">Source Well Down</bdi>: الوقفة الأقل من يوم بترجع مع أول مصدر يرجع، ولو يوم أو أكتر الآبار بتفضل واقفة لحد ما الفني يقول إن الحقن رجع (بعد ما عينات الـ turbidity تبقى accepted).</p>`;
    for (const sid of n.srcIds) {
      if (done.has(sid)) continue;
      const mem = membersOf(n, sid); mem.forEach(y => done.add(y));
      const run = n.runOf(mem[0]), injs = n.inj.filter(i => mem.includes(i[3]));
      h += `<section class="sec netg"><h3>${mem.length > 1 ? 'مصادر على نفس الآبار' : `<bdi dir="ltr">${esc(nm(sid))}</bdi>`} <small>${injs.length ? root.L.cntWord(injs.length, 'بير حقن', 'بيرين حقن', 'آبار حقن', 'بير حقن') : 'مفيش آبار حقن'}</small></h3>`;
      for (const y of mem) {
        const on = run.includes(y), w = A.WBY[y];
        h += `<div class="nsrc${mem.length > 1 && on ? ' on' : ''}"><span class="nm"><b dir="ltr">${esc(nm(y))}</b> ${w ? A.tchip(w.t) : ''}<small>Design ${n.cap(y) ? Number(n.cap(y)).toLocaleString('en') + ' BWPD' : '—'}${mem.length > 1 && !on ? ' · احتياطي' : ''}</small></span>
          ${mem.length > 1 ? (on ? (run.length > 1 ? `<button class="btn sm" data-act="xnoff" data-s="${esc(y)}">خليه احتياطي</button>` : '<span class="tag up">شغال</span>') : `<button class="btn sm pen" data-act="xnrun" data-s="${esc(y)}">شغّله</button>`) : ''}<button class="btn sm" data-act="xncap" data-s="${esc(y)}">تعديل</button></div>`;
      }
      h += injs.length ? injs.map(([iid]) => `<div class="irow nini"><span class="nm" dir="ltr">${esc(nm(iid))}</span><button class="btn sm" data-act="xnmove" data-i="${esc(iid)}">انقل</button></div>`).join('') : '';
      h += `<div class="btns" style="margin-top:8px"><button class="btn sm" data-act="xninj" data-s="${esc(mem[0])}">+ بير حقن</button><button class="btn sm" data-act="xnnew" data-s="${esc(mem[0])}">+ مصدر تاني على نفس الآبار</button></div></section>`;
    }
    h += `<button class="btn pen wide" style="margin-top:12px" data-act="xnnew">+ مصدر جديد</button>`;
    return h + '</main>' + A.tabs('settings');
  }
  // a source: a water treatment unit or a WSW well not on the network, its design, and the source it is tied to (same injectors)
  function newSrcBox(tie) {
    const A = X(), n = netNow(), free = freeSources(n), others = n.srcIds.filter(y => !tie || !membersOf(n, tie).includes(y));
    if (!free.length && !tie) return A.toast('مفيش بير WSW أو WTU مش على الشبكة. ضيف الوحدة الأول على إنها بير جديد نوعه WTU من «الآبار والإعدادات»');
    const opts = (tie ? others.map(y => `<option value="s:${esc(y)}">${esc(nm(y))} (مصدر على الشبكة)</option>`) : []).concat(free.map(w => `<option value="w:${esc(w.id)}">${esc(w.n)} · ${w.t}</option>`)).join('');
    if (!opts) return A.toast('مفيش مصدر تاني تربطه');
    A.modal(`<h3>${tie ? `مصدر تاني على نفس آبار <bdi dir="ltr">${esc(nm(tie))}</bdi>` : 'مصدر جديد'}</h3>
      <label class="lab">المصدر</label><select class="in" id="xns">${opts}</select>
      <div id="xnc"><label class="lab" style="margin-top:10px">Design <em class="mute">BWPD</em></label><input class="in" id="xncv" inputmode="decimal" dir="ltr"></div>
      ${tie ? `<p class="mute" style="margin:10px 0 0">هيتضاف «احتياطي». <bdi dir="ltr">${esc(n.runOf(tie).map(nm).join(' / '))}</bdi> هيفضل شغال، وبعدين تقدر تشغّله بداله أو معاه.</p>` : `<p class="mute" style="margin:10px 0 0">لو الوحدة مش في القايمة ضيفها الأول كبير جديد نوعه WTU. بعد ما تضيف المصدر ضيفله آبار الحقن.</p>`}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="xnnewok" data-s="${esc(tie || '')}">حفظ</button></div>`);
    const sync = () => { const v = $('#xns').value; $('#xnc').hidden = v.startsWith('s:'); }; $('#xns').onchange = sync; sync();
  }
  function newSrcOk(tie) {
    const A = X(), v = $('#xns').value; if (!v) return;
    const id = v.slice(2), isNew = v.startsWith('w:'), cap = A.L.toNum(A.L.normNum($('#xncv') ? $('#xncv').value : ''));
    wfxSet(x => {
      if (isNew) { x.ns = x.ns || {}; x.ns[id] = cap || 0; }
      if (!tie) return;
      x.g = x.g || {}; const n0 = WF().net(X().SEED.wf, x, isW);
      const old = n0.group(id); if (old) { const G = x.g[old]; G.m = G.m.filter(y => y !== id); const r = (Array.isArray(G.r) ? G.r : [G.a]).filter(q => G.m.includes(q)); G.r = r.length ? r : G.m.slice(0, 1); G.a = G.r[0]; if (G.m.length < 2) delete x.g[old]; }
      const gk = n0.group(tie) || 'g' + A.uid();
      if (!x.g[gk]) x.g[gk] = { m: [tie], r: [tie], a: tie };
      if (!x.g[gk].m.includes(id)) x.g[gk].m.push(id);
    }, tie ? 'ربط مصدر على نفس الآبار' : 'مصدر جديد', tie ? `${nm(id)} مع ${nm(tie)}` : nm(id) + (cap ? ` · Design ${cap}` : ''));
  }
  // a standby source runs: instead of the running ones, or with them (together on the same injectors)
  const setRun = (g, r) => x => { x.g[g].r = r; x.g[g].a = r[0]; };
  function runBox(y) {
    const A = X(), n = netNow(), g = n.group(y); if (!g) return;
    const cur = n.runOf(y); if (cur.includes(y)) return; const cn = cur.map(nm).join(' / ');
    A.modal(`<h3>تشغّل <bdi dir="ltr">${esc(nm(y))}</bdi></h3><p style="margin:0 0 4px">الشغال دلوقتي: <b dir="ltr">${esc(cn)}</b></p>
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn" data-act="xnrunw" data-s="${esc(y)}">معاه${cur.length > 1 ? 'م' : ''} (مع بعض)</button><button class="btn pen" data-act="xnruni" data-s="${esc(y)}">بداله${cur.length > 1 ? 'م' : ''}</button></div>`);
  }
  function runOk(y, withOthers) {
    const n = netNow(), g = n.group(y); if (!g) return; const cur = n.runOf(y), mem = membersOf(n, y);
    const r = withOthers ? mem.filter(q => cur.includes(q) || q === y) : [y];
    wfxSet(setRun(g, r), 'المصادر الشغالة', r.map(nm).join(' + ') + (withOthers ? '' : ` بدل ${cur.map(nm).join(' / ')}`));
  }
  function offBox(y) {
    const A = X(), n = netNow(), g = n.group(y); if (!g) return; const cur = n.runOf(y); if (cur.length < 2 || !cur.includes(y)) return;
    A.confirmBox(`تخلي ${nm(y)} احتياطي؟ هيفضل شغال ${cur.filter(q => q !== y).map(nm).join(' و')}.`, 'أيوه', () => wfxSet(setRun(g, cur.filter(q => q !== y)), 'مصدر احتياطي', nm(y)));
  }
  function capBox(y) {
    const A = X(), n = netNow(), x = A.S.cfg.wfx || {}, added = !!(x.ns && x.ns[y] != null), g = n.group(y), homeOf = n.inj.filter(i => i[3] === y).length;
    A.modal(`<h3><bdi dir="ltr">${esc(nm(y))}</bdi></h3><label class="lab">Design <em class="mute">BWPD</em></label><input class="in" id="xncv" inputmode="decimal" dir="ltr" value="${esc(n.cap(y) || '')}">
      <div class="btns" style="margin-top:14px">${g ? `<button class="btn" data-act="xnfree" data-s="${esc(y)}">فكّه من الربط</button>` : ''}${added && !g && !homeOf ? `<button class="btn danger" data-act="xndel" data-s="${esc(y)}">شيله من الشبكة</button>` : ''}<button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="xncapok" data-s="${esc(y)}">حفظ</button></div>`);
  }
  function capOk(y) {
    const A = X(), v = A.L.toNum(A.L.normNum($('#xncv').value)); if (v == null || v < 0) return A.toast('اكتب رقم');
    wfxSet(x => { if (x.ns && x.ns[y] != null) x.ns[y] = v; else { x.d = x.d || {}; x.d[y] = v; } }, 'Design', `${nm(y)} ${v}`);
  }
  function freeSrc(y) {
    const A = X(); A.closeModal();
    A.confirmBox(`تفك ${nm(y)} من الربط؟ هيبقى مصدر لوحده بآبار الحقن بتاعته بس.`, 'فكّه', () => wfxSet(x => {
      for (const k in x.g || {}) { const G = x.g[k]; if (!G.m.includes(y)) continue; G.m = G.m.filter(q => q !== y); const r = (Array.isArray(G.r) ? G.r : [G.a]).filter(q => G.m.includes(q)); G.r = r.length ? r : G.m.slice(0, 1); G.a = G.r[0]; if (G.m.length < 2) delete x.g[k]; }
    }, 'فك ربط مصدر', nm(y)));
  }
  function delSrc(y) { const A = X(); A.closeModal(); A.confirmBox(`تشيل ${nm(y)} من الشبكة؟`, 'شيله', () => wfxSet(x => { if (x.ns) delete x.ns[y]; if (x.d) delete x.d[y]; }, 'شيل مصدر', nm(y))); }
  // an injector to another source, or off the network
  function moveBox(iid) {
    const A = X(), n = netNow(), done = new Set(), cur = n.home[iid], opts = [];
    for (const sid of n.srcIds) { if (done.has(sid)) continue; const mem = membersOf(n, sid); mem.forEach(y => done.add(y)); opts.push(`<option value="${esc(mem[0])}" ${mem.includes(cur) ? 'selected' : ''}>${esc(mem.map(nm).join(' / '))}</option>`); }
    A.modal(`<h3><bdi dir="ltr">${esc(nm(iid))}</bdi>: بياخد من</h3><select class="in" id="xnm">${opts.join('')}<option value="">مش على الشبكة</option></select>
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="xnmoveok" data-i="${esc(iid)}">حفظ</button></div>`);
  }
  function moveOk(iid) {
    const A = X(), to = $('#xnm').value, seed = (A.SEED.wf.inj.find(r => r[0] === iid) || [])[1];
    wfxSet(x => { x.f = x.f || {}; if (to === seed || (!to && !seed)) delete x.f[iid]; else x.f[iid] = to; }, 'نقل بير حقن', `${nm(iid)} ← ${to ? nm(to) : 'مش على الشبكة'}`);
  }
  function injBox(sid) {
    const A = X(), n = netNow(), on = new Set(n.inj.map(i => i[0]));
    const ws = A.WELLS.filter(w => w.t === 'WIW' && !on.has(w.id)).sort((a, b) => A.L.natural(a.n, b.n));
    if (!ws.length) return A.toast('كل آبار الحقن على الشبكة. تنقل بير من مصدر لمصدر بـ «انقل»');
    A.modal(`<h3>آبار حقن على <bdi dir="ltr">${esc(membersOf(n, sid).map(nm).join(' / '))}</bdi></h3><div class="kml">${ws.map(w => `<label class="kmrow"><input type="checkbox" data-xni="${esc(w.id)}"><span><b dir="ltr">${esc(w.n)}</b><small>${esc((A.areaOf(w.a) || {}).n || '')}${w.hid ? ' · مخفي' : ''}</small></span></label>`).join('')}</div>
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="xninjok" data-s="${esc(sid)}">ضيف</button></div>`);
  }
  function injOk(sid) {
    const ids = [...document.querySelectorAll('[data-xni]:checked')].map(el => el.dataset.xni); if (!ids.length) return X().toast('علّم على بير');
    wfxSet(x => { x.f = x.f || {}; for (const id of ids) x.f[id] = sid; }, 'آبار حقن على مصدر', `${ids.map(nm).join('، ')} ← ${nm(sid)}`);
  }

  /* an injector stops with its running source. Called by the app for every stop a person writes, changes or deletes ('e|id'),
     before it goes out. The injectors' stops are the app's own (X.put); one the technician changes or ends is his (own). */
  function evMarked(id) {
    const A = X(), S = A.S; if (!A || !WF() || !A.SEED.wf) return;
    const i = findEv(S.dt, id), e = i < 0 ? null : S.dt[i];
    if (e && e.lk) { e.own = 1; return; }
    if (!e && id.includes('~')) {   // he deleted an injector's stop: it doesn't come back when the source's stop changes
      const k = id.indexOf('~'), j = findEv(S.dt, id.slice(0, k)), w = id.slice(k + 1);
      if (j >= 0 && !(S.dt[j].nx || []).includes(w)) { S.dt[j].nx = (S.dt[j].nx || []).concat(w); A.put('e|' + S.dt[j].id); }
      return;
    }
    const n = netNow(); if (e && !n.srcIds.includes(e.w)) return;
    const r = WF().linked(S.dt, e, n, id, Date.now(), nm);
    for (const x of r.put) { A.hold('e|' + x.id); const j = findEv(S.dt, x.id); if (j < 0) S.dt.push(x); else S.dt[j] = x; A.put('e|' + x.id); }
    if (r.del.length) { const del = new Set(r.del); S.dt = S.dt.filter(x => !del.has(x.id)); for (const k of del) A.put('e|' + k); }
  }
  // the area: the injectors still stopped by a source that ran again after a day or more, the technician says when injection is back
  function srcBanner(a, d) {
    const A = X(); if (!WF() || d !== A.curDay() || !A.editable()) return '';
    // in the injectors' area and in the source's (the one who ran it again knows about the samples)
    const ids = new Set(A.WELLS.filter(w => w.a === a.id && !w.hid).map(w => w.id)), ws = WF().waiting(A.S.dt).filter(q => isW(q.e.w) && (ids.has(q.e.w) || ids.has(q.x.w))); if (!ws.length) return '';
    const by = new Map(); for (const q of ws) { if (!by.has(q.x.id)) by.set(q.x.id, { x: q.x, ue: q.ue, s: q.e.s, o: q.e.o, l: [] }); by.get(q.x.id).l.push(q.e); }
    return [...by.values()].map(({ x, ue, s, o, l }) => `<div class="banner info nsb"><p style="margin:0 0 8px">${String(o || '').includes(' / ') ? `المصادر <b dir="ltr">${esc(o)}</b> رجعت تشتغل` : `<b dir="ltr">${esc(o || nm(x.w))}</b> رجع اشتغل`} ${A.hmA(ue)} بعد وقفة ${A.durTxt(ue - s)}. آبار الحقن دي لسه واقفة لحد ما عينات الـ turbidity تبقى accepted. لما الحقن يرجع في بير دوس عليه:</p>
      <div class="btns">${l.map(e => `<button class="btn sm pen" data-act="jup" data-w="${esc(e.w)}"><bdi dir="ltr">${esc(nm(e.w))}</bdi> · الحقن رجع</button>`).join('')}</div></div>`).join('');
  }

  // ================= the area tabs, the follow-up sections, the admin's tabs =================
  const AT = [['wells', 'الآبار'], ['press', 'المانيفولد'], ['diesel', 'الديزل والكيميكال']];
  const FS = [['staff', 'الأفراد'], ['smp', 'عينات اليوم'], ['maint', 'صيانات اليوم'], ['work', 'شغل على الآبار'], ['tasks', 'مهام مطلوبة'], ['need', 'محتاج يتقفل النهارده'], ['stopped', 'الآبار الواقفة'], ['back', 'وقفت ورجعت تشتغل النهارده'],
    ['downs', 'الواقفة من يوم وأكتر والمتقطعة'], ['today', 'وقفات النهارده (المهندس)'], ['hours', 'ساعات التشغيل (المهندس)']];
  const TB = () => X().S.cfg.tabs || {};
  // the app's own area tabs: the three of every area, and those of one area: the methanol points (meoh.js). (pbox.js's pressures are inside their manifold's card, not here)
  // [key, name, area]: the tabs of one area only
  const MH = () => (root.MEOH && root.MEOH.area() ? [['meoh', 'الميثانول', root.MEOH.area()]] : []);
  const areaAT = aid => AT.concat(MH().filter(x => x[2] === aid)).map(x => x[0]);
  const cdefs = () => (TB().c || []).filter(t => t && t.id && Array.isArray(t.it));
  const cdef = id => cdefs().find(t => t.id === id);
  const customs = aid => cdefs().filter(t => !(t.ar || []).length || t.ar.includes(aid));
  function sorted(keys, conf) { const o = (conf && conf.o) || []; const pos = k => { const i = o.indexOf(k); return i < 0 ? 1000 + keys.indexOf(k) : i; }; return keys.slice().sort((x, y) => pos(x) - pos(y)); }
  function shown(keys, conf, fixed) { const hd = new Set(((conf && conf.h) || []).filter(k => k !== fixed)); return sorted(keys, conf).filter(k => !hd.has(k)); }
  const areaKeys = aid => shown(areaAT(aid).concat(customs(aid).map(t => 'c:' + t.id)), TB().a, 'wells');
  const tabOk = (aid, k) => k === 'dt' || areaKeys(aid).includes(k) ? k : 'wells';
  const cvKey = (aid, tid, iid) => `${aid}~${tid}~${iid}`;
  function cvals(d, aid, t) { const D = X().S.days[d], cv = (D && D.cv) || {}, o = {}; for (const i of t.it) { const x = cv[cvKey(aid, t.id, i.id)]; if (x && x.v != null && x.v !== '') o[i.id] = x.v; } return o; }
  // the area's tab tiles in the admin's order: T = the app's tiles, tile(k, label, big, sub) makes one
  function areaTabs(a, d, T, tile) {
    return areaKeys(a.id).map(k => {
      if (T[k] != null) return T[k];
      const t = cdef(k.slice(2)); if (!t) return '';
      const n = t.it.length, f = Object.keys(cvals(d, a.id, t)).length; return tile(k, esc(t.n), n ? `${f}/${n}` : '—', '');
    }).join('');
  }
  function customTab(a, d, tid) {
    const A = X(), t = cdef(tid); if (!t) return '<p class="empty">التابة دي اتمسحت</p>';
    const v = cvals(d, a.id, t), ro = A.editable() ? '' : 'disabled';
    let h = `<section class="sec"><h3>${esc(t.n)} <small>${esc(A.arDay(d))}</small></h3>`;
    h += t.it.length ? t.it.map(i => `<div class="irow"><span class="nm">${esc(i.n)}${i.u ? `<small dir="ltr">${esc(i.u)}</small>` : ''}</span><input class="in cvin" data-cv="${esc(t.id)}" data-ci="${esc(i.id)}" data-a="${esc(a.id)}" value="${esc(v[i.id] ?? '')}" ${ro} autocomplete="off"></div>`).join('') : '<p class="empty">مفيش خانات في التابة دي</p>';
    return h + `</section><button class="btn wa wide" style="margin-top:10px" data-act="xcshare" data-t="${esc(t.id)}" data-a="${esc(a.id)}">${A.ic('share')} ابعت ${esc(t.n)}</button>`;
  }
  function cvSave(el) {
    const A = X(), d = A.viewDay(); if (!A.editable()) return;
    const t = cdef(el.dataset.cv), it = t && t.it.find(i => i.id === el.dataset.ci), aid = el.dataset.a; if (!it) return;
    let v = String(el.value || '').trim(); if (/^[\s٠-٩۰-۹0-9.,٫،\-]+$/.test(v)) v = A.L.normNum(v, /mm/i.test(it.u || '')); el.value = v;
    const S = A.S, D = S.days[d] || (S.days[d] = { r: {}, d: {}, p: {}, c: {} }); D.cv = D.cv || {};
    const k = cvKey(aid, t.id, it.id), old = D.cv[k] ? D.cv[k].v : ''; if (old === v) return;
    if (v === '') delete D.cv[k]; else D.cv[k] = Object.assign({ v }, A.stampBy());
    A.mark(`cv|${d}|${k}`); A.audit(aid, (A.areaOf(aid) || {}).n || aid, `${t.n} · ${it.n}`, old, v, d); A.save(); A.toast('اتحفظ');
  }
  function cshare(aid, tid) {
    const A = X(), t = cdef(tid), a = A.areaOf(aid), d = A.viewDay(); if (!t || !a) return;
    const v = cvals(d, aid, t);
    A.shareText(`*${t.n}* · ${a.n}\n${A.arDay(d)}\n\n` + t.it.map(i => `${i.n}: ${v[i.id] != null ? v[i.id] + (i.u ? ' ' + i.u : '') : '—'}`).join('\n'), 'ابعت ' + t.n);
  }
  // the follow-up: parts = [[key, html]] in the app's order -> the admin's order, without the hidden ones
  const orderSecs = parts => { const m = new Map(parts); return shown(parts.map(p => p[0]), TB().f).map(k => m.get(k)).join(''); };

  // The server refuses a `tb` record whose JSON.stringify(d) is over 48,990 characters (core/keys.ts capOf, Code.gs capOf_) and the phone is never told (sync.js clears `dirty` for a
  // denied record too), so a record over the cap would stay on the admin's phone only. `tb` goes on the wire as `d` unchanged and the server only ever removes characters from it,
  // so this length is >= the server's: 48,000 leaves 990 under the cap. A change that makes the record bigger AND ends over TB_CAP is refused; one that does not make it bigger always
  // goes (an admin already over the cap can still delete a tab, shrink one, un-hide or reset). The second change to main's file here (docs/migration/ADMX-EXCEPTION.md).
  const TB_CAP = 48000;
  function tbSet(fn, what) {
    const A = X(), S = A.S, x = clone(S.cfg.tabs), was = JSON.stringify(x).length; fn(x);
    const grew = JSON.stringify(x).length > was, nx = Object.assign(x, A.stampBy(), { at: Date.now() });   // (grew is measured before the stamp: a longer name in byn is not growth)
    if (grew && JSON.stringify(nx).length > TB_CAP) return A.toast('التابات كتير ومش هتتحفظ. امسح تابة أو قلّل الخانات');   // (the box stays open: nothing below runs)
    S.cfg.tabs = nx; A.mark('tb');
    A.audit('tabs', 'التابات والأقسام', what, '', '', A.curDay()); A.save(); A.closeModal(); A.render();
  }
  function vTabs() {
    const A = X(); if (!A.isAdmin()) return A.top('التابات والأقسام', '', 'admin') + '<main class="wrap"><p class="empty">للأدمن بس</p></main>' + A.tabs('settings');
    const tb = TB(), cs = cdefs(), lab = k => k.startsWith('c:') ? esc((cdef(k.slice(2)) || {}).n || '') : esc((AT.concat(MH(), FS).find(x => x[0] === k) || [, k])[1]);
    const list = (kind, keys, conf, fixed) => keys.map((k, i) => { const hid = ((conf || {}).h || []).includes(k) && k !== fixed;
      return `<div class="tbrow${hid ? ' off' : ''}"><span class="nm">${lab(k)}${k.startsWith('c:') ? ' <span class="tag">جديدة</span>' : MH().some(x => x[0] === k) ? ` <span class="tag">${esc((A.areaOf(MH().find(x => x[0] === k)[2]) || {}).n || '')} بس</span>` : ''}</span>
        <button class="ib3" data-act="xtmv" data-k="${kind}" data-v="${esc(k)}" data-d="-1" ${i ? '' : 'disabled'} aria-label="لفوق">↑</button><button class="ib3" data-act="xtmv" data-k="${kind}" data-v="${esc(k)}" data-d="1" ${i < keys.length - 1 ? '' : 'disabled'} aria-label="لتحت">↓</button>
        ${k === fixed ? '<span class="tag">دايمًا ظاهرة</span>' : `<button class="btn sm${hid ? '' : ' pen'}" data-act="xthide" data-k="${kind}" data-v="${esc(k)}">${hid ? 'مخفية' : 'ظاهرة'}</button>`}</div>`; }).join('');
    const ak = sorted(AT.concat(MH()).map(x => x[0]).concat(cs.map(t => 'c:' + t.id)), tb.a), fk = sorted(FS.map(x => x[0]), tb.f);
    let h = A.top('التابات والأقسام', 'الأدمن', 'admin') + '<main class="wrap">';
    h += `<section class="sec"><h3>تابات المنطقة <small>بالترتيب ده عند الكل</small></h3>${list('a', ak, tb.a, 'wells')}</section>`;
    h += `<section class="sec"><h3>أقسام المتابعة <small>في «المتابعة» بتاعة كل منطقة</small></h3>${list('f', fk, tb.f, '')}<p class="mute" style="margin:8px 0 0">آخر قسمين بيظهروا للمهندس والأدمن بس.</p></section>`;
    h += `<section class="sec"><h3>تابات جديدة <small>${cs.length}</small></h3><p class="mute" style="margin:0 0 8px">تابة فيها خانات الفني بيملاها كل يوم (زي الديزل والكيميكال)، بتوصل لكل الموبايلات، وفيها زرار يبعتها واتساب.</p>
      ${cs.map(t => `<div class="irow"><span class="nm">${esc(t.n)}<small>${root.L.cellsWord(t.it.length)} · ${(t.ar || []).length ? t.ar.map(x => esc((A.areaOf(x) || {}).n || x)).join('، ') : 'كل المناطق'}</small></span><button class="btn sm" data-act="xctedit" data-t="${esc(t.id)}">تعديل</button></div>`).join('')}
      <button class="btn pen wide" style="margin-top:8px" data-act="xctedit">+ تابة جديدة</button></section>`;
    if ((tb.a && ((tb.a.o || []).length || (tb.a.h || []).length)) || (tb.f && ((tb.f.o || []).length || (tb.f.h || []).length))) h += `<button class="btn wide" style="margin-top:12px" data-act="xtreset">رجّع الترتيب والظهور الافتراضي</button>`;
    return h + '</main>' + A.tabs('settings');
  }
  function tabMove(kind, k, dir) {
    const tb = TB(), keys = kind === 'a' ? sorted(AT.concat(MH()).map(x => x[0]).concat(cdefs().map(t => 'c:' + t.id)), tb.a) : sorted(FS.map(x => x[0]), tb.f);
    const i = keys.indexOf(k), j = i + dir; if (i < 0 || j < 0 || j >= keys.length) return;
    [keys[i], keys[j]] = [keys[j], keys[i]];
    tbSet(x => { x[kind] = x[kind] || {}; x[kind].o = keys; }, 'ترتيب ' + (kind === 'a' ? 'تابات المنطقة' : 'أقسام المتابعة'));
  }
  function tabHide(kind, k) {
    if (k === 'wells') return;
    tbSet(x => { x[kind] = x[kind] || {}; const h = new Set(x[kind].h || []); if (h.has(k)) h.delete(k); else h.add(k); x[kind].h = [...h]; }, 'إظهار وإخفاء ' + (kind === 'a' ? 'تابات المنطقة' : 'أقسام المتابعة'));
  }
  function ctBox(id) {
    const A = X(), t = id ? cdef(id) : null;
    A.modal(`<h3>${t ? 'تعديل تابة' : 'تابة جديدة'}</h3><label class="lab">اسم التابة</label><input class="in" id="ctn" value="${esc(t ? t.n : '')}" placeholder="مثلًا: الكيميكال اليومي" maxlength="40">
      <label class="lab" style="margin-top:10px">الخانات <em class="mute">كل خانة في سطر: الاسم | الوحدة</em></label><textarea class="in" id="cti" rows="6" placeholder="Corrosion inhibitor | L&#10;Scale inhibitor | L">${esc(t ? t.it.map(i => i.n + (i.u ? ' | ' + i.u : '')).join('\n') : '')}</textarea>
      <label class="lab" style="margin-top:10px">المناطق <em class="mute">من غير اختيار: كل المناطق</em></label><div class="ctar">${A.SEED.areas.map(a => `<label class="ctak"><input type="checkbox" data-ca="${esc(a.id)}" ${t && (t.ar || []).includes(a.id) ? 'checked' : ''}> ${esc(a.n)}</label>`).join('')}</div>
      <div class="btns" style="margin-top:14px">${t ? `<button class="btn danger" data-act="xctdel" data-t="${esc(t.id)}">امسح</button>` : ''}<button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="xctok" data-t="${esc(t ? t.id : '')}">حفظ</button></div>`);
  }
  function ctOk(id) {
    const A = X(), n = ($('#ctn').value || '').trim().slice(0, 40); if (!n) return A.toast('اكتب اسم التابة');
    const old = id ? cdef(id) : null, used = new Set();
    const it = ($('#cti').value || '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 40).map(l => {
      const [a, ...u] = l.split('|'), name = a.trim().slice(0, 60), unit = u.join('|').trim().slice(0, 20);
      const was = old && old.it.find(i => i.n === name && !used.has(i.id)); const iid = was ? was.id : 'i' + A.uid(); used.add(iid);
      return Object.assign({ id: iid, n: name }, unit ? { u: unit } : {});
    }).filter(i => i.n);
    if (!it.length) return A.toast('اكتب خانة واحدة على الأقل');
    if (cdefs().some(t => t.id !== id && t.n === n)) return A.toast('فيه تابة بالاسم ده');
    const ar = [...document.querySelectorAll('[data-ca]:checked')].map(el => el.dataset.ca);
    tbSet(x => { x.c = (x.c || []).filter(t => t.id !== id); const t = { id: id || 't' + A.uid(), n, it, ar }; if (old) x.c.splice((TB().c || []).findIndex(q => q.id === id), 0, t); else x.c.push(t); }, (old ? 'تعديل تابة ' : 'تابة جديدة ') + n);
  }
  function ctDel(id) {
    const A = X(), t = cdef(id); if (!t) return; A.closeModal();
    // (one of the two changes to main's file in the merge into migration/supabase: the backend's name goes through the app's BKW, a Supabase app says «السيرفر»; the other is TB_CAP in tbSet)
    A.confirmBox(`تمسح تابة «${t.n}»؟ ${A.BKW('اللي اتكتب فيها قبل كده بيفضل في الشيت.')}`, 'امسح', () => tbSet(x => { x.c = (x.c || []).filter(q => q.id !== id); if (x.a) { x.a.o = (x.a.o || []).filter(k => k !== 'c:' + id); x.a.h = (x.a.h || []).filter(k => k !== 'c:' + id); } }, 'مسح تابة ' + t.n));
  }

  // ================= the wells' places from KML / KMZ / GPX =================
  let KM = null;   // { name, res: KMLX.match, n: points, out, dup, sm: Set, sf: Set, fa: {i: area}, ft: {i: type} }
  function vKml() {
    const A = X(); if (!A.isAdmin()) return A.top('مواقع الآبار', '', 'admin') + '<main class="wrap"><p class="empty">للأدمن بس</p></main>' + A.tabs('settings');
    let h = A.top('مواقع الآبار', 'من ملف KML أو GPX', 'admin') + '<main class="wrap">';
    h += `<div class="card"><p style="margin:0 0 10px">اختار ملف Google Earth <bdi dir="ltr">(KML / KMZ)</bdi> أو ملف GPS <bdi dir="ltr">(GPX)</bdi>. البرنامج بيقارن أسامي النقط بالآبار اللي عنده: يوريك الآبار الجديدة واللي مكانها اتغير، ومفيش حاجة بتتغير غير اللي تعلّم عليه.</p>
      <label class="btn pen wide">${A.ic('dl')} اختار الملف<input type="file" id="kmf" hidden></label>${KM ? `<p class="mute" style="margin:10px 0 0"><bdi dir="ltr">${esc(KM.name)}</bdi>: ${KM.n} نقطة${KM.out ? ` · ${KM.out} برا المنطقة` : ''}${KM.dup ? ` · ${KM.dup} اسم متكرر` : ''} · ${root.L.cntWord(KM.res.same, 'بير واحد مكانه', 'بيرين مكانهم', 'آبار مكانهم', 'بير مكانهم')} زي ما هو</p>` : ''}</div>`;
    if (!KM) return h + '</main>' + A.tabs('settings');
    const { moved, fresh } = KM.res, an = id => esc((A.areaOf(id) || {}).n || '');
    h += `<section class="sec"><h3>مكانها اتغير <small>${moved.length}</small></h3>`;
    h += moved.length ? `<button class="linkbtn" data-act="xkmall" data-k="m">${KM.sm.size === moved.length ? 'شيل العلامات' : 'علّم على الكل'}</button>` + moved.map((x, i) => `<label class="kmrow"><input type="checkbox" data-km="m" data-i="${i}" ${KM.sm.has(i) ? 'checked' : ''}><span><b dir="ltr">${esc(x.w.n)}</b><small>${an(x.w.a)} · ${x.m == null ? 'ملوش مكان في البرنامج' : `بعيد ${x.m.toLocaleString('en')} متر عن مكانه في البرنامج`}</small></span></label>`).join('') : '<p class="empty">مفيش</p>';
    h += `</section><section class="sec"><h3>آبار جديدة <small>${fresh.length}</small></h3>`;
    h += fresh.length ? `<p class="mute" style="margin:8px 14px 0">مش موجودين في البرنامج بالاسم ده. اختار المنطقة والنوع للي هتضيفه. لو الاسم مكتوب بشكل تاني عن بير موجود متضيفوش.</p><button class="linkbtn" data-act="xkmall" data-k="f">${KM.sf.size === fresh.length ? 'شيل العلامات' : 'علّم على الكل'}</button>` + fresh.map((x, i) => `<div class="kmrow kmf"><label><input type="checkbox" data-km="f" data-i="${i}" ${KM.sf.has(i) ? 'checked' : ''}> <b dir="ltr">${esc(x.n)}</b></label><small>${x.near ? `أقرب بير: <bdi dir="ltr">${esc(x.near.n)}</bdi> على بعد ${x.near.m.toLocaleString('en')} متر` : ''}</small>
      <div class="two"><select class="in" data-kma="${i}">${A.SEED.areas.map(a => `<option value="${esc(a.id)}" ${(KM.fa[i] ?? x.a) === a.id ? 'selected' : ''}>${esc(a.n)}</option>`).join('')}</select><select class="in" data-kmt="${i}"><option value="">النوع…</option>${A.L.TYPE_ORDER.map(t => `<option value="${t}" ${(KM.ft[i] ?? x.t) === t ? 'selected' : ''}>${t === 'GL' ? 'Gas Lift' : t}</option>`).join('')}</select></div></div>`).join('') : '<p class="empty">مفيش</p>';
    h += `</section><div class="btns" style="margin-top:12px"><button class="btn" data-act="xkmclr">اقفل الملف</button><button class="btn pen" data-act="xkmok" ${KM.sm.size + KM.sf.size ? '' : 'disabled'}>طبّق اللي علّمت عليه (${KM.sm.size + KM.sf.size})</button></div>`;
    return h + '</main>' + A.tabs('settings');
  }
  async function kmlRead(file) {
    const A = X();
    try {
      let text;
      if (/\.kmz$/i.test(file.name) || /zip/.test(file.type)) {
        const get = root.XL.unzip(new Uint8Array(await file.arrayBuffer())), k = (get.names || []).find(x => /\.kml$/i.test(x)); if (!k) return A.toast('مفيش KML جوه الملف ده');
        text = await get(k);
      } else text = await file.text();
      const p = KM_().parse(text); if (!p.pts.length) return A.toast('مفيش نقط آبار في الملف ده');
      KM = { name: file.name, n: p.pts.length, out: p.out, dup: p.dup, res: KM_().match(p.pts, A.WELLS), sm: new Set(), sf: new Set(), fa: {}, ft: {} };
      A.render();
    } catch (e) { A.toast('الملف ده مش KML ولا GPX'); }
  }
  function kmlOk() {
    const A = X(); if (!KM) return;
    const mv = [...KM.sm].map(i => KM.res.moved[i]).filter(Boolean), fr = [...KM.sf].map(i => Object.assign({}, KM.res.fresh[i], { a: KM.fa[i] ?? KM.res.fresh[i].a, t: KM.ft[i] ?? KM.res.fresh[i].t })).filter(Boolean);
    const bad = fr.find(x => !x.t || !A.areaOf(x.a)); if (bad) return A.toast(`اختار النوع والمنطقة لـ ${bad.n}`);
    A.confirmBox(`${mv.length ? `هتغيّر مكان ${root.L.wellsWord(mv.length)}` : ''}${mv.length && fr.length ? ' و' : ''}${fr.length ? `هتضيف ${root.L.cntWord(fr.length, 'بير جديد', 'بيرين جداد', 'آبار جديدة', 'بير جديد')}` : ''}؟`, 'طبّق', () => {
      const S = A.S, key = KM_().key;
      for (const x of mv) A.setEdit(x.w.id, 'll', x.ll);
      let added = 0;
      for (const x of fr) {
        if (A.WELLS.some(w => key(w.n) === key(x.n) || (w.p && key(w.p) === key(x.n)))) continue;
        const id = 'n-' + A.uid(), u = A.me(), near = x.near ? A.WELLS.find(w => w.n === x.near.n && w.a === x.a) : null;
        const o = Math.max(9000, ...A.WELLS.filter(w => w.a === x.a).map(w => w.o || 0)) + 10;
        const w = { id, n: x.n, a: x.a, t: x.t, sec: A.L.TYPES[x.t].n, o, r: A.rAfter(x.a, near ? near.id : '__last', null), add: 1, ll: x.ll, by: S.me, byn: u ? u.name : '', at: Date.now() };
        S.cfg.newWells = S.cfg.newWells || {}; S.cfg.newWells[id] = w; A.mark('nw|' + id);
        A.audit(id, x.n, 'بير جديد', '', `${A.areaOf(x.a).n} · ${x.t} · من ملف ${KM.name}`, A.curDay()); A.rebuildWells(); added++;
      }
      A.save(); KM = null; A.render(); A.toast(`اتغيّر مكان ${mv.length} واتضاف ${added}`);
    });
  }

  // ================= the admin's page: the way in =================
  function adminCard() {
    const A = X(); if (!A.canPlan()) return '';
    const t = (v, i, l) => `<button class="btn admb" data-act="go" data-v="${v}">${A.ic(i)}<span>${l}</span></button>`;
    return `<div class="adm3 admx${A.isAdmin() ? '' : ' one'}">${t('net', 'drop', 'شبكة الحقن')}${A.isAdmin() ? t('kml', 'pin', 'مواقع الآبار من KML') + t('tabsx', 'tabs', 'التابات والأقسام') : ''}</div>`;
  }
  const VIEWS = { net: vNet, kml: vKml, tabsx: vTabs };

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-act]'); if (!b || !X()) return;
    const a = b.dataset.act; if (a[0] !== 'x') return; const A = X(), s = b.dataset.s;
    const net = { xnrun: () => runBox(s), xnrunw: () => runOk(s, true), xnruni: () => runOk(s, false), xnoff: () => offBox(s), xncap: () => capBox(s), xncapok: () => capOk(s), xnfree: () => freeSrc(s), xndel: () => delSrc(s), xnnew: () => newSrcBox(s || ''), xnnewok: () => newSrcOk(s || ''),
      xnmove: () => moveBox(b.dataset.i), xnmoveok: () => moveOk(b.dataset.i), xninj: () => injBox(s), xninjok: () => injOk(s) };
    if (net[a]) return A.canPlan() ? net[a]() : null;
    if (a === 'xcshare') return cshare(b.dataset.a, b.dataset.t);
    if (!A.isAdmin()) return;
    if (a === 'xtmv') return tabMove(b.dataset.k, b.dataset.v, +b.dataset.d);
    if (a === 'xthide') return tabHide(b.dataset.k, b.dataset.v);
    if (a === 'xtreset') return A.confirmBox('ترجّع ترتيب التابات والأقسام وظهورها زي الأول؟ التابات الجديدة بتفضل.', 'رجّع', () => tbSet(x => { delete x.a; delete x.f; }, 'الترتيب الافتراضي'));
    if (a === 'xctedit') return ctBox(b.dataset.t);
    if (a === 'xctok') return ctOk(b.dataset.t);
    if (a === 'xctdel') return ctDel(b.dataset.t);
    if (a === 'xkmall' && KM) { const k = b.dataset.k, L0 = k === 'm' ? KM.res.moved : KM.res.fresh, S0 = k === 'm' ? KM.sm : KM.sf; if (S0.size === L0.length) S0.clear(); else L0.forEach((x, i) => S0.add(i)); return A.render(); }
    if (a === 'xkmclr') { KM = null; return A.render(); }
    if (a === 'xkmok') return kmlOk();
  });
  document.addEventListener('change', e => {
    const t = e.target; if (!t || !t.dataset || !X()) return;
    if (t.dataset.cv) return cvSave(t);
    if (t.id === 'kmf' && t.files && t.files[0]) { const f = t.files[0]; t.value = ''; return kmlRead(f); }
    if (KM && t.dataset.km) { const S0 = t.dataset.km === 'm' ? KM.sm : KM.sf, i = +t.dataset.i; if (t.checked) S0.add(i); else S0.delete(i); const ok = $('[data-act=xkmok]'); if (ok) { ok.disabled = !(KM.sm.size + KM.sf.size); ok.textContent = `طبّق اللي علّمت عليه (${KM.sm.size + KM.sf.size})`; } return; }
    if (KM && t.dataset.kma != null) { KM.fa[+t.dataset.kma] = t.value; return; }
    if (KM && t.dataset.kmt != null) { KM.ft[+t.dataset.kmt] = t.value; return; }
  });

  root.ADMX = { has: v => !!VIEWS[v], view: v => VIEWS[v](), evMarked, srcBanner, areaTabs, tabOk, customTab, orderSecs, adminCard, tbSet, _net: netNow };
})(typeof self !== 'undefined' ? self : this);
