/* الشاشة والحفظ. الحسابات كلها في engine.js.
   التخزين على السيرفر (net.js): التست وتعديلاته، وقراءات الشيت، والتستات القديمة لكل بير */
{
const E = window.Engine, $ = id => document.getElementById(id), isNum = E.isNum;
const LIB = 'lib/';      // نسخة جوه البرنامج: SheetJS 0.18.5 وJSZip 3.10.1
const S = { ready: false, old: false, index: { wells: [], asOf: '' }, hist: {}, tests: new Map(), raw: new Map(), meta: new Map(), alias: {}, asOf: '', open: null, cur: 0, from: '' };

const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const k in props || {}) { const v = props[k]; if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && k !== 'list' && k !== 'for') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) e.append(c); return e;
};
let tt; const toast = m => { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 3200); };
const ltr = s => `\u2066${s}\u2069`, day = d => ltr(E.longDate(d));      // تاريخ أو اسم إنجليزي جوه جملة عربي
const f0 = v => isNum(v) ? String(Math.round(v)) : v === null || v === undefined || v === '' ? '-' : String(v);
const f3 = v => isNum(v) ? String(Math.round(v * 1000) / 1000) : v === null || v === undefined || v === '' ? '-' : String(v);
const clock = t => { const m = Math.round((t % 1) * 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const shortUnit = u => u.replace(/\s*(Mobile\s*)?"zero flare unit"/i, '').replace(/^AL /, '');
const shift = t => t.hrs >= 18 ? '24 ساعة' : t.night ? 'ليل' : 'نهار';

/* ---------- libraries, loaded when needed ---------- */
const libs = {};
const lib = src => libs[src] = libs[src] || new Promise((ok, no) => { const s = h('script', { src: LIB + src + '?v=56e14618', onload: ok, onerror: () => { delete libs[src]; no(new Error('النت مش واصل. جرب تاني')); } }); document.head.append(s); });
async function openBook(buf) {
  await lib('xlsx.full.min.js'); const o = { type: 'array', cellNF: true, cellDates: false };
  try { return XLSX.read(buf, o); } catch (e) {               // ملفات متحفوظة بطريقة ZIP مختلفة (شيتات سيجما)
    await lib('jszip.min.js'); const z = await JSZip.loadAsync(buf); return XLSX.read(await z.generateAsync({ type: 'uint8array' }), o);
  }
}

/* ---------- storage ---------- */
const clean = o => JSON.parse(JSON.stringify(o)), net = window.Net, todayPlus = n => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); };
const known = () => { const l = [...S.index.wells], n = new Set(l.map(w => w.name)); for (const t of S.tests.values()) if (!n.has(t.well)) { n.add(t.well); l.push({ name: t.well, last: t.date }); } return l; };
let missed = false;                                             // التستات القديمة ما وصلتش (النت مقطوع)
async function wellRows(well, exceptId) {
  let h = S.hist[well]; missed = !S.old;
  if (!h && S.index.wells.some(w => w.name === well)) try { h = S.hist[well] = await net.call('rows', { well }); } catch (e) { if (!e.net) throw e; missed = true; }
  h = h || { old: [], tests: [] }; const mine = [], done = new Set(), old = (h.lab || []).length ? h.old.map(r => { const l = h.lab.find(q => q.day === r.d && isNum(r.J) && Math.abs(q.was - r.J) < 1e-6); if (!l) return r; const K = isNum(r.I) ? r.I * (1 - l.wc / 100) : r.K; return { ...r, J: l.wc, K, ...(l.wc !== l.was && isNum(r.P) && K > 0 ? { Q: r.P * 1e6 / K } : {}), ...(r.W ? { W: Report.settle(r.W) } : {}) }; }) : h.old;      // نتيجة المعمل على تست من ملف Well Test
  const add = (id, day, unit, out) => { if (id === exceptId || done.has(id) || !out) return; done.add(id); if (h.old.some(r => r.d === day && r.Y === unit)) return; out.rows.forEach(r => { const o = { d: day }; for (const k of 'CDEFGHIJKLMNOPQRTUVWXY') if (r[k] !== undefined && r[k] !== null && r[k] !== '') o[k] = r[k]; mine.push(o); }); };
  for (const t of S.tests.values()) if (t.well === well) add(t.id, t.date, t.unit, t.out);
  for (const t of h.tests) if (!S.tests.has(t.id) && !S.meta.has(t.id)) add(t.id, t.day, t.unit, t.out);
  return [...mine, ...old].sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
}
/* الحفظ: كتابة واحدة في المرة لكل تست، واللي ما اتبعتش يفضل على الجهاز */
const queue = new Map(), who = id => S.meta.get(id) || {}, waiting = () => [...queue.values()].some(q => q.wait);
const say = (id, m) => { if (S.open === id) $('saved').textContent = m; };
const setMeta = r => S.meta.set(r.id, { rev: r.rev, by: r.by, at: r.at, up: r.up, upAt: r.upAt, edit: r.d ? clean(r.d.edit || {}) : who(r.id).edit });
function save(t, raw) {
  S.tests.set(t.id, t); const q = queue.get(t.id) || { busy: false, again: false, timer: 0, raw: null, wait: false }; queue.set(t.id, q); if (raw) q.raw = raw;
  clearTimeout(q.timer); say(t.id, 'بيتحفظ…'); net.out.put({ id: t.id, d: clean(t), raw: q.raw, base: who(t.id).rev || 0, edit: who(t.id).edit || null }); q.timer = setTimeout(() => send(t.id), 500);
}
async function send(id) {
  const q = queue.get(id); if (!q) return; if (q.busy) { q.again = true; return; } q.busy = true; q.again = false; clearTimeout(q.timer);
  try {
    for (let i = 0; i < 6; i++) {
      const t = S.tests.get(id); if (!t) break;
      if (t.local) {                                           // اترفع والنت مقطوع: الاسم والمقارنة يتراجعوا على التستات القديمة
        if (!S.old) await start(); if (!S.old) throw Object.assign(new Error(''), { net: true });
        const raw = S.raw.get(id), p = pickName(raw || { file: t.well, head: {}, start: t.start }, S.index.wells), w = p.name || t.well, nid = id.replace(slug(t.well), slug(w)); if (mark(p)) t.nm = mark(p); else delete t.nm;
        if (w !== t.well && !S.tests.has(nid) && raw) { const n = { ...t, id: nid, well: w }, here = S.open === id; S.raw.set(nid, raw); S.tests.set(nid, n); await rebuild(n); if (missed) { forget2(nid); throw Object.assign(new Error(''), { net: true }); } delete n.local; q.busy = false; forget(id); save(n, raw); if (here) go(nid); return; }
        await rebuild(t); if (missed) throw Object.assign(new Error(''), { net: true }); delete t.local; if (S.open === id) draw();
      }
      const sent = clean(t), r = await net.call('save', { id, base: who(id).rev || 0, d: sent, raw: q.raw || undefined });
      if (r.ok) { setMeta({ ...r, id, d: sent }); q.raw = null; break; }
      if (r.err === 'changed') {                                // حد تاني عدل أو رفع نفس التست
        const first = !who(id).rev; if (first) { q.raw = null; S.raw.delete(id); toast(`التست ده رفعه ${r.row.by} قبل كده، واتفتحلك زي ما هو محفوظ`); }
        t.edit = first ? clean(r.row.d.edit || {}) : merge3(who(id).edit || {}, t.edit, r.row.d.edit || {}); if (!q.raw) for (const k of ['file', 'start', 'night', 'at']) t[k] = r.row.d[k]; setMeta(r.row); await rebuild(t); if (S.open === id) draw(); if (first) break; continue;
      }
      if (r.err === 'gone') { toast(`التست ده مسحه ${r.by || 'مهندس تاني'}`); forget(id); if (S.open === id) go(null); break; }
      toast('التست ماتحفظش'); break;
    }
    q.wait = false; q.busy = false; if (q.again) return send(id); queue.delete(id); await net.out.del(id); say(id, 'اتحفظ'); if (S.open === id) foot(); else drawList();
  } catch (e) { q.busy = false; q.wait = true; say(id, 'مستني النت'); if (!S.open) drawList(); if (!e.auth) q.timer = setTimeout(() => send(id), 15000); }
}
addEventListener('online', () => { if (!S.old && net.me()) { start(); return; } for (const id of queue.keys()) send(id); pull(); });
const forget2 = id => { S.tests.delete(id); S.raw.delete(id); };
const forget = id => { S.tests.delete(id); S.raw.delete(id); S.hist = {}; const q = queue.get(id); if (q) clearTimeout(q.timer); queue.delete(id); net.out.del(id); };
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* ---------- the test: raw sheet + his edits -> the row ---------- */
async function rebuild(t) {
  let raw = S.raw.get(t.id); if (!raw && who(t.id).rev) { const r = await net.call('raw', { id: t.id }); if (r.ok) { raw = r.raw; S.raw.set(t.id, raw); } }
  if (!raw) throw new Error('قراءات الشيت مش موجودة. ارفع الشيت تاني');
  const e = t.edit, use = { ...raw, readings: raw.readings.map(r => e.skip && String(r.r) in e.skip ? { ...r, skip: e.skip[r.r] ? r.skip || 'اتشالت' : '' } : r) };
  const b = E.build(use, { well: t.well, rows: await wellRows(t.well, t.id), date: t.date, unit: e.unit, type: e.type, zone: e.zone, system: e.system, ck: e.ck, csg: e.csg, chem: e.chem, set: e.set, lab: e.lab, off: e.off, final: e.final, run: e.run, event: e.event, comment: e.comment, remarks: e.remarks });
  t.unit = b.unit || ''; t.type = b.type; t.hrs = b.rows.reduce((n, r) => n + r.R, 0); t.lab = (e.lab || {}).state || 'ok';
  t.out = { rows: b.rows.map(r => { const o = { ...r }; delete o.set; return o; }), last: b.last ? b.last.row.d : '', src: b.src, chem: b.chem }; if (b.run && b.run.some(q => q.asked)) t.out.ask = 1;
  return { b, raw: use };
}

async function readFile(file) { const book = await openBook(new Uint8Array(await file.arrayBuffer())); return clean(E.read(XLSX, book, file.name)); }

async function upload(files) {
  const done = []; $('wait').hidden = false;
  if (!S.old) { $('wait').textContent = 'بيفتح التستات القديمة الأول…'; await start(); }
  for (const file of files) {
    $('wait').hidden = false;
    $('wait').textContent = `بيقرا ${file.name}`;
    try {
      if (/\.json$/i.test(file.name) || file.size > 2e6 && /well\s*test/i.test(file.name)) { $('wait').hidden = true; await loadLog(file); continue; }
      const raw = await readFile(file), p = pickName(raw); let well = p.name, nm = mark(p);
      if (!well) { well = await askWell(raw.file); nm = null; } if (!well) continue; delete raw.texts;
      if (!raw.start) raw.start = await askDate(raw.file); if (!raw.start) continue;
      const date = E.addDays(raw.start, 1), first = raw.readings.find(r => !r.skip) || raw.readings[0];
      const id = `${date}-${slug(well)}-${slug(raw.company || 'mtu')}-${clock(first.t).replace(':', '')}`, was = S.tests.get(id);
      if (was && !(await ask('التست ده محفوظ قبل كده', `${ltr(well)}، تقرير ${day(date)}${who(id).by ? `، رفعه ${who(id).by}` : ''}. لو اتقرا من جديد، التعديلات اللي عليه هتتمسح`, 'اقرا الشيت من جديد', 'افتح المحفوظ'))) { done.push(was); continue; }
      const t = { id, v: 1, file: file.name, well, date, start: raw.start, night: raw.night, edit: {}, at: new Date().toISOString(), ...(nm ? { nm } : {}) };
      S.raw.set(id, raw); S.tests.set(id, t); await rebuild(t); if (missed) t.local = 1; save(t, raw); done.push(t);
    } catch (e) { console.error(e); await ask('الشيت ده ماتقراش', `${file.name}: ${e.message || e}`, 'تمام'); }
  }
  $('wait').hidden = true; $('file').value = ''; drawList();
  if (done.length === 1) go(done[0].id); else if (done.length) toast(`اتقرا ${done.length} شيتات`);
}

/* ---------- dialogs ---------- */
function dialog(build) { return new Promise(ok => { const d = $('dlg'); let out = null; d.replaceChildren(...build(v => { out = v; d.close(); })); d.onclose = () => ok(out); d.showModal(); }); }
const ask = (title, text, yes, no) => dialog(end => [h('h2', {}, title), h('p', {}, text), h('div', { class: 'btns' }, h('button', { class: 'btn pen', onclick: () => end(true) }, yes), no && h('button', { class: 'btn', onclick: () => end(false) }, no))]);
const wellList = () => h('datalist', { id: 'wells' }, known().map(w => h('option', { value: w.name })));
const askWell = (file, now = '') => dialog(end => { const i = h('input', { id: 'askwell', list: 'wells', autocomplete: 'off', value: now, 'aria-label': 'اسم البير' }); return [h('h2', {}, 'التست ده لأنهي بير؟'), h('p', {}, file), i, wellList(), h('div', { class: 'btns' }, h('button', { class: 'btn pen', onclick: () => { const v = i.value.trim().toUpperCase(), w = known().find(x => x.name.toUpperCase() === v); if (v) end(w ? w.name : E.matchWell({ file: v, head: {} }, known()) || v); else i.focus(); } }, 'كمل'), h('button', { class: 'btn', onclick: () => end(null) }, 'إلغاء'))]; });
/* الاسم مش أكيد: اللي مكتوب في الشيت، وأقرب الآبار ليه */
const pickName = (raw, list = known()) => S.old && isOld() ? E.pickWell(raw, list, S.alias) : { name: E.matchWell(raw, known()) || E.wellName(raw), sure: true };      // من غير ملف Well Test مفيش قايمة يتقارن بيها
const mark = p => p.sure || !p.name ? null : { w: p.wrote, o: p.opts, ...(p.learn ? { l: 1 } : {}) };
const unsure = t => !!(t.nm && !t.edit.nameok);
async function settleName(t, well) {
  const learn = t.nm && t.nm.l && E.nameKey(t.nm.w) !== E.nameKey(well) ? E.nameKey(t.nm.w) : '';
  if (learn && /\d/.test(learn)) { S.alias[learn] = well; net.call('alias', { k: learn, well }).catch(() => {}); }      // مايسألش على نفس الاسم تاني
  if (well === t.well) { t.edit.nameok = 1; await draw(); save(t); return; }
  const id = t.id.replace(slug(t.well), slug(well)); if (S.tests.has(id)) { toast('التست ده محفوظ قبل كده للبير ده'); return; }
  try { await rename(t, well, id); } catch (e) { toast(e.message); return; } go(id);
}
async function getRaw(t) { if (!S.raw.get(t.id) && who(t.id).rev) { const r = await net.call('raw', { id: t.id }); if (r.ok) S.raw.set(t.id, r.raw); } return S.raw.get(t.id); }
/* بعد ملف Well Test جديد: التستات اللي اسمها ما كانش في القايمة، أو من غير مقارنة، تتراجع من جديد */
async function recheck() {
  for (const t of [...S.tests.values()]) {
    const inList = S.index.wells.some(w => w.name === t.well && w.type); if (inList && (t.out || {}).last) continue;
    const raw = await getRaw(t); if (!raw) continue; const p = inList || t.edit.nameok ? { name: t.well, sure: true } : E.pickWell(raw, S.index.wells.filter(w => w.type || w.name !== t.well), S.alias), was = JSON.stringify([t.out, t.nm]);
    if (mark(p)) t.nm = mark(p); else delete t.nm; const w = p.name || t.well, id = t.id.replace(slug(t.well), slug(w));
    if (w !== t.well && !S.tests.has(id)) await rename(t, w, id); else { await rebuild(t); if (JSON.stringify([t.out, t.nm]) !== was) save(t); }
  }
}
/* نقل التست لبير تاني */
async function moveWell(t) {
  const well = await askWell(t.file, t.well); if (!well || well === t.well) return; if (!S.raw.get(t.id)) return;
  const id = t.id.replace(slug(t.well), slug(well)); if (S.tests.has(id)) { toast('التست ده محفوظ قبل كده للبير ده'); return; } try { await rename(t, well, id); } catch (e) { toast(e.message); } go(id);
}
async function rename(t, well, id) { const raw = await getRaw(t), n = { ...t, id, well }; if (t.well !== well && S.open === t.id) delete n.nm; S.raw.set(id, raw); S.tests.set(id, n); await rebuild(n); save(n, raw); await drop(t.id); }
async function drop(id) { const on = who(id).rev; if (on) await net.call('del', { id }); forget(id); }
const askDate = file => dialog(end => { const i = h('input', { id: 'askdate', type: 'date', 'aria-label': 'يوم بداية التست' }); return [h('h2', {}, 'التست بدأ يوم كام؟'), h('p', {}, file), i, h('div', { class: 'btns' }, h('button', { class: 'btn pen', onclick: () => i.value && end(i.value) }, 'كمل'), h('button', { class: 'btn', onclick: () => end(null) }, 'إلغاء'))]; });
async function copy(text, msg) {
  if (window.WT && window.WT.copy(text)) { toast(msg); return; }      // جوه تطبيق أندرويد
  try { await navigator.clipboard.writeText(text); toast(msg); } catch (e) { await dialog(end => { const a = h('textarea', { value: text, readOnly: true }); setTimeout(() => a.select(), 60); return [h('h2', {}, 'انسخ النص ده'), a, h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => end(1) }, 'تمام'))]; }); } }

/* ---------- list ---------- */
const LAB = { mtu: ['W.C مستني المعمل', 'w'], ok: ['المعمل أكد', 'g'], lab: ['W.C من المعمل', 'g'] };
function drawList() {
  if (!net.me()) return;
  if (S.open || location.hash === '#report') return; const box = $('list'), days = new Map();
  for (const t of [...S.tests.values()].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : a.well < b.well ? -1 : 1)) { if (!days.has(t.date)) days.set(t.date, []); days.get(t.date).push(t); }
  const seed = S.old && logBox(), more = h('button', { class: 'btn', onclick: e => { e.target.disabled = true; older(); } }, 'اعرض تستات أقدم'), left = (S.err || waiting()) && h('div', { class: 'note' }, h('p', {}, [S.err, waiting() ? 'فيه تستات محفوظة على الجهاز ده ومستنية النت عشان تتبعت' : ''].filter(Boolean).join('. ')), S.err && h('button', { class: 'btn', style: 'margin-top:10px', onclick: e => { e.target.disabled = true; start(); } }, 'جرب تاني'));
  if (!days.size) { box.replaceChildren(...[left, seed, h('p', { class: 'mute' }, S.err ? '' : S.ready ? 'لسه مفيش تستات محفوظة في آخر 3 أسابيع' : 'بيفتح التستات المحفوظة…'), S.ready && h('div', { class: 'btns' }, more)].filter(Boolean)); return; }
  box.replaceChildren(...[left, seed].filter(Boolean), ...[...days].map(([d, l]) => h('div', { class: 'day' }, h('h2', {}, `تقرير ${day(d)}`), h('div', { class: 'cards' }, l.map(t => { const r = (t.out && t.out.rows[0]) || {}, L = LAB[t.lab || 'ok'];
    return h('button', { class: 'card', onclick: () => go(t.id) }, h('span', { class: 'row' }, h('b', {}, t.well), h('span', { class: 'mute' }, shift(t))), h('span', { class: 'nums' }, ...[['BFPD', f0(r.I)], ['W.C %', f3(r.J)], ['BOPD', f0(r.K)]].map(([a, b]) => h('span', {}, a, h('i', {}, b)))), h('span', { class: 'row' }, h('span', { class: 'mute' }, t.unit ? ltr(shortUnit(t.unit)) : 'الوحدة ناقصة'), unsure(t) ? h('span', { class: 'chip w' }, 'راجع اسم البير') : '', (t.out || {}).ask ? h('span', { class: 'chip w' }, 'راجع الأمبير') : '', h('span', { class: 'chip ' + L[1] }, L[0])), h('span', { class: 'mute by' }, who(t.id).by ? `رفعه ${who(t.id).by}` : 'لسه ما اتبعتش')); })))), S.ready && h('div', { class: 'btns' }, more) || '');
}

/* ---------- ملف Well Test: التستات القديمة وأسماء الآبار ---------- */
const isOld = () => S.index.wells.some(w => w.type);
let loading = '';                                                  // اللي مكتوب وقت الرفع
function logBox() {
  const has = isOld(), pick = h('input', { type: 'file', id: 'oldf', accept: '.xlsx,.xlsm,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', disabled: !!loading, onchange: e => e.target.files[0] && loadLog(e.target.files[0]) });
  return h('div', { class: has ? 'load' : 'load note' }, h('div', {}, h('b', {}, has ? 'ملف Well Test' : 'ارفع ملف Well Test الأول'), h('p', { id: 'oldst', role: 'status' }, loading || (has ? `محدّث لحد ${day(S.asOf)}` : 'منه البرنامج بيعرف أسماء الآبار وبيقارن بآخر تست'))),
    h('label', { class: has ? 'btn' : 'btn pen', for: 'oldf' }, has ? 'حدّث الملف' : 'اختار الملف'), pick);
}
const tell = m => { loading = m; const e = $('oldst'); if (e) e.textContent = m; };
const print = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
async function loadLog(file) {
  if (loading) return; if (S.open) go(null); tell('بيفتح الملف…'); drawList();
  try {
    if (!S.old) await start(); if (!S.old) throw new Error('مفيش نت، أو السيرفر مش بيرد');
    let got; if (/\.json$/i.test(file.name)) { const l = JSON.parse(await file.text()); if (!Array.isArray(l) || !l.length || !Array.isArray(l[0])) throw new Error('ده مش ملف Well Test'); got = { wells: l, asOf: l.reduce((m, w) => w[1] > m ? w[1] : m, '') }; }
    else { await lib('jszip.min.js'); got = await WellLog.read(JSZip, await file.arrayBuffer(), tell); }
    if (S.asOf && got.asOf < S.asOf && !(await ask('الملف ده أقدم من المحفوظ', `الملف آخره ${day(got.asOf)}، والمحفوظ لحد ${day(S.asOf)}`, 'ارفعه برضه', 'سيبه'))) { loading = ''; drawList(); return; }
    tell('بيقارن بالمحفوظ…'); const now = new Map((await net.call('wells', { h: 1 })).wells.map(w => [w.name, w.h])), todo = [];
    for (const w of got.wells) if (now.get(w[0]) !== await print(JSON.stringify(w[3]))) todo.push(w);
    let part = [], size = 0, n = 0; const push = async () => { if (!part.length) return; const r = await net.call('load', { wells: part }); if (!r.ok) throw new Error('السيرفر رفض الملف'); n += r.n; tell(`اترفع ${n} بير من ${todo.length}`); part = []; size = 0; };
    for (const w of todo) { const k = JSON.stringify(w).length; if (size + k > 350000 || part.length >= 300) await push(); part.push(w); size += k; } await push();
    S.hist = {}; S.old = false; await start(); tell('بيراجع التستات المحفوظة…'); await recheck(); loading = ''; drawList(); toast(todo.length ? `اتحدّث لحد ${day(S.asOf)}` : 'المحفوظ هو نفس الملف ده، مفيش جديد');
  } catch (x) { loading = ''; drawList(); await ask('الملف ماترفعش', x instanceof SyntaxError ? 'ده مش ملف Well Test' : x.message || String(x), 'تمام'); }
  $('oldf') && ($('oldf').value = '');
}

/* ---------- test screen ---------- */
const NAMES = { G: 'WHP', H: 'SEP', I: 'BFPD', J: 'W.C %', K: 'BOPD', L: 'T ASS', O: 'IG', P: 'FM gas', Q: 'GOR', R: 'HRS', T: 'PIP', U: 'WHT', V: 'CSG' };
const MN = { ESP: ['HZ', 'AMP'], 'G.L': ['US', 'DS'], SRP: ['SL', 'SPM'] };
const val = s => { s = E.latinDigits(s).trim(); return s !== '' && /^-?\d*\.?\d+$/.test(s) ? +s : s; };
let drawing = 0;
async function draw() {
  const t = S.tests.get(S.open); if (!t) return; const mine = ++drawing; let x;
  try { x = await rebuild(t); } catch (e) { $('test').replaceChildren(h('p', { class: 'note' }, e.message)); return; }
  if (mine !== drawing || S.open !== t.id) return; const { b, raw } = x, ed = t.edit, active = document.activeElement && document.activeElement.id;
  const change = fn => { const now = S.tests.get(t.id); if (!now) return; fn(now.edit); setTimeout(async () => { await draw(); save(now); }, 0); };      // النسخة الحالية، مش اللي اترسمت
  const last = b.last && b.last.row, multi = b.rows.length > 1;
  $('title').textContent = t.well; $('sub').textContent = `تقرير ${day(t.date)} · ${shift(t)} · ${b.unit ? ltr(shortUnit(b.unit)) : 'اختار الوحدة'}`;

  const fld = (id, label, v, o = {}) => h('div', { class: `f ${o.cls || ''}` }, o.calc ? h('span', { class: 'lb' }, label) : h('label', { for: id }, label), o.calc ? h('output', {}, v) : o.opts ? h('select', { id, onchange: e => o.set(e.target.value) }, o.opts.map(q => h('option', { value: q[0], selected: q[0] === o.v }, q[1]))) : h('input', { id, value: v === '-' ? '' : v, inputMode: o.text ? 'text' : 'decimal', autocomplete: 'off', onchange: e => o.set(val(e.target.value)) }), h('small', {}, o.sub || ''));
  const numField = (r, k, i) => {
    const mn = MN[b.type] || [], label = k === 'M' ? mn[0] : k === 'N' ? mn[1] : NAMES[k], hand = ed.set && ed.set[r.seg] && k in ed.set[r.seg], old = !hand && b.src[k] === 'last' && r[k] !== null && r[k] !== undefined;
    const pv = last && !multi && last[k] !== undefined ? (k === 'K' || k === 'Q' ? f0(last[k]) : f3(last[k])) : '';
    return fld(`f-${i}-${k}`, label, k === 'K' || k === 'Q' ? f0(r[k]) : f3(r[k]), { calc: 'KPQ'.includes(k), text: 'GNT'.includes(k), cls: hand ? 'hand' : old ? 'old' : '', sub: old ? 'من آخر تست' : pv && pv !== '-' ? `كان ${pv}` : '', set: v => change(e => { e.set = e.set || {}; const s = e.set[r.seg] = e.set[r.seg] || {}; if (v === '') delete s[k]; else if (k === 'J') { delete s[k]; e.lab = { state: 'lab', wc: v }; } else s[k] = v; }) });
  };
  const keys = b.type === 'G.L' ? 'GHIJKLMNOPQRU' : MN[b.type] ? (b.type === 'ESP' ? 'GHIJKLMNPQRTU' : 'GHIJKLMNPQRU') : 'GHIJKLPQRU';
  const set1 = (k, v) => change(e => { if (v === '') delete e[k]; else e[k] = v; });

  /* فترات الـ IG */
  const ranges = raw.segs.map(g => ({ g, a: E.average(raw, g.i) })).filter(q => q.a.n);
  const igs = ranges.length > 1 && b.type === 'G.L' && h('div', {}, h('p', { class: 'sub2' }, 'البير فضل على أنهي IG؟'), h('div', { class: 'igs' }, ranges.map(q => { const r = b.rows.find(z => z.seg === q.g.i); return h('label', {}, h('input', { type: 'radio', name: 'final', id: `ig-${q.g.i}`, checked: q.g.i === b.finalSeg, onchange: () => change(e => { e.final = q.g.i; }) }), h('span', { dir: 'ltr' }, `IG ${f3(r ? r.O : q.a.ig)} · ${f0(q.a.liq)} BFPD · ${q.a.hrs} hrs`)); })))
    || multi && b.type === 'ESP' && h('div', {}, h('p', { class: 'sub2' }, 'البير فضل على أنهي هرتز؟'), h('div', { class: 'igs' }, b.rows.slice().sort((p, q) => p.seg - q.seg).map(r => h('label', {}, h('input', { type: 'radio', name: 'final', id: `hz-${r.seg}`, checked: r.seg === b.finalSeg, onchange: () => change(e => { e.final = r.seg; }) }), h('span', { dir: 'ltr' }, `${f3(r.M)} HZ · ${f0(r.I)} BFPD · ${r.R} hrs`)))));

  /* اسم البير مش أكيد: الأقرب متاخد، والمهندس بيأكد أو يختار غيره */
  const opts = unsure(t) ? [...new Set([t.well, ...t.nm.o, ...(E.nameKey(t.nm.w) && /[A-Z]{2}/i.test(t.nm.w) && !t.nm.o.some(o => E.nameKey(o) === E.nameKey(t.nm.w)) ? [t.nm.w] : [])])] : [];
  const name = opts.length > 0 && h('div', { class: 'ask on', role: 'group', 'aria-labelledby': 'nmt' }, h('p', { class: 'sub2', id: 'nmt' }, `اسم البير في الشيت ${t.nm.w ? ltr(t.nm.w) : 'مش واضح'}. أنهي بير؟`),
    h('div', { class: 'igs' }, opts.map((o, i) => { const w = S.index.wells.find(q => q.name === o); return h('label', {}, h('input', { type: 'radio', name: 'nm', id: 'nm-' + i, checked: o === t.well, onchange: () => settleName(S.tests.get(t.id), o) }), h('span', { dir: 'ltr' }, o), h('span', { class: 'mute' }, w ? (w.last ? `آخر تست ${day(w.last)}` : 'مالوش تستات') : 'بير جديد')); })),
    h('button', { class: 'btn pen', id: 'nm-ok', onclick: () => settleName(S.tests.get(t.id), t.well) }, `تمام، ${ltr(t.well)}`), h('button', { class: 'btn', id: 'nm-else', onclick: () => moveWell(S.tests.get(t.id)) }, 'بير تاني'));

  /* أكتر من أمبير على نفس الهرتز: المكتوب أصغر-أكبر، والمهندس بيأكد أو يختار قراية معينة */
  const amps = r => {
    const R = (b.run || []).find(q => q.seg === r.seg); if (!R || !(R.list.length > 1 || R.asked)) return null;
    const pre = multi ? `run${r.seg}` : 'run', pick = k => change(e => { if (multi) e.run = { ...(e.run && typeof e.run === 'object' ? e.run : {}), [r.seg]: k }; else e.run = k; const own = (e.set || {})[r.seg]; if (own) { delete own.M; delete own.N; } });
    const list = R.list.map((q, i) => [q, i]).reverse().sort((p, q) => (q[0].key === R.def) - (p[0].key === R.def)), now = R.list.find(q => q.key === R.key) || {}, say = q => [isNum(q.hz) ? `${q.hz} HZ` : '', q.amp ? `${q.amp} A` : ''].filter(Boolean).join(' · ');
    return h('div', { class: R.asked ? 'ask on' : 'ask', role: 'radiogroup', 'aria-labelledby': pre + '-t' }, h('p', { class: 'sub2', id: pre + '-t' }, R.mixed ? 'الشيت فيه أكتر من هرتز من غير وقت التغيير. أنهي واحد؟' : R.list.length > 1 ? 'الأمبير اتغير في الشيت. نكتب أنهي؟' : 'الأمبير ده بتاع الهرتز ده؟'),
      h('div', { class: 'igs' }, list.map(([q, i]) => h('label', {}, h('input', { type: 'radio', name: pre, id: `${pre}-${i}`, checked: q.key === R.key, onchange: () => pick(q.key) }), h('span', { dir: 'ltr' }, say(q)), h('span', { class: 'mute' }, q.key === R.def && q.amp && q.amp.includes('-') && R.list.length > 1 ? 'أصغر-أكبر' : i === R.list.length - 1 ? 'آخر قراية' : q.t !== undefined ? ltr(clock(q.t)) : '')))),
      R.asked && h('button', { class: 'btn pen', id: pre + '-ok', onclick: () => pick(R.key) }, `تمام، ${ltr(now.amp ? now.amp + ' A' : say(now))}`));
  };

  const lab = ed.lab || { state: 'ok' }, labBtn = (s, txt) => h('button', { id: 'lab-' + s, 'aria-pressed': String(lab.state === s), onclick: () => change(e => { e.lab = s === 'lab' ? { state: 'lab', wc: isNum(lab.wc) ? lab.wc : b.rows[0].mtu } : { state: s }; }) }, txt);
  const c = b.chem, chem = (k, label, v, src) => fld('c-' + k, label, v === null || v === undefined ? '-' : String(v), { cls: src === 'hand' ? 'hand' : src === 'last' ? 'old' : '', sub: src === 'last' ? 'من آخر تست' : '', set: q => change(e => { e.chem = e.chem || {}; if (q === '') delete e.chem[k]; else e.chem[k] = q; }) });

  const left = h('div', {},
    h('section', { class: 'sec' }, h('div', { class: 'head2' }, h('h2', {}, 'صف التست'), h('button', { class: 'lnk', onclick: () => copy(rowText(b), 'الصف اتنسخ بترتيب التقرير') }, 'انسخ الصف')),
      h('p', { class: 'hint' }, t.local ? 'التستات القديمة لسه ما وصلتش. المقارنة هتظهر لما النت يرجع' : last ? `المقارنة بآخر تست ${day(last.d)}${last.Y ? '، ' + ltr(last.Y) : ''}` : `مفيش تست قديم باسم ${ltr(t.well)}. لو الاسم غلط، غيّره من آخر الصفحة`),
      name, igs, b.rows.map((r, i) => [multi && h('p', { class: 'sub2', dir: 'ltr' }, b.type === 'ESP' ? `Freq = ${f3(r.M)} HZ` : `IG = ${f3(r.O)} MMSCFD`), amps(r), h('div', { class: 'grid' }, [...keys].map(k => numField(r, k, i)))]),
      h('p', { class: 'sub2' }, 'الـ W.C'), h('div', { class: 'seg3', role: 'group', 'aria-label': 'حالة الـ W.C' }, labBtn('mtu', 'لسه مستني المعمل'), labBtn('ok', 'المعمل أكد نفس الرقم'), labBtn('lab', 'المعمل طلع رقم تاني')),
      lab.state === 'lab' && h('div', { class: 'labn' }, h('label', { for: 'labwc' }, 'رقم المعمل %'), h('input', { id: 'labwc', inputMode: 'decimal', value: String(lab.wc), onchange: e => { const v = val(e.target.value); if (isNum(v)) change(q => { q.lab = { state: 'lab', wc: v }; }); } }), h('span', { class: 'mute' }, `MTU: ${f3(b.rows[0].mtu)}%`))),
    h('section', { class: 'sec' }, h('h2', {}, 'بيانات البير والعينة'), h('p', { class: 'hint' }, h('span', { class: 'key' }), 'مش مكتوب في الشيت، وجاي من آخر تست'),
      h('div', { class: 'grid' },
        fld('w-unit', 'Unit', '', { cls: 'wide ' + (b.unit ? '' : 'need'), v: b.unit || '', opts: [...(b.unit ? [] : [['', 'اختار الوحدة']]), ...E.UNITS.map(u => [u, u])], sub: b.unit ? '' : 'مش مكتوبة في الشيت', set: v => set1('unit', v) }),
        fld('w-type', 'Status', '', { v: b.type, opts: [...new Set([b.type, 'ESP', 'G.L', 'SRP', 'G.W', 'N.F', 'P.L'])].map(q => [q, q || '-']), set: v => set1('type', v) }),
        fld('w-zone', 'Zone', f3(b.rows[0].C), { text: 1, cls: ed.zone ? 'hand' : 'old', sub: ed.zone ? '' : 'من آخر تست', set: v => set1('zone', v) }),
        fld('w-sys', 'System', f3(b.rows[0].E), { text: 1, cls: ed.system ? 'hand' : 'old', sub: ed.system ? '' : 'من آخر تست', set: v => set1('system', v) }),
        fld('w-ck', 'Ck', f3(b.rows[0].F), { text: 1, cls: ed.ck ? 'hand' : 'old', sub: ed.ck ? '' : 'من آخر تست', set: v => set1('ck', v) }),
        b.type !== 'G.L' && fld('w-csg', 'CSG', f3(b.rows[0].V), { text: 1, cls: 'wide ' + (b.src.V === 'hand' ? 'hand' : b.src.V === 'last' ? 'old' : ''), sub: b.src.V === 'last' ? 'من آخر تست' : '', set: v => set1('csg', String(v)) }),
        chem('h2s', 'H2S ppm', c.h2s, b.src.h2s), chem('co2', 'CO2 %', c.co2, b.src.co2), chem('mf', 'M.F', c.mf, b.src.mf), chem('api', 'API', c.api, b.src.api), chem('cl', 'CL ppm', isNum(c.cl) ? Math.round(c.cl) : c.cl, b.src.cl),
        b.type === 'SRP' && [chem('sam', 'SAM BF', b.sam.sam, b.src.sam), chem('rt', 'R.T %', b.sam.rt, b.src.rt || 'last'), chem('pf', 'P.F %', b.sam.pf, b.src.pf || b.src.sam)].flat())));

  /* حدث قبل التست: مش مكتوب في الشيت. الأساسي Regular test */
  const ev = ed.event || {}, evs = E.eventsFor(b.type), evNow = evs.find(q => q.k === ev.k) || (ev.k ? { k: ev.k, name: ev.t } : null), setEv = o => change(e => { e.event = { ...e.event, ...o }; });
  const event = h('div', { class: 'grid evt' },
    fld('ev-k', 'نوع التست', '', { cls: 'wide', v: ev.k || '', opts: [['', 'Regular test'], ...evs.map(q => [q.k, q.name]), ...(evNow && !evs.includes(evNow) ? [[evNow.k, evNow.name]] : [])], set: async v => { const rows = v ? await wellRows(t.well, t.id) : []; change(e => { if (v) e.event = E.eventStart(v, rows, t.date); else delete e.event; }); } }),
    evNow && fld('ev-n', 'رقم التست بعده', '', { v: String(ev.n || 0), opts: [['0', 'من غير رقم'], ...[1, 2, 3, 4, 5, 6].concat(ev.n > 6 ? [ev.n] : []).map(n => [String(n), E.nth(n) + ' test'])], set: v => setEv({ n: +v }) }),
    evNow && fld('ev-t', 'الحدث بالظبط', ev.t || '', { text: 1, cls: 'full' + (ev.t ? '' : ' need'), sub: evNow.eg ? `مثال: ${ltr(evNow.eg)}` : '', set: v => setEv({ t: String(v).trim() }) }),
    evNow && ed.remarks !== undefined && h('p', { class: 'hint full' }, 'النص تحت متعدل بالإيد، فالاختيار ده مش هيظهر فيه. دوس «رجّع نص البرنامج» عشان يتكتب'),
    evNow && ev.k === 'wo' && h('p', { class: 'hint full' }, 'الـ Plan والـ N.B منقولين من قبل الـ W.O. راجعهم'));
  const text = (key, title, auto, note, top) => h('section', { class: 'sec' }, h('div', { class: 'head2' }, h('h2', {}, title), h('span', {}, ed[key] !== undefined && h('button', { class: 'lnk', onclick: () => change(e => { delete e[key]; }) }, 'رجّع نص البرنامج'), h('button', { class: 'lnk', onclick: () => copy($('t-' + key).value, 'النص اتنسخ') }, 'انسخ'))), note && h('p', { class: 'hint' }, note), top, h('textarea', { id: 't-' + key, rows: key === 'remarks' ? 14 : 5, value: ed[key] !== undefined ? ed[key] : auto, 'aria-label': title, onchange: e => change(q => { if (e.target.value === auto) delete q[key]; else q[key] = e.target.value; }) }));
  const right = h('div', {}, text('remarks', 'Remarks وN.B', b.autoRemarks, last ? 'الـ Plan والأحداث والـ N.B من آخر تست. راجع معدل الحقن' : '', event), text('comment', 'Comment', b.autoComment));

  const cols = [['whp', 'WHP'], ['sep', 'SEP'], ['liq', 'BFPD'], ['bsw', 'BS&W'], ['gas', 'Gas'], ['ig', 'IG'], ['us', 'US'], ['ds', 'DS'], ['hz', 'HZ'], ['amp', 'AMP'], ['pi', 'PI'], ['wht', 'WHT'], ['st', 'S.T'], ['oilt', 'Oil T']].filter(q => raw.map[q[0]] && raw.readings.some(r => r.v[q[0]] !== undefined));
  const inN = raw.readings.filter(r => !r.skip).length, keep = $('d-read') && $('d-read').open, keepL = $('d-log') && $('d-log').open;
  const reads = h('details', { class: 'sec', id: 'd-read', open: keep }, h('summary', {}, `قراءات الشيت (${inN} من ${raw.readings.length} داخلين المتوسط)`), h('p', { class: 'hint' }, 'شيل العلامة من أي قراية مش مستقرة، والمتوسط يتحسب من جديد'), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'داخل'), h('th', {}, 'الوقت'), cols.map(q => h('th', {}, q[1])))), h('tbody', {}, raw.readings.map(r => h('tr', { class: r.skip ? 'off' : '', title: r.skip || '' }, h('td', {}, h('input', { type: 'checkbox', id: 'r-' + r.r, checked: !r.skip, 'aria-label': 'قراية ' + clock(r.t), onchange: e => change(q => { q.skip = q.skip || {}; q.skip[r.r] = !e.target.checked; }) })), h('td', { dir: 'ltr' }, clock(r.t)), cols.map(q => h('td', { dir: 'ltr' }, isNum(r.v[q[0]]) ? String(Math.round(r.v[q[0]] * 100) / 100) : f3(r.v[q[0]])))))))));

  /* المكتوب في ملف التستات لنفس اليوم */
  const lg = (b.logged || []).filter(r => r.Y === b.unit), near = lg.slice().sort((p, q) => Math.abs((p.I || 0) - b.rows[0].I) - Math.abs((q.I || 0) - b.rows[0].I))[0];
  const logs = near && h('details', { class: 'sec', id: 'd-log', open: keepL }, h('summary', {}, 'قارن باللي اتكتب في ملف Well Test'), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'الخانة'), h('th', {}, 'البرنامج'), h('th', {}, 'المكتوب'))), h('tbody', {}, [...keys + (b.type === 'G.L' ? '' : 'V')].map(k => { const a = b.rows[0][k], z = near[k], n = 'KQ'.includes(k) ? f0 : f3, diff = isNum(a) && isNum(z) ? Math.abs(a - z) > Math.max(k === 'Q' ? 5 : 'LOP'.includes(k) ? .004 : k === 'R' ? .1 : 1, Math.abs(z) * .005) : k === 'V' ? csgKey(a) !== csgKey(z) : n(a) !== n(z); return h('tr', { class: diff ? 'dif' : '' }, h('td', { dir: 'ltr' }, k === 'M' ? MN[b.type][0] : k === 'N' ? MN[b.type][1] : NAMES[k]), h('td', { dir: 'ltr' }, n(a)), h('td', { dir: 'ltr' }, n(z))); })))), h('p', { class: 'old-text' }, [near.W, (b.logged.find(r => r.X) || {}).X].filter(Boolean).join('\n\n')));

  $('test').replaceChildren(...[b.notes.length && h('div', { class: 'note' }, h('ul', {}, b.notes.map(n => h('li', {}, n)))), h('div', { class: 'two' }, left, right), logs, reads, h('p', { class: 'mute', id: 'who' }),
    h('div', { class: 'btns' }, h('button', { class: 'btn bad', onclick: async () => { if (!(await ask('تمسح التست ده؟', `${ltr(t.well)}، تقرير ${day(t.date)}. الشيت نفسه مش هيتأثر`, 'امسح', 'سيبه'))) return; try { await drop(t.id); } catch (e) { toast('ماتمسحش. ' + e.message); return; } go(null); } }, 'امسح التست'), h('button', { class: 'btn', onclick: () => moveWell(S.tests.get(t.id)) }, 'غيّر اسم البير'))].filter(Boolean));
  foot(); if (active && $(active)) $(active).focus({ preventScroll: true });
}
/* مين رفع ومين آخر واحد عدل */
const when = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return ltr(`${d.getDate()}-${d.getMonth() + 1} ${p(d.getHours())}:${p(d.getMinutes())}`); };
function foot() { const e = $('who'), m = who(S.open); if (e) e.textContent = !m.rev ? '' : `رفعه ${m.by} ${when(m.at)}` + (m.rev > 1 ? `، وآخر تعديل ${m.up} ${when(m.upAt)}` : ''); }
const csgKey = v => { v = String(v || '').toLowerCase(); return (parseFloat((/\d+/.exec(v) || [0])[0]) || 0) + (/prod/.test(v) ? 'p' : /cl/.test(v) ? 'c' : 'f'); };      // 230 psi to prod. = 230 psi / open to prod.
/* الصف بترتيب أعمدة التقرير */
function rowText(b) { const q = s => { s = s === null || s === undefined ? '' : String(s); return /[\t\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; return b.rows.map(r => [r.B, r.C, r.D, r.E, r.F, r.G, r.H, r.I, r.J, isNum(r.K) ? Math.round(r.K * 100) / 100 : '', r.L, r.M, r.N, r.O, r.P, isNum(r.Q) ? Math.round(r.Q) : '', r.R, r.S, r.T, r.U, r.V, r.W].map(q).join('\t')).join('\n'); }

/* ---------- navigation ---------- */
function go(id) { const want = id ? '#t-' + id : '#list'; if (location.hash !== want) location.hash = want; else route(); }
function route() {
  if (!net.me()) return;
  const m = /^#t-(.+)$/.exec(location.hash), id = m && S.tests.has(m[1]) ? m[1] : null, moved = id !== S.open, rep = location.hash === '#report'; S.open = id;
  $('back').hidden = !id && !rep; $('drop').hidden = $('torep').hidden = $('list').hidden = !!id || rep; $('test').hidden = !id; if (!rep) page.hide(); else { $('saved').textContent = ''; page.show(); return; }
  if (id) { if (moved) { $('test').replaceChildren(h('p', { class: 'mute' }, 'بيحسب التست…')); window.scrollTo(0, 0); $('saved').textContent = ''; draw(); } }
  else { $('title').textContent = 'تستات الهندسية'; $('sub').textContent = 'أبو الغراديق'; $('saved').textContent = ''; drawList(); }
}
addEventListener('hashchange', route);
const page = ReportPage({ S, h, $, E, net, lib, ask, toast, ltr, day, f0, f3, val, wellRows, rebuild, save, known, go: id => { fromRep = !!id; go(id); } }); let fromRep = false;      // من التقرير لتست وبالعكس
$('torep').onclick = () => { location.hash = '#report'; };
$('back').onclick = () => { if (S.open && fromRep) { fromRep = false; location.hash = '#report'; } else go(null); };
$('file').onchange = e => e.target.files.length && upload([...e.target.files]);
for (const n of ['dragover', 'drop', 'dragleave']) document.addEventListener(n, e => { e.preventDefault(); $('drop').classList.toggle('over', n === 'dragover'); if (n === 'drop' && e.dataTransfer.files.length) { if (S.open) go(null); upload([...e.dataTransfer.files]); } });

/* ---------- الدخول والبداية ---------- */
function take(rows) {
  let open = false;
  for (const r of rows) {
    const id = r.id, had = who(id).rev || 0; if (r.rev <= had) continue; if (queue.has(id)) continue;      // عندي تعديل لسه ما اتبعتش: الدمج في send
    if (r.del) { const by = r.up; S.meta.set(id, { rev: 0 }); S.tests.delete(id); S.raw.delete(id); S.hist = {}; if (S.open === id) { toast(`التست ده مسحه ${by}`); go(null); } continue; }
    if (had && r.d.file !== (S.tests.get(id) || {}).file) S.raw.delete(id);
    if (had && r.d.at !== (S.tests.get(id) || {}).at) S.raw.delete(id);      // الشيت اتقرا من جديد
    S.tests.set(id, r.d); setMeta(r); if (S.open === id) open = true;
  }
  return open;
}
let pulling = false, redraw = false;
const typing = () => { const a = document.activeElement; return !!(a && a.closest('#test') && a.dataset.on) || $('dlg').open; };
$('test').addEventListener('input', e => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.target.dataset.on = 1; }); $('test').addEventListener('change', e => { delete e.target.dataset.on; });
async function pull() {
  if (pulling || !S.ready || !net.me() || document.hidden) return; pulling = true;
  try { for (;;) { const r = await net.call('pull', { since: S.cur || 1 }), open = take(r.rows); S.cur = r.cur; if (open) redraw = true; if (r.rows.length && !S.open) drawList(); if (r.rows.length) page.fresh(); if (!r.more) break; } } catch (e) { /* المرة الجاية */ }
  pulling = false; settle();
}
function settle() { if (redraw && !typing()) { redraw = false; if (S.open) draw(); } }      // تعديل مهندس تاني ينزل من غير ما يقطع كتابتك
document.addEventListener('focusout', () => setTimeout(settle, 300));
document.addEventListener('visibilitychange', pull); setInterval(pull, 30000);
async function older() { S.from = E.addDays(S.from, -45); try { const r = await net.call('pull', { since: 0, from: S.from }); take(r.rows); } catch (e) { toast(e.message); S.from = E.addDays(S.from, 45); } drawList(); }

let starting = null;
const start = () => starting = starting || (async () => {
  try {
    if (!S.ready) for (const o of await net.out.all()) { S.tests.set(o.id, o.d); if (o.raw) S.raw.set(o.id, o.raw); if (o.base) S.meta.set(o.id, { rev: o.base, edit: o.edit || {} }); queue.set(o.id, { busy: false, again: false, timer: 0, raw: o.raw, wait: true }); }
    S.from = S.from || todayPlus(-21); const [w, p] = await Promise.all([net.call('wells'), net.call('pull', { since: 0, from: S.from })]);
    S.index.wells = w.wells; S.alias = w.alias || {}; S.asOf = w.wells.reduce((m, q) => q.type && q.last > m ? q.last : m, ''); S.old = true; take(p.rows); S.cur = p.cur; S.ready = true; S.err = '';
    const m = /^#t-(.+)$/.exec(location.hash); if (m && !S.tests.has(m[1])) { const r = await net.call('get', { id: m[1] }); if (r.ok) take([r.row]); }
    route(); for (const id of queue.keys()) send(id);
  } catch (e) { starting = null; if (!e.auth) { S.err = e.message; route(); } throw e; }
  starting = null;
})().catch(e => { if (!e.auth) setTimeout(() => { if (!S.old && net.me()) start(); }, 15000); });

function gate(msg) {
  const inn = !!net.me(); $('login').hidden = inn; $('home').hidden = !inn; $('user').hidden = !inn; $('lerr').hidden = !msg; $('lerr').textContent = msg || '';
  if (inn) { $('uname').textContent = net.me().n; route(); start(); } else { S.open = null; page.hide(); $('back').hidden = true; $('title').textContent = 'تستات الهندسية'; $('sub').textContent = 'أبو الغراديق'; $('saved').textContent = ''; }
}
net.onOut = gate;
$('login').onsubmit = async e => {
  e.preventDefault(); const idf = $('lu').value.trim(), pin = E.latinDigits($('lp').value).trim(); if (!idf || !/^\d{4}$/.test(pin)) return gate('اكتب اسم المستخدم أو رقم الموبايل، والباسورد 4 أرقام');
  $('lok').disabled = true; $('lok').textContent = 'بيدخل…'; const err = await net.login(idf, pin); $('lok').disabled = false; $('lok').textContent = 'دخول'; $('lp').value = ''; gate(err);
};
$('exit').onclick = async () => { if (!(await ask('تخرج من حسابك؟', waiting() ? 'فيه تستات لسه ما اتبعتتش. هتفضل على الجهاز ده وتتبعت لما تدخل تاني' : 'هتحتاج الباسورد عشان تدخل تاني', 'اخرج', 'خليني'))) return; net.logout(); location.hash = ''; location.reload(); };
gate(); setTimeout(() => lib('xlsx.full.min.js').catch(() => {}), 2500);
}
