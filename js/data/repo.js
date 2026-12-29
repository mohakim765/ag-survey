/* DATA layer: the repository. The ONE place that changes the phone's records: it changes the state, says which record
   changed (the sync mark, with the key from data/keys.js) and writes the change-log line. A screen (app.js) reads the
   inputs, checks them with the domain rules (domain/*.js), calls a function here, then saves and draws.

   A repository function:  takes plain values (never reads the page), changes `REPO.S()`, marks the records it changed,
   audits it, and returns what the screen needs (the new record, an id, true/false). It never touches the DOM, never
   toasts, never saves (the screen calls save()), never builds a key by hand (KEYS does).

   This file has the shared parts; the families of records are in repo_field.js (readings, chemicals, tanks, wellhead
   points, stops, samples), repo_plan.js (staff, jobs, maintenance, work, tasks), repo_config.js (settings, wells,
   reports, Avocet, the manifold, the update), repo_accounts.js (users, codes, requests, locks, devices); repo_join.js puts two
   phones' edits of one record together.
   app.js tells it where the state is: REPO.init({ state, me, uid, nameOf, onStop }). */
(function (root) {
  'use strict';
  const ctx = {
    state: () => { throw new Error('REPO.init({state}) first'); },
    me: () => null,
    uid: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    sync: () => root.SYNC,   // (absent in a test, and on a page where sync did not load)
    nameOf: (p, id) => id,   // nameOf(kind, id): a well's, a point's or a tank's name as the change log writes it
    onStop: null,            // onStop(id): a person's stop (record e|id) is about to go out; the app's own rule for it (admx.js: the injectors of a water source)
  };
  const init = c => { Object.assign(ctx, c); };
  const S = () => ctx.state();
  const nameOf = (p, id) => ctx.nameOf(p, id);
  const K = () => root.KEYS || (typeof require === 'function' ? require('./keys.js') : null);

  // say that a record changed (sync sends it); t/force: see SYNC.mark
  // put: the plain write. mark: a PERSON's change: for a stop (e|id) the app is told first (ctx.onStop), so the injectors of a water source
  // that stopped or ran again are written before the stop goes out. Whatever the app writes by itself (the injectors' stops) goes through put:
  // that is the way out of a loop. Every stop a person writes, changes or deletes (field, report import) passes mark.
  const put = (k, t, force) => { const y = ctx.sync(); if (y) y.mark(k, t, force); };
  const mark = (k, t, force) => { if (k[0] === 'e' && k[1] === '|' && ctx.onStop) ctx.onStop(k.slice(2)); put(k, t, force); };
  // hold: said just BEFORE a record changes (once it is sure that it will): the sync keeps what was there, to put this edit together with another phone's that never met it (SYNC.hold)
  const hold = k => { const y = ctx.sync(); if (y && y.hold) y.hold(k); };
  // who changed it and when: the fields every record carries
  const stamp = () => { const u = ctx.me(); return { by: S().me, byn: u ? u.name : '', t: Date.now() }; };

  // ---- the change log (S.audit, record kind a): one line per change, newest last, the last 20000 kept
  const AUDIT_MAX = 20000;
  function audit(ref, refn, f, a, b, day, why) {
    const s = S(), u = ctx.me(), aid = 'a' + ctx.uid();
    s.audit.push({ id: aid, ts: Date.now(), by: s.me, byn: u ? u.name : '', day, ref, refn, f, a, b, why: why || '' });
    mark(K().a(aid));
    if (s.audit.length > AUDIT_MAX) s.audit.splice(0, s.audit.length - AUDIT_MAX);
    return aid;
  }
  // a line the app writes for somebody else's word (repo_join.js): x = { id, ts, by, byn, day, ref, refn, f, a, b, why }. Its id says what it is about, so two phones that write it write the same line
  function auditAs(x) { const s = S(); if (s.audit.some(q => q.id === x.id)) return false; s.audit.push(x); put(K().a(x.id)); return true; }
  // the well screen saves each box when you leave it: one line in the change log per box per visit, from the value it had
  // before the visit. `fm` = the open form's own notes {a0, aud} (a plain object kept by the screen), or null.
  function sessAudit(fm, key, ref, refn, f, old, nw, day, why) {
    const s = S();
    if (!fm) { if (old != null && old !== '' && String(old) !== String(nw ?? '')) audit(ref, refn, f, old, nw ?? '', day, why); return; }
    fm.a0 = fm.a0 || {}; fm.aud = fm.aud || {};
    if (!(key in fm.a0)) fm.a0[key] = old == null ? '' : String(old);
    const a0 = fm.a0[key], b = nw == null ? '' : String(nw), id = fm.aud[key];
    if (a0 === '' || a0 === b) { if (id) { const i = s.audit.findIndex(x => x.id === id); if (i >= 0) s.audit.splice(i, 1); mark(K().a(id), 0, true); delete fm.aud[key]; } return; }
    const x = id && s.audit.find(q => q.id === id);
    if (x) { x.b = b; x.ts = Date.now(); x.why = why || ''; mark(K().a(id), 0, true); return; }
    fm.aud[key] = audit(ref, refn, f, a0, b, day, why);
  }

  // ---- a production day's readings, chemicals, tanks and wellhead points
  const blankDay = () => ({ r: {}, d: {}, p: {}, c: {} });
  function dayObj(day) { const s = S(), D = s.days[day] || (s.days[day] = blankDay()); if (!D.c) D.c = {}; return D; }
  const dayGet = day => S().days[day] || blankDay();

  root.REPO = Object.assign(root.REPO || {}, { regroup: s => root.RECORDS.regroup(s), init, S, mark, put, hold, nameOf, stamp, audit, auditAs, sessAudit, dayObj, dayGet, AUDIT_MAX });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.REPO;
})(typeof window !== 'undefined' ? window : globalThis);
