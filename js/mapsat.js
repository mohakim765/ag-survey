/* AG Survey: the satellite picture behind the wells' map. It comes with the app (the folder map/, made by ci/satmap.py), so it needs no internet.
   The phone keeps the pictures the first time it has them (keep(), data/mapstore.js), and takes them from there: an update may come without them (ci/live_pack.js --no-map), with map/sat.json alone.
   sat.json's id says which pictures they are; an update with a newer list and no pictures leaves the map he has.
   Take the folder out and the map is the plain one again: nothing else depends on it. The web copy never has it (ci/build_web.py leaves the folder out).
   map/sat.json lists the levels from coarse to fine; each is a plain grid of longitude and latitude, so a place is column (lon - W) / dx, row (N - lat) / dy. */
(function (root) {
  'use strict';
  const DIR = 'map/', KEEP = 30, SHARP = 1.9;   // SHARP: a level serves until one of its pixels covers more than this many of the screen's
  let info = null, asked = false, kept = false, again = () => {}; const got = new Map();   // name -> { im } once it is there, { busy } on its way, { bad } when it cannot be read

  function start(redraw) {
    again = redraw; if (asked) return; asked = true;
    if (!may()) return;
    where().then(w => { if (w) { info = w.info; kept = w.kept; again(); } }).catch(() => {});
  }
  const may = () => typeof fetch === 'function' && !(root.CONFIG && root.CONFIG.web);
  const list = () => fetch(DIR + 'sat.json').then(r => r.ok ? r.json() : null).then(j => j && Array.isArray(j.levels) && j.levels.length ? j : null).catch(() => null);   // this copy's own
  const mine = () => root.MAPST ? root.MAPST.list().catch(() => null) : Promise.resolve(null);                                                                          // what the phone kept
  const names = j => j.levels.flatMap(l => l.tiles ? l.tiles.map(t => l.id + '-' + t) : [l.id]);
  // a picture out of this copy's folder, null when the copy came without them
  const file = n => fetch(DIR + n + '.webp').then(r => r.ok ? r.arrayBuffer() : null).then(b => b && b.byteLength > 100 ? b : null).catch(() => null);
  async function where() {
    const [j, s] = await Promise.all([list(), mine()]); if (s && (!j || s.id === j.id)) return { info: s.info, kept: true };
    if (j && (!root.MAPST || await file(names(j)[0]))) return { info: j, kept: false };
    return s ? { info: s.info, kept: true } : null;
  }
  // soon after the app is up, whether he opens the map or not: the next copy may come without the pictures
  async function keep() {
    if (!may() || !root.MAPST) return 'no'; const j = await list(); if (!j || !j.id) return 'none'; const s = await mine(); if (s && s.id === j.id) return 'same';
    const all = {}; for (const n of names(j)) if (!(all[n] = await file(n))) return 'folder';
    await root.MAPST.save(j.id, j, all); return 'kept';
  }
  // the picture itself, unpacked away from the screen's own work; an old WebView that cannot do that gets it the plain way
  function plain(url) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); }
  function own(name) { return root.MAPST.get(name).then(b => { if (!b) throw new Error('not kept'); const u = () => { const s = root.URL.createObjectURL(b); return plain(s).finally(() => root.URL.revokeObjectURL(s)); }; return root.createImageBitmap ? root.createImageBitmap(b).catch(u) : u(); }); }
  function load(url) { return root.createImageBitmap ? fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(b => root.createImageBitmap(b)).catch(() => plain(url)) : plain(url); }
  function pic(name) {
    const h = got.get(name); if (h) { got.delete(name); got.set(name, h); return h.im || null; }   // (the last used stands last)
    got.set(name, { busy: 1 });
    (kept ? own(name) : load(DIR + name + '.webp')).then(im => { got.set(name, { im }); trim(); again(); }, () => { got.set(name, { bad: 1 }); });
    return null;
  }
  function trim() { for (const [n, h] of got) { if (got.size <= KEEP) return; if (h.im && !/^[a-z]$/.test(n)) { if (h.im.close) h.im.close(); got.delete(n); } } }

  // which pictures of a level touch the box [west, south, east, north]: [name, first column, first row]
  function parts(lv, box) {
    const x0 = (box[0] - lv.W) / lv.dx, x1 = (box[2] - lv.W) / lv.dx, y0 = (lv.N - box[3]) / lv.dy, y1 = (lv.N - box[1]) / lv.dy;
    if (x1 < 0 || y1 < 0 || x0 > lv.w || y0 > lv.h) return [];
    if (!lv.tiles) return [[lv.id, 0, 0]];
    if (!lv.set) lv.set = new Set(lv.tiles); const o = [];
    for (let j = Math.floor(Math.max(0, y0) / lv.t); j <= Math.floor(Math.min(lv.h - 1, y1) / lv.t); j++) for (let i = Math.floor(Math.max(0, x0) / lv.t); i <= Math.floor(Math.min(lv.w - 1, x1) / lv.t); i++) if (lv.set.has(i + '-' + j)) o.push([lv.id + '-' + i + '-' + j, Math.max(0, i * lv.t - lv.pad), Math.max(0, j * lv.t - lv.pad)]);
    return o;
  }
  const covers = (lv, b) => b[0] >= lv.W && b[2] <= lv.W + lv.w * lv.dx && b[3] <= lv.N && b[1] >= lv.N - lv.h * lv.dy;
  // every square of the screen has its picture, and they are all there
  function full(lv, box, there) {
    if (!covers(lv, box)) return false; const l = parts(lv, box); if (!l.every(q => there(q[0]))) return false; if (!lv.tiles) return true;
    const n = (a, b) => Math.floor(b / lv.t) - Math.floor(a / lv.t) + 1; return l.length === n((box[0] - lv.W) / lv.dx, (box[2] - lv.W) / lv.dx) * n((lv.N - box[3]) / lv.dy, (lv.N - box[1]) / lv.dy);
  }
  // the levels to draw, coarse first: the first one that is sharp enough at this zoom, and those under it, down to one that fills the whole screen
  function use(levels, mpp, box, there) {
    const k = levels.findIndex(l => l.m / mpp <= SHARP), o = [];
    for (let i = k < 0 ? levels.length - 1 : k; i >= 0; i--) { o.unshift(levels[i]); if (full(levels[i], box, there)) break; }
    return o;
  }

  /* v: what the map shows: { cx, cy: the middle, sx, sy: map units a degree (the picture is 1000 units wide), rot: the turn in degrees, km: the ground across }.
     The canvas lies under the drawing and has the same turn and place, so both move as one. true: there is a picture on the screen */
  function draw(cv, v, dark) {
    if (!cv || !info) return false; const css = cv.clientWidth; if (!css) return false;
    const px = Math.round(css * Math.min(2, root.devicePixelRatio || 1)); if (cv.width !== px || cv.height !== px) { cv.width = px; cv.height = px; }
    const g = cv.getContext('2d'), u = px / 1000, th = (v.rot || 0) * Math.PI / 180, c = Math.cos(th) * u, s = Math.sin(th) * u; if (!g) return false;
    const r = 500 * (Math.abs(Math.cos(th)) + Math.abs(Math.sin(th))), box = [v.cx - r / v.sx, v.cy - r / v.sy, v.cx + r / v.sx, v.cy + r / v.sy];
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px); g.imageSmoothingEnabled = true; let n = 0;
    for (const lv of use(info.levels, v.km * 1000 / px, box, n => !!(got.get(n) || {}).im)) for (const [name, col, row] of parts(lv, box)) {
      const im = pic(name); if (!im) continue; n++;
      const kx = lv.dx * v.sx, ky = lv.dy * v.sy, x = (lv.W + col * lv.dx - v.cx) * v.sx, y = (v.cy - lv.N + row * lv.dy) * v.sy;   // one pixel of the picture, and its corner, in map units before the turn
      g.setTransform(c * kx, s * kx, -s * ky, c * ky, 500 * u + x * c - y * s, 500 * u + x * s + y * c); g.drawImage(im, 0, 0);
    }
    if (n && dark) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(8,20,24,.5)'; g.fillRect(0, 0, px, px); }
    return n > 0;
  }
  const note = () => info ? info.note : '';
  // he left the map: the pictures leave the phone's memory (they are unpacked again in a moment when he comes back)
  function rest() { for (const [n, h] of got) if (h.im) { if (h.im.close) h.im.close(); got.delete(n); } }
  root.MSAT = { start, keep, draw, note, rest, parts, use, info: () => info };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MSAT;
})(typeof window !== 'undefined' ? window : globalThis);
