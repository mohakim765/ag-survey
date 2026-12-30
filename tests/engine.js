/* قراية شيت التست وتكوين الصف والـ Remarks. من غير شاشة: نفس الملف بيشتغل في المتصفح وفي التجارب (node).
   المراحل: read(book) -> وصف الشيت والقراءات · average(test, seg) -> متوسطات · build(test, ctx) -> الصف والنصوص */
(function (root) {
'use strict';
const isNum = v => typeof v === 'number' && isFinite(v);
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9%&/]+/g, ' ').trim();
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---------- dates: always 'YYYY-MM-DD' strings, no time zone in the way ---------- */
const pad = n => String(n).padStart(2, '0'); const clock = t => { const m = Math.round(t * 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
const iso = (y, m, d) => (y > 2000 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) ? `${y}-${pad(m)}-${pad(d)}` : null;
const fromSerial = n => { const t = new Date(Math.round((Math.floor(n) - 25569) * 864e5)); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
const addDays = (s, n) => { const t = new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
const longDate = s => { const [y, m, d] = s.split('-'); return `${d}-${MON[m - 1]}-${y}`; };
const ltr = s => `\u2066${s}\u2069`;
const latinDigits = s => String(s).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/٫/g, '.');
const dateIn = s => {                                          // 29-12-2026 · 29.12.26 · 29_12_2026 · 29-Dec-2026 · 2026-12-29
  s = latinDigits(s); const good = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= 31 ? iso(+y < 100 ? 2000 + +y : +y, m, d) : null; let m;
  if ((m = /(?:^|\D)(20\d\d)\s*[-/._ ]\s*(\d{1,2})\s*[-/._ ]\s*(\d{1,2})(?!\d)/.exec(s)) && good(m[1], +m[2], +m[3])) return good(m[1], +m[2], +m[3]);
  if ((m = /(?:^|\D)(0?[1-9]|[12]\d|3[01])\s*[-/._ ]\s*(0?[1-9]|1[0-2])\s*[-/._ ]\s*(20\d\d)(?!\d)/.exec(s))) return good(m[3], +m[2], +m[1]);
  if ((m = /(?:^|\D)(\d{1,2})[-/._ ]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-/._ ]*(20\d\d|\d\d)(?!\d)/i.exec(s))) return good(m[3], 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3 + 1, +m[1]);
  m = /(?:^|[^A-Z0-9])(0?[1-9]|[12]\d|3[01])\s*([-./_])\s*(0?[1-9]|1[0-2])\s*\2\s*(2\d)(?!\d)/i.exec(s); return m ? good(m[4], +m[3], +m[1]) : null;
};

/* ---------- workbook -> plain cells ---------- */
function sheetsOf(XLSX, wb) {
  const info = (wb.Workbook && wb.Workbook.Sheets) || [];
  return wb.SheetNames.map((name, i) => {
    const ws = wb.Sheets[name], d = new Map(); let maxR = 0, maxC = 0;
    for (const k in ws) {
      if (k[0] === '!') continue;
      const c = ws[k]; let v = c.v;
      if (v === undefined || v === null || c.t === 'e' || c.t === 'z') continue;
      if (typeof v === 'string' && !v.trim()) continue;
      const a = XLSX.utils.decode_cell(k), isDate = c.t === 'd' || (c.t === 'n' && c.z && XLSX.SSF.is_date(c.z));
      d.set((a.r + 1) * 1000 + a.c + 1, { v, isDate });
      if (a.r + 1 > maxR) maxR = a.r + 1; if (a.c + 1 > maxC) maxC = a.c + 1;
    }
    return { name, hidden: !!(info[i] && info[i].Hidden), d, maxR, maxC, get: (r, c) => { const x = d.get(r * 1000 + c); return x ? x.v : undefined; }, cell: (r, c) => d.get(r * 1000 + c) };
  });
}
const isTime = c => !!c && isNum(c.v) && c.isDate && c.v >= 0 && c.v < 5;

function pickSheet(list) {
  let best = null;
  for (const s of list) {
    if (s.hidden || !s.d.size) continue;
    let n = 0, t = '';
    for (const [k, c] of s.d) { if (isTime(c)) n++; if (typeof c.v === 'string' && k < 17000) t += ' ' + norm(c.v); }
    if (/bs ?& ?w/.test(t)) n += 1000;      // صفحة النتايج مش صفحات حساب الغاز
    if (n && (!best || n > best.n)) best = { n, s };
  }
  return best && best.s;
}
function companyOf(s, file) {
  let t = '';
  for (const c of s.d.values()) if (typeof c.v === 'string') t += ' ' + c.v.toLowerCase();
  if (/al ?man?soori/.test(t)) return 'Almansoori';
  if (/pico/.test(t)) return 'PICO';
  if (/sigma/.test(t)) return 'Sigma';
  if (/tanmia/.test(t)) return 'Tanmia';
  return '';
}

const COLS = [
  ['whp', t => /\bw h p\b|^w h\b|well head pressure|w h pressure|^w h psi/.test(t)],
  ['flp', t => /^f l\b|^f\/l\b|flow ?line pressur|f l pressure/.test(t)],
  ['sep', t => /sep press|sp p\b|^s p\b|separator pressure|sep pressure|^s p psig/.test(t)],
  ['wht', t => /\bwht\b|w h t\b/.test(t)],
  ['st', t => /^s t\b/.test(t)],
  ['oilt', t => /oil temp|oil t\b|oil temperature/.test(t)],
  ['oil', t => /oil rate|oil flow rate/.test(t)],
  ['bsw', t => /bs ?& ?w/.test(t)],
  ['liq', t => /oil&h2o|liquid rate|fluid flow rate|^gross/.test(t)],
  ['gas', t => /gas rate|total gas/.test(t) && !/discharge/.test(t)],
  ['us', t => /^us\b|up s choke|^u\/s|^us choke/.test(t)],
  ['ds', t => /^ds\b|d s choke|^d\/s|^ds choke/.test(t)],
  ['ig', t => /^i g\b|^gas lift mmscf|^injection gas|^gas inj mmscf|^gas inj\b(?!ection)/.test(t)],
  ['amp', t => /\bamps?\b|\bamperes?\b|^motor current\b/.test(t)],
  ['hz', t => /\bhz\b|\bfreq(uency)?\b/.test(t)],
  ['pi', t => /^p ?i\b|^pi\b/.test(t)],
  ['ship', t => /discharge gas/.test(t)],
  ['cl', t => /ppm cl$|^cl ppm|^salinity|\bcl k?ppm/.test(t)],
];

function headerMap(s, first) {
  const cols = {}, rows = [], C = Math.min(s.maxC, 40);
  for (let r = Math.max(1, first - 7); r < first; r++) {
    let n = 0; for (let c = 1; c <= C; c++) if (typeof s.get(r, c) === 'string') n++;
    if (n >= 6) rows.push(r);
  }
  for (let c = 1; c <= C; c++) cols[c] = norm(rows.map(r => s.get(r, c)).filter(v => v !== undefined).join(' '));
  const m = {};
  for (const [k, f] of COLS) for (let c = 1; c <= C; c++) if (cols[c] && f(cols[c])) { m[k] = c; break; }
  const cl = m.cl ? cols[m.cl] : ''; m.clK = /kppm/.test(cl);
  return m;
}

/* قيمة جنب كلمة: H2S | 8 | ppm · أو تحتها زي M.F */
function labels(s) {
  const out = {}, put = (k, v) => { if (v !== undefined && v !== null && v !== '') (out[k] = out[k] || []).push(v); };
  const right = (r, c) => { for (let k = c + 1; k <= c + 6; k++) { const v = s.get(r, k); if (v !== undefined) return v; } };
  const L = [['h2s', /^h2s$/], ['co2', /^co2$/], ['api', /^api$/], ['mf', /^c?m\.? ?f\.?$/], ['cl', /^cl$/], ['csg', /^c[sg]{2}\.? ?p?\.?$/], ['casing', /^casing pressure/], ['sam', /^sam( rate)?$/], ['pf', /^p\.f$/], ['ps', /^p\.s$/], ['spm', /^spm$/], ['hzNote', /^(?:run(?:ning)? |motor |esp )?(?:hz|freq(?:uency)?\.?(?: ?\(?hz\)?)?)$/], ['ampNote', /^(?:run(?:ning)? |motor |esp )?(?:amps?|amperes?|current)\.?(?: ?\(?a\)?)?$/], ['unit', /^unit no\.?$/]];
  let first = 1e9; for (const [k, c] of s.d) if (isTime(c)) first = Math.min(first, Math.floor(k / 1000));
  const mark = r => { for (const k of ['hz', 'amp']) { const n = (out[k + 'Note'] || []).length, a = out[k + 'Row'] || []; if (n) { while (a.length < n) a.push(r); out[k + 'Row'] = a; } } };      // صف كل ملحوظة هرتز أو أمبير
  let row0 = 0;
  for (const [key, c] of s.d) {
    if (typeof c.v !== 'string') continue; mark(row0); row0 = Math.floor(key / 1000);
    const r = Math.floor(key / 1000), col = key % 1000, raw = c.v.trim(), t = raw.toLowerCase().replace(/[\s:=]+$/, '').trim();
    for (const [k, re] of L) if (re.test(t)) {
      if (k === 'mf') { const b = s.get(r + 1, col); if (isNum(b) && b > .3 && b <= 1.3) { put('mf', b); break; } }
      const run = k === 'hzNote' || k === 'ampNote'; if (r < first && k !== 'unit' && k !== 'mf' && !run) break;          // عنوان عمود
      let v = right(r, col); if (run) { const m = /^\s*(\d+(?:\.\d+)?)(\s*[-–]\s*\d+(?:\.\d+)?)?/.exec(latinDigits(v === undefined ? '' : v)); if (m) put(k, k === 'hzNote' ? +m[1] : m[0].replace(/\s/g, '')); break; }
      if (typeof v === 'string' && /^\s*\d+\.\.+\d+\s*$/.test(v)) v = parseFloat(v.replace(/\.+/, '.'));      // 306..6
      if (k === 'casing') put('csgText', typeof v === 'string' && /\d|open|clos/i.test(v) ? v : [isNum(v) ? v : 0, raw.replace(/^casing pressure\s*:?/i, '').trim()].join(' '));
      else if (k === 'csg') put('csgText', String(v === undefined ? '' : v));
      else if (k === 'sam' || k === 'pf' || k === 'ps' || k === 'spm') { if (isNum(v)) put(k, v); else if (k === 'spm') { for (let q = col - 1; q >= col - 4 && q > 0; q--) if (isNum(s.get(r, q))) { put('ps', s.get(r, q)); break; } } }
      else if (k === 'unit') put('unit', parseInt(v, 10));
      else { const n = isNum(v) ? v : parseFloat(v); if (isNum(n)) put(k, k === 'cl' && /k ?ppm/i.test(String(s.get(r, col + 2)) + s.get(r, col + 3) + s.get(r, col + 4)) ? n * 1000 : n); }
      break;
    }
    const num = (re, k, f) => { const m = re.exec(raw); if (m) { const n = parseFloat(m[1]); if (isNum(n)) put(k, f ? f(n) : n); } };
    num(/H2S\s*[=:]+\s*([\d.]+)/i, 'h2s'); num(/CO2\s*[=:]+\s*([\d.]+)/i, 'co2'); num(/API\s*[=:]+\s*([\d.]+)/i, 'api');
    num(/M\.? ?F\.?\s*[=:]+\s*(\d?\.\d+|1(?:\.0+)?)\b/i, 'mf');
    num(/\bFre?q\w*\.?\s*[=:]*\s*([\d.]+)/i, 'hzNote');
    const a = /\bAmps?\s*[=:]+\s*([\d.]+(?:\s*[-–]\s*[\d.]+)?)/i.exec(raw); if (a) put('ampNote', a[1].replace(/\s/g, ''));
    if (!a) { const q = /(\d+(?:\.\d+)?(?:\s*[-–]\s*\d+(?:\.\d+)?)?)\s*(?:Amps?|Amperes?)\b/i.exec(raw); if (q) put('ampNote', q[1].replace(/\s/g, '')); }
    if (!/fre?q/i.test(raw)) num(/(\d+(?:\.\d+)?)\s*Hz\b/i, 'hzNote');
    const g = /\bC[SG]{2}\.?\s*P?\s*=\s*(.+)$/i.exec(raw); if (g) put('csgText', g[1].trim());
    const u = /almansoori unit\s*:?\s*(\d+)/i.exec(raw); if (u) put('unit', +u[1]);
  }
  mark(row0); return out;
}

function head(s) {
  const out = {};
  for (const [k, c] of s.d) {
    const r = Math.floor(k / 1000), col = k % 1000;
    if (r > 13 || typeof c.v !== 'string') continue;
    const t = c.v.trim().toLowerCase();
    for (const [key, re] of [['well', /^well( no\.?)?\s*:?\s*:?$/], ['field', /^field\s*:?$/], ['date', /^date\s*:?\s*:?$/]])
      if (re.test(t) && out[key] === undefined) for (let q = col + 1; q <= col + 3; q++) { const x = s.cell(r, q); if (x) { out[key] = key === 'date' && isNum(x.v) ? fromSerial(x.v) : x.v; break; } }
  }
  if (typeof out.date === 'string' && !/^\d{4}-/.test(out.date)) out.date = dateIn(out.date);
  return out;
}

/* كل هرتز تست لوحده: الفترة بتتقسم عند كل تغيير هرتز. التغيير بيتعرف من عمود الهرتز، أو من سطر مكتوب جوه القرايات زي "Increased Freq T/ 53 HZ" */
const sameHz = (a, b) => Math.abs(a - b) < (Number.isInteger(a * 2) && Number.isInteger(b * 2) ? .5 : 1);
const okHz = v => isNum(v) && v >= 20 && v <= 200;
function splitHz(s, readings, segs, lab) {
  const at = new Map(), top = readings[0].r, end = readings[readings.length - 1].r; let cur = null, n = 0;
  const go = hz => { if (n === 0 || cur === null || hz === null || !sameHz(cur, hz)) n++; cur = hz; };
  if (readings.some(r => !r.skip && okHz(r.v.hz))) {
    for (const r of readings) { if (okHz(r.v.hz) && (cur === null || !sameHz(cur, r.v.hz))) { if (cur === null) { cur = r.v.hz; n = n || 1; } else go(r.v.hz); } at.set(r, [n || 1, cur]); }
  } else {
    const ev = []; for (const [k, c] of s.d) { const r = Math.floor(k / 1000), x = typeof c.v === 'string' ? latinDigits(c.v) : ''; if (r <= top || r > end || !/\bhz\b|\d\s*hz|\bfre?q/i.test(x)) continue;
      const all = [...x.matchAll(/(\d{2,3}(?:\.\d+)?)\s*hz/gi)].map(m => +m[1]).filter(okHz), f = /fre?q[^\d]{0,24}(\d{2,3}(?:\.\d+)?)/i.exec(x), to = all.length ? all[all.length - 1] : f && okHz(+f[1]) ? +f[1] : null, from = /(?:\bF\s*\/|\bfrom)\s*(\d{2,3}(?:\.\d+)?)/i.exec(x);
      if (to !== null) ev.push({ r, to, from: from && okHz(+from[1]) && !sameHz(+from[1], to) ? +from[1] : null, moved: /incr|decr|reduc|rais|chang|adjust|optimi|lower/i.test(x) }); }
    if (!ev.length) return; ev.sort((a, b) => a.r - b.r);
    const above = (lab.hzNote || []).filter((v, i) => (lab.hzRow || [])[i] < top), hd = above[above.length - 1];
    go(ev[0].from !== null ? ev[0].from : okHz(hd) && !(ev[0].moved && sameHz(hd, ev[0].to)) ? hd : ev[0].moved ? null : ev[0].to); let i = 0;
    for (const r of readings) { while (i < ev.length && ev[i].r <= r.r) { if (cur === null || !sameHz(cur, ev[i].to)) go(ev[i].to); i++; } at.set(r, [n, cur]); }
  }
  if (new Set(readings.filter(r => !r.skip).map(r => at.get(r)[0])).size < 2) return;
  const old = segs.slice(), key = new Map(), parts = {}; segs.length = 0;
  for (const r of readings) { const [g, hz] = at.get(r), k = r.seg + '|' + g; if (!key.has(k)) { key.set(k, segs.length); segs.push({ i: segs.length, hz, run: g, was: r.seg }); parts[r.seg] = (parts[r.seg] || 0) + 1; } r.seg = key.get(k); }
  for (const g of segs) { if (parts[g.was] === 1 && old[g.was] && old[g.was].sheet) g.sheet = old[g.was].sheet; delete g.was; }      // متوسط الشيت مكتوب للفترة كلها
}

/* ---------- read one test workbook ---------- */
function read(XLSX, wb, file) {
  const s = pickSheet(sheetsOf(XLSX, wb));
  if (!s) throw new Error('مش لاقي قراءات تست في الملف ده');
  const cnt = {};
  for (const [k, c] of s.d) if (k % 1000 <= 3 && isTime(c)) cnt[k % 1000] = (cnt[k % 1000] || 0) + 1;
  const tc = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
  if (!tc) throw new Error('مش لاقي عمود الوقت في الشيت');
  const data = [];
  for (let r = 1; r <= s.maxR; r++) {
    if (!isTime(s.cell(r, tc))) continue;
    let n = 0; for (let c = tc + 1; c <= 30; c++) if (isNum(s.get(r, c))) n++;
    if (n >= 5) data.push(r);
  }
  if (!data.length) throw new Error('مش لاقي قراءات بأرقام في الشيت');
  const first = data[0]; let e = first;
  const event = r => { for (let c = 1; c < 8; c++) { const v = s.get(r, c); if (typeof v === 'string' && /divert|start|finish|reached|arrived|initial/i.test(v)) return true; } };
  while (e > 1 && (isTime(s.cell(e - 1, tc)) || event(e - 1))) e--;
  const map = headerMap(s, e), H = head(s), lab = labels(s), company = companyOf(s, file);
  if (!map.liq && !map.oil) throw new Error('مش عارف أحدد أعمدة الشيت ده. ابعتهولي أضيف شكله');

  const readings = [], segs = []; let cur = 0, open = false, avgRow = null;
  for (let r = first; r <= s.maxR; r++) {
    const a = String(s.get(r, 1) === undefined ? '' : s.get(r, 1)).trim().toUpperCase();
    if (/^(AVG|AVR|AVERAGE)/.test(a)) { if (open) { segs[cur].avgRow = r; cur++; open = false; } continue; }
    if (!data.includes(r)) continue;
    let out = ''; for (let c = 1; c < 30; c++) { const v = s.get(r, c); if (typeof v === 'string' && /out of av/i.test(v)) out = 'Out of AVG'; }
    if (!open) { segs[cur] = { i: cur }; open = true; }
    const row = { r, seg: cur, t: s.get(r, tc) % 1, v: {}, skip: out };
    const dc = tc > 1 ? s.cell(r, 1) : null; if (dc && isNum(dc.v) && dc.v > 40000) row.date = fromSerial(dc.v);
    for (const k in map) if (k !== 'clK' && map[k]) { const v = s.get(r, map[k]); if (v !== undefined) row.v[k] = v; }
    if (typeof row.v.hz === 'string') { const m = /\d+(?:\.\d+)?/.exec(latinDigits(row.v.hz)); if (m) row.v.hz = +m[0]; }
    if (!out && !(row.v.liq > 0) && !(row.v.oil > 0) && !(row.v.gas > 0)) row.skip = 'واقف';
    readings.push(row);
  }
  for (const g of segs) if (g.avgRow) { g.sheet = {}; for (const k in map) if (k !== 'clK' && map[k]) { const v = s.get(g.avgRow, map[k]); if (isNum(v)) g.sheet[k] = v; } }

  const nameDate = dateIn(file) || null, inside = readings.map(r => r.date).filter(Boolean), dates = [...new Set([H.date, ...inside].filter(Boolean))];
  const start = nameDate || H.date || inside[0] || null;
  const warn = [];
  if (start && dates.length && dates.some(d => d !== start && d !== addDays(start, 1)))
    warn.push(`التاريخ جوه الشيت ${dates.filter(d => d !== start && d !== addDays(start, 1)).map(d => ltr(longDate(d))).join(' و')} غير اسم الملف ${ltr(longDate(start))}. اتاخد تاريخ اسم الملف`);
  const texts = []; for (const [k, c] of s.d) if (k < 14000 && typeof c.v === 'string' && c.v.length < 60 && /[A-Z]{2,}[^A-Z]*\d/i.test(c.v)) texts.push(c.v.trim());
  splitHz(s, readings, segs, lab);
  return { file, sheet: s.name, company, head: H, texts, start, map, readings, segs, notes: lab, warn, night: readings[0].t >= .7 || readings[0].t < .2 };
}

/* ---------- averages of one segment ---------- */
function average(t, seg) {
  const rows = t.readings.filter(r => r.seg === seg && !r.skip), out = { n: rows.length, hrs: rows.length * .5 };
  for (const k of ['whp', 'flp', 'sep', 'wht', 'st', 'oilt', 'oil', 'bsw', 'liq', 'gas', 'us', 'ds', 'ig', 'hz', 'ship', 'cl']) {
    const a = rows.map(r => r.v[k]).filter(isNum); if (a.length) out[k] = mean(a);
  }
  const text = rows.map(r => r.v.whp).filter(v => typeof v === 'string' && /\d\s*[-–/]\s*\d/.test(v)); if (out.whp === undefined && text.length) out.whpText = text[text.length - 1].trim();
  const pi = rows.map(r => r.v.pi).filter(v => isNum(v) && v > 0); if (pi.length) out.pip = pi[pi.length - 1];
  if (out.liq === undefined && isNum(out.oil)) out.liq = isNum(out.bsw) && out.bsw < 100 ? out.oil / (1 - out.bsw / 100) : out.oil;
  out.t0 = rows.length ? rows[0].t : null;
  return out;
}

/* قرايات الأمبير والهرتز المختلفة في صف واحد (segs = فتراته، hz = الهرتز بتاعه لو التست فيه أكتر من هرتز).
   المكتوب: أصغر أمبير-أكبر أمبير على نفس الهرتز، والمهندس بيأكد أو يختار قراية معينة */
function runs(t, segs, hz) {
  const pair = v => { const n = (latinDigits(v === undefined || v === null ? '' : v).match(/\d+(?:\.\d+)?/g) || []).map(Number); if (!n.length) return null; const a = Math.min(...n), b = Math.max(...n); return a === b ? String(a) : `${a}-${b}`; };
  const split = hz !== undefined, use = t.readings.filter(r => !r.skip && (!segs || segs.includes(r.seg))), N = t.notes, rowsOf = r => [use[0] && use[0].r, use[use.length - 1] && use[use.length - 1].r];
  /* الملحوظات: لو التست متقسم، ملحوظات الفترة دي بس، ولو مفيش يبقى اللي في أول الشيت ولازم تتأكد */
  const [lo, hi] = rowsOf(), note = (k, r) => { const v = N[k] || []; if (!split) return [v, false]; const own = v.filter((x, i) => N[r] && N[r][i] >= lo && N[r][i] <= hi); return own.length ? [own, false] : [v, v.length > 0]; };
  const hzs = split ? (hz === null ? [] : [hz]) : N.hzNote || [], [ams, loose] = note('ampNote', 'ampRow'); let list = [];
  const colH = !split && use.some(r => isNum(r.v.hz) && r.v.hz > 0), colA = use.some(r => pair(r.v.amp) && pair(r.v.amp) !== '0');
  if (colH || colA) {
    const lastH = colH ? use.filter(r => isNum(r.v.hz) && r.v.hz > 0).pop().v.hz : hzs[hzs.length - 1], amp1 = pair(ams[ams.length - 1]);
    for (const r of use) { const a = pair(r.v.amp); if (colA ? !(a && a !== '0') : !(isNum(r.v.hz) && r.v.hz > 0)) continue; list.push({ t: r.t, hz: r1(lastH), amp: colA ? a : amp1 }); }
  } else for (let i = 0; i < Math.max(hzs.length, ams.length); i++) list.push({ hz: hzs.length ? r1(hzs[Math.min(i, hzs.length - 1)]) : null, amp: ams.length ? pair(ams[Math.min(i, ams.length - 1)]) : null });
  const seen = new Set(), out = [];
  for (const q of list.reverse()) { q.key = `${isNum(q.hz) ? q.hz : ''}|${q.amp || ''}`; if (q.key !== '|' && !seen.has(q.key)) { seen.add(q.key); out.unshift(q); } }
  const end = out[out.length - 1]; let def = end && end.key;
  if (end) {
    const same = out.filter(q => q.amp && (q.hz === end.hz || !isNum(q.hz) || !isNum(end.hz) || sameHz(q.hz, end.hz)));
    if (new Set(same.map(q => q.amp)).size > 1) { const n = same.flatMap(q => q.amp.split('-')).map(Number), amp = `${Math.min(...n)}-${Math.max(...n)}`, whole = same.find(q => q.amp === amp); if (whole) def = whole.key; else { def = 'all'; out.unshift({ key: 'all', hz: end.hz, amp }); } }
  }
  return { list: out, def, mixed: new Set(out.map(q => q.hz)).size > 1 && out.some((q, i) => i && isNum(q.hz) && isNum(out[i - 1].hz) && !sameHz(q.hz, out[i - 1].hz)), loose };
}

/* ---------- well names ---------- */
const tokens = s => (String(s).toUpperCase().match(/[A-Z]+|\d+/g) || []).map(x => /^\d/.test(x) ? String(+x) : x);
const TAIL = /^(X|A|B|ST|H)$/, bare = a => a.filter((x, i) => !(i === a.length - 1 && TAIL.test(x) && i > 1));
/* بيشيل التاريخ والوقت من الاسم بأي شكل: 29-12-2026 · 29.12.26 · 29_12_2026 · 29-Dec-2026 · 2026-12-29 */
const DD = '(?:0?[1-9]|[12]\\d|3[01])', MM = '(?:0?[1-9]|1[0-2])', MONTH = '(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*', GAP = '\\s*[-./_\\\\ ]\\s*';
const DATES = [`20\\d\\d${GAP}${MM}${GAP}${DD}(?!\\d)`, `${DD}${GAP}${MM}${GAP}20\\d\\d(?!\\d)`, `${DD}(?:${GAP})?${MONTH}(?:${GAP})?(?:20)?\\d\\d(?!\\d)`, `${DD}\\s*([-./_])\\s*${MM}\\s*\\2\\s*\\d\\d(?!\\d)`].map(r => new RegExp('(^|[^A-Z0-9])' + r, 'gi'));
const noDate = s => DATES.reduce((x, r) => x.replace(r, '$1 | '), latinDigits(String(s)));
const LABEL = /\b(?:WELL\s*(?:TEST|NAME|NO\.?|NUMBER)?|TEST|FIELD|REPORT|SHEET|DATE|COPY|PICO|TANMIA|ALMANSOORI|AL MANSOORI|MANSOORI|SIGMA(?:-?\d+)?)\b\s*[:#.]*/gi;
const near1 = (a, b) => { if (a === b) return true; if (a.length < 5 || b.length < 5 || /\d/.test(a + b) || Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; const p = a.slice(i), q = b.slice(i); return p.slice(1) === q.slice(1) || p === q.slice(1) || p.slice(1) === q || (p[0] === q[1] && p[1] === q[0] && p.slice(2) === q.slice(2)); };
const has = (a, b, eq) => { for (let i = 0; i + b.length <= a.length; i++) if (a[i + b.length] !== 'ST' && b.every((x, j) => eq(x, a[i + j]))) return true; return false; };      // الـ sidetrack بير تاني غير الأصلي
/* الأماكن اللي الاسم ممكن يكون مكتوب فيها، الأضمن الأول */
function nameSpots(t) {
  const H = t.head || {}, str = v => v === undefined || v === null ? '' : String(v), field = str(H.field).replace(/[^A-Z0-9]/gi, ''), well = noDate(str(H.well).replace(/\.0$/, ''));
  const base = noDate(str(t.file).replace(/\.[A-Za-z]{3,4}$/, ''));
  const glue = x => x.replace(/([A-Z]{3,}) (?=[A-Z]{3,})/gi, '$1');                                  // اسم مكتوب بمسافة أو من غيرها
  return { cell: [well, field + '-' + well, 'AG-' + well], file: [base.split('|').find(x => tokens(x.replace(LABEL, ' ')).length > 1) || base, base].map(x => x.replace(LABEL, ' ')).flatMap(x => glue(x) === x ? [x] : [x, glue(x)]), sheet: (t.texts || []).map(x => noDate(x).replace(LABEL, ' ')) };
}
function matchWell(t, wells, only) {
  const N = nameSpots(t), ref = Date.parse(t.start || '') || 0; let best = null;
  const list = wells.map(w => ({ w, b: tokens(w.name) })).filter(q => q.b.length > 1), eq = (a, b) => a === b;
  const take = (q, sc) => { const l = Date.parse(q.w.last || ''); if (l) sc += Math.max(0, 8 - Math.abs((ref || l) - l) / 864e5 / 60); if (!best || sc > best.sc) best = { sc, name: q.w.name }; };
  const pass = (spots, step, f) => { spots.forEach((x, k) => { const a = tokens(x); if (a.length > 1) for (const q of list) { const sc = f(a, q.b); if (sc) take(q, sc - k * step); } }); return best; };
  const all = (a, b, e) => a.length === b.length && b.every((x, i) => e(x, a[i]));
  const exact = (a, b) => all(a, b, eq) ? 40 : all(a, b, near1) ? 36 : all(bare(a), bare(b), eq) ? 30 : all(bare(a), bare(b), near1) ? 26 : 0;
  const inside = e => (a, b) => has(a, b, e) ? 40 + b.length * 10 : bare(b).length > 1 && has(a, bare(b), e) ? 30 + bare(b).length * 10 : 0;
  if (only === 'cell') N.file = N.sheet = []; if (only === 'file') { N.cell = ['', '', '']; N.sheet = []; }
  const found = pass([N.cell[0], N.cell[1], ...N.file, N.cell[2]], 2, exact) || pass([N.cell[0], ...N.file, N.cell[1]], 1, inside(eq)) || pass([N.cell[0], ...N.file, N.cell[1]], 1, inside(near1)) || pass(N.sheet, .1, inside(eq));
  return found ? found.name : null;
}
/* أقرب بير للاسم المكتوب، وهل الاختيار أكيد. لو مش أكيد: opts = الأقرب للمكتوب عشان المهندس يختار */
const dist = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };
const nums = a => a.filter(x => /^\d/.test(x)).join('.'), trunk = a => { const i = a.findIndex((x, k) => k > 1 && x === 'ST'); return bare(i > 0 ? a.slice(0, i) : a).join(' '); };
function pickWell(t, wells, alias) {
  const wrote = wellName(t), key = tokens(wrote).join(' '), ref = Date.parse(t.start || '') || Date.now();
  if (!wells.length) return { name: wrote, wrote, sure: true, opts: [] };
  const told = alias && key && alias[key]; if (told) return { name: told, wrote, sure: true, opts: [] };      // مهندس أكد نفس الاسم قبل كده
  const age = w => { const l = Date.parse(w.last || ''); return l ? Math.abs(ref - l) / 864e5 : 9999; }, by = n => wells.find(w => w.name === n);
  const cell = matchWell(t, wells, 'cell'), file = matchWell(t, wells, 'file'), best = matchWell(t, wells), opts = new Set(), add = n => n && opts.add(n);
  const near = w => tokens(wrote).length > 1 ? 1 - dist(key.replace(/ /g, ''), tokens(w.name).join('')) / Math.max(key.replace(/ /g, '').length, tokens(w.name).join('').length, 1) : 0;
  const close = () => wells.map(w => ({ w, k: near(w) + (nums(tokens(w.name)) === nums(tokens(wrote)) ? .25 : 0) + (age(w) < 400 ? .06 : 0) })).filter(q => q.k >= .55).sort((a, b) => b.k - a.k);
  if (best) {
    const a = tokens(best), typed = [t.head && t.head.well, wrote].map(x => tokens(noDate(x === undefined || x === null ? '' : x)).join(' ')), same = typed.includes(a.join(' '));
    /* إخوات البير: نفس الاسم بـ ST أو X. الاسم الناقص ممكن يكون أي واحد فيهم لو التاني أحدث */
    const kin = wells.filter(w => w.name !== best && trunk(tokens(w.name)) === trunk(a) && age(w) < 400 && (!same || (!a.includes('ST') && tokens(w.name).includes('ST') && age(w) < age(by(best)))));
    /* الاسم من اسم الملف بس، وبعده رقم ممكن يبقى جزء منه */
    const f = tokens(nameSpots(t).file[0] || ''), i = f.findIndex((x, k) => a.every((y, j) => f[k + j] === y)), tail = !cell && i >= 0 && /^\d/.test(f[i + a.length] || '') && f.length === i + a.length + 1;
    if (!(cell && file && cell !== file) && !kin.length && !tail) return { name: best, wrote, sure: true, opts: [] };
    add(best); add(cell); add(file); kin.forEach(w => add(w.name));
    return { name: best, wrote, sure: false, opts: [...opts].slice(0, 5), learn: !!kin.length && !(cell && file && cell !== file) && !tail };
  }
  if (!key) {                                                       // جزء من الاسم بس، زي V-05
    const part = [N => N.cell[0], N => N.file[0]].map(f => tokens(f(nameSpots(t)))).find(x => x.length > 1) || [], l = part.length ? wells.filter(w => has(tokens(w.name), part, (x, y) => x === y) || has(bare(tokens(w.name)), part, (x, y) => x === y)).sort((x, y) => age(x) - age(y)).slice(0, 4) : [];
    return { name: l.length ? l[0].name : '', wrote: part.join('-'), sure: false, opts: l.map(w => w.name) };
  }
  const l = close(), top = l[0], twin = top && nums(tokens(top.w.name)) === nums(tokens(wrote)); l.slice(0, 4).forEach(q => add(q.w.name));
  return { name: twin ? top.w.name : wrote, wrote, sure: !opts.size, opts: [...opts], learn: true };                         // رقم مختلف = بير تاني: الاسم يفضل زي ما هو مكتوب لحد ما يتأكد
}
/* الاسم زي ما هو مكتوب، لو البير مش في القايمة */
function wellName(t) {
  const H = t.head || {}, tidy = x => String(x).split('|').map(y => y.replace(LABEL, ' ').toUpperCase().replace(/[^A-Z0-9 -]/g, ' ').replace(/\s*-[\s-]*/g, '-').replace(/\s+/g, ' ').replace(/^[ -]+|[ -]+$/g, '')).find(y => tokens(y).length > 1) || '';
  const ok = x => /[A-Z]{2}/.test(x) && /\d/.test(x) && x.length < 26, pad = x => x.replace(/^([A-Z]+) (?=\d)/, '$1-').replace(/^([A-Z]{2,4})-(\d)(?!\d)/, '$1-0$2');
  const well = noDate(String(H.well === undefined ? '' : H.well).replace(/\.0$/, '')).split('|')[0].trim(), field = String(H.field || '').replace(/[^A-Z0-9]/gi, '');
  const cell = tidy(well); if (ok(cell)) return pad(cell);
  if (well && field) { const x = tidy(field + '-' + well); if (ok(x)) return pad(x); }
  const f = tidy(noDate(String(t.file || '').replace(/\.[A-Za-z]{3,4}$/, ''))).replace(/(?: |-)(?:D|N|D N|D-N|DN)(?:-?\d+)*$/, ''); return ok(f) ? pad(f) : '';
}
const UNITS = ['AL Mansoori-03', 'AL Mansoori-04', 'PICO-04', 'TANMIA-09', 'SIGMA-06', 'Sigma-11 Mobile "Zero flare unit"', 'Sigma-Fixed "Zero Flare Unit"'];
function unitOf(t, last) {
  if (t.company === 'PICO') return 'PICO-04';
  if (t.company === 'Tanmia') return 'TANMIA-09';
  if (t.company === 'Almansoori') { const n = (t.notes.unit || []).filter(isNum)[0]; return n ? 'AL Mansoori-' + pad(n) : null; }
  if (t.company === 'Sigma') return last && /sigma/i.test(last.Y || '') ? last.Y : null;
  return null;
}
const unitShort = u => !u ? '' : /mansoori/i.test(u) ? 'Al-' + u.slice(3) : /sigma-11/i.test(u) ? 'SIGMA-11 Mobile ZFU' : /fixed/i.test(u) ? 'SIGMA Fixed ZFU' : u[0] + u.slice(1).replace(/ANMIA/, 'anmia');

/* ---------- the comment of an older row -> values ---------- */
function readComment(w) {
  w = String(w || ''); const n = re => { const m = re.exec(w); return m ? parseFloat(m[1].replace(/,/g, '')) : null; };
  const cl = /\bC\.?L\s*[=:]*\s*([\d.,]+)\s*(K?)\s*PPM/i.exec(w); let c = cl ? parseFloat(cl[1].replace(/,/g, '')) : null; if (isNum(c) && cl[2]) c *= 1000;
  return { h2s: n(/H2S\s*[=:]*\s*([\d.]+)/i), co2: n(/CO2\s*[=:]*\s*([\d.]+)/i), api: n(/API\s*[=:]*\s*([\d.]+)/i), mf: n(/M\.? ?F\.?\s*[=:]*\s*(\d*\.?\d+)/i), cl: c, tank: /M\.? ?F[^\n]{0,14}tank/i.test(w), sam: n(/SAM[^\d\n]{0,14}([\d.]+)/i), rt: n(/R\.? ?T\.?\s*[=:]*\s*([\d.]+)/i), pf: n(/P\.? ?F\.?\s*[=:]*\s*([\d.]+)/i) };
}
/* Remarks القديمة: الكلام · الـ Plan وما بعده · الـ N.B */
function splitRemarks(x) {
  x = String(x || '').replace(/\r/g, ''); const i = x.search(/●?\s*N\.?\s?B\b\s*[.:]/), a = i >= 0 ? x.slice(0, i) : x, nb = i >= 0 ? x.slice(i).replace(/^[●\s]*/, '● ').trim() : '';
  /* "& plan to adjust dose by lab team" جوه سطر حدث مش هي الـ Plan بتاعة التست */
  let p = -1; for (const m of a.matchAll(/\bplan\s*:?\s+(to|for|follow\w*)\b/gi)) if (!/(&|\band|\bwith|\bas|\bper)\s*$/i.test(a.slice(0, m.index))) { p = m.index; break; }
  if (p < 0) { const m = /\bplan\s*:?\s+(to|for|follow\w*)\b/i.exec(a); if (m && !/^[\s●*]*On\b/i.test(a.slice(a.lastIndexOf('\n', m.index) + 1))) p = m.index; }
  return { body: (p >= 0 ? a.slice(0, p) : a).trim(), plan: p >= 0 ? a.slice(p).trim() : '', nb };
}

/* ---------- choosing the last test ---------- */
const sysKey = s => { s = String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(); return /^MIN/.test(s) || /FLARE/.test(s) ? 'MIN' : s; };
const typeKey = s => { s = String(s || '').toUpperCase(); return /ESP/.test(s) ? 'ESP' : /SRP/.test(s) ? 'SRP' : /P\.?L\b|PLUNGER/.test(s) ? 'P.L' : /G\.?L/.test(s) ? 'G.L' : /G\.?W/.test(s) ? 'G.W' : /N\.?F/.test(s) ? 'N.F' : s; };
/* rows: صفوف البير الأقدم من التست، الأحدث في الأول وترتيبها زي التقرير جوه اليوم الواحد */
function lastTest(rows, date, system, v, k = 'O') {
  const old = rows.filter(r => r.d < date); if (!old.length) return null;
  const same = old.filter(r => sysKey(r.E) === sysKey(system)), pool = same.length ? same : old, d = pool[0].d, day = pool.filter(r => r.d === d);
  const row = isNum(v) && day.length > 1 ? day.slice().sort((a, b) => Math.abs((a[k] || 0) - v) - Math.abs((b[k] || 0) - v))[0] : day[0];
  return { row, day, head: day.find(r => r.X) || day[0] };
}

/* ---------- building the row ---------- */
const r0 = v => isNum(v) ? Math.round(v) : v;
const r3 = v => isNum(v) ? Math.round(v * 1000) / 1000 : v;
const r1 = v => isNum(v) ? Math.round(v * 10) / 10 : v;
const wcRound = v => !isNum(v) ? v : v < 1 ? 1 : Math.round(v);

function casing(txt) {
  if (!txt) return null;
  const t = String(txt).replace(/\s+/g, ' ').trim(), m = /^(\d+(?:\.\d+)?)?\s*(?:psi)?\s*[,&/]?\s*(.*)$/i.exec(t), n = m[1] || '0', s = m[2] || '';
  const st = /prod/i.test(s) ? 'open to prod.' : /close|\bcl\b/i.test(s) ? 'Closed' : /flare|sheet|atm/i.test(s) ? 'open to flare' : s.replace(/^psi\s*/i, '');
  return st || m[1] ? `${n} psi${st ? ' / ' + st : ''}` : null;
}

/* ctx: {well, rows (صفوف البير، الأحدث الأول), unit, set:{field:value}, lab:{state:'mtu'|'ok'|'lab', wc}, final} */
function build(t, ctx) {
  const date = ctx.date || (t.start ? addDays(t.start, 1) : null), all = ctx.rows || [], prev0 = all.find(r => r.d < date) || null;
  const run = []; const src = {}, notes = [], N = t.notes, lastN = k => N[k] && N[k].length ? N[k][N[k].length - 1] : null;
  const was = prev0 ? typeKey(prev0.D) : '', pump = !['ESP', 'SRP', 'G.L'].includes(was) && t.readings.some(r => !r.skip && isNum(r.v.hz) && r.v.hz > 0) ? 'ESP' : '';      // فيه هرتز في الشيت، وآخر تست كان Lifting مثلًا
  const type = ctx.type || pump || (prev0 ? typeKey(prev0.D) : t.map.ig ? 'G.L' : '');
  const status = ctx.type || pump || (prev0 ? String(prev0.D).replace(/\s*\n.*$/s, '').trim() : type), system = ctx.system || (prev0 ? prev0.E : '');
  const segs = t.segs.map(g => ({ g, a: average(t, g.i) })).filter(x => x.a.n && !(ctx.off || []).includes(x.g.i));
  const old = {}; for (const r of all) if (r.d < date && r.W) { const c = readComment(r.W); for (const k in c) if (old[k] === undefined || old[k] === null) old[k] = c[k]; if (r === all.filter(q => q.d < date && q.W)[5]) break; }
  const unit = ctx.unit || unitOf(t, prev0);
  const lab = ctx.lab || { state: 'ok' };

  /* قيم البير نفسه */
  const pick = (k, sheetVal) => { const v = isNum(sheetVal) ? sheetVal : null; if (v !== null) { src[k] = 'sheet'; return v; } if (isNum(old[k])) { src[k] = 'last'; return old[k]; } return null; };
  const clAvg = segs.map(x => x.a.cl).filter(isNum)[0];
  const chem = { h2s: pick('h2s', lastN('h2s')), co2: pick('co2', lastN('co2')), mf: pick('mf', lastN('mf')), api: pick('api', lastN('api')), cl: pick('cl', isNum(lastN('cl')) ? lastN('cl') : isNum(clAvg) && clAvg > 0 ? clAvg * (t.map.clK ? 1000 : 1) : null) };
  for (const k in ctx.chem || {}) if (k in chem) { chem[k] = ctx.chem[k]; src[k] = 'hand'; }
  const csg = casing(lastN('csgText')); let V = csg; src.V = csg ? 'sheet' : 'last'; if (!csg) { const q = all.find(r => r.d < date && r.V); V = q ? q.V : null; if (type === 'G.L') { V = null; src.V = ''; } }
  if (ctx.csg !== undefined) { V = ctx.csg; src.V = 'hand'; }

  /* أكتر من IG أو أكتر من هرتز: صف لكل واحد. غير كده: صف واحد بآخر فترة، والساعات كلها */
  const whole = list => {
    if (list.length < 2) return { ...list[0], ids: list.map(q => q.g.i) };
    const x = list[list.length - 1], ids = list.map(q => q.g.i), stop = t.readings.some(r => r.skip === 'واقف' && ids.includes(r.seg)), hrs = stop ? x.a.hrs : list.reduce((n, q) => n + q.a.hrs, 0);
    notes.push(`${isNum(x.g.hz) ? `${ltr(x.g.hz + ' HZ')}: ` : 'التست '}فيه ${list.length} فترات. اتاخد متوسط آخر فترة، والساعات ${hrs}`); return { g: x.g, a: { ...x.a, hrs }, ids };
  };
  let use = segs;
  if (type === 'ESP') { const by = []; for (const q of segs) { const l = by[by.length - 1]; if (l && l[0].g.run === q.g.run) l.push(q); else by.push([q]); } use = by.map(whole); }
  else if (segs.length > 1 && type !== 'G.L') use = [whole(segs)];
  const many = type === 'ESP' && use.length > 1;

  const rows = use.map(({ g, a, ids }) => {
    const R = { seg: g.i, A: date, B: ctx.well, C: ctx.zone || (prev0 ? prev0.C : ''), D: status, E: system, F: ctx.ck || (prev0 ? prev0.F : ''), n: a.n, t0: a.t0 };
    R.G = isNum(a.whp) ? r0(a.whp) : a.whpText || 'N/A'; R.H = r0(a.sep); R.I = r0(a.liq);
    const mtu = isNum(a.bsw) ? wcRound(a.bsw) : null; R.mtu = mtu; R.J = lab.state === 'lab' && isNum(lab.wc) ? lab.wc : mtu;
    let gas = a.gas;
    if (type === 'G.L') {
      R.M = r0(a.us); R.N = r0(a.ds); let ig = a.ig; if (!isNum(ig)) { const p = lastTest(all, date, system); if (p && isNum(p.row.O)) { ig = p.row.O; src.O = 'last'; notes.push('الـ IG مش مكتوب في الشيت. اتاخد من آخر تست'); } }
      R.O = r3(ig);
      if (isNum(gas) && isNum(R.O) && gas < R.O - .0005) { notes.push(`الغاز الكلي في الشيت ${r3(gas)} أقل من الـ IG ${R.O}. اتكتب FM gas صفر`); gas = R.O; }
      R.L = r3(gas); R.P = isNum(R.L) && isNum(R.O) ? r3(Math.max(0, R.L - R.O)) : null;
    } else {
      R.L = r3(isNum(gas) ? gas : 0); R.P = R.L;
      if (type === 'ESP') {
        const { list, def, mixed, loose } = runs(t, ids, 'hz' in g ? g.hz : undefined), told = ctx.run && typeof ctx.run === 'object' ? ctx.run[g.i] : ctx.run, pick = list.find(q => q.key === told) || list.find(q => q.key === def) || {}, hz = pick.hz, am = pick.amp;
        R.M = isNum(hz) ? hz : prev0 ? prev0.M : null; R.N = am || (prev0 ? prev0.N : null); const sm = isNum(hz) ? 'sheet' : 'last', sn = am ? 'sheet' : 'last'; if (src.M !== 'last') src.M = sm; if (src.N !== 'last') src.N = sn;
        const own = (ctx.set || {})[g.i] || {}, none = [sm === 'last' && !('M' in own) && 'الهرتز', sn === 'last' && !('N' in own) && 'الأمبير'].filter(Boolean);
        run.push({ seg: g.i, list, key: pick.key, def, mixed, asked: (list.length > 1 || (many && loose)) && !list.some(q => q.key === told) && !('N' in own) });
        if (none.length) notes.push(`مش لاقي ${none.join(' ولا ')} في الشيت${many ? ` لفترة الـ ${ltr(clock(a.t0))}` : ''}. المكتوب من آخر تست، راجعه`);
        if (mixed) notes.push('الشيت مكتوب فيه أكتر من هرتز من غير وقت التغيير، فاتعمل صف واحد. راجعه');
        R.T = isNum(a.pip) ? r0(a.pip) : 'N/A';
      }
      if (type === 'SRP') { R.M = prev0 ? prev0.M : null; src.M = 'last'; const sp = lastN('ps'); R.N = isNum(sp) ? sp : prev0 ? prev0.N : null; src.N = isNum(sp) ? 'sheet' : 'last'; }
    }
    R.R = a.hrs; R.U = r0(isNum(a.wht) ? a.wht : isNum(a.st) ? a.st : a.oilt); R.V = V; R.Y = unit; R.ship = isNum(a.ship) ? r3(a.ship) : null;
    const S = (ctx.set && ctx.set[g.i]) || {}; for (const k in S) R[k] = S[k];
    if (isNum(R.L) && isNum(R.O) && type === 'G.L' && S.P === undefined) R.P = r3(Math.max(0, R.L - R.O));
    R.K = isNum(R.I) && isNum(R.J) ? R.I * (1 - R.J / 100) : null; R.Q = isNum(R.P) && R.K > 0 ? R.P * 1e6 / R.K : 0; R.set = Object.keys(S);
    /* متوسط الشيت نفسه */
    const sh = g.sheet || {}; for (const [k, name, tol] of [['liq', 'BFPD', .01], ['bsw', 'BS&W', .03]]) if (isNum(sh[k]) && isNum(a[k]) && Math.abs(sh[k] - a[k]) > Math.max(tol * Math.abs(a[k]), k === 'bsw' ? .6 : 2)) notes.push(`متوسط الـ ${name} المكتوب في الشيت ${r1(sh[k])}، ومن القراءات ${r1(a[k])}`);
    return R;
  });
  if (!rows.length) return { rows, date, type, notes, src, chem, unit };
  if (prev0 && src.mf === 'sheet' && isNum(old.mf) && Math.abs(old.mf - chem.mf) > .05) notes.push(`الـ M.F في الشيت ${chem.mf}، وفي آخر تست كان ${old.mf}`);

  /* الصف اللي البير فضل عليه بينزل الأول */
  const finalSeg = rows.some(r => r.seg === ctx.final) ? ctx.final : rows[rows.length - 1].seg, chron = rows.slice();
  const ordered = [rows.find(r => r.seg === finalSeg), ...rows.filter(r => r.seg !== finalSeg).reverse()];
  const last = type === 'ESP' ? lastTest(all, date, system, rows.length > 1 ? chron[0].M : null, 'M') : lastTest(all, date, system, type === 'G.L' ? chron[0].O : null);
  const sam = { sam: isNum(lastN('sam')) ? lastN('sam') : old.sam, pf: isNum(lastN('pf')) ? lastN('pf') : old.pf, rt: old.rt }; src.sam = isNum(lastN('sam')) ? 'sheet' : 'last';

  for (const k of ['sam', 'rt', 'pf']) if (ctx.chem && k in ctx.chem) { sam[k] = ctx.chem[k]; src[k] = 'hand'; }
  const comment = ctx.comment !== undefined ? ctx.comment : commentText({ type, row: ordered[0], chem, lab, unit, sam, tank: old.tank && chem.mf === 1 });
  ordered[0].W = comment; for (const r of ordered.slice(1)) r.W = type === 'ESP' ? `On ${r.M} HZ` : `On IG = ${igText(r.O)} MMSCFD`;
  const rem = remarksText({ type, chron, finalRow: ordered[0], last, lab, sam, unit, older: all.filter(r => r.d < date) });
  ordered.forEach((r, i) => { r.X = i ? '' : (ctx.remarks !== undefined ? ctx.remarks : rem.text); });
  return { rows: ordered, date, type, system, sam, autoComment: commentText({ type, row: ordered[0], chem, lab, unit, sam, tank: old.tank && chem.mf === 1 }), autoRemarks: rem.text, last, notes: [...t.warn, ...notes], src, chem, unit, lab, finalSeg, run, logged: all.filter(r => r.d === date) };
}

const igText = v => v >= 1 ? Math.round(v * 100) / 100 : v;
const kppm = v => { const k = v / 1000; return k >= 10 ? Math.round(k) : r1(k); };
const isSigma = u => /sigma/i.test(String(u || ''));
/* مسار السائل والغاز في تستات الـ Min. Sep. */
const pathOf = (row, unit) => sysKey(row.E) !== 'MIN' ? '' : isNum(row.ship) || isSigma(unit) ? 'ship' : 'flare';
function commentText({ type, row, chem, lab, unit, sam, tank }) {
  const L = [], path = pathOf(row, unit);
  if (path) L.push(path === 'ship' ? '(Min. press., Liq. T/ tank & gas partially T/ prod.)' : '(Min. press., Liq. T/ tank & gas T/ flare)');
  const lead = type === 'G.L' && isNum(row.O) ? `On IG = ${igText(row.O)} MMSCFD, ` : type === 'ESP' && row.M ? `On ${row.M} HZ, ` : '';
  const wc = lab.state === 'ok' ? 'BS&W F/ MTU & lab' : lab.state === 'lab' && isNum(lab.wc) ? `BS&W F/ MTU = ${row.mtu} % & F/ lab = ${lab.wc} %` : 'BS&W F/ MTU & will be confirmed by lab';
  L.push(lead + wc); const c = [];
  if (isNum(chem.h2s)) c.push(`H2S= ${chem.h2s} PPM`); if (isNum(chem.co2)) c.push(`CO2= ${chem.co2} %`); if (isNum(chem.mf)) c.push(`M.F= ${chem.mf}${tank ? ' (Tank)' : ''}`);
  if (isNum(chem.api)) c.push(`API= ${chem.api}`); if (isNum(chem.cl) && chem.cl > 0) c.push(`CL= ${kppm(chem.cl)} KPPM`); if (c.length) L.push(c.join(', '));
  if (type === 'SRP') { const s = []; if (isNum(sam.sam)) s.push(`SAM= ${sam.sam} BF${isNum(sam.rt) ? ` @ R.T= ${sam.rt} %` : ''}`); else if (isNum(sam.rt)) s.push(`R.T= ${sam.rt} %`); if (isNum(sam.pf)) s.push(`P.F= ${sam.pf} %`); if (s.length) L.push(s.join(', ')); }
  if (path && isNum(row.ship)) L.push(`"Gas to production line +/- ${row.ship} MMSCFD"`);
  if (unit) L.push(unitShort(unit));
  return L.join('\n');
}

/* الكلام اللي بيتنقل من آخر تست: غلطات الكتابة بس اللي بتتصلح، والأرقام والأسماء زي ما هي */
const TYPOS = { upgarde: 'upgrade', accompained: 'accompanied', acompanied: 'accompanied', latetr: 'later', parameterst: 'parameters', paramters: 'parameters', monotoring: 'monitoring', performe: 'perform', perfom: 'perform', perfoming: 'performing', performane: 'performance', peformance: 'performance', stiulation: 'stimulation', inhibiter: 'inhibitor', prodction: 'production', recoded: 'recorded', recoreded: 'recorded', treament: 'treatment', tretment: 'treatment', treatement: 'treatment', decresaed: 'decreased', decresed: 'decreased', decreassed: 'decreased', decresead: 'decreased', decrese: 'decrease', increse: 'increase', incease: 'increase', increae: 'increase', incresae: 'increase', increaed: 'increased', incrased: 'increased', incraesed: 'increased', increeased: 'increased', incresed: 'increased', lquid: 'liquid', coindition: 'condition', comapared: 'compared', confrimed: 'confirmed', confimed: 'confirmed', presuure: 'pressure', pressre: 'pressure', fluctation: 'fluctuation', fluctuatuion: 'fluctuation', flactuation: 'fluctuation', fluctauted: 'fluctuated', flucated: 'fluctuated', fluculated: 'fluctuated', puming: 'pumping', optmize: 'optimize', optimime: 'optimize', performrd: 'performed', frormation: 'formation', formtion: 'formation', cheked: 'checked', frquency: 'frequency', initailly: 'initially', intial: 'initial', gardually: 'gradually', opended: 'opened', droped: 'dropped', retrive: 'retrieve', retreive: 'retrieve', retreived: 'retrieved', intgrity: 'integrity', resevoir: 'reservoir', nippple: 'nipple', tsting: 'testing', contnue: 'continue', thrrough: 'through', improvemnt: 'improvement', imrovement: 'improvement', impronement: 'improvement', folloiwng: 'following', shoewd: 'showed', showd: 'showed', shaowed: 'showed', undeload: 'underload', perorating: 'perforating', inavailability: 'unavailability' };
function tidy(x) {
  if (!x) return x;
  x = x.replace(/[A-Za-z]{5,}/g, w => { const f = TYPOS[w.toLowerCase()]; return !f ? w : w === w.toUpperCase() ? f.toUpperCase() : /^[A-Z]/.test(w) ? f[0].toUpperCase() + f.slice(1) : f; });
  for (const [o, c] of ['{}', '[]']) if (x.split(o).length !== x.split(c).length) x = x.split(o).join('').split(c).join('');
  return x.replace(/\b([a-z]{4,}) \1\b/g, '$1').replace(/^plan\b/gm, 'Plan').replace(/^(Plan(?: to)?) follow(?:ed)?[ -]+-?up\b/gim, '$1 follow up').replace(/^Plan (follow up)/gm, 'Plan to $1').replace(/^Plan following up/gm, 'Plan to follow up').replace(/^(Plan[^\n]*?)\s+([.,])/gm, '$1$2').replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n');
}

/* الحدود دي محسوبة من تستات من مارس لديسمبر 2026: امتى المهندسين كتبوا normal وامتى slight */
const NORMAL_BF = 7, NORMAL_PC = 2.5;
const isNormal = (d, p) => Math.abs(d) <= NORMAL_BF || Math.abs(d) <= Math.abs(p) * NORMAL_PC / 100;
const isSlight = (d, p) => { const a = Math.abs(d), pc = p ? a / Math.abs(p) * 100 : 100; return (a <= 12 && pc < 25) || (a <= 35 && pc < 6); };
const PLAN = { ESP: 'Plan to follow up well parameters and test same later.', 'G.L': 'Plan to follow up gas lift parameters till test same later.', SRP: 'Plan to follow up SRP parameters till test same later on.', 'G.W': 'Plan to follow up the well till test same later.', 'N.F': 'Plan to follow up well parameters till test same later.' };
const ampRange = v => (String(v === null || v === undefined ? '' : v).match(/\d+(\.\d+)?/g) || []).map(Number);
/* PIP increased F/ 409 psi T/ 420 psi · الفرق الصغير مش بيتكتب */
function change(name, a, b, tol, unit) {
  if (!isNum(a) || !isNum(b) || Math.abs(b - a) <= tol) return '';
  return `${name} ${b > a ? 'increased' : 'decreased'} F/ ${a}${unit} T/ ${b}${unit}`;
}
/* الـ Plan والأحداث والـ N.B من آخر تست. اللي ناقص منهم يتجاب من اللي قبله */
function carried(last, older) {
  const P = splitRemarks(last && last.head && last.head.X);
  if (!P.plan) {                                              // "Normal test." من غير Plan: الأحداث لوحدها
    const ev = /(?:^|\n|\. *)((?:On (?:the )?\d{1,2}[-/ ]?\w+[-/ .]+\d{2,4}|\*+ ?(?:Last|On)|Last DFL)[\s\S]*)$/i.exec(P.body);
    for (const r of older) if (r.X) { const q = splitRemarks(r.X); if (q.plan) { P.plan = q.plan.split(/\n/)[0]; break; } }
    if (ev) P.plan = [P.plan, ev[1].trim()].filter(Boolean).join('\n');
  }
  if (!P.nb) for (const r of older) if (r.X) { const q = splitRemarks(r.X); if (q.nb) { P.nb = q.nb; break; } }
  P.plan = tidy(P.plan); P.nb = tidy(P.nb); return P;
}
function remarksText({ type, chron, finalRow, last, lab, sam, older, unit }) {
  const c = chron[0], p = last && last.row, P = carried(last, older || []), min = sysKey(c.E) === 'MIN';
  const labNote = lab.state === 'mtu' ? ' (will be confirmed by lab)' : ' (confirmed by lab)', ig = igText;
  let on = type === 'ESP' && c.M ? ` on Freq ${c.M} HZ` : type === 'G.L' && isNum(c.O) ? ` on IG = ${ig(c.O)} MMSCFD` : '';
  if (type === 'ESP' && p && isNum(p.M) && p.M > 0 && isNum(c.M) && Math.abs(p.M - c.M) >= .5) on = ` after ${c.M > p.M ? 'increasing' : 'decreasing'} Freq F/ ${p.M} T/ ${c.M} HZ`;
  const path = pathOf(c, unit), way = path === 'ship' ? ` (Liquid to tank & gas partially to PL${isSigma(unit) ? ' using SIGMA compressor' : ''})` : path ? ' (Liquid to tank & gas to flare)' : '';
  let s = min ? `Cont. testing the well on Min. Sep. pressure${way}${on}` : `Tested the well${on}`;
  const wcNow = isNum(c.J) ? c.J : null, gasWell = type === 'G.W' || type === 'N.F';
  if (c.I === 0) {
    s += ', showed no liquid return' + (isNum(c.L) && c.L > 0 ? ` with gas rate ${c.L} MMSCFD` : '') + '.';
  } else if (min) {
    s += `, showed avg liquid rate +/- ${c.I} BFPD` + (wcNow !== null ? ` with avg WC ${wcNow} %${labNote}` : '') + (isNum(c.L) ? `, and avg total gas rate ${c.L} MMSCFD` : '') + (isNum(c.ship) ? ` while Gas to production line +/- ${c.ship} MMSCFD` : '') + '.';
  } else if (!p || !isNum(p.I)) {
    s += `, showed avg liquid rate ${c.I} BFPD` + (wcNow !== null ? ` with ${wcNow}% WC${labNote}` : '') + (gasWell && isNum(c.L) ? `, and formation gas ${c.L} MMSCFD` : '') + '.';
  } else {
    const d = Math.round(c.I - p.I), normal = isNormal(d, p.I), wh = [];
    /* تست normal: المهندسين بيكتبوه قصير، ويذكروا التغيير الكبير بس */
    const big = (a, b) => normal ? b : a;
    s += normal ? ', showed normal test' + (gasWell ? ` with avg ${c.I} BFPD` : '') : `, showed ${isSlight(d, p.I) ? 'slight ' : ''}${d > 0 ? 'increase' : 'drop'} in liquid rate by +/- ${Math.abs(d)} BFPD with avg ${c.I} BFPD`;
    const wp = isNum(p.J) ? r1(p.J) : null, wcMoved = isNum(wcNow) && wp !== null && Math.abs(wcNow - wp) >= big(1, 3);
    if (wcMoved) wh.push(`WC ${wcNow > wp ? 'increased' : 'decreased'} F/ ${wp}% T/ ${wcNow}%${labNote}`);
    else if (!normal && isNum(wcNow)) s += (wp !== null ? ` at the same WC ${wcNow}%` : ` with ${wcNow}% WC`) + (lab.state === 'mtu' || wp === null ? labNote : '');
    if (type === 'ESP') {
      wh.push(change('PIP', isNum(p.T) ? Math.round(p.T) : null, c.T, big(10, 30), ' psi'));
      const a = ampRange(c.N), b = ampRange(p.N); if (a.length && b.length) { if (Math.abs(mean(a) - mean(b)) > big(1, Math.max(3, mean(b) * .1))) wh.push(`motor current ${mean(a) > mean(b) ? 'increased' : 'decreased'} F/ ${p.N} T/ ${c.N} A`); }
    } else if (type === 'G.L') wh.push(change('DSP', isNum(p.N) ? Math.round(p.N) : null, c.N, big(15, 30), ' psi'));
    else if (type === 'SRP') { if (isNum(sam.sam) && !normal) wh.push(`SAM reading ${sam.sam} BFPD${isNum(sam.rt) ? ` @ R.T ${sam.rt} %` : ''}`); }
    if (gasWell) {
      const g = change('formation gas', isNum(p.L) ? r3(p.L) : null, c.L, .03 * (p.L || 1), ' MMSCFD'); if (g) wh.push(g); else if (isNum(c.L)) s += `, and formation gas ${c.L} MMSCFD`;
      if (isNum(p.G) && isNum(c.G) && Math.abs(c.G - p.G) > 50) { const k = Math.round(c.G - p.G); wh.push(`WHFP ${k > 0 ? 'increased' : 'decreased'} F/ ${Math.round(p.G)} psi T/ ${Math.round(c.G)} psi (${k > 0 ? '+' : '-'} ${Math.abs(k)} psi)`); }
    }
    const y = wh.filter(Boolean); if (y.length) s += ', while ' + (y.length > 1 ? y.slice(0, -1).join(', ') + ' and ' + y[y.length - 1] : y[0]);
    s += `${normal && !y.length && !gasWell ? '' : ','} compared to last test dated ${longDate(p.d)}.`;
  }
  chron.slice(1).forEach((r, i) => {
    const q = chron[i]; if (!isNum(r.O) || !isNum(q.O)) return; const d = Math.round(r.I - q.I), up = r.O > q.O;
    s += ` After that ${up ? 'increased' : 'decreased'} IG to ${ig(r.O)} MMSCFD, showed ` + (Math.abs(d) <= NORMAL_BF ? `almost the same liquid rate ${r.I} BFPD` : `${d > 0 ? 'increase' : 'drop'} in avg liquid rate F/ ${q.I} BFPD T/ ${r.I} BFPD`) + (isNum(r.N) && isNum(q.N) && Math.abs(r.N - q.N) > 5 ? ` and DSP ${r.N > q.N ? 'increased' : 'decreased'} F/ ${q.N} psi T/ ${r.N} psi` : '') + '.';
  });
  if (chron.length > 1 && isNum(finalRow.O)) s += finalRow === chron[chron.length - 1] ? ` So kept the well on IG ${ig(finalRow.O)} MMSCFD.` : ` So returned IG to ${ig(finalRow.O)} MMSCFD.`;
  /* كل هرتز بعد الأول: زي ما بيتكتب في Well Test */
  if (type === 'ESP' && chron.length > 1) {
    chron.slice(1).forEach((r, i) => {
      const q = chron[i], d = Math.round(r.I - q.I), wc = isNum(r.J) ? isNum(q.J) && Math.abs(r.J - q.J) < 1 ? ' with the same WC' : ` with ${r.J}% WC` : '', pip = change('PIP', q.T, r.T, 10, ' psi');
      s += ` ${isNum(r.M) && isNum(q.M) ? (r.M > q.M ? 'Increased' : 'Decreased') + ` Freq T/ ${r.M} HZ` : `On Freq ${r.M} HZ`}, showed ` + (r.I === 0 ? 'no liquid return' : isNormal(d, q.I) ? `almost the same liquid rate with avg ${r.I} BFPD${wc}` : `${d > 0 ? 'increase' : 'drop'} in liquid rate by +/- ${Math.abs(d)} BFPD with avg ${r.I} BFPD${wc}`) + (pip ? `, while ${pip}` : '') + '.';
    });
    if (finalRow !== chron[chron.length - 1]) s += ` So returned Freq to ${finalRow.M} HZ.`;
  }
  const base = min ? 'Plan to Cont. testing the well on Min. Sep. pressure.' : PLAN[type] || PLAN['N.F'];
  /* آخر تست كان Min. Sep. والبير رجع إنتاج (أو العكس): سطر الـ Plan القديم مبقاش ينفع، والأحداث اللي تحته بتفضل */
  { const [h, ...ev] = P.plan.split('\n'), was = /min\.? ?sep/i.test(h); if (/^plan/i.test(h) && (was && !min || min && !was && /test same later|test the well later/i.test(h))) P.plan = [base, ...ev].join('\n'); }
  const plan = !P.plan ? base : /^plan/i.test(P.plan) ? P.plan : base + '\n' + P.plan;
  return { text: `● Remarks:- ${s}\n${plan}${P.nb ? '\n' + P.nb : ''}`, plan, nb: P.nb };
}
/* نص الميل: من غير الـ N.B */
const api = { read, average, build, matchWell, pickWell, wellName, nameKey: s => tokens(s).join(' '), lastTest, splitRemarks, readComment, latinDigits, dateIn, addDays, longDate, isNum, UNITS, typeKey, sysKey, wcRound };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
