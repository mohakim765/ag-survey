/* The wells' places from a Google Earth file (KML / KMZ) or a GPS file (GPX): the admin picks the file, the app lists the wells
   that are new and the wells whose place moved, and changes nothing until he ticks them. Pure logic, no DOM (tested in node). */
(function (root) {
  'use strict';
  const ent = s => String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
    .replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (m, x) => x === 'lt' ? '<' : x === 'gt' ? '>' : x === 'quot' ? '"' : x === 'apos' ? "'" : x === 'amp' ? '&' : String.fromCodePoint(/^#x/i.test(x) ? parseInt(x.slice(2), 16) : +x.slice(1)))
    .replace(/\s+/g, ' ').trim();
  const tag = (s, t) => { const m = new RegExp(`<(?:\\w+:)?${t}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${t}>`, 'i').exec(s); return m ? m[1] : null; };
  const inEg = (lo, la) => la > 28 && la < 32 && lo > 25 && lo < 31;   // the Western Desert (the app's other places check the same)

  // -> { pts: [{ n, ll: [lon, lat] }], out: points outside the area, dup: names twice in the file }
  function parse(text) {
    const pts = [], seen = new Set(); let out = 0, dup = 0;
    const add = (n, lo, la) => {
      n = ent(n || ''); if (!n || !isFinite(lo) || !isFinite(la)) return;
      if (!inEg(lo, la)) { out++; return; }
      const k = key(n); if (seen.has(k)) { dup++; return; } seen.add(k);
      pts.push({ n, ll: [Math.round(lo * 1e6) / 1e6, Math.round(la * 1e6) / 1e6] });
    };
    const s = String(text || '');
    // KML: a Placemark with a Point (lines and areas, the roads, are not wells)
    for (const m of s.matchAll(/<(?:\w+:)?Placemark\b[\s\S]*?<\/(?:\w+:)?Placemark>/gi)) {
      const p = m[0], pt = tag(p, 'Point'); if (!pt) continue; const c = tag(pt, 'coordinates'); if (!c) continue;
      const [lo, la] = c.trim().split(/[\s]+/)[0].split(',').map(Number); add(tag(p, 'name'), lo, la);
    }
    // GPX: the waypoints
    for (const m of s.matchAll(/<(?:\w+:)?wpt\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?wpt>/gi)) {
      const at = m[1], la = +((/\blat\s*=\s*["']([^"']+)/i.exec(at) || [])[1]), lo = +((/\blon\s*=\s*["']([^"']+)/i.exec(at) || [])[1]);
      add(tag(m[2], 'name'), lo, la);
    }
    return { pts, out, dup };
  }
  const key = x => String(x || '').toUpperCase().replace(/[\s_\-–.]/g, '');
  const head = x => String(x || '').trim().split(/[\s(،,]+/)[0];
  const dist = (a, b) => { const R = 6371000, p1 = a[1] * Math.PI / 180, p2 = b[1] * Math.PI / 180, dl = (b[0] - a[0]) * Math.PI / 180, dp = p2 - p1; const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const typeGuess = n => /WTU|TREAT/i.test(n) ? 'WTU' : /WSW/i.test(n) ? 'WSW' : /WIW|INJ/i.test(n) ? 'WIW' : '';

  /* the file's points against the wells: moved (the place is more than `far` meters from the app's, or the app has none),
     fresh (no well of that name: its area from the nearest well), same.
     -> { moved: [{ w, ll, m (meters, null: had no place) }], fresh: [{ n, ll, a, t, near }], same } */
  function match(pts, wells, far) {
    far = far || 25; const by = new Map();
    for (const w of wells) { by.set(key(w.n), w); if (w.p && !by.has(key(w.p))) by.set(key(w.p), w); }
    const placed = wells.filter(w => Array.isArray(w.ll));
    const moved = [], fresh = []; let same = 0; const used = new Set();
    for (const p of pts) {
      const w = by.get(key(p.n)) || by.get(key(head(p.n)));
      if (w && !used.has(w.id)) {
        used.add(w.id);
        if (!Array.isArray(w.ll)) { moved.push({ w, ll: p.ll, m: null }); continue; }
        const m = Math.round(dist(w.ll, p.ll)); if (m > far) moved.push({ w, ll: p.ll, m }); else same++;
        continue;
      }
      if (w) { same++; continue; }   // a second point of a well already matched
      let near = null, nd = Infinity; for (const x of placed) { const d = dist(x.ll, p.ll); if (d < nd) { nd = d; near = x; } }
      fresh.push({ n: p.n.toUpperCase().replace(/\s+/g, ' '), ll: p.ll, a: near ? near.a : '', t: typeGuess(p.n), near: near ? { n: near.n, m: Math.round(nd) } : null });
    }
    return { moved, fresh, same };
  }
  const api = { parse, match, key };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.KMLX = api;
})(typeof self !== 'undefined' ? self : this);
