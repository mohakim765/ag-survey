/* The samples. A sample of a well is written in the well's own page, in a tab beside its reading; one of a point that is no well (a station, a line, a separator) from the area's «المتابعة», which also
   lists all of the area's samples of the day. The record is the same as before (S.samples, `s|id`, REPO.field.addSample), so the Excel, the PDF and the email read what they always did. */
(function (root) {
  'use strict';
  const X = () => root.APPX, $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KIND = { O: 'زيت', W: 'مية', D: 'ديزل' };
  const areaOf = s => s.a || (X().WBY[s.w] || {}).a || '', H = () => X().S.cfg.prodDayStart || 6;
  const list = (d, fn) => X().S.samples.filter(s => s.day === d && fn(s)).sort((x, y) => y.ts - x.ts), ofWell = (id, d) => list(d, s => s.w === id), ofArea = (aid, d) => list(d, s => areaOf(s) === aid);
  const when = s => [X().L.sampleHM(s, H()) ? X().hmA(s.ts) : '', s.byn || '', s.n || ''].filter(Boolean).map(esc).join(' · ');
  const row = (n, sub) => `<div class="lrow"><span class="nm">${n}<small>${sub}</small></span></div>`;
  const kinds = () => { const k = X().V.sk || 'O'; return `<label class="lab" style="margin-top:12px">نوع العينة</label><div class="seg" id="sk">${Object.keys(KIND).map(x => `<button type="button" class="${k === x ? 'on' : ''}" aria-pressed="${k === x}" data-act="smk" data-v="${x}">${KIND[x]}</button>`).join('')}</div><label class="lab" style="margin-top:12px">كومنت</label><input class="in" id="sn" placeholder="اختياري" maxlength="300" autocomplete="off">`; };
  const note = (d, w) => d === X().curDay() ? `${w ? 'البير والوقت' : 'الوقت'} واسمك بيتسجلوا لوحدهم.` : `هتتسجل على يوم ${esc(X().arDay(d))}، باسمك ومن غير وقت.`;

  // ---------------- in the well's page (renderForm in app.js) ----------------
  const strip = (w, d, on) => { const n = ofWell(w.id, d).length; return `<div class="seg modes ftabs" role="tablist">${[['', 'القراية'], ['s', `العينات${n ? ` (${n})` : ''}`]].map(([k, t]) => `<button type="button" role="tab" aria-selected="${on === k}" class="${on === k ? 'on' : ''}" data-act="ftab" data-v="${k}">${t}</button>`).join('')}</div>`; };
  function page(w, d, ro) {
    const l = ofWell(w.id, d);
    return (ro ? '' : `<div class="card"><h3 style="margin:0">عينة جديدة</h3>${kinds()}<p class="mute">${note(d, true)}</p><button class="btn pen wide" data-act="smok" data-w="${esc(w.id)}">سجّل العينة</button></div>`)
      + `<p class="h2">عينات البير ${X().tdy(d)} (${l.length})</p><div class="card">${l.map(s => row(`عينة ${KIND[s.kind] || KIND.O}`, when(s))).join('') || '<p class="empty">مفيش عينات لسه</p>'}</div>`;
  }

  // ---------------- in the area's follow-up ----------------
  function part(aid, d) {
    const l = ofArea(aid, d);
    return `<section class="sec smsec"><h3>عينات ${X().tdy(d)} <small>${l.length}</small></h3><div class="pbody">${l.map(s => { const w = X().WBY[s.w]; return row(esc(w ? w.n : s.pt), [KIND[s.kind] || KIND.O, when(s)].filter(Boolean).join(' · ')); }).join('') || '<p class="empty">مفيش عينات لسه. عينة البير بتتسجل من صفحته، تابة «العينات»</p>'}`
      + `${X().editable() ? `<button class="btn wide smadd" data-act="smadd" data-a="${esc(aid)}">+ عينة من نقطة مش بير</button><p class="mute">محطة، خط، فاصل</p>` : ''}</div></section>`;
  }
  const box = aid => X().modal(`<h3>عينة من نقطة مش بير</h3><label class="lab" for="spt">اسم النقطة</label><input class="in" id="spt" placeholder="محطة، خط، فاصل…" maxlength="60" autocomplete="off">${kinds()}<p class="mute">${note(X().viewDay())}</p><div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="smok" data-a="${esc(aid)}">سجّل العينة</button></div>`);

  // -> true when it is saved. w: the well, or '' and pt: the point's name, in the area aid
  function save(w, pt, aid, kind, n) {
    const A = X(), W = w ? A.WBY[w] : null, name = String(pt || '').replace(/\s+/g, ' ').trim(); if (!A.editable() || (w && !W) || !KIND[kind]) return false;
    if (!w && !name) { A.toast('اكتب اسم النقطة'); return false; }
    const same = !w && A.WELLS.find(y => y.n.toUpperCase().replace(/\s/g, '') === name.toUpperCase().replace(/\s/g, '')); if (same) { A.toast(`${same.n} بير. سجّل عينته من صفحته، تابة «العينات»`); return false; }
    root.REPO.field.addSample({ id: A.uid(), ts: Date.now(), day: A.viewDay(), a: W ? W.a : aid, w: w || null, pt: name, kind, n: String(n || '').trim() }); A.save(); A.toast('اتسجلت العينة'); return true;
  }
  function click(b) {
    const A = X(), a = b.dataset.act;
    if (a === 'smk') { A.V.sk = b.dataset.v; if (b.parentNode) b.parentNode.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); return; }
    if (a === 'smadd') return A.editable() ? box(b.dataset.a) : undefined;
    if (a === 'smok' && save(b.dataset.w || '', b.dataset.w ? '' : ($('#spt') || {}).value, b.dataset.a, A.V.sk || 'O', ($('#sn') || {}).value)) { A.closeModal(); A.redraw(); }
  }
  if (root.document && document.addEventListener) document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-act]'); if (b && /^sm(k|add|ok)$/.test(b.dataset.act)) click(b); });
  root.SAMP = { strip, page, part, save, ofWell, ofArea, click };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.SAMP;
})(typeof window !== 'undefined' ? window : globalThis);
