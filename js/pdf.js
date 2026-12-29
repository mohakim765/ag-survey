/* Daily survey sheet as PDF, drawn like the paper sheet. Pages are drawn on a canvas (so Arabic names render
   correctly) and wrapped as JPEG images in a minimal PDF. */
(function (root) {
  'use strict';
  const W = 1240, H = 1754, M = 46; // A4 at 150 dpi

  function pdfFromJpegs(pages) {
    const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
    const push = b => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); len += u.length; };
    const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const n = pages.length, kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
    pages.forEach((p, i) => {
      const pg = 3 + i * 3, ct = pg + 1, im = pg + 2, cs = `q 595.28 0 0 841.89 0 0 cm /Im0 Do Q`;
      obj(pg, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`));
      obj(ct, () => push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
      obj(im, () => { push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`); push(p.jpeg); push('\nendstream'); });
    });
    const xref = len, total = 3 + n * 3;
    let x = `xref\n0 ${total}\n0000000000 65535 f \n`; for (let i = 1; i < total; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    push(x + `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(len); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }

  /* ---------------- the daily survey sheet of one area: one page, two when there is a lot to say ----------------
     Nothing is written twice: the diesel is the box next to each well (every tank, those of no well too, is on the diesel sheet: app.js dieselImage), a stop is in
     Downtime only when it began or ended that day, and a well shut in since before that day is not on the sheet, unless somebody read it that day.
     sheetData says WHAT is on the sheet (plain data), sheetDraw puts it on pages of a given density, sheetPages picks the largest text that fits one page,
     else the largest that fits two. */
  const SHEET_TYPES = ['NF', 'PL', 'ESP', 'SRP', 'WSW', 'WIW', 'GL', 'WTU'];
  const SHEET_NAME = { NF: 'Natural Flow', PL: 'Plunger Lift', ESP: 'ESP', SRP: 'SRP', WSW: 'Water Source', WIW: 'Water Injection', GL: 'Gas Lift', WTU: 'Water Treatment' };
  const PUMP = [['WHP', 'WHP'], ['FLP', 'FLP'], ['CSGP', 'CSGP'], ['CSG', 'CSG', 1.1], ['Amp', 'AMP'], ['Hz', 'HZ'], ['PI', 'PI'], ['PD', 'PD'], ['Ti', 'TI'], ['Tm', 'TM']];
  const SHEET_COLS = {
    NF: [['WHP', 'WHP'], ['FLP', 'FLP'], ['CSGP', 'CSGP'], ['P. Choke', 'CHK'], ['SCSSSV', 'SSSV'], ['SSV', 'SSV']],
    PL: [['WHP', 'WHP'], ['FLP', 'FLP'], ['CSGP', 'CSGP']],
    ESP: PUMP, WSW: PUMP,
    SRP: [['WHP', 'WHP'], ['FLP', 'FLP'], ['CSGP', 'CSGP'], ['CSG', 'CSG', 1.1], ['Run %', 'RUN'], ['Sam rate', 'INFO', 1.2], ['Fillage', 'FILL', 1.1], ['SPM', 'PSPD'], ['Peak', 'PEAK', 1.1], ['Min', 'MINL'], ['Fluid', 'FLD']],
    WIW: [['WHIP', 'WHIP'], ['FLP', 'FLP'], ['CSGP', 'CSGP'], ['CSG', 'CSG'], ['Inj. Rate', 'INJ'], ['Target', 'tg']],
    GL: [['WHIP', 'WHIP'], ['FLP', 'FLP'], ['DS', 'DS'], ['US', 'US'], ['Diff', 'DIFF'], ['Temp', 'TEMP'], ['Gas Inj.', 'q', 1.1], ['Target', 'tg', 1.1], ['Metering', 'm', 1.6]],
    WTU: [['Rate BWPD', 'WRATE', 1.3], ['Pressure', 'PRS'], ['Turbidity', 'TURB'], ['Hz', 'HZ'], ['Oil in water', 'OIW', 1.3], ['TSS', 'TSS']],
  };
  function sheetData(S, seed, wells, L, aid, day, now) {
    const a = seed.areas.find(x => x.id === aid), D = S.days[day] || { r: {}, d: {}, p: {} }, h = S.cfg.prodDayStart, C = D.c || {};
    const [s0, e0] = L.dayWindow(day, h), endT = Math.min(e0, now);
    // (a hidden well is on the sheet only when it was read that day and it runs: Avocet has it running (w.run), or somebody said this week that it was opened. What is
    // written on a shut one is its shut-in pressure, for the engineer)
    const opened = w => !w.int && !!D.r[w.id] && !S.dt.some(x => x.w === w.id && x.s <= endT && (x.e == null || x.e > endT)) && (!!w.run || S.dt.some(x => x.w === w.id && x.e != null && x.e <= endT && x.e >= s0 - 7 * 864e5 && !(x.src === 'wsrc' && !x.own)));
    const ws = wells.filter(w => w.a === aid && (!w.hid || opened(w))).sort((x, y) => x.o - y.o), byId = new Map(ws.map(w => [w.id, w]));
    const tanks = seed.tanks.filter(t => t.a === aid), tv = t => D.d[t.id] ? D.d[t.id].v : '', low = v => { const x = L.toNum(v); return x != null && x < S.cfg.dieselMin; };
    const ops = new Set(); for (const w of ws) for (const r of [D.r[w.id], C[w.id]]) if (r && r.byn) ops.add(r.byn); for (const t of tanks) if (D.d[t.id] && D.d[t.id].byn) ops.add(D.d[t.id].byn);
    const pl = (S.plan || {})[day + '|' + aid]; if (pl) for (const n of pl.staff) ops.add(String(n).split(' · ')[0]);
    const num = v => { if (v == null || v === '') return ''; const x = L.toNum(v); return x == null ? String(v) : String(Math.round(x * 1000) / 1000); };
    const has = w => { const r = D.r[w.id]; return !!r && Object.values(r.v || {}).some(x => x !== '' && x != null); };
    const openAt = w => S.dt.find(x => x.w === w.id && x.s <= endT && (x.e == null || x.e > endT));
    // shut in since before this day and not back: it has a row only when somebody read it today
    const shut = new Map(); for (const w of ws) { const e = openAt(w); if (e && e.s < s0) shut.set(w.id, e); }
    const dsl = w => { const v = tanks.filter(t => t.w.includes(w.id)).map(tv).filter(x => x !== ''); return v.length ? { t: v.map(num).join('-'), warn: v.some(low) } : ''; };
    // a stopped well's shut-in pressure: in the pressure's box («1300 SI»), or beside the status when the well has a running pressure of the same day
    const sip = w => num(((D.r[w.id] || {}).v || {}).SIP), run = w => { const v = (D.r[w.id] || {}).v || {}; return num(v[w.t === 'GL' || w.t === 'WIW' ? 'WHIP' : 'WHP']); };
    const status = w => { if (shut.has(w.id)) return { t: 'Shut-in', down: true }; if (openAt(w)) return { t: 'Down' + (sip(w) && run(w) ? ` SI ${sip(w)}` : ''), down: true }; const u = L.uptime(S.dt, w.id, day, h, now, L.hfixOf(S, day, w.id)); return u.down > 0 ? { t: `On ${u.up}h`, warn: true } : ''; };
    const csg = v => v === 'F' ? 'Flare' : v === 'P' ? 'Prod.' : v === 'C' ? 'Closed' : '';
    const tables = [];
    for (const t of SHEET_TYPES) {
      const list = ws.filter(w => w.t === t && !(shut.has(w.id) && !has(w))); if (!list.length) continue;
      const withD = list.some(w => tanks.some(x => x.w.includes(w.id))), cols = SHEET_COLS[t].filter(([, k]) => !(L.TYPES[t].opt || []).includes(k) || L.fieldsOf(t, S.cfg).includes(k)).concat(withD ? [['Diesel %', 'dsl', 1.3]] : [], [['Status', 'st', 1.4]]);
      tables.push({ n: SHEET_NAME[t], cols: cols.map(([hh, k, w]) => ({ h: hh, k, w: w || 1 })), rows: list.map(w => {
        const r = D.r[w.id], v = r ? r.v : {}; w = L.wAt(w, r);
        return [w.n].concat(cols.map(([, k]) => {
          if (k === 'st') return status(w); if (k === 'dsl') return dsl(w); if (k === 'CSG') return csg(v.CSG); if (k === 'tg') return num(w.tg); if (k === 'm') return w.m || (w.k ? 'Orifice' : '');
          if (k === 'q') { const q = L.gasValue(w, v); if (q == null) return ''; const g = L.gasDiff(w, q, S.cfg.gasDiffPct); return { t: q.toFixed(3), warn: !!(g && g.bad) }; }
          if (k === 'INJ' && w.tg > 0) { const x = L.toNum(v.INJ); return x == null ? '' : { t: String(x), warn: x < 0.8 * w.tg }; }
          if ((k === 'WHP' || k === 'WHIP') && sip(w) && num(v[k]) === '') return sip(w) + ' SI';
          return num(v[k]);
        }));
      }) });
    }
    // the manifolds: the oil ones, the water ones, then the rest, each kind under its own title; a line for a point, a column for a header; a point with one reading takes the
    // whole width of the columns
    const kn = p => { const i = MKIND.findIndex(k => k[0] === p.kind); return i < 0 ? MKIND.length : i; }, pts = seed.points.filter(p => p.a === aid).sort((x, y) => kn(x) - kn(y) || x.o - y.o), letters = [...new Set(pts.flatMap(p => p.h).filter(x => /^[A-Z]$/.test(x)))].sort();
    const Y = S.days[L.addDays(day, -1)] || {}, pv = (p, hd) => { const f = Q => { const x = (Q.p || {})[p.id]; return x ? num(x.h[hd || '-']) : ''; }; return { t: f(D), y: f(Y) }; };   // y: yesterday's
    const mfd = { letters, rows: pts.map(p => Object.assign({ k: kn(p) }, p.h.every(x => /^[A-Z]$/.test(x)) ? { n: p.n, v: letters.map(l => p.h.includes(l) ? pv(p, l) : null) } : { n: p.n + (p.h[0] ? ` (${p.h[0]})` : ''), v: [Object.assign(pv(p, p.h[0]), { span: Math.max(1, letters.length) })] })) };
    // the stops that began or ended this day
    const hm = ts => ts >= s0 && ts < e0 ? L.hhmm(ts) : L.stamp(ts).slice(5, 10).split('-').reverse().join('/') + ' ' + L.hhmm(ts);
    const down = S.dt.filter(e => byId.has(e.w) && e.s < e0 && e.s <= now && (e.s >= s0 || (e.e != null && e.e > s0 && e.e <= endT))).sort((x, y) => x.s - y.s)
      .map(e => ({ n: byId.get(e.w).n, from: hm(e.s), to: e.e != null && e.e <= endT ? hm(e.e) : 'still down', open: e.e == null || e.e > endT, hrs: String(Math.round((Math.min(e.e == null ? endT : e.e, endT) - Math.max(e.s, s0)) / 36e4) / 10), r: e.r || '', o: e.o || '' }));
    const chem = []; for (const w of ws) for (const code of (w.ch || []).filter(L.isDataChem)) {
      const x = C[w.id] || {}, g = p => (x[p] || {})[code] ?? '', v = L.toNum(g('v')); if (shut.has(w.id) && !['v', 'f', 'dr', 'rt'].some(p => g(p) !== '')) continue;
      chem.push([w.n, L.CHEM_N[code] || code, v == null ? '' : { t: v + '%', warn: v < L.chemMin(S.cfg, code) }, num(g('dr')), num(g('rt') !== '' ? g('rt') : (w.cr || {})[code]), String(g('f'))]); }
    const KN = { W: 'Water', D: 'Diesel' }, sm = S.samples.filter(s => s.day === day && s.w && byId.has(s.w)).sort((x, y) => x.ts - y.ts).map(s => [byId.get(s.w).n, KN[s.kind] || 'Oil', L.sampleHM(s, S.cfg && S.cfg.prodDayStart), s.byn || '']);
    const [y, m, dd] = day.split('-').map(Number);
    return { area: a.full, areaAr: a.n, id: aid, day, date: new Date(y, m - 1, dd, 12).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), from: String(h).padStart(2, '0') + ':00', ops: [...ops],
      tables, mfd, down, chem, samples: sm, notes: ws.filter(w => D.r[w.id] && D.r[w.id].n).map(w => [w.n, D.r[w.id].n]) };
  }

  const MKIND = [['مانيفولد زيت', 'Oil manifolds', '#eadfcb'], ['مانيفولد مية', 'Water manifolds', '#cfe4f5'], ['مانيفولد جاز', 'Gas manifolds', '#e4e0ee'], ['مانيفولد Gas Lift', 'Gas lift manifolds', '#e4e0ee'], ['خط', 'Lines', '#e3e8e8']];   // [the kind of a point, its title on the sheet, its colour]
  const SCALE = 1.6, INK = '#14191d', GRID = '#8b969b', DIM = '#56636a', AR = /[؀-ۿ]/;
  let MCTX = null;   // a small canvas only to measure texts
  // o = { rh: height of a row, fs: size of the text, two: the comments in two columns }; dry: only count the pages
  function sheetDraw(X, o, dry) {
    const { rh, fs } = o, TW = W - 2 * M, GAP = 16, HALF = (TW - GAP) / 2, LH = Math.round(fs * 1.35), pages = [];
    if (!MCTX) MCTX = document.createElement('canvas').getContext('2d');
    let ctx = MCTX, n = 0, y = M;
    const font = (w, z) => `${w} ${z}px system-ui, "Noto Sans Arabic", Arial, sans-serif`;
    const mw = (t, w, z) => { MCTX.font = font(w, z); return MCTX.measureText(String(t)).width; };
    const text = (t, x, yy, q) => { if (dry || t === '') return; ctx.font = font(q.w || 400, q.z || fs); ctx.fillStyle = q.c || INK; const r = AR.test(t); ctx.direction = r ? 'rtl' : 'ltr'; ctx.textAlign = q.a || 'left'; ctx.fillText(t, x, yy); };
    const rect = (x, yy, w, h, f) => { if (dry || !f) return; ctx.fillStyle = f; ctx.fillRect(x, yy, w, h); };
    const box = (x, yy, w, h) => { if (dry) return; ctx.strokeStyle = GRID; ctx.lineWidth = 1; ctx.strokeRect(x, yy, w, h); };
    const wrap = (t, w, wt, z) => { const out = []; let l = ''; for (const q of String(t).split(/\s+/)) { const m = l ? l + ' ' + q : q; if (l && mw(m, wt, z) > w) { out.push(l); l = q; } else l = m; } if (l) out.push(l); return out; };
    const cut = (t, w, wt, z) => { t = String(t); if (mw(t, wt, z) <= w) return t; while (t.length > 1 && mw(t + '…', wt, z) > w) t = t.slice(0, -1); return t + '…'; };
    function newPage() {
      n++; y = M;
      if (!dry) { const c = document.createElement('canvas'); c.width = Math.round(W * SCALE); c.height = Math.round(H * SCALE); ctx = c.getContext('2d'); ctx.scale(SCALE, SCALE); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.textBaseline = 'middle'; pages.push(c); }
      if (n === 1) {
        text(X.area, M, y + 15, { w: 800, z: 27 }); text(X.areaAr, M + mw(X.area, 800, 27) + 16 + mw(X.areaAr, 700, 22), y + 15, { w: 700, z: 22, c: DIM, a: 'right' });
        text(X.date, W - M, y + 11, { w: 700, z: 20, a: 'right' }); text('from ' + X.from, W - M, y + 35, { z: 15, c: DIM, a: 'right' });
        text('Survey by:', M, y + 43, { z: 16, c: DIM }); let x = M + mw('Survey by:', 400, 16) + 10;
        for (const [i, p] of (X.ops.length ? X.ops : ['—']).entries()) { const t = cut(p, 260, 700, 16), w = mw(t, 700, 16); if (x + w > W - M - 130) break; text(t, AR.test(t) ? x + w : x, y + 43, { w: 700, z: 16, a: AR.test(t) ? 'right' : 'left' }); x += w; if (i < X.ops.length - 1) { text('·', x + 7, y + 43, { z: 16, c: DIM }); x += 18; } }
        y += 58;
      } else { text(X.area, M, y + 9, { w: 800, z: 18 }); text(`${X.date} · page ${n}`, W - M, y + 9, { z: 16, c: DIM, a: 'right' }); y += 24; }
      if (!dry) { ctx.fillStyle = '#102f33'; ctx.fillRect(M, y, TW, 3); } y += 13;
    }
    const room = h => { if (y + h > H - M + 14) { newPage(); return true; } return false; };
    const FILL = c => c && c.down ? '#fbdedb' : c && c.warn ? '#ffedc9' : null, COL = c => c && c.down ? '#a4231a' : c && c.warn ? '#7c4a00' : INK;
    // a sample's test tube, drawn (an emoji is an empty box on the older phones): z high, its middle at yy
    function tube(x, yy, z) {
      if (dry) return; const w = z * .4, h = z * .98, r = w / 2, t = -h / 2, b = h / 2, line = Math.max(1.5, z * .09);
      const body = top => { ctx.beginPath(); ctx.moveTo(-r, top); ctx.lineTo(-r, b - r); ctx.arc(0, b - r, r, Math.PI, 0, true); ctx.lineTo(r, top); };
      ctx.save(); ctx.translate(x + z / 2, yy); ctx.rotate(.5); body(t); ctx.closePath(); ctx.fillStyle = '#f4fbf9'; ctx.fill(); body(t + h * .4); ctx.closePath(); ctx.fillStyle = '#2fbf8a'; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = line; ctx.lineCap = 'round'; body(t); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r - w * .28, t); ctx.lineTo(r + w * .28, t); ctx.stroke(); ctx.restore();
    }
    // a header row: the name of the table in the first box, then the columns. name = text, or { t, ar: the Arabic word beside it, tube: 1 }
    const TZ = Math.round(rh * .7), nameW = N => (N.tube ? TZ + 7 : 0) + mw(N.t, 800, fs) + (N.ar ? 9 + mw(N.ar, 700, fs) : 0);
    function head(name, x, ws, hs) {
      const N = typeof name === 'string' ? { t: name } : name, end = x + ws[0] - 5, mid = y + rh / 2 + 1; let nx = x + 7;
      rect(x, y, ws[0], rh, '#102f33'); if (N.tube) { tube(nx, y + rh / 2, TZ); nx += TZ + 7; }
      const t = cut(N.t, end - nx, 800, fs); text(t, nx, mid, { w: 800, c: '#fff' }); if (N.ar) { const ax = nx + mw(t, 800, fs) + 9 + mw(N.ar, 700, fs); if (ax <= end + 1) text(N.ar, ax, mid, { w: 700, c: '#fff', a: 'right' }); }
      let q = x + ws[0];
      hs.forEach((t, i) => { const w = ws[i + 1]; rect(q, y, w, rh, '#dfe8e6'); box(q, y, w, rh); text(cut(t, w - 6, 700, fs - 2), q + w / 2, y + rh / 2 + 1, { w: 700, z: fs - 2, a: 'center' }); q += w; }); box(x, y, ws[0], rh); y += rh;
    }
    // a row of boxes; a box = text or { t, warn, down, l: left, span, sub: a second text on its own lines }. The row is as high as its longest box.
    const lines = (c, w) => { const t = c && typeof c === 'object' ? c.t : c; return c && c.l ? wrap(t || '', w - 14, 400, fs).concat(c.sub ? wrap(c.sub, w - 14, 400, fs) : []) : [t == null ? '' : String(t)]; };
    const LY = Math.round(fs * 1.12), rowH = (r, ws) => { if (r.some(c => c && c.y)) return rh + LY; let k = 0, m = 1; for (const c of r) { const sp = (c && c.span) || 1, w = ws.slice(k, k + sp).reduce((a, b) => a + b, 0); m = Math.max(m, lines(c, w).length); k += sp; } return m === 1 ? rh : m * LH + (rh - LH); };
    function row(r, x, ws, zebra) {
      const hh = rowH(r, ws); let q = x, k = 0;
      for (const [i, c] of r.entries()) {
        const sp = (c && c.span) || 1, w = ws.slice(k, k + sp).reduce((a, b) => a + b, 0), ls = lines(c, w), bold = i === 0 || (c && (c.b || c.y)) ? 700 : 400; k += sp;
        rect(q, y, w, hh, c === null ? '#eef1f0' : (c && c.f) || FILL(c) || (zebra ? '#f5f8f7' : null)); box(q, y, w, hh);
        const up = c && c.y ? LY / 2 : 0;   // today on top, yesterday under it, small and grey
        if (up) text(cut(c.y, w - 8, 400, fs - 3), i === 0 ? q + 7 : q + w / 2, y + hh / 2 + up + 1, { z: fs - 3, c: DIM, a: i === 0 ? 'left' : 'center' });
        ls.forEach((t, li) => { const yy = y + hh / 2 - up + (li - (ls.length - 1) / 2) * LH + 1, left = i === 0 || (c && c.l), ar = AR.test(t), z = !left && mw(t, bold, fs) > w - 6 ? fs - 2 : fs; t = left && !(c && c.l) ? cut(t, w - 10, bold, z) : cut(t, w - 4, bold, z);
          text(t, left ? (ar ? q + w - 7 : q + 7) : q + w / 2, yy, { w: bold, z, c: COL(c), a: left ? (ar ? 'right' : 'left') : 'center' }); });
        q += w;
      }
      y += hh;
    }
    // a table that may go on the next page (its header is written again)
    function table(name, x, ws, hs, rows) {
      room(rh * 3); head(name, x, ws, hs);
      rows.forEach((r, i) => { if (room(rowH(r, ws))) head(typeof name === 'string' ? name + ' (cont.)' : Object.assign({}, name, { t: name.t + ' (cont.)' }), x, ws, hs); row(r, x, ws, i % 2); }); y += Math.round(rh * .38);
    }
    const share = (tw, first, cols) => { const sum = cols.reduce((s, c) => s + c, 0); return [first].concat(cols.map(c => c / sum * (tw - first))); };
    newPage();
    for (const t of X.tables) table(t.n, M, share(TW, 186, t.cols.map(c => c.w)), t.cols.map(c => c.h), t.rows);
    // the small tables, two beside each other: each one goes under the shorter side
    const small = [];
    if (X.down.length) { const nw = Math.min(190, Math.ceil(Math.max(...X.down.map(e => mw(e.n, 700, fs)))) + 16), fw = Math.max(62, Math.ceil(Math.max(...X.down.map(e => mw(e.from, 400, fs)))) + 10), tw = Math.ceil(Math.max(...X.down.map(e => mw(e.to, 400, fs)), 46)) + 12; small.push({ n: 'Downtime', ws: [Math.max(nw, 104), fw, tw, 50, HALF - Math.max(nw, 104) - fw - tw - 50], hs: ['From', 'To', 'Hrs', 'Reason'], rows: X.down.map(e => [e.n, e.from, { t: e.to, down: e.open }, e.hrs, { t: e.r, sub: e.o, l: 1 }]) }); }
    if (X.mfd.rows.length) { const L0 = X.mfd.letters, k = Math.max(1, L0.length); small.push({ n: 'Manifolds & Lines (psi)', ws: share(HALF, k > 3 ? 232 : 300, Array(k).fill(1)), hs: L0.length ? L0 : ['psi'], rows: X.mfd.rows.flatMap((r, i, all) => (MKIND[r.k] && (!i || all[i - 1].k !== r.k) ? [[{ t: MKIND[r.k][1], span: k + 1, f: MKIND[r.k][2] }]] : []).concat([[{ t: r.n, y: 'yesterday' }].concat(r.v.map(c => c && Object.assign({}, c, { y: c.y || '—' })))])) }); }
    if (X.chem.length) small.push({ n: 'Chemicals', ws: share(HALF, 128, [2.1, 1, 1, 1, 1.2]), hs: ['Chemical', 'Level', 'Drums', 'L/day', 'Refilled'], rows: X.chem });
    if (X.samples.length) { const n = { t: 'Samples', ar: 'العينات', tube: 1 }; small.push({ n, ws: share(HALF, Math.max(160, Math.ceil(nameW(n)) + 14), [1, 1, 2.2]), hs: ['Sample', 'Time', 'By'], rows: X.samples }); }
    if (small.length) {
      const hOf = b => rh + b.rows.reduce((s, r) => s + rowH(r, b.ws), 0) + Math.round(rh * .38), side = [0, 0], put = [];
      if (small.length === 1) put.push([small[0], 0]); else for (const b of small) { const k = side[1] < side[0] ? 1 : 0; put.push([b, k]); side[k] += hOf(b); }
      const need = Math.max(side[0], side[1], small.length === 1 ? hOf(small[0]) : 0);
      if (need > H - 2 * M - 60) for (const b of small) table(b.n, M, b.ws, b.hs, b.rows);   // (more stops than a page holds: one under the other, over the pages)
      else { room(need - Math.round(rh * .38)); const top = y, ys = [top, top]; for (const [b, k] of put) { y = ys[k]; head(b.n, M + k * (HALF + GAP), b.ws, b.hs); b.rows.forEach((r, i) => row(r, M + k * (HALF + GAP), b.ws, i % 2)); ys[k] = y + Math.round(rh * .38); } y = Math.max(ys[0], ys[1]); }
    }
    if (X.notes.length) {
      const N = X.notes.map(([w, t]) => [w, { t, l: 1 }]);
      const bar = () => { rect(M, y, TW, rh, '#dfe8e6'); rect(M, y, 186, rh, '#102f33'); box(M, y, TW, rh); text('Comments', M + 7, y + rh / 2 + 1, { w: 800, c: '#fff' }); y += rh; };
      const one = () => table('Comments', M, [186, TW - 186], [''], N);
      if (!o.two || N.length < 4) one();
      else {   // two columns, the cut where the two sides are the most even
        const h2 = TW / 2, ws = [150, h2 - 150], hs = N.map(r => rowH(r, ws)), sum = l => l.reduce((a, b) => a + b, 0); let k = 1; for (let i = 1; i < N.length; i++) if (Math.max(sum(hs.slice(0, i)), sum(hs.slice(i))) < Math.max(sum(hs.slice(0, k)), sum(hs.slice(k)))) k = i;
        const hh = rh + Math.max(sum(hs.slice(0, k)), sum(hs.slice(k))); if (hh > H - 2 * M - 60) one();
        else { room(hh); bar(); const top = y; let e = y; [N.slice(0, k), N.slice(k)].forEach((l, i) => { y = top; l.forEach((r, ri) => row(r, M + i * h2, ws, ri % 2)); e = Math.max(e, y); }); y = e; }
      }
    }
    return { n, pages };
  }
  const DENSE = [{ rh: 30, fs: 18 }, { rh: 28, fs: 17 }, { rh: 26, fs: 17 }, { rh: 26, fs: 16, two: 1 }, { rh: 24, fs: 16, two: 1 }, { rh: 22, fs: 15, two: 1 }];
  function sheetPages(S, seed, wells, L, aid, day, now) {
    const X = sheetData(S, seed, wells, L, aid, day, now), n = DENSE.map(o => sheetDraw(X, o, true).n);
    let i = n.findIndex(x => x === 1); if (i < 0) i = n.findIndex(x => x === 2); if (i < 0) i = DENSE.length - 1;
    return sheetDraw(X, DENSE[i]).pages;
  }

  async function buildPdf(S, seed, wells, L, opt) {
    const canv = [];
    for (let d = opt.from; d <= opt.to; d = L.addDays(d, 1)) for (const aid of opt.areas) canv.push(...sheetPages(S, seed, wells, L, aid, d, opt.now || Date.now()));
    const pages = [];
    for (const c of canv) {
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82)); const buf = new Uint8Array(await blob.arrayBuffer());
      pages.push({ jpeg: buf, w: c.width, h: c.height });
    }
    return pdfFromJpegs(pages);
  }
  // the same pages as pictures, to send on WhatsApp
  async function buildImages(S, seed, wells, L, opt) {
    const out = [];
    for (let d = opt.from; d <= opt.to; d = L.addDays(d, 1)) for (const aid of opt.areas) {
      const cs = sheetPages(S, seed, wells, L, aid, d, opt.now || Date.now());
      for (const [i, c] of cs.entries()) { const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)); out.push({ name: `survey_${aid}_${d}${cs.length > 1 ? '_' + (i + 1) : ''}.jpg`, jpeg: new Uint8Array(await blob.arrayBuffer()) }); }
    }
    return out;
  }
  // the day's staff distribution as one clear picture for WhatsApp: every group under the other, name on the right, phone on the left
  async function staffImage(title, sub, groups) {
    const IW = 1080, PAD = 48, GH = 66, RH = 62, GAP = 22, HEAD = 150;
    const rows = groups.reduce((n, g) => n + Math.max(1, g.people.length), 0);
    const IH = HEAD + groups.length * (GH + GAP) + rows * RH + 70;
    const c = document.createElement('canvas'); c.width = IW; c.height = IH; const x = c.getContext('2d');
    const font = (w, sz) => `${w} ${sz}px system-ui, "Noto Sans Arabic", Arial, sans-serif`;
    const txt = (t, px, py, o) => { o = o || {}; x.font = font(o.w || 400, o.size || 32); x.fillStyle = o.color || '#111'; const rtl = o.rtl != null ? o.rtl : /[؀-ۿ]/.test(String(t)); x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = o.align || 'right'; x.fillText(String(t), px, py); };
    x.fillStyle = '#fff'; x.fillRect(0, 0, IW, IH); x.textBaseline = 'middle';
    x.fillStyle = '#121519'; x.fillRect(0, 0, IW, HEAD - 30);
    txt(title, IW - PAD, 46, { w: 800, size: 44, color: '#fff', rtl: true });
    txt(sub, IW - PAD, 92, { size: 28, color: '#d7dbe2', rtl: true });
    let y = HEAD;
    for (const g of groups) {
      x.fillStyle = g.job ? '#fff1da' : '#e8eefc'; x.fillRect(PAD / 2, y, IW - PAD, GH);
      x.strokeStyle = '#121519'; x.lineWidth = 2; x.strokeRect(PAD / 2 + 1, y + 1, IW - PAD - 2, GH - 2);
      txt(g.title, IW - PAD, y + GH / 2, { w: 800, size: 36, rtl: true });
      const k = g.people.length; txt(k === 1 ? 'فرد' : k === 2 ? 'فردين' : k ? k + (k < 11 ? ' أفراد' : ' فرد') : '', PAD, y + GH / 2, { size: 28, color: '#575d66', align: 'left', rtl: false });
      y += GH;
      if (!g.people.length) { txt('محدش', IW - PAD, y + RH / 2, { size: 30, color: '#8a9099', rtl: true }); y += RH; }
      for (const [i, p] of g.people.entries()) {
        if (i) { x.strokeStyle = '#dcdee2'; x.lineWidth = 1; x.beginPath(); x.moveTo(PAD, y + .5); x.lineTo(IW - PAD, y + .5); x.stroke(); }
        txt(p.n, IW - PAD, y + RH / 2, { w: 700, size: 34 });
        if (p.ph) txt(p.ph, PAD, y + RH / 2, { size: 32, color: '#1b3db8', align: 'left', rtl: false });
        y += RH;
      }
      y += GAP;
    }
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
    return new Uint8Array(await blob.arrayBuffer());
  }
  // one small table as a clear picture for WhatsApp. o = { title, sub, cols: [{h, c: centred and as wide as its texts, b: bold}], rows: [[text or { t, warn }...], or a text: a title over the rows under it], notes: [[name, text]], foot: [label, text], rtl: an Arabic table, its first column on the right }
  // the centred columns take what their texts need, the open ones (one or two) the rest; what does not fit goes on more lines.
  // An Arabic text is drawn right to left
  async function gridImage(o) {
    const IW = o.cols.length > 4 ? 1360 : 1080, PAD = 40, HEAD = 150, TH = 70, LH = 42, CP = 20, ar = t => /[؀-ۿ]/.test(String(t));
    const font = (w, sz) => `${w} ${sz}px system-ui, "Noto Sans Arabic", Arial, sans-serif`;
    const c = document.createElement('canvas'), x = c.getContext('2d');
    const tx0 = q => String(q && typeof q === 'object' ? q.t : q);
    const need = o.cols.map((k, i) => { x.font = font(800, 30); let w = x.measureText(k.h).width; x.font = font(k.b || !i ? 700 : 400, 32); for (const r of o.rows) if (typeof r !== 'string') w = Math.max(w, x.measureText(tx0(r[i])).width); return Math.ceil(w) + CP * 2; });
    const all = IW - PAD * 2, open = o.cols.map((k, i) => i).filter(i => !o.cols[i].c), fix = need.reduce((n, w, i) => n + (o.cols[i].c ? w : 0), 0), ws = need.slice();
    // the first column keeps its names on one line (up to 29% of the table), the last open one takes the rest
    if (open.length > 1) { ws[open[0]] = Math.min(need[open[0]], all * .29); ws[open[1]] = all - fix - ws[open[0]]; } else ws[open[0]] = all - fix;
    const xs = []; ws.reduce((p, w, i) => (xs[i] = o.rtl ? IW - p - w : p, p + w), PAD);
    const X0 = o.rtl ? IW - PAD : PAD, side = o.rtl ? 'right' : 'left';
    const wrap = (t, w) => { const out = []; let l = ''; for (const q of String(t).split(' ')) { const n = l ? l + ' ' + q : q; if (l && x.measureText(n).width > w) { out.push(l); l = q; } else l = n; } out.push(l); return out; };
    const cells = o.rows.map(r => typeof r === 'string' ? [[r]] : r.map((t, i) => { x.font = font(o.cols[i].b || !i ? 700 : 400, 32); return wrap(tx0(t), ws[i] - CP * 2); })), hs = cells.map(r => Math.max(64, Math.max(...r.map(l => l.length)) * LH + 22));
    const notes = (o.notes || []).map(([n, t]) => { x.font = font(700, 28); const nw = x.measureText(n + ':').width + 12; x.font = font(400, 28); return { n: n + ':', nw, l: wrap(t, IW - PAD * 2 - 8 - nw) }; }), NH = notes.length ? 26 + notes.reduce((n, q) => n + q.l.length * 40, 0) : 0;
    const IH = HEAD + TH + hs.reduce((n, h) => n + h, 0) + NH + (o.foot ? 76 : 34);
    c.width = IW; c.height = IH;
    const txt = (t, px, py, q) => { x.font = font(q.w || 400, q.size || 32); x.fillStyle = q.color || '#172f33'; x.direction = q.dir || (ar(t) ? 'rtl' : 'ltr'); x.textAlign = q.align || 'left'; x.fillText(String(t), px, py); };
    x.fillStyle = '#fff'; x.fillRect(0, 0, IW, IH); x.textBaseline = 'middle';
    x.fillStyle = '#102f33'; x.fillRect(0, 0, IW, HEAD - 26); x.fillStyle = '#d6b352'; x.fillRect(0, HEAD - 26, IW, 5);
    txt(o.title, X0, 44, { w: 800, size: 44, color: '#fff', align: side }); txt(o.sub, X0, 92, { size: 28, color: '#d3e6df', align: side });
    let y = HEAD;
    x.fillStyle = '#dcefe8'; x.fillRect(PAD, y, IW - PAD * 2, TH);
    o.cols.forEach((k, i) => txt(k.h, k.c ? xs[i] + ws[i] / 2 : o.rtl ? xs[i] + ws[i] - CP : xs[i] + CP, y + TH / 2, { w: 800, size: 30, color: '#075e59', align: k.c ? 'center' : side }));
    y += TH;
    cells.forEach((r, ri) => {
      if (typeof o.rows[ri] === 'string') { x.fillStyle = '#e9f1ec'; x.fillRect(PAD, y, IW - PAD * 2, hs[ri]); txt(o.rows[ri], o.rtl ? X0 - CP : X0 + CP, y + hs[ri] / 2, { w: 800, size: 30, color: '#075e59', align: side }); y += hs[ri]; return; }   // (a title over the rows under it)
      if (ri % 2) { x.fillStyle = '#f3f5f0'; x.fillRect(PAD, y, IW - PAD * 2, hs[ri]); }
      r.forEach((ls, i) => { const k = o.cols[i], wn = !!(o.rows[ri][i] && o.rows[ri][i].warn); if (wn) { x.fillStyle = '#ffedc9'; x.fillRect(xs[i], y, ws[i], hs[ri]); }
        const none = ls.length === 1 && (ls[0] === 'N/A' || ls[0] === '—'), w = none ? 400 : k.b || !i ? 700 : 400; x.font = font(w, 32);
        const rt = !k.c && (o.rtl || (ls.length > 1 && ls.some(ar))), bw = o.rtl ? ws[i] - CP * 2 : rt ? Math.max(...ls.map(l => x.measureText(l).width)) : 0;   // the lines of an Arabic text start together on their right
        ls.forEach((l, li) => txt(l, k.c ? xs[i] + ws[i] / 2 : xs[i] + CP + bw, y + hs[ri] / 2 + (li - (ls.length - 1) / 2) * LH, { w, color: none ? '#7b8c8c' : wn ? '#7c4a00' : '#172f33', align: k.c ? 'center' : rt ? 'right' : 'left' })); });
      y += hs[ri]; x.strokeStyle = '#d6dfd7'; x.lineWidth = 1; x.beginPath(); x.moveTo(PAD, y + .5); x.lineTo(IW - PAD, y + .5); x.stroke();
    });
    x.strokeStyle = '#b9c9c4'; x.lineWidth = 2; x.strokeRect(PAD, HEAD, IW - PAD * 2, y - HEAD);
    if (notes.length) {
      y += 20;
      for (const q of notes) {
        x.font = font(400, 28); const rt = o.rtl || q.l.some(ar), tx = o.rtl ? X0 - q.nw : PAD + q.nw + (rt ? Math.max(...q.l.map(l => x.measureText(l).width)) : 0);
        txt(q.n, X0, y + 20, { w: 700, size: 28, align: side, dir: o.rtl ? 'rtl' : 'ltr' }); q.l.forEach((l, i) => txt(l, tx, y + 20 + i * 40, { size: 28, align: rt ? 'right' : 'left' })); y += q.l.length * 40;
      }
      y += 6;
    }
    if (o.foot) {   // [label, names]: apart, so an Arabic name does not turn an English line round
      const f = { size: 24, color: '#506568', align: side }; txt(o.foot[0], X0, y + 38, Object.assign({ dir: o.rtl ? 'rtl' : 'ltr' }, f)); const w = x.measureText(o.foot[0] + ' ').width;
      if (o.rtl) txt(o.foot[1], X0 - w, y + 38, f); else txt(o.foot[1], X0 + w + (ar(o.foot[1]) ? (x.font = font(400, 24), x.measureText(o.foot[1]).width) : 0), y + 38, Object.assign({}, f, { align: ar(o.foot[1]) ? 'right' : 'left' }));
    }
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
    return new Uint8Array(await blob.arrayBuffer());
  }
  root.PDF = { buildPdf, buildImages, pdfFromJpegs, staffImage, gridImage, _sheetData: sheetData, _sheetDraw: sheetDraw, _sheetFit: X => DENSE.map(o => sheetDraw(X, o, true).n) };
})(typeof self !== 'undefined' ? self : this);
