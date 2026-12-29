/* Which wells are in Avocet: its lists as Avocet itself gave them (SEED.avocet, made from its own exports), and what the engineer changed since: a well
   added, taken out, moved to another tab, linked to another well of the app, its fixed data. A new well is not in Avocet the day it is drilled, and a well
   that changed its lift stays in its old tab there until Avocet is changed: so nothing here changes by itself, the engineer is asked.
   The pure part: no screen, no storage, no network (the screens are in avpage.js, the sheet is made in av.js).
   The changes: S.cfg.avx, a record for each row (kind cw, `av~<tab>~<name>`: no new kind on the backend):
     { add: 1 } a row he added, { del: 1 } taken out, w: the app's well ('' = none), st: the running status, k: { column: fixed value }, h: [hours, cause] of a
     well nobody reads (an injector's target is not kept there: the row shows the app's); and his answers: `?n~<well>` { no: 1 } not in Avocet for now (d: the
     day whose sheet he was making when he said so: the sheet of a later day asks again), { no: 2 } never; `?t~<well>` { tab, t } still in its old tab there.
   His answers on the hidden wells: S.cfg.hq, `hq~<well>` { seen: what was written on it before this time was looked at, keep: do not offer to hide it before 30 days }. */
(function (root) {
  'use strict';
  const lib = () => root.L || require('./lib.js');
  const TYPES = { NF: ['NF', 'PL'], DE: ['GL'], ORI: ['GL'], ESP: ['ESP'], ROD: ['SRP'], INJ: ['WIW'], Source: ['WSW'] }, TABS = Object.keys(TYPES);
  const TABAR = { NF: 'NF', DE: 'DE (Gas Lift بعداد)', ORI: 'ORI (Gas Lift Orifice)', ESP: 'ESP', ROD: 'ROD (SRP)', INJ: 'INJ (حقن)', Source: 'Source (مصدر مية)', MFD: 'Manifold' };
  const ST = { NF: 'Natural Flow', DE: 'Gas Lift', ORI: 'Gas Lift', ESP: 'ESP Lift', ROD: 'Sucker Rod Lift', INJ: 'Water Injection', Source: 'Water Source' };
  const HIDE_DAYS = 30, ROT_H = 12, TARGET = 'N';   // TARGET: the column of the injection target
  const key = s => (String(s).toUpperCase().match(/[A-Z]+|\d+/g) || []).map(x => /\d/.test(x) ? String(+x) : x).join('.');
  const letter = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const num = v => { if (v == null || v === '' || typeof v === 'boolean') return null; const x = +v; return isFinite(x) ? x : null; };

  /* Avocet's own order (the same in every one of its lists): the letters alone, big or small, the hyphen does not count, a space comes first */
  const okey = n => { const u = String(n == null ? '' : n).trim().toUpperCase(); return [u.replace(/-/g, ''), u]; };
  function cmp(a, b) { const x = okey(a), y = okey(b); return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0; }

  // ---------------- the list as it is now: Avocet's, with the engineer's changes, each row with its well of the app ----------------
  function list(A, avx, wells) {
    avx = avx || {}; const used = new Set(), tabs = A.tabs.map(t => {
      const p = t.id + '~', seen = new Set(), rows = [], hz = Object.keys(t.roles || {}).find(c => t.roles[c] === 'r:HZ');   // (Avocet's own hertz has what the panels show too: L.hzNum)
      const put = (r, e) => { const x = Object.assign({}, r); if (e) { if ('w' in e) x.w = e.w; if (e.st) x.st = e.st; if (e.k) x.k = Object.assign({}, r.k, e.k); if (e.h) x.h = e.h; if (e.sum) x.sum = e.sum; x.ed = 1; } if (hz && x.b && x.b[hz]) x.b = Object.assign({}, x.b, { [hz]: [lib().hzNum(x.b[hz][0]), ...x.b[hz].slice(1)] }); if (x.w) used.add(x.w); rows.push(x); };
      for (const r of t.rows) { const e = avx[p + r.n]; seen.add(r.n); if (!(e && e.del)) put(r, e); }
      for (const id in avx) if (id.startsWith(p) && avx[id] && avx[id].add && !seen.has(id.slice(p.length))) put({ n: id.slice(p.length), w: null, st: ST[t.id], k: {}, b: {}, h: null, add: 1 }, avx[id]);
      rows.sort((a, b) => cmp(a.n, b.n));
      return Object.assign({}, t, { rows });
    });
    // a row with no link yet takes the app's well of the same name (a sidetrack has another name: the engineer links it himself; '' = he said none)
    const by = new Map(); for (const w of wells || []) if (w.t !== 'WTU' && !by.has(key(w.n))) by.set(key(w.n), w);
    const byId = new Map((wells || []).map(w => [w.id, w]));
    for (const t of tabs) for (const r of t.rows) {
      if (r.w == null) { const w = by.get(key(r.n)); if (w && !used.has(w.id) && TYPES[t.id].includes(w.t)) { r.w = w.id; r.auto = 1; used.add(w.id); } }
      const w = r.w && byId.get(r.w); if (w && !TYPES[t.id].includes(w.t)) r.mis = 1;   // its lift changed here, and it is still in this tab in Avocet
      if (t.id === 'INJ' && w && !r.mis && w.tg > 0) { r.k = Object.assign({}, r.k, { [TARGET]: w.tg }); r.tg = 1; }   // an injector's target is the app's (typed on the well, or the production report's); Avocet's own when the app has none
    }
    return Object.assign({}, A, { tabs });
  }
  const tab = (A, id) => A.tabs.find(t => t.id === id) || null;
  const rowOf = (A, wid) => { for (const t of A.tabs) { const r = wid && t.rows.find(x => x.w === wid); if (r) return { t, r }; } return null; };
  const find = (A, id, n) => { const t = tab(A, id), r = t && t.rows.find(x => x.n === n); return r ? { t, r } : null; };
  const tabFor = w => w.t === 'GL' ? (w.k > 0 ? 'ORI' : 'DE') : TABS.find(t => TYPES[t].includes(w.t)) || '';
  // where a name goes in a tab: the rows before and after it
  function place(A, id, n) { const rows = (tab(A, id) || { rows: [] }).rows.filter(r => r.n !== n), i = rows.findIndex(r => cmp(r.n, n) > 0), j = i < 0 ? rows.length : i; return { i: j, before: j ? rows[j - 1].n : '', after: rows[j] ? rows[j].n : '' }; }
  /* the hours of a well nobody reads (hidden, not in the app, or changed here and not yet there): what the engineer said, else what Avocet had. A well hidden with
     no row there is shut */
  const steady = r => r && r.h && r.h[0] != null ? { h: Math.max(0, Math.min(24, r.h[0])), c: r.h[1] || '' } : null;

  // ---------------- the fixed data of a tab: what the engineer can change ([column, what it is]) ----------------
  // what: 'fac' / 'sys' / 'csg' / 'ck' / 'esp' / 'et' / 'mb' / 'rm' a list of Avocet's (A.lists), 'n' a number, 't' words
  const FIX = {
    NF: [['P', 'fac'], ['Q', 'sys'], ['R', 'n'], ['E', 'csg'], ['F', 'ck'], ['M', 'n'], ['O', 'n'], ['X', 't']],
    DE: [['N', 'fac'], ['O', 'sys'], ['P', 'n'], ['E', 'csg'], ['F', 'ck'], ['M', 'n'], ['Z', 't']],
    ORI: [['N', 'fac'], ['O', 'sys'], ['P', 'n'], ['E', 'csg'], ['F', 'ck'], ['M', 'n'], ['AD', 't']],
    ESP: [['P', 'fac'], ['Q', 'sys'], ['R', 'n'], ['O', 'n'], ['S', 'n'], ['V', 'esp'], ['W', 'et'], ['F', 'ck'], ['M', 'n'], ['AI', 't']],
    ROD: [['P', 'fac'], ['Q', 'sys'], ['R', 'n'], ['O', 'n'], ['AA', 't'], ['AB', 'n'], ['AC', 'n'], ['AD', 'n'], ['V', 'rm'], ['F', 'ck'], ['M', 'n'], ['AK', 't']],
    INJ: [['N', 'n'], ['R', 'mb'], ['AB', 't'], ['E', 'csg'], ['F', 'ck'], ['AC', 't']],
    Source: [['O', 'n'], ['S', 'n'], ['W', 'esp'], ['X', 'et'], ['AB', 'mb'], ['AR', 't'], ['F', 'ck'], ['M', 'n'], ['AS', 't']] };
  // what one well of a tab has like its neighbours (the rest is its own: a depth, a pump, a target, the wells it supports)
  const COMMON = { NF: 'P Q R E F S T U', DE: 'N O P E F U V W', ORI: 'N O P E F Y Z AA', ESP: 'P Q R F AD AE AF', ROD: 'P Q R O F V AF AG AH', INJ: 'R E F W X Y', Source: 'F AB AM AN AO' };
  const SYS = { NF: ['P', 'Q', 'R'], DE: ['N', 'O', 'P'], ORI: ['N', 'O', 'P'], ESP: ['P', 'Q', 'R'], ROD: ['P', 'Q', 'R'] };
  /* a new row's fixed data: the most common value of the tab's rows of the same area (of the whole tab when they are few); the facility from the system the
     engineering report has the well on (sy: "30 PSI", "LP", "IP"; A.sys: { IP / LP / LLP: [facility, system, its pressure] }, from the private data) */
  function defaults(A, id, w, sy, wells) {
    const t = tab(A, id), k = {}; if (!t) return k;
    const byId = new Map((wells || []).map(x => [x.id, x])), near = t.rows.filter(r => r.w && byId.get(r.w) && w && byId.get(r.w).a === w.a), from = near.length >= 3 ? near : t.rows;
    for (const c of COMMON[id].split(' ')) { const m = new Map(); for (const r of from) { const v = r.k && r.k[c]; if (v != null && v !== '') m.set(v, (m.get(v) || 0) + 1); } const top = [...m].sort((a, b) => b[1] - a[1])[0]; if (top) k[c] = top[0]; }
    const S = SYS[id], x = String(sy || '').toUpperCase().replace(/\s+/g, ' ').trim();
    if (S && x) {
      const early = /^EARLY/i.test(String(k[S[0]] || '')), m = (A.sys || {})[/^IP\b/.test(x) ? 'IP' : /^LP\b/.test(x) ? 'LP' : /^30\b|^LLP\b/.test(x) && !early ? 'LLP' : ''];
      if (m) S.forEach((c, i) => { k[c] = m[i]; });
    }
    if (id === 'INJ' && w && w.tg > 0) k.N = w.tg;
    return k;
  }

  // ---------------- a file Avocet gave (the Excel of one of its tabs): which tab it is, its rows ----------------
  const SIGN = [['ROD', 'Pump Runtime [%]'], ['INJ', 'Water Injection Target [bbls/d]'], ['Source', 'Feeding Wells'], ['ESP', 'ESP Type'], ['ORI', 'Differential Pressure [psig]'], ['DE', 'Override Gas Volume [mmcf]'], ['NF', 'BPR Setting [psig]']];
  const hoursOf = v => { if (typeof v === 'number') return v <= 1 ? v * 24 : v; const m = String(v == null ? '' : v).match(/^0*(\d+):(\d\d)/); return m ? +m[1] + +m[2] / 60 : null; };
  const isoDay = v => typeof v === 'number' && v > 30000 && v < 80000 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10) : '';
  // sheets: XL.read's. -> { id, day, hdr, rows: [{ n, v: { column: value } }], said: the number Avocet wrote under them } or null when it is not one of Avocet's lists
  function readExport(sheets) {
    for (const sh of sheets) {
      const H = sh.cells.get(1); if (!H || !/^item name$/i.test(String(H.get(1) || '').trim())) continue;
      const hdr = []; for (const [c, v] of H) hdr[c - 1] = String(v).trim(); const sg = SIGN.find(([, h]) => hdr.includes(h)); if (!sg) continue;
      const rows = []; let said = null, day = '';
      for (const r of [...sh.cells.keys()].sort((a, b) => a - b)) {
        if (r === 1) continue; const m = sh.cells.get(r), n = String(m.get(1) == null ? '' : m.get(1)).trim(); if (!n) continue;
        const f = n.match(/^\((\d+) items?\)$/i); if (f) { said = +f[1]; break; }
        const v = {}; for (const [c, x] of m) v[letter(c - 1)] = x; rows.push({ n, v }); day = day || isoDay(m.get(2));
      }
      while (hdr.length && /^last update/i.test(hdr[hdr.length - 1])) hdr.pop();
      return { id: sg[0], day, hdr, rows, said };
    }
    return null;
  }
  /* the rows of the list from Avocet's file: the fixed data as it is there, the last values with their day. old: the row we had (its link, its running status when
     the well is shut now, the injectors a source feeds) */
  function toRows(x, roles, old) {
    const cols = x.hdr.map((h, i) => letter(i));
    return x.rows.map(({ n, v }) => {
      const o = (old && old(x.id, n)) || {}, k = {}, b = {}, row = { n, w: o.w == null ? null : o.w };
      const hc = cols.find(c => roles[c] === 'hrs'), sc = cols.find(c => roles[c] === 'st'), cc = cols.find(c => roles[c] === 'cause'), h = hoursOf(v[hc]), st = String(v[sc] == null ? '' : v[sc]).trim();
      row.st = st && !/^shut/i.test(st) ? st : o.st || ST[x.id];
      for (const c of cols) {
        const role = roles[c], y = v[c]; if (role && role !== 'csg' && role !== 'mb' && role !== 'md' && !role.startsWith('r:') || y == null || y === '') continue;
        // (an injector's water there is the day's volume, and here its rate: av.js takes the hours of each day off it. So a day it ran part of is made a whole day's)
        if (role && role.startsWith('r:')) { if (typeof y === 'number') b[c] = [role === 'r:INJ' && h > 0 && h < 24 ? Math.round(y * 24 / h * 100) / 100 : y, x.day]; }
        else if (role === 'md') { const d = isoDay(y); if (d === x.day) row.md = 1; else if (d) k[c] = d; }
        else k[c] = typeof y === 'boolean' ? (y ? 'True' : 'False') : y;
      }
      row.k = k; row.b = b; row.h = h == null ? null : [Math.round(h * 100) / 100, String(v[cc] == null ? '' : v[cc]).trim()];
      if (o.md && !k.S && !k.AC) row.md = 1;
      if (o.sum) row.sum = o.sum;
      return row;
    });
  }
  // our list of that tab against Avocet's file: what is there and not here, what is here and not there
  function compare(A, x) {
    const t = tab(A, x.id), mine = new Map((t ? t.rows : []).map(r => [r.n, r])), there = new Map(x.rows.map(r => [r.n, r]));
    return { id: x.id, n: x.rows.length, said: x.said, add: x.rows.filter(r => !mine.has(r.n)).map(r => r.n), del: [...mine.keys()].filter(n => !there.has(n)) };
  }

  // ---------------- what the engineer is asked ----------------
  /* the last stop of a well that somebody ended after t0 (up: who ended it; without it, who wrote it), null when none. A stop the app put by itself on an injector and
     ended with its water source says nothing about the well. skip(user): these people's do not count */
  function opened(dt, wid, t0, skip) { let x = null; for (const e of dt || []) if (e && e.w === wid && e.e != null && e.e > t0 && !(e.src === 'wsrc' && !e.own) && !(skip && skip((e.up || e).by)) && (!x || e.e > x.e)) x = e; return x; }
  /* the wells the technicians see that are in no tab of Avocet, for the sheet of `day` (avpage.js asks about them before the sheet is made): not the ones he answered on while making
     the sheet of that day or a later one, nor the ones that will never be there */
  function fresh(o) {
    const A = o.A, avx = o.avx || {}, no = new Set(A.no || []), on = new Set(); for (const t of A.tabs) for (const r of t.rows) if (r.w) on.add(r.w);
    return (o.wells || []).filter(w => !w.hid && w.t !== 'WTU' && !on.has(w.id) && !no.has(w.id) && (a => !(a.no === 2 || a.no && a.d && a.d >= o.day))(avx['?n~' + w.id] || {})).map(w => ({ w, tab: tabFor(w) }));
  }
  /* o = { A: the list (list()), avx, hq, t0: nothing older than this is asked about a hidden well he never answered on, S, L, wells, day: today's production day, now,
           rot: { a, b, on } , eng(user): is he an engineer }
     -> [{ q, w: the well, d: a day, ... }], the ones about Avocet first:
     new    - in a report and in no tab of Avocet: add it?
     type   - its type here is not the one of its tab there: moved there too, or still there?
     run    - hidden, and a report of the last days has it running: some hours (h < 24), or the whole day
     open   - hidden, and a technician wrote that it was opened;  read - hidden, and he wrote a pressure on it (a shut-in pressure)
     hide   - shut for 30 days or more with nothing new: hide it? */
  function asks(o) {
    const { A, S, L, wells, day, now } = o, avx = o.avx || {}, hq = o.hq || {}, out = [], reps = S.reps || {}, eng = o.eng || (() => false);
    const rot = new Set(o.rot && o.rot.on ? (o.rot.a || []).concat(o.rot.b || []) : []), no = new Set(A.no || []), linked = new Set(), dt = S.dt || [];
    for (const t of A.tabs) for (const r of t.rows) if (r.w) linked.add(r.w);
    const repDays = Object.keys(reps).filter(d => d >= L.addDays(day, -45)).sort().reverse(), seen = new Map();
    for (const d of repDays) for (const id in (reps[d] || {}).wh || {}) if (!seen.has(id)) seen.set(id, d);
    for (const w of wells) if (!w.hid && w.t !== 'WTU' && !linked.has(w.id) && !no.has(w.id) && seen.has(w.id) && !(avx['?n~' + w.id] || {}).no) out.push({ q: 'new', w, d: seen.get(w.id), tab: tabFor(w) });
    const byId = new Map(wells.map(w => [w.id, w]));
    for (const t of A.tabs) for (const r of t.rows) {
      const w = r.mis && byId.get(r.w); if (!w || w.hid) continue; const a = avx['?t~' + w.id];
      if (!(a && a.tab === t.id && a.t === w.t)) out.push({ q: 'type', w, tab: t.id, n: r.n, to: tabFor(w) });
    }
    // the hidden wells: what the reports of the last three days say (not of a day that was over before t0: its sheet and its email have gone)
    const last = repDays.filter(d => d >= L.addDays(day, -3) && L.dayWindow(d, (S.cfg || {}).prodDayStart || 6)[1] > (o.t0 || 0));
    for (const w of wells) {
      if (!w.hid || rot.has(w.id)) continue;
      const x = rowOf(A, w.id), base = (steady(x && x.r) || { h: 0 }).h;
      for (const d of last) {
        const r = ((reps[d] || {}).wh || {})[w.id], h = r ? num(r[0]) : null; if (!(h > 0) || h === base || ((S.hfix || {})[d] || {})[w.id]) continue;
        out.push({ q: 'run', w, d, h, c: r[1] || '', base });
      }
      // what the technicians wrote on it since the engineer last looked
      const q = hq[w.id] || {}, t0 = q.seen || o.t0 || 0, up = opened(dt, w.id, t0, eng);
      if (up && !L.openEvent(dt, w.id)) { out.push({ q: 'open', w, t: up.e, by: (up.up || up).byn || '' }); continue; }
      let rd = null; for (const d of Object.keys(S.days || {})) { const r = (S.days[d].r || {})[w.id]; if (r && L.isDone(r) && r.t > t0 && !eng(r.by) && (!rd || r.t > rd.t)) rd = r; }
      if (rd && rd.t > (q.pr ? t0 + HIDE_DAYS * 864e5 : 0)) out.push({ q: 'read', w, t: rd.t, by: rd.byn || '', v: rd.v || {}, n: rd.n || '' });
    }
    for (const w of wells) {
      if (w.hid) continue; const e = L.openEvent(dt, w.id); if (!e || now - e.s < HIDE_DAYS * 864e5) continue;
      const kp = (hq[w.id] || {}).keep; if (kp && L.addDays(kp, HIDE_DAYS) > day) continue;
      out.push({ q: 'hide', w, t: e.s, r: e.r || '' });
    }
    return out;
  }

  const api = { TYPES, TABS, TABAR, ST, FIX, HIDE_DAYS, ROT_H, TARGET, key, letter, cmp, list, tab, rowOf, find, tabFor, place, steady, defaults, readExport, toRows, compare, opened, fresh, asks };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.AVL = api;
})(typeof self !== 'undefined' ? self : this);
