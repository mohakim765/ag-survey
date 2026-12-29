/* DATA layer, repository slice "config": settings, wells, reports and their results, Avocet, the manifold, the app update.
   The rules are in repo.js (what a repository function is, and may not do). Functions are added to REPO.config.
   The screen (app.js) reads the boxes, checks with the domain rules, builds the words that need the app's own helpers
   (the names of fields, the labels of a well edit) and passes them in; the state, the sync marks and the change-log
   line are written here, in the same order the screens used to write them. */
(function (root) {
  'use strict';
  const R = root.REPO, K = root.KEYS || (typeof require === 'function' ? require('./keys.js') : null);
  const Lib = () => root.L || (typeof require === 'function' ? require('../lib.js') : null);   // the pure logic (looked up when used)
  const Wf = () => root.WF || (typeof require === 'function' ? require('../wf.js') : null);      // the injection network (pure)
  const CFG = 'الإعدادات', REC_MAX = 48000;   // (the server refuses a report's record above 48,990 characters)

  // ---- settings (record kind cs: one record for all of them)
  // which fields a type asks for: `nx` is the new list for type `t`; `a`/`b` are the old and new list as words
  function setRequired(t, nx, a, b, day) {
    const S = R.S(); R.hold(K.cs());
    S.cfg.req = Object.assign({}, S.cfg.req || {}, { [t]: nx }); R.mark(K.cs());
    R.audit('cfg', CFG, 'خانات إجبارية ' + t, a, b, day);
  }
  // a box of a type of well the engineer shows or takes away (L.fieldsOf); `name` = the box in words
  function setBoxOff(t, k, off, name, day) {
    const S = R.S(), was = (S.cfg.fo && S.cfg.fo[t]) || []; if (was.includes(k) === !!off) return false; R.hold(K.cs());
    S.cfg.fo = Object.assign({}, S.cfg.fo || {}, { [t]: off ? was.concat(k) : was.filter(x => x !== k) }); R.mark(K.cs());
    R.audit('cfg', CFG, `خانة ${name} في ${t}`, off ? 'ظاهرة' : 'مخفية', off ? 'مخفية' : 'ظاهرة', day); return true;
  }
  function resetDev(day) { const S = R.S(); R.hold(K.cs()); S.cfg.dev = {}; R.mark(K.cs()); R.audit('cfg', CFG, 'القراية البعيدة', 'متعدلة', 'الافتراضي', day); }
  // what the engineer picks for a methanol point (meoh.js has the keys: the unit a dose is typed in, the one it is said in, the demulsifier); both units are written down, so one who goes back to gallons is heard by every phone
  function setMeoh(k, v, what, a, b, day) { const S = R.S(); R.hold(K.cs()); S.cfg.mu = Object.assign({}, S.cfg.mu || {}, { [k]: v }); R.mark(K.cs()); R.audit('cfg', CFG, what, a, b, day); }
  // what the chemical pump of the area pumps (a code of L.CHEMS)
  function setPumpChem(c, a, b, day) { const S = R.S(); R.hold(K.cs()); S.cfg.cp = c; R.mark(K.cs()); R.audit('cfg', CFG, 'كيميكال البامب', a, b, day); }
  function resetRequired(day) { const S = R.S(); R.hold(K.cs()); S.cfg.req = {}; R.mark(K.cs()); R.audit('cfg', CFG, 'خانات إجبارية', 'متعدلة', 'الافتراضي', day); }
  // the limit of one reading's distance from the last one: `nx` = {p, a}; `kName`, `a`, `b` are the field's name and the old and new limit as words
  function setDevLimit(k, nx, kName, a, b, day) {
    const S = R.S(); R.hold(K.cs());
    S.cfg.dev = Object.assign({}, S.cfg.dev || {}, { [k]: nx }); R.mark(K.cs()); R.audit('cfg', CFG, 'القراية البعيدة ' + kName, a, b, day);
  }
  // the settings box. `pairs`: [['prodDayStart', h], ['dieselMin', dm], ['gasDiffPct', g]]; `cm`: the chemical limits {code: %}.
  // `today` is the function that gives the production day: it is asked at each line of the log, because the first pair can move the day.
  function saveSettings(pairs, cm, today) {
    const S = R.S(), L = Lib(); R.hold(K.cs());
    for (const [k, v] of pairs) if (S.cfg[k] !== v) { R.audit('cfg', CFG, k, S.cfg[k], v, today()); S.cfg[k] = v; }
    for (const [c, v] of Object.entries(cm)) if (L.chemMin(S.cfg, c) !== v) R.audit('cfg', CFG, 'تنبيه ' + (L.CHEM_N[c] || c), L.chemMin(S.cfg, c), v, today());
    S.cfg.chemMin = cm; R.mark(K.cs());
  }

  // ---- the intermittent wells, the oil truck, the water-flood network (kinds ir, tk, wx)
  // v = {a, b, ref, open, on, oil}
  function setIrot(v, day) {
    const S = R.S();
    S.cfg.irot = Object.assign({ a: v.a, b: v.b, ref: v.ref, open: v.open, on: v.on, oil: v.oil, at: Date.now() }, R.stamp()); R.mark(K.ir());
    R.audit('', 'الآبار المتقطعة', 'حركة الآبار المتقطعة', '', v.on ? `يوم ${v.ref} بتتفتح المجموعة ${v.open === 'a' ? 1 : 2}` : 'واقفة', day);
  }
  // v = {on, ref, yes, bbl}
  function setMtk(v) {
    const S = R.S();
    S.cfg.mtk = Object.assign({ on: v.on, ref: v.ref, yes: v.yes, bbl: v.bbl, at: Date.now() }, R.stamp()); R.mark(K.tk());
  }
  // what the engineer answered for the daily email (kind cw, ml~<item>; read by pmail.js ansOf): { a: { day: his words } }, the last eight days that have some
  // (yesterday's are offered again the next day). '' takes the day's away
  function setMla(k, day, v) {
    const S = R.S(), M = S.cfg.mla = S.cfg.mla || {}, sp = R.stamp(), a = Object.assign({}, (M[k] || {}).a);
    if (v == null || v === '') delete a[day]; else a[day] = String(v).slice(0, 2000);
    for (const d of Object.keys(a).sort().slice(0, -8)) delete a[d];
    if (Object.keys(a).length) M[k] = { a, by: sp.by, byn: sp.byn, at: sp.t }; else delete M[k];
    R.mark(K.cw('ml~' + k));
  }
  // the sources' design (d) and the moves (s) are what the screen sends; the rest of the network (f: injectors moved, ns: sources added, g: groups) stays
  function setWfx(s) {
    const S = R.S(); R.hold(K.wx());
    S.cfg.wfx = Object.assign({}, S.cfg.wfx || {}, { d: (S.cfg.wfx || {}).d || {}, s }, R.stamp(), { at: Date.now() }); R.mark(K.wx());
  }

  // ---- wells (kinds cw: what the engineer changed on a well, nw: a well the admin added)
  // One change of one field of a well. o = { base: the well as the seed (or the added well) has it, keys: the fields that can be changed,
  // refn: the well's name, f/a/b: the field, the old and the new value as words (the change log), day }
  function setEdit(id, k, val, o) {
    const S = R.S(), base = o.base; R.hold(K.cw(id));
    const e = S.cfg.edits[id] || (S.cfg.edits[id] = {});
    const OBJ = { ch: [], ci: {}, cr: {}, ll: null }, same = k in OBJ ? JSON.stringify(base[k] || OBJ[k]) === JSON.stringify(val || OBJ[k]) : (base[k] || 0) === (val || 0);
    if (same) delete e[k]; else e[k] = val; if (o.also) Object.assign(e, o.also);   // (also: what goes with it in the same record, with no line of its own)
    const sp = R.stamp(); e.by = sp.by; e.byn = sp.byn; e.at = sp.t;   // (not the stamp's "t": that name is the type here)
    if (!o.keys.some(x => x in e)) delete S.cfg.edits[id]; R.mark(K.cw(id));
    R.audit(id, o.refn, o.f, o.a, o.b, o.day);
  }
  // the engineer changed the factor or the target of a well: today's reading follows. It is marked one step after the reading it was made on, not with
  // the time of now, so a newer reading of the technician that this phone does not have yet always wins. A reading taken the other way (worked out
  // with a factor, and the meter is a scanner now, or the opposite) keeps its way: its number would be lost. -> true when the reading changed
  function restampReading(day, w) {
    const S = R.S(), r = ((S.days[day] || {}).r || {})[w.id]; if (!r || !('wk' in r) || (w.t !== 'GL' && w.t !== 'WIW')) return false;
    const k = w.k || 0, wk = (r.wk > 0) === (k > 0) ? k : r.wk, wt = w.tg ?? null, key = K.r(day, w.id); if (wk === r.wk && wt === (r.wt ?? null)) return false;
    R.hold(key); r.wk = wk; r.wt = wt; R.mark(key, Math.max(((S.sync || {}).mt || {})[key] || 0, r.t || 0) + 1);
    return true;
  }
  // a new well. v = {id, n, a, t, sec, o, r, ll, m, k, tg} (ll, m, k, tg only when there are); returns the record
  function addWell(v, areaName, day) {
    const S = R.S(), sp = R.stamp();
    const w = { id: v.id, n: v.n, a: v.a, t: v.t, sec: v.sec, o: v.o, r: v.r, add: 1, by: sp.by, byn: sp.byn, at: sp.t };
    if (v.ll) w.ll = v.ll;
    if (v.m) w.m = v.m; if (v.k) w.k = v.k; if (v.tg) w.tg = v.tg;
    S.cfg.newWells = S.cfg.newWells || {}; S.cfg.newWells[v.id] = w; R.mark(K.nw(v.id));
    R.audit(v.id, v.n, 'بير جديد', '', `${areaName} · ${v.t}`, day);
    return w;
  }
  // the admin deletes a well he added (its edits go with it, and its place in the injection network and in the intermittent groups: the same well
  // added again has a new id, and the old one would stay there as a source or an injector with no name)
  function delWell(id, name, day) {
    const S = R.S();
    delete S.cfg.newWells[id]; R.mark(K.nw(id)); if (S.cfg.edits[id]) { delete S.cfg.edits[id]; R.mark(K.cw(id)); }
    const x = Wf().without(S.cfg.wfx, id), ir = S.cfg.irot;
    if (x) { R.hold(K.wx()); S.cfg.wfx = Object.assign(x, R.stamp(), { at: Date.now() }); R.mark(K.wx()); }
    if (ir && [ir.a, ir.b].some(g => (g || []).includes(id))) { S.cfg.irot = Object.assign({}, ir, { a: (ir.a || []).filter(y => y !== id), b: (ir.b || []).filter(y => y !== id), at: Date.now() }, R.stamp()); R.mark(K.ir()); }
    R.audit(id, name, 'مسح بير جديد', '', 'اتمسح', day);
  }

  // ---- the engineer's changes of Avocet's list (kind cw, av~<tab>~<name>; the pure part: avl.js) and his answers on the hidden wells (hq~<well>)
  // One row (or one answer): `v` = the whole record, null takes it away. o = { refn: the name, f / a / b: the line of the change log (none without f), ref, day }
  function setAvx(id, v, o) {
    const S = R.S(), M = S.cfg.avx = S.cfg.avx || {}, sp = R.stamp();
    if (v) M[id] = Object.assign({}, v, { by: sp.by, byn: sp.byn, at: sp.t }); else delete M[id];
    R.mark(K.cw('av~' + id)); if (o && o.f) R.audit(o.ref || '', o.refn, o.f, o.a || '', o.b || '', o.day);
  }
  function setHq(wid, v) {
    const S = R.S(), M = S.cfg.hq = S.cfg.hq || {}, sp = R.stamp();
    M[wid] = Object.assign({}, M[wid] || {}, v, { by: sp.by, byn: sp.byn, at: sp.t }); R.mark(K.cw('hq~' + wid));
  }
  // the last uploaded production report, in the parts repday.js cut it in (kind cw, rb~<part>): the day's report is built on it
  function setBase(parts, name, day) {
    const S = R.S(), M = S.cfg.rbs = S.cfg.rbs || {}, sp = R.stamp(), was = (M.p1 || {}).d || '';
    for (const id in parts) { M[id] = Object.assign({}, parts[id], { by: sp.by, byn: sp.byn, at: sp.t }); R.mark(K.cw('rb~' + id)); }
    R.audit('cfg', CFG, 'مرجع تقرير الإنتاج', was, name, day);
  }
  // his answer on a well the report has no row for (rn~<well>): { a: 1 add it, k: the table, after: the name it goes under } | { a: 0 } not in the report; null: ask again
  function setNewRow(w, v, day) {
    const S = R.S(), M = S.cfg.rnw = S.cfg.rnw || {}, sp = R.stamp();
    if (v) M[w.id] = Object.assign({}, v, { by: sp.by, byn: sp.byn, at: sp.t }); else delete M[w.id];
    R.mark(K.cw('rn~' + w.id)); R.audit(w.id, w.n, 'صف في تقرير الإنتاج', '', !v ? 'يتسأل عليه تاني' : v.a ? 'بعد ' + v.after : 'مش في التقرير', day);
  }
  // the hours of a hidden well on a day a report had it running, as the engineer answered (kind hf, like the hours he picks in the comparison)
  function setHours(day, w, v, o) {
    const S = R.S(), sp = R.stamp(); S.hfix = S.hfix || {}; const D = S.hfix[day] || (S.hfix[day] = {});
    D[w.id] = { h: v, sh: Lib().stopsH(S, day, w.id), rep: o.rep, app: o.base, c: o.c || '', rd: L_(day), by: sp.by, byn: sp.byn, t: sp.t }; R.mark(K.hf(day, w.id));
    R.audit(w.id, w.n, 'ساعات التشغيل (بير مخفي)', String(o.base), String(v) + ' (التقرير ' + o.rep + ')', day);
  }
  const L_ = day => Lib().addDays(day, 1);   // the report of a day comes out the next morning

  /* ---- Avocet (kind as): what the sheet of a day had, for the next sheet of that day; the days older than `cutoff` go.
     k: the readings of the app it stands on (av.js, the floor of the next sheets): on the newest sheet only, and only while the record is of a size the server takes (48,990 letters) */
  const KEEP_MAX = 44000;
  function saveAvocet(d, r, cutoff, k) {
    const S = R.S(), A = S.avs = S.avs || {}, last = Object.keys(A).filter(x => A[x] && A[x].k).sort().pop(), was = A[d] && A[d].k;
    if (!k || (last && last > d) || JSON.stringify(k).length + JSON.stringify(r).length > KEEP_MAX) k = null;
    A[d] = Object.assign({ r }, k || (was && last === d) ? { k: k || was } : {}, R.stamp()); R.mark(K.as(d));
    for (const x of Object.keys(A)) { if (x < cutoff) { delete A[x]; R.mark(K.as(x)); } else if (k && x !== d && A[x].k) { A[x] = Object.assign({}, A[x]); delete A[x].k; R.mark(K.as(x)); } }
  }

  // ---- the daily reports (kinds wt, en, hf, rp, and the stops a report closes or ends)
  /* What is there before a report is approved, kept in the report itself (rec.un), so all of it can be put back (repUndo). It changes nothing. P = the report's
     result (REP.plan), ids = one new id per P.close. A day approved twice keeps what was there before the first time.
     ev: { id of a stop it makes: [its start, its cause] }; up: { id of a stop it ends: the end it writes }; hf: { well: [the day's hours record before (0: none), the hours it sets] };
     ty / tg: { well: [before, after] }; wt: { well: 0 (no test) or [d, bopd, bfpd, wc, gas, src, day, gw] }; en: { the engineers' sheet's day: [the sheet before (0: none, 1: it could not be kept), when it was written] } */
  function repBefore(P, ids) {
    const S = R.S(), old = (((S.reps || {})[P.day] || {}).un) || {}, un = { ev: Object.assign({}, old.ev), up: Object.assign({}, old.up), hf: Object.assign({}, old.hf), ty: Object.assign({}, old.ty), tg: Object.assign({}, old.tg), wt: Object.assign({}, old.wt), en: Object.assign({}, old.en) };
    const two = (M, id, a, b) => { M[id] = [M[id] ? M[id][0] : a, b]; };
    P.close.forEach((c, i) => { un.ev[ids[i]] = [c.from, c.r.cause || 'SI']; });
    for (const { e, at } of P.running) un.up[e.id] = Math.max(at, e.s);
    for (const c of P.fix) two(un.hf, c.w.id, ((S.hfix || {})[P.day] || {})[c.w.id] || 0, c.v);
    for (const a of P.ask) if (a.set) two(un.ty, a.w.id, a.from, a.set);
    for (const c of P.tg) if (c.on) two(un.tg, c.w.id, c.a || 0, c.b || 0);
    for (const x of P.tests) if (!(x.w.id in un.wt)) { const t = (S.tests || {})[x.w.id]; un.wt[x.w.id] = t ? [t.d, t.bopd, t.bfpd, t.wc, t.gas, t.src, t.day || '', t.gw ? 1 : 0].concat(t.tf ? [t.tf] : []) : 0; }
    if (P.eng) un.en[P.eng.d] = [un.en[P.eng.d] ? un.en[P.eng.d][0] : (S.eng || {})[P.eng.d] || 0, 0];
    if (old.cut) un.cut = 1;
    return un;
  }
  // The two halves of "approve": the screen changes a well's type between them (and after them), so it is two calls.
  // `by` = {by, byn, t} of the approval, o = { lab: the report's date, s0: start of the report's day, ids: one new id per P.close, today: the production day now }
  function repResults(P, by, o) {
    const S = R.S(), L = Lib();
    S.tests = S.tests || {};
    for (const x of P.tests) { S.tests[x.w.id] = Object.assign({ d: x.d, bopd: x.bopd, bfpd: x.bfpd, wc: x.wc, gas: x.gas, src: x.src, day: P.day }, x.gw ? { gw: 1 } : {}, x.tf ? { tf: x.tf } : {}, by); R.mark(K.wt(x.w.id)); }
    if (P.eng) { S.eng = S.eng || {}; S.eng[P.eng.d] = Object.assign({}, P.eng, by); R.mark(K.en(P.eng.d)); for (const k of Object.keys(S.eng).sort().slice(0, -30)) delete S.eng[k]; }
    P.close.forEach(({ w, r, from }, i) => {
      const e = Object.assign({ id: o.ids[i], w: w.id, s: from || o.s0, e: null, r: r.cause || 'SI', o: '', src: 'rep', rd: o.lab }, R.stamp());
      S.dt.push(e); R.mark(K.e(e.id)); R.audit(w.id, w.n, 'داون تايم', '', 'واقف في تقرير ' + o.lab, o.today);
    });
    for (const { w, e, at } of P.running) {
      const x = S.dt.find(y => y.id === e.id); if (!x || x.e != null) continue;
      R.hold(K.e(x.id)); x.e = Math.max(at, x.s); x.up = Object.assign({}, by); R.mark(K.e(x.id)); R.audit(w.id, w.n, 'رجع اشتغل', x.r, 'شغال في تقرير ' + o.lab + ' · ' + L.hhmm(x.e), o.today);
    }
    if (P.running.length && R.field && R.field.endTwins) R.field.endTwins(P.running.map(x => x.e.id));   // (the same stop, written on another phone too)
  }
  // the second half: the hours the engineer took for the report's day (kind hf) and the report itself (kind rp).
  // o = { lab, un: repBefore's, ordFile: the name of the production report's file }
  function repSave(P, rec, by, o) {
    const S = R.S();
    for (const c of P.fix) {
      S.hfix = S.hfix || {}; const day = S.hfix[P.day] || (S.hfix[P.day] = {}), was = day[c.w.id];
      day[c.w.id] = Object.assign({ h: c.v, sh: Lib().stopsH(S, P.day, c.w.id), rep: c.rep, app: c.app, c: c.r.cause || '', rd: o.lab }, by); R.mark(K.hf(P.day, c.w.id));
      R.audit(c.w.id, c.w.n, 'ساعات التشغيل', was ? String(was.h) : String(c.app), String(c.v) + ' (من مقارنة تقرير ' + o.lab + ')', P.day);
    }
    // hours and causes for Avocet: kept from an earlier approval of the same day unless this one has them from as good a source
    // (the gas tab before the production report before the engineering tests tab)
    const old = (S.reps || {})[P.day], rank = x => ({ g: 3, p: 2, e: 1 })[x && x[2]] || 0, merge = (a, b) => { const o = Object.assign({}, a || {}); for (const k in b || {}) if (rank(b[k]) >= rank(o[k])) o[k] = b[k]; return o; };
    rec.wh = merge(old && old.wh, P.wh); rec.whn = merge(old && old.whn, P.whn);
    if (P.ord && (P.ord.wd || []).length) rec.ord = Object.assign({ file: o.ordFile }, P.ord); else if (old && old.ord) rec.ord = old.ord;
    if (o.un) {   // (a record the server takes is at most 48,990 characters: the sheet, then the tests, are left out of what can be put back rather than the report being refused)
      rec.un = o.un; if (P.eng && rec.un.en[P.eng.d]) rec.un.en[P.eng.d][1] = by.t; const big = () => JSON.stringify(rec).length > REC_MAX;
      for (const d of Object.keys(rec.un.en)) if (big() && rec.un.en[d][0]) rec.un.en[d][0] = 1; if (big()) { rec.un.wt = {}; rec.un.cut = 1; } if (big()) delete rec.un;
    }
    rec.t = Date.now(); S.reps = S.reps || {}; S.reps[P.day] = rec; R.mark(K.rp(P.day)); S.ui.rpSeen = rec.t;
  }
  /* everything an approved report changed, back as it was (rec.un), and the report itself goes. What somebody changed since stays: left = those wells' ids.
     o = { today: the production day now, name: a well's name by its id }.
     The types and the targets are edits of the wells: the screen puts them back itself, first. -> { left, cut: the tests could not be kept }, null when there is nothing to put back */
  function repUndo(day, o) {
    const S = R.S(), rec = (S.reps || {})[day], un = rec && rec.un; if (!un) return null; const left = [], sp = R.stamp(), lab = 'رجوع في تقرير ' + (rec.date || day);
    for (const id of Object.keys(un.hf || {})) {
      const [was, set] = un.hf[id], D = (S.hfix || {})[day] || {}, now = D[id]; if (!now || now.h !== set) { left.push(id); continue; }
      if (was) D[id] = Object.assign({}, was, { t: sp.t }); else { delete D[id]; if (!Object.keys(D).length) delete S.hfix[day]; }
      R.mark(K.hf(day, id)); R.audit(id, o.name(id), 'ساعات التشغيل', String(set), was ? String(was.h) : 'زي وقفات البرنامج', day, lab);
    }
    for (const id of Object.keys(un.ev || {})) {   // the stops it made: only those nobody touched (ended, or written again)
      const e = S.dt.find(x => x.id === id), [s, r] = un.ev[id]; if (!e) continue; if (e.e != null || e.s !== s || e.r !== r) { left.push(e.w); continue; }
      S.dt = S.dt.filter(x => x.id !== id); R.mark(K.e(id)); R.audit(e.w, o.name(e.w), 'داون تايم', e.r, 'اتمسحت الوقفة', o.today, lab);
    }
    for (const id of Object.keys(un.up || {})) {   // the stops it ended: open again, unless the well has another one since
      const e = S.dt.find(x => x.id === id); if (!e) continue; if (e.e !== un.up[id] || S.dt.some(x => x.w === e.w && x.id !== id && (x.e == null || x.e > e.e))) { left.push(e.w); continue; }
      e.e = null; delete e.up; R.mark(K.e(id)); R.audit(e.w, o.name(e.w), 'رجع اشتغل', Lib().hhmm(un.up[id]), 'لسه واقف', o.today, lab);
    }
    for (const id of Object.keys(un.wt || {})) {   // the tests: only those still this report's
      const now = (S.tests || {})[id], t = un.wt[id]; if (!now || now.day !== day) continue;
      if (t) S.tests[id] = Object.assign({ d: t[0], bopd: t[1], bfpd: t[2], wc: t[3], gas: t[4], src: t[5], day: t[6] }, t[7] ? { gw: 1 } : {}, t[8] ? { tf: t[8] } : {}, sp); else delete S.tests[id]; R.mark(K.wt(id));
    }
    for (const d of Object.keys(un.en || {})) { const [was, t] = un.en[d]; if (was === 1 || ((S.eng || {})[d] || {}).t !== t) continue; if (was) S.eng[d] = Object.assign({}, was, { t: sp.t }); else delete S.eng[d]; R.mark(K.en(d)); }
    delete S.reps[day]; R.mark(K.rp(day)); R.audit('', 'التقارير', 'رجوع في تقرير', '', 'يوم ' + day, o.today);
    return { left: [...new Set(left)], cut: !!un.cut };
  }
  // the admin deletes saved reports; `del` = their days
  function delReports(del, day) {
    const S = R.S();
    for (const x of del) { delete S.reps[x]; R.mark(K.rp(x)); }
    R.audit('', 'التقارير', 'مسح تقرير', '', del.length > 1 ? `${Lib().repsWord(del.length)} (${del[del.length - 1]} لـ ${del[0]})` : del[0], day);
  }

  /* ---- the manifolds (kinds mv: how a manifold really is, mq: a request to change it). Three sorts of mv record: `mv|<manifold>` = { v: every valve },
     `mv|w~<well>` = { v: { m: the manifold, h: the header, or the inlet of a manifold that has a drawing, o: [[m, h]…] its other lines } }, the place of a well once somebody has set it,
     and `mv|k~<manifold>` = { v: the numbers its calculation works with, where they are not the ones that came with the drawing } */
  // The admin: the valves and the wells' places as they really are from now on. m = {id, n}; full = the whole valve list; q = the request it comes from (or null);
  // prev = the valves as they were, ch = what changes ({valve: state}); pl = the wells that move, or get or lose a line: [{w, n: its name, m, h, o: its other lines, a: the old place, b: the new one, add, rm: the lines, in words}]
  function approveManifold(m, full, q, prev, ch, day, pl) {
    const S = R.S(), sp = R.stamp(), now = sp.t, why = q ? 'طلب ' + (q.byn || '') : '';
    const valves = !pl || Object.keys(ch).length; S.mfv = S.mfv || {};
    if (valves) { R.hold(K.mv(m.id)); S.mfv[m.id] = { v: full, t: now, by: sp.by, byn: sp.byn, rq: q ? q.id : '' }; R.mark(K.mv(m.id)); }
    for (const x of pl || []) { S.mfv['w~' + x.w] = { v: Object.assign({ m: x.m, h: x.h }, x.m && x.o ? { o: x.o } : {}), t: now, by: sp.by, byn: sp.byn, rq: q ? q.id : '' }; R.mark(K.mv('w~' + x.w)); if (S.ui.mfp) delete S.ui.mfp[x.w]; if (S.ui.mfo) delete S.ui.mfo[x.w]; }
    if (q) { S.mfq[q.id] = Object.assign({}, q, { st: 'ok', dt: now, dby: sp.by, dbyn: sp.byn }); R.mark(K.mq(q.id)); }
    if (valves) R.audit('mfd|' + m.id, m.n, 'البلوف', Object.keys(ch).map(id => `${id} ${prev[id]}`).join('، '), Object.keys(ch).map(id => `${id} ${ch[id]}`).join('، '), day, why);
    for (const x of pl || []) { if (x.a !== x.b) R.audit(x.w, x.n, 'المانيفولد', x.a, x.b, day, why); lineAudit(x, 'أوبشن المانيفولد', day, why); }
    for (const k of ['mft', 'mfb']) if (S.ui[k]) delete S.ui[k][m.id];   // (the trial, and the valves it was made on: mfpage.js)
  }
  // the lines a well gets and loses, in the log: the ones taken away on the left, the new ones on the right
  const lineAudit = (x, f, day, why) => { if ((x.add || []).length || (x.rm || []).length) R.audit(x.w, x.n, f, (x.rm || []).join('، '), (x.add || []).join('، '), day, why); };
  // a request to the admin (the id is made by the screen). v = {id, m: {id, n}, ch, base, note, pl: the wells that move (as above), or nothing}
  function requestManifold(v, day) {
    const S = R.S(), sp = R.stamp(), pl = v.pl || []; S.mfq = S.mfq || {};
    S.mfq[v.id] = Object.assign({ id: v.id, m: v.m.id, ch: v.ch, base: v.base, note: v.note, by: sp.by, byn: sp.byn, t: sp.t, st: 'p' }, pl.length ? { pl: pl.map(x => Object.assign({ w: x.w, m: x.m, h: x.h }, x.o ? { o: x.o } : {})) } : {}); R.mark(K.mq(v.id));
    if (!pl.length || Object.keys(v.ch).length) R.audit('mfd|' + v.m.id, v.m.n, 'طلب تغيير البلوف', '', Object.keys(v.ch).map(k => `${k} ${v.ch[k]}`).join('، '), day);
    for (const x of pl) { if (x.a !== x.b) R.audit(x.w, x.n, 'طلب نقل على مانيفولد', x.a, x.b, day); lineAudit(x, 'طلب أوبشن مانيفولد', day); }
  }
  // the admin refuses ('no') or the one who asked takes it back ('x')
  function decideManifold(q, st) {
    const S = R.S(), sp = R.stamp();
    S.mfq[q.id] = Object.assign({}, q, { st, dt: sp.t, dby: sp.by, dbyn: sp.byn }); R.mark(K.mq(q.id));
  }
  // the admin: a number the manifold's calculation works with (the size of a separator, a line's measured temperature); '' goes back to the drawing's own. o = {m: {id, n}, k, f: its name, x}
  function setManifoldNum(o, day) {
    const S = R.S(), sp = R.stamp(), id = 'k~' + o.m.id, v = Object.assign({}, ((S.mfv = S.mfv || {})[id] || {}).v), was = v[o.k] === undefined ? '' : v[o.k]; if (was === o.x) return false;
    if (o.x === '') delete v[o.k]; else v[o.k] = o.x;
    S.mfv[id] = { v, t: sp.t, by: sp.by, byn: sp.byn }; R.mark(K.mv(id)); R.audit('mfd|' + o.m.id, o.m.n, o.f, String(was), String(o.x), day); return true;
  }

  // ---- the wells' data for the other phones (kind sd), the app update (kind up)
  // the seed (version `ver`) is sent in `n` parts
  function seedPublished(ver, n) {
    const S = R.S();
    for (let i = 0; i < n; i++) R.mark(K.sd(ver, i));
    S.seedPub = ver;
  }
  // the admin sends version `v` of the APK; `byn` = his name (the screen reads it). No screen calls it since v0.6.64; the phones still know the record
  function sendUpdate(v, byn) {
    const S = R.S();
    S.upd = { v, t: Date.now(), by: S.me, byn }; R.mark(K.up());
  }

  R.config = Object.assign(R.config || {}, {
    setRequired, setBoxOff, resetDev, resetRequired, setDevLimit, setMeoh, setPumpChem, saveSettings, setIrot, setMtk, setMla, setWfx,
    setEdit, addWell, delWell, saveAvocet, repBefore, repResults, repSave, repUndo, delReports,
    approveManifold, requestManifold, decideManifold, setManifoldNum, seedPublished, sendUpdate, restampReading, setAvx, setHq, setHours, setBase, setNewRow,
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = R.config;
})(typeof window !== 'undefined' ? window : globalThis);
