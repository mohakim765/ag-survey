/* Pressures of one area (Abu Rawash) that belong to no well. They live inside the area's own manifold (the tab «المانيفولد»): its card has three small tabs, the lines
   themselves and these two.
   «الضغط في المعالجة»: what the gauges read at the oil process, where the manifold's lines end: a box for each line.
   «ضغط بامب الكيميكال»: the one chemical pump; the engineer says what it pumps, the technician writes its pressure.
   Both go out in the manifold's own picture, under its lines: the pump always, the oil process when something of it was written that day.
   The technician never sees yesterday's numbers on the screen; the picture he sends has them beside today's.
   The lines: SEED.pbox = { a: the area, m: the manifold (a point's id), proc: [[id, name], ...] } (private data, in seed.js). A value is a box of the day, cv|day|<area>~proc~<line> and
   cv|day|<area>~cpump~p (the sync and the rights of the admin's own tabs); what the pump pumps is S.cfg.cp (the `cs` record), and a pressure keeps the one it was written with. */
(function (root) {
  'use strict';
  const X = () => root.APPX;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NAME = { proc: 'الضغط في المعالجة', cpump: 'ضغط بامب الكيميكال' };
  const seed = () => (root.SEED && root.SEED.pbox) || null, area = () => (seed() || {}).a || '';
  // the manifold whose card holds them (wells' data without `m`: the area's first one)
  const host = () => { if (!area()) return ''; const m = seed().m, ps = (root.SEED.points || []).filter(p => p.a === area()).sort((x, y) => x.o - y.o); return ((ps.find(p => p.id === m) || ps[0]) || {}).id || ''; };
  const on = (aid, k) => !!aid && aid === area() && !!NAME[k];
  const items = k => k === 'proc' ? ((seed() || {}).proc || []).map(([id, n]) => ({ id, n })) : [{ id: 'p', n: 'ضغط البامب' }];
  const box = (k, id) => `${area()}~${k}~${id}`;
  const cell = (d, k, id) => { const D = X().S.days[d]; return (D && D.cv && D.cv[box(k, id)]) || null; };
  const val = (d, k, id) => { const x = cell(d, k, id); return x && x.v != null ? String(x.v) : ''; };
  const count = (k, d) => { const l = items(k); return { n: l.length, f: l.filter(i => val(d, k, i.id) !== '').length }; };
  const chem = () => X().S.cfg.cp || '', chemAr = c => X().L.CHEM_AR[c] || X().L.CHEM_N[c] || '', chemOf = d => { const x = cell(d, 'cpump', 'p'); return (x && x.u) || chem(); };

  const big = (k, d) => { const c = count(k, d); return `${c.f}/${c.n}`; };
  // both together, for the area's «المانيفولد» tile
  const all = (aid, d) => Object.keys(NAME).map(k => aid === area() && host() ? count(k, d) : { n: 0, f: 0 }).reduce((a, c) => ({ n: a.n + c.n, f: a.f + c.f }), { n: 0, f: 0 });
  // the manifold's small tabs: its lines (`lines` = "5/5"), then these two; sel = '' for the lines
  const strip = (sel, d, lines) => `<div class="seg mtabs">${[['', 'الخطوط', lines]].concat(Object.keys(NAME).map(k => [k, NAME[k], big(k, d)])).map(([k, n, c]) => `<button class="${sel === k ? 'on' : ''}" aria-pressed="${sel === k}" data-act="mtab" data-v="${k}"><span>${n}</span><b data-mc="${k || 'lines'}">${c}</b></button>`).join('')}</div>`;
  function view(k, d) {
    const A = X(), ro = A.editable() ? '' : 'disabled'; let h = '';
    if (k === 'cpump') h += A.canWells() ? `<div class="irow"><label class="nm" for="pbch">نوع الكيميكال</label><select class="in" id="pbch" style="width:auto"><option value="">اختار…</option>${A.L.CHEMS.map(([c]) => `<option value="${c}" ${chem() === c ? 'selected' : ''}>${esc(chemAr(c))}</option>`).join('')}</select></div>` : '';
    return h + items(k).map(i => `<div class="irow"><label class="nm" for="pb-${esc(i.id)}"><bdi>${esc(i.n)}</bdi>${k === 'cpump' && chemOf(d) ? `<small>${esc(chemAr(chemOf(d)))}</small>` : ''}</label><input id="pb-${esc(i.id)}" inputmode="decimal" autocomplete="off" data-pb="${k}" data-pi="${esc(i.id)}" value="${esc(val(d, k, i.id))}" ${ro}><span class="u">psi</span></div>`).join('');
  }
  // -> true when it is saved or did not change
  function save(k, id, text) {
    const A = X(), d = A.viewDay(), it = items(k).find(i => i.id === id); if (!it || !NAME[k] || !A.editable()) return false;
    const raw = String(text == null ? '' : text).trim(), v = A.L.normNum(raw).trim(), x = A.L.toNum(v); if (raw !== '' && (x == null || x < 0 || x > 20000)) { A.toast('اكتب رقم'); return false; }
    if (root.REPO.field.setBox({ day: d, box: box(k, id), x: v, u: k === 'cpump' && v ? chem() : '', ref: area(), refn: (A.areaOf(area()) || {}).n || area(), f: k === 'proc' ? `${NAME.proc} · ${it.n}` : NAME.cpump })) { A.save(); A.toast('اتحفظ'); }
    return true;
  }
  function setChem(c) {
    const A = X(); if (!A.canWells() || !A.L.CHEM_N[c] || c === chem()) return false;
    root.REPO.config.setPumpChem(c, chemAr(chem()), chemAr(c), A.curDay()); A.save(); return true;
  }
  const rows = (k, d) => { const y = X().L.addDays(d, -1); return items(k).map(i => [i.n, val(d, k, i.id), val(y, k, i.id)]); };
  // what they add to the manifold's picture: [name, today, yesterday] under a title of their own (one: the picture is of this manifold alone), or [the title, name, today, yesterday] among
  // the area's manifolds; the names of who wrote them go in `by`
  function extra(d, en, one, by) {
    const A = X(), c = chemOf(d), out = [], T = en ? { proc: 'Oil Process', cpump: 'Chemical Pump' } : { proc: 'المعالجة', cpump: 'بامب الكيميكال' };
    for (const k of ['cpump', 'proc']) {
      if (k === 'proc' && !count(k, d).f) continue; const rs = rows(k, d); if (k === 'cpump') rs[0][0] = (en ? A.L.CHEM_N[c] : chemAr(c)) || (en ? 'Pressure' : 'الضغط');
      for (const i of items(k)) { const x = cell(d, k, i.id); if (x && x.byn) by.add(x.byn); }
      if (one) out.push(T[k], ...rs); else out.push(...rs.map(r => [T[k]].concat(r)));
    }
    return out;
  }
  if (root.document && document.addEventListener) {
    document.addEventListener('change', e => {
      const t = e.target; if (!t || !X()) return;
      if (t.id === 'pbch') { if (setChem(t.value)) { X().toast('اتحفظ'); X().render(); } return; }
      if (!t.dataset || !t.dataset.pb) return; const k = t.dataset.pb, ok = save(k, t.dataset.pi, t.value); t.classList.toggle('bad', !ok); if (!ok) return;
      t.value = val(X().viewDay(), k, t.dataset.pi); if (X().pressCounts) X().pressCounts();
    });
  }
  root.PBOX = { NAME, area, host, on, all, strip, view, count, save, setChem, rows, extra, chemOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PBOX;
})(typeof window !== 'undefined' ? window : globalThis);
