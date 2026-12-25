/* DOMAIN layer: the readings file, for the day the network is cut: a phone writes what the field wrote into a small text file, the file goes from hand to
   hand (Quick Share, Bluetooth), and an engineer's phone takes it in (js/handover.js is the screen, SYNC.offer / SYNC.takeIn read and write the records).
   Pure: no DOM, no storage, no network, no app state (the caller passes what a rule needs).

   What a file may hold, and nothing else (KINDS): readings, diesel, points, chemicals, boxes, stops, samples; from an engineer's phone also the day's maintenance,
   work and tasks, because the email is made of them. Never an account, a code, a password, a phone's card, a well, a setting, a report or the change log: such a
   record is not written into a file, and a file that has one is taken without it.

   The text (three lines, so that a person who opens it by mistake reads what it is):
     1. a sentence for the person
     2. HUDHUD<format> <the SHA-256 of line 3>
     3. JSON { app, at, day, by: {u, n}, nw: {well id: name}, rec: [[key, time, waiting, value, cleared?], ...] }
   The sum finds a file that was cut or changed; it is not a signature: whoever has the code can write a file with a right sum. What guards the data is what a
   file may hold, the checks below, the engineer who sees whose file it is, and the line in the change log.

   It is a .txt on purpose: Android's Bluetooth refuses a file type it does not know (.json among them), and takes plain text. */
(function (root) {
  'use strict';
  const lib = () => root.L || require('../lib.js'), keys = () => root.KEYS || require('../data/keys.js'), perm = () => root.PERM || require('./perm.js');
  const FORMAT = 1, HEAD = 'HUDHUD';
  const FIELD = { r: 1, d: 1, p: 1, c: 1, cv: 1, e: 1, s: 1 }, PLAN = { pm: 1, pw: 1, pt: 1 };
  const DAYED = { r: 1, d: 1, p: 1, c: 1, cv: 1, pm: 1, pw: 1, pt: 1 };   // the kinds with the production day in the key
  const SKEW = 10 * 60000;   // two phones' clocks are never the same: ten minutes are not "the future"
  const MAXREC = 20000, MAXLEN = 20000, DAY = /^\d{4}-\d\d-\d\d$/;
  const TITLE = 'ملف قرايات هدهد. افتحه من جوه البرنامج: «الإعدادات» وبعدين «النت قاطع» وبعدين «استلم ملف قرايات». متعدّلش فيه حاجة، البرنامج مش هيقبله.';

  // ---- SHA-256 of a text (as UTF-8), in plain code: the same on every phone, whatever its browser has
  const K = [], H0 = [];
  (function () { const frac = x => (x - Math.floor(x)) * 4294967296 | 0; for (let n = 2; K.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { if (H0.length < 8) H0.push(frac(Math.pow(n, 1 / 2))); K.push(frac(Math.pow(n, 1 / 3))); } } })();
  function sha256(text) {
    const b = []; text = String(text);
    for (let i = 0; i < text.length; i++) {
      let c = text.charCodeAt(i);
      if (c >= 0xD800 && c < 0xDC00 && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xFC00) === 0xDC00) c = 0x10000 + ((c - 0xD800) << 10) + (text.charCodeAt(++i) - 0xDC00);
      if (c < 0x80) b.push(c); else if (c < 0x800) b.push(0xC0 | c >> 6, 0x80 | c & 63); else if (c < 0x10000) b.push(0xE0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63); else b.push(0xF0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63);
    }
    const len = b.length; b.push(0x80); while (b.length % 64 !== 56) b.push(0);
    const hi = Math.floor(len / 536870912), lo = len << 3; b.push(hi >>> 24, hi >>> 16 & 255, hi >>> 8 & 255, hi & 255, lo >>> 24, lo >>> 16 & 255, lo >>> 8 & 255, lo & 255);
    const h = H0.slice(), w = new Int32Array(64), rot = (x, n) => x >>> n | x << 32 - n;
    for (let p = 0; p < b.length; p += 64) {
      for (let i = 0; i < 16; i++) w[i] = b[p + 4 * i] << 24 | b[p + 4 * i + 1] << 16 | b[p + 4 * i + 2] << 8 | b[p + 4 * i + 3];
      for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = w[i - 16] + (rot(x, 7) ^ rot(x, 18) ^ x >>> 3) + w[i - 7] + (rot(y, 17) ^ rot(y, 19) ^ y >>> 10) | 0; }
      let [a, c1, c2, d, e, f, g, z] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = z + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + (e & f ^ ~e & g) + K[i] + w[i] | 0, t2 = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + (a & c1 ^ a & c2 ^ c1 & c2) | 0;
        z = g; g = f; f = e; e = d + t1 | 0; d = c2; c2 = c1; c1 = a; a = t1 + t2 | 0;
      }
      [a, c1, c2, d, e, f, g, z].forEach((v, i) => { h[i] = h[i] + v | 0; });
    }
    return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  // ---- what goes into a file
  // is this record for the file? o = { plan: an engineer's phone, from: the first production day it takes, since: the time that day began }
  // rec = { k, t: when it was edited, q: 1 while it waits for the network, d }
  // Today and yesterday (the morning's Avocet is yesterday's), whatever was edited since, and every older thing that was never sent.
  function wanted(rec, o) {
    const [p, a] = keys().split(rec.k); if (!FIELD[p] && !(o.plan && PLAN[p])) return false;
    if (rec.q || rec.t >= o.since) return true;
    if (DAYED[p]) return a >= o.from;
    if (!rec.d) return false;
    return p === 's' ? String(rec.d.day) >= o.from : Number(rec.d.s) >= o.since || (rec.d.e != null && Number(rec.d.e) >= o.since);
  }
  // the kinds that may be asked of the engine (SYNC.offer) and taken by it: a second lock on the same door
  const kindOk = (k, plan) => { const p = keys().split(k)[0]; return !!FIELD[p] || (!!plan && !!PLAN[p]); };
  const waiting = recs => recs.filter(r => r.q).length;

  /* what a person emptied on purpose, from the change log: { 'day|ref': { FIELD: time, n: time, '*': time } } ('*': a chemical or a point, whose line in the log
     does not name the box). It travels with the record, so that two edits put together (join, below) never bring back a number somebody took out. */
  function cleared(audit) {
    const F = lib().FIELDS, out = {};
    for (const x of audit || []) {
      if (!x || !x.day || x.a == null || x.a === '' || (x.b != null && x.b !== '')) continue;
      const m = out[x.day + '|' + x.ref] || (out[x.day + '|' + x.ref] = {}), f = F[x.f] ? x.f : x.f === 'كومنت' ? 'n' : '*';
      if (!(m[f] >= x.ts)) m[f] = Number(x.ts) || 0;
    }
    return out;
  }
  const clearedOf = (map, k) => { const [p, a, b] = keys().split(k); return p === 'r' || p === 'c' || p === 'p' ? map[a + '|' + b] || null : null; };

  // o = { at, day, by: {u, n}, recs: [{k, t, q, d, cl}], names: { id: name } of the wells that are not in every phone } -> the text of the file
  function make(o) {
    const body = JSON.stringify({ app: String(o.app || ''), at: o.at, day: o.day, by: { u: o.by.u, n: o.by.n }, nw: o.names || {}, rec: o.recs.map(r => [r.k, r.t, r.q ? 1 : 0, r.d == null ? null : r.d].concat(r.cl ? [r.cl] : [])) });
    return TITLE + '\n' + HEAD + FORMAT + ' ' + sha256(body) + '\n' + body + '\n';
  }
  const fileName = (u, at) => `hudhud_${String(u || '').replace(/[^\w.-]/g, '') || 'phone'}_${lib().stamp(at).replace(' ', '_').replace(':', '')}.txt`;

  // the text of a file -> { file } or { err: 'not' (not such a file) | 'new' (made by a newer app) | 'bad' (cut or changed) }
  function read(text) {
    const s = String(text == null ? '' : text).replace(/^\uFEFF/, '').replace(/\r/g, ''), m = /^HUDHUD(\d+) ([0-9a-f]{64})[ \t]*$/m.exec(s); if (!m) return { err: /^HUDHUD\d/m.test(s) ? 'bad' : 'not' };
    if (Number(m[1]) > FORMAT) return { err: 'new' };
    const body = s.slice(m.index + m[0].length).trim(); if (sha256(body) !== m[2]) return { err: 'bad' };
    let j; try { j = JSON.parse(body); } catch (e) { return { err: 'bad' }; }
    if (!j || typeof j !== 'object' || !j.by || typeof j.by.u !== 'string' || !j.by.u || !Array.isArray(j.rec) || j.rec.length > MAXREC || !DAY.test(String(j.day)) || !(Number(j.at) > 0)) return { err: 'bad' };
    const recs = []; for (const r of j.rec) if (Array.isArray(r) && typeof r[0] === 'string') recs.push({ k: r[0], t: r[1], q: r[2] ? 1 : 0, d: r[3] == null ? null : r[3], cl: r[4] && typeof r[4] === 'object' ? r[4] : null }); else return { err: 'bad' };
    return { file: { app: String(j.app || ''), at: Number(j.at), day: j.day, by: { u: j.by.u.slice(0, 40), n: String(j.by.n || '').slice(0, 80) }, nw: j.nw && typeof j.nw === 'object' ? j.nw : {}, recs } };
  }

  // ---- is a record of a file one this phone takes? The same checks whoever wrote it.
  const BADK = /^(__proto__|constructor|prototype|toString|valueOf|hasOwnProperty)$/;
  function plain(x, depth) {
    if (x == null || typeof x === 'boolean') return true;
    if (typeof x === 'string') return x.length <= 4000;
    if (typeof x === 'number') return isFinite(x);
    if (typeof x !== 'object' || depth > 4) return false;
    if (Array.isArray(x)) return x.length <= 500 && x.every(v => plain(v, depth + 1));
    const ks = Object.keys(x); return ks.length <= 300 && ks.every(k => k.length <= 120 && !BADK.test(k) && plain(x[k], depth + 1));
  }
  const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const vals = x => obj(x) && Object.values(x).every(v => typeof v === 'string' || typeof v === 'number');
  /* env = { now, today: this phone's production day, old: the first day still kept, well(id), tank(id), point(id), area(id): is there one here,
             may(user, key): may this person write such a record (as this phone knows him), from: who made the file } */
  // -> '' (take it) or why not: 'kind' | 'shape' | 'day' (a day that has not come) | 'old' | 'well' (a well, tank or point this phone does not have) | 'who'
  function why(r, env) {
    const KY = keys(), pk = KY.parse(r.k), p = pk && pk.p; if (!pk || !(FIELD[p] || PLAN[p])) return 'kind';
    const a = pk.parts; if (a.length !== KY.KINDS[p].length || a.some(x => !x || x.length > 120) || !KY.safe(r.k) || !(Number(r.t) > 1e12)) return 'shape';
    if (DAYED[p]) { if (!DAY.test(a[0])) return 'shape'; if (a[0] > env.today) return 'day'; if (a[0] < env.old) return 'old'; }
    if ((p === 'r' || p === 'c') && !env.well(a[1])) return 'well';
    if (p === 'd' && !env.tank(a[1])) return 'well'; if (p === 'p' && !env.point(a[1])) return 'well';
    if (p === 'cv' && !env.area(a[1].split('~')[0])) return 'well'; if (PLAN[p] && !env.area(a[1])) return 'well';
    const d = r.d; if (d == null) return !PLAN[p] || env.may(env.from, r.k) ? '' : 'who';   // (a thing deleted says nobody's name: the plan's, only from an engineer's file)
    if (!obj(d) || !plain(d, 0) || JSON.stringify(d).length > MAXLEN) return 'shape';
    if (p === 'r') return vals(d.v) && (d.n == null || typeof d.n === 'string') && (d.ft == null || vals(d.ft)) ? '' : 'shape';
    if (p === 'c') return ['v', 'f', 'dr', 'rt'].every(x => d[x] == null || vals(d[x])) ? '' : 'shape';
    if (p === 'p') return vals(d.h) ? '' : 'shape';
    if (p === 'd' || p === 'cv') return typeof d.v === 'string' || typeof d.v === 'number' ? '' : 'shape';
    if (p === 'e') {
      if (d.id !== a[0] || typeof d.w !== 'string' || typeof d.s !== 'number' || !(d.e == null || (typeof d.e === 'number' && d.e >= d.s))) return 'shape';
      if (!env.well(d.w)) return 'well'; return d.s > env.now + SKEW || (d.e != null && d.e > env.now + SKEW) ? 'day' : '';
    }
    if (p === 's') { if (d.id !== a[0] || !DAY.test(String(d.day))) return 'shape'; if (d.day > env.today) return 'day'; if (d.day < env.old) return 'old'; return d.w && !env.well(d.w) ? 'well' : ''; }
    if (d.id !== a[2]) return 'shape'; return env.may(d.by, r.k) ? '' : 'who';   // the plan: only as the engineer it says wrote it
  }
  // the whole file -> { take: [the records, a time ahead of this phone's clock brought back to now], skip: { why: count }, miss: [the names of the wells this phone does not have], ahead: 1 when the other clock is ahead }
  function check(file, env) {
    const take = [], skip = {}, miss = new Set(), seen = new Set(); let ahead = file.at > env.now + SKEW ? 1 : 0;
    for (const r of file.recs) {
      const w = why(r, env);
      if (w) { skip[w] = (skip[w] || 0) + 1; if (w === 'well') { const a = keys().split(r.k), id = r.d && r.d.w || a[2] || ''; miss.add(String(file.nw[id] || id).slice(0, 40)); } continue; }
      if (seen.has(r.k)) continue; seen.add(r.k);
      if (r.t > env.now + SKEW) ahead = 1;
      take.push({ k: r.k, t: Math.min(Number(r.t), env.now), q: r.q, d: r.d, cl: r.cl });
    }
    return { take, skip, miss: [...miss].filter(Boolean), ahead };
  }

  /* two edits of one record that never saw each other (the technician wrote the well's page, the engineer typed one number of the same well from a phone call):
     the newer one stays, box by box, and the boxes only the older one has are kept beside it, as if both had been written on one phone. A box the newer side
     emptied on purpose stays empty. -> the record, or null when the newer one lacks nothing.
     win / lose = { t, d, cl: clearedOf(...) }; the name and the time on the record stay the newer one's. */
  function join(k, win, lose) {
    const p = keys().split(k)[0], a = win.d, b = lose.d, cl = win.cl || {}; if (!obj(a) || !obj(b)) return null;
    const gone = (f, t) => Number(cl[f]) > (Number(t) || Number(lose.t) || 0), none = x => x == null || x === '';
    let n = 0; const out = Object.assign({}, a);
    if (p === 'r') {
      const v = Object.assign({}, a.v), ft = a.ft ? Object.assign({}, a.ft) : Object.fromEntries(Object.keys(v).map(f => [f, a.t || win.t])), cf = Object.assign({}, a.cf);
      for (const f in b.v || {}) { const t = (b.ft && b.ft[f]) || b.t || lose.t; if (!none(b.v[f]) && none(v[f]) && !gone(f, t)) { v[f] = b.v[f]; ft[f] = t; if (b.cf && b.cf[f] != null) cf[f] = b.cf[f]; n++; } }
      if (none(a.n) && !none(b.n) && !gone('n', b.t)) { out.n = b.n; n++; }
      if (!n) return null; out.v = v; out.ft = ft; if (Object.keys(cf).length) out.cf = cf;
      for (const f of ['wk', 'wt']) if (!(f in out) && f in b) out[f] = b[f];
      return out;
    }
    if (p === 'c' && !gone('*')) { for (const part of ['v', 'f', 'dr', 'rt']) for (const c in b[part] || {}) if (!none(b[part][c]) && none((out[part] || {})[c])) { out[part] = Object.assign({}, out[part], { [c]: b[part][c] }); n++; } return n ? out : null; }
    if (p === 'p' && !gone('*')) { for (const h in b.h || {}) if (!none(b.h[h]) && none((out.h || {})[h])) { out.h = Object.assign({}, out.h, { [h]: b.h[h] }); n++; } return n ? out : null; }
    return null;
  }

  // the wells with two different stops at the same time, one of them just taken from a file (ids): written on two phones. The hours count once; the causes may differ.
  function clashes(dt, ids) {
    const inn = new Set(ids), out = new Set(), hit = (x, y) => x.s < (y.e == null ? Infinity : y.e) && y.s < (x.e == null ? Infinity : x.e);
    for (const x of dt) if (x && inn.has(x.id)) for (const y of dt) if (y && y !== x && y.w === x.w && y.id !== x.id && hit(x, y)) out.add(x.w);
    return [...out];
  }

  // counts for the person: { r: readings, e: stops, d: diesel, o: the rest }, and the newest production day in it
  function count(recs) { const n = { r: 0, e: 0, d: 0, s: 0, o: 0 }; for (const r of recs) { const p = keys().split(r.k)[0]; n[n[p] == null ? 'o' : p]++; } return n; }
  const lastDay = recs => recs.reduce((m, r) => { const [p, a] = keys().split(r.k), d = DAYED[p] ? a : p === 's' && r.d ? String(r.d.day) : ''; return d > m ? d : m; }, '');

  /* who made it, as this phone knows him: 'ok' | 'new' (an account that is not on this phone: the engineer says if he knows him) |
     'gone' (removed) | 'wait' (not activated) | 'lock' (locked): from these three nothing is taken */
  const sender = (u, x) => x.gone ? 'gone' : !u ? 'new' : perm().isPending(u, x.admin) ? 'wait' : x.locked ? 'lock' : 'ok';

  root.HANDFILE = { FORMAT, FIELD, PLAN, SKEW, sha256, wanted, kindOk, waiting, cleared, clearedOf, make, fileName, read, why, check, join, clashes, count, lastDay, sender };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.HANDFILE;
})(typeof window !== 'undefined' ? window : globalThis);
