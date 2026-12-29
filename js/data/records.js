/* DATA layer: the records. How the phone's own copy of the data (the state S) is cut into records (key + value, data/keys.js) and put
   back together: get(key) reads one record out of the state, set(key, value) writes one into it (a null value deletes it), and
   eachKey(put) walks every record on this phone. This is the SCHEMA of the sync: what a record of each kind looks like in the state,
   and what a change from another phone is allowed to do to it. It knows nothing of the network, the queue or the backend (that is
   sync.js and data/gateway_*.js); a backend that stores records differently (tables) maps them from here.
   app.js tells it where the state is and what to call for the three things only the screens can do:
   RECORDS.init({ getS, seedPart(ver, i), onSeed(ver, i, data), onGone(hash) }). */
(function (root) {
  'use strict';
  let C = { getS: () => { throw new Error('RECORDS.init({getS}) first'); } };
  const S = () => C.getS();
  const st = () => S().sync;
  const clone = x => x == null ? null : JSON.parse(JSON.stringify(x));
  const strip = d => { if (!d || typeof d !== 'object' || Array.isArray(d)) return d; const o = {}; for (const k in d) if (k[0] !== '_') o[k] = d[k]; return o; };
  const DAY_KEYS = { r: 'r', d: 'd', p: 'p', c: 'c', cv: 'cv' };   // cv: a box of the admin's own tabs (cv|day|area~tab~box)
  const PLAN = { pm: 'maint', pw: 'work', pt: 'tasks' };
  // the engineer's lists that travel as records of the wells (kind cw, so the backend needs nothing new): what he changed in Avocet's list («av~<tab>~<name>»),
  // what he answered on the hidden wells («hq~<well>»), the last uploaded production report in its parts («rb~<part>», repday.js) and what he answered on the wells it has no row for
  // («rn~<well>»), his answers for the daily email («ml~<item>», pmcheck.js). A well's own id never starts like that.
  const CWX = { 'av~': 'avx', 'hq~': 'hq', 'rb~': 'rbs', 'rn~': 'rnw', 'ml~': 'mla' }, cwx = a => CWX[String(a).slice(0, 3)] || '';
  // a version that did not know one of these lists kept its records among the wells' changes: put where they belong once this one opens
  function regroup(state) { const c = state.cfg; for (const id of Object.keys(c.edits || {})) { const m = cwx(id); if (m) { (c[m] = c[m] || {})[id.slice(3)] = c.edits[id]; delete c.edits[id]; } } }
  const UMAP = { uc: 'ucode', ur: 'ureq', uq: 'uprof' };   // codes from the admin, password requests, requests to change a name / number

  function planObj(day, aid) { const s = S(); s.plan = s.plan || {}; return s.plan[day + '|' + aid] || (s.plan[day + '|' + aid] = { staff: [], maint: [], work: [], tasks: [] }); }
  function findFromEnd(arr, id) { for (let i = arr.length - 1; i >= 0; i--) if (arr[i] && arr[i].id === id) return i; return -1; }

  function get(k) {
    const s = S(), [p, a, b, c] = root.KEYS.split(k);
    if (DAY_KEYS[p]) { const D = s.days[a]; return D && D[p] && D[p][b] ? clone(D[p][b]) : null; }
    if (p === 'e') { const i = findFromEnd(s.dt, a); return i < 0 ? null : clone(s.dt[i]); }
    if (p === 's') { const i = findFromEnd(s.samples, a); return i < 0 ? null : clone(s.samples[i]); }
    if (p === 'ps') { const pl = s.plan && s.plan[a + '|' + b]; return pl ? clone(pl.staff) : null; }
    if (PLAN[p]) { const pl = s.plan && s.plan[a + '|' + b]; if (!pl) return null; const i = findFromEnd(pl[PLAN[p]], c); return i < 0 ? null : clone(pl[PLAN[p]][i]); }
    if (p === 'cw') { const m = cwx(a); if (m) return s.cfg[m] && s.cfg[m][a.slice(3)] ? clone(s.cfg[m][a.slice(3)]) : null; return s.cfg.edits[a] ? clone(s.cfg.edits[a]) : null; }
    if (p === 'nw') return s.cfg.newWells && s.cfg.newWells[a] ? clone(s.cfg.newWells[a]) : null;
    if (p === 'ir') return s.cfg.irot ? clone(s.cfg.irot) : null;   // the intermittent rotation (the daily email)
    if (p === 'wx') return s.cfg.wfx ? clone(s.cfg.wfx) : null;     // the engineer's water-flood network: design capacities, wells supported
    if (p === 'tk') return s.cfg.mtk ? clone(s.cfg.mtk) : null;     // the EPF's oil truck every other day (the daily email)
    if (p === 'cs') return Object.assign({ prodDayStart: s.cfg.prodDayStart, dieselMin: s.cfg.dieselMin, gasDiffPct: s.cfg.gasDiffPct, chemMin: clone(s.cfg.chemMin || {}), req: clone(s.cfg.req || {}), dev: clone(s.cfg.dev || {}) }, s.cfg.mu && Object.keys(s.cfg.mu).length ? { mu: clone(s.cfg.mu) } : {}, s.cfg.cp ? { cp: s.cfg.cp } : {}, s.cfg.fo ? { fo: clone(s.cfg.fo) } : {});   // fo: the boxes an engineer took away or brought back (L.fieldsOf); mu: the unit of the dose of each methanol point, once an engineer picked one
    if (p === 'u') return s.users[a] ? clone(s.users[a]) : null;
    if (UMAP[p]) { const m = s[UMAP[p]]; return m && m[a] ? clone(m[a]) : null; }
    if (p === 'ux') return s.gone && s.gone[a] ? { del: 1 } : s.freed && s.freed[a] ? { free: 1 } : null;   // removed / the admin freed the name
    if (p === 'sd') return C.seedPart ? C.seedPart(a, +b) : null;   // the wells' data, in parts, for the web version
    if (p === 'pj') { const L = s.jobs && s.jobs[a]; if (!L) return null; const i = findFromEnd(L, b); return i < 0 ? null : clone(L[i]); }
    if (p === 'a') { const i = findFromEnd(s.audit, a); return i < 0 ? null : clone(s.audit[i]); }
    if (p === 'rp') return s.reps && s.reps[a] ? clone(s.reps[a]) : null;   // a comparison with the daily report
    if (p === 'wt') return s.tests && s.tests[a] ? clone(s.tests[a]) : null;   // a well's newest test (from the reports)
    if (p === 'en') return s.eng && s.eng[a] ? clone(s.eng[a]) : null;       // Rig & Rigless of an engineering report
    if (p === 'as') return s.avs && s.avs[a] ? clone(s.avs[a]) : null;       // the last Avocet sheet of a day (what changed since)
    if (p === 'hf') return s.hfix && s.hfix[a] && s.hfix[a][b] ? clone(s.hfix[a][b]) : null;   // a well's hours a report set for a day
    if (p === 'lk') return s.locks && s.locks[a] ? clone(s.locks[a]) : null;   // an account locked after 7 wrong passwords (only the admin opens it)
    if (p === 'dv') return s.devst && s.devst[a] ? clone(s.devst[a]) : null;   // the admin stopped / brought back a device
    if (p === 'sec') return s.sec ? clone(s.sec) : null;                       // the admin closed / opened the old shared key
    if (p === 'mv') return s.mfv && s.mfv[a] ? clone(s.mfv[a]) : null;         // a manifold's valves as they really are (the admin sets them)
    if (p === 'mq') return s.mfq && s.mfq[a] ? clone(s.mfq[a]) : null;         // an engineer asks the admin to change a manifold's valves
    if (p === 'up') return s.upd ? clone(s.upd) : null;                        // the admin sent a new version of the app
    if (p === 'tb') return s.cfg.tabs ? clone(s.cfg.tabs) : null;              // the admin's tabs: the area tabs and follow-up sections, his own tabs
    return null;
  }
  // a record written by a person who was removed (their old phone): keep the values, drop the name
  function unname(d, s) {
    if (!s.gone || !d || typeof d !== 'object') return d;
    const g = v => typeof v === 'string' && v !== '' && s.gone[root.L.uhash(v)];
    const w = v => { if (Array.isArray(v)) return v.map(w); if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = w(v[k]); if (g(o.by)) { o.by = ''; o.byn = ''; } if (g(o.refn)) o.refn = ''; return o; } return v; };
    return w(d);
  }
  // a record of another phone (or a file) as this phone keeps it: a reading's own corrections (L.readFix), before it is compared or put together with the one here
  const fix = (k, d) => d && d.v && root.KEYS.split(k)[0] === 'r' ? root.L.readFix(clone(d)) : d;
  function set(k, d) {
    if (!root.KEYS.safe(k)) return;   // a key named like an object's own property ("__proto__"...) is never applied: the records live in plain objects
    const s = S(), [p, a, b, c] = root.KEYS.split(k); d = unname(strip(d), s);
    if (p === 'r' && d && d.v) root.L.readFix(d);   // the hertz of a panel, «--», an old SRP reading
    if (DAY_KEYS[p]) { if (d) { const D = s.days[a] || (s.days[a] = { r: {}, d: {}, p: {}, c: {} }); (D[p] = D[p] || {})[b] = d; } else if (s.days[a] && s.days[a][p]) delete s.days[a][p][b]; return; }
    const upsert = (arr, id) => { const i = findFromEnd(arr, id); if (d) { if (i < 0) arr.push(d); else arr[i] = d; } else if (i >= 0) arr.splice(i, 1); };
    if (p === 'e') return upsert(s.dt, a);
    if (p === 's') return upsert(s.samples, a);
    if (p === 'ps') { planObj(a, b).staff = Array.isArray(d) ? d : []; return; }
    if (PLAN[p]) return upsert(planObj(a, b)[PLAN[p]], c);
    if (p === 'cw' && cwx(a)) { const m = cwx(a), o = s.cfg[m] = s.cfg[m] || {}; if (d && Object.keys(d).length) o[a.slice(3)] = d; else delete o[a.slice(3)]; return; }
    if (p === 'cw') { if (d && Object.keys(d).length) s.cfg.edits[a] = d; else delete s.cfg.edits[a]; return; }
    if (p === 'nw') { s.cfg.newWells = s.cfg.newWells || {}; if (d) s.cfg.newWells[a] = d; else delete s.cfg.newWells[a]; return; }
    if (p === 'ir') { if (d) s.cfg.irot = d; return; }
    if (p === 'wx') { if (d) s.cfg.wfx = d; return; }
    if (p === 'tk') { if (d) s.cfg.mtk = d; return; }
    if (p === 'cs') { if (d) { for (const f of ['prodDayStart', 'dieselMin', 'gasDiffPct']) if (typeof d[f] === 'number') s.cfg[f] = d[f]; if (d.chemMin && typeof d.chemMin === 'object') s.cfg.chemMin = d.chemMin; if (d.req && typeof d.req === 'object' && !Array.isArray(d.req)) s.cfg.req = d.req; if (d.dev && typeof d.dev === 'object' && !Array.isArray(d.dev)) s.cfg.dev = d.dev; if (d.mu && typeof d.mu === 'object' && !Array.isArray(d.mu)) s.cfg.mu = d.mu; if (typeof d.cp === 'string' && d.cp) s.cfg.cp = d.cp; if (d.fo && typeof d.fo === 'object' && !Array.isArray(d.fo)) s.cfg.fo = d.fo; } return; }
    if (p === 'u') {   // a removed person never comes back
      if (!d || (s.gone && s.gone[root.L.uhash(a)])) return;
      if (d.nph) { const o = s.users[a]; d = Object.assign({}, d); delete d.nph; if (o && o.ph && (o.pt || 0) === (d.pt || 0)) d.ph = o.ph; }   // the sheet keeps other people's password; a known one stays if it did not change
      else if (!d.ph) { const o = s.users[a]; if (o && o.ph && (o.pt || 0) === (d.pt || 0)) d = Object.assign({}, d, { ph: o.ph }); }   // the admin activated him / changed his job (the admin's phone has no password hash)
      s.users[a] = d; return;
    }
    if (p === 'lk') { s.locks = s.locks || {}; if (d && d.on && !(Number(d.until) > 0 && Number(d.until) <= Date.now())) s.locks[a] = d; else delete s.locks[a]; return; }   // (a pause that has ended is no lock)
    if (p === 'dv') { s.devst = s.devst || {}; if (d) s.devst[a] = d; else delete s.devst[a]; return; }
    if (p === 'sec') { if (d) s.sec = d; return; }
    if (p === 'mv') { s.mfv = s.mfv || {}; if (d && d.v) s.mfv[a] = d; return; }
    if (p === 'mq') { s.mfq = s.mfq || {}; if (d) s.mfq[a] = d; else delete s.mfq[a]; return; }
    if (p === 'up') { if (d && /^\d+\.\d+\.\d+$/.test(String(d.v))) s.upd = d; return; }
    if (p === 'tb') { if (d && typeof d === 'object' && !Array.isArray(d)) s.cfg.tabs = d; return; }
    if (UMAP[p]) { const m = s[UMAP[p]] || (s[UMAP[p]] = {}); if (d && !(s.gone && s.gone[root.L.uhash(a)])) m[a] = d; else delete m[a]; return; }
    if (p === 'sd') { if (C.onSeed) C.onSeed(a, +b, d); return; }
    if (p === 'ux') { if (d && d.del) { s.gone = s.gone || {}; s.gone[a] = 1; if (s.freed) delete s.freed[a]; if (C.onGone) C.onGone(a); } else if (d && d.free) { if (s.gone) delete s.gone[a]; s.freed = s.freed || {}; s.freed[a] = Date.now(); } return; }
    if (p === 'pj') { s.jobs = s.jobs || {}; return upsert(s.jobs[a] || (s.jobs[a] = []), b); }
    if (p === 'a') return upsert(s.audit, a);
    if (p === 'rp') { s.reps = s.reps || {}; if (d) s.reps[a] = d; else delete s.reps[a]; }
    if (p === 'wt') { s.tests = s.tests || {}; if (d) s.tests[a] = d; else delete s.tests[a]; }
    if (p === 'en') { s.eng = s.eng || {}; if (d) s.eng[a] = d; else delete s.eng[a]; }
    if (p === 'as') { s.avs = s.avs || {}; if (d) s.avs[a] = d; else delete s.avs[a]; }
    if (p === 'hf') { s.hfix = s.hfix || {}; if (d) (s.hfix[a] = s.hfix[a] || {})[b] = d; else if (s.hfix[a]) { delete s.hfix[a][b]; if (!Object.keys(s.hfix[a]).length) delete s.hfix[a]; } }
  }

  // every record on this phone: put(key, time written on it)
  function eachKey(put) {
    const s = S();
    for (const day in s.days) for (const p in DAY_KEYS) for (const id in (s.days[day][p] || {})) { const x = s.days[day][p][id]; put(root.KEYS.make(p, day, id), x && x.t); }
    for (const e of s.dt) put(root.KEYS.e(e.id), e.t);
    for (const x of s.samples) put(root.KEYS.s(x.id), x.t || x.ts);
    for (const key in s.plan || {}) { const [day, aid] = key.split('|'), pl = s.plan[key]; if (pl.staff.length) put(root.KEYS.ps(day, aid)); for (const p in PLAN) for (const it of pl[PLAN[p]]) put(root.KEYS.make(p, day, aid, it.id), it.t); }
    for (const day in s.jobs || {}) for (const j of s.jobs[day]) put(root.KEYS.pj(day, j.id), j.t);
    for (const id in s.cfg.edits) put(root.KEYS.cw(id), s.cfg.edits[id].at);
    for (const q in CWX) for (const id in s.cfg[CWX[q]] || {}) put(root.KEYS.cw(q + id), s.cfg[CWX[q]][id].at);
    for (const id in (s.cfg.newWells || {})) put(root.KEYS.nw(id), s.cfg.newWells[id].at);
    if (s.cfg.irot) put(root.KEYS.ir(), s.cfg.irot.at);
    if (s.cfg.wfx) put(root.KEYS.wx(), s.cfg.wfx.at);
    if (s.cfg.mtk) put(root.KEYS.tk(), s.cfg.mtk.at);
    if (s.cfg.tabs) put(root.KEYS.tb(), s.cfg.tabs.at);
    // settings: only when this phone changed them, so a new phone doesn't push the defaults over the admin's values
    const y = st(), D = root.SEED || {}; if (y.mt.cs || ['prodDayStart', 'dieselMin', 'gasDiffPct'].some(f => D[f] != null && s.cfg[f] !== D[f]) || Object.keys(s.cfg.chemMin || {}).length || Object.keys(s.cfg.req || {}).length || Object.keys(s.cfg.dev || {}).length) put(root.KEYS.cs());
    for (const u in s.users) if (!s.users[u]._seed) put(root.KEYS.u(u), s.users[u].at);   // the admin account from the seed is on every phone already
    for (const p in UMAP) for (const u in s[UMAP[p]] || {}) put(root.KEYS.make(p, u), s[UMAP[p]][u].t);
    for (const h in s.gone || {}) put(root.KEYS.ux(h));
    for (const h in s.freed || {}) put(root.KEYS.ux(h), s.freed[h]);
    for (const u in s.locks || {}) if (s.locks[u].why !== 'pause') put(root.KEYS.lk(u), s.locks[u].t);   // (the sheet's own pause is not ours to send back: that would be a new wrong password to it)
    for (const d in s.reps || {}) put(root.KEYS.rp(d), s.reps[d].t);
    for (const id in s.tests || {}) put(root.KEYS.wt(id), s.tests[id].t);
    for (const d in s.eng || {}) put(root.KEYS.en(d), s.eng[d].t);
    for (const d in s.avs || {}) put(root.KEYS.as(d), s.avs[d].t);
    for (const d in s.hfix || {}) for (const id in s.hfix[d]) put(root.KEYS.hf(d, id), s.hfix[d][id].t);
    for (const m in s.mfv || {}) put(root.KEYS.mv(m), s.mfv[m].t);
    for (const q in s.mfq || {}) put(root.KEYS.mq(q), s.mfq[q].dt || s.mfq[q].t);
    for (const x of s.audit) { if (!x.id) x.id = 'a' + x.ts.toString(36) + Math.random().toString(36).slice(2, 6); put(root.KEYS.a(x.id), x.ts); }
  }
  const init = ctx => { C = ctx; };
  root.RECORDS = { init, get, set, fix, eachKey, regroup, strip, DAY_KEYS, PLAN, UMAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RECORDS;
})(typeof window !== 'undefined' ? window : globalThis);
