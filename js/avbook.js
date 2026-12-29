/* The Avocet file as the engineer knows it: the sheet that av.js made (values only) in the look of the old survey workbook's Avocet tabs, in blue: the home page with a button for each
   tab, the date and the COPY button over each one, the same widths, titles and drop-down lists. Here are only looks: no value is made or changed.
   - COPY copies the block that is pasted in Avocet: from "Flow Time" (the manifolds: "Manifold Status") to the last column, from the first well to the last. It is the workbook's name
     COPY_<tab>, written again in every file, so it follows the wells. The button needs the macros (copymacro.js); the link beside it does not: it marks the same block, then Ctrl+C.
   - the colors: blue = what the old sheet had in gold; dark blue = shut (the old sheet's red): the name and the status of a well shut all day, the cause of any stop; bright blue = hours of a part of the
     day; yellow, red, orange, violet = the marks of av.js (an earlier day, missing, to be looked at, changed since the last sheet of the day). */
(function (root) {
  'use strict';
  const node = typeof require === 'function', AV = root.AV || (node ? require('./av.js') : null), AVL = root.AVL || (node ? require('./avl.js') : null), XLSX = root.XLSX || (node ? require('./xlsx.js') : null), MAC = root.COPYMACRO || (node ? require('./copymacro.js') : null);
  const MIME = 'application/vnd.ms-excel.sheet.macroEnabled.12', HOME = 'Avocet Home tab', LISTS = 'Drop Lists', REVIEW = 'مراجعة', CHANGED = 'اللي اتغير';
  const NAVY = '1F4E78', BLUE = '2F75B5', IN = 'BDD7EE', DN = '9BC2E6', PART = '00B0F0', LINE = '9DC3E6', MARK = { y: 'FFEB84', r: 'FF9C9C', o: 'F4B183', c: 'D9C3EC' };
  const DATE = '[$-409]mmmm d, yyyy;@', q = n => `'${String(n).replace(/'/g, "''")}'`, L_ = i => AVL.letter(i);
  // the columns' widths of the old tabs (B and C hold the buttons: never narrower than they need)
  const WIDTH = {
    NF: [24.4, 22.3, 11.6, 16.9, 18.4, 21.1, 11.6, 12.3, 16.7, 14.1, 11, 12.6, 12.6, 7.7, 12.7, 22.6, 30.6, 9.1, 8.1, 8.6, 9.1, 10.4, 42.1, 11.3, 49.1],
    DE: [24, 15.7, 11, 13.6, 28, 24.9, 9.1, 9.1, 9.1, 9.1, 12, 11.3, 11, 20.6, 32.6, 9.1, 9, 10.6, 9.1, 9.9, 9.1, 9.1, 9.1, 17, 40.1, 42.7, 71.1],
    ORI: [25.3, 14, 11, 20.9, 22.3, 21, 9.1, 9.1, 9.1, 9.1, 9.1, 9.1, 11, 20.6, 30, 9.1, 9.1, 11.7, 11, 9.1, 11, 9.1, 9.1, 9.6, 9.1, 9.1, 9.1, 9.6, 54.4, 21.7, 53.9],
    ESP: [25.4, 14, 11, 13.9, 28.9, 21.1, 9.1, 9.1, 9.1, 9.1, 9.6, 9.1, 11, 9.1, 9.1, 22.6, 29.7, 9.1, 9.1, 10.9, 10.9, 24, 22.3, 10.3, 11, 11, 9.1, 9.6, 11, 9.1, 9.1, 9.1, 11.6, 48.1, 42.7, 60],
    ROD: [24.3, 14, 11, 16.9, 13.4, 21.1, 9.1, 14.3, 9.1, 9.1, 9.1, 9.1, 11, 9.1, 9.1, 22.6, 29.7, 9.1, 9.1, 9.6, 9.1, 10.4, 8.7, 9.1, 8.7, 10, 12, 9.6, 7.9, 10, 7.9, 9.1, 9.1, 9.1, 11.6, 53.9, 11.4, 60],
    INJ: [26.6, 14, 11, 16.4, 14, 23, 12.4, 10.6, 10.6, 15.1, 13.3, 11, 11, 11, 10.3, 13.4, 9.1, 16.6, 13.3, 13.1, 9.1, 9.1, 9.1, 9.1, 9.1, 12.9, 44.4, 24.4, 11, 44.4],
    Source: [24.1, 14, 11, 13.4, 23, 22.3, 9.1, 15.3, 10, 10, 10, 10, 12.9, 10, 9.1, 9.1, 9.6, 9.1, 10.7, 9.1, 9.1, 9.1, 22.7, 15.9, 9.1, 15.1, 9.1, 16.6, 13, 9.1, 9.1, 9.1, 10, 11, 11, 9.1, 9.6, 11, 9.1, 9.1, 9.1, 10.9, 60, 23.1, 12, 60],
    MFD: [34.4, 24, 13.9, 20.1, 120, 35.4] };
  const HEAD = { NF: 60.75, DE: 81.75, ORI: 61.5, ESP: 76.5, ROD: 61.5, INJ: 61.5, Source: 76.5, MFD: 38.25 };
  const DROPS = [['st', 'Status'], ['csg', 'Casing Status'], ['ck', 'Choke Control'], ['fac', 'Production facility'], ['sys', 'Production system'], ['esp', 'ESP Manufacturer'], ['dt', 'Downtime Type'], ['mb', 'Measured by'], ['rm', 'Running Mode'], ['ms', 'Manifold status']];
  const BTN = { NF: 'NF', DE: 'DE', ORI: 'ORI', ESP: 'ESP', ROD: 'ROD', INJ: 'INJ', Source: 'Source', MFD: 'Manifold' };
  const F = { fn: 'Calibri', z: 11 }, V = 'medium:' + NAVY, H = 'thin:' + LINE, AR = x => Object.assign({}, F, { h: 'right', w: 1, rl: 1 }, x);
  const un = c => c && typeof c === 'object' && 'v' in c ? c : { v: c }, blank = v => v == null || v === '';

  // one tab: s = av.js's sheet (the date, the titles, the wells, a gap, the count), id, its roles ({ column: role }), what is copied from
  function tab(s, id, roles, lists) {
    const hdr = s.rows[1], W = hdr.length, end = s.rows.findIndex((r, i) => i > 1 && !(r && r.length)), wells = s.rows.slice(2, end < 0 ? s.rows.length : end), n = wells.length, first = id === 'MFD' ? 1 : 2;
    const kind = hdr.map((t, i) => { const r = roles[L_(i)] || ''; return /^(hrs|whsip|fw|sum)$/.test(r) || r.startsWith('r:') || /^Choke (Size|\[)/.test(t) || (id === 'MFD' && i === 2) ? 'in' : r === 'down' || r === 'cause' || /^Operational Comments/.test(t) ? 'dn' : ''; });
    const of = r => Object.keys(roles).filter(c => roles[c] === r).map(c => c.split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1);
    const hrs = of('hrs'), cause = of('cause')[0], stat = of('st')[0], base = kind.map((k, i) => Object.assign({}, F, { h: i ? 'center' : 'left', bl: V, bb: H }, k ? { f: k === 'in' ? IN : DN } : {}, i === W - 1 ? { br: V } : {}));
    const rows = [[{ v: s.rows[0][0], s: Object.assign({}, F, { z: 14, b: 1, h: 'center', n: DATE }) }, '', '', { v: 'لو زرار COPY مش شغال: دوس هنا، الجزء كله يتعلّم، وبعدها Ctrl+C', s: Object.assign({}, F, { c: BLUE, u: 1, h: 'left', rl: 1 }) }],
      hdr.map((t, i) => ({ v: t, s: Object.assign({}, base[i], { h: 'center', w: 1, bt: V, bb: V }) }))];
    for (const r of wells) {
      const h = hrs.length ? un(r[hrs[0]]).v : null, down = typeof h === 'number' && h < 24;
      rows.push(hdr.map((_, i) => {
        const c = un(r[i]), st = Object.assign({}, base[i]); let v = c.v;
        if ((i === 0 || i === stat) && h === 0) Object.assign(st, { f: NAVY, c: 'FFFFFF' });
        if (i === cause && down && !blank(v)) Object.assign(st, { f: BLUE, c: 'FFFFFF' });
        if (hrs.includes(i) && down && h > 0) Object.assign(st, { f: PART, c: '000000', b: 1 });
        if (MARK[c.fill]) { st.f = MARK[c.fill]; delete st.c; }
        if (v && typeof v === 'object' && v.date) st.n = v.sys ? 'sys' : DATE;
        return { v: blank(v) ? '' : v, s: st };
      }));
    }
    rows.push(hdr.map((_, i) => ({ v: i ? '' : `${n} Items`, s: Object.assign({}, F, i ? {} : { b: 1 }, { bt: V }) })));
    const name = 'COPY_' + id, ref = `$${L_(first)}$3:$${L_(W - 1)}$${n + 2}`;
    return { n, name, block: `${q(s.name)}!${ref}`, sheet: { name: s.name, rows, rtl: false, head: -1, freeze: { r: 2, c: id === 'MFD' ? 1 : 3 }, filter: false, tab: BLUE, zoom: 85, wide: true, widths: hdr.map((_, i) => WIDTH[id][i] || 11), heights: { 0: 40, 1: HEAD[id] || 61.5 },
      links: n ? [['D1', name]] : [], lists: n ? hdr.map((t, i) => [i, AV.LISTCOL[String(t).trim()]]).filter(([, k]) => lists[k]).map(([i, k]) => [`${L_(i)}3:${L_(i)}${n + 2}`, lists[k]]) : [],
      btns: [{ at: [1, 0, 4, 6], w: 44, h: 28, text: 'Home', f: NAVY, z: 11, go: `${q(HOME)}!A1` }].concat(n ? [{ at: [1, 0, 52, 6], w: 82, h: 28, text: 'COPY', f: BLUE, z: 16, name, macro: MAC.MACRO }] : []) } };
  }

  function home(res, T, day, prev, out) {
    const cnt = (id, f) => res.review.filter(x => x.tab === id && x.fill === f).length, hd = { f: BLUE, c: 'FFFFFF', b: 1, h: 'center', w: 1, bl: H, br: H, bt: H, bb: H }, cell = x => Object.assign({}, F, { h: 'center', bl: H, br: H, bt: H, bb: H }, x);
    const chg = id => (res.changes || []).filter(c => c[0] === AV.TABAR[id]).length, cols = ['التابة', 'عدد الآبار', 'من يوم قبل كده', 'ناقص', 'راجعها'].concat(prev ? ['اتغير'] : []);
    const rows = [[{ v: { date: day }, s: Object.assign({}, F, { z: 18, b: 1, n: '[$-409]d-mmm-yy;@' }) }, '', { v: 'Avocet · production day 06:00 to 06:00', s: Object.assign({}, F, { z: 14, b: 1, c: NAVY }) }], [], [], [], [], [],
      cols.map(v => ({ v, s: Object.assign({}, F, hd) }))];
    const mark = (n, f) => ({ v: n, s: cell(n ? { f: MARK[f], b: 1 } : {}) });
    for (const t of T) rows.push([{ v: BTN[t.id], s: cell({ b: 1, h: 'left' }) }, { v: t.n, s: cell({ b: 1, f: IN }) }, mark(cnt(t.id, 'y'), 'y'), mark(cnt(t.id, 'r'), 'r'), mark(cnt(t.id, 'o'), 'o')].concat(prev ? [mark(chg(t.id), 'c')] : []));
    const merges = ['C1:F1'], heights = { 0: 30, 1: 6, 2: 48, 3: 6, 4: 48, 5: 10, 6: 24 };
    const line = (f, text, big) => { rows.push([f ? { v: '', s: { f, bl: H, br: H, bt: H, bb: H } } : '', { v: text, s: AR(big ? { b: 1 } : {}) }, '', '', '', '']); merges.push(`B${rows.length}:F${rows.length}`); heights[rows.length - 1] = text.length > 85 ? 32 : 18; };
    rows.push([]);
    if (!res.over) line('', 'اليوم ده لسه مخلصش: البير الواقف دلوقتي محسوب واقف لحد آخر اليوم، والشغال محسوب شغال. لو حصل تغيير بالليل طلّع الشيت تاني الصبح.', 1);
    if (out && out.length) line(MARK.r, `في البرنامج ومش في أي تابة هنا (مش في الأفوزيت): ${out.join('، ')}.`, 1);
    line(MARK.y, 'قراية مدخلتش في اليوم ده: مكتوب آخر قراية موجودة للبير، وتاريخها في تابة «مراجعة».');
    line(MARK.r, 'ناقصة أو مش في قايمة الأفوزيت: كمّلها قبل ما تلزق.');
    line(MARK.o, 'بعيدة عن القراية اللي قبلها، أو ضغط صفر على بير شغال: راجعها.');
    if (prev) line(MARK.c, 'اتغيرت من آخر مرة الشيت طلع لنفس اليوم.');
    line(NAVY, 'بير واقف اليوم كله (الأحمر في القديم): الساعات صفر، والأمبير والهيرتز والجاز والحقن صفر، وضغطه Shut In Pressure.');
    line(PART, 'بير وقف جزء من اليوم: ساعاته من وقفات البرنامج.');
    rows.push([]);
    line('', 'COPY فوق كل تابة: بينسخ من Flow Time لآخر عمود ومن أول بير لآخر بير. في الأفوزيت دوس على Flow Time في أول بير وبعدها Ctrl+V. المانيفولد بيبدأ من Manifold Status.');
    line('', 'قبل اللصق: عدد الآبار هنا لازم يبقى نفس الرقم اللي تحت الجدول في الأفوزيت.');
    const go = T.map(t => [BTN[t.id], t.sheet.name]).concat([[LISTS, LISTS], ['مراجعة', REVIEW]]);
    return { name: HOME, rows, rtl: false, head: -1, freeze: { r: 0, c: 0 }, filter: false, grid: false, tab: NAVY, wide: true, widths: [22, 22, 22, 22, 22, 22], heights, merges,
      btns: go.map(([text, s], i) => ({ at: [i % 5, i < 5 ? 2 : 4, 4, 2], w: 112, h: 44, text, f: text === REVIEW || text === LISTS ? NAVY : BLUE, z: 14, go: `${q(s)}!A1` })) };
  }

  // res: what AV.build gave, A: Avocet's list it was made from, out: the names of the app's wells that are in no tab -> { sheets, names }: what xlsx.js writes
  function dress(res, A, day, out) {
    const by = n => res.sheets.find(s => s.name === n), L = A.lists || {}, cols = DROPS.filter(([k]) => (L[k] || []).length), lists = {};
    cols.forEach(([k], i) => { lists[k] = `${q(LISTS)}!$${L_(i + 1)}$3:$${L_(i + 1)}$${L[k].length + 2}`; });
    const T = A.tabs.map(t => Object.assign(tab(by(t.sheet), t.id, t.roles, lists), { id: t.id })); if (A.mfd) T.push(Object.assign(tab(by(A.mfd.sheet), 'MFD', {}, lists), { id: 'MFD' }));
    const hd = Object.assign({}, F, { f: IN, b: 1, h: 'center', bb: V }), deep = Math.max(0, ...cols.map(([k]) => L[k].length)), drop = [[], [{ v: 'Drop List', s: hd }].concat(cols.map(([, t]) => ({ v: t, s: hd })))];
    for (let i = 0; i < deep; i++) drop.push([''].concat(cols.map(([k]) => L[k][i] == null ? '' : { v: L[k][i], s: F })));
    const lsheet = { name: LISTS, rows: drop, rtl: false, head: -1, freeze: { r: 2, c: 1 }, filter: false, tab: BLUE, widths: [12].concat(cols.map(([k]) => Math.max(18, Math.min(50, ...[Math.max(...L[k].map(x => String(x).length)) + 2])))), heights: { 0: 40 }, btns: [{ at: [1, 0, 4, 6], w: 44, h: 28, text: 'Home', f: NAVY, z: 11, go: `${q(HOME)}!A1` }] };
    // the review: what has to be looked at comes first
    const R = by(REVIEW), rank = { r: 0, o: 1, y: 2 }, fillOf = r => un(r[3]).fill, review = Object.assign({}, R, { tab: NAVY, rows: R.rows.slice(0, 1).concat(R.rows.slice(1).map((r, i) => [r, i]).sort((a, b) => (rank[fillOf(a[0])] ?? 3) - (rank[fillOf(b[0])] ?? 3) || a[1] - b[1]).map(x => x[0])) });
    const ch = by(CHANGED), prev = !!ch;
    return { sheets: [home(res, T, day, prev, out)].concat(T.map(t => t.sheet), [lsheet], ch ? [Object.assign({}, ch, { tab: '7030A0' })] : [], [review]), names: T.filter(t => t.n).map(t => [t.name, t.block]) };
  }
  // -> { name, bytes, mime }
  function file(res, A, day, out) { const d = dress(res, A, day, out); return { name: `Avocet_${day}.xlsm`, bytes: XLSX.buildXlsx(d.sheets, { names: d.names, vba: MAC.of(d.sheets.length) || MAC.of(11) }), mime: MIME }; }

  /* the way it leaves the app: inside a .zip. A workbook with macros that travels by itself came out as a white page on the office computer; the same one out of a .zip opened there and its COPY
     worked. f: file()'s -> { name, bytes, mime } */
  const zipped = f => ({ name: f.name.replace(/\.xlsm$/, '.zip'), bytes: XLSX.zip([{ name: f.name, data: f.bytes }]), mime: 'application/zip' });

  const api = { dress, file, zipped, MIME };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.AVBOOK = api;
})(typeof self !== 'undefined' ? self : this);
