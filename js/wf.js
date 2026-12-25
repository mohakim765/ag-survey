/* The water-flood network: the water sources (WSW wells, a water treatment unit) and the injectors each one feeds. Pure logic,
   no DOM (tested in node).
   seed: SEED.wf { src: [[source, design]], inj: [[injector, source, wells supported]] }
   x: S.cfg.wfx (the record 'wx', the engineer and the admin change it; the whole object goes together):
     d:  { source: design }              a design capacity changed
     s:  { injector: wells supported }
     f:  { injector: source or '' }      an injector moved to another source ('' = off the network); one not in the seed = added
     ns: { source: design }              a source added (a water treatment unit, a WSW not in the seed)
     g:  { group: { m: [sources], r: [the running ones], a: the first running one } }
         sources on the same injectors: one or several of them run (together), the others are standby. (v0.6.50 had only a:
         one running; a stays the first of r for the phones still on it)
   An injector's own source is its "home"; the running sources of the home's group feed it.
   known(id): is it a well of the app. A deleted well can stay in what was saved (or come back from a phone that was offline): it is passed over,
   as a source, as an injector and in a group, and an injector left on a source that is gone is off the network. Nothing is erased here: the well
   may only be on its way to this phone. */
(function (root) {
  'use strict';
  const DAY = 864e5, SWD = 'Source Well Down', INT = 'INTERMITTENT PRODUCTION';
  const groupOf = (x, sid) => { const g = (x && x.g) || {}; for (const k in g) if ((g[k].m || []).includes(sid)) return k; return null; };

  function net(seed, x, known) {
    seed = seed || { src: [], inj: [] }; x = x || {}; const has = id => !known || known(id);
    const d = x.d || {}, s = x.s || {}, f = x.f || {}, ns = x.ns || {}, g = x.g || {};
    const seedSrc = new Map(seed.src.map(r => [r[0], r[1]])), seedInj = new Map(seed.inj.map(r => [r[0], r]));
    const srcIds = seed.src.map(r => r[0]).concat(Object.keys(ns).filter(id => !seedSrc.has(id))).filter(has);
    const cap = id => d[id] != null ? d[id] : ns[id] != null ? ns[id] : seedSrc.get(id) || 0;
    const members = k => (g[k].m || []).filter(y => srcIds.includes(y));
    // the running sources of a source's group (a source alone runs itself)
    const runOf = id => {
      const k = groupOf(x, id); if (!k) return [id];
      const m = members(k), r = (Array.isArray(g[k].r) ? g[k].r : [g[k].a]).filter(y => m.includes(y));
      return r.length ? m.filter(y => r.includes(y)) : m.slice(0, 1);
    };
    const active = id => runOf(id)[0];
    const standby = new Set(srcIds.filter(id => !runOf(id).includes(id)));
    const home = {}; for (const r of seed.inj) home[r[0]] = r[1]; for (const id in f) home[id] = f[id];
    if (known) for (const id of Object.keys(home)) if (!has(id)) delete home[id]; else if (home[id] && !srcIds.includes(home[id])) home[id] = '';
    const sup = id => s[id] != null ? s[id] : (seedInj.get(id) || [])[2] || '';
    // [injector, the first running source (its row in the email), wells supported, home, all the running sources]
    const inj = []; for (const id of Object.keys(home)) if (home[id]) { const r = runOf(home[id]); inj.push([id, r[0], sup(id), home[id], r]); }
    // the email's table: one row a group in the place of its first source: [the first running, design, the others running]
    const src = [], seen = new Set();
    for (const id of srcIds) { const r = runOf(id); if (seen.has(r[0])) continue; seen.add(r[0]); src.push([r[0], cap(r[0]), r.slice(1)]); }
    return { src, inj, srcIds, standby, home, active, runOf, cap, group: id => groupOf(x, id), groups: g };
  }

  /* the network without a well that is deleted: x with nothing of `id` in it, or null when it was not there. The injectors that took from it go to
     another source of its group, or off the network ('') until the engineer puts them on one. */
  function without(x, id) {
    if (!x) return null; const o = JSON.parse(JSON.stringify(x)), k = groupOf(o, id); let hit = false;
    for (const p of ['d', 's', 'f', 'ns']) if (o[p] && id in o[p]) { delete o[p][id]; hit = true; }
    let next = '';
    if (k) {
      const G = o.g[k], r = (Array.isArray(G.r) ? G.r : [G.a]).filter(y => y !== id); hit = true;
      G.m = G.m.filter(y => y !== id); G.r = r.length ? r : G.m.slice(0, 1); G.a = G.r[0]; next = G.a || ''; if (G.m.length < 2) delete o.g[k];
    }
    for (const i in o.f || {}) if (o.f[i] === id) { o.f[i] = next; hit = true; }
    return hit ? o : null;
  }

  // the times all the stops' wells are down together: [{ s, e (null: still down), st: the stop that came last }]
  function allDown(lists) {
    let acc = lists[0].map(e => ({ s: e.s, e: e.e == null ? Infinity : e.e, st: e }));
    for (const L of lists.slice(1)) {
      const nx = [];
      for (const a of acc) for (const b of L) { const s = Math.max(a.s, b.s), e = Math.min(a.e, b.e == null ? Infinity : b.e); if (s < e) nx.push({ s, e, st: b.s > a.s ? b : a.st }); }
      acc = nx;
    }
    return acc.map(v => ({ s: v.s, e: v.e === Infinity ? null : v.e, st: v.st }));
  }

  /* the stops a source's stop puts on the injectors it feeds. X: the source's stop (null: it was deleted, id is its id).
     The injectors stop when all the running sources of the group are down together (one source alone: when it stops): from
     the time the last one stopped, «Source Well Down», id <that last stop's id>~injector. Down less than a day: the injectors
     run again when the first source runs again. A day or more: they stay stopped until the technician says the injection is
     back (the source runs to the flush until its turbidity samples are accepted); ue: when the sources ran again.
     Never on a stop the technician changed or ended himself (own), nor on an injector whose stop he deleted (st.nx), nor when
     the injector is stopped already at that time. Stops from a report (the report has the injectors too) and intermittent
     shut-ins put nothing. A standby source's stop only moves the stops it made while it was running.
     -> { put: [stops to write], del: [ids of stops to remove] } */
  function linked(dt, X, n, id, now, nameOf) {
    const put = [], del = []; id = X ? X.id : id;
    const counts = e => !!(e && !e.lk && e.src !== 'rep' && e.src !== 'int' && e.r !== INT);
    if (!counts(X)) { for (const e of dt) if (e && e.lk === id && !e.own) del.push(e.id); return { put, del }; }
    const nm = w => nameOf ? nameOf(w) || '' : '';
    const endOf = (s, e) => e != null && e - s < DAY ? e : null;
    const same = (e, s, end) => e.s === s && (e.e == null ? end == null : e.e === end);
    const mk = (w, st, s, end, ue, o, old) => Object.assign({}, old || {}, { id: st.id + '~' + w, w, s, e: end, ue, r: SWD, o, src: 'wsrc', lk: st.id, by: st.by || '', byn: st.byn || '', t: now });
    const R = n ? n.runOf(X.w) : [X.w];
    if (!n || !R.includes(X.w)) {   // a standby source: its stops follow it, no new ones
      for (const e of dt) {
        if (!e || e.lk !== id || e.own) continue;
        if ((X.nx || []).includes(e.w)) { del.push(e.id); continue; }
        const end = endOf(X.s, X.e), ue = X.e == null ? null : X.e;
        if (!same(e, X.s, end) || e.ue !== ue) put.push(mk(e.w, X, X.s, end, ue, e.o, e));
      }
      return { put, del };
    }
    // the running sources' stops at X's time, and the times they are all down together
    const lo = X.s, hi = X.e == null ? Infinity : X.e;
    const near = dt.filter(e => counts(e) && R.includes(e.w) && e.s < hi && (e.e == null || e.e > lo));
    const downs = R.every(r => near.some(e => e.w === r)) ? allDown(R.map(r => near.filter(e => e.w === r))) : [];
    const injs = n.inj.filter(i => i[4].includes(X.w) && i[0] !== X.w).map(i => i[0]);
    const o = R.map(nm).filter(Boolean).join(' / ');
    const want = new Map();
    for (const v of downs) for (const w of injs) if (!(v.st.nx || []).includes(w)) want.set(v.st.id + '~' + w, { w, v });
    const ids = new Set(near.map(e => e.id));
    for (const e of dt) {
      if (!e || !ids.has(e.lk) || !injs.includes(e.w)) continue;   // (an injector moved to another source keeps its stop)
      const q = want.get(e.id); want.delete(e.id);
      if (e.own) continue;
      if (!q) { del.push(e.id); continue; }
      const end = endOf(q.v.s, q.v.e); if (!same(e, q.v.s, end) || e.ue !== q.v.e) put.push(mk(q.w, q.v.st, q.v.s, end, q.v.e, o, e));
    }
    for (const [, q] of want) {
      const end = endOf(q.v.s, q.v.e);
      if (dt.some(e => e && e.w === q.w && !ids.has(e.lk) && e.s < (end == null ? Infinity : end) && (e.e == null || e.e > q.v.s))) continue;
      put.push(mk(q.w, q.v.st, q.v.s, end, q.v.e, o));
    }
    return { put, del };
  }

  /* the injectors still stopped by sources that ran again after a day or more: the technician is asked if the injection is
     back. -> [{ e: the injector's stop, x: the stop it came from, ue: when the sources ran again }] */
  function waiting(dt, ids) {
    const by = new Map(); for (const e of dt) if (e) by.set(e.id, e);
    const out = [];
    for (const e of dt) {
      if (!e || !e.lk || e.e != null || (ids && !ids.has(e.w))) continue;
      const x = by.get(e.lk), ue = e.ue != null ? e.ue : x && x.e != null ? x.e : null;
      if (x && ue != null) out.push({ e, x, ue });
    }
    return out;
  }

  const api = { net, without, linked, waiting, allDown, groupOf, DAY, SWD };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.WF = api;
})(typeof self !== 'undefined' ? self : this);
