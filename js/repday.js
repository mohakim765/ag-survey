/* The production report of the day, ready before the engineer opens it: its three tabs of readings and its first page (the deferred production and the operations' comments), in the report's
   own look, built on the last report that was uploaded, with COPY buttons and one that writes it all in the open report (copymacro.js).
   The rule: the report never comes out with less than yesterday's. What was entered today stands as the report has it; what was not is the last there is, in orange.
     base(sheets, look)  what is kept of an uploaded report (the values of the tabs' rows, the first page's words), small enough for its record
     make(o)             the day: the app's readings on the base (repfill.js decides every cell), and the first page's words
     book(R, o)          the sheets and the names for xlsx.js, with the buttons and the list the macros go by; file(R, o) the .xlsm itself
   The report of a date is of the production day before it. Pure: the screen is reports.js, the report's look and its wells' names in the comments come from the seed. */
(function (root) {
  'use strict';
  const node = typeof require === 'function', RF = root.REPFILL || (node ? require('./repfill.js') : null), PM = root.PMAIL || (node ? require('./pmail.js') : null), XLSX = root.XLSX || (node ? require('./xlsx.js') : null), MAC = root.COPYMACRO || (node ? require('./copymacro.js') : null), AV = root.AV || (node ? require('./av.js') : null);
  const { LT, dm, at } = RF, blank = v => v == null || String(v).trim() === '', U = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toUpperCase(), AN = s => U(s).replace(/[^A-Z0-9]/g, '').replace(/([A-Z])0+(?=\d)/g, '$1');
  const num = v => typeof v === 'number' ? (isFinite(v) ? v : null) : /^\s*-?\d+(\.\d+)?\s*$/.test(String(v == null ? '' : v)) ? +v : null, STAR = '***', AR = /[؀-ۿ]/;
  const KEYS = ['wd', 'wi', 'ws', 'mf'], SECT = { wd: 1, wi: 1, ws: 2, mf: 1 };
  // the columns the report works out by itself: shown here and never written; the wells' ones are worked out here too, so they are not kept
  const CALC = { wd: [6, 32, 33, 39], wi: [14], ws: [15], mf: [] }, DROP = CALC.wd;

  // ================= the last uploaded report, small =================
  // a row: its cells one after the other with | between them; ^n: n empty ones; a text that looks like a number has ' before it
  const enc = v => typeof v === 'number' ? String(Math.round(v * 1e6) / 1e6) : (/^-?[\d.]+$|^['^]/.test(v) ? "'" : '') + String(v).replace(/[\\|\n\r\t]/g, c => ({ '\\': '\\\\', '|': '\\p', '\n': '\\n', '\r': '', '\t': ' ' })[c]);
  const dec = s => s[0] === "'" ? txt(s.slice(1)) : /^-?[\d.]+(e-?\d+)?$/.test(s) ? +s : txt(s), txt = s => s.replace(/\\([\\pn])/g, (m, c) => c === 'p' ? '|' : c === 'n' ? '\n' : '\\');
  function pack(rows) {
    return rows.map(([r, ...v]) => { const out = [r]; let gap = 0; for (const x of v) { if (blank(x)) { gap++; continue; } if (gap) out.push(gap === 1 ? '' : '^' + gap); gap = 0; out.push(enc(x)); } return out.join('|'); }).join('\n');
  }
  function unpack(s) {
    return String(s || '').split('\n').filter(Boolean).map(l => { const p = l.split('|'), out = [+p[0]]; for (const x of p.slice(1)) { if (x === '') out.push(''); else if (/^\^\d+$/.test(x)) for (let i = +x.slice(1); i > 0; i--) out.push(''); else out.push(dec(x)); } return out; });
  }
  // the first page: where its two tables stand (they are found by their titles)
  function pageOf(sh) {
    const find = (re, from) => { for (let r = from; r < from + 200; r++) if (re.test(U(at(sh, r, 2)))) return r; return 0; }, d = find(/^DEFERRED PRODUCTION/, 1), p = d && find(/^AG PROD\.? WELLS/, d), c = p && find(/^OPERATIONS COMMENTS/, p);
    return c ? { d0: d + 2, d1: p - 1, prod: p, cond: p + 1, c0: c + 2, c1: c + 28 } : null;
  }
  /* { d: the report's date, t: { wd, wi, ws, mf: [the header's row, its rows packed] }, p: the first page's texts, packed }, or { err } when its columns are not where the look has them */
  function base(sheets, look, date) {
    const find = n => sheets.find(s => U(s.name) === U(n)), out = { d: date, t: {} };
    for (const k of KEYS) {
      const T = look[k], sh = find(T.tab), h1 = sh && RF.headOf(sh, k === 'mf' ? /^MANIFOLD$/ : /^WELL NAME$/, 1), h = h1 && k === 'ws' ? RF.headOf(sh, /^WELL NAME$/, h1.r + 1) : h1; if (!h || h.c !== T.c0) return { err: T.tab };
      const dr = h.r - T.h; for (const [r, c, v] of T.hd) if (r >= T.h && v && !/^HRS ONLINE/.test(v) && typeof v === 'string') { const x = U(at(sh, r + dr, c)); if (x && x !== U(v)) return { err: `${T.tab}: ${v}` }; }
      const rows = RF.rowsOf(sh, h, 2).filter(([r]) => k !== 'wd' || r > h.r + 2); if (!rows.length) return { err: T.tab };
      out.t[k] = [h.r, pack(rows.map(([r]) => { const v = [r]; for (let c = T.c0; c <= T.c1; c++) v.push(k === 'wd' && DROP.includes(c) ? '' : at(sh, r, c)); return v; }))];
    }
    const pg = find('REPORT'), P = pg && pageOf(pg); if (!P) return { err: 'REPORT' };
    const rows = []; for (let r = P.d0; r <= P.c1; r++) { if (r > P.cond + 9 && r < P.c0) continue; const v = [r, at(pg, r, 2), at(pg, r, 4), at(pg, r, 5), r > P.cond ? '' : at(pg, r, 15)]; if (r === P.prod || r === P.cond) v[4] = ''; if (v.slice(1).some(x => !blank(x))) rows.push(v); }
    out.p = pack(rows); return out;
  }
  // the base in records of its own (each at most 20,000 characters): the wells' tab in two halves, the water flood's and the manifolds', the first page
  function split(b) {
    const l = b.t.wd[1].split('\n'), m = Math.ceil(l.length / 2), h = {}; for (const k of KEYS) h[k] = b.t[k][0];
    return { wd1: { d: b.d, s: l.slice(0, m).join('\n') }, wd2: { d: b.d, s: l.slice(m).join('\n') }, wf: { d: b.d, s: [b.t.wi[1], b.t.ws[1], b.t.mf[1]] }, p1: { d: b.d, s: b.p, h } };
  }
  // ... and whole again; null when a part is missing or is another report's (it is still on its way)
  function join(M) {
    const P = ['wd1', 'wd2', 'wf', 'p1'].map(k => (M || {})[k]); if (!P.every(x => x && x.s && x.d === P[0].d)) return null; const [a, b, w, p] = P;
    return { d: a.d, t: { wd: [p.h.wd, a.s + '\n' + b.s], wi: [p.h.wi, w.s[0]], ws: [p.h.ws, w.s[1]], mf: [p.h.mf, w.s[2]] }, p: p.s };
  }
  // which table a well stands in, and under which row a new one goes: the last of its field before it, by the names
  const tableOf = w => w.t === 'WIW' ? 'wi' : w.t === 'WSW' ? 'ws' : 'wd', fieldOf = n => (U(n).match(/^[A-Z]+[- ]?(?:\d+(?=-))?/) || [''])[0].replace(/[- ]+$/, '');
  function placeOf(b, w, L) {
    const rows = unpack(b.t[tableOf(w)][1]).map(x => String(x[1])), near = rows.filter(n => fieldOf(n) === fieldOf(w.n)), before = near.filter(n => L.natural(n, w.n) < 0);
    return before.pop() || near.pop() || rows[rows.length - 1];
  }
  // the report's wells as it lists them: [{ k, r, n, st }]
  const rowsIn = b => KEYS.flatMap(k => unpack(b.t[k][1]).map(x => ({ k, r: x[0], n: String(x[1]), st: k === 'mf' ? '' : String(x[3] == null ? '' : x[3]).trim() })));
  // the base as xl.js would read it, for repfill.js: the titles from the look, the rows from the base; `add`: [{ k: the table, n: the new well's name, after: the name it stands after }]
  function sheetsOf(b, look, causes, add) {
    const S = new Map(), put = (tab, r, c, v) => { if (blank(v)) return; let s = S.get(tab); if (!s) S.set(tab, s = { name: tab, cells: new Map() }); let x = s.cells.get(r); if (!x) s.cells.set(r, x = new Map()); x.set(c, v); }, T = {};
    for (const k of KEYS) {
      const L0 = look[k], [h, p] = b.t[k], dr = h - L0.h, shift = k === 'ws' ? (add || []).filter(a => a.k === 'wi').length : 0; let rows = unpack(p);
      for (const a of (add || []).filter(a => a.k === k)) {   // a new well's row, under the one he said; the rows after it move down
        let i = rows.findIndex(x => U(x[1]) === U(a.after)); if (i < 0) i = rows.length - 1; const r = rows[i][0] + 1; rows.splice(i + 1, 0, [r, a.n]); for (let j = i + 2; j < rows.length; j++) rows[j] = [rows[j][0] + 1].concat(rows[j].slice(1)); rows[i + 1].add = 1;
      }
      rows = rows.map(x => Object.assign([x[0] + shift].concat(x.slice(1)), { add: x.add }));
      for (const [r, c, v] of L0.hd) put(L0.tab, r + dr + shift, c, v);
      for (const x of rows) x.slice(1).forEach((v, i) => put(L0.tab, x[0], L0.c0 + i, v));
      T[k] = { h: h + shift, dr: dr + shift, rows };
    }
    put('ADMIN', 1, 1, 'LEVEL 5 TEXT'); (causes || []).forEach((c, i) => put('ADMIN', i + 2, 1, c));
    return { sheets: [...S.values()], T };
  }

  // ================= the first page =================
  // a cause in the engineers' words (their history file: «DT 2 hrs, Generator PM. [Back to production]», «S/I since 5-10-2026, DHSC. [Still Down]»)
  const WORDS = [[/^(generator|power generation) \(planned\)$/i, 'Generator PM'], [/^(generator|power generation) \(unplanned\)$/i, 'Generator Problem'], [/^power house \(planned\)$/i, 'Power House PM'], [/^power house \(unplanned\)$/i, 'Power House Gas Generators Problem'], [/^power unit output phase loss$/i, 'Phase loss alarm'],
    [/^short circuit \(esp dh/i, 'DHSC'], [/^flowline failure$/i, 'Flowline failure'], [/^flowline maintenance$/i, 'Flowline maintenance'], [/^reservoir study/i, 'Reservoir Management'], [/^(wireline intervention|elective wireline)/i, 'W/L Work'], [/^(elective workover|workover|workvoer)$/i, 'W/O'], [/^elective slickline/i, 'S/L & C/T Work'],
    [/^chemical treatment$/i, 'Chemical Treatment'], [/^under ?load/i, 'Underload'], [/^over ?load/i, 'Overload'], [/^surface unit pm$/i, 'Surface unit PM'], [/^no (flow|production)/i, 'Ceased to flow'], [/^low reservoir pressure/i, 'Low reservoir pressure'], [/^(si|other)$/i, '']];
  const words = s => { const t = String(s || '').trim(), w = WORDS.find(([re]) => re.test(t)); return w ? w[1] : t; };
  function why(e) { if (!e) return STAR; const r = PM.reasonText(Object.assign({}, e, { o: '' })), a = r === '**' ? '' : words(r), o = e.o && !AR.test(e.o) ? String(e.o).trim() : ''; return [a, a && o && U(o).includes(U(a)) ? '' : o].filter(Boolean).join(', ') || STAR; }
  const lead = s => /^[A-Z][a-z]/.test(s) && !/^(Generator|Power House)/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;

  /* «Today shipped (1314 BO) compared with (1311 BO) yesterday. (+3 BO)» for the next day: today's number becomes yesterday's, today's and the difference are ***.
     A line with one number only (an updated test) was that day's, and goes. later: the words are of a report after this day's: none of its numbers is yesterday's, so all of them are *** */
  function roll(text, later) {
    const out = []; let left = 0;
    for (const l of String(text || '').split('\n')) {
      if (!l.trim()) { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
      if (!/^\s*[•*-]/.test(l)) { out.push(l.trim()); continue; }
      const NUM = /\(\s*([-+]?\s*\d[\d,.]*)\s*([A-Za-z]*)\s*\)/g, ns = [...l.matchAll(NUM)]; if (ns.length < 2) { left++; continue; }
      let i = 0, t = l.replace(NUM, (m, n, u) => { const k = i++, unit = u ? ' ' + u : ''; return k === 1 && !later ? `(${ns[0][1].replace(/\s/g, '')}${ns[0][2] ? ' ' + ns[0][2] : unit})` : `(${STAR}${unit})`; });
      // «Received today no trucks … compared with one oil truck yesterday»: what came today is yesterday's now
      t = t.replace(/(received (?:today )?)([^()]*?truck[^()]*?|[^()]*?vacc?uu?m[^()]*?)(\s*\([^)]*\)[^()]*?compared with )([^()]*?)(\s*(?:yesterday\s*)?\()/i, (m, a, now, b, was, c) => `${a}${STAR}${b}${later ? STAR : now.replace(/\s*today\s*/i, ' ').trim()}${/yesterday/i.test(was + c) ? ' yesterday' : ''}${/yesterday/i.test(c) ? c.replace(/^\s*yesterday/i, '') : c}`);
      out.push(t.replace(/\s+$/, ''));
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    return { t: out.join('\n').replace(/\n\n\n+/g, '\n\n'), left };
  }

  /* the water flood's words: the sources that ran all day in one line; the ones that stopped, with the hours and the cause; the ones shut in from before, as the last report says it */
  function waterFlood(o, was, seen) {
    const { S, L, day, H } = o, k = AV.kit(Object.assign({}, o, { ref: null })), [s0, e0] = L.dayWindow(day, H), T = Math.min(e0, o.now), pn = w => (o.names || {})[w.id] || (o.names || {})[w.n] || [], on = [], out = [], miss = [];
    const lines = String(was || '').split('\n').map(l => l.replace(/^\s*[•*-]\s*/, '').trim()).filter(Boolean), said = w => { const keys = [w.n].concat(pn(w)).map(AN); return lines.find(l => { const h = l.split(':')[0]; return l.includes(':') && !h.includes(',') && keys.includes(AN(h.replace(/\s+WSW\s*$/i, ''))); }); };
    const ws = o.wells.filter(w => w.t === 'WSW' || w.t === 'WTU'), order = [...new Map(ws.map(w => [w.n, w])).values()].filter(w => !w.hid || said(w)).sort((a, b) => (a.t === 'WTU') - (b.t === 'WTU') || L.natural(a.n, b.n)), nm = w => pn(w)[0] || w.n;
    const down = [], shut = [], notes = {};
    for (const w of order) {
      const own = (seen || {})[w.id], a = k.appHours(w), old = said(w), evs = S.dt.filter(e => e.w === w.id && e.s < e0 && (e.e == null || e.e > s0)); let main = null, len = -1;
      for (const e of evs) { const d = Math.min(e.e == null ? e0 : e.e, e0) - Math.max(e.s, s0); if (d > len) { len = d; main = e; } }
      if (w.hid && !main) { if (old) shut.push(old); continue; }
      if (a.h === 24 && own && own.h > 0 && own.h < 24) { a.h = own.h; main = own.c ? { r: own.c } : null; }   // (hours he typed in the report himself)
      if (a.h === 24) { if (w.t === 'WTU') down.push(`${nm(w)}: Online 24 hrs.`); else on.push(nm(w)); continue; }
      const still = evs.some(e => e.s < T && (e.e == null || e.e >= T)), r = why(main);
      if (a.h === 0 && main && main.s < s0) { shut.push(old && !/online/i.test(old) ? old : `${nm(w)}: S/I since ${dmy(L.prodDay(main.s, H))} due to ${lead(r)}. [Still Down]`); if (!old && r === STAR) miss.push(w.n); notes[w.id] = old ? null : r; continue; }
      if (r === STAR) miss.push(w.n); down.push(`${nm(w)}: D/T ${hrsE(rnd(24 - a.h))} due to ${lead(r)}, ${still ? 'Still down.' : 'Back online.'}`); notes[w.id] = `D/T ${hrsE(rnd(24 - a.h))} due to ${lead(r)}, ${still ? 'Still down.' : 'Back online.'}`;
    }
    if (on.length) out.push(`${on.join(', ')}: Online 24 hrs.`);
    return { t: out.concat(down, shut).map(l => '• ' + l).join('\n'), notes, miss };
  }
  const rnd = v => Math.round(v * 10) / 10, hrsE = h => h + (h === 1 ? ' hr' : ' hrs'), dmy = d => `${+d.slice(8)}-${+d.slice(5, 7)}-${d.slice(0, 4)}`;

  function page(o, R) {
    const { L, S, day, wells } = o, P = {}, same = o.base.d === L.addDays(day, 1), late = o.base.d > L.addDays(day, 1), gas = new Set(o.gasw || []), byId = new Map(wells.map(w => [w.id, w])), old = new Map(unpack(o.base.p).map(x => [x[0], x])), rows = [...old.values()], look = [];
    const prod = rows.find(x => /^AG PROD\.? WELLS/.test(U(x[1]))), cond = rows.find(x => /^AG CONDENSATE/.test(U(x[1]))), pr = prod ? prod[0] : 74, d0 = pr - 9, c0 = pr + 14, fixed = rows.filter(x => x[0] > pr + 1 && x[0] < c0 - 1), was = rows.filter(x => x[0] >= c0);
    const say = re => was.find(x => re.test(U(x[1]))), cm = [], add = (n, t, old) => cm.push({ n, t, o: old || /\*\*/.test(t) ? 1 : 0 });
    // ---- the deferred production: the turn of the intermittent wells, the truck, the day's stops against yesterday's (the mail's own rows). A gas well's turn is told in the condensate's row
    const cut = l => (l || []).filter(id => !gas.has(id)), rot = o.rot ? Object.assign({}, o.rot, { a: cut(o.rot.a), b: cut(o.rot.b) }) : null, D = PM.deferred(Object.assign({}, o, { rot })), turn = o.rot ? L.rotOn(o.rot, day) : null;
    P.dt = D.rows.map(x => { const t = String(x.r).replace(/\*\*+/g, STAR), m = t.match(/^(.*?)(\. \[|, (?:More|Less|Same) DT)(.*)$/s), r = m && !/^Scheduled/.test(t) ? words(m[1]) + m[2] + m[3] : t; return { n: x.n, h: x.dt, t: r.replace(/ \[Back to production\]\.$/, '. [Back to production]').replace(/\.\]\.$/, ']').replace(/\]\.$/, ']'), b: x.diff == null ? STAR : Math.round(x.diff), o: x.diff == null || r.includes(STAR) ? 1 : 0 }; });
    if (P.dt.length > 9) look.push({ tab: 'REPORT', ref: '', n: P.dt.slice(9).map(x => x.n).join(', '), what: `صفوف الداون تايم ${P.dt.length}، والجدول بياخد 9`, did: 'الباقي مطلعش في الجدول', todo: 'اجمع كام بير في صف واحد' });
    P.dt = P.dt.slice(0, 9);
    // ---- AG Prod. Wells, the condensate and the rows under them
    const a = same ? { t: String(prod ? prod[3] : ''), left: 0 } : roll(prod && prod[3], late); P.prod = { r: pr, n: prod ? prod[1] : 'AG Prod. Wells', t: a.t, was: prod ? prod[3] : '', o: a.t.includes(STAR) ? 1 : 0 };
    const gt = turn ? turn.open.filter(id => gas.has(id)).map(id => [id, 1]).concat(turn.shut.filter(id => gas.has(id)).map(id => [id, 0])) : [], gn = id => { const w = byId.get(id); return ((o.names || {})[id] || [])[0] || (w ? PM.nameOf(w) : id); };
    P.cond = { r: pr + 1, n: cond ? cond[1] : 'AG condensate', t: gt.filter(([id]) => byId.has(id)).map(([id, on]) => `• ${gn(id)}: DT ${on ? 12 : 24} hrs Scheduled Intermittent Production. [${on ? 'Back To Production' : 'Still Down'}]`).join('\n'), was: cond ? cond[3] : '', o: 0 };
    const FIX = o.look.p1.fix || [];   // (their names, when a report was left with one empty)
    P.rest = fixed.map(x => { const t = same ? { t: String(x[3] || '') } : roll(x[3], late); return { r: x[0], n: blank(x[1]) ? FIX[x[0] - pr - 2] || '' : x[1], h: x[2], t: t.t, was: x[3], o: t.t.includes(STAR) ? 1 : 0 }; });
    // ---- the operations' comments: the standing ones first, in the report's order, then the day's stops and jobs. Yesterday's jobs do not come along
    const tmp = say(/AMBIENT TEMP/); if (tmp) add(tmp[1], tmp[2], 1);
    const wf = say(/^WATER FLOOD SYSTEM/), W = waterFlood(o, wf && wf[2], R.srcs); P.wf = W; add(wf ? wf[1] : 'Water Flood System', W.t.replace(/\*\*+/g, STAR));
    for (const f of (o.pmail && o.pmail.fixed) || []) {
      let d = day, t = (f.b || []).map(b => PM.fill(b, o)).join('\n'), n = 0; const need = (f.b || []).some(b => /\{p:/.test(b)), got = q => (f.b || []).some(b => { const m = b.match(/\{p:([^:}]+):([^}]+)\}/), x = m && ((S.days[q] || {}).p || {})[m[1]]; return x && x.h && !blank(x.h[m[2]]); });
      if (need) while (!got(d) && n++ < 4) d = L.addDays(d, -1);
      if (need && d !== day && got(d)) t = (f.b || []).map(b => PM.fill(b, Object.assign({}, o, { day: d }))).join('\n');
      add(f.h, t.split('\n').map(l => '• ' + l).join('\n').replace(/\*\*+/g, STAR), need && d !== day);
    }
    if (turn && (turn.open.length || turn.shut.length)) { const nm = ids => PM.names(ids.map(id => byId.get(id)).filter(Boolean)); add('Intermittent Flow Wells', `• Open the following wells ${nm(turn.open)}.\n• SI the following wells ${nm(turn.shut)}.`); }
    const J = PM.jobs(o); { const [s0, e0] = L.dayWindow(day, o.H), g = new Map(J.gpm.map(w => [w.id, w])); for (const e of S.dt) { const w = byId.get(e.w); if (w && !w.hid && e.s < e0 && (e.e == null || e.e > s0) && why(e).startsWith('Generator PM')) g.set(w.id, w); } if (g.size) add('GENERATOR PM', '• ' + PM.names([...g.values()])); }
    const u = was.find(x => /WTU/.test(U(x[1])) && !/^WATER FLOOD/.test(U(x[1]))); if (u && !/WTU[^\n]*online/i.test(W.t)) add(u[1], u[2], 1);
    for (const x of P.dt) if (x.h > 0 && !/^Scheduled/.test(x.t)) { const [c, st] = [x.t.replace(/\s*\[[^\]]*\]\s*$/, '').replace(/\.$/, '').replace(/, (More|Less|Same) DT .*$/, ''), /Still Down/.test(x.t) ? 'still down' : 'back to production']; add(x.n, `• D/T ${hrsE(rnd(x.h))}. due to ${lead(c)}, ${st}.`); }
    for (const j of J) add(j.h, j.b.map(b => '• ' + b).join('\n').replace(/\*\*+/g, STAR));
    P.cm = cm.slice(0, 27); if (cm.length > 27) look.push({ tab: 'REPORT', ref: '', n: cm.slice(27).map(x => x.n).join(', '), what: 'الكومنتات أكتر من صفوف الصفحة', did: 'الباقي مطلعش', todo: 'ضيفهم بإيدك' });
    P.at = { d0, prod: pr, cond: pr + 1, c0, c1: c0 + 26 }; P.look = look; P.was = { left: a.left };
    return P;
  }

  // ================= the day =================
  /* o: what repfill.js and pmail.js take ({ S, A, L, wells, alias, H, now, rot, gasw, day, mtk, fix, pmail, net, testOf }), and base, look, causes, names: { a well: [its names in the comments] }, add: the new wells he said yes to */
  function make(o) {
    const B = sheetsOf(o.base, o.look, o.causes, o.add), date = o.L.addDays(o.day, 1), R = RF.make(Object.assign({ prev: o.base.d < date ? o.L.addDays(o.base.d, -1) : '', next: o.base.d > date ? o.L.addDays(o.base.d, -1) : '' }, o, { sheets: B.sheets, name: `AG_OIL_REPORT_${PM.dmy(date)}.xls` })); if (R.err) return R;
    const byName = root.REP.matcher(o.wells, o.alias); R.srcs = {}; for (const t of R.tabs) if (t.C.amp && !t.C.gas) for (const [r, n] of t.rows) { const w = byName(n), h = w && t.cells.get(r + ',' + t.C.hrs), c = w && t.cells.get(r + ',' + t.C.cause); if (h) R.srcs[w.id] = { h: num(h.now), c: c && !blank(c.now) ? String(c.now) : '' }; }
    R.date = date; R.T = B.T; R.page = page(o, R); R.look = R.look.filter(x => x.what !== 'في البرنامج ومش في صفوف التقرير').concat(R.page.look);
    for (const a of (o.add || [])) { const x = B.T[a.k].rows.find(y => y.add && y[1] === a.n); if (x) R.look.unshift({ tab: o.look[a.k].tab, ref: LT(o.look[a.k].c0) + x[0], n: a.n, what: `بير جديد: التقرير لسه مفيهوش صف ليه (مكانه بعد ${a.after})`, did: 'طلع في الملف ده', todo: 'ضيف الصف في التقرير الأول، وبعدها زراير COPY' }); }
    // ---- each table's cells: v the value, o orange (a running well's reading nobody entered today, and the flush of another day), w the app gave it (the macro writes it)
    const src = {}; for (const t of R.tabs) src[t.tab === 'MANIFOLDS' ? 'mf' : t.tab === 'WELL DATA' ? 'wd' : t.C.vol ? 'wi' : 'ws'] = t;
    const D = o.net ? AV.wfDash(Object.assign({}, o, { ref: null })) : [], tot = new Map(D.map(s => [s.w.id, s.tot])); R.n = { o: 0, w: 0 }; R.old = [];
    for (const k of KEYS) {
      const T = B.T[k], L0 = o.look[k], t = src[k] || { cells: new Map(), C: {} }, out = [], C2 = new Set(k === 'wi' ? [10, 13] : k === 'ws' ? [16, 17] : []);
      for (const row of T.rows) {
        const r = row[0], cells = {}, name = row[1], w = k === 'mf' ? null : byName(name), g = c => cells[c] && cells[c].v, hit = [];
        for (let c = L0.c0; c <= L0.c1; c++) {
          const x = t.cells.get(r + ',' + c), v = x ? x.now : row[c - L0.c0 + 1], b0 = x ? x.was : row[c - L0.c0 + 1], y = { v: blank(v) ? '' : v, b: blank(b0) ? '' : b0 }; if (x && x.w) y.w = 1;
          if (x && x.q && x.a !== 0) y.o = 1; if (C2.has(c) && num(v) > 0) y.o = 1; if (y.o && c !== L0.c0) hit.push(c);
          cells[c] = y;
        }
        if (row.add) { cells[L0.c0].o = 1; if (k !== 'mf' && w) cells[4].v = cells[4].v || (k === 'wi' ? 'INJ' : k === 'ws' ? 'WSW' : AV.RSTAT[w.t] || ''); const hc = k === 'mf' ? 0 : k === 'ws' ? 14 : 5; if (hc && blank(cells[hc].v)) cells[hc].o = 1; }
        if (k === 'wd') { const e = num(g(5)) || 0, bf = num(g(35)) || 0, bs = num(g(36)) || 0, bo = bf ? bf * (1 - bs / 100) : 0, z = +r; cells[39] = { v: bo, fx: `IF(AI${z}=0,0,AI${z}*(1-AJ${z}/100))` }; cells[6] = { v: e ? bo / 24 * (24 - e) : 0, fx: `IF(E${z}=0,0,((AI${z}*(1-(AJ${z}/100)))/24)*(24-E${z}))` }; cells[32] = { v: (num(g(37)) || 0) / 24 * e, fx: `AK${z}/24*E${z}` }; cells[33] = { v: bo / 24 * e, fx: `AM${z}/24*E${z}` }; }
        if (k === 'wi') { const cum = num(row[13]), h = num(g(8)); cells[14] = { v: cum != null ? cum + (h || 0) : '' }; }
        if (k === 'ws') {
          const n = w && R.page.wf.notes[w.id], hrs = num(g(14)), was = num(row[13]); cells[15] = { v: w && tot.get(w.id) != null ? Math.round(tot.get(w.id)) : row[14] };
          if (n) cells[20] = { v: n, b: cells[20].b, w: 1, o: n.includes(STAR) ? 1 : 0 }; else if (hrs === 24 && was != null && was < 24 && !blank(cells[20].v)) cells[20] = { v: '', b: cells[20].b, w: 1 };
        }
        const st = AV.STOPST.test(String(g(4) || '').trim()); R.n.o += hit.length; if (hit.length) R.old.push({ k, r, n: name, c: hit });
        out.push({ r, n: name, cells, si: k !== 'mf' && st ? 1 : 0, lt: k === 'wd' || k === 'wi' ? num(g(5)) : k === 'ws' ? num(g(14)) : null, add: row.add });
      }
      T.out = out;
    }
    R.asked = R.none; R.based = o.base.d; return R;
  }

  // ================= the workbook =================
  const ORANGE = 'FFC27A', ORT = '4A2500', GREY = 'E8E8E8', NAVY = '1F3864', GREEN = '2E7D32';
  // the blocks of a tab: the columns that stand beside each other with nothing locked between them [the first, the last, the words on the button]
  const BLOCKS = { wd: [[4, 5, 'COPY STATUS & HRS'], [7, 8, 'COPY CAUSE & GAS'], [10, 12, 'COPY PRESSURES'], [19, 21, 'COPY SAM'], [30, 31, 'COPY AMPS & Hz']], wi: [[4, 6, 'COPY STATUS, HRS, CAUSE'], [8, 8, 'COPY INJ'], [11, 12, 'COPY PRESSURES']], ws: [[4, 4, 'COPY STATUS'], [6, 12, 'COPY PRESSURES, AMPS, Hz'], [14, 14, 'COPY HRS'], [18, 18, 'COPY CAUSE'], [20, 20, 'COPY COMMENTS']], mf: [[4, 4, 'COPY PRESSURES']] };
  function book(R, o) {
    // (the report's lines: each with its color, as xlsx.js takes them)
    const { look, L } = o, st = look.st.map(x => { const y = Object.assign({}, x); for (const q of ['bl', 'br', 'bt', 'bb']) if (y[q]) y[q] += ':' + (x.bc || '000000'); delete y.bc; return y; }), P = R.page, sheets = [], map = [], names = [], serial = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5), rd = serial(R.date);
    // a button and the block it copies: the same name (HudhudCopy.bas). at: the cell's indexes, then points from its corner
    const copy = (tab, id, ref, t, c, r, y, w) => { const n = 'COPY_' + id; names.push([n, `'${tab}'!${ref.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}`]); return { at: [c, r, 2, y], w: w || Math.max(78, Math.min(176, Math.round(t.length * 5.7 + 16))), h: 17, text: t, f: NAVY, z: 9, name: n, macro: MAC.VALUES }; }, green = { at: [1, 0, 2, 21], w: 124, h: 17, text: 'WRITE ALL IN THE REPORT', f: GREEN, z: 8, name: 'WRITE', macro: MAC.WRITE };
    const cell = (v, i, more, fx) => { const s = Object.assign({ o: 1 }, st[i], more); return fx ? { v, fx, s } : { v: blank(v) ? '' : v, s }; };
    const sheet = (tab, ks) => {
      const rows = [], heights = {}, merges = [], btns = [green], hide = [], put = (r, c, x) => { while (rows.length < r) rows.push([]); const y = rows[r - 1]; while (y.length < c) y.push(''); y[c - 1] = x; };
      const W = look[ks[0]].w.slice();
      for (const k of ks) {
        const L0 = look[k], T = R.T[k]; L0.w.forEach((w, i) => { if (W[i] == null) W[i] = w; }); if (W[1] < 24) W[1] = 24;
        for (const [r, c, v, s] of L0.hd) { if (/^TEMPLATE MOD|^Test is >|^Requires template/.test(v)) continue; if (r < L0.h && !v) continue; put(r + T.dr, c, cell(v, s)); }
        for (const r in L0.ht) heights[+r + T.dr - 1] = L0.ht[r]; for (const m of L0.mg) merges.push(m.replace(/\d+/g, x => +x + T.dr));
        T.out.forEach((x, i) => {
          heights[x.r - 1] = (L0.rhs && !x.add && L0.rhs[i]) || L0.rh;
          for (let c = L0.c0; c <= L0.c1; c++) {
            const y = x.cells[c], more = {}, base = k === 'ws' && c === 5 ? L0.row[4] : L0.row[c - L0.c0]; if (k === 'ws' && [13, 19, 20].includes(c)) more.w = 1;
            if (k !== 'mf' && x.si && c <= 4) Object.assign(more, { f: GREY, c: 'FF0000' }); else if (c === L0.c0 && k === 'wd') more.c = '333333';
            if (k === 'wd' && x.si && [5, 6, 32, 33, 39].includes(c)) Object.assign(more, { f: GREY, c: 'A0A0A0' });
            const hc = k === 'wd' || k === 'wi' ? 5 : k === 'ws' ? 14 : 0; if (c === hc && !x.si && x.lt != null && x.lt < 24) Object.assign(more, { f: 'CCECFF', c: 'FF0000', b: 1 });
            if (k === 'wd' && c === 21 && typeof y.v === 'number' && y.v > 1) more.n = '0';
            if (y.o) Object.assign(more, { f: ORANGE, c: ORT }); put(x.r, c, cell(y.v, base, more, y.fx));
          }
        });
        const a = T.out[0].r, z = T.out[T.out.length - 1].r, top = k === 'ws' ? T.h - 1 : 1;
        BLOCKS[k].forEach(([p, q, t], i) => btns.push(copy(tab, `${k.toUpperCase()}_${i + 1}`, `${LT(p)}${a}:${LT(q)}${z}`, t, p - 1, top - 1, k === 'ws' ? 3 : 21)));
        // what the macro goes by: the titles it must find, and each row's columns (the ones the app gave; all it can write), with what they were when the file was made
        const can = []; for (let c = L0.c0 + 1; c <= L0.c1; c++) if (!CALC[k].includes(c) && !(k === 'wi' && c === 9) && !(k === 'ws' && c === 5)) can.push(c);
        const tt = c => { const y = L0.hd.filter(h => h[1] === c && h[0] >= L0.h && h[2] && typeof h[2] === 'string').pop(); return y ? U(y[2]) : ''; };
        map.push(['H', tab, SECT[k], T.h, k === 'mf' ? 'MANIFOLD' : 'WELL NAME', can.join(','), can.map(tt).join('\t'), '']);
        if (k === 'wd') hide.push(T.h + 1); for (const x of T.out) map.push(['R', tab, SECT[k], x.r, x.n, can.filter(c => x.cells[c].w).join(','), can.map(c => orig(x.cells[c].v)).join('\t'), can.map(c => orig(x.cells[c].b)).join('\t')]);
      }
      heights[0] = 40; const k0 = ks[0]; put(1, 2, { v: `${tab} · ${PM.dmy(R.date)}`, s: { fn: 'Verdana', z: 11, b: 1, c: '0000AA', vt: 1 } });
      sheets.push({ name: tab, rows, widths: W, rtl: false, head: -1, filter: false, heights, merges, btns, hide, freeze: { r: R.T[k0].h + (k0 === 'wd' || k0 === 'mf' ? 1 : 0), c: 2 }, wide: true, zoom: 85 });
    };
    page1(); sheet('WELL DATA', ['wd']); sheet('WATER FLOOD WELLS', ['wi', 'ws']); sheet('MANIFOLDS', ['mf']); review();
    function page1() {
      const rows = [], heights = {}, merges = [], hide = [], Q = look.p1, A = P.at, by = new Map(Q.rows.map(x => [x[0], x])), put = (r, c, x) => { while (rows.length < r) rows.push([]); const y = rows[r - 1]; while (y.length < c) y.push(''); y[c - 1] = x; };
      const dr = A.prod - 74, like = r => by.get(r - dr) || by.get(r - dr > 110 ? 110 : 100), hot = x => x ? { f: ORANGE, c: ORT } : {};
      const lay = (r, l, h) => { const s = like(l || r); heights[r - 1] = h || s[1]; for (let c = 2; c <= 15; c++) put(r, c, { v: '', s: Object.assign({ o: 1 }, st[s[2][c - 2]]) }); }, set = (r, c, v, more, z) => { const x = rows[r - 1][c - 1]; x.v = blank(v) ? '' : v; Object.assign(x.s, z ? { z } : {}, more); };
      const width = (a, b) => Q.w.slice(a - 1, b).reduce((p, q) => p + q, 0);
      // (the row grows with its words: Verdana's letters are wider than the ones Excel measures a column by)
      const tall = (t, a, b, z, min) => { const per = Math.max(8, Math.floor(width(a, b) * 10 / z * 0.93)), n = String(t).split('\n').reduce((s, l) => s + Math.max(1, Math.ceil(l.length / per)), 0); return Math.min(400, Math.max(min, Math.ceil(n * z * 1.32 + 6))); };
      for (let r = 2; r < A.d0 - 2; r++) hide.push(r - 1);
      for (const r of [A.d0 - 2, A.d0 - 1, A.c0 - 2, A.c0 - 1]) lay(r); for (const [r, c, v] of Q.t) set(r + dr, c, v); merges.push(`B${A.d0 - 1}:C${A.d0 - 1}`, `E${A.d0 - 1}:N${A.d0 - 1}`, `B${A.c0 - 1}:C${A.c0 - 1}`, `D${A.c0 - 1}:O${A.c0 - 1}`);
      const D = (r, n, h, t, b, or, min) => { lay(r); set(r, 2, n, {}, 11); set(r, 4, h, {}, 12); set(r, 5, t, hot(or), 11); set(r, 15, b, hot(b === STAR), 12); if (r < A.prod) for (let c = 6; c <= 14; c++) if (or) Object.assign(rows[r - 1][c - 1].s, { f: ORANGE }); heights[r - 1] = Math.max(tall(t, 5, 14, 11, min), tall(n, 2, 3, 12, min)); merges.push(`B${r}:C${r}`, `E${r}:N${r}`); };
      for (let i = 0; i < 9; i++) { const x = P.dt[i] || { n: '', h: '', t: '', b: '' }; D(A.d0 + i, x.n, x.h, x.t, x.b, x.o, 20); map.push(['P', 'REPORT', 'dt', A.d0 + i, '', '2,4,5,15', '', '']); }
      for (const [q, h] of [[P.prod, 0], [P.cond, 0]].concat(P.rest.map(x => [x, x.h]))) { D(q.r, q.n, h, q.t, '', q.o, 20); if (q.t !== q.was || q === P.prod || q === P.cond) map.push(['P', 'REPORT', 'fx', q.r, U(q.n), '5', orig(q.was), '']); }
      for (let i = 0; i < 27; i++) { const r = A.c0 + i, x = P.cm[i] || { n: '', t: '' }; lay(r); set(r, 2, x.n, {}, 11); set(r, 4, x.t, hot(x.o), 11); if (x.o) for (let c = 5; c <= 15; c++) Object.assign(rows[r - 1][c - 1].s, { f: ORANGE }); heights[r - 1] = x.n ? Math.max(tall(x.t, 4, 15, 11, 20), tall(x.n, 2, 3, 12, 20)) : 18; merges.push(`B${r}:C${r}`, `D${r}:O${r}`); map.push(['P', 'REPORT', 'cm', r, '', '2,4', '', '']); }
      put(1, 2, { v: `REPORT · ${PM.dmy(R.date)}`, s: { fn: 'Verdana', z: 11, b: 1, c: '0000AA', vt: 1 } }); heights[0] = 40;
      const btns = [green, copy('REPORT', 'DOWNTIME', `B${A.d0}:O${A.d0 + 8}`, 'COPY DOWNTIME', 3, 0, 21, 110), copy('REPORT', 'COMMENTS', `B${A.c0}:O${A.c0 + Math.max(0, P.cm.length - 1)}`, 'COPY COMMENTS', 5, 0, 21, 110)];
      sheets.push({ name: 'REPORT', rows, widths: Q.w, rtl: false, head: -1, filter: false, heights, merges, btns, hide, freeze: { r: 1, c: 0 }, wide: 'P', zoom: 80 });
    }
    // ---- what he looks at before he sends it
    function review() {
      const f = [], merges = [], heights = {}, ar = { z: 11, h: 'right', w: 1, rl: 1 }, one = (v, s, h) => { f.push([{ v, s: Object.assign({}, ar, s) }]); merges.push(`A${f.length}:E${f.length}`); if (h) heights[f.length - 1] = h; }, line = { bl: 'thin', br: 'thin', bt: 'thin', bb: 'thin' }, tn = { wd: 'WELL DATA', wi: 'WATER FLOOD WELLS', ws: 'WATER FLOOD WELLS', mf: 'MANIFOLDS' };
      const wn = n => n === 1 ? 'صف واحد' : n === 2 ? 'صفين' : `${n} ${n < 11 ? 'صفوف' : 'صف'}`;
      one(`تقرير ${dm(R.date)} · يوم الإنتاج ${dm(R.day)}`, { b: 1, z: 15 }, 28);
      one(`مبني على تقرير ${dm(o.base.d)}. اللي اتدخل النهارده بشكل التقرير العادي، واللي لسه متدخلش طالع آخر داتا موجودة بالبرتقالي.`, {}, 34);
      if (o.base.d > R.date) one(`التقرير اللي اتبنى عليه أحدث من اليوم ده: الساعات والقرايات اتكتبت من البرنامج ليوم ${dm(R.day)}، والتشوك والتستات لسه بتوع تقرير ${dm(o.base.d)}.`, { b: 1, f: ORANGE }, 34);
      one('افتح التقرير، ودوس على الزرار الأخضر WRITE ALL IN THE REPORT من أي تابة: بيكتب كله في التقرير المفتوح، كل بير قدام اسمه. أو انقل جزء جزء بزراير COPY، ودوس على الخانة اللي بيقولك عليها والزق (Ctrl+V).', {}, 50);
      one('التقرير مبيتحفظش لوحده: راجعه الأول، ولو فيه حاجة مش عاجباك اقفله من غير حفظ.', { b: 1 }, 34); one('', {}, 8);
      const head = l => f.push(l.map(v => ({ v, s: { z: 11, b: 1, c: 'FFFFFF', f: '6699CC', h: 'center', w: 1, rl: 1 } }))), row = (l, c) => f.push(l.map((v, i) => ({ v, s: Object.assign({ z: 10, h: i < 2 ? 'left' : 'right', w: 1 }, i < 2 ? {} : { rl: 1 }, line, c) })));
      if (R.later.length) { one(`ملهمش أرقام في البرنامج ليوم ${dm(R.day)}: اللي قدامهم لسه رقم تقرير ${dm(o.base.d)} (${wn(R.later.length)})`, { b: 1, z: 13 }, 24); head(['التابة', 'البير', 'الخانات', '', '']); for (const x of R.later) { row([x.tab, x.n, x.k.join(' ، '), '', ''], {}); f[f.length - 1][2].s = Object.assign({}, f[f.length - 1][2].s, { h: 'left', rl: 0, f: ORANGE }); merges.push(`C${f.length}:E${f.length}`); } one('', {}, 8); }
      const look0 = R.look.filter(x => x.todo || x.did); one(`محتاج عينك (${look0.length})`, { b: 1, z: 13 }, 24); if (look0.length) { head(['التابة والخانة', 'البير', 'إيه الموضوع', 'اتعمل إيه', 'المطلوب']); for (const x of look0) row([[x.tab, x.ref].filter(Boolean).join(' '), x.n, x.what, x.did, x.todo]); }
      one('', {}, 8); one(`لسه متدخلش النهارده (${wn(R.old.length)})`, { b: 1, z: 13 }, 24); if (R.old.length) { head(['التابة والخانة', 'البير', 'الخانات', '', '']); for (const x of R.old) { const T = R.T[x.k], ti = c => { const y = look[x.k].hd.filter(h => h[1] === c && h[0] >= look[x.k].h && h[2]).pop(); return y ? (typeof y[2] === 'number' ? 'AMPS ' : '') + String(y[2]).replace(/\s+/g, ' ') : LT(c); }; void T; row([`${tn[x.k]} ${LT(x.c[0])}${x.r}`, x.n, x.c.map(ti).join(' ، '), '', ''], {}); f[f.length - 1][2].s = Object.assign({}, f[f.length - 1][2].s, { h: 'left', rl: 0, f: ORANGE }); merges.push(`C${f.length}:E${f.length}`); } }
      sheets.push({ name: 'للمراجعة', rows: f, widths: [30, 26, 52, 34, 34], rtl: true, head: -1, filter: false, heights, merges, freeze: { r: 1, c: 0 }, grid: false, wide: true });
    }
    const M = [['REPDAY1', rd, PM.dmy(R.date), 0, '']].concat(map); M[0][3] = M.length;
    sheets.push({ name: 'map', rows: M.map(r => r.map(v => typeof v === 'number' ? v : blank(v) ? '' : { v: String(v) })), widths: [], rtl: false, head: -1, filter: false, state: 'veryHidden' });
    return { sheets, names };
  }
  // -> { name, bytes, mime }: it leaves the app in a .zip (AVBOOK.zipped), like every workbook with macros
  const EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  function file(R, o) { const b = book(R, o), d = R.date; return { name: `Hudhud_REPORT_${d.slice(8)}-${EN[+d.slice(5, 7) - 1]}-${d.slice(2, 4)}.xlsm`, bytes: XLSX.buildXlsx(b.sheets, { names: b.names, vba: MAC.of(b.sheets.length, 'report') }), mime: 'application/vnd.ms-excel.sheet.macroEnabled.12' }; }
  // a value as the macro compares it (numbers with a point; a tab in a text is a space)
  const orig = v => blank(v) ? '' : typeof v === 'number' ? String(v) : String(v).replace(/[\t\r]/g, ' ');

  const api = { base, split, join, make, book, file, roll, waterFlood, pack, unpack, sheetsOf, words, tableOf, placeOf, rowsIn };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.REPDAY = api;
})(typeof self !== 'undefined' ? self : this);
