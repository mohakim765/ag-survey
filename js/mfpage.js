/* The manifolds: which well is on which manifold, header and inlet, and the drawing of the ones that have one (mfd.js does the arithmetic and the drawing).
   Every engineer may try: the valves (S.ui.mft), the wells' places (S.ui.mfp) and a well's numbers (S.ui.mfn) are his own phone's until he asks and somebody approves (decides()).
   What is approved: S.mfv (kind mv, REPO.config.approveManifold). Where nobody has set a well's place yet, it is the one that came with the wells' data (SEED.mplace), and
   SEED.mask says where two sheets did not agree on it. SEED.mman = every manifold: {id, a: its area, n, h: its headers, to: where it goes, d: 1 = it has a drawing}.
   A well may have more than one line, and works on one of them only: its place is the one it works on, the others are written beside it (mv|w~<well>: v.o, or SEED.mopt before anybody
   sets them). The calculation takes the place alone; the other manifolds show the well in grey and say where it works.
   The drawings: SEED.mfd, and SEED.mfx for the ones a version before 0.6.65 cannot show (it reads the same data and must not meet them).
   A technician sees the drawing and the valves, and no number of a well. Nothing about a field is in this file. */
(function (root) {
  'use strict';
  const X = () => root.APPX, SD = () => root.SEED, $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ltr = s => `<bdi dir="ltr">${esc(s)}</bdi>`;
  const num = (x, dp) => x == null ? '' : Number(x).toLocaleString('en', { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 });
  const can = () => X().canPlan();        // may try, and ask
  const decides = () => X().isAdmin();    // may approve. Another position joins here, in PERM and in the server's table (kind mv)
  const VST = { OP: 'مفتوح', CL: 'مقفول' }, WATER = t => t === 'WIW' || t === 'WSW' || t === 'WTU', NM = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');

  // ---------------- the manifolds and the wells' places ----------------
  const draws = () => (SD().mfd || []).concat(SD().mfx || []);
  const drawn = id => draws().find(m => m.id === id) || null;
  const list = () => SD().mman || draws().map(m => ({ id: m.id, a: m.a, n: m.n, h: ['A', 'B'], d: 1 }));
  const of = id => list().find(q => q.id === id) || null;
  const sn = q => q.n.replace(/\s*manifold$/i, '');
  /* a place that names a header its manifold does not have (the wells' data had it wrong and it was taken off, but somebody had put a well on it, or is trying to, or asked for it): the well stays on that manifold, its header not
     known. So it is still counted, on the lines the manifold really has. Read this way everywhere; what is saved is not touched */
  const real = p => { const q = p && of(p[0]); return q && !q.d && p[1] && !q.h.includes(p[1]) ? [p[0], ''] : p; };
  // a well the drawing came with before it was added to the app: the app's well of the same name, once there is one
  const extra = () => { const o = {}; for (const m of draws()) for (const x of m.wells) if (x.n && !X().WBY[x.w]) { const w = X().WELLS.find(y => NM(y.n) === NM(x.n)); o[x.w] = { id: w ? w.id : x.w, n: w ? w.n : x.n, x }; } return o; };
  const seedOf = id => { const E = extra(); for (const m of draws()) for (const x of m.wells) if (x.w === id || (E[x.w] && E[x.w].id === id)) return x; return null; };
  const nameOf = id => { const w = X().WBY[id]; if (w) return w.n; const x = seedOf(id); return (x && x.n) || id; };
  function approved() {
    const E = extra(), P = {}, B = SD().mplace || {}, V = X().S.mfv || {}, W = X().WBY;
    if (!SD().mplace) for (const m of draws()) for (const x of m.wells) P[x.w] = [m.id, String(x.in)];
    for (const k in B) P[E[k] ? E[k].id : k] = B[k];
    for (const k in V) if (k.startsWith('w~') && V[k] && V[k].v && of(V[k].v.m)) P[k.slice(2)] = [V[k].v.m, V[k].v.h || '']; else if (k.startsWith('w~') && V[k] && V[k].v && !V[k].v.m) delete P[k.slice(2)];
    for (const k in P) if (W[k] && WATER(W[k].t)) delete P[k]; else P[k] = real(P[k]);
    return P;
  }
  const same = (a, b) => (a ? a[0] : '') === (b ? b[0] : '') && (a ? a[1] : '') === (b ? b[1] : '');
  // the places he is trying: only the ones that still differ from the approved ones
  /* what the page works with: his own trial (S.ui), or, while he looks at somebody's request («شوف الأرقام», V.rq = its id), that request alone on what is approved. His trial is not touched, and it is there again when he presses «ارجع»
     or leaves the page. Nothing is changed while a request is on the screen */
  let LOOK = null;   // built once for each time the page is drawn
  const looking = () => { const V = X().V, q = V.v === 'mfd' && V.rq ? (X().S.mfq || {})[V.rq] : null; return q && q.st === 'p' && can() ? q : null; };
  function onTrial() {
    const q = looking(); if (!q) return X().S.ui; if (LOOK && LOOK.q === q) return LOOK.t;
    const ap = approved(), m = drawn(q.m), t = { mft: m ? { [q.m]: Object.assign({}, now(m).v, q.ch) } : {}, mfp: {}, mfo: {}, mfn: {}, mfs: {} }; for (const x of q.pl || []) { const p = x.m ? [x.m, x.h] : null; putPlace(x.w, p, ap, t); if (x.o && p) putLines(x.w, [p].concat(x.o), ap, t); }
    LOOK = { q, t }; return t;
  }
  function tried(ap) { const T = onTrial().mfp || {}, o = {}; for (const w in T) { const t = T[w][0] ? real(T[w]) : null; if (!same(t, ap[w])) o[w] = t; } return o; }
  function places(ap, T) { const o = Object.assign({}, ap); for (const w in T) if (T[w]) o[w] = T[w]; else delete o[w]; return o; }
  const noInlet = p => { const m = p && drawn(p[0]); return !!m && !m.inlets[p[1]]; };   // on a drawn manifold, and nobody has said on which inlet
  const placeTxt = p => { const q = p && of(p[0]); return !q ? 'مش على مانيفولد' : sn(q) + (q.d ? (noInlet(p) ? ' · المدخل مش محدد' : ` · Inlet ${p[1]}`) : p[1] ? ` · Header ${p[1]}` : ''); };
  // where a well is now, down to the header of the drawing it ends on
  function whereTxt(id, p) { const m = drawn(homeOf(p)); if (!m) return placeTxt(p); if (pooled(m, p)) return `${placeTxt(p)} → ${sn(of(m.id))}`; const Z = state(m.id), x = feeds(m, Z.P).find(y => y.w === id), h = x && root.MF.hdrOf(m, Z.st, x.in); return placeTxt(p) + (p[0] !== m.id && x ? ` → ${sn(of(m.id))} · Inlet ${x.in}` : '') + (h ? ` · Header ${h}` : ''); }
  const brings = (m, id) => !!m && (m.lines || []).some(l => l.m === id);   // does a line of the drawing bring this other manifold?
  // ---- a well's lines. A place whose header or inlet nobody knew gives way to the same manifold's place that says it
  const key = p => p[0] + '|' + (p[1] || '');
  const tidy = L => { const o = new Map(); for (const x of L) if (x && x[0] && of(x[0])) { const p = real(x); o.set(key(p), [p[0], p[1] || '']); } const A = [...o.values()]; return A.filter(p => p[1] !== '' || !A.some(q => q[0] === p[0] && q[1] !== '')); };
  // the approved lines of a well, the one it works on (ap) first
  function lines(id, ap) {
    const rec = (X().S.mfv || {})['w~' + id], E = extra(), k = Object.keys(E).find(y => E[y].id === id) || id, on = ap[id], seed = [(SD().mplace || {})[k]].concat((SD().mopt || {})[k] || []);
    return on ? tidy([on].concat(rec && rec.v ? rec.v.o || seed : seed)) : rec && rec.v ? tidy(rec.v.o || []) : tidy(seed);
  }
  // the lines as he is trying them: the ones he added or took away (S.ui.mfo), and the place he moved the well to. The old place stays one of the well's lines
  // (mfob: the lines as they were approved when he tried; what he added and took away is laid on what is approved now, as with the valves)
  const hasLine = (L, q) => L.some(y => key(y) === key(q)), onNow = (t0, b0, L) => { const t = t0.map(real), b = b0 && b0.map(real); return b ? L.filter(q => hasLine(t, q) || !hasLine(b, q)).concat(t.filter(q => !hasLine(b, q) && !hasLine(L, q))) : t; };
  const linesNow = (id, ap, p) => { const U = onTrial(), t = (U.mfo || {})[id], L = t ? onNow(t, (U.mfob || {})[id], lines(id, ap)) : lines(id, ap); return p ? tidy([p].concat(L)) : p === undefined ? tidy(L) : []; };
  const linesNow0 = (id, ap, p) => p ? tidy([p].concat(lines(id, ap))) : [];   // the same with nothing tried: what an approval leaves
  const others = (L, p) => L.filter(q => !p || key(q) !== key(p));
  // what a change does, in words: from, to, the lines it adds and the ones it takes away (moving a well to a new place adds that place by itself, and is not said twice)
  function chg(id, ap, p0, o) {
    const p = real(p0), was = lines(id, ap), is = p ? tidy([p].concat(o)) : [], has = (L, q) => L.some(y => key(y) === key(q)), gone = p ? was.filter(q => !has(is, q) && !(q[1] === '' && is.some(y => y[0] === q[0]))) : [];
    return { w: id, n: nameOf(id), m: p ? p[0] : '', h: p ? p[1] : '', o: others(is, p), a: placeTxt(ap[id]), b: placeTxt(p), add: is.filter(q => !has(was, q) && !(p && key(q) === key(p))).map(placeTxt), rm: gone.map(placeTxt) };
  }
  const pooled = (m, p) => !!m && !!p && (m.pool || []).includes(p[0]) && !(m.lines || []).some(l => l.m === p[0] && l.h === p[1]);   // it may come on any of that manifold's lines
  const touches = (id, p) => !!p && (p[0] === id || brings(drawn(id), p[0]));
  const homeOf = p => { if (!p) return ''; const m = draws().find(d => d.id === p[0] || brings(d, p[0])); return m ? m.id : ''; };   // the drawing where a move to that place is seen

  // ---------------- the valves, and the numbers of the calculation ----------------
  const now = m => { const x = X().S.mfv && X().S.mfv[m.id]; return { v: root.MF.full(m, x && x.v), t: x ? x.t : 0, byn: x ? x.byn : '' }; };
  const pending = id => Object.values(X().S.mfq || {}).filter(q => q.m === id && q.st === 'p').sort((a, b) => a.t - b.t);
  /* a trial of the valves is kept whole (mft) beside the valves as they were approved when it was made (mfb): what he changed is the difference of the two, and only that is laid on what is
     approved now. So a valve that somebody else approved meanwhile stays as it is now. (a trial of 0.6.70 and before has no mfb: it is taken against what is approved now, as it was then) */
  const tried1 = (m, U) => { const t = (U.mft || {})[m.id]; return t ? root.MF.diff(m, root.MF.full(m, (U.mfb || {})[m.id] || now(m).v), root.MF.full(m, t)) : {}; };
  const trying = m => root.MF.full(m, Object.assign({}, now(m).v, tried1(m, onTrial())));
  const setSt = (m, st) => { const U = X().S.ui; (U.mft = U.mft || {})[m.id] = st; (U.mfb = U.mfb || {})[m.id] = now(m).v; };
  const nums = (id, real) => Object.assign({}, ((X().S.mfv || {})['k~' + id] || {}).v, real ? null : (onTrial().mfs || {})[id]);   // (real: without the ones he is trying)
  // a well's oil, water and gas as an average of the day: its newest test (from the reports, or the one that came with the drawing), or the numbers he is trying
  const rate = id => rateOf(id, (onTrial().mfn || {})[id] || {});
  const turn = id => { const A = X(), r = A.L.rotOn(A.rotNow(), A.curDay()); return !r ? '' : r.open.includes(id) ? 'open' : r.shut.includes(id) ? 'shut' : ''; };
  function rateOf(id, my) {
    const A = X(), S = A.S, w = A.WBY[id], x = seedOf(id), off = why => ({ on: false, why, oil: 0, water: 0, gas: 0, t: null, my });
    if (!w && !(x && x.n)) return off('مش في البرنامج');
    const a = S.tests && S.tests[id], b = x && x.t, t0 = a && (!b || (a.d || '') >= (b.d || '')) ? a : b, t = t0 && t0.tf == null && a && b && b.tf != null ? Object.assign({}, t0, { tf: b.tf }) : t0;
    const bad = why => Object.assign(off(why), { t });
    if (w && WATER(w.t)) return bad('مش بير زيت');
    if (my.hr === 0) return bad('ساعاته 0');
    const tn = w && w.int ? turn(id) : '';   // a well that turns over by itself: its group's day, half of it (as the email and Avocet)
    if (!(my.hr > 0)) { if (tn === 'shut') return bad('دوره مقفول النهارده'); if (!tn && w && w.hid) return bad('مقفول (مخفي عن الفنيين)'); if (!tn && w && A.L.openEvent(S.dt, id)) return bad('واقف دلوقتي'); }
    if (my.q == null && (!t || !((t.bfpd || 0) > 0 || (t.bopd || 0) > 0 || (t.gas || 0) > 0))) return bad(t ? 'آخر تست صفر' : 'مفيش تست');
    const T = t || {}, tank = !!(x && x.tank && my.q == null), q = tank ? 0 : my.q != null ? my.q : T.bfpd || T.bopd || 0, hr = my.hr > 0 ? my.hr : tn ? root.AVL.ROT_H : 24, k = hr / 24;
    const oil = tank ? 0 : my.q == null && my.wc == null && T.src !== 'xl' && T.bopd != null ? T.bopd : q * (1 - (my.wc != null ? my.wc : T.wc || 0) / 100);
    return { on: true, oil: oil * k, water: Math.max(0, q - oil) * k, gas: (my.gas != null ? my.gas : T.gas || 0) * k, hr, tf: my.tf != null ? my.tf : T.tf != null ? T.tf : null, t, my, tank, un: !w };
  }   // tank: its liquid goes to a tank and only its gas is on the line (the drawing's data says so)
  // what comes into the drawing (a well it came with has its id in the app now), and the numbers in a state of the valves and the places
  const feeds = (m, P) => { const E = extra(); return root.MF.feeds(Object.assign({}, m, { wells: m.wells.map(x => E[x.w] ? Object.assign({}, x, { w: E[x.w].id }) : x) }), P); };
  const calc = (m, st, P, real) => root.MF.flow(m, st, feeds(m, P), real ? id => rateOf(id, {}) : rate, nums(m.id, real));

  /* the most each outgoing line carries (m.sinks: the rows of the table), and how full it is. The admin's, for everybody, in the numbers of the calculation (mv|k~<manifold>): mx:off = 1: nothing of it is shown; mx:by = 'p': from the
     size and the pressures together, otherwise from the size alone; mx:d:<line>: a size other than the drawing's; mx:q:<line>, mx:g:<line>: a maximum he wrote. The arithmetic is MF.most's */
  // the two pressures of a line, of the newest day that has both; where no day has: { miss: [the ones the newest day lacks] }
  function ends(s) {
    const D = X().S.days || {}, L = X().L, n = v => { const x = v == null || v === '' ? null : L.toNum(L.normNum(String(v))); return x == null ? null : x; }, a = d => s.at ? n((((D[d].p || {})[s.at[0]] || {}).h || {})[s.at[1]]) : null, b = d => s.end ? n(((D[d].cv || {})[s.end] || {}).v) : null;
    const days = Object.keys(D).sort().reverse(), d = days.find(x => a(x) != null && b(x) != null); if (d) return { d, p1: a(d), p2: b(d), miss: [] };
    const e = days.find(x => a(x) != null || b(x) != null); return { miss: [!(e && a(e) != null) && 'ضغط أول الخط', !(e && b(e) != null) && 'ضغط آخر الخط'].filter(Boolean) };
  }
  const mxBy = N => N['mx:by'] === 'p' ? 'p' : 'd';
  function filled(m, N) {
    return (C, k) => { const s = m.sinks.find(y => y.k === k); if (N['mx:off'] || !C.sinks[k].n) return null; const g = x => N[`mx:${x}:${k}`], d = g('d'), P = mxBy(N) === 'p' ? ends(s) : {}; return root.MF.fill(C.sinks[k], root.MF.most({ d: d == null ? s.d : d, id: d == null || d === s.d ? s.id : null, km: s.km, p1: P.p1, p2: P.p2, q: g('q'), gas: g('g') }, mxBy(N))); };
  }
  const pct = p => num(p, p < 10 ? 1 : 0) + '%', mxOf = z => `${Number(z.of).toLocaleString('en', { maximumFractionDigits: z.u === 'BFPD' ? 0 : 2 })} ${z.u}`;

  // everything one page needs: what is approved, what he tries, and what of it belongs to this manifold
  function state(id) {
    const m = drawn(id), ap = approved(), T = tried(ap), P = places(ap, T), av = m ? now(m) : null, st = m ? (can() ? trying(m) : av.v) : null, ch = m ? root.MF.diff(m, av.v, st) : {};
    const O = onTrial().mfo || {}, ws = [...new Set(Object.keys(T).concat(Object.keys(O)))], pl = [];
    for (const w of ws) {
      const p = w in T ? T[w] : ap[w] || null, L = linesNow(w, ap, p), x = chg(w, ap, p, others(L, p)); if (!(w in T) && !x.add.length && !x.rm.length) continue;
      if (touches(id, ap[w]) || touches(id, p) || (!p && !ap[w] && L.concat(lines(w, ap)).some(q => touches(id, q)))) pl.push(x);
    }
    const away = pl.filter(x => { const h = homeOf([x.m, x.h]); return h && h !== id; });
    return { m, ap, T, P, av, st, ch, pl: pl.filter(x => !away.includes(x)), away, mine: Object.keys(onTrial().mfn || {}).filter(w => touches(id, P[w])) };
  }

  // ---------------- small pieces ----------------
  const chTxt = ch => Object.keys(ch).map(id => `<bdi dir="ltr" class="vch">${esc(id)} ${ch[id] === 'OP' ? '<b class="op">OP</b>' : '<b class="cl">CL</b>'}</bdi>`).join('، ');
  const mvTxt = x => `<span class="mpmv"><b>${ltr(x.n)}</b><small>${[x.a !== x.b ? `من ${ltr(x.a)}<br>لـ ${ltr(x.b)}` : '', (x.add || []).length ? `أوبشن جديد: ${x.add.map(ltr).join('، ')}` : '', (x.rm || []).length ? `اتشال من خطوطه: ${x.rm.map(ltr).join('، ')}` : ''].filter(Boolean).join('<br>')}</small></span>`, plTxt = pl => pl.map(mvTxt).join('');
  const maskOf = id => { const V = X().S.mfv || {}; return !V['w~' + id] && (SD().mask || {})[id] || ''; };
  const cnt = n => n === 1 ? 'بير واحد' : n === 2 ? 'بيرين' : n < 11 ? n + ' آبار' : n + ' بير';
  // stopped wells of a header or an inlet, folded in one line (k: its name, so it stays as he left it), all but the ones he is moving
  const offWord = n => `${cnt(n)} ${n === 2 ? 'واقفين' : n < 11 ? 'واقفة' : 'واقف'}`;
  function folded(ws, Z, k, row) {
    const all = sorted(ws), off = all.filter(w => !rate(w).on && !(w in Z.T)), few = off.length < 2; return all.filter(w => few || !off.includes(w)).map(row).join('') + (few ? '' : `<details class="acc mpoff" data-acc="${esc(k)}"${(X().S.ui.acc || {})[k] ? ' open' : ''}><summary>${offWord(off.length)}</summary>${off.map(row).join('')}</details>`);
  }
  const onWord = (on, n) => !n ? 'مفيش آبار' : !on ? `مفيش شغال من ${n}` : on === 1 ? `1 شغال من ${n}` : `${on} شغالين من ${n}`;
  const day2 = t => t && t.d ? t.d.slice(8, 10) + '/' + t.d.slice(5, 7) : '';
  const tagT = () => ` <span class="tag job">${looking() ? 'طلب' : 'تجربة'}</span>`;
  function wellRow(id, sub, T) {
    const f = rate(id), mk = maskOf(id), my = Object.keys(f.my).length, ap = approved(), p = id in (T || {}) ? T[id] : ap[id] || undefined, ot = others(linesNow(id, ap, p), p);
    return `<button class="mprow${f.on ? '' : ' off'}" data-act="mpcard" data-w="${esc(id)}"><span class="nm">${ltr(nameOf(id))}${id in (T || {}) ? tagT() : ''}${my ? ' <span class="tag job">أرقام تجربة</span>' : ''}<small>${sub || ''}${sub && !f.on ? ' · ' : ''}${f.on ? '' : esc(f.why)}</small>${ot.length ? `<small>أوبشن تاني: ${ot.map(q => ltr(placeTxt(q))).join('، ')}</small>` : ''}${f.tank ? '<small class="mk2">السايل على التانك، والجاز بس على الخط</small>' : ''}${mk ? `<small class="mk2">${ltr(mk)}</small>` : ''}</span>`
      + `<span class="qv">${f.on ? `<b>${num(f.oil)}</b> <small>BOPD</small><small>${num(f.oil + f.water)} BFPD · ${num(f.water / (f.oil + f.water || 1) * 100)}%${f.hr < 24 ? ` · ${num(f.hr)} h` : ''}${f.t ? ' · ' + day2(f.t) : ''}</small>` : ''}</span></button>`;
  }
  // the wells that have a line here and work somewhere else: [well, its line here, where it works]
  function idle(Z, test) { const A = X(), o = []; for (const w of new Set(Object.keys(Z.P).concat(Object.keys(SD().mopt || {}).map(k => k), Object.keys(onTrial().mfo || {})))) { const y = A.WBY[w]; if (y ? WATER(y.t) : !seedOf(w)) continue; const p = Z.P[w] || null; for (const q of others(linesNow(w, Z.ap, w in Z.T ? p : p || undefined), p)) if (test(q)) o.push([w, q, p]); } return o; }
  const short = p => { const q = p && of(p[0]); return !q ? '' : sn(q).replace(/ (MFD|M\.F)$/i, '').replace(/ (Oil|Gas)$/i, (x, y) => list().filter(z => sn(z).split(' ')[0] === sn(q).split(' ')[0]).length > 1 ? ' ' + y : '') + (p[1] && !q.d && q.h.filter(Boolean).length > 1 ? ' ' + p[1] : ''); };
  const idleRow = ([w, , p], T) => `<button class="mprow off" data-act="mpcard" data-w="${esc(w)}"><span class="nm">${ltr(nameOf(w))}${w in (T || {}) ? tagT() : ''}<small>${p ? `شغال على ${ltr(placeTxt(p))}` : 'مش شغال على أي خط'}</small></span><span class="qv"><small>أوبشن</small></span></button>`;
  const sorted = (ws, W) => ws.sort((a, b) => (rate(b).on ? 1 : 0) - (rate(a).on ? 1 : 0) || String(nameOf(a)).localeCompare(nameOf(b), 'en', { numeric: true }));

  // ---------------- the drawing's page ----------------
  let TAP = null;   // the valve tapped last (two taps on it change it)
  // the zoom: 33-15's is the old one (S.ui.mfz); any other drawing keeps its own, and a wider one starts bigger on a phone
  const zkey = () => X().V.m === ((SD().mfd || [])[0] || {}).id ? 'mfz' : 'mfz~' + X().V.m;
  const zoom = () => { const m = drawn(X().V.m); return X().S.ui[zkey()] || (root.innerWidth < 700 ? Math.round(24 * (m ? m.draw.W / 13.333 : 1)) / 10 : 1); }, setZoom = z => { X().S.ui[zkey()] = z; X().save(); };
  function redraw() { const w = $('#mfw'), x = w ? w.scrollLeft : 0, y = w ? w.scrollTop : 0, sy = root.scrollY; X().render(); const w2 = $('#mfw'); if (w2) { w2.scrollLeft = x; w2.scrollTop = y; } root.scrollTo(0, sy); }
  const GREY = '#6b7280', ORANGE = '#c2410c', goes = (m, p) => !p ? '' : p[0] === m.id ? `→ Inlet ${p[1] || '?'}` : '→ ' + short(p);   // where a well that left its line works now
  const chunk = (L, n) => { const o = []; for (let i = 0; i < L.length; i += n) o.push(L.slice(i, i + n)); return o; };
  // the place a finger finds a grey name: around its texts ([x, y, the words, their size, l / c / r]), and no smaller than a finger needs
  function hit(ws, i, T) {
    const b = { w: ws.join('|'), i: String(i), x: 99, y: 99, x2: -99, y2: -99 }; for (const [x, y, s, sz, al] of T) { const w = s.length * sz / 72 * 0.58, x0 = al === 'c' ? x - w / 2 : al === 'r' ? x - w : x; b.x = Math.min(b.x, x0 - 0.06); b.x2 = Math.max(b.x2, x0 + w + 0.06); b.y = Math.min(b.y, y - 0.1); b.y2 = Math.max(b.y2, y + 0.1); }
    const g = (0.36 - (b.y2 - b.y)) / 2; if (g > 0) { b.y -= g; b.y2 += g; } return b;
  }
  /* what 33-15's kind has beside its lines, inlets and separators. Its wells' names are printed on it, so a well that moved keeps its name in its place, in grey with where it went under it, till that line is taken off
     the well; then the name goes too. In orange: what is only a trial. The names for everybody, the numbers for the engineers. -> { tags, hits, txt: the printed names that change (MF.svg) } */
  function tags(m, C, Z, eng, mx) {
    const D = m.draw.tags, out = [], hits = [], txt = {}, T = eng ? Z.T : {}, cut = n => { for (const s of m.strip || []) if (n.toUpperCase().startsWith(s)) return n.slice(s.length); return n; }, deg = t => t == null ? '' : ` · ${num(t)}°F`; if (!D) return { tags: out, hits, txt };
    const put = (p, s, c, sz, b) => p && out.push({ x: p[0], y: p[1], al: p[2] || 'l', s, c, sz, b }), OPT = idleOn(m, Z), E = extra(), off = w => w in T ? ORANGE : GREY, word = ([w, p]) => `${cut(nameOf(w))} ${goes(m, p)}`.trim();
    // the wells whose own line this is, when none of them works on it: [the well, where it is] or, when the line is not theirs any more, []. null: it is as printed
    const left = l => {
      const L = l.m ? [] : m.wells.filter(x => x.ln === l.id).map(x => E[x.w] ? E[x.w].id : x.w), here = p => p && p[0] === m.id && String(p[1]) === String(l.in); if (!L.length || L.some(w => here(Z.P[w]) || (X().WBY[w] && WATER(X().WBY[w].t)))) return null;
      const w = L.find(w => (w in Z.T && !Z.T[w]) || linesNow(w, Z.ap, w in Z.T ? Z.T[w] : Z.P[w]).some(here)); return w ? [w, Z.P[w]] : [];
    };
    const own = {};   // inlet -> the wells whose grey name is at their own line
    for (const l of m.lines || []) {
      const g = left(l), on = C.lines[l.id], ws = C.wells.filter(x => x.x.ln === l.id), at = D.ln[l.id];
      if (g) {
        const j = m.draw.prims.findIndex(q => q.t === 'txt' && NM(q.s) === NM(l.n)), p = m.draw.prims[j], c = g.length ? off(g[0]) : ''; if (p) txt[j] = { c }; if (!c) continue;
        const s = `${p ? '' : cut(nameOf(g[0])) + ' '}${goes(m, g[1]) || 'OFF'}`; put(at, s, c); (own[l.in] = own[l.in] || []).push(g[0]); if (at) hits.push(hit([g[0]], l.in, [[at[0], at[1], s, 9.5, at[2]]].concat(p ? [[p.x, p.y, p.s, p.sz, p.al]] : []))); continue;
      }
      if (eng) put(at, on ? `${on.n > 1 ? `(${on.n}) ` : ''}${num(on.oil)} BOPD${deg(on.T)}` : ws.some(x => x.go.k === 'shut') ? 'CLOSED' : 'OFF', on ? '' : GREY);
      const at2 = D.list && D.list[l.id]; if (!at2) continue;   // a manifold's line: the names of its running wells, and of the ones that left it
      const run = eng ? ws.filter(x => x.go.k === 'flow' || x.go.k === 'blocked').map(x => x.x.w) : [], gone = OPT.filter(x => x[2].ln === l.id), rows = [];
      for (const [t, c] of [[false, '#374151'], [true, ORANGE]]) for (const q of chunk(run.filter(w => w in T === t), 3)) rows.push([q.map(w => cut(nameOf(w))).join(' · '), c]); const n0 = rows.length;
      for (const c of [GREY, ORANGE]) for (const q of gone.filter(x => off(x[0]) === c).map(word)) { const r = rows[rows.length - 1]; if (rows.length > n0 && r[1] === c && r[0].length + q.length < 24) r[0] += ' · ' + q; else rows.push([q, c]); }
      if (gone.length && rows.length > 4) rows.splice(3, 99, [`+ ${gone.length} moved`, GREY]);   // no room for more than 4
      const y = at2[1] - (gone.length ? 0.16 * Math.max(0, rows.length - 2) : 0); rows.forEach((r, i) => put([at2[0], y + i * 0.16], r[0], r[1], 8.5, 0)); if (gone.length) hits.push(hit(gone.map(x => x[0]), l.in, rows.slice(Math.min(n0, 3)).map((r, i) => [at2[0], y + (Math.min(n0, 3) + i) * 0.16, r[0], 8.5, 'l'])));
    }
    // beside an inlet: the wells that came to it, and the grey ones that have no line of their own drawn. Upwards, a row for two
    for (const i in D.in || {}) {
      const nw = C.wells.filter(x => String(x.x.in) === i && (x.x.ln[0] === '+' || (m.lines.find(l => l.id === x.x.ln) || {}).in !== x.x.in)), op = OPT.filter(x => x[2].in === i && !x[2].ln && !(own[i] || []).includes(x[0])), rows = []; if (!nw.length && !op.length) continue;
      for (const [t, c] of [[false, ''], [true, ORANGE]]) for (const q of chunk(nw.filter(x => x.x.w in T === t), 2)) rows.push(['+ ' + q.map(x => cut(nameOf(x.x.w)) + (eng ? ': ' + num(x.f.oil) : '')).join(' · ') + (eng ? ' BOPD' : ''), c, 9.5, 1]); const n0 = rows.length;
      for (const c of [GREY, ORANGE]) for (const q of chunk(op.filter(x => off(x[0]) === c).map(word), 2)) rows.push([q.join(' · '), c, 8.5, 0]);
      const [x0, y] = D.in[i], up = r => y - (rows.length - 1 - r) * 0.15, k = eng ? Object.keys(D.s || {}).map(k => [D.s[k], C.sinks[k]]).find(([p, s]) => s && s.n && p[0] > x0 - 0.5 && p[0] < x0 + 2 && Math.abs(p[1] + 0.07 - up(0)) < 0.2 + (rows.length - 1) * 0.15) : null, x = k ? k[0][0] + 1.75 : x0;   // (a separator's numbers are in the way: after them)
      rows.forEach((r, j) => put([x, up(j)], ...r)); if (op.length) hits.push(hit(op.map(q => q[0]), i, rows.slice(n0).map((r, j) => [x, up(n0 + j), r[0], 8.5, 'l'])));
    }
    if (eng) for (const k in D.s || {}) { const s = C.sinks[k], p = D.s[k]; if (!s || !s.n) continue; put(p, `${num(s.q)} BFPD · ${num(s.oil)} BOPD`); put([p[0], p[1] + 0.14, p[2]], `${num(s.gas, 2)} MMSCFD${deg(s.T)}`); const z = mx(C, k); if (z) put((D.mx || {})[k] || [p[0], p[1] + 0.28, p[2]], `${pct(z.p)} of ${mxOf(z)}`); }
    return { tags: out, hits, txt };
  }
  const stopped = id => { const A = X(), w = A.WBY[id], tn = w && w.int ? turn(id) : ''; return tn ? tn === 'shut' : !!w && (!!w.hid || !!A.L.openEvent(A.S.dt, id)); };
  const fits = (m, C, i) => (m.lines || []).filter(l => String(l.in) === i).map(l => ({ l, all: (m.pool || []).includes(l.m), ws: C.wells.filter(x => x.x.ln === l.id).map(x => x.x.w) }));   // the lines of an inlet, each with its wells
  // the wells with a line on the drawing that work somewhere else: [well, where it works, {in: the inlet, ln: the line that brings it, or '', q: that line of the well}]
  function idleOn(m, Z) {
    const o = []; for (const [w, q, p] of idle(Z, q => touches(m.id, q) && !pooled(m, q))) for (const f of feeds(m, { [w]: q })) o.push([w, p, { in: String(f.in), ln: (m.lines || []).some(l => l.id === f.ln && l.m) ? f.ln : '', q }]);
    return o;
  }
  /* a drawing that has only the pipes, and its wells are written by the app (tags.io: {inlet: [x, y of the first line, 1 = downwards or -1 = upwards, how many lines fit, 1 = the wells in one line]}):
     running in bold, stopped in grey, moved in the trial in orange. The names for everybody; the numbers for the engineers. -> { tags, hits } */
  function ioTags(m, C, Z, eng, mx) {
    const D = m.draw.tags, out = [], hits = [], G = 0.158, DK = '#111111', GR = '#8a8f98', OR = ORANGE, BL = ''; let gr = [];   // gr: the rows of an inlet that have a grey name in them (a row's 6th)
    const put = (x, y, r, al) => { out.push({ x, y, s: r[0], c: r[1], sz: r[2], b: r[3], al: al || 'c' }); if (r[5]) gr.push([x, y, r[0], r[2], 'c']); }, OPT = idleOn(m, Z);
    for (const i in D.io) {
      const [x, y0, dir, max, flat] = D.io[i], I = C.inlets[i], L = fits(m, C, i), shut = Z.st[(m.own || {})[i]] === 'CL' && !I.to.length, T = eng ? Z.T : {};
      const name = w => { const f = rate(w); return [nameOf(w), w in T ? OR : stopped(w) ? GR : DK, 8.5, stopped(w) ? 0 : 1, f.on ? 1 : 0]; }, own = C.wells.filter(y => String(y.x.in) === i && !L.some(z => z.l.id === y.x.ln)).map(y => y.x.w);
      const opt = id => OPT.filter(q => q[2].in === i && q[2].ln === id).map(([w, p]) => [`${nameOf(w)} ${goes(m, p)}`.trim(), w in T ? OR : GR, 8.5, 0, 0, 1]);   // a line of a well that works somewhere else
      let rows = []; for (const z of L.filter(q => !q.all)) { rows.push([z.l.n.toUpperCase(), DK, 9.5, 1, 2]); const n = z.ws.map(name).concat(opt(z.l.id)); if (flat && n.length) rows.push([n.map(q => q[0]).join(' · '), n.some(q => q[1] === OR) ? OR : n.some(q => q[3]) ? DK : GR, 8.5, 1, 2, n.some(q => q[5])]); else rows.push(...n); }
      rows.push(...own.map(name), ...opt(''), ...((m.inn || {})[i] || []).map(([s, b]) => [s, b ? DK : GR, b ? 9.5 : 8.5, b, 2])); for (const z of L.filter(q => q.all)) rows.push([z.l.n.toUpperCase(), DK, 8.5, 1, 2]);
      const many = rows.length - max; if (many > 0) { let n = many + 1, cut = 0; const had = rows.filter(q => q[5]).length; for (let j = rows.length - 1; j >= 0 && cut < n; j--) if (rows[j][3] === 0 && rows[j][1] !== OR) { rows.splice(j, 1); cut++; } if (cut < n) { rows = rows.slice(0, max - 1); } rows.push([`+ ${n}`, GR, 8.5, 1, 0, rows.filter(q => q[5]).length < had]); }
      const nm = shut ? [['INLET CLOSED', GR, 8.5, 1]] : !eng ? [] : !I.to.length && I.n ? [['NO OUTLET', '#c62828', 8.5, 1]] : flat ? [[`${num(I.oil)} BOPD · ${num(I.gas, 2)} MMSCFD`, BL, 8.5, 1]] : [[`${num(I.oil)} BOPD`, BL, 8.5, 1], [`${num(I.gas, 2)} MMSCFD`, BL, 8.5, 1]];
      let y = y0; const go = (l, d) => l.forEach(q => { put(x, y, q); y += G * d; });
      if (flat) { go(rows, dir); go(nm, dir); } else if (dir < 0) { go(nm.slice().reverse(), -1); if (nm.length) y -= G * 0.15; go(rows.slice().reverse(), -1); } else { go(nm, 1); if (nm.length) y += G * 0.15; go(rows, 1); }
      if (gr.length) hits.push(hit(OPT.filter(q => q[2].in === i).map(q => q[0]), i, gr)); gr = [];
    }
    if (eng) for (const k in D.s) { const s = C.sinks[k], [x, y, al] = D.s[k]; if (!s.n) { put(x, y, ['NO FLOW', GR, 9, 1], al); continue; } put(x, y, [`${num(s.oil)} BOPD · ${num(s.q)} BFPD`, BL, 9, 1], al); put(x, y + 0.16, [`${num(s.gas, 2)} MMSCFD`, BL, 9, 1], al); const z = mx(C, k); if (z) put(x, y + 0.32, [`${pct(z.p)} of ${mxOf(z)}`, BL, 9, 1], al); }
    return { tags: out, hits };
  }
  // what is in the table under the drawing, row by row: k = a sink's (s: which), 'blocked', 'tot' or 'away'; b = the same row as it is approved (B), for «كان». The page and the picture (mffull.js) both write it from here
  function tableRows(m, C, B) {
    const was = k => B ? B.sinks[k] : null, sink = (s, k) => ({ k, s: s.k, n: s.n, a: C.sinks[s.k], b: was(s.k) }), out = [], tot = { q: 0, oil: 0, water: 0, gas: 0, T: null }; for (const s of m.sinks) if (!s.away) for (const f of ['q', 'oil', 'water', 'gas']) tot[f] += C.sinks[s.k][f];   // away: it leaves to another place, not on the manifold's own lines
    for (const s of m.sinks) if (!s.away && (!m.split || C.sinks[s.k].n || (B && B.sinks[s.k].n) || m.split.h.some(y => y.s === s.k))) out.push(sink(s, 'sink'));
    if (C.blocked.n || (B && B.blocked.n)) out.push({ k: 'blocked', n: '', a: C.blocked, b: B ? B.blocked : null });
    out.push({ k: 'tot', n: '', a: tot, b: null }); for (const s of m.sinks) if (s.away) out.push(sink(s, 'away'));
    return out;
  }
  const noWay = C => [...new Set(C.wells.filter(x => x.go.k === 'blocked').map(x => x.x.w))];   // the wells the valves leave with no way out
  const differ = (a, b, dp) => a != null && b != null && Math.abs(a - b) > (dp ? 0.005 : 0.5);
  function sepTable(m, C, B, F) {
    const was = (a, b, dp) => differ(a, b, dp) ? `<small>كان ${num(b, dp)}</small>` : '', wc = x => x.q ? num(x.water / x.q * 100, 1) + '%' : '';
    const row = (nm, a, b, cls) => `<tr class="${cls || ''}"><th>${nm}</th><td>${num(a.q)}${b ? was(a.q, b.q) : ''}</td><td>${num(a.oil)}${b ? was(a.oil, b.oil) : ''}</td><td>${num(a.water)}${a.q ? `<small>${wc(a)}</small>` : ''}${b ? was(a.water, b.water) : ''}</td><td>${num(a.gas, 2)}${b ? was(a.gas, b.gas, 2) : ''}</td>${m.heat ? `<td>${a.T == null ? '' : num(a.T)}${b ? was(a.T, b.T) : ''}</td>` : ''}</tr>`;
    const NM = { blocked: 'مالهاش مخرج', tot: 'المجموع' }, CLS = { blocked: 'bad', tot: 'tot' };
    let h = `<div class="mft"><table><thead><tr><th></th><th>BFPD</th><th>BOPD</th><th>BWPD</th><th>MMSCFD</th>${m.heat ? `<th>${ltr('°F')}</th>` : ''}</tr></thead><tbody>${tableRows(m, C, B).map(r => { const z = r.s && F.mx(C, r.s), y = z && B && F.mxB(B, r.s); return row((NM[r.k] || ltr(r.n)) + (z ? `<small>${ltr(pct(z.p))} من ${ltr(mxOf(z))}${y && pct(y.p) !== pct(z.p) ? `<br>كان ${ltr(pct(y.p))}` : ''}</small>` : ''), r.a, r.b, CLS[r.k]); }).join('')}</tbody></table></div>` + (m.note ? `<p class="mute" style="margin:8px 14px 12px">${esc(m.note)}</p>` : '');
    if (C.blocked.n) { const l = noWay(C); h += `<div class="banner bad">${l.length === 1 ? 'بير مالوش' : cnt(l.length) + ' مالهمش'} مخرج بالبلوف دي: ${l.map(w => ltr(nameOf(w))).join('، ')}</div>`; }
    return h;
  }
  // the admin's box under the table: what is written here reaches everybody who sees the numbers
  function mxBox(m) {
    if (!decides() || looking()) return ''; const N = nums(m.id), by = mxBy(N), two = (k, v, L) => `<div class="tg2">${L.map(([x, t]) => `<button type="button" class="${v === x ? 'on' : ''}" aria-pressed="${v === x}" data-act="mfmx" data-k="${k}" data-v="${x}">${t}</button>`).join('')}</div>`;
    const inp = (k, s, ph, t) => { const q = `mx:${k}:${s.k}`; return `<input inputmode="decimal" data-mpn="${esc(q)}" value="${N[q] == null ? '' : esc(N[q])}" placeholder="${ph == null ? '' : esc(ph)}" aria-label="${esc(t + ' ' + s.n)}">`; };
    const note = s => { if (by !== 'p') return ''; const P = ends(s); return `<small${P.miss.length ? ' class="mk2"' : ''}>${P.miss.length ? 'ناقص ' + (P.miss.length > 1 ? 'ضغط أول الخط وآخره' : P.miss[0]) : `${ltr(`${num(P.p1)} → ${num(P.p2)} psi`)} يوم ${ltr(day2(P))}`}</small>`; };
    return `<details class="acc sec" data-acc="mfmx"${(X().S.ui.acc || {}).mfmx ? ' open' : ''}><summary>أقصى كمية للخطوط</summary><div class="mxb"><p class="lab">النسبة على الرسمة والجدول</p>${two('off', N['mx:off'] ? '1' : '', [['', 'ظاهرة'], ['1', 'مخفية']])}<p class="lab">تتحسب من</p>${two('by', by, [['d', 'المقاس بس'], ['p', 'المقاس والضغط']])}`
      + `<p class="mute">${root.MF.MOST[by] ? '' : 'الحساب ده لسه مستني طريقة الشيت، فالنسبة بتطلع للخط اللي تكتب رقمه بس. '}الرقم اللي تكتبه بإيدك بيمشي بدل المحسوب، وبيوصل للمهندسين كلهم.</p></div>`
      + `<div class="mxt"><span></span><span>المقاس<small>بوصة</small></span><span>أقصى سايل<small>BFPD</small></span><span>أقصى جاز<small>MMSCFD</small></span>${m.sinks.map(s => `<span class="n">${ltr(s.n)}${note(s)}</span>${inp('d', s, s.d, 'مقاس')}${inp('q', s, null, 'أقصى سايل')}${inp('g', s, null, 'أقصى جاز')}`).join('')}</div></details>`;
  }
  const outs = (m, to) => to.map(k => ltr((m.sinks.find(s => s.k === k) || { n: k }).n)).join(' + ');
  // the headers an inlet can be put on
  const inHdrs = (m, i) => m.way ? Object.keys(m.way[i] || {}) : m.split && m.split.in.includes(+i) ? root.MF.headers(m) : [];
  // an inlet moved to one header. alone / both: the valves that do it (null = no such state) while the column's other running inlets (mates) stay, or go with it
  function moveIn(m, st, C, i, h) {
    if (!m.way) return { mates: [], alone: root.MF.onHeader(m, st, +i, h), both: null };
    const c = m.col.find(x => x.in.includes(String(i))).in.filter(j => j !== String(i)), mates = c.filter(j => C.inlets[j].q > 0 || C.inlets[j].gas > 0), idle = c.filter(j => !mates.includes(j));
    return { mates, alone: root.MF.onHeader(m, st, i, h, [], idle), both: mates.length ? root.MF.onHeader(m, st, i, h, mates, idle) : null };
  }
  const inName = (m, C, i) => { const l = fits(m, C, String(i)).map(z => z.l.n); return m.way && l.length ? ' · ' + l.join(' + ') : ''; };
  function wellsTab(m, C, Z) {
    let h = '', empty = []; const OPT = idleOn(m, Z);
    for (const i of Object.keys(C.inlets)) {
      const x = C.inlets[i], HS = inHdrs(m, i), IW = OPT.filter(q => q[2].in === i), F = fits(m, C, i), P = F.filter(z => z.all), one = F.length - P.length === 1, W = x.w.filter(w => !P.some(z => z.ws.includes(w))); if (!x.w.length && !IW.length) { if (HS.length) empty.push(i); continue; }
      h += `<section class="sec${HS.length > 2 ? ' mpin4' : ''}"><h3><span>مدخل ${ltr(i + inName(m, C, i))} <small>${x.h ? `Header ${esc(x.h)}` : m.way ? 'مقفول' : 'مقفول من الهيدرين'}${x.to.length ? ` ← ${outs(m, x.to)}` : ''}</small></span>${HS.length ? `<span class="tg2" role="group" aria-label="هيدر مدخل ${i}">${HS.map(y => { const on = x.h.split('+').includes(y); return `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" data-act="mpin" data-i="${i}" data-h="${y}">${y}</button>`; }).join('')}</span>` : ''}</h3>`;
      const row = w => { const y = C.wells.find(z => z.x.w === w && String(z.x.in) === i), l = (m.lines || []).find(z => z.id === y.x.ln); return wellRow(w, y.go.k === 'shut' ? `بلف الخط مقفول: ${ltr(y.go.why.join(' · '))}` : l && l.m && !(m.way && one) ? `على خط ${ltr(l.n)}` : '', Z.T); };
      // where there are many inlets the stopped wells are folded, all but the ones he is moving
      h += m.way ? folded(W, Z, 'mpi' + i, row) : sorted(W).map(row).join('');
      h += IW.map(q => idleRow([q[0], null, q[1]], Z.T)).join('');
      // a line that carries its share of a whole manifold: one row for the line, and the manifold's page has the wells
      h += P.map(({ l, ws }) => { const y = C.lines[l.id], n = ws.filter(w => rate(w).on).length; return `<button class="mprow" data-act="mfopen" data-m="${esc(l.m)}"><span class="nm">${ltr(l.n)}<small>${y ? `نصيبه من ${cnt(n)} شغالين على ${ltr(sn(of(l.m)))}` : 'مفيش عليه بير شغال'}</small></span><span class="qv">${y ? `<b>${num(y.oil)}</b> <small>BOPD</small><small>${num(y.q)} BFPD · ${num(y.gas, 2)} MMSCFD</small>` : ''}</span></button>`; }).join('') + '</section>';
    }
    const lost = Object.keys(Z.P).filter(w => Z.P[w][0] === m.id && noInlet(Z.P[w])); if (lost.length) h = `<section class="sec"><h3><span>المدخل مش محدد <small>دوس على البير واختار الهيدر والمدخل. لحد ما يتحدد مش محسوب على أي خط.</small></span></h3>${sorted(lost).map(w => wellRow(w, '', Z.T)).join('')}</section>` + h;
    const loose = idle(Z, q => q[0] === m.id && noInlet(q)); if (loose.length) h += `<section class="sec"><h3><span>أوبشن هنا <small>ليهم خط على المانيفولد ده ومدخله مش محدد، وشغالين على مكان تاني.</small></span></h3>${loose.map(q => idleRow(q, Z.T)).join('')}</section>`;
    if (empty.length) h += `<p class="mute" style="margin:0 2px 10px">فاضي: مدخل ${empty.map(ltr).join('، ')}</p>`;
    return `<p class="mute" style="margin:10px 2px 0">دوس على أي بير عشان تنقله على هيدر أو مانيفولد تاني، أو تجرّب أرقام تانية ليه. زراير الهيدر اللي جنب المدخل بتنقل المدخل كله.${m.pool ? ` ${esc(m.pooln || '')}` : ''}</p>${h}<button class="btn wide" data-act="mpadd">ضيف بير على المانيفولد ده</button>`;
  }
  // an inlet's header button where the column has another running inlet that cannot stay as it is, or shares the way: he says which of them move
  function askCol(m, C, i, h, mv) {
    const all = [i].concat(mv.mates).map(ltr).join(' و'), where = mv.mates.map(j => `مدخل ${ltr(j)} على Header ${esc(C.inlets[j].h || '')}`).join('، ');
    X().modal(`<h3>مدخل ${ltr(i)} على Header ${esc(h)}</h3><p class="mute" style="margin:0 0 10px">على نفس العمود: ${where}. تنقل إيه؟</p><div class="mpask">`
      + (mv.both ? `<button type="button" data-act="mpcol" data-i="${esc(i)}" data-h="${esc(h)}" data-v="both"><b>المدخلين مع بعض</b><small>${all} على Header ${esc(h)}</small></button>` : '')
      + (mv.alone ? `<button type="button" data-act="mpcol" data-i="${esc(i)}" data-h="${esc(h)}" data-v="alone"><b>مدخل ${ltr(i)} لوحده</b><small>${where} زي ما هو</small></button>` : `<p class="mute" style="margin:4px 2px">مدخل ${ltr(i)} مينفعش يتنقل لوحده: طريق ${mv.mates.map(ltr).join(' و')} بيعدّي من نفس العمود.</p>`)
      + '</div><div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button></div>');
  }
  const SPL = [['all', 'الأحسن على بعضه'], ['liq', 'أقرب سائل في السبريتورين'], ['heatin', 'أقرب حرارة وفرق السائل صغير'], ['heat', 'أقرب حرارة'], ['wet', 'الزيت الناشف في واحد والمية في التاني']];
  function splitCard(m, x, title, C) {
    const hs = m.split.h, nm = j => (m.sinks.find(s => s.k === hs[j].s) || { n: hs[j].s }).n;
    const row = j => { const s = x.side[j]; return `<tr><th>${ltr(nm(j))}<small>مدخل ${x.in[j].join(' + ')}</small></th><td>${num(s.q)}</td><td>${num(s.oil)}</td><td>${num(s.water)}</td><td>${num(s.T)}</td></tr>`; };
    return `<section class="sec mpsp"><h3>${title}</h3><div class="mft"><table><thead><tr><th></th><th>BFPD</th><th>BOPD</th><th>BWPD</th><th>${ltr('°F')}</th></tr></thead><tbody>${row(0)}${row(1)}</tbody></table></div>
      <div class="mpdo"><span>فرق السائل <b>${num(x.d.liq)}%</b> · فرق الحرارة <b>${ltr(num(x.d.heat) + '°F')}</b><br>${x.moves.length ? 'يتنقل: ' + x.moves.map(i => `مدخل ${i} على ${x.in[0].includes(i) ? hs[0].k : hs[1].k}`).join('، ') : 'ده الوضع اللي على الرسمة دلوقتي'}</span>${x.moves.length ? `<button class="btn sm pen" data-act="mpsplit" data-k="${x.in[0].join(',')}|${x.in[1].join(',')}">جرّبه</button>` : ''}</div></section>`;
  }
  const SET = [['capA', 0], ['capB', 1], ['hl', 'أكبر فرق سائل مقبول في «أقرب حرارة وفرق السائل صغير» %'], ['max', 'أكبر نصيب من السائل لسبريتور واحد %'], ['liq', 'وزن السائل'], ['heat', 'وزن الحرارة'], ['wat', 'وزن المية'], ['oil', 'وزن الزيت'], ['gas', 'وزن الجاز'],
    ['U', 'فقد الحرارة U (BTU/hr·ft²·°F)'], ['tg', 'حرارة الأرض °F'], ['td', 'حرارة البير لو مش مكتوبة في التست °F']];
  const setName = (m, k) => { if (k.startsWith('mx:')) { const [, a, b] = k.split(':'), s = m.sinks.find(y => y.k === b); return s ? `${{ d: 'مقاس', q: 'أقصى سايل', g: 'أقصى جاز' }[a]} ${s.n}` : a === 'off' ? 'نسبة الخطوط: مخفية' : 'نسبة الخطوط: بالمقاس أو بالضغط معاه'; } if (k.startsWith('tl:')) return `حرارة وصول خط ${(m.lines.find(l => l.id === k.slice(3)) || { n: k.slice(3) }).n} °F`; const x = SET.find(y => y[0] === k); return typeof x[1] === 'number' ? `حجم ${(m.sinks.find(s => s.k === m.split.h[x[1]].s) || {}).n}` : x[1]; };
  const setBase = (m, k) => k in m.split.set ? m.split.set[k] : m.heat[k];
  const setBox = (m, k, N) => `<div class="irow"><span class="nm">${esc(setName(m, k))}</span><input inputmode="decimal" data-mpn="${esc(k)}" value="${N[k] == null ? '' : esc(N[k])}" placeholder="${setBase(m, k) == null ? '' : esc(setBase(m, k))}"></div>`;
  function splitTab(m, st, C) {
    const N = nums(m.id);
    if (!root.MF.splitOk(m, st)) return `<p class="empty">التوزيع بيتحسب لما ${m.split.h.map(h => `Header ${esc(h.k)} يبقى رايح على ${ltr(h.s)}`).join(' و')} بس. البلوف اللي على الرسمة دلوقتي مش كده.</p>`;
    const Q = root.MF.splits(m, C, N), seen = new Map(); if (!Q.best.liq) return '<p class="empty">محتاج آبار شغالة على مدخلين على الأقل عشان يتوزعوا</p>';
    for (const [k, t] of SPL) { const x = Q.best[k]; if (!x) continue; const o = seen.get(x); if (o) o.push(t); else seen.set(x, [t]); }
    let h = `<p class="mute" style="margin:10px 2px 0">كل طرق توزيع المداخل على السبريتورين، بأرقام الآبار دلوقتي.${Q.caps ? '' : ` الاتنين محسوبين نص ونص لحد ما تكتب حجمهم تحت.`}</p>`;
    for (const [x, t] of seen) h += splitCard(m, x, t.map(esc).join('<br>'), C);
    h += `<details class="acc sec" data-acc="mpt"${(X().S.ui.acc || {}).mpt ? ' open' : ''}><summary>أحسن ${Q.top.length} بالترتيب</summary><div class="mft"><table><thead><tr><th></th>${m.split.h.map(x => `<th>${ltr(x.s)}</th>`).join('')}<th>فرق السائل</th><th>${ltr('°F')}</th><th></th></tr></thead><tbody>${Q.top.map((x, i) => `<tr><th>${i + 1}</th><td>${x.in[0].join(' + ')}</td><td>${x.in[1].join(' + ')}</td><td>${num(x.d.liq)}%</td><td>${num(x.d.heat)}</td><td>${x.moves.length ? `<button class="btn sm" data-act="mpsplit" data-k="${x.in[0].join(',')}|${x.in[1].join(',')}">جرّبه</button>` : 'دلوقتي'}</td></tr>`).join('')}</tbody></table></div></details>`;
    h += `<details class="acc sec" data-acc="mpset"${(X().S.ui.acc || {}).mpset ? ' open' : ''}><summary>أرقام الحساب</summary><p class="mute" style="margin:10px 14px">حجم السبريتورين بأي وحدة، المهم نفس الوحدة للاتنين. ${decides() ? 'اللي بتكتبه هنا بيوصل للمهندسين كلهم.' : 'اللي بتكتبه هنا على موبايلك بس.'}</p>${SET.map(x => setBox(m, x[0], N)).join('')}</details>`;
    return h;
  }
  function linesTab(m, C) {
    const N = nums(m.id);
    let h = `<p class="mute" style="margin:10px 2px 0">الحرارة عند المانيفولد محسوبة من حرارة البير وطول الخط ومقاسه. لو اتقاست بجهاز، اكتبها وهتتحسب بيها. ${decides() ? 'بتوصل للمهندسين كلهم.' : 'بتفضل على موبايلك بس.'}</p><section class="sec"><h3>الخطوط</h3>`;
    for (const l of m.lines || []) { const x = C.lines[l.id]; h += `<div class="irow"><span class="nm">${ltr(l.n)}<small>مدخل ${l.in} · ${num(l.km, 1)} كم · ${ltr(+l.od + '"')}${x ? `<br>${ltr(`${num(x.oil)} BOPD · ${num(x.q)} BFPD`)}<br>${ltr(`${num(x.T0)} → ${num(x.est)} °F`)}` : ' · مفيش عليه بير شغال'}</small></span><input inputmode="decimal" data-mpn="tl:${esc(l.id)}" value="${N['tl:' + l.id] == null ? '' : esc(N['tl:' + l.id])}" aria-label="${esc(setName(m, 'tl:' + l.id))}"><span class="u">${ltr('°F')}</span></div>`; }
    return h + '</section>';
  }
  // what he changed, and what can be done with it
  function changed(id, Z) {
    const q = looking(); if (q) { const own = X().S.ui, any = ['mft', 'mfp', 'mfn', 'mfo'].some(k => Object.keys(own[k] || {}).length), to = [...new Set(Z.away.map(x => homeOf([x.m, x.h])).concat(q.m).filter(x => x && x !== id))];
      return `<div class="card mfch"><b>طلب ${esc(q.byn || '')}:</b> ${chTxt(Z.ch)}${plTxt(Z.pl.concat(Z.away))}<p class="mute" style="margin:6px 0 0">ده الوضع المعتمد ومعاه الطلب ده بس.${any ? ' تجربتك محفوظة زي ما هي.' : ''}</p><div class="btns" style="margin-top:10px">${to.map(x => `<button class="btn" data-act="mfqview" data-q="${esc(q.id)}" data-m="${esc(x)}"><span>شوفه على ${ltr(sn(of(x)))}</span></button>`).join('')}<button class="btn pen" data-act="mfqend">ارجع</button></div></div>`; }
    const n = Object.keys(Z.ch).length + Z.pl.length; if (!n && !Z.away.length && !Z.mine.length) return '';
    let h = `<div class="card mfch">${n ? '<b>غيّرت عن الموقع:</b> ' : ''}${chTxt(Z.ch)}${plTxt(Z.pl)}`;
    if (Z.mine.length) h += `<p class="mute" style="margin:6px 0 0">أرقام تجربة على موبايلك بس: ${Z.mine.map(w => ltr(nameOf(w))).join('، ')}</p>`;
    for (const x of Z.away) h += `${mvTxt(x)}<button class="btn sm" data-act="mfopen" data-m="${esc(homeOf([x.m, x.h]))}">كمّل من ${ltr(sn(of(homeOf([x.m, x.h]))))}</button>`;
    return h + `<div class="btns" style="margin-top:10px"><button class="btn" data-act="mfreset">رجّعها زي الموقع</button>${!n ? '' : decides() ? '<button class="btn pen" data-act="mfok">اعتمد الوضع ده</button>' : '<button class="btn pen" data-act="mfask">اطلب موافقة الأدمن</button>'}</div></div>`;
  }
  const plOf = q => { const ap = approved(); return (q.pl || []).map(x => { const p = x.m ? [x.m, x.h] : null; return chg(x.w, ap, p, x.o || others(linesNow0(x.w, ap, p), p)); }); };
  function requests(id) {
    const S = X().S, qs = Object.values(S.mfq || {}).filter(q => q.m === id && (q.st === 'p' || Date.now() - (q.dt || q.t) < 7 * 864e5)).sort((a, b) => (b.st === 'p') - (a.st === 'p') || b.t - a.t); if (!qs.length) return '';
    let h = '<section class="sec"><h3>طلبات التغيير</h3>';
    for (const q of qs) {
      const tg = q.st === 'p' ? '<span class="tag job">مستني الأدمن</span>' : q.st === 'ok' ? '<span class="tag">اتوافق عليه</span>' : q.st === 'no' ? '<span class="tag bad">اترفض</span>' : '<span class="tag">اتسحب</span>';
      h += `<div class="req"><div class="nm"><b>${esc(q.byn || '')}</b> ${tg}<small>${esc(X().L.stamp(q.t))}${Object.keys(q.ch || {}).length ? ' · ' + chTxt(q.ch) : ''}</small>${plOf(q).map(x => `<small>${ltr(x.n)} ← ${ltr(x.b)}</small>${q.st === 'p' && x.add.length ? `<small>أوبشن جديد: ${x.add.map(ltr).join('، ')}</small>` : ''}${q.st === 'p' && x.rm.length ? `<small>يتشال من خطوطه: ${x.rm.map(ltr).join('، ')}</small>` : ''}`).join('')}${q.note ? `<small>${esc(q.note)}</small>` : ''}${q.st !== 'p' && q.dbyn ? `<small>${esc(q.dbyn)} · ${esc(X().L.stamp(q.dt))}</small>` : ''}</div>`;
      if (q.st === 'p') h += `<div class="btns"><button class="btn sm" data-act="mfqview" data-q="${q.id}">شوف الأرقام</button>${decides() ? `<button class="btn sm pen" data-act="mfqok" data-q="${q.id}">وافق</button><button class="btn sm danger" data-act="mfqno" data-q="${q.id}">ارفض</button>` : q.by === S.me ? `<button class="btn sm" data-act="mfqdel" data-q="${q.id}">اسحب الطلب</button>` : ''}</div>`;
      h += '</div>';
    }
    return h + '</section>';
  }
  const head = n => `<header class="top slim"><div class="wrap"><button class="ib" data-act="mfback" aria-label="رجوع">${X().ic('back')}</button><div class="tt"><h1>${n}</h1></div></div></header>`;
  const TABS = m => m.split ? [['', 'السبريتورات'], ['wells', 'الآبار'], ['split', 'أحسن توزيع'], ['lines', 'الخطوط']] : [['', 'الخطوط الطالعة'], ['wells', 'الآبار']];
  /* the drawing as the person on this phone sees it: a technician gets no number of a well. Its page, the full page and the picture that is sent (mffull.js) all take it from here, so none of
     them shows what another hides. svg(tap): the drawing; C: the numbers of now; B: what is approved, with none of his trial in it (no valve, place, well's number or setting of his), null when he tries nothing; mx(C, a line), mxB(B, a line): how full it is; trial: what on it nobody has approved (his own, or a request he looks at: look): v valves, w wells moved, n wells and k settings with other numbers */
  function face(m) {
    LOOK = null; const eng = can(), Z = state(m.id), C = eng ? calc(m, Z.st, Z.P) : null, v = Object.keys(Z.ch).length, my = (onTrial().mfs || {})[m.id] || {};
    const trial = { v, w: Z.pl.length + Z.away.length, n: eng ? Z.mine.length : 0, k: eng ? Object.keys(my).length : 0 }; trial.any = trial.v + trial.w + trial.n + trial.k;
    const mx = eng ? filled(m, nums(m.id)) : () => null, mxB = eng ? filled(m, nums(m.id, true)) : mx;
    return { eng, Z, C, mx, mxB, look: looking(), B: eng && trial.any ? calc(m, Z.av.v, Z.ap, true) : null, trial, svg: tap => { const G = ((m.draw.tags || {}).io ? ioTags : tags)(m, C || calc(m, Z.st, Z.P), Z, eng, mx); return root.MF.svg(m, Z.st, { mark: Z.ch, tap, tags: G.tags, txt: G.txt, hits: eng && !looking() ? G.hits : null }); } };
  }
  function vDraw(m) {
    const F = face(m), { eng, Z, C, B } = F, z = zoom(), svg = F.svg(true);
    let h = head(ltr(m.n)) + '<main class="wrap mfd">';
    h += `<p class="mute" style="margin:10px 2px 6px">البلوف زي ما هي في الموقع: ${Z.av.t ? `اتعدلت ${esc(X().L.stamp(Z.av.t))}${Z.av.byn ? ' · ' + esc(Z.av.byn) : ''}` : 'زي شيت الإكسل'}.${eng && !F.look ? (decides() ? ' اللي بتغيّره تجربة، ولما تعتمده يبقى الوضع عند الكل.' : ' اللي بتغيّره تجربة على موبايلك بس، ولو عاوزه يتعمل ابعت طلب للأدمن.') : ''}</p>`;
    if (root.MFULL) h += root.MFULL.bar();
    h += `<div class="mfzoom"><button class="btn sm" data-act="mfz" data-v="-1" aria-label="صغّر">−</button><button class="btn sm" data-act="mfz" data-v="0">على قد الشاشة</button><button class="btn sm" data-act="mfz" data-v="1" aria-label="كبّر">+</button></div>`;
    h += `<div class="mfwrap" id="mfw"><div class="mfin" style="width:${Math.round(z * 100)}%">${svg}</div></div>`;
    h += `<p class="mfinfo" id="mfinfo">${F.look ? 'دوس على أي بلف تعرف اسمه. كبّر وصغّر بصباعين. اللي عليه دايرة صفرا هيتغير لو الطلب اتوافق عليه.' : eng ? 'دوس مرتين على البلف عشان تقفله أو تفتحه، ودوسة واحدة بتقولك اسمه. كبّر وصغّر بصباعين. اللي عليه دايرة صفرا اتغير عن الموقع.' + (svg.includes('class="mfg"') ? ' الاسم اللي جنبه سهم بير شغال في مكان تاني، ودوسة عليه بتخليك تحذف اسمه من هنا.' : '') : 'دوس على أي بلف تعرف اسمه. كبّر وصغّر بصباعين.'}</p>`;
    if (!eng) return h + '</main>';
    const TB = TABS(m), t = TB.some(x => x[0] === X().V.mt) ? X().V.mt : '';
    h += changed(m.id, Z) + (m.split || m.way ? `<div class="seg mtabs mptabs" role="tablist">${TB.map(([k, n]) => `<button role="tab" aria-selected="${t === k}" class="${t === k ? 'on' : ''}" data-act="mtab" data-v="${k}">${n}</button>`).join('')}</div>` : '');
    h += t === 'wells' ? wellsTab(m, C, Z) : t === 'split' ? splitTab(m, Z.st, C) : t === 'lines' ? linesTab(m, C) : `<section class="sec"><h3>${TB[0][1]} <small>من آخر تست لكل بير</small></h3>${sepTable(m, C, B, F)}</section>${mxBox(m)}`;
    return h + requests(m.id) + '</main>';
  }

  // ---------------- a manifold with no drawing yet, and an area's manifolds ----------------
  const onlyEng = () => X().top('للمهندس بس', '', 'home') + '<main class="wrap"><p class="empty">للمهندس والأدمن بس</p></main>' + X().tabs('home');
  function vPlain(q) {
    if (!can()) return onlyEng();
    const Z = state(q.id), by = new Map(); for (const w in Z.P) if (Z.P[w][0] === q.id) { const k = q.h.includes(Z.P[w][1]) ? Z.P[w][1] : ''; if (!by.has(k)) by.set(k, []); by.get(k).push(w); }
    const IDL = idle(Z, p => p[0] === q.id);
    let h = head(ltr(q.n)) + `<main class="wrap mfd"><p class="mute" style="margin:10px 2px 0">${q.to ? `بيروح على: ${ltr(q.to)}.<br>` : ''}لسه مالوش رسمة في البرنامج. دوس على أي بير عشان تغيّر مكانه.</p>` + changed(q.id, Z);
    for (const k of q.h.concat(q.h.includes('') ? [] : [''])) {
      const ws = by.get(k) || [], io = IDL.filter(y => (q.h.includes(y[1][1]) ? y[1][1] : '') === k); if (!ws.length && !io.length) continue; const s = ws.map(rate).filter(f => f.on).reduce((o, f) => ({ q: o.q + f.oil + f.water, oil: o.oil + f.oil, gas: o.gas + f.gas, n: o.n + 1 }), { q: 0, oil: 0, gas: 0, n: 0 });
      h += `<section class="sec"><h3><span>${k ? `Header ${esc(k)}` : q.h.length > 1 ? 'الهيدر مش محدد' : 'الآبار'}</span><small>${onWord(s.n, ws.length)}</small></h3>${folded(ws, Z, `mph~${q.id}~${k}`, w => wellRow(w, '', Z.T))}${io.map(y => idleRow(y, Z.T)).join('')}${s.n ? `<p class="mpsum">${ltr(`${num(s.oil)} BOPD · ${num(s.q)} BFPD · ${num(s.gas, 2)} MMSCFD`)}</p>` : ''}</section>`;
    }
    if (!by.size && !IDL.length) h += '<p class="empty">مفيش آبار عليه</p>';
    const me = new RegExp('(^|[^A-Z0-9-])' + q.n.split(' ')[0].toUpperCase().replace(/[^A-Z0-9-]/g, '') + '(?![A-Z0-9-])'), from = list().filter(x => x.id !== q.id && x.to && me.test(x.to.toUpperCase())); if (from.length) h += `<p class="mute" style="margin:0 2px 10px">وبيدخل عليه كمان: ${from.map(x => ltr(sn(x))).join('، ')}</p>`;
    return h + `<button class="btn wide" data-act="mpadd">ضيف بير على المانيفولد ده</button>` + requests(q.id) + '</main>';
  }
  const oil = aid => X().WELLS.filter(w => w.a === aid && !WATER(w.t));
  // the wells of an area that are on no manifold (the manifolds themselves are in the area's tab: mflist.js)
  function vList(aid) {
    if (!can()) return onlyEng();
    const ap = approved(), T = tried(ap), P = places(ap, T), A = SD().areas; let h = head('آبار من غير مانيفولد') + '<main class="wrap mfd">';
    h += `<div class="seg mptabs" style="margin-top:12px">${A.map(a => `<button class="${a.id === aid ? 'on' : ''}" data-act="mplist" data-a="${esc(a.id)}">${esc(a.n)}</button>`).join('')}</div><p class="mute" style="margin:10px 2px 0">دوس على البير عشان تحطه على مانيفولد.</p>`;
    const no = oil(aid).filter(w => !P[w.id]), sh = no.filter(w => !w.hid), hd = no.filter(w => w.hid);
    if (sh.length) h += `<section class="sec">${sorted(sh.map(w => w.id)).map(w => wellRow(w, '', T)).join('')}</section>`;
    if (hd.length) h += `<details class="acc sec" data-acc="mphd"${(X().S.ui.acc || {}).mphd || !sh.length ? ' open' : ''}><summary>مخفيين عن الفنيين (${hd.length})</summary>${sorted(hd.map(w => w.id)).map(w => wellRow(w, '', T)).join('')}</details>`;
    return h + (no.length ? '' : '<p class="empty">كل آبار المنطقة على مانيفولدات</p>') + '</main>';
  }
  function view() { LOOK = null; const V = X().V, q = V.m && of(V.m), m = V.m && drawn(V.m); return m ? vDraw(m) : q ? vPlain(q) : vList(V.a || SD().areas[0].id); }

  // ---------------- a well's card: where it goes, and other numbers to try ----------------
  let BX = null;
  const NUM = [['hr', 'ساعات التشغيل', 'h'], ['q', 'السائل', 'BFPD'], ['wc', 'المية', '%'], ['gas', 'الجاز', 'MMSCFD'], ['tf', 'حرارة البير', '°F']];
  function card(id, to) {
    if (!can()) return; const ap = approved(), P = places(ap, tried(ap)), p = P[id] || null, V = X().V;
    BX = { w: id, was: p, m: to != null ? to : p && brings(drawn(V.m), p[0]) && !(drawn(V.m).pool || []).includes(p[0]) ? V.m : p ? p[0] : '',   // (a well that another manifold brings to the drawing on the screen: its header is there)
      h: '', how: '', i: '', only: false }; if (BX.m && !drawn(BX.m) && p && p[0] === BX.m) BX.h = p[1]; draw();
  }
  // the inlets he may put it on when it goes alone on header h: the ones on that header, and the empty ones
  function inlets(m, st, h, C, own) {
    return Object.keys(C.inlets).filter(i => inHdrs(m, i).includes(h) && i !== String(own)).map(i => ({ i, x: C.inlets[i] })).filter(o => o.x.h === h || (!o.x.w.length && moveIn(m, st, C, o.i, h).alone)).sort((a, b) => a.x.w.length - b.x.w.length);
  }
  // the well's lines: the one it works on, and the others, each with a button that moves it there (a trial) and one that takes the line away
  function lineBox(id) {
    const L = BX.L, on = BX.was, rec = (X().S.mfv || {})['w~' + id], ap = approved(), sd = !rec || !rec.v || !rec.v.o, since = rec && on && same(on, ap[id]) && rec.t ? X().L.stamp(rec.t) : ''; if (L.length < 2 && !(L.length && !on)) return '';
    return `<p class="lab">خطوط البير <small class="mute">بيشتغل على واحد بس</small></p><div class="mpln">${on ? `<div class="on"><span><b>${ltr(placeTxt(on))}</b><small>شغال عليه${since ? ` من ${esc(since)}` : ''}</small></span></div>` : ''}${others(L, on).map(q => `<div><span><b>${ltr(placeTxt(q))}</b><small>أوبشن، مش شغال عليه${sd && lines(id, ap).some(y => key(y) === key(q)) ? ' · من الشيتات' : ''}</small></span><button type="button" class="btn sm pen" data-act="mpsw" data-v="${esc(key(q))}">حوّله هنا</button><button type="button" class="btn sm" data-act="mprm" data-v="${esc(key(q))}" aria-label="شيل ${esc(placeTxt(q))} من خطوط البير">✕</button></div>`).join('')}</div>`;
  }
  // a new place: does the well move there, or is it one more line of the well for later
  const onlyBox = () => !BX.was ? '' : `<p class="lab" style="margin-top:12px">المكان الجديد</p><div class="tg2 mphs"><button type="button" class="${BX.only ? '' : 'on'}" aria-pressed="${!BX.only}" data-act="mpon" data-v="">يتحوّل عليه</button><button type="button" class="${BX.only ? 'on' : ''}" aria-pressed="${BX.only}" data-act="mpon" data-v="1">أوبشن بس</button></div>`;
  function draw() {
    const ap0 = approved(); BX.L = linesNow(BX.w, ap0, BX.was || (BX.w in tried(ap0) ? null : undefined));
    const id = BX.w, q = of(BX.m), m = drawn(BX.m) || (q && drawn(homeOf([q.id, '']))), direct = m && m.id === BX.m, A = X(), f = rate(id), seen = SD().areas.map(a => a.id), w = A.WBY[id], a0 = w ? w.a : (m && m.a);
    const ar = SD().areas.slice().sort((x, y) => (y.id === a0) - (x.id === a0) || seen.indexOf(x.id) - seen.indexOf(y.id));
    let h = `<h3>${ltr(nameOf(id))}</h3><p class="mute" style="margin:0 0 8px">دلوقتي: ${ltr(whereTxt(id, BX.was))}${maskOf(id) ? `<br>${ltr(maskOf(id))}` : ''}</p>${lineBox(id)}<label class="lab" for="mpm">${BX.L.length > 1 ? 'مكان تاني، أو هيدر تاني' : 'المانيفولد'}</label><select class="in" id="mpm" data-nofocus><option value="">مش على مانيفولد</option>${ar.map(a => `<optgroup label="${esc(a.n)}">${list().filter(x => x.a === a.id).map(x => `<option value="${esc(x.id)}" ${x.id === BX.m ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</optgroup>`).join('')}</select>`;
    BX.ok = false; const btn = (act, v, on, t) => `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${!!on}" data-act="${act}" data-v="${esc(v)}">${t}</button>`;
    if (!q) { BX.ok = !!BX.was; h += BX.was ? '<p class="mute">هيبقى من غير مانيفولد.</p>' : ''; }
    else if (direct) {
      const Z = state(m.id), C = calc(m, Z.st, Z.P), me = C.wells.find(x => x.x.w === id), i = me ? me.x.in : 0, at = i ? C.inlets[i].h : '';
      if (!i) h += onlyBox();
      if (!i && BX.only) {   // a line of the well and no more: its inlet, whatever header the inlet is on
        h += `<label class="lab" style="margin-top:12px" for="mpi">يدخل على</label><select class="in" id="mpi"><option value="">المدخل مش معروف</option>${Object.keys(C.inlets).map(j => `<option value="${esc(j)}" ${j === BX.i ? 'selected' : ''}>مدخل ${esc(j + inName(m, C, j))}</option>`).join('')}</select>`; BX.ok = !BX.L.some(y => key(y) === key([m.id, BX.i || '']));
      } else {
      h += `<p class="lab" style="margin-top:12px">الهيدر</p><div class="tg2 mphs">${root.MF.headers(m).filter(y => !m.way || inHdrs(m, i).includes(y) || Object.values(m.way).filter(x => x[y]).length > 2).map(y => btn('mph', y, BX.h === y, m.way ? y : `Header ${y}`)).join('')}</div>`;
      if (BX.h && i && at === BX.h) h += `<p class="mute" style="margin:8px 2px 0">البير على Header ${esc(at)} دلوقتي (مدخل ${ltr(i)}).</p>`;
      else if (BX.h) {
        const PL = i ? fits(m, C, i).filter(z => z.all) : [], mates = i ? C.inlets[i].w.filter(x => x !== id && !PL.some(z => z.ws.includes(x))).map(nameOf).concat(PL.map(z => z.l.n)) : [], L = inlets(m, Z.st, BX.h, C, i), mv = i ? moveIn(m, Z.st, C, i, BX.h) : null, col = mv && !mv.alone && mv.both ? mv.mates : [], no = mv && !mv.alone && !mv.both; if (i && !mates.length && !BX.how && !no) BX.how = 'all'; if (no) BX.how = 'one'; if (!i) BX.how = 'one'; if (!BX.i && L.length) BX.i = String(L[0].i);
        if (no) h += `<p class="mute" style="margin:8px 2px 0">مدخل ${ltr(i)} مالوش طريق على Header ${esc(BX.h)}. البير يتنقل لوحده على مدخل تاني.</p>`;
        else if (mates.length) h += `<p class="lab" style="margin-top:12px">مدخل ${ltr(i)} عليه ${PL.length ? 'غيره' : cnt(mates.length) + ' غيره'}. تنقل إيه؟</p><div class="mpask">${btn('mphow', 'all', BX.how === 'all', `<b>مدخل ${ltr(i)} كله</b><small>هيتنقل معاه: ${mates.map(ltr).join('، ')}</small>`)}${btn('mphow', 'one', BX.how === 'one', '<b>البير ده لوحده</b><small>على مدخل تاني</small>')}</div>`;
        else if (i) h += `<p class="mute" style="margin:8px 2px 0">البير لوحده على مدخل ${ltr(i)}، فالمدخل هو اللي هيتنقل.</p>`;
        if (col.length && BX.how !== 'one') h += `<p class="mk2" style="margin:8px 2px 0">مدخل ${ltr(i)} مينفعش يتنقل من غير مدخل ${col.map(ltr).join(' و')}: على نفس العمود، وهيتنقلوا مع بعض.</p>`;
        if (BX.how === 'one') h += L.length ? `<label class="lab" style="margin-top:12px" for="mpi">يدخل على</label><select class="in" id="mpi">${L.map(o => `<option value="${o.i}" ${String(o.i) === BX.i ? 'selected' : ''}>مدخل ${o.i}${esc(inName(m, C, o.i))} · ${o.x.w.length ? (fits(m, C, o.i).some(z => z.all) ? 'عليه خط شغال' : 'عليه ' + cnt(o.x.w.length)) : 'فاضي'}</option>`).join('')}</select>` : `<p class="mute">مفيش مدخل على Header ${esc(BX.h)} ولا مدخل فاضي.</p>`;
        BX.ok = BX.how === 'all' || (BX.how === 'one' && !!BX.i); BX.from = i;
      }
      }
    } else {
      if (q.h.some(Boolean)) h += `<p class="lab" style="margin-top:12px">الهيدر</p><div class="tg2 mphs">${q.h.map(y => btn('mph', y, BX.h === y, y ? esc(y) : 'مش محدد')).join('')}</div>`;
      if (q.to) h += `<p class="mute" style="margin:8px 2px 0">المانيفولد ده بيروح على: ${ltr(q.to)}</p>`;
      BX.ok = !same([BX.m, BX.h], BX.was); const known = BX.L.some(y => key(y) === key([BX.m, BX.h])); if (BX.ok && !known) h += onlyBox(); if (BX.only && known) BX.ok = false;
    }
    const my = (A.S.ui.mfn || {})[id] || {}, t = f.t || {}, ph = { hr: f.on || Object.keys(my).length ? 24 : 0, q: t.bfpd, wc: t.wc, gas: t.gas, tf: t.tf };
    h += `<details class="acc sec" id="mpnb"${BX.open || Object.keys(my).length ? ' open' : ''}><summary>جرّب أرقام تانية للبير</summary><p class="mute" style="margin:10px 14px 4px">على موبايلك بس. الفاضي بيتاخد من التست${t.d ? ` (${esc(day2(t))})` : ''}.</p>${NUM.map(([k, n, u]) => `<div class="irow"><span class="nm">${n}</span><input inputmode="decimal" data-mpv="${k}" value="${esc((BX.v || {})[k] !== undefined ? BX.v[k] : my[k] ?? '')}" placeholder="${ph[k] == null ? '' : esc(ph[k])}"><span class="u">${ltr(u)}</span></div>`).join('')}</details>`;
    X().modal(h + '<div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="mptry">جرّبها</button></div>');
  }
  const keep = () => { if (!BX) return; BX.v = {}; document.querySelectorAll('[data-mpv]').forEach(e => { BX.v[e.dataset.mpv] = e.value; }); const d = $('#mpnb'); BX.open = !!(d && d.open); };
  function readNums() {
    const L = X().L, o = {}; for (const [k, n] of NUM) { const s = String((BX.v || {})[k] ?? '').trim(); if (!s) continue; const x = L.toNum(L.normNum(s, k === 'gas')); if (x == null || x < 0 || (k === 'hr' && x > 24) || (k === 'wc' && x > 100)) { X().toast(`${n}: ${k === 'hr' ? 'من 0 لـ 24' : k === 'wc' ? 'من 0 لـ 100' : 'اكتب رقم'}`); return null; } o[k] = x; }
    return o;
  }
  const putPlace = (w, p, ap, t) => { const U = t || X().S.ui, T = (U.mfp = U.mfp || {}); if (same(p, ap[w])) delete T[w]; else T[w] = p || ['', '']; };
  // the well's lines on trial; the same as the approved ones = nothing to try
  function putLines(id, L, ap, x) { const U = x || X().S.ui, O = (U.mfo = U.mfo || {}), a = lines(id, ap).map(key).sort().join(), t = tidy(L); if (t.map(key).sort().join() === a) delete O[id]; else { O[id] = t; (U.mfob = U.mfob || {})[id] = lines(id, ap); } }
  // a well moved to one of its lines, or a line taken away
  function onLine(k, off) {
    if (!BX) return; const A = X(), id = BX.w, ap = approved(), q = BX.L.find(y => key(y) === k); if (!q) return;
    if (off) { keep(); putLines(id, BX.L.filter(y => y !== q), ap); A.save(); A.render(); draw(); return A.toast('اتشال كتجربة. اطلب الموافقة من صفحة المانيفولد'); }
    if (noInlet(q)) { keep(); BX.m = q[0]; BX.h = ''; BX.how = ''; BX.i = ''; BX.only = false; draw(); return A.toast('اختار الهيدر والمدخل اللي هيشتغل عليهم'); }
    putPlace(id, q, ap); return leave(q, false);
  }
  // the card closes on the page where the change is seen
  function leave(p, inPlace) {
    const A = X(), was = BX.was, go = p ? homeOf(p) || p[0] : was ? homeOf(was) || was[0] : ''; BX = null; A.closeModal(); A.save();
    if (A.V.v === 'mfd' && (inPlace || !go || A.V.m === go)) redraw(); else if (go) A.go('mfd', { m: go, a: of(go).a, mt: 'wells' });
    A.toast('دي تجربة. ابعتها للموافقة من صفحة المانيفولد');
  }
  function tryIt() {
    keep(); const o = readNums(); if (!o || !BX) return; const A = X(), S = A.S, id = BX.w, q = of(BX.m), m = drawn(BX.m), ap = approved(); let said = false;
    const N = (S.ui.mfn = S.ui.mfn || {}), old = JSON.stringify(N[id] || {}); if (Object.keys(o).length) N[id] = o; else delete N[id]; said = JSON.stringify(N[id] || {}) !== old;
    if (BX.ok && BX.only && q) { putLines(id, BX.L.concat([[BX.m, m ? BX.i || '' : BX.h]]), ap); if (Object.keys(o).length || said) A.save(); return leave(BX.was || [BX.m, ''], false); }
    if (BX.ok) {
      if (!q) putPlace(id, null, ap);
      else if (!m) putPlace(id, [BX.m, BX.h], ap);
      else {
        let st = trying(m);
        if (BX.how === 'all') { const Z = state(m.id), mv = moveIn(m, st, calc(m, st, Z.P), BX.from, BX.h); st = mv.alone || mv.both || st; }
        else { const Z = state(m.id), C = calc(m, st, Z.P); if (!C.inlets[BX.i].w.length || C.inlets[BX.i].h !== BX.h) st = moveIn(m, st, C, BX.i, BX.h).alone || st; putPlace(id, [m.id, String(BX.i)], ap); }
        setSt(m, st);
      }
      said = true;
    }
    if (!said) return A.toast(BX.m && !BX.h && (m || (q && q.h.length > 1 && !q.h.includes(''))) ? 'اختار الهيدر' : BX.m && m && BX.h && !BX.how ? 'اختار تنقل إيه' : 'مفيش حاجة اتغيرت');
    leave(q ? [q.id, ''] : null, false);
  }
  /* a finger on a well's grey name on the drawing (MF.svg's hits): who it is, where it works now, and the name taken off this place. It is the same as the ✕ of the card, for a well with nothing on trial: that line stops being
     one of the well's (its place, its readings and its other lines stay). One question: the admin's yes does it for everybody, an engineer's sends it to him as any request. Several names in one place: which of them? */
  const greyOf = (m, Z, ws, i, k) => idleOn(m, Z).filter(x => ws.includes(x[0]) && x[2].in === String(i) && (!k || key(x[2].q) === k));   // k: one line of the well, where it has more than one there
  const tell = t => { if (root.MFULL && root.MFULL.isOpen()) root.MFULL.tell(esc(t)); else X().toast(t); };
  const box = h => { if (!root.MFULL || !root.MFULL.box(h)) X().modal(h); };
  function grey(ws, i, k) {
    const m = drawn(X().V.m), Z = state(m.id), L = greyOf(m, Z, ws, i, k), no = '<button class="btn" data-act="mclose">إلغاء</button>'; if (!L.length) return ws.length === 1 ? card(ws[0]) : undefined;
    if (L.length > 1) return box(`<h3>الأسماء الرمادي على مدخل ${ltr(i)}</h3><p class="mute" style="margin:0 0 6px">دوس على البير عشان تحذف اسمه من هنا.</p>${L.map(([w, p, { q }]) => `<button class="mprow off" data-act="mpgrey" data-w="${esc(w)}" data-i="${esc(i)}" data-k="${esc(key(q))}"><span class="nm">${ltr(nameOf(w))}<small>${p ? `شغال على ${ltr(placeTxt(p))}` : 'مش شغال على أي خط'}</small></span></button>`).join('')}<div class="btns" style="margin-top:12px">${no}</div>`);
    const [w, p, { q }] = L[0], go = `<button class="btn" data-act="mpcard" data-w="${esc(w)}">كارت البير</button>`, head = `<h3>${ltr(nameOf(w))}</h3><p style="margin:0 0 8px">${p ? `شغال دلوقتي على ${ltr(placeTxt(p))}.` : 'مش شغال على أي خط.'}</p>`, end = b => `<div class="btns" style="margin-top:12px">${no}${go}${b || ''}</div>`;
    if (!canDrop(Z, w, p)) return box(`${head}<p class="mute" style="margin:0">ده لسه تجربة على موبايلك. الاسم يتحذف من هنا بعد ما التغيير يتعتمد.</p>${end()}`);
    if (asked(m.id, w, q)) return box(`${head}<p class="mute" style="margin:0">طلب حذفه من هنا اتبعت، ومستني الأدمن.</p>${end()}`);
    box(`${head}<p style="margin:0 0 4px"><b>تحذف اسمه من مدخل ${ltr(i)} على الرسمة دي؟</b></p><p class="mute" style="margin:0">البير نفسه وقراياته زي ما هي. ولو احتجته هنا تاني، ترجّعه من كارت البير.</p>${end(`<button class="btn danger" data-act="mpgone" data-w="${esc(w)}" data-i="${esc(i)}" data-k="${esc(key(q))}">${decides() ? 'احذفه' : 'اطلب حذفه'}</button>`)}`);
  }
  const canDrop = (Z, w, p) => !!p && !(w in Z.T) && !(X().S.ui.mfo || {})[w];
  const asked = (id, w, q) => pending(id).some(r => (r.pl || []).some(x => x.w === w && x.o && !x.o.some(y => key(y) === key(q)) && !(x.m === q[0] && x.h === q[1])));
  function drop(w, i, k) {
    const A = X(), S = A.S, id = A.V.m, m = drawn(id), Z = state(id), x = greyOf(m, Z, [w], i, k)[0]; if (root.MFULL) root.MFULL.box(''); A.closeModal(); if (!x || !canDrop(Z, w, x[1]) || asked(id, w, x[2].q)) return;
    const p = Z.ap[w], pl = [chg(w, Z.ap, p, lines(w, Z.ap).filter(y => key(y) !== key(x[2].q) && key(y) !== key(p)))], M = { id, n: m.n }, day = A.curDay();
    if (decides()) { const T = S.ui.mft && S.ui.mft[id], B = S.ui.mfb && S.ui.mfb[id]; root.REPO.config.approveManifold(M, Z.av.v, null, Z.av.v, {}, day, pl); if (T) S.ui.mft[id] = T; if (T && B) S.ui.mfb[id] = B; } else root.REPO.config.requestManifold({ id: 'q' + A.uid(), m: M, ch: {}, base: Z.av.t, note: '', pl }, day);   // (T: the valves he is trying are not part of it)
    A.save(); redraw(); if (root.SYNC) root.SYNC.run(false); const t = decides() ? 'الاسم اتحذف من الرسمة' : 'الطلب اتبعت للأدمن'; tell(t);
  }
  // a well to put on this manifold: the area's own first
  function addBox() {
    const q = of(X().V.m), ap = approved(), P = places(ap, tried(ap)), ws = X().WELLS.filter(w => !WATER(w.t) && !(P[w.id] && P[w.id][0] === q.id)).sort((a, b) => (b.a === q.a) - (a.a === q.a) || a.n.localeCompare(b.n, 'en', { numeric: true }));
    X().modal(`<h3>بير على ${ltr(q.n)}</h3><input class="in" id="mpaw" list="mpal" placeholder="اسم البير" autocomplete="off" dir="ltr"><datalist id="mpal">${ws.map(w => `<option value="${esc(w.n)}">${esc(placeTxt(P[w.id]))}</option>`).join('')}</datalist><div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="mpaok">كمّل</button></div>`);
  }

  // ---------------- asking and approving ----------------
  function apply(id, v, pl, q) {
    if (!decides()) return; const A = X(), U = A.S.ui, m = drawn(id), M = m || of(id), av = m ? now(m).v : {}, full = m ? root.MF.full(m, v) : {}, ch = m ? root.MF.diff(m, av, full) : {}, ap = approved();
    const own = { v: m ? tried1(m, U) : {}, p: Object.assign({}, U.mfp), o: Object.assign({}, U.mfo), b: Object.assign({}, U.mfob) };
    root.REPO.config.approveManifold({ id: M.id, n: M.n }, full, q || null, av, ch, A.curDay(), pl.map(x => { const p = x.m ? [x.m, x.h] : null; return chg(x.w, ap, p, x.o || others(linesNow0(x.w, ap, p), p)); }));
    if (q) {   // somebody's request: what he is trying himself is still his trial, on what is approved now
      const ap2 = approved(), st = m && Object.keys(own.v).length ? Object.assign({}, now(m).v, own.v) : null; if (st && Object.keys(root.MF.diff(m, now(m).v, st)).length) setSt(m, st);
      for (const x of pl) { const p = own.p[x.w]; if (p) putPlace(x.w, p[0] ? p : null, ap2); if (own.o[x.w]) putLines(x.w, onNow(own.o[x.w], own.b[x.w], lines(x.w, ap2)), ap2); }
    }
    LOOK = null; A.save(); A.render(); A.toast('اتعتمد. ده بقى الوضع عند الكل');
  }
  // where he came from: a manifold opened from another one's page goes back to it, and one from an area's tab to that tab (whatever its own area is), with the row he had open
  const from = () => { const V = X().V; return V.v === 'mfd' && V.m ? { m: V.m, a: V.a, mt: V.mt, bk: V.bk } : V.v === 'area' ? { a: V.a, mpo: V.mpo } : null; };
  function back() { const V = X().V, k = V.bk; LOOK = null; if (k && k.m) return X().go('mfd', k); const q = V.m && (of(V.m) || drawn(V.m)); return X().go('area', { a: k ? k.a : (q && q.a) || V.a, tab: 'press', mpo: k ? k.mpo : '' }); }
  function click(b) {
    LOOK = null; const A = X(), S = A.S, a = b.dataset.act, V = A.V, id = V.m, m = id && drawn(id), LK = looking();
    if (LK && !/^(mfopen|mplist|mfback|mfz|mfv|mfqview|mfqend|mfqok|mfqno|mfqdel)$/.test(a)) return tell('ده عرض للطلب بس. دوس «ارجع» الأول');
    if (a === 'mfqend') { delete V.rq; LOOK = null; return redraw(); }
    if (a === 'mfopen') { const q = of(b.dataset.m) || drawn(b.dataset.m); if (q) A.go('mfd', { m: q.id, a: q.a, mt: b.dataset.t || '', bk: from() }); return; }
    if (a === 'mplist') return A.go('mfd', { m: '', a: b.dataset.a });
    if (a === 'mfback') return back();
    if (a === 'mfz') { const d = +b.dataset.v; setZoom(d === 0 ? 1 : Math.max(1, Math.min(8, Math.round((zoom() + d * 0.6) * 10) / 10))); return redraw(); }
    if (a === 'mfv') {
      const v = b.dataset.mv; if (!m || !v) return; const say = t => { const i = $('#mfinfo'), h = `<bdi dir="ltr"><b>${esc(v)}</b> · ${esc((m.desc || {})[v] || v)}</bdi> · ${t}`; if (i) i.innerHTML = h; if (root.MFULL) root.MFULL.tell(h); };
      if (!can()) return say(VST[now(m).v[v]]);
      const t = Date.now(), twice = TAP && TAP.id === v && t - TAP.t < 500; TAP = twice ? null : { id: v, t }; if (LK) return say(VST[trying(m)[v]] + (LK.ch && v in LK.ch ? ' لو الطلب اتوافق عليه' : '')); if (!twice) return say(`${VST[trying(m)[v]]} · دوس عليه تاني عشان تغيّره`);
      const cur = trying(m); cur[v] = cur[v] === 'OP' ? 'CL' : 'OP'; setSt(m, cur); A.save(); redraw(); return say(`بقى ${cur[v] === 'OP' ? '<b class="op">مفتوح</b>' : '<b class="cl">مقفول</b>'}`);
    }
    if (!can()) return;
    const Q = (S.mfq || {})[b.dataset.q], Z = id && (m || of(id)) ? state(id) : null;
    if (a === 'mpcard') return card(b.dataset.w);
    if (a === 'mpgrey') return m ? grey(b.dataset.w.split('|'), b.dataset.i, b.dataset.k) : undefined; if (a === 'mpgone') return m ? drop(b.dataset.w, b.dataset.i, b.dataset.k) : undefined;
    if (a === 'mph') { keep(); BX.h = b.dataset.v; BX.how = ''; BX.i = ''; return draw(); }
    if (a === 'mphow') { keep(); BX.how = b.dataset.v; return draw(); }
    if (a === 'mpon') { keep(); BX.only = !!b.dataset.v; BX.how = ''; BX.i = ''; return draw(); }
    if (a === 'mpsw' || a === 'mprm') return onLine(b.dataset.v, a === 'mprm');
    if (a === 'mptry') return tryIt();
    if (!Z) return;
    if (a === 'mpadd') return addBox();
    if (a === 'mpaok') { const n = NM($('#mpaw').value), w = n && A.WELLS.find(y => !WATER(y.t) && NM(y.n) === n); return w ? card(w.id, id) : A.toast('اختار البير من القايمة'); }
    if (m && m.way && (a === 'mpin' || a === 'mpcol')) {
      const i = b.dataset.i, h = b.dataset.h, C = calc(m, Z.st, Z.P), x = C.inlets[i]; if (!x || (x.h === h && a === 'mpin')) return; const mv = moveIn(m, Z.st, C, i, h);
      if (a === 'mpin' && mv.mates.length && (!mv.alone || mv.mates.some(j => C.inlets[j].h === x.h))) return mv.alone || mv.both ? askCol(m, C, i, h, mv) : A.toast(`مفيش طريق من مدخل ${i} على Header ${h}`);
      const st = a === 'mpcol' && b.dataset.v === 'both' ? mv.both : mv.alone; if (a === 'mpcol') A.closeModal(); if (!st) return A.toast(`مفيش طريق من مدخل ${i} على Header ${h}`);
      setSt(m, st); A.save(); return redraw();
    }
    if (a === 'mpin' || a === 'mpsplit') {
      if (!m) return; let st = Z.st; if (a === 'mpin') st = root.MF.onHeader(m, st, +b.dataset.i, b.dataset.h); else st = root.MF.splitValves(m, st, { in: b.dataset.k.split('|').map(s => s.split(',').filter(Boolean).map(Number)) });
      setSt(m, st); A.save(); redraw(); return a === 'mpsplit' ? A.toast('البلوف اتظبطت على الرسمة، تجربة لسه') : undefined;
    }
    if (a === 'mfreset') { for (const k of ['mft', 'mfb']) if (S.ui[k]) delete S.ui[k][id]; for (const x of Z.pl.concat(Z.away)) for (const k of ['mfp', 'mfo']) if (S.ui[k]) delete S.ui[k][x.w]; for (const w of Z.mine) delete S.ui.mfn[w]; A.save(); return redraw(); }
    const any = Object.keys(Z.ch).length || Z.pl.length;
    if (a === 'mfask') { if (any) A.modal(`<h3>اطلب موافقة الأدمن</h3><p>${chTxt(Z.ch)}${plTxt(Z.pl)}</p><label class="lab" for="mfnote">السبب <em>اختياري</em></label><textarea class="in" id="mfnote" rows="2"></textarea><div class="btns" style="margin-top:12px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="mfsend">ابعت الطلب</button></div>`); return; }
    if (a === 'mfsend') {
      if (!any) return A.closeModal(); const M = m || of(id);
      root.REPO.config.requestManifold({ id: 'q' + A.uid(), m: { id, n: M.n }, ch: Z.ch, base: m ? Z.av.t : 0, note: (($('#mfnote') || {}).value || '').trim().slice(0, 300), pl: Z.pl }, A.curDay());
      A.closeModal(); A.save(); A.render(); if (root.SYNC) root.SYNC.run(false); return A.toast('الطلب اتبعت للأدمن');
    }
    if (a === 'mfmx') { if (m && decides()) { root.REPO.config.setManifoldNum({ m: { id: m.id, n: m.n }, k: 'mx:' + b.dataset.k, f: setName(m, 'mx:' + b.dataset.k), x: b.dataset.v === 'd' ? '' : b.dataset.v }, A.curDay()); A.save(); redraw(); } return; }
    if (a === 'mfok') { if (decides() && any) A.confirmBox('تعتمد التغيير ده؟ هيبقى الوضع عند كل الموبايلات.', 'اعتمد', () => { const y = state(id); apply(id, y.st, y.pl); }); return; }   // (worked out at his yes: another phone's change may have come while he was asked)
    if (!Q) return;
    if (a === 'mfqview') { const to = b.dataset.m; if (Q.st !== 'p') return; if (to && to !== id) A.go('mfd', { m: to, a: (of(to) || {}).a, rq: Q.id }); else { V.rq = Q.id; LOOK = null; redraw(); } return A.toast('ده الوضع لو الطلب اتوافق عليه'); }
    if (Q.st !== 'p') return;
    if (a === 'mfqok') { if (!decides()) return; return A.confirmBox(`توافق على طلب ${Q.byn || ''}؟${m && Q.base !== Z.av.t ? ' البلوف في الموقع اتغيرت بعد الطلب، والطلب هيتطبق على الوضع الحالي.' : ''}`, 'وافق', () => apply(id, m ? Object.assign({}, now(m).v, Q.ch) : null, Q.pl || [], Q)); }
    const no = a === 'mfqno'; if (no ? !decides() : Q.by !== S.me) return; root.REPO.config.decideManifold(Q, no ? 'no' : 'x'); A.save(); A.render(); A.toast(no ? 'اترفض' : 'الطلب اتسحب');
  }
  function setNum(t) {
    const A = X(), S = A.S, m = drawn(A.V.m), k = t.dataset.mpn; if (!m || !can()) return; const s = String(t.value).trim(), mx = k.startsWith('mx:'), y = s ? A.L.toNum(A.L.normNum(s)) : '', x = mx && y === 0 ? '' : y; if (looking()) { tell('ده عرض للطلب بس. دوس «ارجع» الأول'); return redraw(); } if (mx && !decides()) return redraw();   // (a maximum or a size of 0 is none)
    if (x === null || x < 0) { A.toast('اكتب رقم'); return redraw(); }
    if (decides()) root.REPO.config.setManifoldNum({ m: { id: m.id, n: m.n }, k, f: setName(m, k), x }, A.curDay()); else { const o = (S.ui.mfs = S.ui.mfs || {}), n = (o[m.id] = o[m.id] || {}); if (x === '') delete n[k]; else n[k] = x; }
    A.save(); redraw();
  }

  // ---------------- the bits in the other screens ----------------
  // the area's «المانيفولد» tab: the drawing's button for everybody, and for the engineers the wells on all the area's manifolds
  const banner = () => !decides() ? '' : list().map(q => { const n = pending(q.id).length; return n ? `<button class="banner info wide" data-act="mfopen" data-m="${esc(q.id)}">${root.L.cntWord(n, 'طلب', 'طلبين', 'طلبات', 'طلب')} تغيير في ${ltr(q.n)} ${n === 1 ? 'مستني' : 'مستنيين'} موافقتك ←</button>` : ''; }).join('');
  function wellBit(w) { if (!can() || WATER(w.t) || !SD().mman) return ''; const ap = approved(), P = places(ap, tried(ap)); return `<div class="tgl avb"><span class="lab">المانيفولد</span><span>${ltr(placeTxt(P[w.id]))}${(L => L.length ? `<small class="mute" style="display:block">أوبشن: ${L.map(q => ltr(placeTxt(q))).join('، ')}</small>` : '')(others(linesNow(w.id, ap, P[w.id]), P[w.id]))}</span><button type="button" class="btn sm" data-act="mpcard" data-w="${esc(w.id)}">غيّره</button></div>`; }

  if (root.document && document.addEventListener) {
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-act]'); if (b && /^m(f(open|back|z|v|reset|ask|send|ok|qview|qend|qok|qno|qdel|mx)|p(list|card|h|how|try|add|aok|in|col|split|on|sw|rm|grey|gone))$/.test(b.dataset.act)) click(b); });
    document.addEventListener('change', e => { const t = e.target; if (!t || !t.dataset) return; if (t.dataset.mpn) return setNum(t); if (!BX) return; if (t.id === 'mpm') { keep(); const p = BX.was; BX.m = t.value; BX.h = p && p[0] === t.value && !drawn(t.value) ? p[1] : ''; BX.how = ''; BX.i = ''; BX.only = false; return draw(); } if (t.id === 'mpi') { BX.i = t.value; if (BX.only) { keep(); draw(); } } });
  }
  root.MPAGE = { view, has: id => !!(of(id) || drawn(id)), areaOf: id => (of(id) || drawn(id) || {}).a, back, pending, banner, wellBit, approved, places, tried, state, rate, calc, placeTxt, card, click, zoom, setZoom, lines, drawn, face, tableRows, noWay, nameOf, onWord, differ, pct, mxOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MPAGE;
})(typeof window !== 'undefined' ? window : globalThis);
