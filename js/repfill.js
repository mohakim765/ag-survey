/* The app's readings on the production report the engineer is working on. The file he picks (AG OIL REPORT, usually yesterday's with today's date) gives the rows, the columns
   and what is written in them now; a cell changes only where the app knows something newer, and every other one comes out as the report has it. So a whole block is pasted at
   once, with no empty cell over a number, and he sees what changed, what looks wrong and which wells nobody read.
   Pure: make() reads and decides, book() draws the workbook for xlsx.js; the screen is reports.js. The report of a date is of the production day before it.
   What is never written: the choke, a source well's BWPD (a formula there), and the rows of the wells the app does not follow (hidden ones, gas wells' hours, names it does not have).
   A cell's mark: g the app's reading or hours, o something wrong in the report put right, y the app's older reading in a cell that was empty. */
(function (root) {
  'use strict';
  const node = typeof require === 'function', AV = root.AV || (node ? require('./av.js') : null);
  const U = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase(), blank = v => v == null || String(v).trim() === '';
  const num = v => { if (typeof v === 'number') return isFinite(v) ? v : null; const s = String(v == null ? '' : v).replace(/,/g, '').trim(); return /^-?\d+(\.\d+)?$/.test(s) ? +s : null; };
  const rnd = (v, n) => { const k = Math.pow(10, n); return Math.round(v * k + (v < 0 ? -1e-6 : 1e-6)) / k; }, r2 = v => rnd(v, 2);
  const LT = i => { let s = ''; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'], dm = d => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}`;
  const hrsTxt = n => n === 1 ? 'ساعة' : n === 2 ? 'ساعتين' : `${n} ${n > 2 && n < 11 ? 'ساعات' : 'ساعة'}`;
  const eq = (a, b) => (blank(a) && blank(b)) || a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9) || (typeof a === 'string' && typeof b === 'string' && a.trim() === b.trim());

  // the columns by their titles (the template's own; a column that moved is still found; the hours' title is a formula there: CHECK HRS when a well is SI with hours on it): [key, title]
  const WD = [['st', /^STATUS$/], ['hrs', /^(HRS ONLINE|CHECK HRS)/], ['cause', /^DOWNTIME CAUSE/], ['gas', /^LIFT GAS/], ['wh', /^WHFP/], ['fl', /^F ?\/? ?LINE/], ['cs', /^(CASING|CSG) ?PSI/], ['run', /^RUNTIME/], ['inf', /^INF ?PROD/], ['fill', /^PUMP FILLAGE/], ['amp', /^AMPS?$/], ['hz', /^HZ$/]];
  const WI = [['st', /^STATUS$/], ['hrs', /^(HRS ONLINE|CHECK HRS)/], ['cause', /^DOWNTIME CAUSE/], ['vol', /^ACTUAL INJ/], ['wh', /^WHIP/], ['cs', /^(CASING|CSG) ?PSI/]];
  const WS = [['st', /^STATUS$/], ['wh', /^WHF?P/], ['fl', /^F ?\/? ?LINE/], ['cs', /^(CASING|CSG) ?PSI/], ['amp', /^AMPS?$/], ['hz', /^HZ$/], ['hrs', /^(HRS ONLINE|CHECK HRS)/], ['cause', /^DOWNTIME CAUSE/]];
  const TITLE = { st: 'STATUS', hrs: 'HRS ONLINE', cause: 'DOWNTIME CAUSE', gas: 'LIFT GAS MMSCF/D', wh: 'WHFP PSI', fl: 'F/LINE PSI', cs: 'CASING PSI', run: 'RUNTIME %', inf: 'INF PROD', fill: 'PUMP FILLAGE %', amp: 'AMPS', hz: 'Hz', vol: 'ACTUAL INJ QTY bbl', prs: 'PRESS PSIG' };
  // the app's field of each column, by the well's type (the casing of a gas lift well is its DS)
  const OF = { GL: { gas: 'GAS', wh: 'WH', fl: 'FLP', cs: 'DS' }, NF: { wh: 'WH', fl: 'FLP', cs: 'CSGP' }, PL: { wh: 'WH', fl: 'FLP', cs: 'CSGP' }, SRP: { wh: 'WH', fl: 'FLP', cs: 'CSGP', run: 'RUN', inf: 'INFO', fill: 'FILL' }, ESP: { wh: 'WH', fl: 'FLP', cs: 'CSGP', amp: 'AMP', hz: 'HZ' } };
  const ODD = { WH: ['WHP', 'WHIP'], GAS: ['GINJ', 'DIFF', 'DS'] };

  // ---- the sheet as it is
  const at = (sh, r, c) => { const x = sh.cells.get(r); return x ? x.get(c) : undefined; };
  const sorted = m => [...(m || [])].sort((a, b) => a[0] - b[0]);
  function headOf(sh, title, from) { for (const [r, row] of sorted(sh.cells)) { if (r < from) continue; for (const [c, v] of sorted(row)) if (title.test(U(v))) return { r, c }; } return null; }
  // the titles stand in the header row, or in the row under it (AMPS, the SAM data); the copies far to the right (the FV TAG tables) are another program's
  function colsOf(sh, h, want) {
    const out = {}, lost = [], end = Math.min(h.c + 60, ...sorted(sh.cells.get(h.r)).filter(([c, v]) => c > h.c && /^(FV TAG|WELL NAME|MANIFOLD)$/.test(U(v))).map(([c]) => c));
    for (const [k, re] of want) {
      let c = 0; for (const r of [h.r, h.r + 1]) { if (c || (r > h.r && !blank(at(sh, r, h.c)))) break; const x = sorted(sh.cells.get(r)).find(([q, v]) => q > h.c && q < end && re.test(U(v))); c = x ? x[0] : 0; }
      if (c) out[k] = c; else lost.push(k);
    }
    return { C: out, lost };
  }
  // the rows under a header, to the first empty name (holes: how many empty ones may stand between two wells) or to the title of the next table
  function rowsOf(sh, h, holes) {
    const out = []; let gap = 0;
    for (let r = h.r + 1; r < h.r + 600; r++) { const n = at(sh, r, h.c); if (blank(n)) { if (out.length && ++gap > (holes || 0)) break; continue; } if (/^(SOURCE WELL|WATER INJECTION|WELL NAME$)/.test(U(n))) break; gap = 0; out.push([r, String(n).trim()]); }
    return out;
  }
  // the causes the report takes (its ADMIN tab, LEVEL 5 TEXT), in its own spelling
  function causesOf(sheets) {
    const sh = sheets.find(s => /^admin$/i.test(String(s.name).trim())), h = sh && headOf(sh, /^LEVEL 5 TEXT$/, 1); if (!h) return [];
    const out = []; let gap = 0; for (let r = h.r + 1; r < h.r + 400 && gap < 4; r++) { const v = at(sh, r, h.c); if (blank(v)) gap++; else { gap = 0; out.push(String(v).trim()); } } return out;
  }
  const lets = AV.lets, causeIn = AV.causeIn;

  /* o = { sheets: the file's (XL.read), name: the file's name, day: the production day (left out: the day before the report's date), S, A (Avocet's list), L, wells, alias, H, now, rot, gasw: [the gas wells' ids], hz2: [the wells whose
     hertz the report writes twice] }
     -> { day, date, blocks: [the ranges to paste], tabs: [{ tab, name col, rows, cells: Map 'r,c' -> { was, now, k, why } }], chg, look: [what he should look at], unread, n: { g, o, y }, lost } */
  function make(o) {
    const { S, L, wells } = o, REP = root.REP, sheets = o.sheets, find = re => sheets.find(s => re.test(String(s.name).trim()));
    const date = REP.fileDate(o.name) || inside(sheets), day = o.day || (date ? L.addDays(date, -1) : null); if (!day) return { err: 'مش عارف تاريخ التقرير: اختار يوم الإنتاج', date };
    const y1 = L.addDays(day, -1), k = AV.kit(Object.assign({}, o, { day, ref: null })), kp = AV.kit(Object.assign({}, o, { day: y1, ref: null })), byName = REP.matcher(wells, o.alias), gas = new Set(o.gasw || []), hz2 = new Set(o.hz2 || []);
    const causes = causesOf(sheets), rot = o.rot ? L.rotOn(o.rot, day) : null, D = S.days[day] || {}, age = d => Math.round((Date.parse(day) - Date.parse(d)) / 864e5);
    const read = id => { const x = (D.r || {})[id]; return x && x.v && L.isDone(x) ? x : null; };
    const RD = `قراية ${dm(day)} من البرنامج`, Y1 = `آخر قراية في البرنامج (${dm(y1)})`;
    const tabs = [], look = [], unread = [], lost = [], blocks = [], seen = new Set(), his = new Set();   // (his: the rows with a test of his own: hours, and no water)
    const note = (tab, ref, n, what, did, todo) => look.push({ tab, ref, n, what, did, todo: todo || '' });

    // one table of the report: its rows, its columns, and what every one of its cells has
    function table(tab, sh, h, want, holes) {
      const { C, lost: l } = colsOf(sh, h, want), t = { tab, sh, h, C, rows: rowsOf(sh, h, holes), cells: new Map(), list: [] }; for (const x of l) if (TITLE[x]) lost.push(`${tab}: ${TITLE[x]}`);
      t.list = Object.values(C); for (const [r] of t.rows) for (const c of t.list) t.cells.set(r + ',' + c, { was: at(sh, r, c), now: at(sh, r, c) });
      tabs.push(t); return t;
    }
    const wide = (t, k0) => { const c = t.C[k0], r = t.h.r; if (!c) return; for (const q of [c + 1, c + 2]) if (blank(at(t.sh, r, q)) && num(at(t.sh, r + 1, q)) != null && !t.list.includes(q)) { t.list.push(q); (t.more = t.more || {})[q] = k0; for (const [y] of t.rows) t.cells.set(y + ',' + q, { was: at(t.sh, y, q), now: at(t.sh, y, q) }); } };
    const cell = (t, r, key) => t.C[key] ? t.cells.get(r + ',' + t.C[key]) : null, val = (t, r, key) => { const x = cell(t, r, key); return x ? x.was : undefined; };
    function put(t, r, c, v, why, kind) { const x = t.cells.get(r + ',' + c); if (!x) return false; if (eq(x.was, v)) { x.now = x.was; x.k = ''; x.why = ''; return false; } x.now = blank(v) ? '' : v; x.k = kind; x.why = why; return true; }
    const set = (t, r, key, v, why, kind) => t.C[key] ? put(t, r, t.C[key], v, why, kind) : false, ref = (t, r, ...ks) => ks.filter(q => t.C[q]).map(q => LT(t.C[q]) + r).join(' , ');

    /* the hours of a row, its status and the cause: the app's stops of the day when it has any (or the hours an approved report set), the turn of an intermittent well; the report's own
       otherwise. A number under 24 the app knows nothing of is his (kept, and shown to him) unless it is the one of a day before, left in the file. */
    function hours(t, r, n, w) {
      const T = t.tab, st0 = String(val(t, r, 'st') == null ? '' : val(t, r, 'st')).trim(), h0 = num(val(t, r, 'hrs')), c0 = String(val(t, r, 'cause') || '').trim(), stop = AV.STOPST.test(st0), run = st0 && !stop ? st0 : AV.RSTAT[w.t] || st0;
      const is = (h, cz, why, kind) => { set(t, r, 'st', h === 0 ? 'SI' : run, why, kind || 'g'); set(t, r, 'hrs', h, why, kind || 'g'); if (cz !== undefined) set(t, r, 'cause', cz, h === 24 ? 'البير شغال 24 ساعة، فمفيش سبب' : why, kind || 'g'); return h; };
      const own = h0 == null ? (stop ? 0 : 24) : Math.max(0, Math.min(24, h0));
      if (gas.has(w.id)) return w.int && rot && !rot.open.includes(w.id) ? 0 : 24;   // its row here stands at SI, 0: its hours are in the report's gas tab
      if (w.int && rot) { const open = rot.open.includes(w.id), h = open ? 12 : 0; return is(h, c0 || causeIn(causes, 'Low Reservoir Pressure/Depleted'), open ? 'بير متقطع: دوره مفتوح 12 ساعة' : 'بير متقطع: دوره مقفول'); }
      if (w.hid) { const v = k.hours({ n }, w); if (!stop && own > 0 && v && v.h === 0) note(T, ref(t, r, 'st', 'hrs'), n, `مكتوب ${st0} و${hrsTxt(own)}، وهو في البرنامج مخفي ومقفول`, 'فضل زي ما هو', 'خليه SI وصفر لو لسه مقفول'); return own; }
      const quiet = String(val(t, r, 'note') || '').trim(); if (quiet && own > 0 && num(val(t, r, 'vol')) === 0) { note(T, ref(t, r, 'hrs', 'vol'), n, `مكتوب ${hrsTxt(own)} والكمية صفر، والكومنت: ${quiet}`, 'الساعات والكمية فضلوا زي ما هم'); his.add(r); return own; }
      const a = k.appHours(w), x = read(w.id), ran = x && num(x.v.SIP) == null;
      if (a.fx || a.h < 24) {
        if (a.h === 0 && own === 0 && stop) return 0;   // shut in both: the row stays, with its cause or without
        let cz = ''; if (a.h < 24) { cz = causeIn(causes, a.c); if (!cz) { cz = c0; note(T, ref(t, r, 'cause'), n, a.c || a.o ? `سبب الوقفة في البرنامج «${[a.c, a.o].filter(Boolean).join(' · ')}»، ومش في قايمة التقرير` : `وقف ${hrsTxt(24 - a.h)} ومفيش سبب مكتوب في البرنامج`, c0 ? 'فضل السبب اللي في التقرير' : 'الخانة فاضية', 'اختار السبب من القايمة'); } }
        return is(a.h, cz, a.fx ? 'الساعات المعتمدة في البرنامج' : a.h === 0 ? 'واقف اليوم كله في البرنامج' : `وقف ${hrsTxt(24 - a.h)} في البرنامج`);
      }
      if (k.blank(w, null)) return own;   // (a well just added: the app knows nothing of it yet)
      if (stop || own === 0) {
        if (ran) { note(T, ref(t, r, 'st', 'hrs'), n, `كان مكتوب ${st0 || '—'} و${hrsTxt(own)}، والفني قراه شغال ${dm(day)} ومفيش وقفة ليه في البرنامج`, `بقى ${run} و24 ساعة`, 'رجّعه لو واقف فعلا'); return is(24, '', 'شغال في البرنامج وليه قراية'); }
        note(T, ref(t, r, 'st', 'hrs'), n, 'واقف في التقرير، ومفيش وقفة ليه في البرنامج ولا قراية', 'فضل زي ما هو', 'سجّل وقفته في البرنامج لو لسه واقف'); return own;
      }
      if (own < 24) {
        const was = Object.keys(S.reps || {}).filter(d => d < day && d >= L.addDays(day, -7)).sort().reverse().find(d => { const q = (S.reps[d].wh || {})[w.id]; return q && q[2] === 'p' && q[0] === own && String(q[1] || '').trim() === c0; }), left = kp.appHours(w).h === own ? y1 : was;
        if (left) return is(24, '', `الـ ${hrsTxt(own)} بتاعت ${dm(left)}، والبير شغال 24 ساعة`, 'o');
        note(T, ref(t, r, 'hrs', 'cause'), n, `مكتوب ${hrsTxt(own)}${c0 ? ' (' + c0 + ')' : ''}، ومفيش وقفة ليه في البرنامج`, 'فضل زي ما كتبت', c0 ? 'اتأكد إنها بتاعت اليوم ده' : 'اختار سبب الوقفة'); return own;
      }
      if (h0 == null) set(t, r, 'hrs', 24, 'شغال ومفيش وقفة ليه في البرنامج', 'g'); if (!st0) set(t, r, 'st', run, 'نوعه في البرنامج', 'g');
      if (c0) set(t, r, 'cause', '', 'البير شغال 24 ساعة، والسبب فاضل من قبل كده', 'o');
      return 24;
    }

    /* one reading: the day's; the day before's when nobody read the well today; an older one only in an empty cell of a running well. conv(v, was): the report's own way of writing it */
    function reading(t, r, n, w, key, F, shut, conv, cols) {
      const c = t.C[key]; if (!c) return null; const was = val(t, r, key), all = [c].concat(cols || []);
      if (shut && AV.RUNNING.has(F)) { for (const q of all) if (num((t.cells.get(r + ',' + q) || {}).was)) put(t, r, q, 0, 'البير واقف اليوم كله', 'g'); return null; }
      const y = k.reading(w, F, shut); if (!y) return null; const d = age(y.d); if (d > 1 && (shut || !blank(was))) return y;
      const v = conv ? conv(y.v, num(was)) : r2(y.v), why = d === 0 ? RD : d === 1 ? Y1 : `آخر قراية في البرنامج: ${dm(y.d)}`, ch = all.map(q => put(t, r, q, v, why, d > 1 ? 'y' : 'g')).some(Boolean);
      if (ch && d > 1) note(t.tab, LT(c) + r, n, `الخانة كانت فاضية، وآخر قراية ${v} من ${dm(y.d)}`, 'اتحطت', 'اتأكد منها');
      const odd = y.r && !y.sip ? k.oddOf(w, y.r, y.d) : {}, f = (ODD[F] || [F]).find(q => odd[q]);
      if (d === 0 && f && !L.devOk(y.r, f) && v === r2(y.v) && (odd[f].typo || odd[f].p == null || Math.abs(odd[f].p) >= 30)) note(t.tab, LT(c) + r, n, `${L.devTxt(f, odd[f])}، والفني مأكدهاش`, `اتحط ${v}`, 'اتأكد منها');
      else if (ch && d === 1 && num(was) > 0 && Math.abs(v - num(was)) > Math.max(50, 0.4 * num(was))) note(t.tab, LT(c) + r, n, `التقرير فيه ${was}، وآخر قراية في البرنامج ${v} (${dm(y1)})`, `اتحط ${v}`, 'رجّع رقم التقرير لو هو الأحدث');
      return y;
    }
    const twice = (id, was, v) => v < 75 && (hz2.has(id) || (was >= 75 && was / v > 1.8 && was / v < 2.2)) ? v * 2 : v;
    const gas3 = (v, was) => { const x = rnd(v, 3); return was != null && Math.abs(was - x) < 0.0011 ? was : x; };
    const pct = (v, was) => was > 0 && was <= 1 && v > 1 ? rnd(v / 100, 4) : r2(v);
    const nobody = (t, r, n, w, h) => { if (h > 0 && !w.hid && !read(w.id)) { const y = k.reading(w, 'WH', false), x = cell(t, r, 'wh'); unread.push({ n, tab: t.tab, r, type: AV.RSTAT[w.t] || w.t, v: x ? x.now : '', from: y && x && x.k ? `آخر قراية في البرنامج، ${dm(y.d)}` : 'زي ما هي في التقرير' }); } };
    // a row that is shut in the report and still has running numbers: they are of another day (or of another row)
    const still = (t, r, keys) => { const s = cell(t, r, 'st'), h = cell(t, r, 'hrs'); if (!s || !h || !AV.STOPST.test(String(s.now || '').trim()) || num(h.now)) return; for (const q of keys) { const x = cell(t, r, q); if (x && num(x.now)) set(t, r, q, '', 'البير واقف، والرقم فاضل من قبل كده', 'o'); } };
    const unknown = (t, r, n) => { const h = num(val(t, r, 'hrs')); if (h > 0) note(t.tab, ref(t, r, 'st'), n, 'مش موجود في البرنامج، فمفيش ليه قرايات', 'الصف فضل زي ما هو'); };

    // ---- WELL DATA
    const wd = find(/^well data$/i), hd = wd && headOf(wd, /^WELL NAME$/, 1); if (!hd) return { err: 'الملف ده مش تقرير الإنتاج: مفيش فيه تابة WELL DATA', date, day };
    const RUNK = ['gas', 'run', 'inf', 'fill', 'amp', 'hz'];
    const W = table('WELL DATA', wd, hd, WD, 2), WATER = t => t === 'WIW' || t === 'WSW';
    for (const [r, n] of W.rows) {
      const w = byName(n); if (!w || WATER(w.t) || !OF[w.t]) { if (!w) unknown(W, r, n); still(W, r, RUNK); continue; } seen.add(w.id);   // (an old oil well's name that is a water well now: its row here is history)
      const st = String(val(W, r, 'st') || '').trim(), rt = /^LIFT$/i.test(st) ? 'PL' : REP.TYPE[U(st)], stop = AV.STOPST.test(st), h = hours(W, r, n, w), shut = h === 0, f = OF[w.t];
      if (rt && rt !== w.t && !(rt === 'NF' && w.t === 'PL') && !w.hid) note('WELL DATA', ref(W, r, 'st'), n, `نوعه في التقرير ${st} وفي البرنامج ${AV.RSTAT[w.t]}`, 'فضل زي ما هو', 'صحّح الغلط فيهم');
      const y = {}; for (const key of ['gas', 'wh', 'fl', 'cs', 'run', 'inf', 'fill', 'amp', 'hz']) {
        if (f[key]) y[key] = reading(W, r, n, w, key, f[key], shut, key === 'gas' ? gas3 : key === 'fill' ? pct : key === 'hz' ? (v, was) => twice(w.id, was, r2(v)) : null);
        else if (num(val(W, r, key)) && (rt === w.t || stop) && !w.hid) set(W, r, key, '', `مش من قرايات النوع ده (${AV.RSTAT[w.t]})`, 'o');
      }
      still(W, r, RUNK); nobody(W, r, n, w, h); if (!w.hid && !shut && num(cell(W, r, 'wh') && cell(W, r, 'wh').now) === 0) note('WELL DATA', ref(W, r, 'wh'), n, 'شغال والضغط صفر، ومفيش قراية جديدة ليه', 'فضل زي ما هو', 'اكتب الضغط');
    }
    // numbers under the last well, with no name: nothing pasted takes them away
    { const last = W.rows.length ? W.rows[W.rows.length - 1][0] : 0, s = []; for (let r = last + 1; r <= last + 12; r++) for (const c of W.list.slice().sort((a, b) => a - b)) if (num(at(wd, r, c))) s.push(LT(c) + r); if (s.length) note('WELL DATA', s.join(' , '), '(من غير اسم بير)', 'أرقام تحت آخر بير في الجدول', 'مش بتتشال باللزق', 'امسحها بإيدك'); }

    // ---- WATER FLOOD WELLS: the injectors, then the source wells
    const wf = find(/water\s*flood/i), h1 = wf && headOf(wf, /^WELL NAME$/, 1);
    if (h1) {
      const I = table('WATER FLOOD WELLS', wf, h1, WI.concat([['note', /^COMMENTS?$/]])), vols = new Map(); if (I.C.note) { I.list = I.list.filter(c => c !== I.C.note); }
      for (const [r, n] of I.rows) {
        const w = byName(n); if (!w) { unknown(I, r, n); continue; } if (w.t !== 'WIW') continue; seen.add(w.id);
        const h0 = num(val(I, r, 'hrs')), was = val(I, r, 'vol'), h = hours(I, r, n, w), shut = h === 0;
        if (shut) { if (num(was)) set(I, r, 'vol', 0, 'البير واقف اليوم كله', 'g'); }
        else if (!w.hid && !his.has(r)) {   // the day's water: its rate for the hours it injected
          const y = k.reading(w, 'INJ', false), d = y ? age(y.d) : 99, full = h === 24 ? '' : ` (${r2(y ? y.v : 0)} × ${hrsTxt(h)})`;
          if (y && (d <= 1 || blank(was))) { set(I, r, 'vol', Math.round(y.v * h / 24), (d === 0 ? RD : d === 1 ? Y1 : `آخر قراية في البرنامج: ${dm(y.d)}`) + full, d > 1 ? 'y' : 'g'); if (d === 0 && y.v % 50) vols.set(y.v, (vols.get(y.v) || []).concat([[r, n]])); }
          else if (num(was) > 0 && h0 > 0 && h0 !== h) { set(I, r, 'vol', Math.round(num(was) * h / h0), `مفيش قراية: نفس معدل التقرير في ${hrsTxt(h)}`, 'g'); note(I.tab, ref(I, r, 'vol'), n, `مفيش قراية ${dm(day)}، والساعات اتغيرت من ${h0} لـ ${h}`, 'اتحسبت بنفس المعدل', 'اتأكد منها'); }
        }
        const a = reading(I, r, n, w, 'wh', 'WH', shut), b = reading(I, r, n, w, 'cs', 'CSGP', shut);
        if (a && b && a.d === day && b.d === day && a.v > 0 && a.v === b.v) note(I.tab, ref(I, r, 'cs'), n, `الكيسنج ${b.v} زي الـ WHIP بالظبط`, 'اتحطت قراية الفني', 'اتأكد منه');
        nobody(I, r, n, w, h);
      }
      for (const [v, l] of vols) if (l.length > 1) note(I.tab, l.map(([r]) => ref(I, r, 'vol')).join(' , '), l.map(x => x[1]).join(' و '), `نفس المعدل بالظبط (${v})`, 'اتحطت قراية الفني', 'اتأكد إن واحد منهم مش غلط');
      const h2 = headOf(wf, /^WELL NAME$/, h1.r + 1);
      if (h2) {
        const Q = table('WATER FLOOD WELLS', wf, h2, WS); wide(Q, 'amp'); const more = Object.keys(Q.more || {}).map(Number), fl = colsOf(wf, h2, [['fh', /^FLUSH HRS/], ['fb', /^FLUSH BWPD/]]).C;
        for (const [r, n] of Q.rows) {
          const w = byName(n); for (const [q, u] of [['fh', 'ساعة'], ['fb', 'برميل']]) { const v = fl[q] && num(at(wf, r, fl[q])); if (v > 0) note(Q.tab, LT(fl[q]) + r, n, `مكتوب ${v} ${u} Flush`, 'متغيرتش', `خليها صفر لو مفيش Flush يوم ${dm(day)}`); }
          if (!w) { unknown(Q, r, n); continue; } if (w.t !== 'WSW') continue; seen.add(w.id);
          const h = hours(Q, r, n, w), shut = h === 0; reading(Q, r, n, w, 'wh', 'WH', shut); reading(Q, r, n, w, 'fl', 'FLP', shut); reading(Q, r, n, w, 'cs', 'CSGP', shut);
          reading(Q, r, n, w, 'amp', 'AMP', shut, null, more); reading(Q, r, n, w, 'hz', 'HZ', shut, (v, was) => twice(w.id, was, r2(v))); nobody(Q, r, n, w, h);
        }
        // his own number of the water unit: a day's figure that stays in the file, so what the app has is put beside it
        const us = wells.filter(w => w.t === 'WTU' && !w.hid), u = headOf(wf, /^WTU$/, h2.r); const v = u && num(at(wf, u.r + 1, u.c));
        if (us.length && v != null) { let s = 0, any = false; for (const w of us) { const y = k.reading(w, 'WRATE'), h = k.appHours(w).h; if (h === 0) any = true; else if (y && age(y.d) <= 1) { s += y.v * h / 24; any = true; } } if (any && Math.abs(Math.round(s) - v) > Math.max(50, 0.05 * v)) note(Q.tab, LT(u.c) + (u.r + 1), 'WTU', `مكتوب ${v}، وفي البرنامج ${Math.round(s) || 'واقفة'}`, 'متغيرتش', 'صحّحها: بتدخل في مية آبار المصدر'); }
      }
    }
    // ---- MANIFOLDS: the lines tied to the app's points (Avocet's list has the same names)
    const mf = find(/^manifolds?$/i), h3 = mf && headOf(mf, /^MANIFOLD$/, 1), A = o.A || {};
    if (h3 && A.mfd) {
      const M = table('MANIFOLDS', mf, h3, [['prs', /^PRESS/]]), by = new Map(A.mfd.rows.map(m => [lets(m.n), m]));
      for (const [r, n] of M.rows) { const m = by.get(lets(n)), x = m && m.p ? k.mfdReading(m.p, m.l) : null; if (!x || age(x.d) > 1) continue; const was = val(M, r, 'prs');
        if (set(M, r, 'prs', r2(x.v), age(x.d) === 0 ? RD : Y1, 'g') && num(was) > 0 && Math.abs(x.v - num(was)) > Math.max(50, 0.4 * num(was))) note('MANIFOLDS', ref(M, r, 'prs'), n, `كان ${was} وبقى ${r2(x.v)}${age(x.d) ? ` (قراية ${dm(y1)})` : ''}`, 'اتحطت قراية الفني', 'اتأكد منها'); }
    }
    { const none = wells.filter(w => !w.hid && w.t !== 'WTU' && !gas.has(w.id) && !seen.has(w.id)).map(w => w.n); if (none.length) note('', '', none.join(', '), 'في البرنامج ومش في صفوف التقرير', 'مش طالعين هنا', 'ضيفهم في التقرير لو ناقصين'); }

    // ---- the blocks to paste: the columns that stand beside each other, over all the rows of their table; the source wells' status only when one of them changed
    const chg = [], n = { g: 0, o: 0, y: 0 };
    for (const t of tabs) {
      const cs = t.list.slice().sort((a, b) => a - b).filter(c => c !== t.C.note), g = []; for (const c of cs) if (g.length && c === g[g.length - 1][1] + 1) g[g.length - 1][1] = c; else g.push([c, c]);
      if (!t.rows.length) continue; const a = t.rows[0][0], z = t.rows[t.rows.length - 1][0], key = c => Object.keys(t.C).find(q => t.C[q] === c) || (t.more || {})[c];
      for (const [p, q] of g) { const ks = []; for (let c = p; c <= q; c++) if (!ks.includes(key(c))) ks.push(key(c)); if (t.C.amp && !t.C.gas && ks.join() === 'st' && !t.rows.some(([r]) => (cell(t, r, 'st') || {}).k)) continue; blocks.push({ tab: t.tab, r0: a, r1: z, c0: p, c1: q, keys: ks, src: t.C.amp && !t.C.gas ? 1 : 0, inj: t.C.vol ? 1 : 0 }); }
      for (const [r, name] of t.rows) for (const c of cs) { const x = t.cells.get(r + ',' + c); if (!x.k) continue; n[x.k]++; chg.push({ tab: t.tab, n: name, r, c, was: x.was, now: x.now, why: x.why, k: x.k, col: TITLE[key(c)] }); }
    }
    return { day, date, name: o.name, causes, blocks, tabs, chg, look, unread, n, lost, open: L.dayWindow(day, o.H)[1] > o.now, now: o.now };
  }
  // the date inside the report when its name has none: WELL DATA's own (row 1), a day's number
  function inside(sheets) { const sh = sheets.find(s => /^well data$/i.test(String(s.name).trim())), row = sh && sh.cells.get(1), x = row && sorted(row).map(y => y[1]).find(v => typeof v === 'number' && v > 40000 && v < 60000); return x ? root.REP.serialDay(x) : ''; }

  // ================= the workbook =================
  const G = 'CDEFD3', O = 'FFD9A6', Y = 'FFF3A3', HD = '0F5C57', FILL = { g: G, o: O, y: Y }, hd = v => ({ v, s: { z: 10, b: 1, c: 'FFFFFF', f: HD, h: 'center', w: 1 } });
  const LABEL = { 'st,hrs': 'الحالة والساعات', 'st,hrs,cause': 'الحالة والساعات والسبب', 'cause,gas': 'سبب الوقفة والجاز', 'wh,fl,cs': 'الضغوط', 'run,inf,fill': 'السام (Runtime و Inf Prod و Fillage)', 'amp,hz': 'الأمبير والهرتز', vol: 'كمية الحقن', 'wh,cs': 'الضغوط', 'wh,fl,cs,amp,hz': 'الضغوط والأمبير والهرتز', hrs: 'الساعات', cause: 'سبب الوقفة', st: 'الحالة', prs: 'الضغوط' };
  const rng = b => `${LT(b.c0)}${b.r0}:${LT(b.c1)}${b.r1}`, q1 = s => `'${String(s).replace(/'/g, "''")}'`;
  function book(res, o) {
    const L = o.L, sheets = [], rd = L.addDays(res.day, 1), base = { z: 10 }, line = { z: 10, bl: 'thin', br: 'thin', bt: 'thin', bb: 'thin', h: 'center' }, ar = { z: 10, h: 'right', w: 1, rl: 1 };
    const asked = new Set(); for (const x of res.look) if (x.todo) for (const c of String(x.ref).split(' , ')) asked.add(x.tab + '|' + c);
    const byTab = new Map(); for (const t of res.tabs) (byTab.get(t.tab) || byTab.set(t.tab, []).get(t.tab)).push(t);
    for (const [tab, ts] of byTab) {
      const rows = [], bl = res.blocks.filter(b => b.tab === tab), put = (r, c, v) => { while (rows.length < r) rows.push([]); const x = rows[r - 1]; while (x.length < c) x.push(''); x[c - 1] = v; }, W = [], heights = {};
      for (const t of ts) {
        put(t.h.r, t.h.c, hd(tab === 'MANIFOLDS' ? 'MANIFOLD' : 'WELL NAME')); heights[t.h.r - 1] = 32; W[t.h.c - 1] = tab === 'MANIFOLDS' ? 38 : 20;
        for (const b of bl) for (let c = b.c0; c <= b.c1; c++) { const k = Object.keys(t.C).find(q => t.C[q] === c) || (t.more || {})[c]; if (!k) continue; if (t.rows[0] && b.r0 === t.rows[0][0]) put(t.h.r, c, hd(TITLE[k] + ((t.more || {})[c] ? ' ' + (c - t.C.amp + 1) : ''))); W[c - 1] = Math.max(W[c - 1] || 0, k === 'cause' ? 34 : k === 'vol' ? 12 : 10); }
        for (const [r, n] of t.rows) put(r, t.h.c, { v: n, s: { z: 10, b: 1 } });
        for (const b of bl) { if (!t.rows[0] || b.r0 !== t.rows[0][0]) continue; const nm = new Set(t.rows.map(x => x[0]));
          for (let r = b.r0; r <= b.r1; r++) for (let c = b.c0; c <= b.c1; c++) {
            const x = nm.has(r) ? t.cells.get(r + ',' + c) : null, v = x ? x.now : at(t.sh, r, c), s = Object.assign({}, line, x && x.k ? { f: FILL[x.k] } : {}, asked.has(tab + '|' + LT(c) + r) ? { f: Y } : {});   // (a row with no name inside the block: as the report has it)
            if (c === b.c0) s.bl = 'medium'; if (c === b.c1) s.br = 'medium'; if (r === b.r0) s.bt = 'medium'; if (r === b.r1) s.bb = 'medium';
            if (t.C.gas === c) s.n = '0.000'; if (t.C.fill === c && typeof v === 'number' && v > 0 && v <= 1) s.n = '0%'; put(r, c, { v: blank(v) ? '' : v, s });
          } }
      }
      const w = []; for (let i = 0; i < Math.max(...rows.map(r => r.length), 1); i++) w.push(W[i] || 3);
      const t0 = ts[0]; sheets.push({ name: tab, rows, widths: w, rtl: false, head: -1, filter: false, heights, freeze: { r: t0.rows[0] ? t0.rows[0][0] - 1 : 0, c: t0.h.c } });
    }
    // ---- the first tab: what this is, how to paste it, a line for each block that selects it when pressed
    const f = [], merges = [], links = [], heights = {}, one = (v, s, h, fill) => { f.push([{ v, s: Object.assign({}, ar, s, fill ? { f: fill } : {}) }]); const r = f.length; merges.push(`A${r}:E${r}`); if (h) heights[r - 1] = h; };
    const t = new Date(res.now), hm = `${t.getHours() % 12 || 12}:${String(t.getMinutes()).padStart(2, '0')} ${t.getHours() < 12 ? 'صباحًا' : t.getHours() < 18 ? 'نهارًا' : 'مساءً'}`;
    one(`داتا تقرير ${String(res.name || '').replace(/\.[a-z]+$/i, '')} (يوم إنتاج ${dm(res.day)}${res.open ? `، لحد الساعة ${hm}` : ''})`, { z: 14, b: 1 }, 28);
    one('كل خانة هنا في نفس مكانها في التقرير اللي اخترته. الخانة اللي ليها قراية جديدة اتحدّثت، والباقي فيه رقم التقرير زي ما هو، فتقدر تلزق البلوك كله مرة واحدة.', {}, 34);
    one('الطريقة: دوس على البلوك (بيتحدد لوحده) وبعدها Ctrl+C. في التقرير قف على الخانة المكتوبة، وبعدها Paste Special واختار Values. متعلّمش على Skip blanks، عشان فيه خانات غلط لازم تفضى.', { b: 1 }, 50, Y);
    f.push([], ['#', 'البلوك (دوس هنا)', 'التابة', 'قف في التقرير على خانة', 'فيه إيه'].map(hd));
    res.blocks.forEach((b, i) => {
      const r = rng(b), lab = LABEL[b.keys.join()] || b.keys.map(k => TITLE[k]).join(' و '), s = { z: 10, h: 'center', bb: 'thin' };
      f.push([{ v: i + 1, s }, { v: r, s: { z: 11, b: 1, c: '0B5394', u: 1, h: 'center', bb: 'thin' } }, { v: b.tab, s }, { v: r.split(':')[0], s }, { v: (b.src ? 'آبار المصدر: ' : b.inj ? 'آبار الحقن: ' : '') + lab, s: Object.assign({ rl: 1 }, s) }]); links.push([`B${f.length}`, `${q1(b.tab)}!${r}`]); heights[f.length - 1] = 20;
    });
    f.push([], []);
    for (const [c, x] of [[G, `أخضر: من البرنامج (${res.n.g} خانة)`], [O, `برتقاني: غلطة كانت في التقرير واتصلحت (${res.n.o} خانة)`], [Y, 'أصفر: محتاج تبص عليه، وتفاصيله في تابة «راجع دول»']]) { f.push([{ v: '', s: { z: 10, f: c } }, { v: x, s: ar }]); merges.push(`B${f.length}:E${f.length}`); }
    f.push([]); one('مش موجود هنا عن قصد: التشوك زي ما هو في التقرير. وعمود BWPD لآبار المصدر معادلات، بيتحسب لوحده من آبار الحقن.', {}, 34);
    if (res.open) one(`اليوم لسه مخلصش: البير الواقف دلوقتي محسوب واقف لحد ${o.H} الصبح. لو حاجة اتغيرت بالليل، طلّع الملف تاني.`, {}, 34);
    if (res.lost.length) one(`أعمدة مش موجودة في الملف، فمش طالعة هنا: ${res.lost.join('، ')}`, { b: 1 }, 34, Y);
    sheets.unshift({ name: 'ابدأ من هنا', rows: f, widths: [6, 44, 26, 30, 34], head: -1, filter: false, grid: false, freeze: { r: 0, c: 0 }, merges, links, heights });
    // ---- what to look at, the wells nobody read, what changed
    const isAr = v => typeof v === 'string' && /[\u0600-\u06ff]/.test(v), cl = (v, fl) => ({ v: v == null ? '' : v, s: Object.assign({ z: 10, w: 1, bb: 'thin' }, isAr(v) ? { h: 'right', rl: 1 } : { h: 'center' }, fl ? { f: fl } : {}) });
    const list = (name, head, rows, widths) => sheets.push({ name, rows: [head.map(hd), ...rows], widths, head: -1, filter: false, freeze: { r: 1, c: 0 } });
    list('راجع دول', ['التابة', 'الخانة', 'البير', 'المشكلة', 'اتعمل إيه', 'المطلوب منك'], res.look.map(x => [cl(x.tab), cl(x.ref, x.todo ? Y : ''), cl(x.n), cl(x.what), cl(x.did), cl(x.todo || 'مفيش')]), [22, 24, 28, 56, 34, 44]);
    list(`مفيش قراية ${dm(res.day)}`, ['البير', 'التابة', 'الصف', 'النوع', 'الضغط اللي في الداتا', 'منين'], res.unread.map(x => [cl(x.n), cl(x.tab), cl(x.r), cl(x.type), cl(x.v), cl(x.from)]), [22, 24, 10, 10, 20, 38]);
    const w = v => blank(v) ? 'فاضية' : typeof v === 'number' ? rnd(v, 3) : v;
    list('اللي اتغير', ['التابة', 'البير', 'الخانة', 'العمود', 'كان في التقرير', 'بقى', 'ليه'], res.chg.map(x => [cl(x.tab), cl(x.n), cl(LT(x.c) + x.r), cl(x.col), cl(w(x.was)), cl(w(x.now), FILL[x.k]), cl(x.why)]), [22, 26, 10, 20, 28, 28, 56]);
    return sheets;
  }
  const api = { make, book, causesOf, LT, dm };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.REPFILL = api;
})(typeof self !== 'undefined' ? self : this);
