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

  // the drawing as SVG. o.mark: valves to ring (changed from the approved state); o.tap: valves can be tapped
  function svg(m, st, o) {
    o = o || {}; const D = m.draw, K = 100, f = v => +(v * K).toFixed(1), out = [];
    const fill = p => p.v ? (st[p.v] === 'OP' ? GREEN : RED) : p.lg ? (p.lg === 'OP' ? GREEN : RED) : '#' + p.f;
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(D.W)} ${f(D.H)}" font-family="Arial, Helvetica, sans-serif" class="mfsvg" role="img" aria-label="${esc(m.n)}">`);
    out.push('<rect width="100%" height="100%" fill="#fff"/>');
    for (const p of D.prims) {
      if (p.t === 'seg') out.push(`<line x1="${f(p.a[0])}" y1="${f(p.a[1])}" x2="${f(p.b[0])}" y2="${f(p.b[1])}" stroke="#111" stroke-width="${(p.w / 72 * K).toFixed(2)}"/>`);
      else if (p.t === 'poly') out.push(`<polygon points="${p.p.map(q => f(q[0]) + ',' + f(q[1])).join(' ')}" fill="${fill(p)}"${p.lw ? ` stroke="#111" stroke-width="${(p.lw / 72 * K).toFixed(2)}" stroke-linejoin="round"` : ''}/>`);
      else if (p.t === 'oval') out.push(`<circle cx="${f(p.c[0])}" cy="${f(p.c[1])}" r="${f(p.d / 2)}" fill="#${p.f}"${p.lw ? ` stroke="#${p.col}" stroke-width="${(p.lw / 72 * K).toFixed(2)}"` : ''}/>`);
      else if (p.t === 'box') out.push(`<rect x="${f(p.x)}" y="${f(p.y)}" width="${f(p.w2)}" height="${f(p.h)}" fill="none" stroke="#111" stroke-width="${(p.lw / 72 * K).toFixed(2)}"/>`);
      else if (p.t === 'txt') out.push(`<text x="${f(p.x)}" y="${f(p.y)}" font-size="${(p.sz / 72 * K).toFixed(1)}"${p.b ? ' font-weight="bold"' : ''} fill="#${p.col || '111111'}" text-anchor="${{ l: 'start', r: 'end', c: 'middle' }[p.al]}" dominant-baseline="central">${esc(p.s)}</text>`);
    }
    // OP / CL next to each valve, a ring on the changed ones, and a tap target
    for (const v of D.valves) {
      const s = st[v.id], a = ((v.ang % 360) + 360) % 360, hz = a === 0 || a === 180, vt = a === 90 || a === 270;
      const P = { t: [v.x, v.y - 0.15, 'middle'], b: [v.x, v.y + 0.16, 'middle'], r: [v.x + 0.13, v.y, 'start'], l: [v.x - 0.13, v.y, 'end'] };   // lb: where the drawing wants the label
      const [lx, ly, al] = v.lb ? P[v.lb] : hz ? P.t : vt ? P.r : [v.x - 0.12, v.y + 0.1, 'end'];
      if (o.mark && o.mark[v.id]) out.push(`<circle cx="${f(v.x)}" cy="${f(v.y)}" r="${f(0.19)}" fill="none" stroke="${MARK}" stroke-width="4"/>`);
      out.push(`<text x="${f(lx)}" y="${f(ly)}" font-size="11" font-weight="bold" fill="${s === 'OP' ? GREEN : RED}" text-anchor="${al}" dominant-baseline="central">${s === 'OP' ? 'OP' : 'CL'}</text>`);
      if (o.tap) out.push(`<circle class="mfv" data-act="mfv" data-mv="${esc(v.id)}" cx="${f(v.x)}" cy="${f(v.y)}" r="${f(0.2)}" fill="transparent"/>`);
    }
    out.push('</svg>');
    return out.join('');
  }

  root.MF = { full, diff, reach, alloc, svg };
})(typeof window !== 'undefined' ? window : globalThis);
