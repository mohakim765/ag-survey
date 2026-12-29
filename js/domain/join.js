/* DOMAIN layer: two people wrote the same record and one of them did not have the other's yet (no network, or a page left open). The sync keeps the newest edit of a record; here is what the
   newest edit is when the record has more than one thing in it: each box, each part of a stop, by itself. Pure: no DOM, no storage, no network, no app state.

   ft: the time each box was written, in the record itself (a reading always had it; a point's, a chemical's and a stop's since this file). Beside the boxes it has:
     - a box that was emptied on purpose: its time stays in ft and its value is gone, so it does not come back from a phone that still has it;
     - `n`: the comment's time;   - `j`: the time the record was put together here (who does not have it in his ft has not seen what was put together),
       and up to a second more, by what is in it (`sign`): two phones that put one record together with two different ones have two different j, or each would look as if it had seen the other's.
   0.6.62 and older copy a reading's ft from edit to edit, whatever is in it, but write no time for an emptied box or a comment, drop a chemical's ft and leave a point's and a stop's as it was:
   so ft is believed for a point, a chemical, a stop and a comment only when it has the time of the record's last edit (`whole`).

   A side = { t: when the record was edited, d: the record (null: it was deleted), u: who wrote it (when d does not say), dev: the device it came from (when known), mine: this phone's, here: this phone wrote it last }.
   merge(k, a, b, o): a is the newer side, b the older. o = { base: the record this phone had before its own edits, { t, d, dev } or null, sure: the two never met (else the newer one may have been made on
   the older one: only what he shows he did not see comes back), gone(box, t): does the change log say that somebody emptied it after t (box: as in `boxes`; 'up': a stop that is said to be still open) }.
   -> { d, t, lost }: d is a.d itself when the newer one lacks nothing, else a new record with a time of its own, just after the newer one, that takes the place of both on every phone.
   lost: the boxes both wrote, whose older number did not stay: [{ f, a: that number, b: the one that stayed, by, byn: who wrote the one that stayed, t }]. */
(function (root) {
  'use strict';
  const keys = () => root.KEYS || require('../data/keys.js');
  const MET = 'j', PARTS = ['v', 'f', 'dr', 'rt'];
  const none = x => x == null || x === '', obj = x => !!x && typeof x === 'object' && !Array.isArray(x), num = x => typeof x === 'number' && isFinite(x);
  const canon = x => Array.isArray(x) ? x.map(canon) : obj(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, canon(x[k])])) : x, same = (x, y) => JSON.stringify(canon(x)) === JSON.stringify(canon(y));
  const copy = x => x == null ? x : JSON.parse(JSON.stringify(x));

  // ---- what is in a record, box by box: a reading's boxes and its comment (n), a chemical's 'part.code', a point's lines, a tank's one number (v)
  function boxes(p, d) {
    const o = {}; if (!obj(d)) return o; const put = (f, x) => { if (!none(x)) o[f] = x; };
    if (p === 'r') { for (const f in d.v || {}) put(f, d.v[f]); put('n', d.n); }
    else if (p === 'c') for (const q of PARTS) for (const c in d[q] || {}) put(q + '.' + c, d[q][c]);
    else if (p === 'p') for (const h in d.h || {}) put(h, d.h[h]);
    else put('v', d.v);
    return o;
  }
  const sign = x => { let h = 0; for (const c of JSON.stringify(canon(x))) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0) % 997; };
  // the newest time in a record's ft: [the box, the time], null when it has none
  const newest = d => { let m = null; for (const f in (d && d.ft) || {}) if (num(d.ft[f]) && (!m || d.ft[f] > m[1])) m = [f, d.ft[f]]; return m; };
  const whole = d => { const m = newest(d); return !!m && m[1] >= (Number(d.t) || 0); };
  /* the ft a record gets with its next edit: the one it has, or, when that cannot be believed, the record's own time for every box in it (an emptied box's time stays). */
  function ftOf(p, d) {
    if (!d) return {}; const o = Object.assign({}, d.ft), w = whole(d), b = boxes(p, d), t = Number(d.t) || 0;
    if (p === 'r') { for (const f in b) if (!num(o[f]) || (f === 'n' && !w)) o[f] = t; } else if (!w) for (const f in b) o[f] = t;
    return o;
  }
  // when box f of side x was written. No time of its own: the base's, when the number is still the base's
  function when(p, x, f, base) {
    const ft = x.d.ft || {}; if (num(ft[f]) && ((p === 'r' && f !== 'n') || whole(x.d))) return ft[f];
    if (base && base.d && base !== x && same(boxes(p, base.d)[f], boxes(p, x.d)[f])) return when(p, base, f);
    return Number(x.d.t) || x.t;
  }
  /* did the writer of y have v, a version that has box f? This phone always had its own base. Another writer had it when his record still carries v's newest edit, or when he wrote v himself
     (not when v was put together here and he shows no sign of it, nor when this phone wrote it, nor when v came from another device of his (dev): one person can have a phone and a computer). */
  function saw(y, v, f) {
    if (y.mine) return !!v.base; if ((y.t || 0) < (v.t || 0)) return false;
    const m = newest(v.d), ft = (y.d && y.d.ft) || {}, who = y.d ? y.d.by : y.u; if (m && m[0] !== f && ft[m[0]] === m[1]) return true;
    return !v.here && !!who && who === v.d.by && !(y.dev && v.dev && y.dev !== v.dev) && (!v.d.ft[MET] || ft[MET] === v.d.ft[MET]);
  }

  function box(p, a, b, o) {
    const base = o.base && o.base.d ? Object.assign({ base: 1 }, o.base) : null, A = boxes(p, a.d), B = boxes(p, b.d), O = base ? boxes(p, base.d) : {}, val = {}, ft = {}, from = {}, lost = []; let differs = false;
    for (const x of [a, b, base]) if (x && x.d && !x.d.ft) x.d = Object.assign({}, x.d, { ft: {} });
    const tomb = (x, f) => x.d && num(x.d.ft[f]) ? x.d.ft[f] : 0;
    const emptied = (f, t, x, y) => {   // side y lacks box f, that x has since t: was it taken out, or never seen?
      if (tomb(y, f) >= t) return true; if (o.gone && o.gone(f, t)) return true;
      if (saw(y, x, f)) return true; return !!base && same(O[f], boxes(p, x.d)[f]) && when(p, base, f) === t && saw(y, base, f);
    };
    for (const f of new Set([...Object.keys(A), ...Object.keys(B)])) {
      const ha = f in A, hb = f in B, ta = ha ? when(p, a, f, base) : 0, tb = hb ? when(p, b, f, base) : 0; let w = null;
      if (ha && hb) {
        w = same(A[f], B[f]) || ta >= tb ? a : b; const [L, W] = w === a ? [B[f], A[f]] : [A[f], B[f]];
        if (!same(L, W) && !same(L, O[f])) lost.push({ f, a: L, b: W, by: w.d.by || '', byn: w.d.byn || '', t: Math.max(ta, tb) });
      } else if (ha) w = emptied(f, ta, a, b) ? null : a; else w = emptied(f, tb, b, a) ? null : b;
      if (w) { val[f] = (w === a ? A : B)[f]; ft[f] = ha && hb && same(A[f], B[f]) ? Math.max(ta, tb) : w === a ? ta : tb; from[f] = w; } else ft[f] = Math.max(tomb(a, f), tomb(b, f), ta, tb);
      if (!same(val[f], A[f])) differs = true;
    }
    if (!differs) return { d: a.raw, lost: o.sure ? lost : [] };
    const t = Math.max(a.t, b.t) + 1; if (!Object.keys(val).length) return { d: null, t, lost };
    const m = a.d || b.d, out = {}, meta = () => { if (m.by !== undefined) out.by = m.by; if (m.byn !== undefined) out.byn = m.byn; out.t = m.t; };
    for (const x of [a, b]) for (const f in (x.d && x.d.ft) || {}) if (!(f in ft) && f !== MET && num(x.d.ft[f])) ft[f] = Math.max(tomb(a, f), tomb(b, f));   // (boxes emptied before, on either side)
    ft[MET] = t + sign([val, ft]);
    if (p === 'r') {
      out.v = {}; for (const f in val) if (f !== 'n') out.v[f] = val[f]; out.n = val.n || ''; out.ft = ft; meta();
      const cf = {}; for (const f in from) { const c = (from[f].d.cf || {})[f]; if (c != null && String(c) === String(val[f])) cf[f] = c; } if (Object.keys(cf).length) out.cf = cf;
      for (const f of ['wk', 'wt']) { const x = pick(f, a.d, b.d, base && base.d); if (x !== undefined) out[f] = x; }
    } else if (p === 'c') { for (const q of PARTS) for (const f in val) if (f.startsWith(q + '.')) (out[q] = out[q] || {})[f.slice(q.length + 1)] = val[f]; out.ft = ft; meta(); }
    else if (p === 'p') { out.h = {}; for (const f in val) out.h[f] = val[f]; const rt = [a, b].map(x => x.d && (num(x.d.rt) ? x.d.rt : Number(x.d.t))).filter(Boolean); if (rt.length) out.rt = Math.min(...rt); out.ft = ft; meta(); }
    else return { d: b.raw, t, lost };   // (a tank: one number, the older side's stays when the newer one had not seen it)
    return { d: out, t, lost };
  }
  // the factor and the target a reading was taken with: the side that changed it since the base, else the newer one's
  function pick(f, a, b, base) { const A = a && f in a, B = b && f in b; if (!A) return B ? b[f] : undefined; return B && base && f in base && same(a[f], base[f]) ? b[f] : a[f]; }

  // ---- a stop: when it began (s), when and by whom it was ended (e, with up and ws), its cause (r, with the technician's words o). A time without its seconds is the same time (the page has minutes only)
  const PART = { s: ['s'], e: ['e', 'up', 'ws'], r: ['r', 'o'] }, near = (x, y) => x == null || y == null ? x == null && y == null : Math.abs(x - y) < 60000;
  const eqPart = { s: (x, y) => near(x.s, y.s), e: (x, y) => near(x.e, y.e), r: (x, y) => x.r === y.r && (x.o || '') === (y.o || '') };
  // t is the time the stop was written down (it does not change, but in an injector's stop, that the app writes again with its source's: lk), so the edit's own time says if ft can be believed; a stop nobody edited needs none
  const stopWhole = (d, t) => { const m = newest(d); return m ? m[1] >= t : t <= (Number(d.t) || 0) + 2000; };
  // the ft of a stop with its next edit; t = the time of the edit before it
  function stopFt(d, t) { if (stopWhole(d, t || 0)) return Object.assign({}, d.ft); return Object.assign({}, d.ft, { s: t, e: t, r: t }); }
  function stop(a, b, o) {
    const A = a.d, B = b.d, base = o.base && o.base.d, W = !A.lk && stopWhole(A, a.t) && stopWhole(B, b.t), at = (d, g) => d.ft && num(d.ft[g]) ? d.ft[g] : Number(d.t) || 0, take = [], ft = {};
    for (const g in PART) {
      let w = a;
      if (!eqPart[g](A, B)) {
        if (W) w = at(A, g) >= at(B, g) ? a : b;
        else if (g === 'e' && A.e == null && o.gone && o.gone('up', (B.up && B.up.t) || B.e)) w = a;   // «لسه واقف», said after
        else if (base) w = eqPart[g](A, base) && !eqPart[g](B, base) ? b : a;
        else if (g === 'e' && A.e == null) w = b;
        if (w === b) take.push(g);
      }
      if (num((w.d.ft || {})[g])) ft[g] = w.d.ft[g];
    }
    const nx = [...new Set([...(A.nx || []), ...(B.nx || [])])], own = A.own || B.own; if (!take.length && nx.length === (A.nx || []).length && !own === !A.own) return { d: a.raw, lost: [] };
    const out = Object.assign({}, B, A), t = Math.max(a.t, b.t) + 1; for (const g of take) for (const f of PART[g]) if (f in B) out[f] = copy(B[f]); else delete out[f];
    if (nx.length) out.nx = nx; if (own) out.own = own; ft[MET] = t; out.ft = ft; return { d: out, t, lost: [] };
  }

  /* ---- a record of many small things that an engineer changes one at a time (a well's data, the settings, the injection network, a manifold's valves, the people of an area): what each side
     changed since the base. The same thing changed on both: the newer side's. Lists of names are lists: who was added is added, who was taken out is out. */
  const META = { by: 1, byn: 1, at: 1, t: 1 }, words = x => Array.isArray(x) && x.every(y => typeof y === 'string');
  function tri(o, a, b) {
    if (same(a, b) || same(b, o)) return a; if (same(a, o)) return b;
    if (words(a) && words(b) && (o === undefined || words(o))) { const O = o || []; return a.filter(x => b.includes(x) || !O.includes(x)).concat(b.filter(x => !a.includes(x) && !O.includes(x))); }
    if (!obj(a) || !obj(b)) return a; const O = obj(o) ? o : {}, out = {};
    for (const f of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = META[f] ? (f in a ? a[f] : b[f]) : tri(O[f], a[f], b[f]); if (x !== undefined) out[f] = x; }
    return out;
  }

  const BOX = { r: 1, c: 1, p: 1, d: 1 }, MANY = { cw: 1, cs: 1, wx: 1, mv: 1, ps: 1, pj: 1 };
  // the kinds put together here; a sub-list of the wells' records («av~…») and a well's place («w~…») are one answer each: the newest stays
  const kindOk = k => { const [p, a] = keys().split(k); return !!BOX[p] || p === 'e' || (!!MANY[p] && !/^[a-z]{1,2}~/.test(a || '')); };
  // the kinds where a newer record that has not seen the older one can be told from one that has, by what is in it
  const shows = k => { const p = keys().split(k)[0]; return p === 'e' || (!!BOX[p] && p !== 'd'); };
  function merge(k, a, b, o) {
    const [p, id] = keys().split(k), side = x => Object.assign({}, x, { raw: x.d }), asIs = { d: a.d, lost: [] }; a = side(a); b = side(b); o = o || {};
    if (!kindOk(k) || (!a.d && !b.d)) return asIs;
    if (BOX[p]) return box(p, a, b, o);
    if (p === 'e') { if (a.d && b.d) return stop(a, b, o); return String(id).includes('~') || !a.d ? asIs : { d: null, t: Math.max(a.t, b.t) + 1, lost: [] }; }   // deleted is deleted (a stop the app makes for an injector comes and goes with its source's)
    if (!o.sure || !o.base || !a.d || !b.d || Math.min(a.t, b.t) < o.base.t) return asIs;
    const d = tri(o.base.d == null ? undefined : o.base.d, a.d, b.d); return same(d, a.d) ? asIs : { d: copy(d), t: Math.max(a.t, b.t) + 1, lost: [] };
  }

  /* ---- one stop written on two phones is two stops of the well. Whoever says «رجع اشتغل» ends the one his phone has; the others that began before that and were written down before he said it are over
     too. -> [{ o: a stop still open, x: the one that was ended }]. mine(id): did this phone write that stop (one of the two has to be: another phone's are its own to end);
     again(stop, t): does the change log say after t that it is still open */
  function twins(dt, wells, mine, again) {
    const out = [];
    for (const o of dt) {
      if (!o || o.e != null || o.lk || !wells.has(o.w)) continue; let best = null;
      for (const x of dt) {
        if (!x || x === o || x.w !== o.w || x.e == null || x.lk || x.e <= o.s) continue; const said = x.up ? x.up.t : x.t;
        if (!(o.t <= said) || (o.ft && o.ft.e > said) || !(mine(o.id) || mine(x.id)) || again(o, said)) continue; if (!best || x.e > best.e) best = x;
      }
      if (best) out.push({ o, x: best });
    }
    return out;
  }

  root.JOIN = { MET, boxes, newest, whole, ftOf, stopFt, merge, twins, kindOk, shows, same };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.JOIN;
})(typeof window !== 'undefined' ? window : globalThis);
