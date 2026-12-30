/* ملف Well Test (02 - Well Test.xlsx) -> التستات القديمة لكل بير.
   الملف كبير (26 ألف صف)، فبيتقري نص مباشر من غير مكتبة الإكسل، عشان يفتح على الموبايل. */
(function (root) {
const tok = n => (String(n).toUpperCase().match(/[A-Z]+|\d+/g) || []).map(x => /^\d/.test(x) ? String(+x) : x).join(' ');
const day = n => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5).toISOString().slice(0, 10);
const plain = s => s.replace(/<rPh[\s\S]*?<\/rPh>/g, '').replace(/<[^>]*>/g, '').replace(/&(lt|gt|quot|apos|amp|#x?[0-9a-fA-F]+);/g, (m, k) => k === 'lt' ? '<' : k === 'gt' ? '>' : k === 'quot' ? '"' : k === 'apos' ? "'" : k === 'amp' ? '&' : String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : +k.slice(1))).replace(/_x000D_/g, '').replace(/\r\n?/g, '\n');
const neat = v => typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : String(v).replace(/[ \t]{2,}/g, ' ').trim().replace(/ *\n */g, '\n');

/* النصوص المشتركة: أماكنها بس، والنص نفسه يتفك لما نحتاجه */
function strings(xml) {
  const at = []; let i = 0; for (;;) { i = xml.indexOf('<si', i); if (i < 0) break; const c = xml.charCodeAt(i + 3); if (c === 62 || c === 32 || c === 47) at.push(i); i += 3; }
  const memo = new Map();
  return n => { if (memo.has(n)) return memo.get(n); const a = at[n], b = xml.indexOf('</si>', a), next = n + 1 < at.length ? at[n + 1] : xml.length, v = b < 0 || b > next ? '' : plain(xml.slice(a, b)); memo.set(n, v); return v; };
}
/* خانات الصف: { A: قيمة } للأعمدة المطلوبة بس */
function cells(row, str, want) {
  const o = {}, re = /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let m;
  while ((m = re.exec(row))) {
    if (!m[3] || !want.has(m[1])) continue; const type = (/\bt="(\w+)"/.exec(m[2]) || [])[1], v = /<v[^>]*>([\s\S]*?)<\/v>/.exec(m[3]); let x;
    if (type === 'inlineStr') x = plain(m[3]); else if (!v || type === 'e') continue; else x = type === 's' ? str(+v[1]) : type === 'str' ? plain(v[1]) : type === 'b' ? +v[1] : +v[1];
    if (x !== '' && !(typeof x === 'number' && isNaN(x)) && String(x).trim() !== '') o[m[1]] = x;
  }
  return o;
}

async function read(JSZip, buf, tell = () => {}) {
  const z = await JSZip.loadAsync(buf).catch(() => { throw new Error('ده مش ملف Well Test. اختار ملف 02 - Well Test.xlsx'); }), text = async p => { const f = z.file(p.replace(/^\//, '')); if (!f) throw new Error('الملف ناقص'); return f.async('string'); };
  const book = await text('xl/workbook.xml'), rels = await text('xl/_rels/workbook.xml.rels'), path = {};
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = /\bId="([^"]+)"/.exec(m[0]), t = /\bTarget="([^"]+)"/.exec(m[0]); if (id && t) path[id[1]] = t[1].startsWith('/') ? t[1].slice(1) : 'xl/' + t[1]; }
  const sheet = {}; for (const m of book.matchAll(/<sheet\b[^>]*>/g)) sheet[plain((/\bname="([^"]*)"/.exec(m[0]) || [])[1] || '').trim().toLowerCase()] = path[(/\br:id="([^"]+)"/.exec(m[0]) || [])[1]];
  const main = sheet['wells test'] || sheet['well test']; if (!main) throw new Error('ده مش ملف Well Test. مفيش فيه شيت Wells Test');
  tell('بيفتح الملف…'); const str = strings(await text('xl/sharedStrings.xml'));

  const canon = new Map(); if (sheet['well list']) for (const m of (await text(sheet['well list'])).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) { const n = cells(m[1], str, new Set('A')).A; if (n && !String(n).includes(',') && /\d|[A-Z]{2}/i.test(n)) canon.set(String(n).trim().toUpperCase(), String(n).trim()); }

  tell('بيقرا التستات…'); await new Promise(ok => setTimeout(ok, 30));
  const xml = await text(main), W = new Map(), ABY = new Set('ABY'), ALL = new Set('CDEFGHIJKLMNOPQRSTUVWXY'), re = /<row\b[^>]*?\br="(\d+)"[^>]*>/g; let m, top = 0;
  while ((m = re.exec(xml))) {
    if (m[0].endsWith('/>')) continue; const a = re.lastIndex, b = xml.indexOf('</row>', a); re.lastIndex = b;
    const d = /<c r="A\d+"([^>]*)>\s*(?:<f[^>]*>[^<]*<\/f>|<f[^>]*\/>)?\s*<v>([\d.]+)<\/v>/.exec(xml.slice(a, a + 260)); if (!d || /\bt="/.test(d[1]) || +d[2] < 43831 || +d[2] > 80000) continue;      // من 2020
    const x = cells(xml.slice(a, b), str, ABY); if (!x.B || String(x.Y || '').includes('EPF')) continue;
    let w = String(x.B).trim(); w = canon.get(w.toUpperCase()) || w; if (!W.has(w)) W.set(w, []); W.get(w).push({ d: day(+d[2]), r: +m[1], a, b }); if (+d[2] > top) top = +d[2];
  }
  if (!W.size) throw new Error('مفيش تستات في الملف');

  /* نفس البير مكتوب بطريقتين: يتجمعوا تحت الاسم الأحدث */
  const G = new Map(); for (const w of W.keys()) { const k = tok(w); if (!G.has(k)) G.set(k, []); G.get(k).push(w); }
  for (const l of G.values()) if (l.length > 1) { const last = w => W.get(w).reduce((q, o) => o.d > q ? o.d : q, ''); l.sort((a, b) => last(a) < last(b) ? -1 : 1); const best = l.pop(); for (const w of l) { W.get(best).push(...W.get(w)); W.delete(w); } }

  const since = day(top - 305), out = [], names = [...W.keys()].sort();
  for (const w of names) {
    const l = W.get(w).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : a.r - b.r); let keep = l.filter(o => o.d >= since); if (keep.length < 4) { const old = [...l].sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : b.r - a.r).slice(0, 4); keep = l.filter(o => old.includes(o)); }
    let text = '', at = ''; const rows = keep.map((o, i) => { const c = cells(xml.slice(o.a, o.b), str, ALL), q = { d: o.d, r: o.r }; for (const k of ALL) if (c[k] !== undefined) { const v = neat(c[k]); if (v !== '') q[k] = v; } if (i > 25) delete q.X; if (q.X && q.X === text && at === o.d) delete q.X; else if (q.X) { text = q.X; at = o.d; } return q; });
    while (rows.length > 5 && JSON.stringify(rows).length > 130000) rows.splice(-5);
    out.push([w, rows[0].d, String(rows[0].D || ''), rows]);
  }
  const have = new Set(names.map(tok)); for (const n of canon.values()) if (!have.has(tok(n))) { have.add(tok(n)); out.push([n, '', '', []]); }
  return { wells: out, asOf: day(top) };
}
root.WellLog = { read }; if (typeof module !== 'undefined') module.exports = root.WellLog;
})(typeof window !== 'undefined' ? window : globalThis);
