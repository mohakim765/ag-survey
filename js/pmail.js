/* The daily "AG Production Activity" email, in the shape the AG production engineers send it: the day's jobs on the
   wells, the intermittent wells opened and shut in, the deferred production (the day's downtime against yesterday's), the
   water-flood network (the engineer's WF dashboard), the samples. Nothing goes out empty, as "**" or as "Missing":
   a reading nobody took that day is the last one there was, in yellow (checked or not; the check page takes the day's reading for it, and that is a reading like any other); what the app does not have is asked about on the check page
   (check.ask; pmcheck.js), which the engineer opens if he wants to, and until he answers its line is left out. The one "**" of the
   email is the one written in a standing comment (the pressure taken at night, after the email is sent).
   Two looks, the engineer picks one (o.fmt): the new one (the colours of the WF dashboard, one water-flood table) and 'old', the look of the
   emails typed in Outlook (Times New Roman, blue text, red titles, a table of the source wells and a table of the injectors). The same numbers.
   In both, a source or an injector added to the app is in the water-flood tables by itself, on the network or not yet.
   The email carries the date of its production day (o.day).
   build(o) -> { subject, html, body (the html inside <body>, to paste), to, cc, notes, check: { ask, late, out } }; eml(m) -> the text of an .eml that Outlook opens as a new email;
   plain(m) -> its words without the look (for a paste that takes no tables). */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dmy = d => `${d.slice(8, 10)}-${MON[+d.slice(5, 7) - 1]}-${d.slice(0, 4)}`;
  const AR = /[؀-ۿ]/;
  const n0 = v => Math.round(v).toLocaleString('en-US'), n1 = v => (Math.round(v * 10) / 10).toLocaleString('en-US');   // n1: a reading, as it was read

  const hrsE = h => h + (h === 1 ? ' hr' : ' hrs');
  // the technician's reasons in the email's words (the engineer's Avocet reasons are English already)
  const REASON = { 'Generator صيانة': 'Generator PM', 'Generator مشكلة': 'Generator problem', Wireline: 'W/L work', Treatment: 'Chemical treatment', Workover: 'Workover', Underload: 'Underload', Overload: 'Overload', 'No RPM': 'No RPM signal', 'Flowline (مشكلة في الخط)': 'Flowline problem', 'INTERMITTENT PRODUCTION': 'Intermittent production', SI: 'S/I' };
  const WORKEN = { 'بلوف': 'Valves work', 'حفار': 'Rig work', 'شغل تاني': '' };
  const reasonText = e => { const r = REASON[e.r] || (e.r === 'Other' ? '' : e.r || ''), o = e.o && !AR.test(e.o) ? e.o : ''; return [r, o].filter(Boolean).join(', ') || '**'; };

  // a well's name in the email: the short name it is known by when the app's adds a suffix (XY-12ST: XY-12)
  const nameOf = w => (w.p && w.n.startsWith(w.p) ? w.p : w.n);
  // XY-1, XY-2, XY-7, ABC-02 -> XY-(1, 2, 7), ABC-02 (the wells of one field together, as the engineers write them)
  function names(ws) {
    const ns = ws.map(nameOf), grp = new Map(), out = [];
    for (const n of ns) { const m = n.match(/^([A-Z]+)-(\d+[A-Z0-9]*)$/i); const k = m ? m[1].toUpperCase() : null; if (k) { if (!grp.has(k)) grp.set(k, []); grp.get(k).push(m[2]); } }
    const done = new Set();
    for (const n of ns) {
      const m = n.match(/^([A-Z]+)-(\d+[A-Z0-9]*)$/i), k = m ? m[1].toUpperCase() : null;
      if (k && grp.get(k).length > 1) { if (!done.has(k)) { done.add(k); out.push(`${k}-(${grp.get(k).join(', ')})`); } }
      else out.push(n);
    }
    return out.join(', ');
  }

  // the intermittent wells' two groups, turned over every day (lib.js)
  const rotOn = (rot, day, L) => L.rotOn(rot, day);

  // the oil truck of a well's EPF every other day: mtk { on, ref: day, yes (a truck that day), bbl }
  function truckOn(mtk, day) {
    if (!mtk || !mtk.on || !mtk.ref) return null;
    const k = Math.round((Date.parse(day + 'T12:00:00Z') - Date.parse(mtk.ref + 'T12:00:00Z')) / 864e5);
    return ((k % 2) + 2) % 2 === 0 ? !!mtk.yes : !mtk.yes;
  }

  // ---------------- the deferred production: the day's downtime against yesterday's ----------------
  function deferred(o) {
    // (o.why(w, stop): the email's own words for a stop with no cause; the report, repday.js, has its own)
    const { S, L, wells, day, H, now, testOf } = o, yd = L.addDays(day, -1);
    const [s0, e0] = L.dayWindow(day, H), [y0, y1] = L.dayWindow(yd, H), T = Math.min(e0, now);
    const rt = rotOn(o.rot, day, L), inRot = new Set(rt ? rt.open.concat(rt.shut) : []), byId = new Map(wells.map(w => [w.id, w]));
    // (a stop still open counts to the day's end; the hours an approved report set win)
    const downH = (w, d, a, b) => { const fx = L.hfixOf(S, d, w.id); return typeof fx === 'number' ? 24 - fx : L.dayDownH(L.downMs(S.dt, w.id, a, b), a, b); };
    const bopd = w => { const t = testOf(w); return t ? t.bopd || 0 : null; };
    const rows = [];
    if (rt) {
      const ow = rt.open.map(id => byId.get(id)).filter(Boolean), sw = rt.shut.map(id => byId.get(id)).filter(Boolean);
      // the oil against yesterday: the group's theoretical figure (opened: +, shut in: -); without one, its wells' tests for 12 hours
      const sum = ws => { const b = ws.map(bopd); return b.some(x => x == null) ? null : b.reduce((a, x) => a + x, 0) * 12 / 24; };
      const oil = (k, ws) => o.rot.oil && typeof o.rot.oil[k] === 'number' ? o.rot.oil[k] : sum(ws);
      const so = oil(rt.ko, ow), ss = oil(rt.ks, sw);
      if (ow.length) rows.push({ n: names(ow), dt: 12, r: 'Scheduled Intermittent Production [Back to production].', diff: so == null ? null : so });
      if (sw.length) rows.push({ n: names(sw), dt: 24, r: 'Scheduled Intermittent Production. [Still Down].', diff: ss == null ? null : -ss });
    }
    const tk = truckOn(o.mtk, day), tn = o.fix && o.fix.truck && o.fix.truck.n;
    if (tk != null && tn) rows.push({ n: tn, dt: 0, r: `Received ${tk ? 'one' : 'no'} oil truck today from the well’s EPF.`, diff: typeof o.mtk.bbl === 'number' ? (tk ? o.mtk.bbl : -o.mtk.bbl) : null });
    const down = [], back = [];
    for (const w of wells) {
      if (w.hid || w.t === 'WSW' || w.t === 'WIW' || w.t === 'WTU' || inRot.has(w.id)) continue;
      // (running all day both days, or down all day both days: nothing new to tell, the table would never end; a well that
      // stopped is told the day it stopped and the day it ran again)
      const dT = downH(w, day, s0, e0), dY = downH(w, yd, y0, y1); if (!dT && !dY) continue; if (dT >= 24 && dY >= 24) continue;
      const b = bopd(w), diff = b == null ? null : b * (dY - dT) / 24;
      if (!dT) { back.push({ w, dt: 0, r: 'On production 24 hrs.', diff }); continue; }
      // the cause: the day's longest stop; still down at the day's end (or now)
      let main = null, len = -1;
      for (const e of S.dt) { if (e.w !== w.id) continue; const a = Math.max(e.s, s0), z = Math.min(e.e == null ? e0 : e.e, e0); if (z > a && z - a > len) { len = z - a; main = e; } }
      const still = S.dt.some(e => e.w === w.id && e.s < T && (e.e == null || e.e >= T));
      const more = dY && dY !== dT ? `, ${dT > dY ? 'More' : 'Less'} DT ${hrsE(Math.abs(dT - dY))}` : dY && dY === dT && dT < 24 ? `, Same DT as y'day` : '';
      const rs = main ? reasonText(main) : '**', t = (rs === '**' && o.why ? o.why(w, main) : rs) + more;
      down.push({ w, dt: dT, r: `${t ? t.replace(/^, /, '') + '. ' : ''}[${still ? 'Still Down' : 'Back to production'}]`, diff });
    }
    // the wells with the same hours and remarks in one row
    const merge = list => { const m = new Map(); for (const x of list) { const k = x.dt + '|' + x.r; if (!m.has(k)) m.set(k, { ws: [], dt: x.dt, r: x.r, diff: 0 }); const g = m.get(k); g.ws.push(x.w); g.diff = g.diff == null || x.diff == null ? null : g.diff + x.diff; } return [...m.values()].map(g => ({ n: names(g.ws), dt: g.dt, r: g.r, diff: g.diff })); };
    rows.push(...merge(down.sort((x, y) => y.dt - x.dt)), ...merge(back));
    const total = rows.some(r => r.diff == null) ? null : rows.reduce((a, r) => a + r.diff, 0);
    return { rows, total, rot: rt ? { open: names(rt.open.map(id => byId.get(id)).filter(Boolean)), shut: names(rt.shut.map(id => byId.get(id)).filter(Boolean)) } : null };
  }

  // ---------------- the day's jobs on the wells (the engineer's plan): the email's opening part ----------------
  function jobs(o) {
    const { S, wells, day } = o, byId = new Map(wells.map(w => [w.id, w])), out = [], gpm = [];
    for (const k of Object.keys(S.plan || {}).filter(k => k.startsWith(day + '|')).sort()) {
      const p = S.plan[k] || {};
      for (const m of p.maint || []) {
        const ws = (m.w || []).map(id => byId.get(id)).filter(Boolean); if (!ws.length) continue;
        if (m.k === 'stop' || m.k === 'sync') { gpm.push(...ws); continue; }
        out.push({ h: names(ws), b: [m.n && !AR.test(m.n) ? m.n : 'Maintenance' + (m.n ? ': **' : '')], q: m.n && AR.test(m.n) ? { id: m.id || ws[0].id, ar: m.n, g: 'Maintenance.' } : null });
      }
      for (const x of p.work || []) {
        const w = byId.get(x.w); if (!w) continue;
        const kind = WORKEN[x.k] != null ? WORKEN[x.k] : x.k, note = x.n ? (AR.test(x.n) ? '**' : x.n) : '';
        const t = note || (kind ? kind + '.' : '**');
        out.push({ h: nameOf(w) + (kind ? ` (${kind})` : ''), b: [t], q: t === '**' ? { id: x.id || x.w, ar: x.n || '', g: kind ? kind + '.' : 'Well work.' } : null });   // (q: a note in Arabic, or none: the check page asks for its words; g: what is said without them)
      }
    }
    out.gpm = gpm;
    return out;
  }

  /* the sources and the injectors of the app that are not on the network yet (a well just added): they go in the tables all the same, and the engineer
     is told. The hidden ones are out (shut in for long), and a second copy of a unit that is on the network already (the same name). */
  function loose(o) {
    const net = o.net || { src: [], inj: [] }, byId = new Map(o.wells.map(w => [w.id, w]));
    const src = new Set(net.srcIds || net.src.flatMap(r => [r[0]].concat(r[2] || []))), inj = new Set(net.inj.map(r => r[0]));
    const names = new Set([...src, ...inj].map(id => (byId.get(id) || {}).n));
    const free = (ts, on) => o.wells.filter(w => ts.includes(w.t) && !w.hid && !on.has(w.id) && !names.has(w.n)).sort((a, b) => o.L.natural(a.n, b.n));
    return { src: free(['WSW', 'WTU'], src), inj: free(['WIW'], inj) };
  }
  // the wells an injector supports: the network's, else what the engineer wrote for it
  const supOf = (o, id) => { const r = ((o.net || {}).inj || []).find(x => x[0] === id), s = (((o.S.cfg || {}).wfx || {}).s || {})[id]; return (r ? r[2] : s) || ''; };

  // a standing comment's values: {p:POINT:LINE} the day's reading of a pressure point, {d:POINT:LINE} its change against
  // yesterday's (" (+7)"), {t:POINT} the time it was read (its first reading of the day: a number corrected later keeps it), {truck} one / no (the EPF's oil truck that day)
  function fill(t, o) {
    const D = (o.S.days || {})[o.day] || {}, P = D.p || {}, Y = ((o.S.days || {})[o.L.addDays(o.day, -1)] || {}).p || {};
    const pv = (Q, id, hd) => { const x = Q[id], v = x && x.h ? String(x.h[hd] ?? '').trim() : ''; return /^-?\d+(\.\d+)?$/.test(v) ? +v : null; };
    const tk = truckOn(o.mtk, o.day);
    return String(t).replace(/\{d:([^:}]+):([^}]+)\}/g, (m, id, hd) => { const a = pv(P, id, hd), b = pv(Y, id, hd); if (a == null || b == null || a === b) return ''; const x = Math.round((a - b) * 10) / 10; return ` (${x > 0 ? '+' : ''}${x})`; })
      .replace(/\{truck\}/g, tk == null ? '**' : tk ? 'one' : 'no').replace(/\{p:([^:}]+):([^}]+)\}/g, (m, id, hd) => { const x = P[id], v = x && x.h ? x.h[hd] : null; return v != null && v !== '' ? String(v) : '**'; })
      .replace(/\{t:([^}]+)\}/g, (m, id) => { const x = P[id]; if (!x || !x.t || !x.h || !Object.keys(x.h).length) return '09:00 AM'; const d = new Date(x.rt || x.t), h = d.getHours(), mi = d.getMinutes(); return `${String(h % 12 || 12).padStart(2, '0')}:${String(mi).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; });
  }

  // ---------------- what the day does not have: asked about, never sent empty ----------------
  const NONE = '-';   // the answer «nothing today»: its line is not in the email, and it is not asked again
  const keyOf = k => String(k).replace(/[^\w~-]+/g, '_');
  // the engineer's answer to an item (S.cfg.mla, repo_config.js setMla): the day's; keep: else the newest before it (a number stays until there is a reading)
  function ansOf(o, k, keep) {
    const a = (((o.S.cfg || {}).mla || {})[keyOf(k)] || {}).a || {}, l = Object.keys(a).filter(d => d < o.day && a[d] !== NONE).sort().pop(), has = a[o.day] !== undefined;
    return { v: has ? a[o.day] : keep && l ? a[l] : undefined, d: has ? o.day : l, last: l ? { v: a[l], d: l } : null };
  }
  /* The check of one email: ask, what the engineer can answer ({ k: the answer's key, t: its kind, n: the well, v: the answer, last: { v, d } what was there last });
     late, the values from an earlier day, the ones in yellow; out, the wells left out: nobody ever read them. The words are the check page's (pmcheck.js).
     A reading there (fld: its field, w: the well; pt: [the point, its line]) is written as the day's own, so Avocet and the report have it too. */
  function checker(o) {
    const { S, L, day } = o, K = { ask: [], late: [], out: [] }, put = x => { if (!K.ask.some(y => y.k === x.k)) K.ask.push(x); };
    const isLate = (x, h) => !!x && !x.miss && !!x.o && !(o.fmt === 'old' && h && h.v === 0 && x.v === 0);   // (the old look: a well down all day whose last reading is 0: nothing to read there)
    const late = (n, l, v, d, at) => K.late.push(Object.assign({ n, l, v, d }, at));
    // the field of a well's reading a cell is: a well down all day has its shut-in pressure
    const fldOf = (w, f, h) => f === 'WH' ? (h && h.v === 0 && w.t !== 'WTU' ? 'SIP' : w.t === 'WIW' ? 'WHIP' : w.t === 'WTU' ? 'PRS' : 'WHP') : f;
    const text = (k, x, last) => { const a = ansOf(o, k), l = [a.last, last].filter(Boolean).sort((p, q) => p.d < q.d ? 1 : -1)[0] || null; put(Object.assign({ k: keyOf(k), v: a.v, last: l }, x)); return a.v && a.v !== NONE ? String(a.v) : ''; };
    const num = (k, keep) => { const a = ansOf(o, k, keep); return a.v !== undefined && a.v !== '' && isFinite(+a.v) ? { v: +a.v, o: a.d < day ? 1 : 0, d: a.d } : null; };
    // the cause of a stop the app has none for (or only in Arabic): picked on the check page, it is written on the stop itself; hours with no stop at all: a text
    const why = (w, e) => {
      const [s0, e0] = L.dayWindow(day, o.H); let len = -1;
      if (!e) for (const x of S.dt || []) { if (x.w !== w.id) continue; const a = Math.max(x.s, s0), z = Math.min(x.e == null ? e0 : x.e, e0); if (z > a && z - a > len) { len = z - a; e = x; } }
      if (e) { put({ k: 'st~' + e.id, t: 'stop', n: w.n, w: w.id, e: e.id, ar: e.o || (AR.test(e.r || '') ? e.r : '') }); return ''; }
      const f = L.hfixRec(S, day, w.id); if (f && f.c && !AR.test(f.c)) return String(f.c);
      return text('cs~' + w.id, { t: 'cause', n: w.n });
    };
    // what nobody ever read of a well of the water flood is asked for. fs: [[field, label, the cell]], the hours last -> the hours: the app has none for such a well
    // (they come from its stops), so they are an answer of this email alone, and the day's wins over the app's 24
    const read = (w, fs) => {
      const k = `rd~${w.id}~H`, a = ansOf(o, k, true), x = fs[fs.length - 1][2], h = (x.miss || a.d === day) && num(k, true) || x;
      const need = fs.filter(f => f[2].miss || (f[0] === 'H' && h !== x)); if (need.length) put({ k: 'rd~' + w.id, t: 'read', n: w.n, w: w.id, f: need.map(f => f[0] === 'H' ? { k: keyOf(k), l: f[1], v: a.v } : { k: `rd~${w.id}~${f[0]}`, l: f[1], fld: fldOf(w, f[0], h) }) });
      return h;
    };
    const cz = (w, c) => c === 'Not recorded' || /^other\b/i.test(c || '') ? why(w) || '—' : c;   // (OTHER-COMMENT: Avocet's word for a cause nobody picked)
    const src = s => {
      const h = read(s.w, (s.w.t === 'WTU' ? [] : [['WH', 'WHP', s.whp], ['FLP', 'FLP', s.flp], ['AMP', 'Amps', s.amp], ['HZ', 'Hz', s.hz]]).concat([['H', 'hrs', s.h]])), z = x => x.miss && h.v === 0 ? { v: 0 } : x;
      return Object.assign({}, s, { amp: z(s.amp), hz: z(s.hz), h, c: cz(s.w, s.c) });
    };
    const inj = x => {
      const { rate, whip, csg } = x, h = read(x.w, [['INJ', 'bbl', rate], ['WH', 'WHIP', whip], ['CSGP', 'CSG', csg], ['H', 'hrs', x.h]]);
      const act = h.v === 0 ? { v: 0, o: rate.o, d: rate.d } : rate.miss || h.miss ? { miss: 1 } : { v: Math.round(rate.v * h.v / 24 * 100) / 100, o: rate.o, d: rate.d };
      if (!x.sup && !x.w.hid) put({ k: 'sup~' + x.w.id, t: 'sup', n: x.w.n, w: x.w.id });
      return Object.assign({}, x, { h, act, pct: act.miss ? null : x.tg ? act.v / x.tg : 'N/A', c: cz(x.w, x.c) });
    };
    // nobody ever read any of it: its row waits for the first number
    const bare = (w, xs) => { if (!xs.every(x => x.miss)) return false; if (!K.out.includes(w.n)) K.out.push(w.n); return true; };
    const old = (w, h, xs) => { for (const [f, l, x] of xs) if (isLate(x, h)) late(w.n, l, x.v, x.d, { w: w.id, fld: fldOf(w, f, h) }); };
    return { K, isLate, late, text, num, why, put, src, inj, bare, old };
  }

  // ---------------- the HTML (inline styles: Outlook keeps those) ----------------
  const F = 'font-family:Calibri,Arial,sans-serif;';
  const HL = 'background:#FFF2CC;color:#77510B;font-weight:bold;';   // what the engineer still has to fill (the palette's soft amber)
  const hl = s => `<span style="${HL}">${esc(s)}</span>`;
  const OLDV = v => `\u0001${v}\u0002`, inOld = p => p[0] === '\u0001' ? p.slice(1, -1) : '';   // a value from an earlier day inside a comment: in yellow, like the cells
  const txt = s => String(s).split(/(\*\*+|\u0001[^\u0002]*\u0002)/).map(p => /^\*\*+$/.test(p) ? hl(p) : inOld(p) ? hl(inOld(p)) : esc(p)).join('');
  const title = s => `<p style="margin:20px 0 8px;padding-bottom:3px;${F}font-size:14pt;font-weight:bold;color:#294B5C;border-bottom:2px solid #CFDAE2">${esc(s)}</p>`;
  // (the comments and the tables in the colours of the engineer's WF dashboard)
  const head = s => `<p style="margin:12px 0 3px;${F}font-size:11.5pt;font-weight:bold;color:#2F566A">${txt(s)}</p>`;
  const bullets = list => `<ul style="margin:0 0 0 24px;padding:0;color:#6B8493">${list.map(b => `<li style="${F}font-size:11pt;color:#243746;margin:1px 0">${txt(b)}</li>`).join('')}</ul>`;
  const line = s => `<p style="margin:0;${F}font-size:11pt;color:#243746">${s}</p>`;

  // the total says which wells it is without (no test yet: their oil is not known)
  const totalOf = D => 'Total Oil Diff.' + (D.lost && D.lost.length ? ` (without ${D.lost.join(', ')})` : '');
  function deferredHtml(D) {
    const th = (s, al) => `<th style="${F}font-size:10pt;font-weight:bold;color:#FFFFFF;background:${C.h1};border:1px solid ${C.group};padding:5px 8px;text-align:${al || 'center'}">${s}</th>`;
    const td = (s, o) => `<td${o.cs ? ` colspan="${o.cs}"` : ''} style="${F}font-size:10pt;color:${o.fg || C.ink};background:${o.bg || '#FFFFFF'};${o.b ? 'font-weight:bold;' : ''}border:1px solid ${C.rule};padding:4px 8px;text-align:${o.al || 'center'};vertical-align:middle">${s}</td>`;
    // the hours down in bold; the oil against yesterday: more in green, less in red, none in grey (the text only: calm)
    const dt = (v, bg) => td(String(v), v > 0 ? { bg, b: 1 } : { bg, fg: C.na[1] });
    const diff = (v, o) => { if (v == null) return td('—', Object.assign({}, o, { fg: C.na[1] })); const r = Math.round(v); return r > 0 ? td('+' + n0(r), Object.assign({}, o, { fg: C.good[1], b: 1 })) : r < 0 ? td(n0(r), Object.assign({}, o, { fg: C.zero[1], b: 1 })) : td('0', Object.assign({}, o, { fg: C.na[1] })); };
    let h = `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;min-width:680px"><tr>${th('Well')}${th('DT<br>Hrs.')}${th('Remarks', 'left')}${th('Oil<br>Diff.')}</tr>`;
    D.rows.forEach((r, i) => { const bg = i % 2 ? C.alt : '#FFFFFF'; h += `<tr>${td(txt(r.n), { bg, fg: C.name, b: 1 })}${dt(r.dt, bg)}${td(txt(r.r), { bg, al: 'left' })}${diff(r.diff, { bg })}</tr>`; });
    h += `<tr>${td(esc(totalOf(D)), { cs: 3, bg: C.soft, b: 1, al: 'right' })}${diff(D.total, { bg: C.soft, b: 1 })}</tr></table>`;
    return h;
  }

  // the WF dashboard: the colours of the engineer's sheet
  const C = { ink: '#243746', name: '#2F566A', rule: '#CFDAE2', group: '#6B8493', h1: '#365B6D', h2: '#426D7E', soft: '#EAF2F7', alt: '#F5F8FA',
    good: ['#BFDCC8', '#21553A'], part: ['#FFE1A3', '#77510B'], zero: ['#EDC2BF', '#863F3A'], na: ['#DCE2E6', '#5F6C75'], hrs: [null, '#9C6500'], old: ['#FFF2CC', '#77510B'] };
  const NEAR = 0.9;   // from here an injector is on its target (green)
  function wfHtml(rows, day, Q) {
    const th = (s, bg) => `<th style="${F}font-size:10pt;font-weight:bold;color:#FFFFFF;background:${bg};border:1px solid ${C.group};padding:4px 6px;text-align:center">${s}</th>`;
    const cell = (s, o) => `<td${o.rs ? ` rowspan="${o.rs}"` : ''}${o.cs ? ` colspan="${o.cs}"` : ''} style="${F}font-size:10pt;color:${o.fg || C.ink};background:${o.bg || o.row || '#FFFFFF'};${o.b ? 'font-weight:bold;' : ''}border:1px solid ${C.rule};${o.top ? `border-top:2px solid ${C.group};` : ''}padding:3px 6px;text-align:${o.al || 'center'};vertical-align:middle">${s}</td>`;
    // a reading: the day's; the newest before it in yellow; never read: a dash
    const no = o => cell('—', Object.assign({}, o, { fg: C.na[1] })), rd = (x, o) => x.miss ? no(o) : cell(n1(x.v), x.o ? Object.assign({}, o, { bg: C.old[0], fg: C.old[1] }) : o);
    const pc = (p, o) => p == null ? no(o) : p === 'N/A' ? cell('N/A', Object.assign({}, o, { bg: C.na[0], fg: C.na[1] }))
      : cell((p * 100).toFixed(1) + '%', Object.assign({}, o, { b: 1 }, Math.round(p * 1000) / 1000 >= NEAR ? { bg: C.good[0], fg: C.good[1] } : p > 0 ? { bg: C.part[0], fg: C.part[1] } : { bg: C.zero[0], fg: C.zero[1] }));
    const hr = (x, o) => x.miss ? no(o) : cell(String(x.v), x.v !== 24 ? Object.assign({}, o, { bg: C.hrs[0] || o.bg, fg: C.hrs[1], b: 1 }) : o);
    const cz = (c, o) => cell(esc(c || '—'), Object.assign({}, o, { al: c && c !== '—' ? 'left' : 'center' }));
    let h = `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse">
      <tr><td colspan="17" style="${F}font-size:13pt;font-weight:bold;color:#FFFFFF;background:#294B5C;padding:6px 8px">WATERFLOOD | DAILY ACTIVITY · ${esc(dmy(day))}</td></tr><tr>`;
    // (the source wells' design capacity and the percent of it: not exact, left out)
    for (const s of ['Source well', 'WHP<br>psi', 'FLP<br>psi', 'Amps<br>A', 'Freq.<br>Hz', 'Inj. total<br>bbl', 'Online<br>hrs/day', 'Downtime cause']) h += th(s, C.h1);
    for (const s of ['Injector well', 'WHIP<br>psi', 'CSG<br>psi', 'Actual<br>bbl', 'Target<br>bbl', 'Achieved<br>%', 'Support for wells', 'Online<br>hrs/day', 'Downtime cause']) h += th(s, C.h2);
    h += '</tr>';
    rows.forEach((s, gi) => {
      // sources running together on the same injectors: a row each, the injectors opposite them, the water total once
      const srcs = [s].concat(s.more || []), k = srcs.length, bg = gi % 2 ? C.alt : '#FFFFFF', n = Math.max(k, s.inj.length);
      for (let i = 0; i < n; i++) {
        const x = s.inj[i], top = i === 0, o = { bg, top };
        h += '<tr>';
        if (!s.w) { if (top) h += cell('—', { bg, top, rs: n, cs: 8 }); }   // (injectors that are on no source yet)
        else if (i < k) {
          const q = srcs[i], so = { bg, top, rs: i === k - 1 ? n - i : 1 }, src = c => cell(esc(q.w.n), c) + rd(q.whp, so) + rd(q.flp, so) + rd(q.amp, so) + rd(q.hz, so);
          h += src(Object.assign({}, so, { fg: C.name, b: 1 }));
          if (top) { const to = { bg, top, rs: n }; h += s.tot == null ? cell('—', to) : cell(n0(s.tot), Object.assign({}, to, { bg: C.soft, b: 1 })); }
          h += hr(q.h, so) + cz(q.c, Object.assign({}, so, { bg: C.soft }));
        }
        if (x) h += cell(esc(x.w.n), Object.assign({}, o, { fg: C.name, b: 1 })) + rd(x.whip, o) + rd(x.csg, o) + (x.act.miss ? no(o) : cell(n0(x.act.v), Object.assign({}, o, x.act.o ? { bg: C.old[0], fg: C.old[1], b: 1 } : { bg: C.soft, b: 1 })))
          + cell(n0(x.tg), o) + pc(x.pct, o) + (x.sup ? cell(esc(x.sup), Object.assign({}, o, { fg: C.name, b: 1, al: 'left' })) : no(o)) + hr(x.h, o) + cz(x.c, Object.assign({}, o, { bg: C.soft }));
        else h += cell('—', Object.assign({}, o, { cs: 9 }));   // (a source with no injector opposite it)
        h += '</tr>';
      }
    });
    h += '</table>';
    for (const s of rows) {
      const src = s.w ? [s].concat(s.more || []) : [];
      for (const q of src) Q.old(q.w, q.h, [['WH', 'WHP', q.whp], ['FLP', 'FLP', q.flp], ['AMP', 'Amps', q.amp], ['HZ', 'Hz', q.hz]]); for (const x of s.inj) Q.old(x.w, x.h, [['INJ', 'bbl', x.rate], ['WH', 'WHIP', x.whip], ['CSGP', 'CSG', x.csg]]);
    }
    return h;
  }

  // ---------------- the old look: what the engineers typed in Outlook ----------------
  const OF = "font-family:'Times New Roman',serif;", OB = 'color:blue;', OY = 'background:yellow;';
  const O = { head: '#5B9BD5', def: '#D9E2F3', name: '#E7E6E6', tg: '#BFBFBF' };
  const ohl = s => `<span style="${OY}">${esc(s)}</span>`;
  const otxt = s => String(s).split(/(\*\*+(?: psi at night\.)?|\u0001[^\u0002]*\u0002)/).map(p => /^\*\*/.test(p) ? ohl(p) : inOld(p) ? ohl(inOld(p)) : esc(p)).join('');
  const ohead = s => `<p style="margin:14pt 0 2pt;${OF}font-size:18pt"><b><u>${otxt(s)}</u></b></p>`;
  const obul = list => `<ul type="disc" style="margin-top:0;margin-bottom:0">${list.map(b => `<li style="${OF}font-size:14pt;${OB}">${otxt(b)}</li>`).join('')}</ul>`;
  const otitle = s => `<p style="margin:20pt 0 6pt;${OF}font-size:22pt;color:#C00000"><b><u>${esc(s)}</u></b></p>`;
  const oline = s => `<p style="margin:0;${OF}font-size:14pt;${OB}">${s}</p>`;
  // cols: [[title, width px]], rows: [[{ s: html, bg, cs, al }]]
  function otable(cols, rows, bold) {
    const st = (bg, al) => `${bg ? `background:${bg};` : ''}border:1px solid black;padding:2px 7px;text-align:${al || 'center'};${OF}font-size:14pt;`;
    return `<table border="0" cellspacing="0" cellpadding="0" style="border-collapse:collapse"><tr style="height:36px">${cols.map(([t, w]) => `<td width="${w}" style="width:${w}px;${st(O.head)}color:white">${bold ? '<b>' : ''}${t}${bold ? '</b>' : ''}</td>`).join('')}</tr>`
      + rows.map(r => `<tr style="height:25px">${r.map(c => `<td${c.cs ? ` colspan="${c.cs}"` : ''} style="${st(c.bg, c.al)}${OB}">${c.s}</td>`).join('')}</tr>`).join('') + '</table>';
  }
  function deferredOld(D) {
    const c = (s, x) => Object.assign({ s, bg: O.def }, x), oil = v => v == null ? '—' : String(Math.round(v) || 0);
    return otable([['Well', 463], ['DT<br>Hrs.', 73], ['Remarks', 819], ['Oil<br>Diff.', 60]],
      D.rows.map(r => [c(otxt(r.n)), c(String(r.dt)), c(otxt(r.r)), c(oil(r.diff))]).concat([[c(esc(totalOf(D)), { cs: 3 }), c(oil(D.total))]]), true);
  }
  /* the wells of an old table: the engineers' own list in its order (the reference email's: o.ref; its long shut-in wells too), then every other well of
     the type the technicians see, each after the wells of its field: a well added to the app takes its place by itself. */
  function oldWells(o, t) {
    const byId = new Map(o.wells.map(w => [w.id, w])), nat = o.L.natural, fld = w => w.n.split(/[-\s]/)[0].toUpperCase();
    const out = Object.keys((o.ref && o.ref.r) || {}).map(id => byId.get(id)).filter(w => w && w.t === t);
    for (const w of o.wells.filter(x => x.t === t && !x.hid && !out.includes(x)).sort((a, b) => nat(a.n, b.n))) {
      const near = out.filter(x => fld(x) === fld(w)), before = near.filter(x => nat(x.n, w.n) < 0);
      out.splice(before.length ? out.indexOf(before[before.length - 1]) + 1 : near.length ? out.indexOf(near[0]) : out.length, 0, w);
    }
    return out;
  }
  function wfOld(o, Q) {
    const R = o.AV.wfRows(o), num = v => String(Math.round(v * 10) / 10), today = ((o.S.days || {})[o.day] || {}).r || {};
    // a hidden well nobody read that day is shut in for long: zeros, as the engineers write it
    const Z = { v: 0 }, off = w => w.hid && !today[w.id];
    // a reading: the day's; the newest before it in yellow (a well down all day whose last reading is 0 stays 0: nothing to read there); never read: a dash. A well nobody ever read is not in the table yet
    const row = (h, xs) => xs.map(x => x.miss ? '—' : Q.isLate(x, h) ? ohl(num(x.v)) : num(x.v)), hrs = h => h.miss ? '—' : num(h.v), why = c => !c || c === '—' ? '' : esc(c);
    const src = oldWells(o, 'WSW').map(w => {
      const s = off(w) ? { whp: Z, flp: Z, amp: Z, hz: Z, h: Z } : Q.src(R.src(w)), xs = [s.whp, s.flp, s.amp, s.hz]; if (Q.bare(w, xs.concat(s.h))) return null;
      const [p, f, a, z] = row(s.h, xs); Q.old(w, s.h, [['WH', 'WHP', s.whp], ['FLP', 'FLP', s.flp], ['AMP', 'Amps', s.amp], ['HZ', 'Hz', s.hz]]);
      return [{ s: esc(w.n), bg: O.name }, { s: p }, { s: f }, { s: a }, { s: z }, { s: hrs(s.h), bg: O.name }, { s: why(s.c), bg: O.name }];
    }).filter(Boolean);
    const inj = oldWells(o, 'WIW').map(w => {
      const sup = supOf(o, w.id), x = off(w) ? { rate: Z, whip: Z, csg: Z, h: Z, tg: w.tg || 0 } : Q.inj(R.inj(w, sup)), xs = [x.rate, x.whip, x.csg]; if (Q.bare(w, xs.concat(x.h))) return null;
      const [r, p, c] = row(x.h, xs); Q.old(w, x.h, [['INJ', 'bbl', x.rate], ['WH', 'WHIP', x.whip], ['CSGP', 'CSG', x.csg]]);
      return [{ s: esc(w.n), bg: O.name }, { s: hrs(x.h) }, { s: r }, { s: num(x.tg), bg: O.tg }, { s: p }, { s: c }, { s: esc(sup) || (w.hid ? '' : '—') }, { s: why(x.c) }];
    }).filter(Boolean);
    let h = otable([['Water Source Well', 199], ['WHFP', 150], ['FLP', 113], ['Amps', 113], ['HZ', 94], ['Online hrs.', 119], ['Comments', 468]], src)
      + `<p style="margin:0;${OF}font-size:14pt">&nbsp;</p>`
      + otable([['Injector Well', 162], ['Online HRS.', 114], ['BWI/d', 136], ['Target rate', 102], ['WHIP', 92], ['CSG', 72], ['Support for wells', 252], ['Comments', 324]], inj);
    return { html: h, n: src.length + inj.length };
  }
  // the water treatment units have their own comment in the old emails, not a row
  function wtuOld(o, Q) {
    const R = o.AV.wfRows(o), on = new Set((o.net || {}).srcIds || []), by = new Map();
    for (const w of o.wells) if (w.t === 'WTU' && !w.hid && (!by.has(w.n) || on.has(w.id))) by.set(w.n, w);
    return [...by.values()].map(w => { const s = Q.src(R.src(w)), c = !s.c || s.c === '—' ? '' : ': ' + s.c; return s.h.miss ? null : { h: w.n, b: [s.h.v === 0 ? `The unit is down${c}.` : `Online ${hrsE(s.h.v)}${c}.`] }; }).filter(Boolean);
  }

  // the last day before this one that has something: f(day) -> its text; days: the ones to look at
  const lastDay = (o, days, f) => { for (const d of [...new Set(days)].filter(d => d < o.day).sort().reverse()) { const v = f(d); if (v) return { v, d }; } return null; };
  // a standing comment's lines: with the last pressure there was (its change against the day before it is left out, it is not today's); a pressure nobody ever read, a truck that is off: no line
  function standing(f, o, Q) {
    return (f.b || []).map(b => {
      const p = b.match(/\{p:([^:}]+):([^}]+)\}/); if (/\{truck\}/.test(b) && truckOn(o.mtk, o.day) == null) return ''; if (!p) return fill(b, o);
      const at = d => { const x = (((o.S.days || {})[d] || {}).p || {})[p[1]], v = x && x.h ? x.h[p[2]] : null; return v == null ? '' : String(v).trim(); };
      if (at(o.day)) return fill(b, o);
      const l = lastDay(o, Object.keys(o.S.days || {}), at), t = b.replace(/\{d:[^}]+\}/g, '').replace(/\{truck\}/g, () => fill('{truck}', o));
      if (l) { Q.late(p[2], 'psi', l.v, l.d, { pt: [p[1], p[2]] }); return fill(t.replace(p[0], OLDV(l.v)), Object.assign({}, o, { day: l.d })); }
      Q.put({ k: keyOf(`pt~${p[1]}~${p[2]}`), t: 'point', n: p[2], pt: [p[1], p[2]] }); return '';
    }).filter(Boolean);
  }
  // the lines the engineer wrote for the day's jobs: «WELL: what was done»
  const jobLines = t => { const out = []; for (const l of String(t).split('\n').map(x => x.trim()).filter(Boolean)) { const m = l.match(/^([^:]{1,60}):\s*(.+)$/), h = m ? m[1].trim() : '', b = m ? m[2] : l; const g = out.find(x => x.h === h) || (!h && out[out.length - 1]); if (g) g.b.push(b); else if (h) out.push({ h, b: [b] }); } return out; };

  const open = x => x.t === 'read' ? x.f.some(f => f.v === undefined) : x.v === undefined;

  function build(o0) {
    const { S, L, day } = o0, old = o0.fmt === 'old', Q = checker(o0), K = Q.K, o = Object.assign({}, o0, { why: Q.why,
      testOf: w => { const t = o0.testOf(w); if (t) return t; const k = 'bo~' + w.id, v = Q.num(k, true); Q.put({ k: keyOf(k), t: 'test', n: w.n, v: ansOf(o0, k, true).v }); return v ? { bopd: v.v } : null; } });
    const J = jobs(o), planDays = Object.keys(S.plan || {}).map(k => k.split('|')[0]);
    // the day's jobs: the plan's; none: the engineer's own lines
    for (const j of J) if (j.q) { const v = Q.text('ar~' + j.q.id, { t: 'words', n: j.h, ar: j.q.ar }); j.b = [v || j.q.g]; }
    const own = J.length ? [] : jobLines(Q.text('job', { t: 'jobs' }, lastDay(o, planDays, d => jobs(Object.assign({}, o, { day: d })).filter(j => !j.b[0].includes('**')).map(j => `${j.h}: ${j.b[0]}`).join('\n'))));
    const gpm = J.gpm.length ? names([...new Set(J.gpm)]) : Q.text('gpm', { t: 'gpm' }, lastDay(o, planDays, d => names([...new Set(jobs(Object.assign({}, o, { day: d })).gpm)])));
    const D = deferred(o), X = loose(o), known = D.rows.filter(r => r.diff != null);
    if (known.length < D.rows.length) { D.lost = D.rows.filter(r => r.diff == null).map(r => r.n); D.total = known.length ? known.reduce((a, r) => a + r.diff, 0) : null; }
    const byId = new Map(o.wells.map(w => [w.id, w])), sn = (k, d) => [...new Set((S.samples || []).filter(s => s.day === d && s.kind === k).map(s => { const w = byId.get(s.w); return w ? nameOf(w) : s.pt; }).filter(Boolean))].join(', ');
    const hd = old ? ohead : head, bl = old ? obul : bullets, tt = old ? otitle : title, ln = old ? oline : line;
    let h = `<div style="${old ? OF + 'font-size:14pt' : F + 'font-size:11pt'};color:#000">`;
    for (const j of J.concat(own)) h += hd(j.h) + bl(j.b);
    // the standing comments of every email: Generator PM (the day's generator maintenance), then the engineer's fixed ones
    if (gpm) h += hd('Generator PM') + bl([gpm]);
    if (old) for (const f of wtuOld(o, Q)) h += hd(f.h) + bl(f.b);
    for (const f of (o.pmail && o.pmail.fixed) || []) { const b = standing(f, o, Q); if (b.length) h += hd(f.h) + bl(b); }
    if (D.rot) h += hd('Intermittent Flow Wells') + bl([D.rot.open && `Open the following wells ${D.rot.open}.`, D.rot.shut && `SI the following wells ${D.rot.shut}.`].filter(Boolean));
    h += tt('Deferred Production:') + (old ? deferredOld(D) : deferredHtml(D));
    let wf;
    if (old) wf = wfOld(o, Q);
    else {
      // each group with the engineer's numbers in it; its water is the sum of the injectors that have one
      const R = o.AV.wfRows(o), injs = l => l.map(Q.inj).filter(x => !Q.bare(x.w, [x.rate, x.whip, x.csg, x.h])), src = s => Q.src(s), all = s => [s.whp, s.flp, s.amp, s.hz, s.h];
      const W = o.AV.wfDash(o).map(s => { const inj = injs(s.inj), got = inj.filter(x => !x.act.miss); return Object.assign(src(s), { inj, more: (s.more || []).map(src), tot: got.length ? got.reduce((a, x) => a + x.act.v, 0) : null }); })
        .filter(s => s.inj.length || s.more.length || !Q.bare(s.w, all(s)))
        .concat(X.src.map(w => Object.assign(src(R.src(w)), { inj: [] })).filter(s => !Q.bare(s.w, all(s))));
      const free = injs(X.inj.map(w => R.inj(w, supOf(o, w.id)))); if (free.length) W.push({ w: null, inj: free });
      wf = { html: wfHtml(W, day, Q), n: W.length };
    }
    h += tt('Water Flood System:') + wf.html;
    const sdays = (S.samples || []).map(s => s.day), smp = k => sn(k, day) || Q.text('s~' + k, { t: 'sample', n: k }, lastDay(o, sdays, d => sn(k, d))), oil = smp('O'), water = sn('W', day), diesel = smp('D');
    if (oil || water || diesel) h += tt('Samples:');
    if (oil) h += ln(`Collected oil samples from wells: ( ${esc(oil)} )`);
    if (water) h += ln(`Collected water samples from wells: ( ${esc(water)} )`);
    if (diesel) h += ln(`Collected diesel samples from wells: ( ${esc(diesel)} )`);
    h += tt('Daily Production Survey:') + ln('See the daily production survey report.');
    h += (old ? `<p style="margin:18pt 0 0;${OF}font-size:16pt"><b><u>Production Eng. Dept.</u></b><br><b><u>Eastern Area - AG Field.</u></b></p>` : `<p style="margin:18px 0 0;${F}font-size:11.5pt;font-weight:bold;color:#294B5C">Production Eng. Dept.<br>Eastern Area - AG Field.</p>`) + '</div>';
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>AG Production Activity ${dmy(day)}</title></head><body style="margin:8px">${h}</body></html>`;
    const pm = o.pmail || { to: [], cc: [] };
    return { subject: `AG Production Activity ${dmy(day)}`, html, body: h, to: pm.to || [], cc: pm.cc || [],
      // open: the questions with no answer yet; old: the wells and points that go with an earlier day's value
      notes: { fmt: old ? 'old' : 'new', jobs: J.length, rows: D.rows.length, rot: !!D.rot, wf: wf.n, open: K.ask.filter(open).length, old: new Set(K.late.map(x => x.n)).size, total: D.total, loose: X.src.concat(X.inj).map(w => w.n) }, check: K };
  }

  // the words of the email without its look: a line a paragraph or a table's row, a tab between the cells
  const plain = m => m.body.replace(/<br\s*\/?>(?=[^<]*<\/t[dh]>)/g, ' ').replace(/<li[^>]*>/g, '- ').replace(/<\/t[dh]>/g, '\t').replace(/<\/(p|li|tr|table)>|<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  // an .eml Outlook opens as a new email ready to send (X-Unsent): the subject, the recipients, the HTML in base64
  function eml(m) {
    const b64 = s => { const u = unescape(encodeURIComponent(s)); return (typeof btoa === 'function' ? btoa(u) : Buffer.from(u, 'binary').toString('base64')).replace(/.{76}/g, '$&\r\n'); };
    const word = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s).replace(/\r\n/g, '')}?=`;
    const addr = l => l.map(([n, a]) => `"${word(String(n).replace(/"/g, "'"))}" <${a}>`).join(',\r\n ');
    const hd = ['X-Unsent: 1', `Subject: ${word(m.subject)}`];
    if (m.to.length) hd.push('To: ' + addr(m.to));
    if (m.cc.length) hd.push('Cc: ' + addr(m.cc));
    hd.push('MIME-Version: 1.0', 'Content-Type: text/html; charset="utf-8"', 'Content-Transfer-Encoding: base64');
    return hd.join('\r\n') + '\r\n\r\n' + b64(m.html) + '\r\n';
  }

  const api = { build, eml, plain, loose, deferred, jobs, fill, names, nameOf, reasonText, rotOn, truckOn, dmy, ansOf, jobLines, open, NONE };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.PMAIL = api;
})(typeof self !== 'undefined' ? self : this);
