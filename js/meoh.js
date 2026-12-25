/* The methanol injection points: a tab of one area (SAG). The points are not wells: they have their own list and touch no well, no report of the wells
   and no chemical tank. Every point, every production day: the level of the tank (%), the drums, the pump (running or stopped), the dose (or N/A)
   and a remark. The dose is in gallons a day, or litres a day where the engineer says so (S.cfg.mu, in the `cs` record); a dose keeps the unit it was written in.
   The day's points go out as one picture: in Arabic from a technician, in English from an engineer or the admin.
   The list: SEED.meoh = { a: the area, p: [[id, name], ...] } (private data, in seed.js) until the admin changes it; then his own list is S.cfg.tabs.mp
   = [{id, n}] (in the `tb` record, like his other tabs). An id never changes, so a point renamed keeps its readings.
   A value is a box of the day, the record cv|day|<area>~meoh~<point>.<part>: the sync, the backend and who may write are those of the admin's own tabs. */
(function (root) {
  'use strict';
  const X = () => root.APPX;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PARTS = ['l', 'b', 'p', 'd', 'n'], PART = { l: 'مستوى التانك', b: 'عدد البراميل', p: 'الطلمبة', d: 'الجرعة', n: 'ملاحظة' }, UNIT = { G: 'جالون/يوم', L: 'لتر/يوم' }, UNIT_EN = { G: 'gal/day', L: 'L/day' }, NA = 'N/A', PUMP = { on: 'شغالة', off: 'واقفة' };
  const MAXP = 40, NAMEL = 60, NOTEL = 200;

  const seed = () => (root.SEED && root.SEED.meoh) || null;
  const area = () => { const m = seed(); return m && m.a ? m.a : ''; };
  const on = aid => !!aid && area() === aid;
  function points() {
    const own = (X().S.cfg.tabs || {}).mp;
    if (Array.isArray(own)) return own.filter(p => p && p.id && p.n).map(p => ({ id: String(p.id), n: String(p.n) }));
    return ((seed() || {}).p || []).map(([id, n]) => ({ id, n }));
  }
  const box = (pid, part) => `${area()}~meoh~${pid}.${part}`;
  const cell = (d, pid, part) => { const D = X().S.days[d]; return (D && D.cv && D.cv[box(pid, part)]) || null; };
  const val = (d, pid, part) => { const x = cell(d, pid, part); return x && x.v != null ? String(x.v) : ''; };
  // the unit of a point now, and the one of a dose already written
  const unitOf = pid => (X().S.cfg.mu || {})[pid] === 'L' ? 'L' : 'G';
  const doseUnit = (d, pid) => { const x = cell(d, pid, 'd'); return x && x.v !== NA && (x.u === 'L' || x.u === 'G') ? x.u : unitOf(pid); };
  const row = (d, p) => ({ id: p.id, n: p.n, l: val(d, p.id, 'l'), b: val(d, p.id, 'b'), p: val(d, p.id, 'p'), d: val(d, p.id, 'd'), u: doseUnit(d, p.id), nt: val(d, p.id, 'n') });
  // a point is done when its dose is written (a number or N/A)
  const count = d => { const ps = points(); return { n: ps.length, f: ps.filter(p => val(d, p.id, 'd') !== '').length }; };

  // what the person typed -> { v } to keep, or { err } to say
  function clean(part, text) {
    let v = String(text == null ? '' : text).trim(); const L = X().L;
    if (part === 'n') return { v: v.replace(/\s+/g, ' ').slice(0, NOTEL) };
    if (part === 'p') return PUMP[v] || v === '' ? { v } : { err: 'اختار شغالة أو واقفة' };
    if (v === '') return { v };
    if (part === 'd' && /^n\s*[\/\\.]?\s*a$/i.test(v)) return { v: NA };
    v = L.normNum(v); const x = L.toNum(v);
    if (x == null || x < 0) return { err: 'اكتب رقم' };
    if (part === 'l' && x > 100) return { err: 'المستوى من 0 لـ 100' };
    if (part === 'b' && (x > 999 || Math.round(x) !== x)) return { err: 'عدد البراميل رقم صحيح' };
    if (part === 'd' && x > 100000) return { err: 'الرقم كبير أوي' };
    return { v: String(v) };
  }
  // -> true when it is saved or did not change
  function save(pid, part, text) {
    const A = X(), d = A.viewDay(), p = points().find(q => q.id === pid); if (!A.editable() || !p) return false;
    const c = clean(part, text); if (c.err) { A.toast(c.err); return false; }
    const say = (v, u) => part === 'p' ? PUMP[v] || v : part === 'd' && v && v !== NA && u ? `${v} ${UNIT[u]}` : v;
    if (root.REPO.field.setBox({ day: d, box: box(pid, part), x: c.v, u: part === 'd' && c.v && c.v !== NA ? unitOf(pid) : '', ref: area(), refn: (A.areaOf(area()) || {}).n || area(), f: `ميثانول · ${p.n} · ${PART[part]}`, say })) { A.save(); A.toast('اتحفظ'); }
    return true;
  }

  // ---------------- the tab ----------------
  const who = (d, pid) => { let last = null; for (const k of PARTS) { const x = cell(d, pid, k); if (x && x.t && (!last || x.t > last.t)) last = x; } return last ? `${esc(last.byn || '')}${last.byn ? ' · ' : ''}${esc(X().hmA(last.t))}` : ''; };
  const mark = done => done ? `<i class="mk ok">${X().ic('check')}</i>` : '<i class="mk"></i>';
  function card(d, p, ro) {
    const r = row(d, p), na = r.d === NA;
    return `<div class="mpt" data-mp="${esc(p.id)}"><div class="mph"><b dir="auto">${esc(p.n)}</b><small class="mpw">${who(d, p.id)}</small><span class="mpk">${mark(r.d !== '')}</span></div>
      <div class="mpr"><div class="mpf"><label for="mb-${esc(p.id)}-l">مستوى التانك <em>%</em></label><input class="in" id="mb-${esc(p.id)}-l" data-mb="l" inputmode="decimal" dir="ltr" autocomplete="off" value="${esc(r.l)}" ${ro}></div>
      <div class="mpf"><label for="mb-${esc(p.id)}-b">عدد البراميل</label><input class="in" id="mb-${esc(p.id)}-b" data-mb="b" inputmode="numeric" dir="ltr" autocomplete="off" value="${esc(r.b)}" ${ro}></div></div>
      <div class="mpr pu"><span class="mpl">الطلمبة</span><div class="seg">${['on', 'off'].map(k => `<button type="button" class="${r.p === k ? 'on' : ''}" aria-pressed="${r.p === k}" data-act="xmpu" data-v="${k}" ${ro}>${PUMP[k]}</button>`).join('')}</div></div>
      <div class="mpr pu"><label class="mpl" for="mb-${esc(p.id)}-d">الجرعة <em class="mpu">${UNIT[r.u]}</em></label><span class="mpd"><input class="in" id="mb-${esc(p.id)}-d" data-mb="d" inputmode="decimal" dir="ltr" autocomplete="off" value="${na ? '' : esc(r.d)}" placeholder="${na ? NA : ''}" ${ro}><button type="button" class="btn sm mna${na ? ' pen' : ''}" data-act="xmna" aria-pressed="${na}" dir="ltr" ${ro}>${NA}</button></span></div>
      <input class="in mpn" data-mb="n" autocomplete="off" maxlength="${NOTEL}" placeholder="ملاحظة" aria-label="ملاحظة على ${esc(p.n)}" value="${esc(r.nt)}" ${ro}></div>`;
  }
  function view(a, d) {
    const A = X(), ps = points(), c = count(d), ro = A.editable() ? '' : 'disabled';
    let h = `<section class="sec mps"><h3>نقط حقن الميثانول <small id="mpc">${c.f}/${c.n}</small></h3>${ps.length ? ps.map(p => card(d, p, ro)).join('') : '<p class="empty">مفيش نقط لسه</p>'}</section>`;
    if (ps.length) h += `<button class="btn wa wide" style="margin-top:12px" data-act="xmshare">${A.ic('share')} ابعت صورة الميثانول</button>`;
    if (A.canWells()) h += `<div class="btns" style="margin-top:8px">${ps.length ? '<button class="btn" data-act="xmunit">وحدة الجرعة</button>' : ''}${A.isAdmin() ? '<button class="btn" data-act="xmedit">عدّل النقط</button>' : ''}</div>`;
    return h;
  }
  // after a change only the point's own marks are redrawn: the next box the person already tapped keeps its focus and the keyboard
  function patch(el, pid) {
    const d = X().viewDay(), r = row(d, { id: pid, n: '' }), na = r.d === NA, c = count(d);
    const di = el.querySelector('[data-mb=d]'), b = el.querySelector('[data-act=xmna]');
    if (document.activeElement !== di || na) di.value = na ? '' : r.d; di.placeholder = na ? NA : '';
    b.classList.toggle('pen', na); b.setAttribute('aria-pressed', na);
    el.querySelectorAll('[data-act=xmpu]').forEach(x => { const y = x.dataset.v === r.p; x.classList.toggle('on', y); x.setAttribute('aria-pressed', y); });
    el.querySelector('.mpu').textContent = UNIT[r.u]; el.querySelector('.mpk').innerHTML = mark(r.d !== ''); el.querySelector('.mpw').innerHTML = who(d, pid);
    const t = $('#mpc'); if (t) t.textContent = `${c.f}/${c.n}`;
    const ab = $('.atab[data-v=meoh] .ab'); if (ab) ab.textContent = `${c.f}/${c.n}`;
  }

  // ---------------- the picture ----------------
  const W = {
    ar: { title: 'نقط حقن الميثانول', point: 'النقطة', l: 'التانك %', b: 'البراميل', p: 'الطلمبة', d: 'الجرعة', on: 'شغالة', off: 'واقفة', by: 'بواسطة:', unit: UNIT },
    en: { title: 'Methanol Injection Points', point: 'Injection Point', l: 'Tank %', b: 'Drums', p: 'Pump', d: 'Dose', on: 'Running', off: 'Stopped', by: 'By:', unit: UNIT_EN },
  };
  // what the picture says: the point, the tank, the drums, the pump and the dose last; a column nobody wrote in is left out, an empty box is N/A;
  // the unit is in the head when all the doses share it, else next to each dose; the remarks go under the table
  function table(d, lang) {
    const T = W[lang], rs = points().map(p => row(d, p)), has = k => rs.some(r => r[k] !== ''), by = new Set();
    for (const r of rs) for (const k of PARTS) { const x = cell(d, r.id, k); if (x && x.byn) by.add(x.byn); }
    const us = new Set(rs.filter(r => r.d !== '' && r.d !== NA).map(r => r.u)), one = us.size > 1 ? '' : [...us][0] || (rs.length && rs.every(r => r.u === 'L') ? 'L' : 'G');
    const mid = ['l', 'b', 'p'].filter(has), show = (k, v) => v === '' ? NA : k === 'p' ? T[v] : v;
    return { cols: [{ h: T.point }].concat(mid.map(k => ({ h: T[k], c: 1 })), [{ h: one ? `${T.d} (${T.unit[one]})` : T.d, c: 1, b: 1 }]),
      rows: rs.map(r => [r.n].concat(mid.map(k => show(k, r[k])), [r.d === '' || r.d === NA ? NA : one ? r.d : `${r.d} ${T.unit[r.u]}`])), notes: rs.filter(r => r.nt).map(r => [r.n, r.nt]), by: [...by] };
  }
  async function share() {
    const A = X(), d = A.viewDay(), lang = A.canWells() ? 'en' : 'ar', T = W[lang], t = table(d, lang), a = A.areaOf(area());
    const [y, m, dd] = d.split('-').map(Number), day = new Date(y, m - 1, dd, 12).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    try {
      const jpeg = await root.PDF.gridImage({ rtl: lang === 'ar', title: T.title, sub: `${lang === 'en' && /sag/i.test(a.id) ? 'SAG' : a.n} · ${day}`, cols: t.cols, rows: t.rows, notes: t.notes, foot: t.by.length ? [T.by, t.by.join(' · ')] : null });
      await A.shareFile(`methanol_${area()}_${d}.jpg`, jpeg, 'image/jpeg');
    } catch (e) { A.toast('حصلت مشكلة في الصورة: ' + (e.message || e)); }
  }

  // ---------------- the engineer: gallons or litres ----------------
  function unitBox() {
    X().modal(`<h3>وحدة الجرعة</h3><p class="mute" style="margin:0 0 10px">الوحدة اللي الفني هيكتب بيها جرعة كل نقطة. اللي اتكتب قبل التغيير بيفضل بوحدته.</p><div class="mel">${points().map(p => { const u = unitOf(p.id); return `<div class="mer" data-mu="${esc(p.id)}"><b class="mun" dir="auto">${esc(p.n)}</b><div class="seg">${['G', 'L'].map(k => `<button type="button" class="${u === k ? 'on' : ''}" aria-pressed="${u === k}" data-act="xmu" data-v="${k}">${k === 'G' ? 'جالون' : 'لتر'}</button>`).join('')}</div></div>`; }).join('')}</div>
      <div class="btns" style="margin-top:14px"><button class="btn pen" data-act="mclose">تمام</button></div>`);
  }
  function setUnit(pid, u) {
    const A = X(), p = points().find(q => q.id === pid); if (!A.canWells() || !p || !UNIT[u] || unitOf(pid) === u) return false;
    root.REPO.config.setMeohUnit(pid, u, p.n, UNIT[unitOf(pid)], UNIT[u], A.curDay()); A.save(); return true;
  }

  // ---------------- the admin: the points ----------------
  let ED = null;   // the list being changed: [{id, n}]
  const readEd = () => { document.querySelectorAll('[data-me]').forEach(el => { const p = ED[+el.dataset.me]; if (p) p.n = el.value; }); };
  function edBox() {
    X().modal(`<h3>نقط حقن الميثانول</h3><div class="mel">${ED.map((p, i) => `<div class="mer"><input class="in" data-me="${i}" maxlength="${NAMEL}" placeholder="اسم النقطة" value="${esc(p.n)}"><button type="button" class="ib3" data-act="xmup" data-i="${i}" ${i ? '' : 'disabled'} aria-label="لفوق">↑</button><button type="button" class="ib3" data-act="xmdel" data-i="${i}" aria-label="شيل">×</button></div>`).join('') || '<p class="empty">مفيش نقط</p>'}</div>
      <button class="btn wide" style="margin-top:8px" data-act="xmadd">+ نقطة</button><p class="mute" style="margin:10px 0 0">لو غيّرت اسم نقطة قراياتها بتفضل معاها. اللي تشيلها مش هتظهر، وقراياتها القديمة بتفضل محفوظة.</p>
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="xmok">حفظ</button></div>`);
  }
  function edOk() {
    const A = X(); readEd(); const list = ED.map(p => ({ id: p.id, n: String(p.n || '').replace(/\s+/g, ' ').trim().slice(0, NAMEL) })).filter(p => p.n), seen = new Set();
    for (const p of list) { const k = p.n.toLowerCase(); if (seen.has(k)) return A.toast(`${p.n} مكتوبة مرتين`); seen.add(k); }
    if (JSON.stringify(list) === JSON.stringify(points())) return A.closeModal();
    root.ADMX.tbSet(x => { x.mp = list; }, 'نقط الميثانول');
  }

  if (root.document && document.addEventListener) {
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-act]'); if (!b || !X()) return;
      const a = b.dataset.act; if (a.slice(0, 2) !== 'xm') return; const A = X(), el = b.closest('[data-mp]');
      if (a === 'xmna' && el) { const pid = el.dataset.mp; if (save(pid, 'd', val(A.viewDay(), pid, 'd') === NA ? '' : NA)) patch(el, pid); return; }
      if (a === 'xmpu' && el) { const pid = el.dataset.mp; if (save(pid, 'p', val(A.viewDay(), pid, 'p') === b.dataset.v ? '' : b.dataset.v)) patch(el, pid); return; }
      if (a === 'xmshare') return share();
      if (a === 'xmunit') return A.canWells() ? unitBox() : null;
      if (a === 'xmu') { const bx = b.closest('[data-mu]'); if (bx && setUnit(bx.dataset.mu, b.dataset.v)) { bx.querySelectorAll('[data-act=xmu]').forEach(q => { q.classList.toggle('on', q === b); q.setAttribute('aria-pressed', q === b); }); A.render(); } return; }
      if (!A.isAdmin()) return;
      if (a === 'xmedit') { ED = points(); return edBox(); }
      if (!ED) return; const i = +b.dataset.i;
      if (a === 'xmadd') { readEd(); if (ED.length >= MAXP) return A.toast(`أقصى عدد ${MAXP} نقطة`); ED.push({ id: 'mp-' + A.uid(), n: '' }); edBox(); const l = document.querySelectorAll('[data-me]'); l[l.length - 1].focus(); return; }
      if (a === 'xmdel') { readEd(); ED.splice(i, 1); return edBox(); }
      if (a === 'xmup' && i > 0) { readEd(); [ED[i - 1], ED[i]] = [ED[i], ED[i - 1]]; return edBox(); }
      if (a === 'xmok') return edOk();
    });
    document.addEventListener('change', e => {
      const t = e.target; if (!t || !t.dataset || !t.dataset.mb || !X()) return; const el = t.closest('[data-mp]'); if (!el) return;
      const pid = el.dataset.mp, part = t.dataset.mb, ok = save(pid, part, t.value); t.classList.toggle('bad', !ok);
      if (ok) { t.value = part === 'd' && val(X().viewDay(), pid, 'd') === NA ? '' : val(X().viewDay(), pid, part); patch(el, pid); }
    });
  }

  root.MEOH = { area, on, points, count, view, table, clean, save, box, unitOf, setUnit };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MEOH;
})(typeof window !== 'undefined' ? window : globalThis);
