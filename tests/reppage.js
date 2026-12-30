/* صفحة تقرير الهندسية: تقرير امبارح -> مراجعة المعمل -> التستات والداون تايم -> تقرير النهاردة.
   ملف التقرير بيتفتح ويتكتب على الجهاز نفسه، ومش بيترفع على السيرفر. الشغل على الملف في report.js */
window.ReportPage = X => {
  const { S, h, $, E, net, lib, ask, toast, ltr, day, f0, f3, val, go, wellRows, rebuild, save, known } = X, R = window.Report, isNum = E.isNum;
  const P = { buf: null, name: '', book: null, day: '', next: '', fresh: false, lab: {}, labDone: false, plans: {}, gain: {}, down: null, hud: null, hudErr: '', busy: '', left: null, tests: [] };
  const box = $('report'), short = u => u.replace(/\s*(?:Zero Flare )?Testing Equip\.?/i, '').trim(), near = (a, b) => Math.abs(a - b) < 1e-6;

  /* الملف واللي اتكتب عليه بيفضلوا على الجهاز لو الصفحة اتقفلت */
  let dbp = null; const db = () => dbp = dbp || new Promise((ok, no) => { const r = indexedDB.open('well-report', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const mem = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('s', mode), q = f(t.objectStore('s')); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }); };
  const keep = () => mem('readwrite', s => s.put({ buf: P.buf, name: P.name, lab: P.lab, labDone: P.labDone, plans: P.plans, gain: P.gain, down: P.down, at: Date.now() }, 'cur')).catch(() => {});
  const forget = () => mem('readwrite', s => s.delete('cur')).catch(() => {});

  const load = async () => { await lib('jszip.min.js'); P.book = await R.open(window.JSZip, P.buf.slice(0), P.name); P.name = P.book.name; P.day = P.book.day; P.fresh = R.fresh(P.book); P.next = R.nextDay(P.book); };
  async function pick(file) {
    P.busy = 'بيفتح التقرير…'; P.left = null; draw(); await new Promise(ok => setTimeout(ok, 30));
    try { const buf = await file.arrayBuffer(); Object.assign(P, { buf, name: file.name, lab: {}, labDone: false, plans: {}, gain: {}, down: null, hud: null, hudErr: '' }); await load(); if (!R.samples(P.book).length) P.labDone = true; keep(); }
    catch (e) { P.buf = P.book = null; forget(); await ask('الملف ماتفتحش', e.message || String(e), 'تمام'); }
    P.busy = ''; await fill(); draw(); if (P.book) scrollTo(P.labDone ? 'r-tests' : 'r-lab');
  }
  const scrollTo = id => { const e = $(id); if (e) e.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };

  /* إنزال ملف: المتصفح، أو تطبيق أندرويد */
  async function give(name, data) {
    if (window.WT && window.WT.begin) { const id = window.WT.begin(name); for (let i = 0; i < data.length; i += 393216) { let s = ''; const c = data.subarray(i, i + 393216); for (let j = 0; j < c.length; j += 8192) s += String.fromCharCode.apply(null, c.subarray(j, j + 8192)); if (!window.WT.part(id, btoa(s))) throw new Error('الملف ماتحفظش على الموبايل'); } if (!window.WT.end(id)) throw new Error('الملف ماتحفظش على الموبايل'); return; }
    if (window.WT) throw new Error('تنزيل الملفات محتاج نسخة أحدث من التطبيق. نزّلها، أو افتح البرنامج من المتصفح');
    const url = URL.createObjectURL(new Blob([data], { type: 'application/zip' })), a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  /* ---------- 1: المعمل ---------- */
  const labOf = s => P.lab[s.id] || {}, changed = s => isNum(labOf(s).wc) && !near(labOf(s).wc, s.wc), settles = s => s.wait && !labOf(s).wait;
  async function labSave() {
    const all = R.samples(P.book), list = all.filter(s => changed(s) || settles(s)), sure = all.filter(s => !labOf(s).wait), D = P.day; if (!list.length) { P.labDone = true; keep(); draw(); scrollTo('r-tests'); return; }
    P.busy = 'بيكتب نتيجة المعمل…'; draw(); await new Promise(ok => setTimeout(ok, 30));
    try {
      R.lab(P.book, list.map(s => ({ s, wc: changed(s) ? labOf(s).wc : null }))); const out = await R.save(P.book, window.JSZip); await give(out.name, out.data); P.buf = out.xlsm.buffer.slice(out.xlsm.byteOffset, out.xlsm.byteOffset + out.xlsm.byteLength); await load(); P.labDone = true; P.down = null; keep();
      /* نفس الأرقام في التستات المحفوظة، وفي التستات القديمة */
      const names = new Map(); for (const w of known()) { const n = R.nameIn(P.book, w.name); if (n.ok && !names.has(n.name)) names.set(n.name, w.name); } const rows = new Map(); let failed = false;
      for (const s of sure) {
        const name = names.get(s.well) || s.well, now = changed(s) ? labOf(s).wc : s.wc, t = [...S.tests.values()].find(t => t.date === D && t.well === name && (all.filter(q => q.well === s.well).length < 2 || true)); if (!isNum(now)) continue;
        if (t) { if (s.i) continue; const l = t.edit.lab || { state: 'ok' }, want = changed(s) ? { state: 'lab', wc: now } : { state: l.state === 'lab' ? 'lab' : 'ok', ...(l.state === 'lab' ? { wc: l.wc } : {}) }; if (JSON.stringify(l) !== JSON.stringify(want)) { t.edit.lab = want; try { await rebuild(t); save(t); } catch (e) { failed = true; } } }
        else if (s.wait || changed(s)) { if (!rows.has(name)) rows.set(name, []); rows.get(name).push({ was: s.wc, wc: now }); }
      }
      for (const [well, l] of rows) try { const r = await net.call('lab', { well, day: D, rows: l }); if (!r.ok) failed = true; } catch (e) { failed = true; } S.hist = {};
      toast(failed ? 'التقرير اتحفظ، بس الرقم ما وصلش للتستات القديمة. راجع النت' : `تقرير ${day(D)} نزل بعد المعمل`);
    } catch (e) { P.labDone = false; try { await load(); } catch (x) { /* الملف زي ما هو */ } await ask('التقرير ماتحفظش', e.message || String(e), 'تمام'); }
    P.busy = ''; await fill(); draw(); if (P.labDone) scrollTo('r-tests');
  }

  /* ---------- 2: التستات والداون تايم ---------- */
  let filling = 0;
  async function fill() {
    if (!P.book || !P.labDone) return; const mine = ++filling, D = P.next, l = [];
    for (const t of [...S.tests.values()].filter(t => t.date === D)) { let x = null, err = ''; try { x = await rebuild(t); } catch (e) { err = e.message; } if (mine !== filling) return; const b = x && x.b; if (!b || !b.rows.length) { l.push({ t, err: err || 'مفيش قراءات في التست' }); continue; }
      const n = R.nameIn(P.book, t.well), old = R.oldRows(P.book, n.name, await wellRows(t.well, t.id), D); if (mine !== filling) return; const J = r => isNum(r.I) ? r.I * (1 - (isNum(r.J) ? r.J : 0) / 100) : 0, first = b.rows[0];
      l.push({ t, name: n.name, known: n.ok, unit: b.unit || '', start: `${t.start || ''}${t.id.slice(-4)}`, rows: b.rows, remarks: t.edit.remarks !== undefined ? t.edit.remarks : b.autoRemarks, old, bopd: J(first), dJ: old.length ? J(first) - J(old[0]) : J(first), ask: (t.out || {}).ask, nm: t.nm && !t.edit.nameok, mtu: t.lab === 'mtu' }); }
    P.tests = l;
    if (!P.hud) try { const r = await net.call('down', { day: E.addDays(D, -1) }); if (mine !== filling) return; if (!r.ok) throw new Error('السيرفر رفض'); P.hud = r; P.hudErr = ''; } catch (e) { if (e.auth) throw e; P.hudErr = e.message; }
    if (!P.down) { const d = R.downList(P.book, P.hud ? P.hud.down : []); P.rest = d.rest; P.down = d.map(x => ({ ...x })); }
  }
  const units = () => { const l = R.unitsOf(P.book), k = new Set(l.map(u => u.key)); return { l, lost: P.tests.filter(q => q.rows && !k.has(R.unitKey(q.unit))) }; };
  async function make() {
    const { l, lost } = units(), good = P.tests.filter(q => q.rows), stop = [lost.length && `${lost.map(q => ltr(q.name)).join('، ')}: الوحدة ناقصة أو مش في التقرير`, P.tests.some(q => q.err) && 'فيه تست ماتقراش', P.hudErr && 'هدهد ما ردش، فالداون تايم من غير وقفات النهاردة', good.some(q => q.nm) && 'فيه اسم بير لسه ما اتأكدش', good.some(q => q.ask) && 'فيه أمبير لسه ما اتأكدش'].filter(Boolean);
    if (!good.length && !(await ask('مفيش تستات محفوظة لليوم ده', `تقرير ${day(P.next)} هيطلع من غير تستات`, 'اعمله برضه', 'استنى'))) return;
    if (good.length && stop.length && !(await ask('فيه حاجات ناقصة', stop.join('. '), 'اعمل التقرير برضه', 'أراجعها الأول'))) return;
    P.busy = `بيعمل تقرير ${E.longDate(P.next)}…`; draw(); await new Promise(ok => setTimeout(ok, 30));
    try {
      await load(); const plans = {}; for (const u of l) plans[u.key] = P.plans[u.key] !== undefined ? P.plans[u.key] : u.plan;
      const res = await R.next(P.book, { day: P.next, plans, down: P.down.map(d => ({ ...d })), tests: good.map(q => ({ name: q.name, unit: q.unit, start: q.start, rows: q.rows, remarks: q.remarks, old: q.old, bopd: q.bopd, dJ: q.dJ, gain: P.gain[q.t.id] || '' })) }), D = P.next, out = await R.save(P.book, window.JSZip);
      await give(out.name, out.data); P.left = { day: D, name: out.name, l: res.left, roll: res.roll, n: good.length, secs: R.sections(P.book) }; toast(`تقرير ${day(D)} نزل`);
    } catch (e) { console.error(e); await ask('التقرير ماتعملش', e.message || String(e), 'تمام'); }
    try { await load(); } catch (e) { P.book = null; } P.busy = ''; draw(); if (P.left) scrollTo('r-left');
  }

  /* ---------- الشاشة ---------- */
  const latinOnly = v => String(v).replace(/\s+/g, ' ').trim();
  const later = () => setTimeout(draw, 0);                          // بعد ما المؤشر ينتقل للخانة اللي بعدها
  function draw() {
    if (box.hidden) return; const at = document.activeElement && document.activeElement.id, open = [...box.querySelectorAll('details[id]')].filter(d => d.open).map(d => d.id), B = P.book;
    const file = h('section', { class: 'drop rep' }, h('h2', {}, B ? `تقرير ${day(P.day)}` : 'ارفع تقرير امبارح'), h('p', {}, B ? (P.fresh ? 'معمول له Initiate ولسه من غير تستات' : ltr(P.name)) : 'ملف WD Dist Eng Activities، لوحده أو جوه ZIP. بيتفتح على جهازك ومش بيترفع'),
      h('label', { class: B ? 'btn' : 'btn pen', for: 'repf' }, B ? 'اختار تقرير تاني' : 'اختار التقرير'), h('input', { type: 'file', id: 'repf', accept: '.xlsm,.zip,application/zip,application/vnd.ms-excel.sheet.macroEnabled.12', disabled: !!P.busy, onchange: e => e.target.files[0] && pick(e.target.files[0]) }), P.busy && h('p', { class: 'wait', role: 'status' }, P.busy));
    const parts = [file]; if (B) parts.push(labBox(B)); if (B && P.labDone) parts.push(...rest(B)); if (B && P.left) parts.push(leftBox());
    box.replaceChildren(...parts.filter(Boolean)); for (const id of open) if ($(id)) $(id).open = true; if (at && $(at)) $(at).focus({ preventScroll: true });
  }
  function labBox(B) {
    const l = R.samples(B); if (!l.length) return null; const n = l.filter(s => changed(s) || settles(s)).length, on = !P.labDone;
    return h(on ? 'section' : 'details', { class: 'sec', id: 'r-lab' }, on ? h('h2', {}, '1. نتيجة المعمل') : h('summary', {}, '1. نتيجة المعمل: اتراجعت'), on && h('p', { class: 'hint' }, 'لو المعمل أكد نفس الرقم سيبه. لو طلع رقم تاني اكتبه'),
      h('div', { class: 'lines' }, l.map(s => { const c = changed(s), w = labOf(s).wait; return h('div', { class: 'line' + (c ? ' hand' : '') }, h('div', { class: 'nm' }, h('b', { dir: 'ltr' }, s.well), h('span', { class: 'mute', dir: 'ltr' }, `${f0(s.bfpd)} BFPD`), s.i > 0 && h('span', { class: 'mute' }, `الصف رقم ${s.i + 1} في نفس التست`)),
        h('div', { class: 'num' }, h('label', { for: 'l-' + s.id }, 'W.C %'), h('input', { id: 'l-' + s.id, inputMode: 'decimal', dir: 'ltr', disabled: !on || !!P.busy || !isNum(s.wc), value: f3(isNum(labOf(s).wc) ? labOf(s).wc : s.wc), onchange: e => { const v = val(e.target.value); if (isNum(v) && v >= 0 && v <= 100) P.lab[s.id] = near(v, s.wc) ? {} : { wc: v }; else if (e.target.value.trim()) toast('الـ W.C من 0 لـ 100'); else delete P.lab[s.id]; keep(); later(); } })),
        c ? h('span', { class: 'chip g' }, `كان ${f3(s.wc)}`) : s.wait ? (on ? h('button', { class: 'chip ' + (w ? 'w' : 'g'), id: 'w-' + s.id, 'aria-pressed': String(!w), onclick: () => { P.lab[s.id] = w ? {} : { wait: 1 }; keep(); later(); } }, w ? 'لسه مستني المعمل' : 'المعمل أكده') : h('span', { class: 'chip w' }, 'لسه مستني المعمل')) : h('span', { class: 'chip' }, 'متأكد')); })),
      on && h('div', { class: 'btns' }, h('button', { class: 'btn pen', id: 'r-labok', disabled: !!P.busy, onclick: labSave }, n ? `احفظ تقرير ${ltr(E.longDate(P.day))} وكمل` : 'كله تمام، كمل')));
  }
  function rest(B) {
    const { l, lost } = units(), prev = E.addDays(P.next, -1), chip = (on, txt) => on ? h('span', { class: 'chip w' }, txt) : null;
    const card = q => { if (q.err) return h('div', { class: 'line' }, h('div', { class: 'nm' }, h('b', { dir: 'ltr' }, q.t.well), h('span', { class: 'mute' }, q.err))); const g = P.gain[q.t.id], r = q.rows[0];
      return h('div', { class: 'tst' }, h('div', { class: 'line' }, h('div', { class: 'nm' }, h('button', { class: 'lnk big', dir: 'ltr', onclick: () => go(q.t.id) }, q.name), h('span', { class: 'mute', dir: 'ltr' }, `${f0(r.I)} BFPD · ${f3(r.J)}% · ${f0(q.bopd)} BOPD`)), h('b', { class: 'dj ' + (q.dJ < 0 ? 'dn' : 'up'), dir: 'ltr' }, (q.dJ > 0 ? '+' : '') + f0(q.dJ)), chip(!q.known, 'مش في جداول التقرير'), chip(q.nm, 'راجع اسم البير'), chip(q.ask, 'راجع الأمبير'), chip(q.mtu, 'W.C مستني المعمل')),
        h('label', { class: 'gain' }, h('input', { type: 'checkbox', id: 'g-' + q.t.id, checked: !!g, onchange: e => { if (e.target.checked) P.gain[q.t.id] = q.dJ < 0 ? 'Drop on PI' : 'Updated test'; else delete P.gain[q.t.id]; keep(); later(); } }), 'اكتبه في SUMMARY تحت Gain/loss from well test'), g && h('input', { class: 'txt', id: 'gt-' + q.t.id, dir: 'ltr', value: g, 'aria-label': 'السبب في SUMMARY', onchange: e => { P.gain[q.t.id] = latinOnly(e.target.value) || 'Updated test'; keep(); } })); };
    const tests = h('section', { class: 'sec', id: 'r-tests' }, h('h2', {}, `2. تستات تقرير ${day(P.next)}`), h('p', { class: 'hint' }, P.tests.length ? 'من التستات المحفوظة. دوس على البير لو عايز تعدل فيه' : 'لسه مفيش تستات محفوظة لليوم ده. ارفع الشيتات من الصفحة الرئيسية وارجع هنا'),
      lost.length > 0 && h('div', { class: 'note' }, h('p', {}, 'دول من غير وحدة، ومش هيدخلوا التقرير لحد ما تختارها:'), lost.map(card)), P.tests.filter(q => q.err).map(card),
      l.map(u => { const mine = P.tests.filter(q => q.rows && R.unitKey(q.unit) === u.key).sort((a, b) => a.start < b.start ? -1 : 1), v = P.plans[u.key]; return h('div', { class: 'unit' }, h('h3', { dir: 'ltr' }, short(u.name)), mine.length ? mine.map(card) : h('p', { class: 'mute' }, 'مفيش تستات'), h('label', { for: 'p-' + u.key }, 'A/M unit'), h('textarea', { id: 'p-' + u.key, class: 'plan' + (v === undefined ? ' old' : ''), rows: 2, value: v !== undefined ? v : u.plan, onchange: e => { P.plans[u.key] = latinOnly(e.target.value); keep(); later(); } }), v === undefined && u.plan && h('small', { class: 'from' }, 'ده كلام امبارح. عدّله')); }));

    const D = P.down || [], live = D.filter(d => d.k !== 'turn' && !(d.h === 24 && d.was === 24 && !d.hand)), turn = D.filter(d => d.k === 'turn'), shut = D.filter(d => d.k !== 'turn' && !live.includes(d));
    const line = d => { const i = D.indexOf(d), id = 'd-' + i; return h('div', { class: 'line dn' }, h('div', { class: 'nm' }, h('b', { dir: 'ltr' }, d.well), h('span', { class: 'mute' }, d.k === 'rep' ? 'من تقرير الإنتاج المعتمد' : d.k === 'stop' ? 'وقفة في هدهد' : d.k === 'turn' ? 'بالدور' : d.k === 'keep' ? 'مقفول من قبل كده' : 'بإيدك')),
      h('div', { class: 'num' }, h('label', { for: id }, 'واقف كام ساعة'), h('input', { id, inputMode: 'decimal', dir: 'ltr', value: String(d.h), onchange: e => { const v = val(e.target.value); if (isNum(v) && v >= 0 && v <= 24) { d.h = v; if (d.k !== 'turn') d.hand = 1; } else toast('الساعات من 0 لـ 24'); keep(); later(); } })),
      d.k !== 'turn' && !shut.includes(d) && h('input', { class: 'txt' + (d.why || !d.h ? '' : ' need'), id: id + 'w', dir: 'ltr', value: d.why || '', placeholder: 'Reason', 'aria-label': `سبب وقوف ${d.well}`, onchange: e => { d.why = latinOnly(e.target.value); keep(); e.target.classList.toggle('need', !d.why); } })); };
    const wells = () => h('datalist', { id: 'dwells' }, R.hoursIn(B).filter(x => !D.some(d => d.well === x.well)).map(x => h('option', { value: x.well })));
    const add = () => { const i = $('d-add'), v = i.value.trim(); if (!v) return i.focus(); const n = R.nameIn(B, v), x = n.ok && R.hoursIn(B).find(q => q.well === n.name); if (!x) return toast('البير ده مش في جداول التقرير'); let d = D.find(q => q.well === x.well); if (!d) { d = { well: x.well, h: 1, why: '', cause: '', k: 'hand', was: 24 - x.td }; D.push(d); } d.hand = 1; keep(); draw(); const e = $('d-' + D.indexOf(d)); if (e) { e.focus(); e.select(); } };
    const down = h('section', { class: 'sec', id: 'r-down' }, h('h2', {}, `3. الداون تايم يوم ${day(prev)}`), P.hudErr ? h('div', { class: 'note' }, h('p', {}, `هدهد ما ردش: ${P.hudErr}`), h('button', { class: 'btn', id: 'r-again', onclick: async e => { e.target.disabled = true; P.down = null; await fill(); draw(); } }, 'جرب تاني')) : h('p', { class: 'hint' }, `من هدهد، من 6 الصبح لـ 6 الصبح. ${P.hud && P.hud.rep ? '' : 'تقرير الإنتاج لليوم ده لسه ما اتعتمدش، فالساعات من وقفات الفنيين. '}أي بير مش هنا هيتكتب شغال 24 ساعة`),
      h('div', { class: 'lines' }, live.length ? live.map(line) : h('p', { class: 'mute' }, 'مفيش وقفات')), h('div', { class: 'add' }, h('input', { id: 'd-add', class: 'txt', list: 'dwells', dir: 'ltr', autocomplete: 'off', placeholder: 'اسم بير وقف', 'aria-label': 'زوّد بير وقف' }), wells(), h('button', { class: 'btn', id: 'd-addok', onclick: add }, 'زوّد')),
      turn.length > 0 && h('details', { id: 'd-turn' }, h('summary', {}, `المتقطعة: ${turn.filter(d => d.h < 24).length} شغالين 12 ساعة، و${turn.filter(d => d.h >= 24).length} مقفولين`), h('div', { class: 'lines' }, turn.map(line))),
      shut.length > 0 && h('details', { id: 'd-shut' }, h('summary', {}, `مقفولين من قبل كده (${shut.length})`), h('p', { class: 'hint' }, 'هيفضلوا 0 ساعة. لو بير منهم اشتغل غيّر ساعاته'), h('div', { class: 'lines' }, shut.map(line))),
      P.rest && P.rest.some(x => x.h < 24) && h('p', { class: 'mute rest' }, 'في هدهد ومش في جداول الزيت والغاز: ', h('span', { dir: 'ltr' }, P.rest.filter(x => x.h < 24).map(x => `${x.n} (${x.h} h)`).join(', '))));
    return [tests, down, h('div', { class: 'go' }, h('button', { class: 'btn pen', id: 'r-make', disabled: !!P.busy, onclick: make }, P.busy || `اعمل تقرير ${ltr(E.longDate(P.next))}`), h('p', { class: 'mute' }, 'بينزل ZIP، وجواه الإكسل بالماكرو بتاعه'))];
  }
  const cnt = n => n === 0 ? 'من غير تستات' : n === 1 ? 'وفيه تست واحد' : n === 2 ? 'وفيه تستين' : `وفيه ${n} ${n < 11 ? 'تستات' : 'تست'}`;
  function leftBox() {
    const L = P.left, b = ltr, all = [...L.l, ['أرقام الإنتاج والحقن فوق: دوس ', b('Import Prod. Data'), ' في شيت SUMMARY على كمبيوتر الشركة'], ...(L.roll ? ['شيت AG Oil Wells Reading لسه بقراءات امبارح، لأنه بييجي من سيرفر الشركة'] : []), ['الأقسام دي لسه بكلام امبارح: ', b(L.secs.join(', '))]];
    return h('section', { class: 'sec done', id: 'r-left' }, h('h2', {}, `تقرير ${day(L.day)} نزل ${cnt(L.n)}`), h('p', { class: 'hint' }, 'لسه عليك في الإكسل:'), h('ul', {}, all.map(x => h('li', {}, x))),
      h('p', { class: 'note' }, 'ماتدوسش ', b('Initiate'), ' ولا ', b('Get Test Data'), ' في الملف ده. الأول هيزود يوم، والتاني هيرجّع الـ Remarks القديمة. و', b('Update Test'), ' مش محتاجه، جداول الآبار اتحدثت'));
  }

  let ready = false;
  return {
    async show() {                                                  // الصفحة اتفتحت
      box.hidden = false; $('title').textContent = 'تقرير الهندسية'; $('sub').textContent = 'أبو الغراديق'; draw();
      if (!ready) { ready = true; const k = await mem('readonly', s => s.get('cur')).catch(() => null); if (k && k.buf && !P.buf && Date.now() - k.at < 2 * 864e5) { P.busy = 'بيفتح التقرير…'; draw(); try { Object.assign(P, { buf: k.buf, name: k.name, lab: k.lab || {}, labDone: !!k.labDone, plans: k.plans || {}, gain: k.gain || {}, down: k.down || null }); await load(); } catch (e) { P.buf = P.book = null; } P.busy = ''; } }
      if (P.book && S.ready) { await fill(); } draw();
    },
    async fresh() { if (!box.hidden && P.book && !P.busy && !(document.activeElement && box.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName))) { await fill(); draw(); } },
    hide() { box.hidden = true; }, state: P
  };
};
