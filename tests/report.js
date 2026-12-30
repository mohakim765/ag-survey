/* تقرير الهندسية: ملف الإكسل بيتفتح جوه الجهاز نفسه (مش بيترفع على السيرفر)، والتعديل بيتعمل في الخانات المطلوبة بس،
   عشان الماكرو والزراير والمعادلات وباقي الشيتات تفضل زي ما هي.
   open(JSZip, buf) -> الملف · samples(book) -> عينات التستات · lab(book, ...) -> نتيجة المعمل في التقرير القديم
   next(book, ...) -> تقرير اليوم الجديد. مفيش هنا أي اسم بير. */
(function (root) {
'use strict';
const E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Engine;
const isNum = v => typeof v === 'number' && isFinite(v);
const MAIN = 'DIST ENG. Daily activity', OIL = 'Updated Well Test Data', GAS = 'Gas Wells', FORMS = 'Forms', SUM = 'SUMMARY', GLS = 'Gas Lift Survey', RD = 'AG Oil Wells Reading', INP = 'Input Data';

/* ---------- xml ---------- */
const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = s => s.replace(/<rPh[\s\S]*?<\/rPh>/g, '').replace(/<[^>]*>/g, '').replace(/&(lt|gt|quot|apos|amp|#x?[0-9a-fA-F]+);/g, (m, k) => k === 'lt' ? '<' : k === 'gt' ? '>' : k === 'quot' ? '"' : k === 'apos' ? "'" : k === 'amp' ? '&' : String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : +k.slice(1))).replace(/_x000D_/g, '').replace(/\r/g, '');
const LET = []; const let_ = n => LET[n] || (LET[n] = n > 26 ? let_(Math.floor((n - 1) / 26)) + String.fromCharCode(65 + (n - 1) % 26) : String.fromCharCode(64 + n));
const num_ = s => { let n = 0; for (const c of s) n = n * 26 + c.charCodeAt(0) - 64; return n; };
const serial = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5), isoOf = n => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5).toISOString().slice(0, 10);
const same = (a, b) => E.nameKey(String(a || '')) === E.nameKey(String(b || ''));
const g15 = v => String(+v.toPrecision(15));

/* الخطوط زي التقرير: علامة حمرا، التاريخ والـ Plan تحتهم خط، والأحداث تاريخها أخضر */
const font = (sz, f = '', rgb = '') => `<rPr>${f.includes('b') ? '<b/>' : ''}${f.includes('i') ? '<i/>' : ''}${f.includes('u') ? '<u/>' : ''}<sz val="${sz}"/>${rgb ? `<color rgb="FF${rgb}"/>` : ''}<rFont val="Arial"/><family val="2"/></rPr>`;
const run = (t, f) => t === '' ? '' : `<r>${f}<t xml:space="preserve">${esc(t)}</t></r>`;
function richRemarks(text) {
  const out = [], red = '000000' && 'FF0000', head = (l, name) => { const m = new RegExp(`^[●•*\\s]*${name}\\s*:?\\s*-?\\s*`, 'i').exec(l); return m ? l.slice(m[0].length) : null; }; let nb = false;
  String(text).replace(/\r/g, '').split('\n').forEach((l, i) => {
    if (i) out.push(run('\n', font(18)));
    const r = head(l, 'Remarks'), n = head(l, 'N\\.?\\s?B');
    if (r !== null || n !== null) { nb = n !== null; out.push(run('● ', font(18, 'b', red)), run(nb ? 'N.B' : 'Remarks', font(18, 'bu', red)), run(':-', font(18, 'b', red)), run(' ', font(18))); l = nb ? n : r; }
    const pad = ' '.repeat(22), plan = !nb && /^\s*plan\b/i.test(l), ev = !nb && /^\s*((?:On )?(?:the )?\d{1,2}[- /](?:[A-Za-z]{3,9}|\d{1,2})[- /.]+\d{2,4}\s*[,:]?)/i.exec(l);
    if (plan) { out.push(run(pad, font(18)), run(l.trim(), font(18, 'bu'))); return; }
    if (ev) { out.push(run(pad, font(18)), run(ev[1].trim(), font(18, 'bu', '008200')), run(' ' + l.slice(ev[0].length).trim(), font(18))); return; }
    const d = !nb && r !== null && /^(.*(?:last test|test) (?:dated |on )?)(\d{1,2}-[A-Z][a-z]{2}-\d{4})(.*)$/.exec(l);
    if (d) out.push(run(d[1], font(18)), run(d[2], font(18, 'bu')), run(d[3], font(18))); else out.push(run(l, font(18)));
  });
  return out.join('');
}
const richComment = text => String(text || '').replace(/\r/g, '').split('\n').map((l, i, a) => (i ? run('\n', font(14)) : '') + (/BS&W|W\.C F/i.test(l) || (i === a.length - 1 && i > 0) ? run(l, font(14, 'bu', 'C00000')) : run(l, font(14)))).join('');
function richUnit(text) { const m = /^[●•*\s]*(A\/M unit)\s*:?\s*-?\s*([\s\S]*)$/i.exec(text); return m ? run('● ', font(18, 'b', 'FF0000')) + run('A/M unit', font(18, 'bu', 'FF0000')) + run(':  ', font(18, 'b', 'FF0000')) + run(m[2], font(18, 'b')) : run(text, font(18, 'b')); }

/* ---------- المعادلات: مراجع الصفوف لما الصفوف تتنقل ---------- */
const TOK = /"(?:[^"]|"")*"|((?:'(?:[^']|'')+'|\[?[A-Za-z_][\w. \]]*)!)?(\$?)([A-Z]{1,3})(\$?)(\d{1,7})(?::(\$?)([A-Z]{1,3})(\$?)(\d{1,7}))?(?![\w(.])|[A-Za-z_][\w.]*|\[[^\]]*\]/g;
/* map: صف قديم -> صف جديد. own: مراجع من غير اسم شيت. name: مراجع باسم الشيت ده */
const mapRefs = (f, map, own, name) => f.replace(TOK, (m, sh, a, c, b, r, a2, c2, b2, r2) => { if (r === undefined) return m; if (sh ? !(name && sh.replace(/^'|'?!$/g, '') === name) : !own) return m; return `${sh || ''}${a}${c}${b}${map(+r)}${r2 ? `:${a2}${c2}${b2}${map(+r2)}` : ''}`; });
const moveRefs = (f, dr, dc) => f.replace(TOK, (m, sh, a, c, b, r, a2, c2, b2, r2) => { if (r === undefined) return m; const one = (x, y, z, w) => `${x}${x ? y : let_(num_(y) + dc)}${z}${z ? w : +w + dr}`; return `${sh || ''}${one(a, c, b, r)}${r2 ? ':' + one(a2, c2, b2, r2) : ''}`; });

/* ---------- شيت واحد ---------- */
class Sheet {
  constructor(xml, str) {
    this.str = str; const i = xml.indexOf('<sheetData'), j = xml.indexOf('>', i) + 1, k = xml.indexOf('</sheetData>'); this.head = xml.slice(0, j); this.tail = xml.slice(k); this.rows = new Map(); this.cache = new Map(); this.dirty = false;
    const re = /<row\b([^>]*?)(\/>|>)/g, body = xml.slice(j, k); let m;
    while ((m = re.exec(body))) { const n = +/\br="(\d+)"/.exec(m[1])[1]; let c = ''; if (m[2] === '>') { const e = body.indexOf('</row>', re.lastIndex); c = body.slice(re.lastIndex, e); re.lastIndex = e + 6; } this.rows.set(n, { at: m[1].replace(/\s*\br="\d+"/, '').replace(/\s*\bspans="[^"]*"/, ''), c }); }
  }
  cells(r) {
    if (this.cache.has(r)) return this.cache.get(r); const o = new Map(), row = this.rows.get(r); if (row) { const re = /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let m; while ((m = re.exec(row.c))) o.set(num_(m[1]), { at: m[2].trim(), body: m[3] || '' }); }
    this.cache.set(r, o); return o;
  }
  cell(r, c) { return this.cells(r).get(c); }
  get(r, c) {
    const x = this.cell(r, c); if (!x || !x.body) return null; const t = (/\bt="(\w+)"/.exec(x.at) || [])[1]; if (t === 'inlineStr') return plain(x.body); const v = /<v[^>]*>([\s\S]*?)<\/v>/.exec(x.body); if (!v) return null;
    return t === 's' ? this.str(+v[1]) : t === 'str' || t === 'e' ? plain(v[1]) : t === 'b' ? +v[1] : +v[1];
  }
  formula(r, c) { const x = this.cell(r, c), m = x && /<f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/.exec(x.body); return m ? { at: m[1], f: m[2] === undefined ? null : plain(m[2]) } : null; }
  style(r, c) { const x = this.cell(r, c), m = x && /\bs="(\d+)"/.exec(x.at); return m ? +m[1] : 0; }
  /* v: رقم أو نص أو null · o: { s: تنسيق, f: معادلة, rich: نص ملون } */
  set(r, c, v, o = {}) {
    if (!this.rows.has(r)) { this.rows.set(r, { at: '', c: '' }); this.sorted = false; } const s = o.s !== undefined ? o.s : this.style(r, c), st = s ? `s="${s}"` : ''; let x;
    const f = o.f ? `<f>${esc(o.f).replace(/&quot;/g, '"')}</f>` : '';
    if (o.rich) x = { at: `${st} t="inlineStr"`.trim(), body: `<is>${o.rich}</is>` };
    else if (isNum(v)) x = { at: st, body: `${f}<v>${g15(v)}</v>` };
    else if (f) x = { at: `${st} t="str"`.trim(), body: `${f}<v>${esc(v === null || v === undefined ? '' : v)}</v>` };
    else if (v === null || v === undefined || v === '') x = { at: st, body: '' };
    else x = { at: `${st} t="inlineStr"`.trim(), body: `<is><t xml:space="preserve">${esc(v)}</t></is>` };
    this.cells(r).set(c, x); this.touch(r);
  }
  paint(r, c, s) { const x = this.cell(r, c) || { at: '', body: '' }; this.cells(r).set(c, { at: (/\bs="\d+"/.test(x.at) ? x.at.replace(/\bs="\d+"/, `s="${s}"`) : `s="${s}" ${x.at}`).trim(), body: x.body }); this.touch(r); }
  /* تغيير كلام جوه نص ملون: الجزء اللي اتغير بس، والألوان زي ما هي */
  edit(r, c, text, make) {
    const x = this.cell(r, c), n = x && /\bt="s"/.test(x.at) && /<v>(\d+)<\/v>/.exec(x.body), si = n ? this.str.raw(+n[1]) : x && /<is>([\s\S]*)<\/is>/.test(x.body) ? /<is>([\s\S]*)<\/is>/.exec(x.body)[1] : '', R = [...si.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<r>([\s\S]*?)<\/r>/g)].map(m => ({ f: (/<rPr>[\s\S]*?<\/rPr>/.exec(m[1]) || [''])[0], t: plain(m[1].replace(/<rPr>[\s\S]*?<\/rPr>/, '')) })), old = R.map(q => q.t).join('');
    if (!R.length || old !== this.get(r, c)) { this.set(r, c, null, { rich: make(text) }); return; }
    let a = 0, z = 0; while (a < old.length && a < text.length && old[a] === text[a]) a++; while (z < old.length - a && z < text.length - a && old[old.length - 1 - z] === text[text.length - 1 - z]) z++;
    const cut = old.length - z, put = text.slice(a, text.length - z); let at = 0, done = false;
    for (const q of R) { const b = at + q.t.length, i = Math.max(a, at) - at, j = Math.min(cut, b) - at, here = !done && a <= b && (a < b || q === R[R.length - 1] || a === cut); at = b; if (here) { q.t = q.t.slice(0, i) + put + q.t.slice(Math.max(i, j)); done = true; } else if (j > i && i >= 0) q.t = q.t.slice(0, i) + q.t.slice(j); }
    this.set(r, c, null, { rich: R.map(q => run(q.t, q.f)).join('') });
  }
  copy(r, c, from) { const x = this.cell(from[0], from[1]); if (x) { this.cells(r).set(c, { ...x }); this.touch(r); } }
  touch(r) { const row = this.rows.get(r); if (row) row.d = true; this.dirty = true; }
  show(r, on) { const row = this.rows.get(r); if (!row) return; row.at = row.at.replace(/\s*\bhidden="\w+"/, ''); if (!on) row.at += ' hidden="1"'; this.dirty = true; }
  hidden(r) { const row = this.rows.get(r); return !!row && /\bhidden="(1|true)"/.test(row.at); }
  height(r, h) { const row = this.rows.get(r); if (row) { row.at = row.at.replace(/\s*\b(ht|customHeight)="[^"]*"/g, '') + ` ht="${h}" customHeight="1"`; this.dirty = true; } }
  last() { return Math.max(...this.rows.keys()); }
  /* كل معادلة مشتركة تبقى مكتوبة في خانتها، عشان الصفوف تتنقل من غير ما تتكسر */
  unshare() {
    const M = {}; for (const [r, row] of this.rows) { if (!row.c.includes('t="shared"')) continue; for (const [c, x] of this.cells(r)) { const m = /<f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/.exec(x.body); if (!m || !/t="shared"/.test(m[1])) continue; const si = /si="(\d+)"/.exec(m[1])[1]; if (m[2]) M[si] = { r, c, f: plain(m[2]) }; } }
    for (const [r, row] of this.rows) { if (!row.c.includes('t="shared"')) continue; for (const [c, x] of this.cells(r)) { const m = /<f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/.exec(x.body); if (!m || !/t="shared"/.test(m[1])) continue; const q = M[/si="(\d+)"/.exec(m[1])[1]]; const f = m[2] ? plain(m[2]) : q ? moveRefs(q.f, r - q.r, c - q.c) : null; x.body = x.body.replace(m[0], f === null ? '' : `<f>${esc(f).replace(/&quot;/g, '"')}</f>`); this.touch(r); } }
  }
  rowXml(r) { const row = this.rows.get(r); if (!row.d) return row.c; return [...this.cells(r)].sort((a, b) => a[0] - b[0]).map(([c, x]) => `<c r="${let_(c)}${r}"${x.at ? ' ' + x.at : ''}${x.body ? `>${x.body}</c>` : '/>'}`).join(''); }
  xml() { const l = []; for (const r of [...this.rows.keys()].sort((a, b) => a - b)) { const row = this.rows.get(r), c = this.rowXml(r); l.push(`<row r="${r}"${row.at.trim() ? ' ' + row.at.trim() : ''}${c ? `>${c}</row>` : '/>'}`); } return this.head + l.join('') + this.tail; }
}

/* ---------- الملف ---------- */
async function open(JSZip, buf, name) {
  const bad = m => { throw new Error(m || 'ده مش تقرير الهندسية. اختار ملف WD Dist Eng Activities'); };
  let zip = await JSZip.loadAsync(buf).catch(() => bad()); const inner = Object.values(zip.files).find(f => !f.dir && /\.xlsm$/i.test(f.name));
  if (inner) { name = inner.name.split('/').pop(); zip = await JSZip.loadAsync(await inner.async('uint8array')).catch(() => bad()); }
  const text = async p => { const f = zip.file(p); return f ? f.async('string') : ''; }, book = await text('xl/workbook.xml'), rels = await text('xl/_rels/workbook.xml.rels'); if (!book) bad();
  const path = {}; for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = /\bId="([^"]+)"/.exec(m[0]), t = /\bTarget="([^"]+)"/.exec(m[0]); if (id && t) path[id[1]] = t[1].startsWith('/') ? t[1].slice(1) : 'xl/' + t[1]; }
  const at = {}; for (const m of book.matchAll(/<sheet\b[^>]*>/g)) at[plain((/\bname="([^"]*)"/.exec(m[0]) || [])[1] || '').trim()] = path[(/\br:id="([^"]+)"/.exec(m[0]) || [])[1]];
  if (!at[MAIN] || !at[OIL] || !at[FORMS]) bad();
  const ss = await text('xl/sharedStrings.xml'), pos = []; for (let i = 0; ;) { i = ss.indexOf('<si', i); if (i < 0) break; const c = ss.charCodeAt(i + 3); if (c === 62 || c === 47) pos.push(i); i += 3; }
  const memo = new Map(), str = n => { if (!memo.has(n)) { const a = pos[n], b = n + 1 < pos.length ? pos[n + 1] : ss.length; memo.set(n, a === undefined ? '' : plain(ss.slice(a, b))); } return memo.get(n); };
  str.raw = n => { const a = pos[n]; return a === undefined ? '' : ss.slice(a, n + 1 < pos.length ? pos[n + 1] : ss.length); };
  const B = { zip, name: name || '', at, book, str, S: {}, styles: null };
  for (const n of [MAIN, OIL, GAS, FORMS, SUM, GLS, RD, INP]) if (at[n]) B.S[n] = new Sheet(await text(at[n]), str);
  const u = B.S[MAIN].get(1, 21); if (!isNum(u)) bad('مش لاقي تاريخ التقرير في الخانة U1'); B.day = isoOf(u); return B;
}
/* تنسيق خانة بنفس شكلها وخلفية صفرا، زي ما الماكرو بيعمل */
async function yellow(B, s) {
  if (!B.styles) { const x = await B.zip.file('xl/styles.xml').async('string'); const a = x.indexOf('<cellXfs'), b = x.indexOf('</cellXfs>'), fa = x.indexOf('<fills'), fb = x.indexOf('</fills>'); B.styles = { x, a, b, fa, fb, xf: x.slice(x.indexOf('>', a) + 1, b).match(/<xf\b[^>]*?\/>|<xf\b[\s\S]*?<\/xf>/g), nf: (x.slice(x.indexOf('>', fa) + 1, fb).match(/<fill>|<fill\/>/g) || []).length, add: [], memo: new Map() }; }
  const T = B.styles; if (T.memo.has(s)) return T.memo.get(s);
  const src = T.xf[s] || '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>', id = T.xf.length + T.add.length; T.add.push(src.replace(/\bfillId="\d+"/, `fillId="${T.nf}"`).replace(/\s*applyFill="\w+"/, '').replace(/^<xf\b/, '<xf applyFill="1"')); T.memo.set(s, id); return id;
}
const YELLOW = '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill>';
async function save(B, JSZip) {
  for (const n in B.S) if (B.S[n].dirty) B.zip.file(B.at[n], B.S[n].xml(), { createFolders: false });
  if (B.styles && B.styles.add.length) {
    const T = B.styles, n = T.xf.length + T.add.length; let x = T.x.slice(0, T.b) + T.add.join('') + T.x.slice(T.b); x = x.replace(/<cellXfs count="\d+"/, `<cellXfs count="${n}"`);
    x = x.slice(0, T.fb) + YELLOW + x.slice(T.fb); x = x.replace(/<fills count="\d+"/, `<fills count="${T.nf + 1}"`); B.zip.file('xl/styles.xml', x, { createFolders: false });
  }
  let book = B.book.replace(/<calcPr\b[^>]*\/>/, m => m.replace(/\s*fullCalcOnLoad="\w+"/, '').replace('/>', ' fullCalcOnLoad="1"/>')); B.zip.file('xl/workbook.xml', book, { createFolders: false });
  if (B.zip.file('xl/calcChain.xml')) {                             // ترتيب الحساب القديم: الإكسل بيعمله تاني لوحده
    B.zip.remove('xl/calcChain.xml'); for (const [p, re] of [['[Content_Types].xml', /<Override\b[^>]*calcChain[^>]*\/>/], ['xl/_rels/workbook.xml.rels', /<Relationship\b[^>]*calcChain[^>]*\/>/]]) B.zip.file(p, (await B.zip.file(p).async('string')).replace(re, ''), { createFolders: false });
  }
  const xlsm = await B.zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } }), out = new JSZip(); out.file(B.name, xlsm);      // أي ملف فيه ماكرو بيطلع جوه ZIP
  return { name: B.name.replace(/\.xlsm$/i, '') + '.zip', data: await out.generateAsync({ type: 'uint8array', compression: 'STORE' }), xlsm };
}

/* ---------- أقسام الوحدات وصفوف التستات ---------- */
function layout(sh) {
  const U = [], rows = [...sh.rows.keys()].sort((a, b) => a - b); let u = null, b = null;
  for (const r of rows) {
    if (r < 30) continue; const a = sh.get(r, 1); if (typeof a !== 'string') continue; const s = a.trim();
    if (/^\[\d+\]/.test(s)) { u = { r, name: s, blocks: [], am: 0, end: 0 }; if (U.length) U[U.length - 1].end = r - 1; U.push(u); b = null; continue; } if (!u) continue;
    if (/^Well Name$/i.test(s) && !u.am) { b = { h: r, top: r + 1 }; u.blocks.push(b); }
    else if (b && /^Diff\.?$/i.test(s)) { b.diff = r; b.rem = r + 1; let n = 1; while (b.top + n < r && !isNum(sh.get(b.top + n, 1))) n++; const t = []; for (let i = 0; i < n; i++) if (i === 0 || isNum(sh.get(b.top + i, 8))) t.push(b.top + i); b.tests = t; const w = sh.get(b.top, 1); b.well = typeof w === 'string' ? w.trim() : ''; b = null; }
    else if (/^[●•*\s]*A\/M unit/i.test(s) && !u.am) u.am = r;
  }
  if (U.length) U[U.length - 1].end = rows[rows.length - 1]; return U;
}
const unitKey = s => { s = String(s || '').toUpperCase(); const co = /MANSOORI/.test(s) ? 'MANS' : /PICO/.test(s) ? 'PICO' : /TANMIA/.test(s) ? 'TANM' : /SIGMA/.test(s) ? 'SIGMA' : ''; if (co === 'SIGMA') return /FIXED/.test(s) ? 'SIGMA FIXED' : 'SIGMA ' + (+(/(?:SIGMA[- ]?|\b)0?(\d{1,2})(?:TH|ST|ND|RD)?\b/.exec(s.replace(/^\[\d+\]/, '').replace(/\[[^\]]*\]/g, '')) || [])[1] || ''); const m = /0?(\d{1,2})(?:TH|ST|ND|RD) UNIT/.exec(s) || /-\s?0?(\d{1,2})\b/.exec(s); return co ? `${co} ${m ? +m[1] : ''}` : ''; };

/* عينات التستات في التقرير: كل صف تست جديد، والـ W.C بتاعه مستني المعمل ولا لأ */
function samples(B) {
  const sh = B.S[MAIN], out = []; for (const u of layout(sh)) for (const b of u.blocks) { if (!b.well || !b.tests) continue; const rem = String(sh.get(b.rem, 1) || ''); b.tests.forEach((r, i) => { const wc = sh.get(r, 9), V = String(sh.get(r, 22) || ''); out.push({ id: `${b.top}-${i}`, r, i, b, unit: u.name.replace(/^\[\d+\]\s*/, '').replace(/\s*(?:\[|with|:).*$/i, ''), well: b.well, wc: isNum(wc) ? wc : null, bfpd: sh.get(r, 8), type: E.typeKey(sh.get(r, 3)), wait: /(?:will|wil|after)[^\n]{0,14}conf/i.test(V) || (!i && /will be confirmed/i.test(rem)), comment: V, remarks: i ? '' : rem }); }); }
  return out;
}
const settle = s => String(s).replace(/&?\s*(?:will|wil)\s+(?:be\s+)?conf\w*\s+(?:by|f\/)\s*(?:the\s+)?(?:f\/)?\s*lab\b/gi, m => m.startsWith('&') ? '& lab' : 'confirmed by lab');
/* نص الـ Remarks بعد نتيجة المعمل: الجملة، والرقم القديم جنب W.C لو اتغير */
function labText(text, was, now) {
  let t = settle(text); if (isNum(was) && isNum(now) && was !== now) { const cut = t.search(/\bplan\b|●\s*N\.?\s?B/i), a = cut < 0 ? t : t.slice(0, cut), z = cut < 0 ? '' : t.slice(cut), n = String(was).replace('.', '\\.'); t = a.replace(new RegExp(`(T/\\s*)${n}(\\s*%)`), `$1${now}$2`); if (t === a) t = a.replace(new RegExp(`((?:W\\.?\\s?C\\.?|BS&W)[^\\d\\n]{0,12})${n}(\\s*%)`, 'i'), `$1${now}$2`); if (t === a) t = a.replace(new RegExp(`\\b${n}(\\s*%\\s*(?:avg\\.?\\s*)?W\\.?\\s?C)`, 'i'), `${now}$1`); t += z; } return t;
}
/* list: [{ s: من samples, wc: رقم المعمل أو null لو نفس الرقم, remarks: نص متعدل }] */
function lab(B, list) {
  const sh = B.S[MAIN]; for (const { s, wc, remarks } of list) {
    const now = isNum(wc) ? wc : s.wc, H = sh.get(s.r, 8), K = sh.get(s.r, 11), N = sh.get(s.r, 14), J = isNum(H) && isNum(now) ? H * (1 - now / 100) : sh.get(s.r, 10), O = isNum(K) ? K - (isNum(N) ? N : 0) : sh.get(s.r, 15), P = isNum(O) && J > 0 ? O * 1e6 / J : null;
    const V = isNum(wc) && wc !== s.wc ? settle(s.comment).replace(/(?:BS&W|W\.C)\s*F\/\s*MTU\s*(?:=?\s*[\d.]+\s*%)?\s*(?:&\s*(?:\w\s+)?(?:by\s*)?(?:F\/\s*)?lab\b)?/i, `BS&W F/ MTU = ${s.wc} % & F/ lab = ${wc} %`) : settle(s.comment);
    if (V !== s.comment) sh.edit(s.r, 22, V, richComment);
    if (now !== s.wc) { sh.set(s.r, 9, now); const f = sh.formula(s.r, 10); sh.set(s.r, 10, J, { f: `H${s.r}*(1-I${s.r}%)` }); void f; if (P !== null) sh.set(s.r, 16, P, { f: `O${s.r}*1000000/J${s.r}` }); }
    if (!s.i) { const R = remarks !== undefined ? remarks : labText(s.remarks, s.wc, now); if (R !== s.remarks) sh.edit(s.b.rem, 1, R, richRemarks); if (now !== s.wc) { const f = sh.formula(s.b.diff, 10), m = f && f.f && /^J(\d+)-J(\d+)$/.exec(f.f), p = m ? sh.get(+m[2], 10) : null; if (m && isNum(p)) sh.set(s.b.diff, 10, J - p, { f: f.f }); }
      if (now !== s.wc) { const q = tableRow(B, s.well); if (q && q.sh.get(q.r, 2) === serial(B.day)) { q.sh.set(q.r, 10, now); q.sh.set(q.r, 11, J); if (P !== null) q.sh.set(q.r, 17, P); } } }
  }
}
function tableRow(B, well) { for (const n of [OIL, GAS]) { const sh = B.S[n]; if (!sh) continue; for (const r of sh.rows.keys()) { if (r < 3) continue; const a = sh.get(r, 1); if (typeof a === 'string' && same(a, well)) return { sh, r, name: a.trim(), gas: n === GAS }; } } return null; }

/* ---------- تقرير اليوم الجديد ---------- */
/* اليوم: لو التقرير لسه متعمله Initiate والأقسام فاضية يبقى تاريخه هو يوم الشغل، غير كده اليوم اللي بعده */
const fresh = B => !layout(B.S[MAIN]).some(u => u.am && u.blocks.some(b => b.well));
const nextDay = B => fresh(B) ? B.day : E.addDays(B.day, 1);

/* وقفات امبارح في التقرير: الآبار المتقطعة بتبدل كل يوم 12 ساعة */
function hoursIn(B) {
  const out = []; for (const n of [OIL, GAS]) { const sh = B.S[n]; if (!sh) continue; for (const r of [...sh.rows.keys()].sort((a, b) => a - b)) { if (r < 3) continue; const a = sh.get(r, 1), td = sh.get(r, 23), yd = sh.get(r, 28), bopd = sh.get(r, 11); if (typeof a !== 'string' || !isNum(td) || /^\s*total/i.test(a)) continue; out.push({ well: a.trim(), td, yd: isNum(yd) ? yd : null, bopd: isNum(bopd) ? bopd : 0, gas: n === GAS, turn: (td === 12 && yd === 0) || (td === 0 && yd === 12) }); } }
  return out;
}

/* صفوف البير اللي في التقرير نفسه (التست وكل القديم اللي تحته) بشكل اللوج */
function blockRows(B, well) {
  const sh = B.S[MAIN], out = []; for (const u of layout(sh)) for (const b of u.blocks) { if (!b.well || !b.diff || !same(b.well, well)) continue; let d = B.day; for (let r = b.top; r < b.diff; r++) { const a = sh.get(r, 1); if (isNum(a)) d = isoOf(a); if (!isNum(sh.get(r, 8))) continue; const x = { d }; [...COLS].forEach((q, i) => { const v = sh.get(r, i + 2); if (v !== null && v !== '' && !(typeof v === 'string' && v[0] === '#')) x[q] = v; }); out.push(x); } } return out;
}
const oldRows = (B, well, rows, day) => { const mine = blockRows(B, well).filter(r => r.d < day), has = new Set(mine.map(r => r.d)); return [...mine, ...rows.filter(r => r.d < day && !has.has(r.d))].sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0); };
/* اسم البير زي ما هو مكتوب في جداول التقرير */
const loose = w => E.nameKey(w).replace(/ ST 1$/, ' ST').replace(/ X$/, '');      // ST1 = ST، والـ X اللي في الآخر ساعات بتتنسي
const nameIn = (B, well) => { const q = tableRow(B, well); if (q) return { name: q.name, ok: true }; const t = loose(well), l = []; for (const n of [OIL, GAS]) if (B.S[n]) for (const r of B.S[n].rows.keys()) { const a = B.S[n].get(r, 1); if (r > 2 && typeof a === 'string' && loose(a) === t) l.push(a.trim()); } return l.length === 1 ? { name: l[0], ok: true } : { name: well, ok: false }; };

const HEAD = { ESP: ['HZ', 'AMP', 'PIP'], SRP: ['SL', 'SPM', 'NLAP'] }, COLS = 'CDEFGHIJKLMNOPQRSTUVW';      // خانات صف اللوج بالترتيب = B لحد V في التقرير
const lines = (t, w) => String(t || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / w)), 0), clip = (v, a, b) => Math.max(a, Math.min(b, v));

/* o: { day, tests: [{ unit, night, start, rows (الأول الأول), remarks, old: صفوف البير القديمة }], plans: { مفتاح الوحدة: نص }, down: [{ well, h, cause, bo }] } */
async function next(B, o) {
  const sh = B.S[MAIN], roll = !fresh(B), D = o.day, left = []; if (roll) await initiate(B, D); else if (B.day !== D) sh.set(1, 21, serial(D));
  sh.unshare(); B.S[FORMS].unshare(); const U = layout(sh), units = U.filter(u => u.am), F = B.S[FORMS]; if (!units.length) throw new Error('مش لاقي أقسام وحدات التست في التقرير');

  /* شكل الصفوف: من أول تست في التقرير نفسه، ولو فاضي يبقى من شيت Forms */
  const seen = units.flatMap(u => u.blocks).find(b => b.well && b.diff - b.top > (b.tests.length || 1)), fr = [...F.rows.keys()].find(r => /^Well Name$/i.test(String(F.get(r, 1) || '')) && /^US$/i.test(String(F.get(r, 12) || '')));
  const T = seen ? { s: sh, h: seen.h, t: seen.top, o: seen.top + seen.tests.length, d: seen.diff, m: seen.rem } : { s: F, h: fr, t: fr + 1, o: fr + 2, d: fr + 4, m: fr + 5 }, st = (k, c) => T.s.style(T[k], c), rowAt = k => T.s.rows.get(T[k]).at.replace(/\s*\bhidden="\w+"/, '').replace(/\s*\b(ht|customHeight)="[^"]*"/g, '');
  const blank = { h: fr, t: fr + 1, o: fr + 2, o2: fr + 3, d: fr + 4, m: fr + 5 };
  const N = new Sheet(sh.head + '</sheetData>' + sh.tail.slice('</sheetData>'.length), sh.str); N.head = sh.head; N.tail = sh.tail; N.rows = new Map(); N.dirty = true;
  const map = new Map(), merges = [], heads = [], diffs = [], first = units[0].r; let at = 0; const put = (r, src) => { N.rows.set(at, { at: src.at, c: src.c }); return at; };
  const keep = (r, sheet = sh) => { at++; const x = sheet.rows.get(r); N.rows.set(at, { at: x ? x.at : '', c: '' }); N.cache.set(at, new Map([...sheet.cells(r)].map(([c, q]) => [c, { ...q }]))); N.touch(at); if (sheet === sh) map.set(r, at); return at; };
  const fresh_ = (k, h, hide) => { at++; N.rows.set(at, { at: `${rowAt(k)} ht="${h}" customHeight="1"${hide ? ' hidden="1"' : ''}`, c: '' }); N.cache.set(at, new Map()); N.touch(at); return at; };

  for (let r = 1; r < first; r++) keep(r);
  const used = new Set(), byUnit = u => o.tests.filter(t => unitKey(t.unit) === unitKey(u.name)).sort((a, b) => (a.start || 0) - (b.start || 0));
  units.forEach((u, ui) => {
    keep(u.r); const list = byUnit(u); list.forEach(t => used.add(t));
    list.forEach(t => block(t)); for (let i = list.length; i < 2; i++) empty();
    const am = keep(u.am), k = unitKey(u.name), plan = o.plans && o.plans[k]; if (plan !== undefined) N.set(am, 1, null, { rich: richUnit(`A/M unit: ${plan}`) }); merges.push(`A${am}:N${am}`, `O${am}:V${am}`); void ui;
  });
  const tail0 = at, end = units[units.length - 1].am; for (let r = end + 1; r <= sh.last(); r++) keep(r); const delta = tail0 - end;

  function empty() {                                                 // بلوك فاضي ومخفي، زي ما بيسيبوه
    const h = at + 1; for (const k of ['h', 't', 'o', 'o2', 'd', 'm']) { const r = keep(blank[k], F), x = N.rows.get(r); x.at = x.at.replace(/\s*\bhidden="\w+"/, '') + ' hidden="1"'; }
    for (const r of [h, h + 1, h + 2, h + 3, h + 4]) for (const [c, x] of N.cells(r)) { const m = /<f\b[^>]*>([\s\S]*?)<\/f>/.exec(x.body); if (m && c <= 22) x.body = x.body.replace(m[1], mapRefs(m[1], q => q - fr + h, true)); else if (c > 22) N.cells(r).delete(c); }
    merges.push(`A${h + 4}:I${h + 4}`, `A${h + 5}:V${h + 5}`); heads.push(h);
  }
  function block(t) {
    const type = E.typeKey(t.rows[0].D), H = HEAD[type] || ['US', 'DS', 'NLAP'], h = fresh_('h', 45.75); heads.push(h);
    for (let c = 1; c <= 22; c++) { const x = T.s.cell(T.h, c); N.cells(h).set(c, x ? { ...x } : { at: '', body: '' }); } N.set(h, 12, H[0], { s: st('h', 12) }); N.set(h, 13, H[1], { s: st('h', 13) }); N.set(h, 19, H[2], { s: st('h', 19) });
    const line = (r, k, x, name) => {
      if (name !== null) N.set(r, 1, name, { s: st(k, 1) }); else N.set(r, 1, null, { s: st(k, 1) });
      [...COLS].forEach((q, i) => { const c = i + 2, v = x[q], s = st(k, c); if (q === 'K') N.set(r, c, isNum(x.I) ? x.I * (1 - (isNum(x.J) ? x.J : 0) / 100) : 0, { s, f: `H${r}*(1-I${r}%)` }); else if (q === 'P') N.set(r, c, (isNum(x.L) ? x.L : 0) - (isNum(x.O) ? x.O : 0), { s, f: `K${r}-N${r}` }); else if (q === 'Q') { const K = isNum(x.I) ? x.I * (1 - (isNum(x.J) ? x.J : 0) / 100) : 0; N.set(r, c, K ? ((isNum(x.L) ? x.L : 0) - (isNum(x.O) ? x.O : 0)) * 1e6 / K : 0, { s, f: `IFERROR(O${r}*1000000/J${r},0)` }); } else if (q === 'W') N.set(r, c, null, v ? { s, rich: richComment(v) } : { s }); else N.set(r, c, v === undefined || v === '' ? null : v, { s }); });
    };
    const top = at + 1; t.rows.forEach((x, i) => { const r = fresh_('t', clip(lines(x.W, 44) * 19 + 8, i ? 40 : 66, 160)); line(r, 't', x, i ? null : t.name); }); if (t.rows.length > 1) merges.push(`A${top}:A${top + t.rows.length - 1}`);
    /* التستات اللي قبله: آخر يومين ظاهرين، والأقدم مخفي */
    const days = [], old = t.old.slice(0, 60), h1 = at + 1; for (const x of old) if (!days.includes(x.d)) days.push(x.d); let i = 0;
    while (i < old.length) { let n = 1; while (i + n < old.length && old[i + n].d === old[i].d) n++; const a = at + 1, hide = days.indexOf(old[i].d) > 1; for (let j = 0; j < n; j++) { const x = old[i + j], r = fresh_('o', clip(lines(x.W, 44) * 19 + 8, 40, 120), hide); line(r, 'o', x, j ? null : serial(x.d)); } if (n > 1) merges.push(`A${a}:A${a + n - 1}`); i += n; }
    if (!old.length) { const r = fresh_('o', 40); for (let c = 1; c <= 22; c++) N.set(r, c, null, { s: st('o', c) }); }
    const d = fresh_('d', 35.25); diffs.push(d); const v = (r, c) => { const x = N.get(r, c); return isNum(x) ? x : 0; }; for (let c = 1; c <= 22; c++) N.set(d, c, null, { s: st('d', c) }); N.set(d, 1, 'Diff.', { s: st('d', 1) }); if (old.length) { N.set(d, 10, v(top, 10) - v(h1, 10), { s: st('d', 10), f: `J${top}-J${h1}` }); N.set(d, 15, v(top, 15) - v(h1, 15), { s: st('d', 15), f: `O${top}-O${h1}` }); }
    const m = fresh_('m', clip(lines(t.remarks, 205) * 23.5 + 14, 60, 400)); for (let c = 1; c <= 22; c++) N.set(m, c, null, { s: st('m', c) }); N.set(m, 1, null, { s: st('m', 1), rich: richRemarks(t.remarks) }); merges.push(`A${d}:I${d}`, `A${m}:V${m}`);
  }

  /* باقي الشيت: الصفوف اتنقلت، فكل اللي مربوط بيها بيتنقل معاها */
  const go = r => { if (map.has(r)) return map.get(r); if (r > end) return r + delta; let q = r; while (q <= end && !map.has(q)) q++; return map.has(q) ? map.get(q) : r; }, inside = r => r >= first && r <= end && !map.has(r);
  for (const [r, n] of map) for (const [, x] of N.cells(n)) { if (!x.body.includes('<f')) continue; x.body = x.body.replace(/(<f\b[^>]*>)([\s\S]*?)(<\/f>)/, (m, a, f, z) => a + esc(mapRefs(plain(f), go, true, MAIN)).replace(/&quot;/g, '"') + z); void r; }
  const area = s => { const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(s); if (!m) return s; const a = +m[2], b = +(m[4] || m[2]); if (inside(a) && inside(b)) return ''; return `${m[1]}${go(a)}${m[3] ? `:${m[3]}${go(b)}` : ''}`; }, areas = s => s.split(/\s+/).map(area).filter(Boolean).join(' ');
  let tail = sh.tail; const olds = [...tail.matchAll(/<mergeCell ref="([^"]+)"\/>/g)].map(m => m[1]).filter(x => { const r = x.match(/\d+/g).map(Number); return !(r[0] >= first && r[r.length - 1] <= end) || units.some(u => u.r === r[0]); }).map(area).filter(Boolean), all = [...new Set([...olds, ...merges])];
  tail = tail.replace(/<mergeCells\b[\s\S]*?<\/mergeCells>/, `<mergeCells count="${all.length}">${all.map(x => `<mergeCell ref="${x}"/>`).join('')}</mergeCells>`);
  tail = tail.replace(/<conditionalFormatting\b([^>]*?)sqref="([^"]*)"([^>]*)>([\s\S]*?)<\/conditionalFormatting>/g, (m, a, q, z, body) => { const s = areas(q); return s ? `<conditionalFormatting${a}sqref="${s}"${z}>${body.replace(/(<formula>)([\s\S]*?)(<\/formula>)/g, (n, x, f, y) => x + esc(mapRefs(plain(f), go, true)).replace(/&quot;/g, '"') + y)}</conditionalFormatting>` : ''; });
  const up = /<conditionalFormatting\b[^>]*sqref="[JO]\d+"[^>]*>(<cfRule type="cellIs"[^>]*operator="greaterThan"[^>]*><formula>0<\/formula><\/cfRule>)<\/conditionalFormatting>/.exec(sh.tail);      // الفرق الموجب أخضر
  if (up && diffs.length) tail = tail.replace('<conditionalFormatting', `<conditionalFormatting sqref="${diffs.map(r => `J${r} O${r}`).join(' ')}">${up[1]}</conditionalFormatting><conditionalFormatting`);
  let dv = 0; tail = tail.replace(/<dataValidation\b[^>]*?sqref="([^"]*)"[^>]*?(?:\/>|>[\s\S]*?<\/dataValidation>)/g, (m, q) => { const c = /^([LMS])\d+(?: \1\d+)*$/.exec(q), s = c ? [...q.split(' ').filter(x => !inside(+x.slice(1))).map(area), ...heads.map(h => c[1] + h)].join(' ') : areas(q); if (!s) return ''; dv++; return m.replace(`sqref="${q}"`, `sqref="${s}"`); }).replace(/<dataValidations\b([^>]*?)count="\d+"/, (m, a) => `<dataValidations${a}count="${dv}"`);
  tail = tail.replace(/<brk id="(\d+)"/g, (m, r) => `<brk id="${go(+r)}"`).replace(/<xm:sqref>([^<]*)<\/xm:sqref>/g, (m, q) => `<xm:sqref>${areas(q) || q}</xm:sqref>`);
  N.tail = tail; N.head = N.head.replace(/<dimension ref="[^"]*"\/>/, m => m.replace(/\d+"/, `${at}"`)); B.S[MAIN] = N;
  for (const n in B.S) { if (n === MAIN) continue; const s = B.S[n]; for (const [r, row] of s.rows) { if (!row.c.includes(MAIN.slice(0, 9))) continue; for (const [, x] of s.cells(r)) if (x.body.includes(MAIN.slice(0, 9))) { x.body = x.body.replace(/(<f\b[^>]*>)([\s\S]*?)(<\/f>)/, (m, a, f, z) => a + esc(mapRefs(plain(f), go, false, MAIN)).replace(/&quot;/g, '"') + z); s.touch(r); } } }
  B.book = B.book.replace(/(<definedName\b[^>]*>)([^<]*)(<\/definedName>)/g, (m, a, f, z) => f.includes(MAIN) && !f.includes('[') && !f.includes('#REF!') ? a + esc(mapRefs(plain(f), go, false, MAIN)).replace(/&quot;/g, '"') + z : m);

  /* Updated Well Test Data وGas Wells: صف البير بقى التست الجديد */
  for (const t of o.tests) {
    const q = tableRow(B, t.name); if (!q) { left.push(`${t.name} مش موجود في جدول ${OIL} ولا ${GAS}`); continue; } const x = t.rows[0], K = isNum(x.I) ? x.I * (1 - (isNum(x.J) ? x.J : 0) / 100) : 0, P = (isNum(x.L) ? x.L : 0) - (isNum(x.O) ? x.O : 0);
    const put2 = (c, v) => q.sh.set(q.r, c, v === undefined || v === '' ? null : v); put2(2, serial(D));
    const row = { 3: x.C, 4: x.D, 5: x.E, 6: x.F, 7: x.G, 8: x.H, 9: x.I, 10: x.J, 11: K, 12: x.L, ...(q.gas ? {} : { 13: x.M, 14: x.N, 15: x.O, 19: x.S }), 16: P, 17: K ? P * 1e6 / K : 0, 18: x.R, ...(q.gas ? {} : { 20: x.T }), 21: x.U }; for (const c in row) if (row[c] !== undefined && row[c] !== null || +c > 12) put2(+c, row[c]);
    if (E.sysKey(x.E) !== 'MIN') put2(22, x.E);
  }
  for (const t of o.tests) if (!used.has(t)) left.push(`تست ${t.name} على وحدة مش موجودة في التقرير (${t.unit || 'مش محددة'})`);
  gains(B, o.tests, left); if (o.down) hours(B, o.down, left);
  B.day = D; B.name = B.name.replace(/\d{1,2}-[A-Za-z]{3}-\d{4}/, E.longDate(D)); if (!B.name.includes(E.longDate(D))) B.name = `WD Dist Eng Activities ${E.longDate(D)}.xlsm`;
  return { left, roll };
}

/* نفس اللي زرار Initiate بيعمله في التقرير، من غير الجزء اللي بيفتح ملفات السيرفر */
async function initiate(B, D) {
  const sh = B.S[MAIN], y = async (s, r, c) => s.paint(r, c, await yellow(B, s.style(r, c))), clear = async (s, r, c) => { s.set(r, c, null); await y(s, r, c); };
  const named = n => { const m = new RegExp(`<definedName name="${n}"[^>]*>([^<]*)<`, 'i').exec(B.book), q = m && /\$([A-Z]+)\$(\d+)(?::\$([A-Z]+)\$(\d+))?/.exec(plain(m[1])); return q ? { c: num_(q[1]), r: +q[2], c2: num_(q[3] || q[1]), r2: +(q[4] || q[2]) } : null; };
  for (const n of ['REMARKS', 'REMARKS2', 'REMARKS3', 'REMARKS4']) { const q = named(n); if (q) await clear(sh, q.r, q.c); }
  for (const r of [10, 11]) { sh.set(r, 20, sh.get(r, 19)); await clear(sh, r, 19); }
  sh.set(30, 6, sh.get(29, 6)); sh.set(30, 9, sh.get(29, 9)); await clear(sh, 29, 6); await clear(sh, 29, 9);
  sh.set(1, 21, serial(D));
  for (const u of layout(sh)) {                                      // أصفر = محتاج يتكتب النهاردة
    if (u.am) { await y(sh, u.am, 1); continue; }
    for (let r = u.r + 1; r <= u.end && r < u.r + 60; r++) { if (sh.hidden(r)) continue; const a = String(sh.get(r, 1) || '').trim(); if (/work over|rigless/i.test(u.name) && /^Operation$/i.test(a)) { await y(sh, r, 2); await y(sh, /work over/i.test(u.name) ? r - 1 : r, 14); } else if (/drilling/i.test(u.name) && /^Work Done$/i.test(a)) for (const c of [2, 10, 18]) await y(sh, r, c); }
  }
  /* ساعات النهاردة بقت ساعات امبارح */
  for (const n of [OIL, GAS]) { const s = B.S[n]; if (s) for (const r of s.rows.keys()) { const a = s.get(r, 1), w = s.get(r, 23); if (r > 2 && typeof a === 'string' && !/^\s*total/i.test(a) && isNum(w) && !s.formula(r, 23)) s.set(r, 28, w); } }
  const S = B.S[SUM], F = B.S[FORMS]; if (S) {
    const inj = named('INJTD'), was = named('INJYD'); if (inj && was) for (let i = 0; i <= inj.r2 - inj.r; i++) S.set(was.r + i, was.c, S.get(inj.r + i, inj.c));
    const at = (r, c) => { const f = F.formula(r, c), m = f && f.f && /\$?A\$?(\d+)$/.exec(f.f); if (m && f.f.includes('!')) return +m[1]; const k = f && f.f && /^\$([A-Z])\$(\d+)$/.exec(f.f); return k ? at(+k[2], num_(k[1])) : 0; };
    const find = (from, c, re, to) => { for (let r = from; r <= to; r++) if (re.test(String(S.get(r, c) || ''))) return r; return 0; }, last = S.last();
    for (let r = 2; r <= 15; r++) {
      const k = F.get(r, 15), a = at(r, 16), z = at(r, 19); if (!isNum(k)) continue;
      if ((k === 1 || k === 2) && a && z) for (let i = a; i <= z; i++) { const v = S.get(i, k === 1 ? 2 : 6); if (S.cell(i, k === 1 ? 3 : 7) && !(typeof v === 'string' && !v.trim())) S.set(i, k === 1 ? 3 : 7, v); }
      if (k === 3 && a) for (let i = a; i && i <= last;) {              // Gain/loss: كل الجداول اللي بنفس العنوان
        const name = String(S.get(a, 1) || '').trim(), h = find(i + 1, 7, /^today/i, i + 3) || find(i + 1, 9, /^diff/i, i + 3) || i, tot = find(h + 1, 1, /^\s*total/i, h + 60); if (!tot) break; const two = /^yesterday/i.test(String(S.get(h, 8) || '').trim());
        for (let q = h + 1; q < tot; q++) { if (S.hidden(q) || !S.get(q, 1)) continue; if (two) { S.set(q, 8, S.get(q, 7)); S.set(q, 7, null); for (let c = 1; c <= 8; c++) await y(S, q, c); const f = S.formula(q, 9); if (f) S.cell(q, 9).body = S.cell(q, 9).body.replace(/<v>[\s\S]*<\/v>/, ''); } else for (let c = 1; c <= 9; c++) S.set(q, c, null); }
        i = 0; for (let q = tot + 1; q <= last; q++) if (String(S.get(q, 1) || '').trim() === name) { i = q; break; }
      }
      if (k === 4) { const o = opTable(S); if (o) { const keep = []; for (let q = o.a; q <= o.z; q++) { S.show(q, true); if (S.get(q, 1) && isNum(S.get(q, 6))) keep.push([1, 2, 3, 4, 5, 6].map(c => S.get(q, c))); for (let c = 1; c <= 11; c++) S.set(q, c, null); }
        keep.slice(-(o.z - o.a + 1)).reverse().forEach((v, i) => { const q = o.z - i; S.set(q, 1, v[0]); v.slice(1).forEach((x, j) => S.set(q, 7 + j, x)); }); total(S, o); } }
    }
  }
  const I = B.S[INP]; if (I) for (const [a, b, c, d] of [[7, 19, 16, 20], [18, 19, 19, 19], [6, 12, 26, 15], [7, 3, 26, 8], [21, 11, 23, 11], [34, 12, 58, 12], [34, 14, 58, 14], [53, 13, 58, 13], [63, 13, 94, 14], [99, 7, 112, 14], [21, 19, 21, 19]]) for (let r = a; r <= c; r++) for (let q = b; q <= d; q++) if (I.cell(r, q)) I.set(r, q, null);
}
/* جدول ** Main differ due to operational problem في SUMMARY */
function opTable(S) { const last = S.last(); for (let r = 100; r <= last; r++) if (/main differ due to operational problem/i.test(String(S.get(r, 1) || ''))) { let a = r + 1; while (a < r + 6 && !/^reason/i.test(String(S.get(a, 3) || '').trim())) a++; for (let z = a + 1; z < a + 60; z++) if (/^\s*total/i.test(String(S.get(z, 1) || ''))) return { a: a + 1, z: z - 1, t: z }; } return null; }
const total = (S, o) => { const sum = c => { let n = 0; for (let r = o.a; r <= o.z; r++) { const v = S.get(r, c); if (isNum(v)) n += v; } return n; }; S.set(o.t, 6, sum(6), { f: `SUM(F${o.a}:F${o.z})` }); S.set(o.t, 11, sum(11), { f: `SUM(K${o.a}:K${o.z})` }); };

/* الوقوف: اللي في هدهد لنفس اليوم على آبار جداول التقرير، واللي كان مقفول امبارح ومش في هدهد بيفضل مقفول.
   hud: رد السيرفر [{ n, h, c, o, k, open }] · بيرجع [{ well, h, cause, why, k, was, open }] */
const SHORT = [[/^wireline/i, 'WL. Work'], [/^chemical treatment|treatment/i, 'Chemical treatment'], [/^short circuit \(esp dh/i, 'DHSC'], [/generator/i, 'Generator'], [/^flowline/i, 'Flowline maintenance'], [/^hydrate/i, 'Hydrate formation'], [/^over ?load/i, 'Tripped due to OL'], [/^under ?load/i, 'Tripped due to UL']];
const TURN = 'Low Reservoir Pressure/Depleted';
function downList(B, hud) {
  const out = [], by = new Map(), rest = []; for (const x of hud || []) { const n = nameIn(B, x.n); if (n.ok) { const k = E.nameKey(n.name), y = by.get(k); if (!y || E.nameKey(x.n) === k || y.h < x.h && E.nameKey(y.n) !== k) by.set(k, x); } else rest.push(x); }
  const look = w => by.get(E.nameKey(w)); out.rest = rest;
  for (const x of hoursIn(B)) {
    const y = look(x.well), was = 24 - x.td, inRoll = fresh(B) && x.yd !== null ? 24 - x.yd : was;      // لو اتعمله Initiate: ساعات امبارح في عمودها
    if (y) out.push({ well: x.well, h: y.h, cause: y.k === 'turn' ? TURN : y.c || '', why: y.k === 'turn' ? '' : ([SHORT.reduce((r, [re, t]) => r || (re.test(y.c || '') ? t : ''), '') || y.c || '', /[\u0600-\u06ff]/.test(y.o || '') ? '' : y.o].filter(Boolean).join(', ') + (!y.c ? '' : y.h < 24 && !y.open ? ' [Back to production]' : y.open ? ' [Still down]' : '')).trim(), k: y.k, was: inRoll, open: !!y.open, gas: x.gas, bopd: x.bopd });
    else if (inRoll === 24) out.push({ well: x.well, h: 24, cause: '', why: '', k: 'keep', was: 24, gas: x.gas, bopd: x.bopd });
  }
  return out;
}
/* down: [{ well, h: ساعات الوقوف, cause: كلمة الأفوسيت, why: السبب في SUMMARY, k }]. اللي مش في القايمة شغال 24 ساعة */
function hours(B, down, left) {
  const S = B.S[SUM], find = w => down.find(d => same(d.well, w)), op = [], hit = new Set(), tab = new Map();
  for (const n of [OIL, GAS]) { const s = B.S[n]; if (!s) continue; for (const r of s.rows.keys()) { const a = s.get(r, 1), w = s.get(r, 23); if (r < 3 || typeof a !== 'string' || /^\s*total/i.test(a) || !isNum(w) || s.formula(r, 23)) continue;
    const d = find(a), h = d ? 24 - d.h : 24, bopd = s.get(r, 11), yd = s.get(r, 28); s.set(r, 23, h); tab.set(E.nameKey(a), { h, d, bopd: isNum(bopd) ? bopd : 0, gas: n === GAS, type: E.typeKey(s.get(r, 4)) });
    if (d) hit.add(d); if (d && d.h > 0 && d.k !== 'turn' && d.k !== 'keep' && !(d.h === 24 && yd === 0)) op.push({ ...d, name: a.trim(), bo: isNum(bopd) ? Math.round(bopd * d.h / 24) : 0 }); } }
  for (const G of [B.S[GLS], B.S[RD]]) if (G) for (const r of G.rows.keys()) {                             // آبار الغاز في الشيت ده بتتكتب بس لو شغالة بالدور
    const a = G.get(r, 1), t = typeof a === 'string' && tab.get(E.nameKey(a)); if (r < 2 || !t || !isNum(G.get(r, 4)) || t.gas && !(t.d && t.d.k === 'turn')) continue; const c = String(G.get(r, 3) || '').trim();
    if (G.get(r, 4) !== t.h) G.set(r, 4, t.h); G.set(r, 5, t.d && t.d.k !== 'turn' && t.h > 0 ? t.bopd * t.d.h / 24 : 0); if (!(t.d && t.d.h === 24 && t.d.was === 24 && t.d.k !== 'turn')) G.set(r, 6, t.d && t.d.cause ? t.d.cause : null);
    if (t.h === 0 && !/^SI$/i.test(c)) G.set(r, 3, 'SI'); else if (t.h > 0 && /^SI$/i.test(c)) G.set(r, 3, t.type === 'G.L' ? 'G/L' : t.type === 'ESP' || t.type === 'SRP' ? t.type : 'NF');
  }
  for (const d of down) if (!hit.has(d) && d.h > 0) left.push(`${d.well} واقف ${d.h} ساعة، ومش موجود في جداول الآبار`);
  const o = S && opTable(S); if (o) {
    for (const d of op) { let r = 0; for (let q = o.a; q <= o.z; q++) if (S.get(q, 1) && same(S.get(q, 1), d.name)) { r = q; break; } if (!r) for (let q = o.a; q <= o.z; q++) if (!S.get(q, 1)) { r = q; break; } if (!r) { left.push(`جدول الوقفات في SUMMARY مليان. ضيف ${d.name} بإيدك`); continue; } S.show(r, true); S.set(r, 1, d.name); S.set(r, 2, d.h); S.set(r, 3, d.why || d.cause || null); S.set(r, 6, -d.bo); }
    let seen = 0; for (let q = o.a; q <= o.z; q++) { if (S.get(q, 1)) seen++; else S.show(q, false); } if (!seen) S.show(o.a, true); total(S, o);
  }
}
/* SUMMARY: الآبار اللي المهندس اختارها في Gain/loss from well test، ورقم النهاردة للآبار اللي ليها صف في other sources */
function gains(B, tests, left) {
  const S = B.S[SUM]; if (!S) return; const last = S.last(), find = (re, from) => { for (let r = from; r <= last; r++) if (re.test(String(S.get(r, 1) || '').trim())) return r; return 0; };
  const a = find(/^gain\/loss from well test/i, 60), z = a && find(/^total/i, a); if (a && z) { let r = a; for (const t of tests) { if (!t.gain) continue; do r++; while (r < z && S.get(r, 1)); if (r >= z) { left.push(`جدول الـ well test في SUMMARY مليان. ضيف ${t.name} بإيدك`); continue; } S.set(r, 1, t.name); S.set(r, 2, t.gain); S.set(r, 9, Math.round(t.dJ)); } }
  const o = find(/^gain\/loss from other sources/i, 60), e = o && find(/^total/i, o); if (o && e) for (let r = o + 2; r < e; r++) { const w = S.get(r, 1), t = typeof w === 'string' && tests.find(q => same(q.name, w)); if (t && !isNum(S.get(r, 7))) S.set(r, 7, Math.round(t.bopd)); }
}
const planOf = (B, u) => String(B.S[MAIN].get(u.am, 1) || '').replace(/^[●•*\s]*A\/M unit\s*:?\s*-?\s*/i, '').trim();
const unitsOf = B => layout(B.S[MAIN]).filter(u => u.am).map(u => ({ key: unitKey(u.name), name: u.name.replace(/^\[\d+\]\s*/, '').replace(/\s*(?:\[|with|:).*$/i, ''), plan: planOf(B, u) }));

const sections = B => layout(B.S[MAIN]).filter(u => !u.am).map(u => u.name.replace(/^\[\d+\]\s*/, '').replace(/\s*(?:activity|:|updated).*$/i, '').trim()).filter(Boolean);      // اللي البرنامج مش بيكتب فيه
const api = { settle, sections, downList, oldRows, blockRows, nameIn, open, save, samples, lab, labText, next, nextDay, fresh, hoursIn, unitsOf, unitKey, layout, tableRow, Sheet, mapRefs, moveRefs, MAIN, OIL, GAS, SUM, GLS, serial, isoOf };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Report = api;
})(typeof self !== 'undefined' ? self : this);
