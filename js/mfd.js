/* A manifold drawing with valves that open and close, and where each well's flow goes.
   The drawing, the valves, the pipes and the wells come with the wells' data (SEED.mfd); nothing about a field is in this file. */
(function (root) {
  'use strict';
  const GREEN = '#1e7e34', RED = '#c62828', MARK = '#f59e0b';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  // the state a manifold starts with: the approved one (or the drawing's own), every valve OP or CL
  function full(m, v) { const o = {}; for (const x of m.draw.valves) o[x.id] = (v && v[x.id]) || m.init[x.id] || 'CL'; return o; }
  // the valves that differ between two states
  function diff(m, a, b) { const o = {}; for (const x of m.draw.valves) if (a[x.id] !== b[x.id]) o[x.id] = b[x.id]; return o; }

  // which outlets each inlet reaches through open valves (a check valve: one way only)
  function reach(m, st) {
    const adj = {}, add = (a, b) => (adj[a] = adj[a] || []).push(b);
    for (const [a, b, v, both] of m.edges) if (st[v] === 'OP') { add(a, b); if (both) add(b, a); }
    const out = {};
    for (const i in m.inlets) {
      const s0 = m.inlets[i], seen = new Set([s0]), q = [s0];
      while (q.length) { const x = q.shift(); for (const y of adj[x] || []) if (!seen.has(y)) { seen.add(y); q.push(y); } }
      out[i] = m.sinks.filter(s => seen.has(s.k)).map(s => s.k);
    }
    return out;
  }

  // each well: where it goes, and the oil, water and gas on each outlet (an inlet that reaches two outlets splits evenly)
  // rate(well) -> { on, why, oil, water, gas, t }
  function alloc(m, st, rate) {
    const R = reach(m, st), sinks = {}, z = () => ({ oil: 0, water: 0, gas: 0, n: 0 });
    for (const s of m.sinks) sinks[s.k] = z();
    const blocked = z(), wells = [];
    for (const x of m.wells) {
      const f = rate(x), to = R[x.in] || [];
      let go;
      if (!f.on) go = { k: 'off', why: f.why };
      else if (!x.path.every(v => st[v] === 'OP')) go = { k: 'shut', why: x.path.filter(v => st[v] !== 'OP') };
      else if (!to.length) go = { k: 'blocked' };
      else go = { k: 'flow', to };
      if (go.k === 'flow') for (const k of to) { const s = sinks[k], sh = 1 / to.length; s.oil += f.oil * sh; s.water += f.water * sh; s.gas += f.gas * sh; s.n++; }
      if (go.k === 'blocked') { blocked.oil += f.oil; blocked.water += f.water; blocked.gas += f.gas; blocked.n++; }
      wells.push({ x, f, go });
    }
    return { R, sinks, blocked, wells };
  }

  // ---------------- the wells on the manifolds ----------------
  // A place is [manifold, slot]. The slot is a header's name, or, on a manifold that has a drawing, the number of an inlet: there the valves say which header the inlet is on.
  // P = { well: place }. feeds: the wells that come into the drawn manifold m, each with its inlet, the valves on its way and its line. A well moved off its own line's inlet
  // keeps its own valve; a well that has no line of its own there comes on a new one, with no valve. A line may bring another manifold (l.m) with all its wells, or with the ones
  // on one of its headers (l.h). m.pool: the manifolds whose lines all come here while nobody knows which well is on which line: such a well is shared evenly between them (k)
  const inlet = (m, i) => m.way ? String(i) : +i;   // an inlet's name: a number, or as the drawing calls it
  function feeds(m, P) {
    const L = m.lines || [], base = {}, out = [], ord = Object.keys(m.inlets), at = x => ord.indexOf(String(x.in)); for (const x of m.wells) base[x.w] = x;
    for (const w in P) {
      const [q, h] = P[w], b = base[w], up = L.filter(l => l.m === q);
      if (up.length) {
        const own = up.filter(l => l.h == null || l.h === h), to = own.length ? own : !h && (m.pool || []).includes(q) ? up : [];
        for (const l of to) out.push(Object.assign({ w, in: l.in, path: l.path, ln: l.id, km: b ? b.km : null }, to.length > 1 ? { k: 1 / to.length } : {})); continue;
      }
      if (q !== m.id || !m.inlets[h]) continue;
      const l = b && L.find(y => y.id === b.ln && !y.m), home = l && String(l.in) === String(h);
      out.push({ w, in: inlet(m, h), path: home ? l.path : b && b.own ? [b.own] : [], ln: l ? l.id : '+' + w, km: null });
    }
    return out.sort((x, y) => at(x) - at(y));
  }
  // the header(s) an inlet is on: 'A', 'B', 'A+B' or ''. Its valve on header h is IN<inlet>-<h>, unless the drawing says which valves are on its way there (m.way: {inlet: {h: [valves]}})
  const headers = m => m.hd || (m.split ? m.split.h : []).map(x => x.k);
  const wayOf = (m, i) => m.way ? m.way[i] || {} : Object.fromEntries(headers(m).map(h => [h, [`IN${i}-${h}`]]));
  const hdrOf = (m, st, i) => { const w = wayOf(m, i); return Object.keys(w).filter(h => w[h].every(v => st[v] === 'OP')).join('+'); };

  /* what every inlet, line and outlet carries. rate(well) -> { on, why, oil, water, gas (a day), hr (hours of the day), tf (deg F at the wellhead, or null) }
     The temperature: a well's or a line's flow cools towards the ground on its way, T = Tg + (T0 - Tg) * e^(-U * pi * D * length / (flow * heat)); where flows meet, the mean by their heat.
     set: U (BTU/hr ft2 F), tg, sgo, cpo, sgw, cpw, td (deg F of a wellhead with none), od (inches, of a well's own line), and 'tl:<line>' = the temperature measured at the manifold */
  const FTKM = 3280.84;
  // (a drawing with no m.heat has no temperatures.) An inlet that reaches two outlets splits evenly, or by the outlets' own factors (sinks[].f)
  function flow(m, st, F, rate, set) {
    const R = reach(m, st), H = Object.assign({}, m.heat, set || {}), z = () => ({ oil: 0, water: 0, gas: 0, hc: 0, ht: 0, n: 0, T: null }), add = (o, x, k) => { for (const f of ['oil', 'water', 'gas', 'hc', 'ht']) o[f] += x[f] * k; };
    const cool = (T, od, km, hc) => hc > 0 && km > 0 ? H.tg + (T - H.tg) * Math.exp(-H.U * Math.PI * od / 12 * km * FTKM / hc) : T;
    const inlets = {}, sinks = {}, lines = {}, wells = [], blocked = z(), fac = {}; for (const s of m.sinks) fac[s.k] = s.f || 1; for (const i in m.inlets) inlets[i] = Object.assign(z(), { w: [], to: R[i] || [], h: hdrOf(m, st, i) }); for (const s of m.sinks) sinks[s.k] = z();
    for (const x of F) {
      const f = rate(x.w), to = R[x.in] || []; let go;
      if (!f.on) go = { k: 'off', why: f.why };
      else if (!x.path.every(v => st[v] === 'OP')) go = { k: 'shut', why: x.path.filter(v => st[v] !== 'OP') };
      else go = to.length ? { k: 'flow', to } : { k: 'blocked' };
      wells.push({ x, f, go }); inlets[x.in].w.push(x.w);
      if (go.k !== 'flow' && go.k !== 'blocked') continue;
      const l = lines[x.ln] = lines[x.ln] || Object.assign(z(), { id: x.ln, in: x.in, run: 0 }), k = x.k || 1, hc = m.heat ? 350 / 24 * (f.oil * H.sgo * H.cpo + f.water * H.sgw * H.cpw) * k : 0, run = hc * 24 / (f.hr || 24);   // hc: BTU/hr F over the whole day; run: while the well runs
      l.n++; l.run += run; add(l, { oil: f.oil * k, water: f.water * k, gas: f.gas * k, hc, ht: hc ? hc * cool(f.tf == null ? H.td : f.tf, H.od, x.km, run) : 0 }, 1);
    }
    for (const id in lines) {
      const l = lines[id], d = (m.lines || []).find(y => y.id === id) || { km: H.km, od: H.od }, meas = H['tl:' + id]; l.T0 = l.hc ? l.ht / l.hc : null; l.est = l.hc ? cool(l.T0, d.od, d.km, l.run) : null; l.T = l.hc && typeof meas === 'number' ? meas : l.est; l.q = l.oil + l.water;
      const i = inlets[l.in]; i.n += l.n; add(i, Object.assign({}, l, { ht: l.hc * (l.T || 0) }), 1);
    }
    const mean = o => { o.T = o.hc ? o.ht / o.hc : null; o.q = o.oil + o.water; return o; };
    for (const k in inlets) { const i = mean(inlets[k]); if (!i.n) continue; if (!i.to.length) { add(blocked, i, 1); blocked.n += i.n; } const sum = i.to.reduce((a, s) => a + fac[s], 0); for (const s of i.to) { add(sinks[s], i, fac[s] / sum); sinks[s].n += i.n; } }
    for (const k in sinks) mean(sinks[k]); mean(blocked);
    return { inlets, sinks, lines, wells, blocked };
  }

  /* every way to put the inlets on the two headers, each header on its own separator (m.split: h: [{k: header, s: outlet}, the other], in: the inlets that can go on both), and the best ones.
     C = flow(...) now; set: the weights liq, heat, wat, oil, gas, the biggest share of the liquid in one separator max (%), the sizes capA and capB (both, or none = half and half), hl (%) */
  function splits(m, C, set) {
    const D = m.split, H = Object.assign({}, D.set, set || {}), IS = D.in.filter(i => C.inlets[i]), I = IS.map(i => C.inlets[i]), live = I.map(i => i.n > 0 && i.q > 0), all = [];
    const caps = H.capA > 0 && H.capB > 0, share = caps ? H.capA / (H.capA + H.capB) : 0.5, two = live.filter(Boolean).length + I.filter((x, j) => live[j] && x.h !== D.h[0].k && x.h !== D.h[1].k).length;
    const pct = (a, b) => a + b === 0 ? 0 : Math.abs(a - b) / (a + b) * 100, W = ['liq', 'heat', 'wat', 'oil', 'gas'], sum = W.reduce((s, k) => s + (H[k] || 0), 0) || 1;
    for (let k = 0; k < 1 << IS.length; k++) {
      const to = IS.map((_, j) => (k >> (IS.length - 1 - j)) & 1), side = [0, 1].map(() => ({ oil: 0, water: 0, gas: 0, hc: 0, ht: 0 })); I.forEach((x, j) => { for (const f in side[0]) side[to[j]][f] += x[f]; });
      const [a, b] = side.map(x => Object.assign(x, { q: x.oil + x.water, T: x.hc ? x.ht / x.hc : null })), moves = IS.filter((_, j) => live[j] && I[j].h !== D.h[to[j]].k);
      // each pair of a split and its mirror counts once while the separators are taken as equal: the one with fewer moves
      if (to.some((t, j) => t && !live[j]) || !(a.q > 0 && b.q > 0) || !(caps || 2 * moves.length < two || (2 * moves.length === two && !to[Math.min(2, to.length - 1)]))) continue;
      const d = { liq: Math.abs(a.q / (a.q + b.q) - share) * 200, heat: Math.abs(a.T - b.T), wat: pct(a.water, b.water), oil: pct(a.oil, b.oil), gas: pct(a.gas, b.gas) }, big = Math.max(a.q, b.q) / (a.q + b.q) * 100, tie = moves.length / 1e6 + (k + 1) / 1e9;
      all.push({ in: [0, 1].map(s => IS.filter((_, j) => live[j] && to[j] === s)), side: [a, b], d, big, moves, score: W.reduce((s, x) => s + d[x] * (H[x] || 0), 0) / sum, tie, wet: Math.abs(a.water / a.q - b.water / b.q) * 100 });
    }
    const best = (f, ok) => all.filter(ok || (x => x.big <= H.max)).reduce((p, x) => !p || f(x) + x.tie < f(p) + p.tie ? x : p, null);
    return { all, now: all.find(x => !x.moves.length) || null, share, caps, best: { all: best(x => x.score), liq: best(x => x.d.liq, () => true), heatin: best(x => x.d.heat, x => x.d.liq <= H.hl), heat: best(x => x.d.heat), wet: best(x => -x.wet) }, top: all.filter(x => x.big <= H.max).sort((x, y) => x.score + x.tie - y.score - y.tie).slice(0, 8) };
  }
  // the valves of a split: every inlet it names on its header only; and does each header go to its own separator with the valves as they are?
  function splitValves(m, st, sp) { const o = Object.assign({}, st); sp.in.forEach((l, s) => l.forEach(i => m.split.h.forEach((h, j) => { o[`IN${i}-${h.k}`] = j === s ? 'OP' : 'CL'; }))); return o; }
  function splitOk(m, st) { const i = m.split.in[0]; return m.split.h.every((h, j) => { const o = Object.assign({}, st); m.split.h.forEach((y, k) => { o[`IN${i}-${y.k}`] = k === j ? 'OP' : 'CL'; }); const r = reach(m, o)[i]; return r.length === 1 && r[0] === h.s; }); }
  /* An inlet put on one header only. Where the inlets of a column share its valves (m.col: [{in: [inlets], v: [the valves between them and the headers]}]), the valves are looked for:
     the fewest changes that put it there and keep the column's other inlets where they are. go: the ones that move with it; free: the ones that may end anywhere (nothing flows in them).
     null = there is no such state of the valves */
  function onHeader(m, st, i, h, go, free) {
    const o = Object.assign({}, st); if (!m.way) { for (const y of headers(m)) o[`IN${i}-${y}`] = y === h ? 'OP' : 'CL'; return o; }
    i = String(i); const c = m.col.find(x => x.in.includes(i)), mv = [i].concat(go || []), want = {}; let best = null, low = 1e9;
    for (const j of c.in) { want[j] = mv.includes(j) ? h : hdrOf(m, st, j); if (!mv.includes(j)) continue; const w = wayOf(m, j)[h]; if (!w) return null; for (const v of w) if (!c.v.includes(v)) o[v] = 'OP'; }
    for (let k = 0; k < 1 << c.v.length; k++) {
      const t = Object.assign({}, o); let n = 0; c.v.forEach((v, j) => { t[v] = k >> j & 1 ? 'OP' : 'CL'; if (t[v] !== st[v]) n++; }); if (n >= low) continue;
      for (const j of c.in) if (hdrOf(m, t, j) !== want[j]) { if (!mv.includes(j) && (free || []).includes(j)) n += 0.4; else n = 1e9; }
      if (n < low) { low = n; best = t; }
    }
    return best;
  }

  // the drawing as SVG. o.mark: valves to ring (changed from the approved state); o.tap: valves can be tapped; o.tags: [{x, y, al, s, c, sz}], small text beside the lines
  /* how full a line is. x = { d: its size (inches), id: its inside diameter where a sheet gives it, km: its length, p1, p2: the pressures at its start and its end (psig), q, gas: a maximum somebody wrote (BFPD, MMSCFD) }.
     MOST.d: the maximum from the size alone; MOST.p: from the size and the two pressures together. Each is (x) -> { q, gas }, one of the two may be missing. The field's own method goes in here and nowhere else: it has not come yet,
     so both are null, and a line has a maximum only where somebody wrote it. What is written goes before what is worked out */
  const MOST = { d: null, p: null };
  function most(x, by) {
    if (x.q > 0 || x.gas > 0) return { q: x.q > 0 ? x.q : null, gas: x.gas > 0 ? x.gas : null }; if (!MOST[by] || !(x.d > 0) || (by === 'p' && (x.p1 == null || x.p2 == null))) return null;
    const r = MOST[by](x); return r && (r.q > 0 || r.gas > 0) ? { q: r.q > 0 ? r.q : null, gas: r.gas > 0 ? r.gas : null } : null;
  }
  // f = { q, gas } on the line -> { p: per cent, of: the maximum, u: its unit }, of the liquid and the gas the one nearer to its maximum; null: no maximum is known
  function fill(f, mx) { const L = !mx ? [] : [mx.q && { p: f.q / mx.q * 100, of: mx.q, u: 'BFPD' }, mx.gas && { p: f.gas / mx.gas * 100, of: mx.gas, u: 'MMSCFD' }].filter(Boolean); return L.sort((a, b) => b.p - a.p)[0] || null; }

  function svg(m, st, o) {
    o = o || {}; const D = m.draw, K = 100, f = v => +(v * K).toFixed(1), out = [];
    const fill = p => p.v ? (st[p.v] === 'OP' ? GREEN : RED) : p.lg ? (p.lg === 'OP' ? GREEN : RED) : '#' + p.f;
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(D.W)} ${f(D.H)}" font-family="Arial, Helvetica, sans-serif" class="mfsvg" role="img" aria-label="${esc(m.n)}">`);
    out.push('<rect width="100%" height="100%" fill="#fff"/>');
    for (let i = 0; i < D.prims.length; i++) {
      const p = D.prims[i], tx = o.txt && o.txt[i]; if (tx && !tx.c) continue;   // o.txt: {a printed text's place in the list: {c: another colour, or '' = the text is not there any more}}
      if (p.t === 'seg') out.push(`<line x1="${f(p.a[0])}" y1="${f(p.a[1])}" x2="${f(p.b[0])}" y2="${f(p.b[1])}" stroke="#111" stroke-width="${(p.w / 72 * K).toFixed(2)}"/>`);
      else if (p.t === 'poly') out.push(`<polygon points="${p.p.map(q => f(q[0]) + ',' + f(q[1])).join(' ')}" fill="${fill(p)}"${p.lw ? ` stroke="#111" stroke-width="${(p.lw / 72 * K).toFixed(2)}" stroke-linejoin="round"` : ''}/>`);
      else if (p.t === 'oval') out.push(`<circle cx="${f(p.c[0])}" cy="${f(p.c[1])}" r="${f(p.d / 2)}" fill="#${p.f}"${p.lw ? ` stroke="#${p.col}" stroke-width="${(p.lw / 72 * K).toFixed(2)}"` : ''}/>`);
      else if (p.t === 'box') out.push(`<rect x="${f(p.x)}" y="${f(p.y)}" width="${f(p.w2)}" height="${f(p.h)}" fill="none" stroke="#111" stroke-width="${(p.lw / 72 * K).toFixed(2)}"/>`);
      else if (p.t === 'txt') out.push(`<text x="${f(p.x)}" y="${f(p.y)}" font-size="${(p.sz / 72 * K).toFixed(1)}"${p.b ? ' font-weight="bold"' : ''} fill="${tx ? tx.c : '#' + (p.col || '111111')}" text-anchor="${{ l: 'start', r: 'end', c: 'middle' }[p.al]}" dominant-baseline="central">${esc(p.s)}</text>`);
    }
    // where a finger on a well's grey name counts (under the valves, so a valve beside it still answers)
    if (o.tap) for (const h of o.hits || []) out.push(`<rect class="mfg" data-act="mpgrey" data-w="${esc(h.w)}" data-i="${esc(h.i)}" x="${f(h.x)}" y="${f(h.y)}" width="${f(h.x2 - h.x)}" height="${f(h.y2 - h.y)}" fill="transparent"/>`);
    // OP / CL next to each valve, a ring on the changed ones, and a tap target
    for (const v of D.valves) {
      const s = st[v.id], a = ((v.ang % 360) + 360) % 360, hz = a === 0 || a === 180, vt = a === 90 || a === 270;
      const P = { t: [v.x, v.y - 0.15, 'middle'], b: [v.x, v.y + 0.16, 'middle'], r: [v.x + 0.13, v.y, 'start'], l: [v.x - 0.13, v.y, 'end'] };   // lb: where the drawing wants the label (a side), lo: or how far right and down
      const [lx, ly, al] = v.lo ? [v.x + v.lo[0], v.y + v.lo[1], 'start'] : v.lb ? P[v.lb] : hz ? P.t : vt ? P.r : [v.x - 0.12, v.y + 0.1, 'end'];
      if (o.mark && o.mark[v.id]) out.push(`<circle cx="${f(v.x)}" cy="${f(v.y)}" r="${f(0.19)}" fill="none" stroke="${MARK}" stroke-width="4"/>`);
      out.push(`<text x="${f(lx)}" y="${f(ly)}" font-size="11" font-weight="bold" fill="${s === 'OP' ? GREEN : RED}" text-anchor="${al}" dominant-baseline="central">${s === 'OP' ? 'OP' : 'CL'}</text>`);
      if (o.tap) out.push(`<circle class="mfv" data-act="mfv" data-mv="${esc(v.id)}" cx="${f(v.x)}" cy="${f(v.y)}" r="${f(0.2)}" fill="transparent"/>`);
    }
    for (const t of o.tags || []) out.push(`<text class="mfnum" x="${f(t.x)}" y="${f(t.y)}" font-size="${((t.sz || 9.5) / 72 * K).toFixed(1)}" font-weight="${t.b === 0 ? 'normal' : 'bold'}" fill="${t.c || '#1f4e8c'}" text-anchor="${{ l: 'start', r: 'end', c: 'middle' }[t.al || 'l']}" dominant-baseline="central">${esc(t.s)}</text>`);
    out.push('</svg>');
    return out.join('');
  }

  root.MF = { MOST, most, fill, full, diff, reach, alloc, svg, feeds, inlet, headers, wayOf, hdrOf, flow, splits, splitValves, splitOk, onHeader };
})(typeof window !== 'undefined' ? window : globalThis);
