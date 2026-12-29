/* The methanol injection points: a tab of one area (SAG). The points are not wells: they have their own list and touch no well, no report of the wells
   and no chemical tank. Every point, every production day: the level of the tank (%), the drums, the pump (running or stopped), the dose (or N/A)
   and a remark. A point can have the demulsifier too, with a tank, drums, a pump and a dose of its own: an engineer adds it to the points he wants.
   The unit of a dose belongs to the engineer, for each point and each chemical: the one it is TYPED in (what the pump's screen shows, gallons or litres a day) and the one an engineer's picture SAYS it in.
   The technician reads the unit beside the box and has nothing to press, and his own picture is always in gallons. What he typed is what is kept, with its unit; it is turned into the other unit, to the nearest whole number, only on
   the way out (`out`), so nothing is lost and a unit can be changed at any time.
   The engineer's picks are S.cfg.mu (in the `cs` record): { <point>: 'G'|'L' typed in, <point>~s: said in, <point>~dem: 'G'|'L' (it has the demulsifier, typed in) or '-' (taken off), <point>~dem~s }.
   All in `mu`, that 0.6.62 and older know and give back whole: they would drop a field of `cs` that they do not know.
   On the screen a point is ONE LINE (what was written in it), and a tap opens its boxes: one point is open at a time. The technician finds the first point he has not done open; the engineer, who reads, finds them all closed.
   The units, the demulsifier and the points' names are behind one button, «الإعدادات», that only the engineer has.
   The day's points go out as one picture: in Arabic from a technician, in English from an engineer or the admin.
   The list: SEED.meoh = { a: the area, p: [[id, name], ...] } (private data, in seed.js) until the admin changes it; then his own list is S.cfg.tabs.mp
   = [{id, n}] (in the `tb` record, like his other tabs). An id never changes, so a point renamed keeps its readings.
   A value is a box of the day, the record cv|day|<area>~meoh~<point>.<part> (the demulsifier's: <point>.dem.<part>): the sync, the backend and who may write are those of the admin's own tabs. */
(function (root) {
  'use strict';
  const X = () => root.APPX;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PARTS = ['l', 'b', 'p', 'd', 'n'], PART = { l: 'مستوى التانك', b: 'عدد البراميل', p: 'البامب', d: 'الجرعة', n: 'ملاحظة' }, UNIT = { G: 'جالون/يوم', L: 'لتر/يوم' }, UNIT_EN = { G: 'gal/day', L: 'L/day' }, NA = 'N/A',
    LIT = { G: 3.785411784, L: 1 },   // the litres in one of the unit (the US gallon, as the field's barrels and psi)
    CH = { '': 'ميثانول', dem: 'ديملسيفاير' }, CH_EN = { '': 'Methanol', dem: 'Demulsifier' }, CP = ['l', 'b', 'p', 'd'],   // the chemicals of a point ('' = the methanol) and the boxes each has; the remark is the point's
    PUMP = { on: 'شغال', off: 'واقف' };
  const MAXP = 40, NAMEL = 60, NOTEL = 200;

  const seed = () => (root.SEED && root.SEED.meoh) || null;
  const area = () => { const m = seed(); return m && m.a ? m.a : ''; };
  const on = aid => !!aid && area() === aid;
  function points() {
    const own = (X().S.cfg.tabs || {}).mp;
    if (Array.isArray(own)) return own.filter(p => p && p.id && p.n).map(p => ({ id: String(p.id), n: String(p.n) }));
    return ((seed() || {}).p || []).map(([id, n]) => ({ id, n }));
  }
  const box = (pid, part, c) => `${area()}~meoh~${pid}${c ? '.' + c : ''}.${part}`;
  const cell = (d, pid, part, c) => { const D = X().S.days[d]; return (D && D.cv && D.cv[box(pid, part, c)]) || null; };
  const val = (d, pid, part, c) => { const x = cell(d, pid, part, c); return x && x.v != null ? String(x.v) : ''; };
  // what the engineer picked
  const mu = k => (X().S.cfg.mu || {})[k], sfx = c => c ? '~' + c : '';
  const unitOf = (pid, c) => mu(pid + sfx(c)) === 'L' ? 'L' : 'G';           // typed in
  const shareOf = (pid, c) => mu(pid + sfx(c) + '~s') === 'L' ? 'L' : 'G';   // said in, in an engineer's picture: gallons until one of them says litres
  const saidIn = (pid, c) => X().canWells() ? shareOf(pid, c) : 'G';         // ... in the picture of whoever is looking: a technician's is always in gallons
  const demOn = pid => UNIT[mu(pid + '~dem')] != null;
  // the unit a dose was written in; the one its box takes: the engineer's pick of now, but on a day gone the unit of the dose that is there, so a correction of an old number stays in its own
  const doseUnit = (d, pid, c) => { const x = cell(d, pid, 'd', c); return x && x.v !== NA ? (UNIT[x.u] ? x.u : 'G') : unitOf(pid, c); };   // (a dose with no unit is of the first version of the tab: its box said gallons)
  const boxUnit = (d, pid, c) => d === X().curDay() ? unitOf(pid, c) : doseUnit(d, pid, c);
  /* a dose (a number typed in `from`) said in `to`: as it was typed when the two are the same, else to the nearest whole number; a pump that injects less than half a gallon is not said to give 0 */
  function out(v, from, to, less) {
    if (v === '' || v === NA) return NA; if (from === to) return v; const n = X().L.toNum(v); if (n == null) return v;
    const r = Math.round(n * LIT[from] / LIT[to]); return r === 0 && n > 0 ? less || '< 1' : String(r);
  }
  // does a point have the demulsifier that day: today as the engineer has it now, a day gone when something of it was written (taken off later, its old days keep it)
  const demIn = (d, pid) => d === X().curDay() ? demOn(pid) : CP.some(k => val(d, pid, k, 'dem') !== '');
  const chems = (d, pid) => demIn(d, pid) ? ['', 'dem'] : [''];
  const row = (d, p, c) => ({ id: p.id, n: p.n, l: val(d, p.id, 'l', c), b: val(d, p.id, 'b', c), p: val(d, p.id, 'p', c), d: val(d, p.id, 'd', c), u: doseUnit(d, p.id, c), nt: c ? '' : val(d, p.id, 'n') });
  // a point is done when its dose is written (a number or N/A), the demulsifier's too where it has one
  const done = (d, pid) => chems(d, pid).every(c => val(d, pid, 'd', c) !== '');
  const count = d => { const ps = points(); return { n: ps.length, f: ps.filter(p => done(d, p.id)).length }; };

  // what the person typed -> { v } to keep, or { err } to say
  function clean(part, text) {
    let v = String(text == null ? '' : text).trim(); const L = X().L;
    if (part === 'n') return { v: v.replace(/\s+/g, ' ').slice(0, NOTEL) };
    if (part === 'p') return PUMP[v] || v === '' ? { v } : { err: 'اختار شغال أو واقف' };
    if (v === '') return { v };
    if (part === 'd' && /^n\s*[\/\\.]?\s*a$/i.test(v)) return { v: NA };
    v = L.normNum(v); const x = L.toNum(v);
    if (x == null || x < 0) return { err: 'اكتب رقم' };
    if (part === 'l' && x > 100) return { err: 'المستوى من 0 لـ 100' };
    if (part === 'b' && (x > 999 || Math.round(x) !== x)) return { err: 'عدد البراميل رقم صحيح' };
    if (part === 'd' && x > 100000) return { err: 'الرقم كبير أوي' };
    return { v: String(v) };
  }
  // -> true when it is saved or did not change. seen = the unit written beside the box when he typed: when the engineer changed it meanwhile the number is not taken, he types it again
  function save(pid, part, text, c, seen) {
    const A = X(), d = A.viewDay(), p = points().find(q => q.id === pid); c = c || ''; if (!A.editable() || !p || !(c in CH) || (c && !CP.includes(part))) return false;
    const x = clean(part, text); if (x.err) { A.toast(x.err); return false; }
    const u = part === 'd' && x.v && x.v !== NA ? boxUnit(d, pid, c) : ''; if (u && seen && seen !== u) { A.toast(`الوحدة اتغيرت لـ ${UNIT[u]}. اكتب الرقم تاني`); return false; }
    const say = (v, u) => part === 'p' ? PUMP[v] || v : part === 'd' && v && v !== NA && u ? `${v} ${UNIT[u]}` : v;
    if (root.REPO.field.setBox({ day: d, box: box(pid, part, c), x: x.v, u, ref: area(), refn: (A.areaOf(area()) || {}).n || area(), f: `${CH[c]} · ${p.n} · ${PART[part]}`, say })) { A.save(); A.toast('اتحفظ'); }
    return true;
  }

  // ---------------- the tab ----------------
  const who = (d, pid) => { let last = null; for (const c in CH) for (const k of c ? CP : PARTS) { const x = cell(d, pid, k, c); if (x && x.t && (!last || x.t > last.t)) last = x; } return last ? `${esc(last.byn || '')}${last.byn ? ' · ' : ''}${esc(X().hmA(last.t))}` : ''; };
  const mark = done => done ? `<i class="mk ok">${X().ic('check')}</i>` : '<i class="mk"></i>';
  /* the box of a dose as it is on the screen: the number in it, the unit it takes, and the line under it: what the picture will say when that is another number. A dose written before the
     engineer changed the unit is not put in a box that now takes another one: the line says what is written, and the next number typed is in the new unit */
  function doseBox(d, pid, c) {
    const v = val(d, pid, 'd', c), na = v === NA, u = boxUnit(d, pid, c), was = doseUnit(d, pid, c), to = saidIn(pid, c), num = v !== '' && !na, old = num && was !== u;
    const say = num && was !== to ? `${out(v, was, to, 'أقل من 1')} ${UNIT[to]}` : '';
    return { v: na || old ? '' : v, na, u, line: old ? `مكتوب ${v} ${UNIT[was]} من قبل ما الوحدة تتغير${say ? `، وهتتبعت ${say}` : ''}` : say ? `هتتبعت ${say}` : '' };
  }
  function boxes(d, p, c, ro, head) {
    const r = row(d, p, c), q = doseBox(d, p.id, c), id = k => `mb-${esc(p.id)}-${c}${k}`;
    return `<div class="mpc${c ? ' dem' : ''}" data-mch="${c}">${head ? `<h4>${CH[c]}</h4>` : ''}<div class="mpr"><div class="mpf"><label for="${id('l')}">مستوى التانك <em>%</em></label><input class="in" id="${id('l')}" data-mb="l" inputmode="decimal" dir="ltr" autocomplete="off" value="${esc(r.l)}" ${ro}></div>
      <div class="mpf"><label for="${id('b')}">عدد البراميل</label><input class="in" id="${id('b')}" data-mb="b" inputmode="numeric" dir="ltr" autocomplete="off" value="${esc(r.b)}" ${ro}></div></div>
      <div class="mpr pu"><span class="mpl">البامب</span><div class="seg">${['on', 'off'].map(k => `<button type="button" class="${r.p === k ? 'on' : ''}" aria-pressed="${r.p === k}" data-act="xmpu" data-v="${k}" ${ro}>${PUMP[k]}</button>`).join('')}</div></div>
      <div class="mpr pu"><label class="mpl" for="${id('d')}">الجرعة</label><span class="mpd"><span class="mpx u${q.u}"><input class="in" id="${id('d')}" data-mb="d" data-mbu="${q.u}" inputmode="decimal" dir="ltr" autocomplete="off" value="${esc(q.v)}" placeholder="${q.na ? NA : ''}" aria-describedby="${id('u')}" ${ro}><b class="mpu" id="${id('u')}">${UNIT[q.u]}</b></span><button type="button" class="btn sm mna${q.na ? ' pen' : ''}" data-act="xmna" aria-pressed="${q.na}" dir="ltr" ${ro}>${NA}</button></span></div>
      <p class="mpo"${q.line ? '' : ' hidden'}>${esc(q.line)}</p></div>`;
  }
  // which point is open. Nobody picked one yet: the technician's first point that is not done, kept from then on, so finishing it (or a sync that draws the page again) does not close it under his hand
  function opened(d) {
    const A = X(), V = A.V || {}; if (V.mo === undefined) { const p = A.canWells() || !A.editable() ? null : points().find(q => !done(d, q.id)); V.mo = p ? p.id : ''; }
    return V.mo;
  }
  const drums = n => n === '' ? '' : +n === 0 ? 'مفيش براميل' : +n === 1 ? 'برميل' : +n === 2 ? 'برميلين' : +n <= 10 ? `${n} براميل` : `${n} برميل`;
  // a closed point: what was written in it, a line for each chemical, and the dose as it was typed, with what the picture will say under it when that is another number
  function sum(d, p, c, two) {
    const r = row(d, p, c), to = saidIn(p.id, c), t = [r.l !== '' ? `تانك ${esc(r.l)}%` : '', drums(r.b), r.p ? `<i class="${r.p === 'on' ? 'run' : 'stp'}">${PUMP[r.p]}</i>` : ''].filter(Boolean).join(' · ');
    const dose = r.d === '' ? '<small>لسه</small>' : r.d === NA ? `<b dir="ltr">${NA}</b>` : `<b>${esc(r.d)}</b> ${SHORT[r.u]}${r.u !== to ? `<small>= ${out(r.d, r.u, to, 'أقل من 1')} ${SHORT[to]}</small>` : ''}`;
    return `<span class="orl"><span class="ort">${two ? `<em>${CH[c]}</em> ` : ''}${t || 'لسه متكتبش'}</span><span class="ord">${dose}</span></span>`;
  }
  function closed(d, p, cs) {
    const n = val(d, p.id, 'n');
    return `<button type="button" class="orow" data-act="xmopen" data-k="${esc(p.id)}" data-v="${esc(p.id)}" aria-expanded="false">${mark(done(d, p.id))}<span class="orb"><b dir="auto">${esc(p.n)}</b>${cs.map(c => sum(d, p, c, cs.length > 1)).join('')}${n ? `<small class="orn">ملاحظة: ${esc(n)}</small>` : ''}</span><span class="orc">${X().ic('chev')}</span></button>`;
  }
  function card(d, p, ro, open) {
    const cs = demIn(d, p.id) || (demOn(p.id) && !ro) ? ['', 'dem'] : [''];   // (an engineer can fill a day gone too)
    if (!open) return closed(d, p, cs);
    return `<div class="mpt oropen" data-mp="${esc(p.id)}"><button type="button" class="mph" data-act="xmopen" data-k="${esc(p.id)}" data-v="" aria-expanded="true"><b dir="auto">${esc(p.n)}</b><small class="mpw">${who(d, p.id)}</small><span class="mpk">${mark(done(d, p.id))}</span><span class="orc up">${X().ic('chev')}</span></button>
      ${cs.map(c => boxes(d, p, c, ro, cs.length > 1)).join('')}
      <input class="in mpn" data-mb="n" autocomplete="off" maxlength="${NOTEL}" placeholder="ملاحظة" aria-label="ملاحظة على ${esc(p.n)}" value="${esc(val(d, p.id, 'n'))}" ${ro}></div>`;
  }
  function view(a, d) {
    const A = X(), ps = points(), c = count(d), ro = A.editable() ? '' : 'disabled', o = opened(d);
    const set = A.canWells() && (ps.length || A.isAdmin()) ? `<button class="btn sm shr" data-act="xmunit">${A.ic('gear')} الإعدادات</button>` : '';
    let h = `<section class="sec mps"><h3><span>نقط الميثانول <small id="mpc">${c.f}/${c.n}</small></span>${set}</h3>${ps.length ? ps.map(p => card(d, p, ro, o === p.id)).join('') : '<p class="empty">مفيش نقط لسه</p>'}</section>`;
    if (ps.length) h += `<button class="btn wa wide" style="margin-top:12px" data-act="xmshare">${A.ic('share')} ابعت صورة الميثانول</button>`;
    return h;
  }
  // after a change only the point's own marks are redrawn: the next box the person already tapped keeps its focus and the keyboard
  function patch(el, pid) {
    const d = X().viewDay(), c = count(d);
    el.querySelectorAll('[data-mch]').forEach(g => {
      const ch = g.dataset.mch, q = doseBox(d, pid, ch), p = val(d, pid, 'p', ch), di = g.querySelector('[data-mb=d]'), b = g.querySelector('[data-act=xmna]'), o = g.querySelector('.mpo');
      if (document.activeElement !== di || q.na) di.value = q.v; di.placeholder = q.na ? NA : ''; di.dataset.mbu = q.u;
      b.classList.toggle('pen', q.na); b.setAttribute('aria-pressed', q.na);
      g.querySelectorAll('[data-act=xmpu]').forEach(x => { const y = x.dataset.v === p; x.classList.toggle('on', y); x.setAttribute('aria-pressed', y); });
      g.querySelector('.mpu').textContent = UNIT[q.u]; g.querySelector('.mpx').className = 'mpx u' + q.u; o.textContent = q.line; o.hidden = !q.line;
    });
    el.querySelector('.mpk').innerHTML = mark(done(d, pid)); el.querySelector('.mpw').innerHTML = who(d, pid);
    const t = $('#mpc'); if (t) t.textContent = `${c.f}/${c.n}`;
    const ab = $('.atab[data-v=meoh] .ab'); if (ab) ab.textContent = `${c.f}/${c.n}`;
  }

  // ---------------- the picture ----------------
  const W = {
    ar: { title: 'نقط حقن الميثانول', title2: 'نقط حقن الميثانول والديملسيفاير', ch: CH, less: 'أقل من 1', point: 'النقطة', l: 'التانك %', b: 'البراميل', p: 'البامب', d: 'الجرعة', on: 'شغال', off: 'واقف', by: 'بواسطة:', unit: UNIT },
    en: { title: 'Methanol Injection Points', title2: 'Methanol & Demulsifier Injection Points', ch: CH_EN, less: '< 1', point: 'Injection Point', l: 'Tank %', b: 'Drums', p: 'Pump', d: 'Dose', on: 'Running', off: 'Stopped', by: 'By:', unit: UNIT_EN },
  };
  // what the picture says: the point, the tank, the drums, the pump and the dose last; a column nobody wrote in is left out, an empty box is N/A; the points with the demulsifier come again under
  // its name; the remarks go under the table. A technician's says every dose in gallons, an engineer's in the unit picked for
  // the point: in the head when they all share it, else next to each dose
  function table(d, lang) {
    const T = W[lang], ps = points(), of = c => ps.filter(p => !c || demIn(d, p.id)).map(p => { const r = row(d, p, c), to = saidIn(p.id, c); return Object.assign(r, { c, to, d: out(r.d, r.u, to, T.less) }); });
    const me = of(''), de = of('dem'), rs = me.concat(de), has = k => rs.some(r => r[k] !== ''), by = new Set();
    for (const r of rs) for (const k of r.c ? CP : PARTS) { const x = cell(d, r.id, k, r.c); if (x && x.byn) by.add(x.byn); }
    const said = rs.filter(r => r.d !== NA), us = [...new Set((said.length ? said : rs).map(r => r.to))], one = us.length > 1 ? '' : us[0] || 'G';
    const mid = ['l', 'b', 'p'].filter(has), show = (k, v) => v === '' ? NA : k === 'p' ? T[v] : v, line = r => [r.n].concat(mid.map(k => show(k, r[k])), [r.d === NA || one ? r.d : `${r.d} ${T.unit[r.to]}`]);
    return { title: de.length ? T.title2 : T.title, cols: [{ h: T.point }].concat(mid.map(k => ({ h: T[k], c: 1 })), [{ h: one ? `${T.d} (${T.unit[one]})` : T.d, c: 1, b: 1 }]),
      rows: de.length ? [T.ch['']].concat(me.map(line), [T.ch.dem], de.map(line)) : me.map(line), notes: me.filter(r => r.nt).map(r => [r.n, r.nt]), by: [...by] };
  }
  async function share() {
    const A = X(), d = A.viewDay(), lang = A.canWells() ? 'en' : 'ar', T = W[lang], t = table(d, lang), a = A.areaOf(area());
    const [y, m, dd] = d.split('-').map(Number), day = new Date(y, m - 1, dd, 12).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    try {
      const jpeg = await root.PDF.gridImage({ rtl: lang === 'ar', title: t.title, sub: `${lang === 'en' && /sag/i.test(a.id) ? 'SAG' : a.n} · ${day}`, cols: t.cols, rows: t.rows, notes: t.notes, foot: t.by.length ? [T.by, t.by.join(' · ')] : null });
      await A.shareFile(`methanol_${area()}_${d}.jpg`, jpeg, 'image/jpeg');
    } catch (e) { A.toast('حصلت مشكلة في الصورة: ' + (e.message || e)); }
  }

  // ---------------- the engineer: for each point, the unit of a dose (typed in, said in) and the demulsifier ----------------
  const SHORT = { G: 'جالون', L: 'لتر' };
  // one point is open here too (V.mus), the first one to begin with; a closed one says what is picked for it
  function unitBox() {
    const A = X(), V = A.V || {}, ps = points(), cur = V.mus === undefined ? (ps[0] || {}).id : V.mus;
    const seg = (p, c, k, now, say) => `<div class="muf"><small>${say}</small><div class="seg">${['G', 'L'].map(u => `<button type="button" class="${now === u ? 'on' : ''}" aria-pressed="${now === u}" data-act="xmu" data-c="${c}" data-k="${k}" data-v="${u}">${SHORT[u]}</button>`).join('')}</div></div>`;
    const two = (p, c) => `<div class="mur">${seg(p, c, 'in', unitOf(p.id, c), 'الفني يكتب بـ')}${seg(p, c, 'out', shareOf(p.id, c), 'صورة المهندس بـ')}</div>`, l = $('.muv'), top = l ? l.scrollTop : 0;
    const is = (p, c) => { const i = unitOf(p.id, c), o = shareOf(p.id, c); return i === o ? `بال${SHORT[i]}` : `بيكتب ${SHORT[i]}، والصورة ${SHORT[o]}`; };
    const line = p => `<button type="button" class="orow muo" data-act="xmus" data-v="${esc(p.id)}" aria-expanded="false"><span class="orb"><b dir="auto">${esc(p.n)}</b><span class="ort">${is(p, '')}${demOn(p.id) ? ` · <em>${CH.dem}</em> ${is(p, 'dem')}` : ''}</span></span><span class="orc">${A.ic('chev')}</span></button>`;
    A.modal(`<h3>إعدادات الميثانول</h3><p class="mute" style="margin:0 0 10px">صورة الفني بالجالون دايمًا، واللي اتكتب قبل ما تغيّر بيفضل بوحدته. دوس على النقطة عشان تغيّرها.</p><div class="mel muv">${ps.map(p => { const on = demOn(p.id); if (p.id !== cur) return line(p);
      return `<section class="mus" data-mu="${esc(p.id)}"><h4 dir="auto">${esc(p.n)}</h4><div class="muh"><b>${CH['']}</b></div>${two(p, '')}<div class="muh"><b>${CH.dem}</b><button type="button" class="btn sm" data-act="xmdem" data-v="${on ? 0 : 1}">${on ? 'شيله' : '+ ضيفه'}</button></div>${on ? two(p, 'dem') : ''}</section>`; }).join('')}</div>
      ${A.isAdmin() ? '<button class="btn wide" style="margin-top:10px" data-act="xmedit">أسماء النقط وترتيبها</button>' : ''}<div class="btns" style="margin-top:10px"><button class="btn pen" data-act="mclose">تمام</button></div>`);
    const n = $('.muv'); if (n && top) n.scrollTop = top;
  }
  // the units and the demulsifier are the engineer's (and the admin's): asked here, where they are saved, not by the button alone; and the server refuses a `cs` record from anybody else (PERM.WRITE_NEED)
  function pick(k, v, p, what, a, b) { const A = X(); if (!A.canWells() || !p || mu(k) === v) return false; root.REPO.config.setMeoh(k, v, `${what} · ${p.n}`, a, b, A.curDay()); A.save(); return true; }
  const pt = pid => points().find(q => q.id === pid);
  function setUnit(pid, u, c) { c = c || ''; if (!UNIT[u] || !(c in CH) || unitOf(pid, c) === u || (c && !demOn(pid))) return false; return pick(pid + sfx(c), u, pt(pid), `وحدة كتابة ال${CH[c]}`, UNIT[unitOf(pid, c)], UNIT[u]); }
  function setShare(pid, u, c) { c = c || ''; if (!UNIT[u] || !(c in CH) || shareOf(pid, c) === u) return false; return pick(pid + sfx(c) + '~s', u, pt(pid), `وحدة ال${CH[c]} في الصورة`, UNIT[shareOf(pid, c)], UNIT[u]); }
  // added: typed in the methanol's unit of the point until he picks another; taken off: its boxes are gone from today on, and what was written in them stays
  function setDem(pid, on) { if (demOn(pid) === !!on) return false; return pick(pid + '~dem', on ? unitOf(pid) : '-', pt(pid), CH.dem, on ? 'مش موجود' : 'موجود', on ? 'موجود' : 'اتشال'); }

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
      const g = el && b.closest('[data-mch]'), ch = g ? g.dataset.mch : '';
      if (a === 'xmna' && el) { const pid = el.dataset.mp; if (save(pid, 'd', val(A.viewDay(), pid, 'd', ch) === NA ? '' : NA, ch)) patch(el, pid); return; }
      if (a === 'xmpu' && el) { const pid = el.dataset.mp; if (save(pid, 'p', val(A.viewDay(), pid, 'p', ch) === b.dataset.v ? '' : b.dataset.v, ch)) patch(el, pid); return; }
      if (a === 'xmopen') { A.V.mo = b.dataset.v; return A.still(b, A.render); }
      if (a === 'xmshare') return share();
      if (a === 'xmus') { if (!A.canWells()) return; A.V.mus = b.dataset.v; return unitBox(); }
      if (a === 'xmunit') return A.canWells() ? unitBox() : null;
      if (a === 'xmu') { const bx = b.closest('[data-mu]'), f = b.dataset.k === 'out' ? setShare : setUnit; if (bx && f(bx.dataset.mu, b.dataset.v, b.dataset.c)) { b.parentNode.querySelectorAll('[data-act=xmu]').forEach(q => { q.classList.toggle('on', q === b); q.setAttribute('aria-pressed', q === b); }); A.render(); } return; }
      if (a === 'xmdem') { const bx = b.closest('[data-mu]'), on = b.dataset.v === '1'; if (bx && setDem(bx.dataset.mu, on)) { A.toast(on ? 'الديملسيفاير اتضاف' : 'اتشال، والقرايات القديمة محفوظة'); A.render(); unitBox(); } return; }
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
      const pid = el.dataset.mp, part = t.dataset.mb, g = t.closest('[data-mch]'), ch = g ? g.dataset.mch : '', d = X().viewDay(), stale = part === 'd' && t.dataset.mbu !== boxUnit(d, pid, ch), ok = save(pid, part, t.value, ch, t.dataset.mbu);
      if (stale) { t.value = ''; return patch(el, pid); }   // (the unit changed under his hand: the box is empty again, with the new unit beside it)
      t.classList.toggle('bad', !ok); if (ok) { t.value = part === 'd' ? doseBox(d, pid, ch).v : val(d, pid, part, ch); patch(el, pid); }
    });
  }

  root.MEOH = { area, on, points, count, view, table, clean, save, box, out, unitOf, shareOf, demOn, setUnit, setShare, setDem, unitBox };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MEOH;
})(typeof window !== 'undefined' ? window : globalThis);
