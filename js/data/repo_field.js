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
  const Lib = () => root.L || (typeof require === 'function' ? require('../lib.js') : null);   // L.openEvent, L.readFix (pure)
  const Join = () => root.JOIN || (typeof require === 'function' ? require('../domain/join.js') : null);   // JOIN.ftOf: when each box was written (pure)
  const log = au => R.audit(au.ref, au.refn, au.f, au.a, au.b, au.day);
  // the time of an edit of record k (x: the record as it is): now; a moment after the version it is made on, when that one's writer had his clock ahead (data/clock.js): it is still the newer one
  const nowOf = (k, x) => { const y = R.S().sync, now = Date.now(), m = Join().newest(x), top = Math.max((y && y.mt && y.mt[k]) || 0, m ? m[1] : 0); return top > now ? top + 1 : now; };

  // ---- readings: one record for a well and a day (r), written again each time a box of the well's page is left
  // o = { day, well: {id, n, t, hid, k, tg}, v: {FIELD: 'text'} (the non-empty boxes; this function may add INJM), n: the comment,
  //       fm: the open form's own notes (a0, aud, hidAud: kept by the screen), why, base: the well as its old readings were written with,
  //       noscan: the well is an injector without a scanner, now: the day is the current one (the reading takes the well's meter and target of now;
  //       a day gone keeps the ones it was read with) }
  // -> null when nothing changed, else { injm: true } when the how-it-was-taken box was set to 'E' (the screen shows it)
  function saveReading(o) {
    const day = o.day, w = o.well, v = Lib().readFix({ v: o.v }).v, n = o.n, fm = o.fm, why = o.why;
    const D = R.dayObj(day), old = D.r[w.id] || { v: {}, n: '' }, ov = old.v || {};
    const keys = [...new Set([...Object.keys(ov), ...Object.keys(v)])].filter(k => (ov[k] ?? '') !== (v[k] ?? ''));
    if (!keys.length && (old.n || '') === n) return null;
    R.hold(K.r(day, w.id));
    for (const k of keys) R.sessAudit(fm, 'r|' + k, w.id, w.n, k, ov[k], v[k] ?? '', day, why);
    if ((old.n || '') !== n) R.sessAudit(fm, 'r|n', w.id, w.n, 'كومنت', old.n, n, day, why);
    let injm = false;
    if (o.noscan && v.INJ != null && !v.INJM) { v.INJM = 'E'; injm = true; }
    const now = nowOf(K.r(day, w.id), old), ft = Join().ftOf('r', old);
    for (const k of keys) ft[k] = now;   // (an emptied box too: its time says that it was emptied, domain/join.js)
    if ((old.n || '') !== n) ft.n = now;
    const cf = old.cf ? Object.fromEntries(Object.entries(old.cf).filter(([k, x]) => v[k] != null && String(x) === v[k])) : {};   // «متأكد» stays on a value that did not change
    if (Object.keys(v).length || n) { D.r[w.id] = Object.assign({ v, n, ft }, R.stamp(), { t: now }); if (Object.keys(cf).length) D.r[w.id].cf = cf; if (w.t === 'GL' || w.t === 'WIW') { const b = old.v && 'wk' in old && !o.now ? old : o.base; D.r[w.id].wk = b === w ? w.k || 0 : b.wk; D.r[w.id].wt = b === w ? w.tg ?? null : b.wt; } } else delete D.r[w.id];
    R.mark(K.r(day, w.id), now);
    if (w.hid && !fm.hidAud) { fm.hidAud = 1; R.audit(w.id, w.n, 'قراية على بير مخفي', '', 'اتسجل', day, why); }
    return { injm };
  }
  // «متأكد» said on the fields far from the last reading: the reading keeps the value it was said on. true when the reading is there.
  function confirmOdd(day, wid, odd) {
    const r = R.dayObj(day).r[wid];
    if (r && r.v) { R.hold(K.r(day, wid)); r.cf = Object.assign({}, r.cf || {}); for (const x of odd) if (r.v[x.k] != null) r.cf[x.k] = String(r.v[x.k]); R.mark(K.r(day, wid)); return true; }
    return false;
  }
  // «the reading is after the well came back»: every box counts as read now. false when the well has no reading that day.
  function freshReading(day, wid, wname) {
    const r = R.dayObj(day).r[wid]; if (!r) return false; const now = nowOf(K.r(day, wid), r); R.hold(K.r(day, wid));
    r.ft = Object.assign(Join().ftOf('r', r), Object.fromEntries(Object.keys(r.v || {}).map(k => [k, now]))); r.t = now; R.mark(K.r(day, wid), now);
    R.audit(wid, wname, 'القراية بعد ما رجع', '', 'نفس الأرقام', day);
    return true;
  }
  // the readings kept on this phone, as L.readFix has them (done once when the app opens; no mark: every phone does it to its own copy)
  function srpFixAll() {
    const S = R.S(), L = Lib();
    for (const d in S.days) for (const id in (S.days[d].r || {})) { const x = S.days[d].r[id]; if (x && x.v) L.readFix(x); }
  }

  // ---- chemicals (c): one record for a well and a day, with the parts v (tank level %), f (filled at), dr (drums), rt (litres a day)
  // o = { day, wid, part, c: the chemical, x: the new text, fm, why, refn: the change-log name, f: the change-log field, parts: the parts, in order }
  // -> true when the value changed
  function setChemPart(o) {
    const day = o.day, wid = o.wid, part = o.part, c = o.c, D = R.dayObj(day), old = D.c[wid] || {}, cur = Object.assign({}, old[part] || {});
    const x = o.x == null ? '' : String(o.x).trim();
    const was = cur[c] ?? ''; if (was === x) return false;
    R.hold(K.c(day, wid)); const now = nowOf(K.c(day, wid), D.c[wid]), ft = Join().ftOf('c', D.c[wid]); ft[`${part}.${c}`] = now;
    R.sessAudit(o.fm, `c|${part}|${c}`, wid, o.refn, o.f, was, x, day, o.why);
    if (x === '') delete cur[c]; else cur[c] = x;
    const rec = {}; for (const p of o.parts) { const m = p === part ? cur : old[p]; if (m && Object.keys(m).length) rec[p] = m; }
    if (Object.keys(rec).length) D.c[wid] = Object.assign(rec, { ft }, R.stamp(), { t: now }); else delete D.c[wid];
    R.mark(K.c(day, wid), now); return true;
  }

  // ---- diesel tanks (d): a tank's level % that day. o = { day, tid, x, fm, why, refn } -> true when it changed
  function setTank(o) {
    const day = o.day, tid = o.tid, D = R.dayObj(day), old = D.d[tid], ov = old ? old.v : '', x = o.x == null ? '' : String(o.x).trim(); if (ov === x) return false; R.hold(K.d(day, tid));
    R.sessAudit(o.fm, 'd|' + tid, tid, o.refn, '%', ov, x, day, o.why);
    if (x === '') delete D.d[tid]; else D.d[tid] = Object.assign({ v: x }, R.stamp()); R.mark(K.d(day, tid)); return true;
  }

  // ---- wellhead points (p): a manifold point's pressures (one per header hd) that day. o = { day, pid, hd, x, refn } -> true when it changed
  function setPoint(o) {
    const day = o.day, pid = o.pid, hd = o.hd, D = R.dayObj(day); const p = D.p[pid] || { h: {} }; const ov = p.h[hd] ?? ''; const x = String(o.x).trim(); if (ov === x) return false;
    R.hold(K.p(day, pid)); const now = nowOf(K.p(day, pid), p); p.ft = Join().ftOf('p', p); p.ft[hd] = now;
    if (!Object.keys(p.h).length || !p.rt) p.rt = Object.keys(p.h).length ? p.t : now;   // when the point was read: its first number of the day (a correction does not move it)
    if (ov !== '') R.audit(pid, o.refn, 'psi', ov, x, day);
    if (x === '') delete p.h[hd]; else p.h[hd] = x; Object.assign(p, R.stamp(), { t: now }); if (Object.keys(p.h).length) D.p[pid] = p; else delete D.p[pid]; R.mark(K.p(day, pid), now);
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
  function pushStop(ev) { R.hold(K.e(ev.id)); R.S().dt.push(ev); R.mark(K.e(ev.id), ev.t); return ev; }
  // the parts of a stop that change have their own time in its ft (s, e, r: domain/join.js), the same as the edit's
  function touch(x, now, ...parts) { const y = R.S().sync, k = K.e(x.id); x.ft = Join().stopFt(x, (y && y.mt && y.mt[k]) || x.t); for (const g of parts) x.ft[g] = now; R.mark(k, now); }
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
    log(au); R.hold(K.e(id));
    const now = nowOf(K.e(id), x), was = { e: x.e, up: x.up }, ch = [patch.s !== x.s && 's', (patch.e ?? null) !== (x.e ?? null) && 'e', (patch.r !== x.r || (patch.o || '') !== (x.o || '')) && 'r'].filter(Boolean);
    if (patch.e == null) delete x.up; else if (patch.e !== x.e) x.up = R.stamp();
    Object.assign(x, { r: patch.r, o: patch.o, s: patch.s, e: patch.e }); touch(x, now, ...ch);
    // one stop written on two phones, ended with one word (endStop, endTwins): its end corrected is corrected on both
    if (was.up && patch.e != null && patch.e !== was.e) for (const y of R.S().dt) if (y !== x && y.w === x.w && y.e === was.e && y.up && y.up.t === was.up.t) { R.hold(K.e(y.id)); y.e = Math.max(patch.e, y.s); y.up = Object.assign({}, x.up); touch(y, nowOf(K.e(y.id), y), 'e'); }
    return true;
  }
  // the writer deleted a stop (every stop with that id goes): the mark, then the change-log line
  function delStop(id, au) {
    const S = R.S(); R.hold(K.e(id)); S.dt = S.dt.filter(e => e.id !== id); R.mark(K.e(id)); log(au);
  }
  // the well's open stop (the latest one that began and has not ended) ended at t, with the WHSIP text `ws` ('' = none): the stop, the mark, then the change-log line.
  // Another stop of the well that is open and began before t (the same stop, written on another phone too) ends with it. -> the stop, null when the well has no open stop
  function endStop(wid, t, ws, au) {
    const e = Lib().openEvent(R.S().dt, wid); if (!e) return null;
    const up = R.stamp();
    for (const x of [e].concat(R.S().dt.filter(y => y !== e && y.w === wid && y.e == null && y.s <= t))) { R.hold(K.e(x.id)); x.e = t; if (ws) x.ws = ws; x.up = Object.assign({}, up); touch(x, nowOf(K.e(x.id), x), 'e'); }
    log(au);
    return e;
  }
  /* after stops came from other phones (ids), or were ended here: one stop written on two phones and ended on one of them is over on both (JOIN.twins). The end and who said it are the ended one's;
     the time is a moment after the newer of the two, so two phones that find it write the same thing. -> how many */
  function endTwins(ids) {
    const S = R.S(), sy = root.SYNC, mt = (S.sync && S.sync.mt) || {}, inn = new Set(ids), wells = new Set(S.dt.filter(x => inn.has(x.id)).map(x => x.w)); if (!wells.size || !sy || !sy.own) return 0;
    const L = Join().twins(S.dt, wells, id => sy.own(K.e(id)), (o, t) => R.goneIn(K.e(o.id), o)('up', t));
    for (const { o, x } of L) {
      const by = x.up || x, t = Math.max(mt[K.e(o.id)] || 0, mt[K.e(x.id)] || 0) + 1;
      R.hold(K.e(o.id)); o.e = x.e; o.up = { by: by.by, byn: by.byn, t: by.t }; touch(o, t, 'e');
      R.auditAs({ id: 'at' + Lib().uhash(o.id + x.id + x.e), ts: by.t, by: by.by || '', byn: by.byn || '', day: Lib().prodDay(x.e, S.cfg.prodDayStart), ref: o.w, refn: R.nameOf('r', o.w), f: 'رجع اشتغل', a: o.r, b: Lib().hhmm(x.e), why: 'نفس الوقفة اتسجلت من موبايلين' });
    }
    return L.length;
  }

  // ---- samples (s). o = { id, ts, day, a: the area, w: the well id or null, pt: the point's name (kept only when there is no well), kind, n } -> the sample
  function addSample(o) {
    const S = R.S(); R.mark(K.s(o.id));
    const rec = Object.assign({ id: o.id, ts: o.ts, day: o.day, a: o.a, w: o.w, pt: o.w ? '' : o.pt, kind: o.kind, n: o.n }, R.stamp());
    S.samples.push(rec);
    return rec;
  }

  R.field = Object.assign(R.field || {}, { saveReading, confirmOdd, freshReading, srpFixAll, setChemPart, setTank, setPoint, setBox, pushStop, addStop, editStop, delStop, endStop, endTwins, addSample });
  if (typeof module !== 'undefined' && module.exports) module.exports = R.field;
})(typeof window !== 'undefined' ? window : globalThis);
