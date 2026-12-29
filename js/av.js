/* Avocet: the daily sheet that goes into Avocet. The same tabs, columns and well order as Avocet's own lists (o.A: SEED.avocet with the engineer's changes,
   AVL.list); the block from "Flow Time" on is pasted into Avocet.
   - readings: the day's; else the newest of the well's last reading in the app and the last value Avocet had. A well shut in all
     day has its running values (amps, Hz, runtime, Sam rate, fillage, gas, injection, orifice diff) at 0 and its shut in
     pressure = its wellhead pressure: a pressure written on a stopped well is a shut in pressure, never a running one. An injector's water is the day's volume: its rate x hours / 24.
   - hours: the app's stops that day (the app is the source; an approved report changes the app by closing and opening
     wells). The intermittent wells of the daily email (o.rot): one group opened 12 hours, the other shut in, turned over by itself. The wells hidden from the
     technicians and the ones changed here and not yet in Avocet: as Avocet has them, or what the engineer answered for that day. The ones the app does not have: the
     newest approved report that has them, else Avocet's. The downtime cause: the stop's; when it has none (the stops a report makes for the wells
     it leaves without a cause), the last cause the reports or Avocet gave the well.
   - the last sheets that were made (S.avs) are its floor: the server lets go of the days older than two months, and a value whose day is gone from this phone is still taken from
     the newest sheet that had it (snap.k: every reading of the app the sheet stands on, with its age in days); a stop with no cause anywhere takes the cause it had in the last sheet.
   - yellow: a value from an earlier day, on a well the technicians read (what nobody reads stands as it is: no color, but it is in the review); orange: a reading far from the one before, or a zero on a running well; red: a value missing where it is needed, or not in
     Avocet's lists. The "مراجعة" tab lists every one of them with where it came from and its date. */
(function (root) {
  'use strict';
  const RUNNING = new Set(['AMP', 'HZ', 'RUN', 'INFO', 'FILL', 'GAS', 'INJ', 'DIFF']);   // (strokes per minute is the pump's setting: kept)
  const NEEDED = { NF: ['WH'], DE: ['WH', 'GAS'], ORI: ['WH', 'GAS'], ESP: ['WH', 'AMP', 'HZ'], ROD: ['WH', 'RUN', 'FILL'], INJ: ['WH', 'INJ'], Source: ['WH', 'AMP', 'HZ'] };
  const RUNLABEL = { NF: 'Natural Flow', DE: 'Gas Lift', ORI: 'Gas Lift', ESP: 'ESP Lift', ROD: 'Sucker Rod Lift', INJ: 'Water Injection', Source: 'Water Source' };
  const CSGFAM = { 'Open To Flare': 'F', 'Regulated To Flare': 'F', 'Regulated To Production': 'P', 'Closed': 'C' }, CSGDEF = { F: 'Open To Flare', P: 'Regulated To Production', C: 'Closed' };
  const LISTCOL = { 'Status': 'st', 'Casing Status': 'csg', 'Choke Control': 'ck', 'Production Facility': 'fac', 'Production System': 'sys', 'ESP Manufacturer': 'esp', 'Downtime type': 'dt', 'Measured By': 'mb', 'Running Mode': 'rm', 'Manifold Status': 'ms' };
  // the report's causes that are not Avocet's: a rig's work over, and an intermittent well's build-up (the old sheet wrote it so)
  // ("SI" is a status, not a cause: the stops a report makes when it gives no cause carry it)
  const ROTC = 'Low Reservoir Pressure/Depleted';
  const CAUSEMAP = [[/^(workover|work over|w\.?o)\b/i, 'Workover'], [/^intermittent\s*production$/i, ROTC], [/^t\s*&\s*a$/i, ''], [/^s\.?\s*i\.?$/i, '']];
  // the report's words that Avocet writes in another way (its own list has the last word: what is not in it is left empty, in red)
  const AVCAUSE = c => /^no\s*flow\s*\(gas\s*lift\)$/i.test(c) ? 'No Production' : c;
  const PART_AR = 'الشيت اللي فات مش محفوظ فيه القرايات، فالمقارنة بالساعات والحالة والسبب بس: انسخ التابات كلها';
  const TABAR = { NF: 'NF', DE: 'DE (Gas Lift)', ORI: 'ORI (Gas Lift)', ESP: 'ESP', ROD: 'ROD (SRP)', INJ: 'INJ (حقن)', Source: 'Source (WSW)', MFD: 'Manifold' };
  const AVL = root.AVL || (typeof require === 'function' ? require('./avl.js') : null), key = AVL.key;
  const num = v => { if (v == null || v === '' || typeof v === 'boolean') return null; if (typeof v === 'number') return isFinite(v) ? v : null; const m = String(v).trim().match(/^(-?\d+(?:\.\d+)?)(?:\s*\/\s*64)?$/); return m ? +m[1] : null; };
  const r2 = v => Math.round(v * 100) / 100;
  const FLOOR = 'آخر شيت أفوزيت طلع';   // (where a reading kept with a sheet comes from, in the review)
  // the columns whose value comes from a reading (the shut in pressure is K's again): what the next sheet of the day is compared by, beside the hours, the status and the cause
  const READ = /^(r:.+|csg|fw|sum|mb|md)$/, flat = x => x && typeof x === 'object' ? ('v' in x ? flat(x.v) : x.date || '') : x == null ? '' : x;
  const colIdx = c => c ? c.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : -1;
  const letter = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const ageOf = (d, day) => d ? Math.round((Date.parse(day) - Date.parse(d)) / 864e5) : '';

  // what the Avocet sheet and the report's readings share: one production day's readings, hours and downtime causes
  function kit(o) {
    const { S, A, L, wells, day, H, now } = o;
    const byId = new Map(wells.map(w => [w.id, w])), avRow = new Map(); for (const t of (A && A.tabs) || []) for (const r of t.rows) if (r.w && !avRow.has(r.w)) avRow.set(r.w, r);
    const rt = o.rot ? L.rotOn(o.rot, day) : null, rotH = new Map(rt ? rt.open.map(id => [id, AVL.ROT_H]).concat(rt.shut.map(id => [id, 0])) : []);
    const days = Object.keys(S.days || {}).filter(d => d <= day).sort().reverse();   // newest first
    const reps = S.reps || {}, repDays = Object.keys(reps).filter(d => d <= day).sort().reverse();
    const [s0, e0] = L.dayWindow(day, H), over = e0 <= now;

    /* a reading of one well: the day's, else the newest before it (the gas with that day's orifice factor). o.ref: the readings
       of an engineers' email taken into the app as a reference for its day ({ d, r: { id: { field: value } } }): used when the
       app has no newer reading of the well (an app reading of the same day comes first) */
    const ref = o.ref && o.ref.d && o.ref.d <= day && o.ref.r ? o.ref : null;
    /* the wellhead pressure (WH) of a day the well ran is the newest one written while it ran; of a day it was shut (shut), the newest shut in pressure (SIP), or
       any other pressure when there is none newer. (A pressure written in the running box of a well that was down since before that day is a shut in one too.) */
    function reading(w, f, shut) {
      const fld = f === 'WH' ? (w.t === 'GL' || w.t === 'WIW' ? 'WHIP' : w.t === 'WTU' ? 'PRS' : 'WHP') : f;
      let y = null;
      for (const d of days) {
        const r = S.days[d].r && S.days[d].r[w.id]; if (!r || !r.v) continue;
        let v;
        if (f === 'WH' && shut) { v = num(r.v.SIP); if (v != null) { y = { v, d, r, sip: 1 }; break; } }
        if (f === 'WH' && !shut && downAll(w, d)) continue;
        if (f === 'GAS') { v = L.gasValue(Object.assign({}, w, { k: r.wk != null ? r.wk : w.k }), r.v); if (v != null) v = Math.round(v * 1e4) / 1e4; }
        else if (f === 'CSG') v = /^[FPC]$/.test(r.v.CSG || '') ? r.v.CSG : null;
        else if (f === 'SPM') { v = num(r.v.PSPD); if (v == null) v = num(r.v.SPM); }   // the pump speed is the strokes a minute
        else { v = num(r.v[fld]); if (f === 'WH' && v == null) v = num(r.v[fld === 'WHP' ? 'WHIP' : 'WHP']); }
        if (v != null) { y = { v, d, r }; break; }
      }
      if (!y) y = keptOf(w, f, shut);
      const x = ref && ref.r[w.id];
      if (x && f !== 'GAS' && f !== 'CSG' && (!y || ref.d > y.d)) { const v = f === 'HZ' ? L.hzNum(num(x[fld])) : num(x[fld]); if (v != null) return { v, d: ref.d, ref: 1 }; }
      return y;
    }
    /* the readings kept with the newest sheet (S.avs, k), of days this phone does not have: the server keeps two whole months beside the current one, so a new phone (or the page on another computer) starts without the
       older ones. A day this phone still has speaks for itself: what was taken out of it is not brought back. rk = tab|name, c = the column (c + '0': the shut in pressure) */
    const avs = S.avs || {}, kD = Object.keys(avs).sort().reverse().find(d => avs[d] && avs[d].k), held = Object.keys(S.days || {}).sort()[0] || '9', keptR = new Map();
    function kept(rk, c, F) { const q = kD && avs[kD].k[rk], x = q && q[c]; if (!Array.isArray(x)) return null; const d = L.addDays(kD, -x[1]); return d < held && d <= day ? { v: F === 'HZ' ? L.hzNum(x[0]) : x[0], d, f: 1 } : null; }
    if (kD) for (const t of (A && A.tabs) || []) for (const r of t.rows) if (r.w && !r.mis && !keptR.has(r.w)) keptR.set(r.w, [t.id + '|' + r.n, Object.fromEntries(Object.entries(t.roles || {}).map(([c, x]) => [x, c]))]);
    function keptOf(w, f, shut) { const x = keptR.get(w.id); if (!x) return null; const c = x[1][f === 'CSG' ? 'csg' : 'r:' + f] || (f === 'FLP' ? x[1].fw : ''), y = c && kept(x[0], f === 'WH' && shut ? c + '0' : c, f); return y && (f === 'CSG') === (typeof y.v === 'string') ? y : null; }
    const dn = new Map(); function downAll(w, d) { const k = w.id + '|' + d; if (!dn.has(k)) { const [a, b] = L.dayWindow(d, H); dn.set(k, L.downMs(S.dt || [], w.id, a, Math.min(b, now)) >= Math.min(b, now) - a && Math.min(b, now) > a); } return dn.get(k); }
    const srcOf = x => x && x.ref ? 'ميل الإنتاج ' + x.d : x && x.f ? FLOOR : 'آخر قراية في البرنامج';
    // the fields of a well's reading far from the last number written in them (the app asked «متأكد؟»): { field: { p, typo } }
    const oddC = new Map();
    function oddOf(w, r, d) {
      const ck = w.id + '|' + d; if (oddC.has(ck)) return oddC.get(ck);
      const pv = L.lastVals(S.days, w.id, d), o = pv ? L.deviations(w, r, pv.r, S.cfg) : {}; oddC.set(ck, o); return o;
    }
    // a manifold line's pressure: the day's, else the newest before it
    function mfdReading(p, l) {
      const one = ln => { for (const d of days) { const x = S.days[d].p && S.days[d].p[p]; const v = x && x.h ? num(x.h[ln || '-']) : null; if (v != null) return { v, d }; } return null; };
      const x = one(l);
      // (a manifold whose line A alone is read: the old sheet gave its other lines A's reading of the day)
      if ((A.copyA || []).includes(p) && l && l !== 'A' && (!x || x.d < day)) { const a = one('A'); if (a && a.d === day) return { v: a.v, d: a.d, a: 1 }; }
      return x;
    }
    /* the app's stops in the day: the hours the well was down (a stop still open counts to the day's end), in whole hours
       rounded up (L.wholeH: the reports have no fractions), and the cause of its longest stop that has one (with the
       technician's words when he wrote his own). The hours an approved report set for the well that day come first. */
    const fixOf = id => L.hfixRec(S, day, id);   // (null when a stop of the day was written or changed after that report)
    function appHours(w) {
      const iv = []; let main = '', note = '', longest = -1;
      for (const e of S.dt || []) {
        if (e.w !== w.id) continue; const a = Math.max(e.s, s0), b = Math.min(e.e == null ? e0 : e.e, e0); if (b <= a) continue;
        iv.push([a, b]); const c = cause(L.avocet ? L.avocet(e.r) : e.r);
        if (c && b - a > longest) { longest = b - a; main = c; note = e.o || ''; }
      }
      iv.sort((x, y) => x[0] - y[0]); let down = 0, cur = null;
      for (const [a, b] of iv) { if (!cur || a > cur[1]) { if (cur) down += cur[1] - cur[0]; cur = [a, b]; } else cur[1] = Math.max(cur[1], b); }
      if (cur) down += cur[1] - cur[0];
      const fx = fixOf(w.id);
      if (fx && typeof fx.h === 'number') return { h: Math.max(0, Math.min(24, fx.h)), c: fx.h < 24 ? main || fx.c || '' : '', o: fx.h < 24 ? note : '', fx: 1 };
      return { h: 24 - L.dayDownH(down, s0, e0), c: main, o: note };
    }
    function fromRec(rec, row, w) {
      if (!rec) return null; let x = w && rec.wh && rec.wh[w.id];
      if (!x && rec.whn) for (const k of [row.n, w && w.n, w && w.p].filter(Boolean).map(key)) if (rec.whn[k]) { x = rec.whn[k]; break; }
      return x && x[0] != null ? x : null;
    }
    /* the hours. The intermittent wells: their group's. The wells the technicians see: the app's stops (an approved report reaches them by closing and opening
       wells). A well nobody reads (hidden, or its lift changed here and it is still in its old tab there): what the engineer answered for that day, else as Avocet has
       it (when it runs there, a stop somebody wrote on it counts); not what a report says, he is asked. A well the app does not have: the day's report, else the newest one that has it stopped or running all day, else Avocet's. */
    const HOLD = 'ثابت زي الأفوزيت';
    function hours(row, w) {
      if (w && rotH.has(w.id)) return { h: rotH.get(w.id), c: ROTC, src: 'المتقطع زي الميل', d: day };
      if (w && !w.hid && !row.mis) { const a = appHours(w); return { h: a.h, c: a.c, o: a.o, src: a.fx ? 'البرنامج (اتعدلت من التقرير)' : 'البرنامج', d: day }; }
      const st = AVL.steady(row) || (w && AVL.steady(avRow.get(w.id)));
      if (w) { const fx = fixOf(w.id); if (fx && typeof fx.h === 'number') return { h: Math.max(0, Math.min(24, fx.h)), c: fx.c || '', src: 'ردك على التقرير', d: day };
        if (st && st.h > 0) { const a = appHours(w); if (a.h < st.h) return { h: a.h, c: a.c, o: a.o, src: 'البرنامج', d: day }; }
        return st ? { h: st.h, c: st.c, src: HOLD, d: A.v } : { h: 0, c: '', src: HOLD, d: '' }; }
      for (const d of repDays) { const x = fromRec(reps[d], row, w); if (x && (d === day || x[0] <= 0 || x[0] >= 24)) return { h: x[0], c: x[1], src: d === day ? 'تقرير اليوم' : 'آخر تقرير', d }; }
      return st ? { h: st.h, c: st.c, src: HOLD, d: A.v } : null;
    }
    const cause = c => { c = String(c || '').trim(); for (const [re, to] of CAUSEMAP) if (re.test(c)) return to; return c; };
    // why a well was down: the day's report; when it gives none (it leaves the wells shut in for long blank), the app's stop
    // that day, else the last report that gave one, else the old workbook's (the last two yellow)
    function causeOf(row, w, hv) {
      if (cause(hv.c)) return { c: cause(hv.c), o: hv.o };
      if (w) { const a = appHours(w); if (a.h < 24 && a.c) return { c: a.c, src: 'وقفة في البرنامج', d: day, o: a.o }; }
      for (const d of repDays) { const x = fromRec(reps[d], row, w); if (x && x[0] < 24 && cause(x[1])) return { c: cause(x[1]), src: 'آخر تقرير', d, y: 1 }; }
      const ar = row.h ? row : w && avRow.get(w.id); if (ar && ar.h && ar.h[0] != null && ar.h[0] < 24 && cause(ar.h[1])) return { c: cause(ar.h[1]), src: 'الأفوزيت', d: A.v, y: 1 };
      return null;
    }

    // a well with nothing in the app yet (just added): its hours are not known
    const blank = (w, row) => !!w && !w.hid && !rotH.has(w.id) && !(row && row.h) && !days.some(d => S.days[d].r && S.days[d].r[w.id]) && !(S.dt || []).some(e => e && e.w === w.id) && !((S.hfix || {})[day] || {})[w.id];
    return { byId, over, repDays, kept, kD, reading, srcOf, oddOf, mfdReading, appHours, hours, cause, causeOf, blank, HOLD };
  }

  /* the water of a source well: the volume of the injectors on it (the app's network; without it, the names Avocet's row had), less what a water treatment unit
     beside it gave the same injectors that day (its rate for the hours it ran; its last rate, in yellow, when it was not read; never read: red, nothing is taken off). The unit has no row in Avocet: the injectors the
     network has on the unit itself are counted for the well beside it (the first one, when there are two) */
  function feeds(o) {
    const { L, wells, day } = o, k = kit(o), net = o.net, typ = new Map(wells.map(w => [w.id, w]));
    return (row, w, shut, byName, byWell) => {
      if (shut) return { v: 0 };
      const gk = w && net && net.group ? net.group(w.id) : null, mem = gk ? ((net.groups[gk] || {}).m || []).map(id => typ.get(id)).filter(Boolean) : [];
      const us = mem.some(x => x.t !== 'WTU') && mem.find(x => x.t !== 'WTU').id === (w && w.id) ? mem.filter(x => x.t === 'WTU') : [], homes = new Set((w ? [w.id] : []).concat(us.map(u => u.id)));
      const mine = w && net ? net.inj.filter(i => homes.has(i[3] || i[1])) : [];
      let s = 0, any = false; const late = [];
      for (const i of mine) {
        const x = wells.find(y => y.id === i[0]); if (!x) continue; let v = byWell.get(x.id);
        if (v === undefined) { const h = k.hours({ n: x.n }, x), y = k.reading(x, 'INJ'); v = y && h ? r2(y.v * Math.max(0, Math.min(24, h.h)) / 24) : null; }   // an injector Avocet does not have yet
        if (typeof v === 'number') { s += v; any = true; }
      }
      if (!mine.length) for (const n of row.sum || []) { const p = byName.get(n); if (typeof p === 'number') { s += p; any = true; } }
      let less = 0, why = [], d = '', none = false;
      for (const u of us) {
        const h = Math.max(0, Math.min(24, k.hours({ n: u.n }, u).h)); if (!h) continue; const y = k.reading(u, 'WRATE');
        if (!y) { why.push(`مجموع الآبار ${r2(s)} من غير ما نطرح ${u.n}: شغالة ${L.hrsWord(h)} ومفيش أي قراية ليها في البرنامج`); none = true; continue; }
        less += r2(y.v * h / 24); why.push(`مجموع الآبار ${r2(s)} ناقص ${u.n} ${r2(y.v * h / 24)}${y.d < day ? ' (آخر قراية ليها ' + y.d + ')' : ''}`); if (y.d < day) { late.push(u); d = y.d; }
      }
      return { v: any ? Math.max(0, r2(s - less)) : 0, fill: none ? 'r' : late.length ? 'y' : '', why: why.join('، '), src: us.length ? 'قراية الـ WTU' : '', d };
    };
  }

  function build(o) {
    const { S, A, L, wells, day } = o, prev = o.prev || null, snap = {}, chg = [];
    const { byId, over, kept: floor, reading, srcOf, oddOf, mfdReading, hours, causeOf, blank, HOLD } = kit(o), lists = A.lists || {};
    const rev = [], st = { y: 0, r: 0, o: 0, rows: 0, hrs: {}, untied: 0, down: 0, tabs: [] };
    const tabOrder = A.tabs.map(t => t.id).concat('MFD');
    const add = (tab, n, col, v, src, d, why, fill) => { rev.push({ tab, n, col, v, src, d, why, fill }); if (fill === 'y') st.y++; if (fill === 'r') st.r++; if (fill === 'o') st.o++; };
    const ODDK = { WH: ['WHP', 'WHIP'], GAS: ['GINJ', 'DIFF', 'DS'], SPM: ['PSPD', 'SPM'] };

    const sheets = [], injP = new Map(), injW = new Map(), feed = feeds(o);
    // the last sheet of an earlier day (its causes); keep: the readings kept with this one (kit: kept)
    const avs = S.avs || {}, avD = Object.keys(avs).sort().reverse(), rD = avD.find(d => d < day && avs[d] && avs[d].r), keep = {};
    const note = (rk, c, x) => { if (x && (typeof x.v === 'number' || /^[FPC]$/.test(x.v)) && !x.ref) (keep[rk] = keep[rk] || {})[c] = [x.v, ageOf(x.d, day)]; };
    /* what changed since the last sheet of this day, cell by cell: cs = [the column, what it had, what it has]. In violet, but a cell that is missing or not in Avocet's lists stays red
       and one to be looked at is orange in the tab of the changes. (prev.r of 0.6.69 and before has the hours, the status and the cause only: `part`) */
    let part = false;
    const mark = (tab, n, hdr, cells, cs) => { for (const [c, a, b] of cs) {
      if (String(a) === String(b)) continue; const i = colIdx(c), x = cells[i], f = x && typeof x === 'object' && x.fill;
      if (f !== 'r') cells[i] = { v: x && typeof x === 'object' ? ('v' in x ? x.v : x) : x, fill: 'c' };
      chg.push([tab, n, hdr[i], a, f === 'o' ? { v: b, fill: 'o' } : b]);
    } };
    // the readings of the last sheet, by column: { K: 640 }; null: it did not keep them
    const old = (id, was) => { const h = prev && prev.r && prev.r['~' + id]; if (!Array.isArray(h) || !Array.isArray(was[3])) { part = true; return null; } return Object.fromEntries(h.map((c, i) => [c, was[3][i]])); };
    for (const t of A.tabs) {
      const hdr = t.hdr.slice(), W = hdr.length, out = [[{ date: day }, `Production day ${day} (06:00 to 06:00)`], hdr];
      const lc = hdr.map(h => LISTCOL[String(h).trim()] || null), rc = Object.keys(t.roles).filter(c => READ.test(t.roles[c])), sc = Object.keys(t.roles).filter(c => t.roles[c] === 'whsip'); snap['~' + t.id] = rc;
      for (const row of t.rows) {
        // (a well whose lift changed here, still in its old tab there: its readings are of another kind, so it stays as Avocet has it)
        const w = row.w ? byId.get(row.w) || null : null, rw = row.mis ? null : w; st.rows++; if (!w) st.untied++;
        const hv = blank(rw, row) ? null : hours(row, w), hrs = hv ? Math.max(0, Math.min(24, hv.h)) : null, shut = hrs === 0;
        if (hv) st.hrs[hv.src] = (st.hrs[hv.src] || 0) + 1; if (hrs != null && hrs < 24) st.down++;
        const cells = new Array(W).fill(''), vk = {}, rk = t.id + '|' + row.n, Y = rw && !rw.hid ? 'y' : '';   // Y: the color of a value from an earlier day (none on a well nobody reads)
        cells[0] = row.n;
        if (!w) add(t.id, row.n, 'A', '', 'الأفوزيت', A.v, 'البير مش في البرنامج: قراياته آخر قيم كانت في الأفوزيت');
        else if (row.mis) add(t.id, row.n, 'A', '', 'الأفوزيت', A.v, `نوعه في البرنامج ${w.t} ولسه في التابة دي في الأفوزيت: سايبينه زي ما هو هناك لحد ما يتنقل`);
        if (hv && hv.src === 'آخر تقرير') add(t.id, row.n, 'C', hrs, hv.src, hv.d, 'بير مش في البرنامج: ساعاته من آخر تقرير اتعمد', 'y');
        if (!hv) add(t.id, row.n, 'C', '', '', '', 'بير جديد: لسه ملوش قراية ولا وقفة في البرنامج', 'r');
        // one value of the row: from the app (the day's or an older one), else the old workbook; yellow when from an earlier day.
        // The injector's water is the day's volume: its rate for the hours it injected (rate x hours / 24, as the old sheet).
        const val = (c, F) => {
          const y = rw ? reading(rw, F, shut) : null, down = F === 'WH' && shut, f = y || !rw ? null : floor(rk, down ? c + '0' : c, F);
          if (rw) { note(rk, down ? c + '0' : c, y || f); if (F === 'WH') { const c2 = down ? c : c + '0'; note(rk, c2, reading(rw, F, !shut) || floor(rk, c2)); } }   // (K: its running pressure, K0: its shut in one)
          if (shut && RUNNING.has(F)) return { v: 0 };
          const fx = F === 'INJ' && hrs != null && hrs < 24 ? v => r2(v * hrs / 24) : v => v, why = v => F === 'INJ' && hrs != null && hrs < 24 ? `المعدل ${v} × ${hrs} ساعة ÷ 24` : '';
          const b0 = row.b && row.b[c], bn = b0 && typeof b0[0] === 'number', bk = bn && b0[1] <= day, x = y && bk && b0[1] > y.d ? null : y, b = !x && f && !(bk && b0[1] >= f.d) ? [f.v, f.d, FLOOR] : b0;   // (Avocet's own last value when it is newer, and not of a day after this one)
          if (x) { const v = fx(x.v); if (x.d < day) { add(t.id, row.n, c, v, srcOf(x), x.d, why(x.v), Y); return { v, fill: Y, d: x.d, r: x.r }; }
            if (x.r && !x.ref && !x.sip) {   // far from the well's reading before: orange, and whether the writer said «متأكد»
              const od = oddOf(w, x.r, x.d), k = (ODDK[F] || [F]).find(q => od[q]);
              if (k) { add(t.id, row.n, c, v, 'قراية اليوم', x.d, L.devTxt(k, od[k]) + (L.devOk(x.r, k) ? ' · اللي كتبها اتأكد منها' : ' · محدش أكّدها'), 'o'); return { v, fill: 'o', d: x.d, r: x.r }; }
            }
            return { v, d: x.d, r: x.r }; }
          if (b) {
            if (typeof b[0] === 'number') { const v = fx(b[0]), late = b[1] !== day; if (late) add(t.id, row.n, c, v, b[2] || 'الأفوزيت', b[1], why(b[0]), Y); return late ? { v, fill: Y, d: b[1] } : { v, d: b[1] }; }
            add(t.id, row.n, c, '', 'الأفوزيت', b[1], `آخر قيمة كانت كلام: ${b[0]}`);
          }
          if ((NEEDED[t.id] || []).includes(F) && !shut) { add(t.id, row.n, c, '', '', '', 'مفيش قراية خالص', 'r'); return { v: '', fill: 'r' }; }
          return { v: '' };
        };
        const roles = t.roles;
        for (let i = 1; i < W; i++) {
          const c = letter(i), role = roles[c] || 'k';
          let cell = '';
          if (role === 'dt') cell = '';
          else if (role === 'hrs') cell = hrs == null ? { v: '', fill: 'r' } : hv.src === 'آخر تقرير' ? { v: hrs, fill: 'y' } : hrs;
          else if (role === 'st') cell = hrs == null ? '' : shut ? 'Shut In' : (row.st || RUNLABEL[t.id]);
          else if (role === 'down') cell = hrs == null ? '' : r2(24 - hrs);
          else if (role === 'cause') {
            if (hrs == null || hrs >= 24) cell = '';
            else {
              let k = causeOf(row, w, hv); const was = !k && rD ? avs[rD].r[rk] : null;
              if (Array.isArray(was) && +was[0] < 24 && was[2]) k = { c: was[2], src: FLOOR, d: rD, y: 1 };
              if (k) k.c = AVCAUSE(k.c);
              if (!k) { cell = { v: '', fill: 'r' }; add(t.id, row.n, c, '', hv.src, hv.d, 'البير وقف ومفيش سبب', 'r'); }
              else if (lists.dt && !lists.dt.includes(k.c)) { cell = { v: '', fill: 'r' }; add(t.id, row.n, c, k.c, k.src || hv.src, k.d || hv.d, 'السبب ده مش في قايمة الأفوزيت: سيبناه فاضي، اختار السبب بنفسك', 'r'); }
              else if (k.y) { cell = { v: k.c, fill: 'y' }; add(t.id, row.n, c, k.c, k.src, k.d, 'التقرير مكتبش سبب: آخر سبب معروف للبير', 'y'); }
              else cell = k.c;
              if (k && k.o) add(t.id, row.n, c, k.c, 'وقفة في البرنامج', day, 'المكتوب على الوقفة: ' + k.o);
            }
          }
          else if (role === 'csg') {
            const k = row.k[c] || '', x0 = rw ? reading(rw, 'CSG') : null; note(rk, c, x0); const x = x0 && A.v > x0.d && A.v <= day && k ? null : x0;
            if (x) { const fam = x.v, v = k && CSGFAM[k] === fam ? k : CSGDEF[fam]; cell = x.d < day ? { v, fill: Y } : v; if (x.d < day) add(t.id, row.n, c, v, srcOf(x), x.d, '', Y); }
            else cell = k;
          }
          else if (role.startsWith('r:')) { const x = val(c, role.slice(2)); vk[c] = x; cell = x.fill ? { v: x.v, fill: x.fill } : x.v; }
          else if (role === 'fw') {   // the injector's flowing line: its own reading, else the injection pressure (as the old sheet)
            const x = rw ? reading(rw, 'FLP') : null; note(rk, c, x);
            if (x && (x.d >= A.v || A.v > day)) { cell = x.d < day ? { v: x.v, fill: Y } : x.v; if (x.d < day) add(t.id, row.n, c, x.v, srcOf(x), x.d, '', Y); }
            else cell = '=K';
          }
          else if (role === 'mb') {
            const x = rw && rw.m === (L.NOSCAN || 'No scanner') ? reading(rw, 'INJ') : null, m = x && x.r && x.r.v.INJM;
            cell = m === 'U' ? 'Ultrasonic' : m === 'E' ? 'Estimate' : (row.k[c] || '');
          }
          else if (role === 'md' || role === 'sum' || role === 'whsip') cell = '=' + role;
          else cell = row.k[c] != null ? row.k[c] : '';
          cells[i] = cell;
        }
        // what needs the other columns: the shut in pressure, the injector's line pressure, the dates, the source's water
        const Kc = cells[10], Kv = Kc && typeof Kc === 'object' ? Kc.v : Kc;
        for (let i = 1; i < W; i++) {
          const c = cells[i]; if (typeof c !== 'string' || c[0] !== '=') continue; const role = c.slice(1);
          if (role === 'K') cells[i] = Kc;
          else if (role === 'whsip') cells[i] = shut ? Kc : '';
          else if (role === 'md') {
            // the last measurement date: a typed one stays (an ultrasonic test, an estimate); a meter read every day has the
            // date of its reading (the water's, else the pressure's); the rows the old sheet left blank stay blank. (Written as the office computer writes a date, like the old sheet)
            const kd = row.k[letter(i)], x = [vk.P, vk.K].find(y => y && y.d);
            cells[i] = kd ? (/^\d{4}-\d\d-\d\d$/.test(kd) ? { date: kd, sys: 1 } : kd) : row.md && x ? { date: x.d, sys: 1 } : '';
          }
          else if (role === 'sum') { const q = feed(row, rw, shut, injP, injW); cells[i] = q.fill ? { v: q.v, fill: q.fill } : q.v; if (q.why && letter(i) === 'Z') add(t.id, row.n, 'Z', q.v, q.src, q.d, q.why, q.fill); }
        }
        if (t.id === 'INJ') { const p = cells[15], v = typeof p === 'object' && p ? (typeof p.v === 'number' ? p.v : null) : typeof p === 'number' ? p : null; injP.set(row.n, v); if (rw) injW.set(rw.id, v); }
        // a well the technicians read that runs with no pressure at all: Avocet takes it, but it is most likely a reading nobody took (many injectors have no gauge)
        if (hrs > 0 && Kv === 0 && rw && !rw.hid && t.id !== 'INJ' && !(Kc && Kc.fill === 'r')) { cells[10] = { v: 0, fill: 'o' }; add(t.id, row.n, 'K', 0, '', '', `شغال ${L.hrsWord(hrs)} وضغطه صفر: راجعه`, 'o'); }
        // Avocet's lists
        for (let i = 1; i < W; i++) {
          if (!lc[i]) continue; const c = cells[i], v = c && typeof c === 'object' ? c.v : c; if (v === '' || v == null) continue;
          const l = lists[lc[i]]; if (l && !l.includes(String(v).trim())) { cells[i] = { v, fill: 'r' }; add(t.id, row.n, letter(i), v, '', '', `مش في قايمة Avocet (${hdr[i]})`, 'r'); }
        }
        // what changed since the last sheet of this day
        const hk = Object.keys(t.roles).find(c => t.roles[c] === 'hrs'), sk = Object.keys(t.roles).find(c => t.roles[c] === 'st'), ck = Object.keys(t.roles).find(c => t.roles[c] === 'cause');
        const cv = c => flat(cells[colIdx(c)]), now3 = [cv(hk), cv(sk), cv(ck)], vals = rc.map(cv); snap[rk] = now3.concat([vals]);
        const was = prev && prev.r && prev.r[rk];
        if (was) {
          const v0 = old(t.id, was), cs = [hk, sk, ck].map((c, j) => [c, was[j], now3[j]]);
          if (v0) { if ('K' in v0) for (const c of sc) cs.push([c, +was[0] === 0 && was[0] !== '' ? v0.K : '', cv(c)]); rc.forEach((c, j) => { if (c in v0) cs.push([c, v0[c], vals[j]]); }); }
          mark(TABAR[t.id] || t.id, row.n, hdr, cells, cs);
        }
        out.push(cells);
      }
      out.push([], [`${t.rows.length} Items`]); st.tabs.push([TABAR[t.id] || t.id, t.rows.length]);
      sheets.push({ name: t.sheet, rows: out, rtl: false, head: 1, freeze: { r: 2, c: 1 }, filter: false, widths: [22].concat(hdr.slice(1).map(h => Math.max(9, Math.min(26, String(h).length * 0.9)))) });
    }
    // the manifolds
    if (A.mfd) {
      const m = A.mfd; snap['~MFD'] = ['C'];
      const out = [[{ date: day }, `Production day ${day} (06:00 to 06:00)`], m.hdr.slice()];
      for (const r of m.rows) {
        st.rows++;
        let c = '';
        const x0 = (r.p ? mfdReading(r.p, r.l) : null) || floor('MFD|' + r.n, 'C'), x = x0 && r.b && typeof r.b[0] === 'number' && r.b[1] > x0.d && r.b[1] <= day ? null : x0;
        note('MFD|' + r.n, 'C', x0);
        if (x) { c = x.d < day ? { v: x.v, fill: 'y' } : x.v; if (x.d < day) add('MFD', r.n, 'C', x.v, x.f ? FLOOR : 'آخر قراية في البرنامج', x.d, '', 'y'); else if (x.a) add('MFD', r.n, 'C', x.v, 'خط A', x.d, 'الخط ده ملوش قراية: واخد قراية خط A زي الشيت القديم'); }
        else if (r.b && typeof r.b[0] === 'number') { c = { v: r.b[0], fill: 'y' }; add('MFD', r.n, 'C', r.b[0], 'شيت السيرفاي', r.b[1], r.p ? '' : 'الخط ده مش مربوط بمانيفولد في البرنامج', 'y'); }
        else { add('MFD', r.n, 'C', '', 'شيت السيرفاي', r.b ? r.b[1] : '', r.b ? `آخر قيمة كانت كلام: ${r.b[0]}` : 'مفيش قراية'); }
        let s = r.k.B || ''; if (s && lists.ms && !lists.ms.includes(s)) { s = { v: s, fill: 'r' }; add('MFD', r.n, 'B', r.k.B, '', '', 'مش في قايمة Avocet (Manifold Status)', 'r'); }
        const line = v => String(v || '').replace(/\s*\n\s*/g, ', ');   // (one line a cell: a new line inside a copied cell would break the rows of the paste)
        const cells = [r.n, s, c, r.k.D != null ? r.k.D : '', line(r.k.E), line(r.k.F)], mk = 'MFD|' + r.n, was = prev && prev.r && prev.r[mk]; snap[mk] = ['', '', '', [flat(c)]];
        if (was) { const v0 = old('MFD', was); if (v0) mark(TABAR.MFD, r.n, m.hdr, cells, [['C', v0.C, flat(c)]]); }
        out.push(cells);
      }
      out.push([], [`${m.rows.length} Items`]); st.tabs.push([TABAR.MFD, m.rows.length]);
      sheets.push({ name: m.sheet, rows: out, rtl: false, head: 1, freeze: { r: 2, c: 1 }, filter: false, widths: [36, 16, 12, 14, 60, 30] });
    }
    // the summary and the review, in Arabic
    const sum = [['البند', 'العدد'],
      ['يوم الإنتاج', `${day} (6 الصبح لـ 6 الصبح)`],
      ['ساعات التشغيل', 'من وقفات البرنامج. المتقطع زي الميل: المفتوح 12 ساعة والتاني 0. المخفي عن الفنيين: ثابت زي الأفوزيت، أو ردك على التقرير'],
      ...st.tabs.map(([n, c]) => ['عدد الآبار في ' + n, `${c} (لازم يبقى نفس الرقم اللي تحت الجدول في الأفوزيت قبل ما تلزق)`]),
      ...(over ? [] : [['تنبيه', 'اليوم ده لسه مخلصش: البير الواقف دلوقتي محسوب واقف لحد آخر اليوم، والشغال محسوب شغال']]),
      ['الآبار والمانيفولدات', st.rows],
      ['آبار وقفت في اليوم ده (أقل من 24 ساعة)', st.down],
      ['قيم من يوم قبل كده (أصفر)', st.y],
      ['قيم ناقصة أو مش في قوايم الأفوزيت (أحمر)', st.r],
      ['قرايات بعيدة عن اللي قبلها أو ضغط صفر على بير شغال: راجعها (برتقالي)', st.o],
      ['آبار مش في البرنامج (قراياتها آخر قيم في الأفوزيت)', st.untied],
      ...Object.entries(st.hrs).map(([k, v]) => ['الساعات من ' + k, v]),
      ['من فين القراية', 'قراية اليوم، وإلا الأحدث من آخر قراية للبير في البرنامج وآخر قيمة في الأفوزيت. البير الواقف طول اليوم الأمبير والهيرتز والرن تايم والجاز والحقن بتاعه صفر، وضغطه بيبقى Shut In Pressure.'],
      ['النسخ للأفوزيت', 'زرار COPY فوق كل تابة (avbook.js)']];
    rev.sort((a, b) => tabOrder.indexOf(a.tab) - tabOrder.indexOf(b.tab));
    const revRows = [['التابة', 'البير', 'العمود', 'القيمة', 'جت منين', 'تاريخها', 'من كام يوم', 'ملاحظة']].concat(rev.map(x => [TABAR[x.tab] || x.tab, x.n, x.col, x.fill ? { v: x.v === '' ? '' : x.v, fill: x.fill } : x.v, x.src, x.d ? { date: x.d } : '', x.d ? ageOf(x.d, day) : '', x.why]));
    sheets.unshift({ name: 'ملخص', rows: sum, widths: [44, 90] });
    sheets.push({ name: 'مراجعة', rows: revRows, widths: [16, 24, 8, 12, 22, 12, 10, 50] });
    // the changes since the last sheet of this day: a tab of them, the cells in violet
    if (prev) {
      sum.splice(2, 0, ['آخر مرة اتطلع الشيت ده', `${L.stamp(prev.t)}${prev.byn ? ' (' + prev.byn + ')' : ''}: اتغير ${L.cellsWord(chg.length)}، بالبنفسجي في التابات وفي تابة «اللي اتغير»${part ? '. ' + PART_AR : ''}`]);
      sheets.splice(1, 0, { name: 'اللي اتغير', rows: [['التابة', 'البير', 'العمود', 'كان', 'بقى']].concat(chg.length ? chg : [['مفيش حاجة اتغيرت من آخر مرة']], part ? [[PART_AR]] : []), widths: [16, 24, 22, 32, 32] });
    }
    return { sheets, stats: st, review: rev, over, snap: { t: o.now, r: snap, k: keep }, changes: chg, part };
  }

  /* the production report's readings from the app, on the report's own rows and columns (its newest approved copy's order,
     else the seed's): WELL DATA, the WATER FLOOD WELLS injectors and source wells, MANIFOLDS. Pasted with Paste Special
     (Values, Skip blanks) a blank leaves the report's own value. The status, hours and downtime cause are the Avocet
     sheet's (the app's stops; a hidden well: as Avocet has it, or what the engineer answered for that day; the turning wells: their group's), the readings too (the day's, else the last one in
     yellow; a well shut all day has its running values 0); an injector's water is its rate for the hours it injected and a
     source well's the water of the injectors it feeds, as the report has them. */
  const RSTAT = { GL: 'G/L', NF: 'NF', PL: 'LIFT', ESP: 'ESP', SRP: 'SRP', WIW: 'INJ', WSW: 'WSW' };
  const RNEED = { NF: ['WH'], PL: ['WH'], GL: ['WH', 'GAS'], ESP: ['WH', 'AMP', 'HZ'], SRP: ['WH', 'RUN', 'FILL'], WIW: ['WH', 'INJ'], WSW: ['WH', 'AMP', 'HZ'] };
  const STOPST = /^(s\.?\s*i|w\.?\s*o|t\s*&\s*a|p\s*&\s*a|shut)/i;
  // Avocet's words for a cause -> the report's own list: the same words, the same letters in another order (the list has "Workvoer"), or the one it uses instead; '' when it has none
  const lets = s => String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, ''), SAMEC = [[/^source well down$/i, /^facility constraint$/i], [/^no flow \(gas lift\)$/i, /^no production$/i]];
  function causeIn(list, c) {
    const k = lets(c), abc = x => x.split('').sort().join(''), s = abc(k); if (!k) return ''; const x = list.find(v => lets(v) === k) || list.find(v => abc(lets(v)) === s); if (x) return x;
    const m = SAMEC.find(([a]) => a.test(String(c).trim())); return (m && list.find(v => m[1].test(v))) || '';
  }
  function report(o) {
    const { S, A, L, wells, day } = o, ord = o.ord || {};
    const { byId, repDays, reading, srcOf, mfdReading, hours, causeOf, HOLD } = kit(o);
    const rev = [], st = { y: 0, r: 0, rows: 0 };
    const add = (tab, n, col, v, src, d, why, fill) => { rev.push({ tab, n, col, v, src, d, why, fill }); if (fill === 'y') st.y++; if (fill === 'r') st.r++; };
    // the app's well of a row: by its id, or (a well added in the app, on the rows kept with the app) by its name; never a water well for an oil row that has its old name
    const names = new Map(); for (const w of wells) if (w.add) names.set(key(w.n), w); const wellOf = (id, n, fits) => { const w = (id && byId.get(id)) || names.get(key(n)); return w && fits(w.t) ? w : null; };
    // a well's Avocet row: its old workbook values, its hours when the app has none
    const avBy = new Map(), avName = new Map();
    for (const t of A.tabs) for (const r of t.rows) { const x = { t, r }; if (r.w && !avBy.has(r.w)) avBy.set(r.w, x); avName.set(t.id + '|' + key(r.n), x); }
    // (by name only in the same kind of tab: the report's oil row of a well that is a water well now is not its water row)
    const OILT = ['NF', 'DE', 'ORI', 'ESP', 'ROD'], avOf = (wid, n, tabs) => (wid && avBy.get(wid)) || tabs.map(t => avName.get(t + '|' + key(n))).find(Boolean) || null;
    function val(tab, n, col, w, x, F, shut, fx) {
      if (shut && RUNNING.has(F)) return 0;
      fx = fx || (v => v);
      const c = x && Object.keys(x.t.roles).find(k => x.t.roles[k] === 'r:' + F), b = c && x.r.b && x.r.b[c], y0 = w ? reading(w, F, shut) : null, y = y0 && b && typeof b[0] === 'number' && b[1] > y0.d && b[1] <= day ? null : y0;
      if (y) { const v = fx(y.v); if (y.d < day) { add(tab, n, col, v, srcOf(y), y.d, '', 'y'); return { v, fill: 'y' }; } return v; }
      if (b && (typeof b[0] === 'number' || F === 'CHK')) { const v = typeof b[0] === 'number' ? fx(b[0]) : b[0]; if (b[1] !== day) add(tab, n, col, v, 'الأفوزيت', b[1], '', 'y'); return b[1] !== day ? { v, fill: 'y' } : v; }
      if (w && !shut && (RNEED[w.t] || []).includes(F)) { add(tab, n, col, '', '', '', 'مفيش قراية خالص', 'r'); return { v: '', fill: 'r' }; }
      return '';
    }
    // status, hours and cause of one row
    function stat(tab, n, w, x, rst, cols) {
      const hv = hours(x ? x.r : { n }, w); if (!hv) return { hv: null, shut: false };
      const h = Math.max(0, Math.min(24, hv.h)), shut = h === 0, out = {};
      out[cols.st] = shut ? 'SI' : (rst && !STOPST.test(rst) ? rst : w ? RSTAT[w.t] || '' : '');
      out[cols.h] = hv.src === 'آخر تقرير' ? { v: h, fill: 'y' } : h;
      if (hv.src === 'آخر تقرير') add(tab, n, letter(cols.h), h, hv.src, hv.d, 'بير مش في البرنامج: ساعاته من آخر تقرير اتعمد', 'y');
      if (h < 24) {
        const k = causeOf(x ? x.r : { n }, w, hv);
        // (the report leaves the cause of a well shut in for long blank: a hidden well stands as it was, so it has none here)
        if (hv.src === HOLD) { /* nothing */ }
        else if (!k) { if (h > 0) { out[cols.c] = { v: '', fill: 'r' }; add(tab, n, letter(cols.c), '', hv.src, hv.d, 'البير وقف جزء من اليوم ومفيش سبب', 'r'); } }
        else if (k.y) { /* the report leaves the cause of a well shut in for long blank: so does this */ }
        else out[cols.c] = k.c;
        const l = o.causes || (A.lists && (A.lists.dtr || A.lists.dt)); let cz = out[cols.c] && typeof out[cols.c] === 'object' ? out[cols.c].v : out[cols.c];
        if (cz && l && causeIn(l, cz)) { cz = causeIn(l, cz); out[cols.c] = cz; }
        if (cz && l && !l.includes(cz)) { out[cols.c] = { v: cz, fill: 'r' }; add(tab, n, letter(cols.c), cz, '', '', 'سبب مش في ليستة التقرير: المهندس يختار السبب', 'r'); }
      }
      return { hv, shut, h, out };
    }
    // the report keeps the hours of a gas well in its gas tab, and its row in WELL DATA stands at SI, 0: only its pressures are written here
    const gasTab = id => { for (const d of repDays) { const y = ((S.reps[d] || {}).wh || {})[id]; if (y) return y[2] === 'g'; } return false; };
    const put = (rows, r, c, v) => { while (rows.length <= r) rows.push([]); const row = rows[r]; while (row.length <= c) row.push(''); row[c] = v; };
    const head = (rows, r, cells) => { for (const [c, v] of cells) put(rows, r, c, v); };
    const sheets = [];
    // WELL DATA: B name, D status, E hours, G cause, H lift gas, I choke, J WHFP, K F/LINE, L casing, S-U SAM, AD-AE amps, Hz
    const wd = [];
    put(wd, 0, 0, { date: day }); put(wd, 0, 1, `قرايات البرنامج: يوم الإنتاج ${day} (6 الصبح لـ 6 الصبح)، لتقرير يوم ${L.addDays(day, 1)}`);
    head(wd, 1, [[1, 'WELL NAME'], [3, 'STATUS'], [4, 'HRS ONLINE'], [6, 'DOWNTIME CAUSE'], [7, 'LIFT GAS MMSCF/D'], [9, 'WHFP PSI'], [10, 'F/LINE PSI'], [11, 'CASING PSI'], [18, 'DAILY SAM DATA'], [29, 'ESP']]);
    head(wd, 2, [[18, 'RUNTIME %'], [19, 'INF PROD'], [20, 'PUMP FILLAGE%'], [29, 'AMPS'], [30, 'Hz']]);
    for (const [ro, n, wid, rst] of ord.wd || []) {
      const w = wellOf(wid, n, t => t !== 'WIW' && t !== 'WSW' && t !== 'WTU'), x = avOf(w ? w.id : wid, n, OILT), T = 'WELL DATA', r = ro - 1; st.rows++;
      put(wd, r, 1, n); if (!w && !x) continue;   // a row the app and Avocet do not have (an old well): left as the report has it
      const s = stat(T, n, w, x, rst, { st: 3, h: 4, c: 6 }); if (!(w && gasTab(w.id))) for (const c in s.out || {}) put(wd, r, +c, s.out[c]);
      if (!w) continue;
      const v = (c, F) => put(wd, r, c, val(T, n, letter(c), w, x, F, s.shut));
      if (w.t === 'GL') { v(7, 'GAS'); v(9, 'WH'); v(10, 'FLP'); v(11, 'DS'); }
      else { v(9, 'WH'); v(10, 'FLP'); v(11, 'CSGP'); }   // (the choke is the report's own list of words: never written)
      if (w.t === 'SRP') { v(18, 'RUN'); v(19, 'INFO'); v(20, 'FILL'); }
      if (w.t === 'ESP') { v(29, 'AMP'); v(30, 'HZ'); }
    }
    sheets.push({ name: 'WELL DATA', rows: wd, rtl: false, head: 1, freeze: { r: 3, c: 2 }, filter: false, widths: [12, 18, 4, 9, 9, 6, 26, 10, 8, 9, 9, 9].concat(new Array(6).fill(4), [10, 9, 12], new Array(8).fill(4), [8, 7]) });
    // WATER FLOOD WELLS: the injectors (D status, E hours, F cause, H the day's water, K WHIP, L casing) and the source wells
    // (D status, F WHP, G F/LINE, H casing, I-K amps, L Hz, N hours, O the water, R cause)
    const wf = [], vol = new Map(), volW = new Map(), feed = feeds(o), volOf = { get: n => vol.get(key(n)) };
    put(wf, 0, 0, { date: day }); put(wf, 0, 1, `قرايات البرنامج: يوم الإنتاج ${day}، لتقرير يوم ${L.addDays(day, 1)}`);
    head(wf, 1, [[1, 'WELL NAME'], [3, 'STATUS'], [4, 'HRS ONLINE'], [5, 'DOWNTIME CAUSE'], [7, 'ACTUAL INJ QTY bbl'], [10, 'WHIP PSI'], [11, 'CSG PSI']]);
    const injVol = (x, w, h) => { if (h === 0) return 0; const y = w ? reading(w, 'INJ') : null, b = x && x.r.b && x.r.b.P, rate = y ? y.v : b && typeof b[0] === 'number' ? b[0] : null; return rate == null || h == null ? null : r2(rate * h / 24); };
    for (const [ro, n, wid, rst] of ord.wi || []) {
      const w = wellOf(wid, n, t => t === 'WIW'), x = avOf(w ? w.id : wid, n, ['INJ']), T = 'WATER FLOOD', r = ro - 1; st.rows++;
      put(wf, r, 1, n); if (!w && !x) continue;
      const s = stat(T, n, w, x, rst, { st: 3, h: 4, c: 5 }); for (const c in s.out || {}) put(wf, r, +c, s.out[c]);
      if (w || x) { const h = s.hv ? s.h : null; vol.set(key(n), injVol(x, w, h)); if (x) vol.set(key(x.r.n), vol.get(key(n))); if (w) volW.set(w.id, vol.get(key(n))); }
      if (!w) continue;
      const h = s.hv ? s.h : 24;
      put(wf, r, 7, val(T, n, 'H', w, x, 'INJ', s.shut, v => Math.round(v * h / 24)));
      put(wf, r, 10, val(T, n, 'K', w, x, 'WH', s.shut)); put(wf, r, 11, val(T, n, 'L', w, x, 'CSGP', s.shut));
    }
    const ws = ord.ws || [];
    if (ws.length) {
      const h0 = ws[0][0] - 1;   // the report's source table: its title 3 rows above the first well
      head(wf, h0 - 3, [[1, 'SOURCE WELL STATUS']]);
      head(wf, h0 - 2, [[1, 'WELL NAME'], [3, 'STATUS'], [5, 'WHP PSI'], [6, 'FLINE PSI'], [7, 'CASING PSI'], [8, 'AMPS'], [11, 'Hz'], [13, 'HRS ONLINE'], [17, 'DOWNTIME CAUSE']]);
      head(wf, h0 - 1, [[8, '1'], [9, '2'], [10, '3']]);
    }
    for (const [ro, n, wid, rst] of ws) {
      const w = wellOf(wid, n, t => t === 'WSW'), x = avOf(w ? w.id : wid, n, ['Source']), T = 'WATER FLOOD', r = ro - 1; st.rows++;
      put(wf, r, 1, n); if (!w && !x) continue;   // (an old source well)
      const s = stat(T, n, w, x, rst, { st: 3, h: 13, c: 17 }); for (const c in s.out || {}) put(wf, r, +c, s.out[c]);
      if (!w) continue;
      put(wf, r, 5, val(T, n, 'F', w, x, 'WH', s.shut)); put(wf, r, 6, val(T, n, 'G', w, x, 'FLP', s.shut)); put(wf, r, 7, val(T, n, 'H', w, x, 'CSGP', s.shut));
      const amp = val(T, n, 'I', w, x, 'AMP', s.shut); put(wf, r, 8, amp); put(wf, r, 9, amp); put(wf, r, 10, amp);
      put(wf, r, 11, val(T, n, 'L', w, x, 'HZ', s.shut));
      // its water is a formula of the report (column O): not written over; what Avocet's sheet has for it is told in the last tab when there is something to say
      const q = feed({ n, sum: x && x.r.sum || [] }, w, s.shut, volOf, volW); if (q.why) add(T, n, 'O', q.v, q.src, q.d, q.why, q.fill);
    }
    sheets.push({ name: 'WATER FLOOD WELLS', rows: wf, rtl: false, head: 1, freeze: { r: 2, c: 2 }, filter: false, widths: [12, 18, 4, 9, 9, 24, 8, 12, 8, 8, 10, 9, 6, 10, 10, 6, 6, 24] });
    // MANIFOLDS: rows 4 on, D the pressure (the Avocet manifold list is the report's, in its order)
    if (A.mfd) {
      const mf = [];
      put(mf, 0, 0, { date: day }); put(mf, 0, 1, `قرايات البرنامج: يوم الإنتاج ${day}`);
      head(mf, 1, [[1, 'MANIFOLD'], [2, 'STATUS'], [3, 'PRESS PSIG']]);
      A.mfd.rows.forEach((m, i) => {
        const r = 3 + i, x = m.p ? mfdReading(m.p, m.l) : null; st.rows++;
        put(mf, r, 1, m.n);
        if (x) { put(mf, r, 3, x.d < day ? { v: x.v, fill: 'y' } : x.v); if (x.d < day) add('MANIFOLDS', m.n, 'D', x.v, 'آخر قراية في البرنامج', x.d, '', 'y'); }
        else if (m.b && typeof m.b[0] === 'number') { put(mf, r, 3, { v: m.b[0], fill: 'y' }); add('MANIFOLDS', m.n, 'D', m.b[0], 'شيت السيرفاي', m.b[1], m.p ? '' : 'الخط ده مش مربوط بمانيفولد في البرنامج', 'y'); }
      });
      sheets.push({ name: 'MANIFOLDS', rows: mf, rtl: false, head: 1, freeze: { r: 2, c: 2 }, filter: false, widths: [4, 36, 10, 12] });
    }
    const sum = [['البند', ''],
      ['يوم الإنتاج', `${day} (6 الصبح لـ 6 الصبح)`], ['التقرير', `التقرير اللي بتاريخ ${L.addDays(day, 1)}`],
      ['ترتيب الآبار', `زي ${ord.file || 'آخر تقرير اتعمد'}: كل بير في نفس الصف والعمود اللي ليه في التقرير`],
      ['اللصق في التقرير', 'انسخ من التابة والصق في نفس الخانة في التقرير بـ Paste Special: Values وعلّم على Skip blanks، عشان الخانة الفاضية متمسحش اللي في التقرير'],
      ['آبار الغاز', 'ساعاتها في تابة الغاز في التقرير، فحالتها وساعاتها هنا فاضيين وبيفضلوا زي ما هم. ضغوطها بس اللي مكتوبة'],
      ['قيم من يوم قبل كده (أصفر)', st.y], ['قيم ناقصة أو سبب مش في ليستة الأفوزيت (أحمر)', st.r]];
    const revRows = [['التابة', 'البير', 'العمود', 'القيمة', 'جت منين', 'تاريخها', 'من كام يوم', 'ملاحظة']].concat(rev.map(x => [x.tab, x.n, x.col, x.fill ? { v: x.v === '' ? '' : x.v, fill: x.fill } : x.v, x.src, x.d ? { date: x.d } : '', x.d ? ageOf(x.d, day) : '', x.why]));
    sheets.unshift({ name: 'ملخص', rows: sum, widths: [36, 100] });
    sheets.push({ name: 'مراجعة', rows: revRows, widths: [16, 24, 8, 12, 22, 12, 10, 50] });
    return { sheets, stats: st, review: rev };
  }
  /* the water-flood network of the daily email (the engineer's WF dashboard): each source well (net.src: [id, design]) with
     the injectors it feeds (net.inj: [id, source id, the wells it supports]). A value not read that day is the newest one
     before it ({v, o: 1, d}); none at all: {miss: 1}. Hours and causes from the stops (a stop still open counts to the day's
     end); a well shut all day has its running values 0; an injector's water is its rate for the hours it injected, a
     source's the water of its injectors. A well that was never read and never stopped in the app (just added): its hours are
     missing too, not 24. */
  // Avocet's own last value of a well's field, with its day (null when it had none)
  function baseOf(A) {
    const av = new Map(); for (const t of (A && A.tabs) || []) for (const r of t.rows) if (r.w && !av.has(r.w)) av.set(r.w, { t, r });
    return (w, F) => { const x = av.get(w.id); if (!x || x.r.mis) return null; const c = Object.keys(x.t.roles).find(k => x.t.roles[k] === 'r:' + F), b = c && x.r.b && x.r.b[c]; return b && typeof b[0] === 'number' ? { v: b[0], d: b[1] } : null; };
  }
  // the rows of one well: src(w) of a source, inj(w, sup) of an injector (rate: as it was read, act: for its hours)
  function wfRows(o) {
    const { S, day, A } = o, { reading, hours, causeOf } = kit(o), av = new Map(); for (const t of (A && A.tabs) || []) for (const r of t.rows) if (r.w && !av.has(r.w)) av.set(r.w, { t, r });
    // (the well's row in Avocet: what a hidden well had there; for the others only a value newer than the app's)
    const base = baseOf(A);
    const val = (w, F, shut, any) => {
      if (shut && RUNNING.has(F)) return { v: 0 }; const y0 = reading(w, F, shut || any), b = base(w, F), y = y0 && b && b.d > y0.d && b.d <= day ? b : y0 || b; if (!y) return w.hid && shut ? { v: 0 } : { miss: 1 };
      return { v: y.v, o: y.d !== day && !(w.hid && shut) ? 1 : 0, d: y.d };   // (a hidden well shut in for long: its old value is not a reading somebody forgot)
    };
    function hc(w, F) {
      if (!w.hid && !F.some(f => reading(w, f) || reading(w, f, 1)) && !av.has(w.id) && !(S.dt || []).some(e => e && e.w === w.id) && !((S.hfix || {})[day] || {})[w.id]) return { h: { miss: 1 }, c: '' };
      const row = (av.get(w.id) || {}).r || { n: w.n }, hv = hours(row, w); if (!hv) return { h: { miss: 1 }, c: '' };
      const h = Math.max(0, Math.min(24, hv.h)); let c = '—';
      if (h < 24) { const k = causeOf(row, w, hv); c = k && k.c ? k.c : 'Not recorded'; }
      return { h: { v: h }, c, shut: h === 0 };
    }
    return {
      src(w) { const s = hc(w, ['WH', 'FLP', 'AMP', 'HZ']); return { w, whp: val(w, 'WH', false, s.shut), flp: val(w, 'FLP', false, s.shut), amp: val(w, 'AMP', s.shut), hz: val(w, 'HZ', s.shut), h: s.h, c: s.c }; },
      inj(x, sup) {
        const t = hc(x, ['WH', 'CSGP', 'INJ']), rate = val(x, 'INJ', t.shut), h = t.h.v;
        const act = rate.miss || h == null ? { miss: 1 } : { v: r2(rate.v * h / 24), o: rate.o, d: rate.d };
        const tg = typeof x.tg === 'number' ? x.tg : 0;
        return { w: x, whip: val(x, 'WH', false, t.shut), csg: val(x, 'CSGP', false, t.shut), rate, act, tg, pct: act.miss ? null : tg ? act.v / tg : 'N/A', h: t.h, c: t.c, sup: sup || '' };
      }
    };
  }
  function wfDash(o) {
    const net = o.net || { src: [], inj: [] }, byId = new Map(o.wells.map(w => [w.id, w])), R = wfRows(o), out = [];
    for (const [sid, design, others] of net.src) {
      const w = byId.get(sid); if (!w) continue; const inj = [];
      for (const [iid, src, sup] of net.inj) { const x = src === sid && byId.get(iid); if (x) inj.push(R.inj(x, sup)); }
      const part = inj.some(i => i.act.miss), tot = part ? null : r2(inj.reduce((a, i) => a + i.act.v, 0));
      // (several sources running together on the same injectors: one row each, more)
      out.push(Object.assign(R.src(w), { tot, design: design || 0, pct: tot == null ? null : design ? tot / design : 'N/A', part, inj, more: (others || []).map(id => byId.get(id)).filter(Boolean).map(R.src) }));
    }
    return out;
  }
  const api = { build, report, key, LISTCOL, TABAR, wfDash, wfRows, baseOf, kit, RSTAT, STOPST, RUNNING, lets, causeIn };   // (kit … RUNNING: repfill.js, the readings on the report's own file)
  if (typeof module === 'object' && module.exports) module.exports = api; else root.AV = api;
})(typeof self !== 'undefined' ? self : this);
