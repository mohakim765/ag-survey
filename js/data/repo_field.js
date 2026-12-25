/* DATA layer, repository slice "field": readings, chemicals, tanks, wellhead points, stops (downtime) and samples.
   The rules are in repo.js (what a repository function is, and may not do). Functions are added to REPO.field.
   Every function takes plain values from the screen (the screen has read the page and checked the domain rules),
   changes the state `R.S()` (read at the time of the call), marks the record with its key from keys.js, writes the
   change-log line, and returns what the screen needs. The screen saves and draws.

   `au` (the change-log line of a stop) = { ref, refn, f, a, b, day }: the arguments of REPO.audit, with the texts
   already built by the screen (they use the screen's own time format). */
(function (root) {
  'use strict';
  const R = root.REPO, K = root.KEYS || (typeof require === 'function' ? require('./keys.js') : null);
  const Lib = () => root.L || (typeof require === 'function' ? require('../lib.js') : null);   // L.openEvent, L.srpFix (pure)
  const log = au => R.audit(au.ref, au.refn, au.f, au.a, au.b, au.day);

  // ---- readings: one record for a well and a day (r), written again each time a box of the well's page is left
  // o = { day, well: {id, n, t, hid, k, tg}, v: {FIELD: 'text'} (the non-empty boxes; this function may add INJM), n: the comment,
  //       fm: the open form's own notes (a0, aud, hidAud: kept by the screen), why, base: the well as its old readings were written with,
  //       noscan: the well is an injector without a scanner, now: the day is the current one (the reading takes the well's meter and target of now;
  //       a day gone keeps the ones it was read with) }
  // -> null when nothing changed, else { injm: true } when the how-it-was-taken box was set to 'E' (the screen shows it)
  function saveReading(o) {
    const day = o.day, w = o.well, v = o.v, n = o.n, fm = o.fm, why = o.why;
    const D = R.dayObj(day), old = D.r[w.id] || { v: {}, n: '' }, ov = old.v || {};
    const keys = [...new Set([...Object.keys(ov), ...Object.keys(v)])].filter(k => (ov[k] ?? '') !== (v[k] ?? ''));
    if (!keys.length && (old.n || '') === n) return null;
    for (const k of keys) R.sessAudit(fm, 'r|' + k, w.id, w.n, k, ov[k], v[k] ?? '', day, why);
    if ((old.n || '') !== n) R.sessAudit(fm, 'r|n', w.id, w.n, 'كومنت', old.n, n, day, why);
    let injm = false;
    if (o.noscan && v.INJ != null && !v.INJM) { v.INJM = 'E'; injm = true; }
    const now = Date.now(), ft = old.ft ? Object.assign({}, old.ft) : Object.fromEntries(Object.keys(ov).map(k => [k, old.t || now]));
    for (const k of keys) { if (v[k] != null) ft[k] = now; else delete ft[k]; }
    const cf = old.cf ? Object.fromEntries(Object.entries(old.cf).filter(([k, x]) => v[k] != null && String(x) === v[k])) : {};   // «متأكد» stays on a value that did not change
    if (Object.keys(v).length || n) { D.r[w.id] = Object.assign({ v, n, ft }, R.stamp()); if (Object.keys(cf).length) D.r[w.id].cf = cf; if (w.t === 'GL' || w.t === 'WIW') { const b = old.v && 'wk' in old && !o.now ? old : o.base; D.r[w.id].wk = b === w ? w.k || 0 : b.wk; D.r[w.id].wt = b === w ? w.tg ?? null : b.wt; } } else delete D.r[w.id];
    R.mark(K.r(day, w.id));
    if (w.hid && !fm.hidAud) { fm.hidAud = 1; R.audit(w.id, w.n, 'قراية على بير مخفي', '', 'اتسجل', day, why); }
    return { injm };
  }
  // «متأكد» said on the fields far from the last reading: the reading keeps the value it was said on. true when the reading is there.
  function confirmOdd(day, wid, odd) {
    const r = R.dayObj(day).r[wid];
    if (r && r.v) { r.cf = Object.assign({}, r.cf || {}); for (const x of odd) if (r.v[x.k] != null) r.cf[x.k] = String(r.v[x.k]); R.mark(K.r(day, wid)); return true; }
    return false;
  }
  // «the reading is after the well came back»: every box counts as read now. false when the well has no reading that day.
  function freshReading(day, wid, wname) {
    const r = R.dayObj(day).r[wid]; if (!r) return false; const now = Date.now();
    r.ft = Object.fromEntries(Object.keys(r.v || {}).map(k => [k, now])); r.t = now; R.mark(K.r(day, wid));
    R.audit(wid, wname, 'القراية بعد ما رجع', '', 'نفس الأرقام', day);
    return true;
  }
  // an old SRP reading: SPM is the pump speed (done once when the app opens; no mark: every phone does it to its own copy)
  function srpFixAll() {
    const S = R.S(), L = Lib();
    for (const d in S.days) for (const id in (S.days[d].r || {})) { const x = S.days[d].r[id]; if (x && x.v) L.srpFix(x.v); }
  }

  // ---- chemicals (c): one record for a well and a day, with the parts v (tank level %), f (filled at), dr (drums), rt (litres a day)
  // o = { day, wid, part, c: the chemical, x: the new text, fm, why, refn: the change-log name, f: the change-log field, parts: the parts, in order }
  // -> true when the value changed
  function setChemPart(o) {
    const day = o.day, wid = o.wid, part = o.part, c = o.c, D = R.dayObj(day), old = D.c[wid] || {}, cur = Object.assign({}, old[part] || {});
    const x = o.x == null ? '' : String(o.x).trim();
    const was = cur[c] ?? ''; if (was === x) return false;
    R.sessAudit(o.fm, `c|${part}|${c}`, wid, o.refn, o.f, was, x, day, o.why);
    if (x === '') delete cur[c]; else cur[c] = x;
    const rec = {}; for (const p of o.parts) { const m = p === part ? cur : old[p]; if (m && Object.keys(m).length) rec[p] = m; }
    if (Object.keys(rec).length) D.c[wid] = Object.assign(rec, R.stamp()); else delete D.c[wid];
    R.mark(K.c(day, wid)); return true;
  }

  // ---- diesel tanks (d): a tank's level % that day. o = { day, tid, x, fm, why, refn } -> true when it changed
  function setTank(o) {
    const day = o.day, tid = o.tid, D = R.dayObj(day), old = D.d[tid], ov = old ? old.v : '', x = o.x == null ? '' : String(o.x).trim(); if (ov === x) return false;
    R.sessAudit(o.fm, 'd|' + tid, tid, o.refn, '%', ov, x, day, o.why);
    if (x === '') delete D.d[tid]; else D.d[tid] = Object.assign({ v: x }, R.stamp()); R.mark(K.d(day, tid)); return true;
  }

  // ---- wellhead points (p): a manifold point's pressures (one per header hd) that day. o = { day, pid, hd, x, refn } -> true when it changed
  function setPoint(o) {
    const day = o.day, pid = o.pid, hd = o.hd, D = R.dayObj(day); const p = D.p[pid] || { h: {} }; const ov = p.h[hd] ?? ''; const x = String(o.x).trim(); if (ov === x) return false;
    if (ov !== '') R.audit(pid, o.refn, 'psi', ov, x, day);
    if (x === '') delete p.h[hd]; else p.h[hd] = x; Object.assign(p, R.stamp()); if (Object.keys(p.h).length) D.p[pid] = p; else delete D.p[pid]; R.mark(K.p(day, pid));
    return true;
  }

  // ---- boxes (cv): one box of a tab for a day. o = { day, box: 'area~tab~box', x, u: the unit it was written in (optional, kept with the value), ref, refn, f, say(v, u): the value as the change log says it } -> true when it changed
  function setBox(o) {
    const D = R.dayObj(o.day), x = o.x == null ? '' : String(o.x).trim(); D.cv = D.cv || {};
    const was = D.cv[o.box] || {}, old = was.v == null ? '' : was.v; if (old === x && (x === '' || !o.u || was.u === o.u)) return false;
    const say = o.say || (v => v); if (old !== '') R.audit(o.ref, o.refn, o.f, say(old, was.u), say(x, o.u), o.day);
    if (x === '') delete D.cv[o.box]; else D.cv[o.box] = Object.assign({ v: x }, o.u ? { u: o.u } : {}, R.stamp());
    R.mark(K.cv(o.day, o.box)); return true;
  }

  // ---- stops (e): a well stopped (e = when it came back, null while it is down)
  // a stop that is already made (stamped by the caller): into S.dt and marked
  function pushStop(ev) { R.S().dt.push(ev); R.mark(K.e(ev.id)); return ev; }
  // a new stop: f = { id, w, s, e, r, o, src } (+ mid, when it comes from a job: the key is there even if its value is empty); stamped, pushed, marked, then the change-log line
  function addStop(f, au) {
    const ev = Object.assign({ id: f.id, w: f.w, s: f.s, e: f.e, r: f.r, o: f.o, src: f.src }, R.stamp());
    if ('mid' in f) ev.mid = f.mid;
    pushStop(ev); log(au);
    return ev;
  }
  // (by / byn on a stop is who wrote it down; up = { by, byn, t } is who said that the well came back, and when he said it)
  // the writer changed a stop: the change-log line first, then the stop, then the mark. patch = { r, o, s, e }. false when the stop is not there.
  function editStop(id, patch, au) {
    const x = R.S().dt.find(e => e.id === id); if (!x) return false;
    log(au);
    if (patch.e == null) delete x.up; else if (patch.e !== x.e) x.up = R.stamp();
    Object.assign(x, { r: patch.r, o: patch.o, s: patch.s, e: patch.e }); R.mark(K.e(x.id));
    return true;
  }
  // the writer deleted a stop (every stop with that id goes): the mark, then the change-log line
  function delStop(id, au) {
    const S = R.S(); S.dt = S.dt.filter(e => e.id !== id); R.mark(K.e(id)); log(au);
  }
  // the well's open stop (the latest one that began and has not ended) ended at t, with the WHSIP text `ws` ('' = none): the stop, the mark, then the change-log line.
  // -> the stop, null when the well has no open stop
  function endStop(wid, t, ws, au) {
    const e = Lib().openEvent(R.S().dt, wid); if (!e) return null;
    e.e = t; if (ws) e.ws = ws; e.up = R.stamp(); R.mark(K.e(e.id));
    log(au);
    return e;
  }

  // ---- samples (s). o = { id, ts, day, a: the area, w: the well id or null, pt: the point's name (kept only when there is no well), kind, n } -> the sample
  function addSample(o) {
    const S = R.S(); R.mark(K.s(o.id));
    const rec = Object.assign({ id: o.id, ts: o.ts, day: o.day, a: o.a, w: o.w, pt: o.w ? '' : o.pt, kind: o.kind, n: o.n }, R.stamp());
    S.samples.push(rec);
    return rec;
  }

  R.field = Object.assign(R.field || {}, { saveReading, confirmOdd, freshReading, srpFixAll, setChemPart, setTank, setPoint, setBox, pushStop, addStop, editStop, delStop, endStop, addSample });
  if (typeof module !== 'undefined' && module.exports) module.exports = R.field;
})(typeof window !== 'undefined' ? window : globalThis);
