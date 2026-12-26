/* «راجع الميل»: the check of the daily email before it is sent. The engineer opens it from the email's page if he wants to, and the email can be sent without it.
   What it shows is pmail.js's (build().check):
   - what the app does not have for the day (the jobs, Generator PM, the samples, a stop's cause, a well nobody ever read ...). He writes it here, or takes what was there last time.
     Yesterday's words never go in by themselves; what is left without an answer has no line in the email.
   - the readings that go with an earlier day's value, with a box for the day's: written, it is not yellow any more; left alone, it goes as it is, in yellow.
   - the wells that are not in the email yet.
   A reading is written as the well's own for that day (saveReading, setPoint), the cause of a stop on the stop itself, the wells an injector supports in the network (setWfx):
   Avocet and the report take them too. The rest is an answer for the email alone (REPO.config.setMla). The app gives X (window.APPX). */
(function (root) {
  'use strict';
  const X = () => root.APPX, P = () => root.PMAIL;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ltr = s => `<bdi dir="ltr">${esc(s)}</bdi>`;
  const can = () => !!X() && X().canPlan();
  const has = v => v === 'pmc';
  const say = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`;
  const day = d => X().arDay(d).replace(/^[^،,]*[،,]\s*/, '');   // «23 ديسمبر» without the week day
  const LAB = { bbl: 'الحقن (برميل)', hrs: 'ساعات التشغيل' };
  // what is typed and not saved yet: the page is drawn again by a sync, and nothing of it is lost
  let DR = { d: '', v: {} };
  const draft = d => (DR.d === d ? DR : (DR = { d, v: {} })).v;
  const now = (D, k, v) => D[k] !== undefined ? D[k] : v === undefined ? '' : String(v);

  // ---- one question
  const field = (D, k, v, o) => {
    const c = now(D, k, v), t = c === P().NONE ? '' : c, at = `data-pmk="${esc(k)}" dir="ltr" aria-label="${esc(o.l)}" placeholder="${esc(o.ph || '')}"`;
    return o.rows ? `<textarea class="in" rows="${o.rows}" ${at}>${esc(t)}</textarea>` : `<input class="in" ${o.num ? 'inputmode="decimal" ' : ''}${at} value="${esc(t)}">`;
  };
  // «like last time» puts the last words in the box to be changed or kept; «nothing today»: no line in the email, and it is not asked again
  const chips = (D, x) => {
    const none = now(D, x.k, x.v) === P().NONE;
    return `${x.last ? `<p class="mute pmlast">آخر مرة (${esc(day(x.last.d))}): ${ltr(x.last.v)}</p>` : ''}<div class="btns">${x.last ? `<button type="button" class="btn sm" data-act="pmclast" data-k="${esc(x.k)}">زي آخر مرة</button>` : ''}<button type="button" class="btn sm ${none ? 'on' : ''}" aria-pressed="${none}" data-act="pmcnone" data-k="${esc(x.k)}">${none ? '✓ ' : ''}مفيش النهارده</button></div>`;
  };
  function row(D, x) {
    const n = x.n ? ltr(x.n) : ''; let t = '', b = '';
    if (x.t === 'jobs') { t = 'اتعمل إيه على الآبار النهارده؟'; b = field(D, x.k, x.v, { l: 'شغل اليوم', rows: 3, ph: 'WELL-01: What was done.' }) + '<p class="mute pmlast">كل بير في سطر: اسمه، وبعده نقطتين، وبعدهم الشغل.</p>' + chips(D, x); }
    else if (x.t === 'gpm') { t = 'Generator PM على أنهي آبار؟'; b = field(D, x.k, x.v, { l: 'Generator PM' }) + chips(D, x); }
    else if (x.t === 'sample') { const s = x.n === 'O' ? 'الزيت' : 'الديزل'; t = `عينات ${s} اتاخدت من أنهي آبار؟`; b = field(D, x.k, x.v, { l: 'عينات ' + s }) + chips(D, x); }
    else if (x.t === 'words') { t = x.ar ? `${n}: اكتبها بالإنجليزي<br><span class="mute">«${esc(x.ar)}»</span>` : `${n}: اتعمل إيه؟`; b = field(D, x.k, x.v, { l: 'الشغل بالإنجليزي' }); }
    else if (x.t === 'stop') { const c = now(D, x.k, ''); t = `${n}: سبب الوقفة إيه؟${x.ar ? `<br><span class="mute">الفني كتب: «${esc(x.ar)}»</span>` : ''}`; b = `<select class="in" dir="ltr" data-pmk="${esc(x.k)}" aria-label="سبب الوقفة"><option value="">اختار السبب…</option>${reasons(x.w).map(r => `<option ${r === c ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>`; }
    else if (x.t === 'cause') { t = `${n}: ساعاته ناقصة النهارده. إيه السبب؟`; b = field(D, x.k, x.v, { l: 'السبب' }); }
    else if (x.t === 'test') { t = `${n}: بيطلّع كام برميل زيت في اليوم؟<br><span class="mute">مفيش ليه تست في البرنامج، وفرق الزيت محتاجه.</span>`; b = field(D, x.k, x.v, { l: 'برميل زيت في اليوم', num: 1 }); }
    else if (x.t === 'point') { t = `ضغط ${n} كام psi؟`; b = field(D, x.k, x.v, { l: 'psi', num: 1 }); }
    else if (x.t === 'sup') { t = `${n} بيدعم أنهي آبار؟`; b = field(D, x.k, x.v, { l: 'Support for wells' }); }
    else if (x.t === 'read') { t = x.f.some(f => f.l === 'hrs') && x.f.length === 1 ? `${n}: اشتغل كام ساعة؟` : `${n}: محدش قرا دول قبل كده`; b = `<div class="pmnum">${x.f.map(f => `<label><span class="lab">${esc(LAB[f.l] || f.l)}</span>${field(D, f.k, f.v, { l: `${x.n} ${LAB[f.l] || f.l}`, num: 1 })}</label>`).join('')}</div>`; }
    return `<div class="rask pmq"><p>${t}</p>${b}</div>`;
  }
  const lateKey = x => 'lt~' + (x.pt ? x.pt.join('~') : `${x.w}~${x.fld}`);
  const reasons = wid => { const w = X().WBY[wid]; return w ? X().reasonList(w).filter(r => r !== X().L.OTHER && !/^other\b/i.test(r)) : []; };

  function view() {
    const A = X(), d = A.pmDay(), m = A.pmBuild(d), K = m.check, D = draft(d), open = K.ask.filter(P().open), done = K.ask.filter(x => !P().open(x));
    let h = A.top('راجع الميل', ltr(m.subject), 'export').replace('data-act="go" data-v="export"', 'data-act="pmcback"') + '<main class="wrap">';
    if (!K.ask.length && !K.late.length && !K.out.length) return h + '<section class="sec"><p class="empty">الميل كامل: مفيش حاجة ناقصة، وكل القرايات بتاعة النهارده.</p></section></main>' + A.tabs('export');
    if (open.length) h += `<section class="sec"><h3>محتاج ردك <small>${open.length}</small></h3><p class="mute rnote">اللي تسيبه من غير رد مش بينزل في الميل.</p>${open.map(x => row(D, x)).join('')}</section>`;
    if (done.length) h += `<section class="sec"><h3>رديت عليهم <small>${done.length}</small></h3>${done.map(x => row(D, x)).join('')}</section>`;
    if (K.late.length) {
      const by = new Map(); for (const x of K.late) { const k = x.n + '|' + x.d; if (!by.has(k)) by.set(k, { n: x.n, d: x.d, v: [] }); by.get(k).v.push(x); }
      const nil = x => x.v.every(y => +y.v === 0) ? 1 : 0, l = [...by.values()].sort((a, b) => nil(a) - nil(b) || (a.d < b.d ? -1 : a.d > b.d ? 1 : A.L.natural(a.n, b.n)));   // (the wells whose old values are all 0, shut in: at the end)
      h += `<section class="sec"><h3>نازلة بآخر قراية <small>${new Set(K.late.map(x => x.n)).size}</small></h3><p class="mute rnote">متقرتش النهارده، ونازلة في الميل بالأصفر. لو معاك القراية الجديدة اكتبها، والأصفر يروح منها. واللي تسيبه ينزل زي ما هو.</p>${l.map(x => `<div class="rask pmq"><p class="pmold"><b dir="ltr">${esc(x.n)}</b><small>من ${esc(day(x.d))}</small></p><div class="pmnum">${x.v.map(y => `<label><span class="lab">${esc(LAB[y.l] || y.l)} <small>كان ${ltr(typeof y.v === 'number' ? Math.round(y.v * 10) / 10 : y.v)}</small></span>${field(D, lateKey(y), '', { l: `${x.n} ${LAB[y.l] || y.l}`, num: 1 })}</label>`).join('')}</div></div>`).join('')}</section>`;
    }
    if (K.ask.length || K.late.length) h += '<button class="btn pen wide" data-act="pmcok">احفظ وارجع للميل</button>';
    if (K.out.length) h += `<section class="sec"><h3>مش في الميل لسه <small>${K.out.length}</small></h3><p class="mute rnote">${ltr(K.out.join(', '))}: محدش قرا${K.out.length > 1 ? 'هم' : 'ه'} قبل كده. ${K.out.length > 1 ? 'هينزلوا' : 'هينزل'} أول ما يتكتب رقم.</p></section>`;
    return h + '</main>' + A.tabs('export');
  }
  // the line on the email's own page, and the button that opens the check
  function bit(m) {
    const n = m.notes, out = m.check.out, l = [n.open ? `${say(n.open, 'حاجة واحدة محتاجة', 'حاجتين محتاجين', 'حاجات محتاجة', 'حاجة محتاجة')} ردك` : '', n.old ? `قرايات ${n.old === 1 ? 'بير واحد' : n.old === 2 ? 'بيرين' : n.old <= 10 ? n.old + ' آبار' : n.old + ' بير'} نازلة من يوم قبل كده (بالأصفر)` : '', out.length ? `${ltr(out.join(', '))} مش نازل: محدش قراه قبل كده` : ''].filter(Boolean);
    return `<p class="${l.length ? 'hfx' : 'mute'}" style="margin:0 0 8px">${l.length ? l.join('، و') + '.' : 'الميل كامل: مفيش حاجة ناقصة.'}</p>${m.check.ask.length || l.length ? '<button class="btn wide" style="margin:0 0 12px" data-act="pmcgo">راجع الميل قبل ما تبعته (اختياري)</button>' : ''}`;
  }

  function save() {
    const A = X(), d = A.pmDay(), D = draft(d), K = A.pmBuild(d).check, C = root.REPO.config, todo = [], sup = {}, rd = {}; let bad = '';
    const at = (x, fld, v) => { (rd[x.w] = rd[x.w] || {})[fld] = v; }, point = (pt, v) => todo.push(() => root.REPO.field.setPoint({ day: d, pid: pt[0], hd: pt[1], x: v, refn: pt[1] }));
    const num = (v, max) => { const t = A.L.normNum(String(v).replace(/([\d٠-٩])[,،٬](?=[\d٠-٩]{3}(?![\d٠-٩]))/g, '$1')), x = parseFloat(t); return /^\d*\.?\d+$/.test(t) && x <= max ? String(x) : null; };   // (1,500 is a thousand and a half)
    const put = (k, was, v) => { if (v !== (was === undefined ? '' : String(was))) todo.push(() => C.setMla(k, d, v)); };
    for (const x of K.ask) {
      if (x.t === 'read') { for (const f of x.f) { if (D[f.k] === undefined) continue; const t = D[f.k].trim(), v = t ? num(t, f.l === 'hrs' ? 24 : 1e6) : ''; if (v === null) bad = f.l === 'hrs' ? `ساعات ${x.n} من 0 لـ 24` : `اكتب رقم في ${x.n} ${LAB[f.l] || f.l}`; else if (!f.fld) put(f.k, f.v, v); else if (v) at(x, f.fld, v); } continue; }
      if (D[x.k] === undefined) continue; let v = D[x.k].trim();
      if (x.t === 'stop') { if (v) todo.push(() => cause(x, v)); continue; }
      if (x.t === 'sup') { if (v) sup[x.w] = v; continue; }
      if (x.t === 'test' || x.t === 'point') { if (v) v = num(v, 1e6); if (v === null) { bad = `اكتب رقم في ${x.n}`; continue; } }
      if (x.t === 'point') { if (v) point(x.pt, v); continue; }
      if (x.t === 'jobs' && v && v !== P().NONE && !P().jobLines(v).length) { bad = 'شغل اليوم: اكتب اسم البير، وبعده نقطتين، وبعدهم الشغل'; continue; }
      put(x.k, x.v, v);
    }
    for (const x of K.late) {
      const t = (D[lateKey(x)] || '').trim(); if (!t) continue; const v = num(t, 1e6);
      if (v === null) bad = `اكتب رقم في ${x.n} ${LAB[x.l] || x.l}`; else if (x.pt) point(x.pt, v); else at(x, x.fld, v);
    }
    if (bad) return A.toast(bad);
    // the day's readings of a well: added to what it has of that day
    for (const id in rd) todo.push(() => { const w = A.WBY[id], r = ((A.S.days[d] || {}).r || {})[id] || {}; if (w) root.REPO.field.saveReading({ day: d, well: w, v: Object.assign({}, r.v, rd[id]), n: r.n || '', fm: {}, why: 'مراجعة ميل الإنتاج', base: w, now: d === A.curDay(), noscan: w.t === 'WIW' && w.m === A.L.NOSCAN }); });
    todo.forEach(f => f()); if (Object.keys(sup).length) C.setWfx(Object.assign({}, (A.S.cfg.wfx || {}).s || {}, sup));
    DR = { d: '', v: {} }; A.save(); if (root.SYNC) root.SYNC.run(false);
    A.go('pmail', { pmd: d }); A.toast(todo.length || Object.keys(sup).length ? 'اتحفظ، والميل اتعدّل' : 'مفيش حاجة اتغيرت');
  }
  // the stop keeps the technician's own words beside the cause picked (as the stop's own box does: app.js evOk)
  function cause(x, r) {
    const A = X(), e = A.S.dt.find(y => y.id === x.e), w = A.WBY[x.w]; if (!e || !w) return; const span = `${A.hmA(e.s)}-${e.e ? A.hmA(e.e) : 'لسه'}`;
    root.REPO.field.editStop(e.id, { r, o: e.o || (e.r !== r && e.r !== 'Other' ? e.r : ''), s: e.s, e: e.e }, { ref: w.id, refn: w.n, f: 'تعديل وقفة', a: `${e.r} ${span}`, b: `${r} ${span}`, day: A.pmDay() });
  }

  if (root.document && document.addEventListener) {
    document.addEventListener('click', ev => {
      const b = ev.target.closest && ev.target.closest('[data-act]'); if (!b || !can()) return; const A = X(), a = b.dataset.act;
      if (a === 'pmcgo') return A.go('pmc', { pmd: A.pmDay() });
      if (a === 'pmcback') return A.go('pmail', { pmd: A.pmDay() });
      if (a === 'pmcok') return save();
      if (a !== 'pmclast' && a !== 'pmcnone') return;
      const d = A.pmDay(), D = draft(d), x = A.pmBuild(d).check.ask.find(y => y.k === b.dataset.k); if (!x) return;
      if (a === 'pmclast') { if (x.last) D[x.k] = String(x.last.v); } else D[x.k] = now(D, x.k, x.v) === P().NONE ? '' : P().NONE;
      A.render();
    });
    const typed = ev => { const t = ev.target; if (t && t.dataset && t.dataset.pmk && can()) draft(X().pmDay())[t.dataset.pmk] = t.value; };
    document.addEventListener('input', typed); document.addEventListener('change', typed);
  }
  root.PMC = { has, view, bit };
  if (typeof module === 'object' && module.exports) module.exports = root.PMC;
})(typeof window !== 'undefined' ? window : globalThis);
