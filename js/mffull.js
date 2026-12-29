/* A manifold's drawing as a full page, and as a picture to send. What is on it comes from MPAGE.face (mfpage.js): a technician's full page and picture have what his page has, and no more.
   The full page lies over the drawing's page and stays while that one is drawn again (drawn(), from app.js render()). Its zoom moves the drawing's own viewBox, so lines and texts are drawn
   again at every size and stay sharp. On a phone held upright it is turned on its side, by the page itself: it takes the long side of the screen with the phone's rotation locked too.
   The picture is painted from the drawing's own SVG text (MF.svg), so the two cannot differ. A trial nobody has approved says so on the picture and in the file's name. */
(function (root) {
  'use strict';
  const X = () => root.APPX, MP = () => root.MPAGE, $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (x, dp) => x == null ? '' : Number(x).toLocaleString('en', { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 });
  const media = q => !!root.matchMedia && root.matchMedia(q).matches;

  // ---------------- the camera: c = { k: pixels for one unit of the drawing, x, y: where its corner is }, D = the drawing's size, B = the part of the screen that is free for it ----------------
  const MAX = 12;   // times the size that fits
  const mid = (a, l, z) => a + (l - z) / 2, lim = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const CAM = {
    fit(D, B) { const k = Math.min(B.w / D.w, B.h / D.h); return { k, x: mid(B.x, B.w, D.w * k), y: mid(B.y, B.h, D.h * k) }; },
    // never lost: smaller than its place it is in the middle, larger its edges come no further in than the place's
    hold(c, D, B) { const w = D.w * c.k, h = D.h * c.k; return { k: c.k, x: w <= B.w ? mid(B.x, B.w, w) : lim(c.x, B.x + B.w - w, B.x), y: h <= B.h ? mid(B.y, B.h, h) : lim(c.y, B.y + B.h - h, B.y) }; },
    // k times as large, and the point of the drawing that was under (px, py) is under (qx, qy) now
    zoom(c, k, px, py, qx, qy, D, B) { const f = CAM.fit(D, B).k, n = lim(k, f, f * MAX); return CAM.hold({ k: n, x: (qx == null ? px : qx) - (px - c.x) * n / c.k, y: (qy == null ? py : qy) - (py - c.y) * n / c.k }, D, B); },
    // the same place of the drawing in the middle of a screen that changed
    keep(c, D, B0, B) { const z = c.k / CAM.fit(D, B0).k, k = CAM.fit(D, B).k * z, ux = (B0.x + B0.w / 2 - c.x) / c.k, uy = (B0.y + B0.h / 2 - c.y) / c.k; return CAM.hold({ k, x: B.x + B.w / 2 - ux * k, y: B.y + B.h / 2 - uy * k }, D, B); },
    view(c, W, H) { return [-c.x / c.k, -c.y / c.k, W / c.k, H / c.k].map(v => +v.toFixed(3)).join(' '); },
  };

  // ---------------- the full page ----------------
  const IC = { x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', turn: '<rect x="8" y="3" width="8" height="13" rx="1.5"/><path d="M4 14v4a3 3 0 0 0 3 3h6"/><path d="M11 18.5l2.5 2.5-2.5 2.5"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>' };
  const ic = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
  const BAR = 60;   // the buttons' place: beside the drawing, or under it on a screen that is not wide enough
  let O = null, PT = new Map(), G = null, RAF = 0, DEAF = 0;
  const native = () => !!(root.Capacitor && root.Capacitor.Plugins), up = () => !!(X().S.ui || {}).mffu;   // (mffu: he wants it upright on a phone held upright)
  function open(id) {
    const m = MP().drawn(id); if (!m || O) return; const el = document.createElement('div'), b = (a, i, t) => `<button type="button" data-act="${a}" aria-label="${t}" title="${t}">${ic(i)}</button>`;
    el.id = 'mff'; el.className = 'mff'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', m.n);
    el.innerHTML = `<div class="mffst"></div><p class="mfft" hidden>تجربة<span>، لسه ما اتعتمدتش</span></p><p class="mffsay" id="mffsay" role="status"></p><div class="mffbar">${b('mffx', 'x', 'اقفل')}${b('mffshare', 'share', 'ابعت صورة')}${b('mffin', 'plus', 'كبّر')}${b('mffout', 'minus', 'صغّر')}${b('mfffit', 'fit', 'على قد الشاشة')}${b('mffturn', 'turn', 'لف الرسمة')}</div><div class="mffsh" hidden></div>`;
    document.body.appendChild(el); document.body.classList.add('lock'); el.addEventListener('wheel', wheel, { passive: false });
    O = { id, el, st: el.querySelector('.mffst'), D: { w: m.draw.W * 100, h: m.draw.H * 100 }, c: null, B: null, W: 0, H: 0, turn: false, late: false, fs: false };
    try { root.history.pushState({ mff: 1 }, ''); } catch (e) { }   // the browser's back closes it
    // a computer: the window's own bars go too. (A phone keeps them: the app's shell does not allow it, and an iPhone has no such thing)
    if (!native() && media('(pointer:fine)') && document.documentElement.requestFullscreen) try { const me = O; Promise.resolve(document.documentElement.requestFullscreen()).then(() => { if (O === me) me.fs = true; else if (document.fullscreenElement) document.exitFullscreen(); }).catch(() => { }); } catch (e) { }
    put(); layout(); hint(O.turn ? 'لف الموبايل بالعرض · كبّر وصغّر بصباعين' : media('(pointer:fine)') ? 'كبّر وصغّر ببكرة الماوس، واسحب عشان تتحرك' : 'كبّر وصغّر بصباعين');
  }
  function close(back) {
    if (!O) return; const o = O; O = null; PT.clear(); G = null; o.el.remove(); document.body.classList.remove('lock');
    if (o.fs && document.fullscreenElement) try { Promise.resolve(document.exitFullscreen()).catch(() => { }); } catch (e) { }
    if (!back) try { if (root.history.state && root.history.state.mff) root.history.back(); } catch (e) { }
  }
  // the drawing as it is now (a valve he turned, another phone's change)
  function put() {
    const m = MP().drawn(O.id), F = MP().face(m), t = O.el.querySelector('.mfft'); O.st.innerHTML = F.svg(true); O.late = false; t.hidden = !F.trial.any; t.innerHTML = F.look ? 'طلب<span>، لسه ما اتوافقش عليه</span>' : 'تجربة<span>، لسه ما اتعتمدتش</span>'; O.el.classList.toggle('trial', !!F.trial.any);
    const s = O.st.querySelector('svg'); if (s) { s.setAttribute('width', '100%'); s.setAttribute('height', '100%'); } if (O.c) shift();
  }
  // from render(): the page under it was drawn again, or left
  function drawn() { if (!O) return; const A = X(); if (!A.me() || A.V.v !== 'mfd' || A.V.m !== O.id || !MP().drawn(O.id)) return close(); if (PT.size) O.late = true; else put(); }
  // the screen, turned or not, less its rounded corners and the buttons
  function layout() {
    if (!O) return; const vw = root.innerWidth, vh = root.innerHeight, tall = vh > vw && media('(pointer:coarse)'), turn = tall && !up(), s = O.el.style, cs = root.getComputedStyle(O.el), px = k => parseFloat(cs[k]) || 0;
    const [T, R, Bt, L] = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'].map(px), I = turn ? { t: R, r: Bt, b: L, l: T } : { t: T, r: R, b: Bt, l: L };   // (the phone's own edges, as the turned page meets them)
    const W = O.W = turn ? vh : vw, H = O.H = turn ? vw : vh, D = O.D, w = W - I.l - I.r, h = H - I.t - I.b, side = w / h > D.w / D.h, B0 = O.B;
    s.width = W + 'px'; s.height = H + 'px'; s.transform = turn ? `translateX(${vw}px) rotate(90deg)` : 'none'; O.turn = turn; for (const [k, v] of Object.entries(I)) s.setProperty('--i' + k, v + 'px');
    O.el.classList.toggle('side', side); O.el.querySelector('[data-act=mffturn]').hidden = !tall;
    const g = 6, B = O.B = side ? { x: I.l + g, y: I.t + g, w: w - BAR - g, h: h - 2 * g } : { x: I.l + g, y: I.t + g, w: w - 2 * g, h: h - BAR - g };
    O.c = O.c && B0 && Math.abs(O.c.k / CAM.fit(D, B0).k - 1) > 0.01 ? CAM.keep(O.c, D, B0, B) : CAM.fit(D, B); shift();
  }
  function shift() { if (RAF || !O) return; RAF = root.requestAnimationFrame(() => { RAF = 0; if (!O || !O.c) return; const s = O.st.querySelector('svg'); if (s) s.setAttribute('viewBox', CAM.view(O.c, O.W, O.H)); }); }
  // a few words over the drawing, for some seconds: they lie on a part of it. tell(html): what a tapped valve says (mfpage.js)
  let HT = 0; function tell(h) { const i = $('#mffsay'); if (!i) return; i.innerHTML = h; clearTimeout(HT); HT = setTimeout(() => { i.innerHTML = ''; }, 5000); } const hint = t => tell(esc(t));
  const by = f => { const B = O.B; O.c = CAM.zoom(O.c, O.c.k * f, B.x + B.w / 2, B.y + B.h / 2, null, null, O.D, B); shift(); };

  // ---- one finger or the mouse moves it, two fingers or the wheel zoom it around them. A finger's place, on the turned page
  const at = e => O.turn ? [e.clientY, root.innerWidth - e.clientX] : [e.clientX, e.clientY];
  const on = e => O && e.target && e.target.closest && !!e.target.closest('.mffst');
  function grip() { const p = [...PT.values()]; G = !p.length ? null : p.length === 1 ? { p: p[0], from: p[0], moved: !!(G && G.moved) } : { two: true, moved: true, c: O.c, d: Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) || 1, m: [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] }; }
  function down(e) { if (!on(e) || (e.pointerType === 'mouse' && e.button)) return; panel(''); PT.set(e.pointerId, at(e)); grip(); }
  function move(e) {
    if (!O || !G || !PT.has(e.pointerId)) return; PT.set(e.pointerId, at(e)); const p = [...PT.values()], a = p[0], b = p[1];
    if (G.two && b) O.c = CAM.zoom(G.c, G.c.k * (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1) / G.d, G.m[0], G.m[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, O.D, O.B);
    else { if (!G.moved && Math.hypot(a[0] - G.from[0], a[1] - G.from[1]) < 8) return; if (!G.moved) { G.moved = true; O.el.classList.add('drag'); try { if (e.pointerType === 'mouse') O.st.setPointerCapture(e.pointerId); } catch (x) { } } O.c = CAM.hold({ k: O.c.k, x: O.c.x + a[0] - G.p[0], y: O.c.y + a[1] - G.p[1] }, O.D, O.B); G.p = a; }
    e.preventDefault(); shift();
  }
  function end(e) { if (!PT.has(e.pointerId)) return; PT.delete(e.pointerId); if (!O) return; if (PT.size) return grip(); if (G && G.moved) DEAF = Date.now() + 120; G = null; O.el.classList.remove('drag'); if (O.late) put(); }
  function wheel(e) { if (!O) return; e.preventDefault(); if (!on(e)) return; const [x, y] = at(e), d = lim(e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1), -240, 240); O.c = CAM.zoom(O.c, O.c.k * Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0018)), x, y, null, null, O.D, O.B); shift(); }

  // ---------------- what to send ----------------
  const KINDS = [['both', 'الرسمة ومعاها الجدول', 'صورة واحدة كبيرة'], ['draw', 'الرسمة لوحدها', ''], ['table', 'الجدول لوحده', '']];
  const choose = F => `${F.trial.any ? `<p class="mffw">${F.look ? 'ده طلب لسه ما اتوافقش عليه' : 'دي تجربة لسه ما اتعتمدتش'}، وهيتكتب كده على الصورة.</p>` : ''}<div class="mpask">${KINDS.map(([k, t, s]) => `<button type="button" data-act="mffpic" data-k="${k}"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
  function panel(h) { const p = O && O.el.querySelector('.mffsh'); if (!p) return false; p.hidden = !h; if (h) hint(''); p.innerHTML = h || ''; return true; }   // a box that turns with the page. What it is asked with (the share list, or a well's grey name from mfpage.js: MFULL.box); false: no full page is open
  // the two buttons of the drawing's page
  const bar = () => `<div class="btns mffb"><button class="btn pen" data-act="mffopen">${ic('fit')} ملو الشاشة</button><button class="btn wa2" data-act="mffshare">${ic('share')} ابعت صورة</button></div>`;
  function ask() {
    const m = MP().drawn(X().V.m); if (!m) return; const F = MP().face(m); if (!F.eng) return send('draw');   // (a technician's page has no table)
    if (O) return panel(O.el.querySelector('.mffsh [data-act=mffpic]') ? '' : `<h3>ابعت صورة</h3>${choose(F)}`);
    X().modal(`<h3>ابعت صورة</h3>${choose(F)}<div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button></div>`);
  }
  let busy = false;
  async function send(kind) {
    const A = X(), id = A.V.m; if (busy) return; busy = true; const say = t => O ? hint(t) : A.toast(t);
    if (O) panel(''); else A.closeModal(); say('بيجهز الصورة…'); await new Promise(r => setTimeout(r, 30));   // (the words come up before the work)
    try { const p = await picture(id, kind); await A.shareFile(p.name, p.bytes, 'image/jpeg'); } catch (e) { A.logErr('manifold picture: ' + (e && e.message || e)); say('حصلت مشكلة في الصورة: ' + (e && e.message || e)); } finally { busy = false; }
  }

  // ---------------- the picture ----------------
  /* MF.svg's own text on a canvas, its corner at (x0, y0), k pixels for one unit. No picture is decoded on the way, so nothing depends on how a browser draws an SVG in a canvas.
     KNOW: the shapes MF.svg writes (tests/mffull.test.js fails when it writes another one) */
  const KNOW = ['line', 'polygon', 'circle', 'rect', 'text'], txt = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  function paint(g, svg, x0, y0, k) {
    g.save(); g.translate(x0, y0); g.scale(k, k); g.lineCap = 'butt'; g.lineJoin = 'miter'; g.textBaseline = 'middle'; g.direction = 'ltr'; let n = 0;
    for (const [, tag, at, body] of svg.matchAll(/<(line|polygon|circle|rect|text)\b([^>]*?)\/?>(?:([^<]*)<\/text>)?/g)) {
      const a = {}; for (const [, q, v] of at.matchAll(/([\w-]+)="([^"]*)"/g)) a[q] = txt(v); const f = q => parseFloat(a[q]) || 0, see = q => a[q] && a[q] !== 'none' && a[q] !== 'transparent';
      if (tag === 'rect' && a.width === '100%') continue;   // the paper
      if (see('stroke')) { g.strokeStyle = a.stroke; g.lineWidth = f('stroke-width'); g.lineJoin = a['stroke-linejoin'] || 'miter'; } if (see('fill')) g.fillStyle = a.fill; n++;
      if (tag === 'text') { g.font = `${a['font-weight'] || 'normal'} ${f('font-size')}px Arial, Helvetica, sans-serif`; g.textAlign = { middle: 'center', end: 'right' }[a['text-anchor']] || 'left'; g.fillText(txt(body || ''), f('x'), f('y')); continue; }
      g.beginPath();
      if (tag === 'line') { g.moveTo(f('x1'), f('y1')); g.lineTo(f('x2'), f('y2')); } else if (tag === 'circle') g.arc(f('cx'), f('cy'), f('r'), 0, Math.PI * 2); else if (tag === 'rect') g.rect(f('x'), f('y'), f('width'), f('height'));
      else { a.points.split(' ').forEach((p, i) => { const [x, y] = p.split(',').map(Number); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); }
      if (see('fill') && tag !== 'line') g.fill(); if (see('stroke')) g.stroke();
    }
    g.restore(); return n;
  }
  const FACE = 'system-ui, "Noto Sans Arabic", Arial, sans-serif', ar = t => /[؀-ۿ]/.test(String(t));
  const many = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  // what the picture says of a trial, and of how old the valves are
  function words(F, en) {
    const t = F.trial, day = new Date(), D = day.toLocaleDateString(en ? 'en-GB' : 'ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), av = F.Z.av, L = X().L;
    const l = en ? [t.v && many(t.v, 'valve', 'valves') + ' changed', t.w && many(t.w, 'well', 'wells') + ' changed', t.n && `trial numbers for ${many(t.n, 'well', 'wells')}`, t.k && 'trial calculation settings'] : [t.v && `بلوف متغيرة: ${t.v}`, t.w && `آبار اتغير مكانها: ${t.w}`];
    return { date: `${D} · ${L.hhmm(day.getTime())}`, valves: t.any ? '' : en ? `Valves as on site, ${av.t ? 'changed ' + L.stamp(av.t) : 'from the Excel sheet'}` : `البلوف زي ما هي في الموقع: ${av.t ? 'اتعدلت ' + L.stamp(av.t) : 'زي شيت الإكسل'}`, trial: !t.any ? '' : (F.look ? 'REQUEST, NOT APPROVED' : en ? 'TRIAL, NOT APPROVED' : 'تجربة، مش الوضع المعتمد') + ' · ' + l.filter(Boolean).join(' · ') };
  }
  // the table's boxes: a number, and under it what it was before the trial. The water cut, small under the water on the page, has a column of its own
  function cells(F) {
    const M = MP(), m = F.m, cols = ['', 'BFPD', 'BOPD', 'BWPD', 'WC', 'MMSCFD'].concat(m.heat ? ['°F'] : []);
    const R = M.tableRows(m, F.C, F.B), full = r => { const z = r.s && F.mx(F.C, r.s), y = z && F.B && F.mxB(F.B, r.s); return z ? [{ t: M.mxOf(z).split(' ')[0], s: z.u }, { t: M.pct(z.p), s: y && M.pct(y.p) !== M.pct(z.p) ? 'was ' + M.pct(y.p) : '' }] : [{ t: '' }, { t: '' }]; }, any = R.some(r => full(r)[0].t); if (any) cols.push('Max', '% of max');   // (no maximum anywhere: no columns for it)
    const rows = R.map(r => { const box = (k, dp) => ({ t: num(r.a[k], dp), s: r.b && M.differ(r.a[k], r.b[k], dp) ? 'was ' + num(r.b[k], dp) : '' }); return { k: r.k, c: [{ t: r.k === 'blocked' ? 'No way out' : r.k === 'tot' ? 'Total' : r.n }, box('q'), box('oil'), box('water'), { t: r.a.q ? num(r.a.water / r.a.q * 100, 1) + '%' : '' }, box('gas', 2)].concat(m.heat ? [box('T')] : [], any ? full(r) : []) }; });
    const notes = [F.C.blocked.n ? 'No way out with these valves: ' + M.noWay(F.C).map(M.nameOf).join(', ') : '', m.note || ''].filter(Boolean);
    return { cols, rows, notes };
  }
  /* kind: 'both', 'draw' or 'table'. The drawing's picture is 3,200 dots wide: it stays readable after WhatsApp makes it smaller. -> { name, bytes, w, h } */
  async function picture(id, kind) {
    const A = X(), m = MP().drawn(id), F = MP().face(m); F.m = m; if (!F.eng) kind = 'draw'; const en = F.eng, draw = kind !== 'table', table = kind !== 'draw', w = words(F, en), c = document.createElement('canvas'), g = c.getContext('2d');
    const P = 40, z = 32, font = (b, s) => `${b} ${s}px ${FACE}`, wide = (t, b, s) => { g.font = font(b, s); return g.measureText(t).width; };
    const T = table ? cells(F) : null, fw = T ? Math.max(...T.rows.map(r => wide(r.c[0].t, 700, z))) + 40 : 0, W = draw ? 1600 : Math.max(1080, Math.ceil(2 * P + fw + (T.cols.length - 1) * 140));   // fw: the names' column
    const wrap = (t, b, s, max, by) => { const out = [], j = by || ' '; let l = ''; for (const q of String(t).split(j)) { const n = l ? l + j + q : q; if (l && wide(n, b, s) > max) { out.push(l); l = q; } else l = n; } return out.concat(l); };
    const area = A.areaOf(m.a) || {}, subs = wrap([en ? area.full || area.n : area.n, w.date, w.valves].filter(Boolean).join(' · '), 400, 26, W - 2 * P, ' · '), band = w.trial ? wrap(w.trial, 700, 28, W - 2 * P, ' · ') : [];
    const TT = m.split ? 'Separators' : 'Outgoing lines', DH = draw ? Math.round(W * m.draw.H / m.draw.W) : 0, HH = 82 + subs.length * 36, BH = band.length ? band.length * 38 + 26 : 0;
    const rowH = r => r.c.some(x => x.s) ? 88 : 60, notes = T ? T.notes.flatMap(t => wrap(t, 400, 24, W - 2 * P)) : [], TH = T ? 74 + 62 + T.rows.reduce((n, r) => n + rowH(r), 0) + (notes.length ? 18 + notes.length * 34 : 0) + 34 : 0, H = HH + 6 + BH + DH + TH;
    const make = async s => {
      c.width = Math.round(W * s); c.height = Math.round(H * s); g.setTransform(s, 0, 0, s, 0, 0); g.textBaseline = 'middle';
      const box = (x, y, bw, h, f) => { g.fillStyle = f; g.fillRect(x, y, bw, h); }, say = (t, x, y, b, sz, col, al) => { g.font = font(b, sz); g.fillStyle = col; g.direction = ar(t) ? 'rtl' : 'ltr'; g.textAlign = al || 'left'; g.fillText(t, x, y); };
      box(0, 0, W, H, '#fff'); box(0, 0, W, HH, '#102f33'); box(0, HH, W, 6, '#d6b352'); const X0 = en ? P : W - P, al = en ? 'left' : 'right';
      say(m.n, X0, 44, 800, 44, '#fff', al); subs.forEach((t, i) => say(t, X0, 92 + i * 36, 400, 26, '#d3e6df', al)); let y = HH + 6;
      if (BH) { box(0, y, W, BH, '#b45309'); band.forEach((t, i) => say(t, W / 2, y + 32 + i * 38, 700, 28, '#fff', 'center')); y += BH; }
      if (draw) { paint(g, F.svg(false), 0, y, W / (m.draw.W * 100)); y += DH; }
      if (T) {
        if (draw) box(P, y, W - 2 * P, 2, '#d6dfd7');
        say(TT, P, y + 42, 800, 32, '#102f33'); const tw = wide(TT, 800, 32); say("from each well's newest test", P + tw + 16, y + 43, 400, 24, '#506568'); y += 74; const top = y;
        const cw = (W - 2 * P - fw) / (T.cols.length - 1), cx = i => P + fw + cw * (i - 0.5); box(P, y, W - 2 * P, 62, '#dcefe8'); T.cols.forEach((t, i) => i && say(t, cx(i), y + 32, 800, 27, '#075e59', 'center')); y += 62;
        T.rows.forEach((r, ri) => {
          const h = rowH(r), tot = r.k === 'tot', bad = r.k === 'blocked', col = bad ? '#a4231a' : '#172f33'; box(P, y, W - 2 * P, h, bad ? '#fbdedb' : tot ? '#eef3ef' : ri % 2 ? '#f6f8f4' : '#fff'); if (tot) box(P, y, W - 2 * P, 3, '#102f33');
          say(r.c[0].t, P + 18, y + h / 2, 700, z, col); r.c.forEach((x, i) => { if (!i) return; const y0 = y + h / 2 + 1 - (x.s ? 14 : 0); say(x.t, cx(i), y0, tot || i === 2 ? 700 : 400, z, col, 'center'); if (x.s) say(x.s, cx(i), y0 + 32, 400, 23, bad ? col : '#5b6e70', 'center'); });
          y += h; box(P, y - 1, W - 2 * P, 1, '#d6dfd7');
        });
        g.strokeStyle = '#b9c9c4'; g.lineWidth = 2; g.strokeRect(P, top, W - 2 * P, y - top); y += 18; notes.forEach((t, i) => say(t, ar(t) ? W - P : P, y + 16 + i * 34, 400, 24, '#506568', ar(t) ? 'right' : 'left'));
      }
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); return blob && blob.size > 2000 ? new Uint8Array(await blob.arrayBuffer()) : null;
    };
    // a phone with little memory gives an empty picture: a smaller one then
    let bytes = null; for (const s of [2, 1.4, 1]) { bytes = await make(s); if (bytes) break; } const size = { w: c.width, h: c.height }; c.width = c.height = 1; if (!bytes) throw new Error('الموبايل مقدرش يعمل الصورة');
    return Object.assign({ name: `${m.n.replace(/\s*Oil manifold$/i, '').replace(/[^A-Za-z0-9-]+/g, '_')}_manifold${{ both: '_with_table', draw: '', table: '_table' }[kind]}${F.trial.any ? F.look ? '_REQUEST' : '_TRIAL' : ''}_${A.L.ymd(new Date())}.jpg`, bytes }, size);
  }

  function act(b) {
    const a = b.dataset.act;
    if (a === 'mffopen') return open(X().V.m); if (a === 'mffshare') return ask(); if (a === 'mffpic') return send(b.dataset.k); if (!O) return;
    if (a === 'mffx') return close(); if (a === 'mffin') return by(1.5); if (a === 'mffout') return by(1 / 1.5);
    if (a === 'mfffit') { O.c = CAM.fit(O.D, O.B); return shift(); }
    if (a === 'mffturn') { const U = X().S.ui; if (up()) delete U.mffu; else U.mffu = 1; X().save(); O.c = null; hint(''); return layout(); }
  }
  if (root.document && document.addEventListener) {
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-act]'); if (b && /^mff/.test(b.dataset.act)) act(b); else if (b && O && b.closest('.mffsh')) { if (b.dataset.act === 'mclose') panel(''); if (b.dataset.act === 'mpcard') close(); } });   // (a well's card opens on the drawing's page)
    document.addEventListener('click', e => { if (Date.now() < DEAF && on(e)) { e.stopPropagation(); e.preventDefault(); } }, true);   // the end of a drag is not a tap on a valve
    document.addEventListener('pointerdown', down); document.addEventListener('pointermove', move, { passive: false }); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
    document.addEventListener('keydown', e => { if (O && e.key === 'Escape') close(); });
    document.addEventListener('fullscreenchange', () => { if (O && O.fs && !document.fullscreenElement) { O.fs = false; close(); } });
    root.addEventListener('popstate', () => close(true)); root.addEventListener('resize', layout); root.addEventListener('orientationchange', () => setTimeout(layout, 350));   // (an iPhone tells the new size a little late)
  }
  root.MFULL = { bar, open, close, drawn, tell, box: panel, isOpen: () => !!O, picture, paint, KNOW, CAM };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MFULL;
})(typeof window !== 'undefined' ? window : globalThis);
