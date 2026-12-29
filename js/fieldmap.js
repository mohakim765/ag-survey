/* What the map of the wells knows beside its drawing (the drawing, the fingers and the phone's place are in app.js): every area's wells on one map, the search that goes to any of them, the word for a well
   that is not in the person's area, the names of the areas, and the grey points.
   The grey points: SEED.kpts = [[name, [lon, lat]], ...] (private data, in seed.js; none yet: the owner's KML has not come). They are places only: no reading, in no list, no count and no report. One whose name is
   a well's that is on the map, or that lies within 25 m of one, is not drawn beside it. */
(function (root) {
  'use strict';
  const X = () => root.APPX, SD = () => root.SEED;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NEAR = 25, key = s => root.KMLX ? root.KMLX.key(s) : String(s).toUpperCase().replace(/[\s_\-.]/g, '');
  const placed = w => Array.isArray(w.ll) && w.ll.length === 2, onMap = w => !w.hid && placed(w);

  let RF = null;   // { W, K, l }: the grey points, worked out once for the wells as they are
  function refs() {
    const W = X().WELLS, K = SD().kpts; if (!K || !K.length) return []; if (RF && RF.W === W && RF.K === K) return RF.l;
    const L = X().L, on = W.filter(onMap), al = SD().alias || {}, by = new Set(on.flatMap(w => [key(w.n), w.p ? key(w.p) : ''])), ids = new Set(on.map(w => w.id)), alias = new Set(Object.keys(al).filter(k => ids.has(al[k])).map(key)), seen = new Set(), l = [];
    for (const [n, ll] of K) { const k = key(n); if (!n || !Array.isArray(ll) || seen.has(k) || by.has(k) || alias.has(k) || on.some(w => Math.abs(w.ll[1] - ll[1]) < 0.001 && L.dist(w.ll, ll) <= NEAR)) continue; seen.add(k); l.push({ id: 'k~' + k, n: String(n), ll, w: null }); }
    RF = { W, K, l }; return l;
  }
  // a point of the map by its id: a well (a hidden one too), or a grey point
  function point(id) { const w = X().WBY[id]; if (w) return placed(w) ? { id: w.id, n: w.n, ll: w.ll, w } : null; return refs().find(r => r.id === id) || null; }
  const where = p => p.w ? (X().areaOf(p.w.a) || {}).n || '' : 'من ملف KML';

  // the box that holds the places: [x0, y0, x1, y1], a little wider than they are
  function box(pts) {
    if (!pts.length) return null; const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), px = (x1 - x0) * 0.08 + 0.003, py = (y1 - y0) * 0.08 + 0.003;
    return [x0 - px, y0 - py, x1 + px, y1 + py];
  }
  const areaBox = aid => box(X().WELLS.filter(w => w.a === aid && onMap(w)).map(w => w.ll)), allBox = () => box(X().WELLS.filter(onMap).map(w => w.ll).concat(refs().map(r => r.ll)));

  // ---------------- the search: a well of any area (a hidden one too), or a grey point ----------------
  const MAXR = 12;
  function find(q) {
    const s = key(X().latinDigits(q || '')); if (!s) return { l: [], n: 0, off: [] }; const hit = n => key(n).includes(s), rank = p => (key(p.n) === s ? 0 : key(p.n).startsWith(s) ? 1 : 2) + (p.w && p.w.hid ? 0.5 : 0) + (p.w ? 0 : 0.7);
    const ws = X().WELLS.filter(w => hit(w.n) || (w.p && hit(w.p))), l = ws.filter(placed).map(w => point(w.id)).concat(refs().filter(r => hit(r.n))).sort((a, b) => rank(a) - rank(b) || X().L.natural(a.n, b.n));
    return { l: l.slice(0, MAXR), n: l.length, off: ws.filter(w => !placed(w)).slice(0, 3) };
  }
  function results(q) {
    if (!String(q || '').trim()) return ''; const r = find(q);
    return `<div class="wpl">${r.l.map(p => `<button type="button" class="wpi" data-act="mgo" data-w="${esc(p.id)}">${p.w ? X().tchip(p.w.t) : ''} <b dir="ltr">${esc(p.n)}</b><span class="mute">${esc(where(p))}${p.w && p.w.hid ? ' · مخفي' : ''}</span></button>`).join('')}${r.off.map(w => `<p class="empty"><bdi dir="ltr">${esc(w.n)}</bdi> ملوش مكان على الخريطة لسه</p>`).join('')}${!r.l.length && !r.off.length ? '<p class="empty">مفيش بير بالاسم ده</p>' : ''}${r.n > r.l.length ? `<p class="mute" style="margin:6px 10px">و${r.n - r.l.length} كمان. اكتب الاسم أطول</p>` : ''}</div>`;
  }

  // ---------------- a well that is not in his area ----------------
  // mine: the areas he is on today; none: the one he came from. It only tells him: what he may write is what it was
  function away(w, mine, from) {
    const at = mine.length ? mine : from ? [from] : []; if (!w || !at.length || at.includes(w.a)) return ''; const n = id => esc((X().areaOf(id) || {}).n || '');
    return `<div class="banner awy">${X().ic('pin')}<span><b>البير ده مش في منطقتك.</b> ده في ${n(w.a)}${mine.length ? `، وانت في ${mine.map(n).join(' و')}` : ''}.</span></div>`;
  }

  // the names of the areas on the whole field: over or under their wells, where they cover the fewest of them. pr: a place -> the picture's units (1000 wide)
  function names(aid, pr) {
    const all = X().WELLS.filter(onMap).map(w => ({ a: w.a, p: pr(w.ll) })), put = [];
    for (const q of SD().areas) {
      const l = all.filter(x => x.a === q.id).map(x => x.p); if (!l.length) continue; const xs = l.map(p => p[0]).sort((a, b) => a - b), mid = xs[xs.length >> 1], y0 = Math.min(...l.map(p => p[1])), y1 = Math.max(...l.map(p => p[1])), hw = Math.max(40, String(q.n).length * 10); let best = null;
      for (const y of [y0 - 28, y1 + 52]) for (const dx of [0, -hw, hw, -2 * hw, 2 * hw]) {
        const x = mid + dx, r = [x - hw, y - 32, x + hw, y + 12], out = r[0] < 175 || r[2] > 985 || r[1] < 15 || r[3] > 985;   // (175: the buttons are there)
        const c = all.filter(z => z.p[0] > r[0] - 10 && z.p[0] < r[2] + 10 && z.p[1] > r[1] - 10 && z.p[1] < r[3] + 10).length + put.filter(t => r[0] < t.r[2] && r[2] > t.r[0] && r[1] < t.r[3] && r[3] > t.r[1]).length * 50 + (out ? 30 : 0) + Math.abs(dx) / hw * 0.6; if (!best || c < best.c) best = { c, x, y, r };
      }
      put.push({ n: q.n, x: best.x, y: best.y, r: best.r, on: q.id === aid });
    }
    return put.map(t => `<text x="${t.x.toFixed(1)}" y="${t.y.toFixed(1)}" class="aln${t.on ? ' own' : ''}">${esc(t.n)}</text>`).join('');
  }
  root.FMAP = { refs, point, where, onMap, areaBox, allBox, find, results, away, names };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FMAP;
})(typeof window !== 'undefined' ? window : globalThis);
