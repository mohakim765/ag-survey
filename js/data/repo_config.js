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
  const CFG = 'الإعدادات';

  // ---- settings (record kind cs: one record for all of them)
  // which fields a type asks for: `nx` is the new list for type `t`; `a`/`b` are the old and new list as words
  function setRequired(t, nx, a, b, day) {
    const S = R.S();
    S.cfg.req = Object.assign({}, S.cfg.req || {}, { [t]: nx }); R.mark(K.cs());
    R.audit('cfg', CFG, 'خانات إجبارية ' + t, a, b, day);
  }
  // a box of a type of well the engineer shows or takes away (L.fieldsOf); `name` = the box in words
  function setBoxOff(t, k, off, name, day) {
    const S = R.S(), was = (S.cfg.fo && S.cfg.fo[t]) || []; if (was.includes(k) === !!off) return false;
    S.cfg.fo = Object.assign({}, S.cfg.fo || {}, { [t]: off ? was.concat(k) : was.filter(x => x !== k) }); R.mark(K.cs());
    R.audit('cfg', CFG, `خانة ${name} في ${t}`, off ? 'ظاهرة' : 'مخفية', off ? 'مخفية' : 'ظاهرة', day); return true;
  }
  function resetDev(day) { const S = R.S(); S.cfg.dev = {}; R.mark(K.cs()); R.audit('cfg', CFG, 'القراية البعيدة', 'متعدلة', 'الافتراضي', day); }
  // the unit of the dose at a methanol point: 'G' gallons a day, 'L' litres a day (both are written down: an engineer who goes back to gallons is heard by every phone)
  function setMeohUnit(pid, u, name, a, b, day) { const S = R.S(); S.cfg.mu = Object.assign({}, S.cfg.mu || {}, { [pid]: u }); R.mark(K.cs()); R.audit('cfg', CFG, 'وحدة جرعة الميثانول ' + name, a, b, day); }
  // what the chemical pump of the area pumps (a code of L.CHEMS)
  function setPumpChem(c, a, b, day) { const S = R.S(); S.cfg.cp = c; R.mark(K.cs()); R.audit('cfg', CFG, 'كيميكال البامب', a, b, day); }
  function resetRequired(day) { const S = R.S(); S.cfg.req = {}; R.mark(K.cs()); R.audit('cfg', CFG, 'خانات إجبارية', 'متعدلة', 'الافتراضي', day); }
  // the limit of one reading's distance from the last one: `nx` = {p, a}; `kName`, `a`, `b` are the field's name and the old and new limit as words
  function setDevLimit(k, nx, kName, a, b, day) {
    const S = R.S();
    S.cfg.dev = Object.assign({}, S.cfg.dev || {}, { [k]: nx }); R.mark(K.cs()); R.audit('cfg', CFG, 'القراية البعيدة ' + kName, a, b, day);
  }
  // the settings box. `pairs`: [['prodDayStart', h], ['dieselMin', dm], ['gasDiffPct', g]]; `cm`: the chemical limits {code: %}.
  // `today` is the function that gives the production day: it is asked at each line of the log, because the first pair can move the day.
  function saveSettings(pairs, cm, today) {
    const S = R.S(), L = Lib();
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
  // the sources' design (d) and the moves (s) are what the screen sends; the rest of the network (f: injectors moved, ns: sources added, g: groups) stays
  function setWfx(s) {
    const S = R.S();
    S.cfg.wfx = Object.assign({}, S.cfg.wfx || {}, { d: (S.cfg.wfx || {}).d || {}, s }, R.stamp(), { at: Date.now() }); R.mark(K.wx());
  }

  // ---- wells (kinds cw: what the engineer changed on a well, nw: a well the admin added)
  // One change of one field of a well. o = { base: the well as the seed (or the added well) has it, keys: the fields that can be changed,
  // refn: the well's name, f/a/b: the field, the old and the new value as words (the change log), day }
  function setEdit(id, k, val, o) {
    const S = R.S(), base = o.base;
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
    r.wk = wk; r.wt = wt; R.mark(key, Math.max(((S.sync || {}).mt || {})[key] || 0, r.t || 0) + 1);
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
    if (x) { S.cfg.wfx = Object.assign(x, R.stamp(), { at: Date.now() }); R.mark(K.wx()); }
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
  // the hours of a hidden well on a day a report had it running, as the engineer answered (kind hf, like the hours he picks in the comparison)
  function setHours(day, w, v, o) {
    const S = R.S(), sp = R.stamp(); S.hfix = S.hfix || {}; const D = S.hfix[day] || (S.hfix[day] = {});
    D[w.id] = { h: v, rep: o.rep, app: o.base, c: o.c || '', rd: L_(day), by: sp.by, byn: sp.byn, t: sp.t }; R.mark(K.hf(day, w.id));
    R.audit(w.id, w.n, 'ساعات التشغيل (بير مخفي)', String(o.base), String(v) + ' (التقرير ' + o.rep + ')', day);
  }
  const L_ = day => Lib().addDays(day, 1);   // the report of a day comes out the next morning

  // ---- Avocet (kind as): what the sheet of a day had, for the next sheet of that day; the days older than `cutoff` go
  function saveAvocet(d, r, cutoff) {
    const S = R.S();
    S.avs = S.avs || {}; S.avs[d] = Object.assign({ r }, R.stamp()); R.mark(K.as(d));
    for (const k of Object.keys(S.avs)) if (k < cutoff) { delete S.avs[k]; R.mark(K.as(k)); }
  }

  // ---- the daily reports (kinds wt, en, hf, rp, and the stops a report closes or ends)
  // The two halves of "approve": the screen changes a well's type between them (and after them), so it is two calls.
  // P = the report's result (REP.plan), `by` = {by, byn, t} of the approval,
  // o = { lab: the report's date, s0: start of the report's day, ids: one new id per P.close, today: the production day now }
  function repResults(P, by, o) {
    const S = R.S(), L = Lib();
    S.tests = S.tests || {};
    for (const x of P.tests) { S.tests[x.w.id] = Object.assign({ d: x.d, bopd: x.bopd, bfpd: x.bfpd, wc: x.wc, gas: x.gas, src: x.src, day: P.day }, x.gw ? { gw: 1 } : {}, by); R.mark(K.wt(x.w.id)); }
    if (P.eng) { S.eng = S.eng || {}; S.eng[P.eng.d] = Object.assign({}, P.eng, by); R.mark(K.en(P.eng.d)); for (const k of Object.keys(S.eng).sort().slice(0, -30)) delete S.eng[k]; }
    P.close.forEach(({ w, r, from }, i) => {
      const e = Object.assign({ id: o.ids[i], w: w.id, s: from || o.s0, e: null, r: r.cause || 'SI', o: '', src: 'rep', rd: o.lab }, R.stamp());
      S.dt.push(e); R.mark(K.e(e.id)); R.audit(w.id, w.n, 'داون تايم', '', 'واقف في تقرير ' + o.lab, o.today);
    });
    for (const { w, e, at } of P.running) {
      const x = S.dt.find(y => y.id === e.id); if (!x || x.e != null) continue;
      x.e = Math.max(at, x.s); x.up = Object.assign({}, by); R.mark(K.e(x.id)); R.audit(w.id, w.n, 'رجع اشتغل', x.r, 'شغال في تقرير ' + o.lab + ' · ' + L.hhmm(x.e), o.today);
    }
  }
  // the second half: the hours the engineer picked (kind hf) and the report itself (kind rp).
  // o = { lab, picks: hrsPick of each P.hrs (null = keep the app's hours), ordFile: the name of the production report's file }
  function repSave(P, rec, by, o) {
    const S = R.S();
    P.hrs.forEach((c, i) => {
      const v = o.picks[i]; if (v == null) return;
      S.hfix = S.hfix || {}; const day = S.hfix[P.day] || (S.hfix[P.day] = {}), was = day[c.w.id];
      day[c.w.id] = Object.assign({ h: v, rep: c.rep, app: c.app, c: c.r.cause || '', rd: o.lab }, by); R.mark(K.hf(P.day, c.w.id));
      R.audit(c.w.id, c.w.n, 'ساعات التشغيل', was ? String(was.h) : String(c.app), String(v) + ' (من مقارنة تقرير ' + o.lab + ')', P.day);
    });
    // hours and causes for Avocet: kept from an earlier approval of the same day unless this one has them from as good a source
    // (the gas tab before the production report before the engineering tests tab)
    const old = (S.reps || {})[P.day], rank = x => ({ g: 3, p: 2, e: 1 })[x && x[2]] || 0, merge = (a, b) => { const o = Object.assign({}, a || {}); for (const k in b || {}) if (rank(b[k]) >= rank(o[k])) o[k] = b[k]; return o; };
    rec.wh = merge(old && old.wh, P.wh); rec.whn = merge(old && old.whn, P.whn);
    if (P.ord && (P.ord.wd || []).length) rec.ord = Object.assign({ file: o.ordFile }, P.ord); else if (old && old.ord) rec.ord = old.ord;
    rec.t = Date.now(); S.reps = S.reps || {}; S.reps[P.day] = rec; R.mark(K.rp(P.day)); S.ui.rpSeen = rec.t;
  }
  // the admin deletes saved reports; `del` = their days
  function delReports(del, day) {
    const S = R.S();
    for (const x of del) { delete S.reps[x]; R.mark(K.rp(x)); }
    R.audit('', 'التقارير', 'مسح تقرير', '', del.length > 1 ? `${del.length} تقرير (${del[del.length - 1]} لـ ${del[0]})` : del[0], day);
  }

  // ---- the manifold (kinds mv: a valve's state, mq: a request to change it)
  // The admin: the valves as they really are from now on. m = {id, n}; full = the whole valve list; q = the request it comes from (or null);
  // prev = the valves as they were, ch = what changes ({valve: state})
  function approveManifold(m, full, q, prev, ch, day) {
    const S = R.S(), sp = R.stamp(), now = sp.t;
    S.mfv = S.mfv || {}; S.mfv[m.id] = { v: full, t: now, by: sp.by, byn: sp.byn, rq: q ? q.id : '' }; R.mark(K.mv(m.id));
    if (q) { S.mfq[q.id] = Object.assign({}, q, { st: 'ok', dt: now, dby: sp.by, dbyn: sp.byn }); R.mark(K.mq(q.id)); }
    R.audit('mfd|' + m.id, m.n, 'البلوف', Object.keys(ch).map(id => `${id} ${prev[id]}`).join('، '), Object.keys(ch).map(id => `${id} ${ch[id]}`).join('، '), day, q ? 'طلب ' + (q.byn || '') : '');
    if (S.ui.mft) delete S.ui.mft[m.id];
  }
  // a request to the admin (the id is made by the screen). v = {id, m: {id, n}, ch, base, note}
  function requestManifold(v, day) {
    const S = R.S(), sp = R.stamp(); S.mfq = S.mfq || {};
    S.mfq[v.id] = { id: v.id, m: v.m.id, ch: v.ch, base: v.base, note: v.note, by: sp.by, byn: sp.byn, t: sp.t, st: 'p' }; R.mark(K.mq(v.id));
    R.audit('mfd|' + v.m.id, v.m.n, 'طلب تغيير البلوف', '', Object.keys(v.ch).map(k => `${k} ${v.ch[k]}`).join('، '), day);
  }
  // the admin refuses ('no') or the one who asked takes it back ('x')
  function decideManifold(q, st) {
    const S = R.S(), sp = R.stamp();
    S.mfq[q.id] = Object.assign({}, q, { st, dt: sp.t, dby: sp.by, dbyn: sp.byn }); R.mark(K.mq(q.id));
  }

  // ---- the wells' data for the other phones (kind sd), the app update (kind up)
  // the seed (version `ver`) is sent in `n` parts
  function seedPublished(ver, n) {
    const S = R.S();
    for (let i = 0; i < n; i++) R.mark(K.sd(ver, i));
    S.seedPub = ver;
  }
  // the admin sends version `v`; `byn` = his name (the screen reads it)
  function sendUpdate(v, byn) {
    const S = R.S();
    S.upd = { v, t: Date.now(), by: S.me, byn }; R.mark(K.up());
  }

  R.config = Object.assign(R.config || {}, {
    setRequired, setBoxOff, resetDev, resetRequired, setDevLimit, setMeohUnit, setPumpChem, saveSettings, setIrot, setMtk, setWfx,
    setEdit, addWell, delWell, saveAvocet, repResults, repSave, delReports,
    approveManifold, requestManifold, decideManifold, seedPublished, sendUpdate, restampReading, setAvx, setHq, setHours,
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = R.config;
})(typeof window !== 'undefined' ? window : globalThis);
