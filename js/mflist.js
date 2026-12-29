/* The tab «المانيفولد» of an area: the pressures of its manifolds and lines, with the drawing, and for the engineers what is on each one and what comes into it.
   A manifold of one pressure has its box in its row; one of several is a row that opens in its place (one at a time, V.mpo). The boxes themselves are records of the day (p|day|point), written by app.js, and
   the two pressures of pbox.js are inside their manifold as before.
   A technician has the pressures and the drawing. The wells, what comes into a manifold, the places and the order are not drawn for him at all.
   A manifold that has no pressure (SEED.points) is not a row of its own when it goes into another one: it is under that one, wherever its area is. Where a manifold goes is what the wells' data says (SEED.mman: `to`).
   «رتّب» is the admin's: the groups, their names, who is in which one, and who is hidden. It is how the tab LOOKS, for everybody, and touches no well and no number: S.cfg.tabs.mf = { <area>: { g: [{ n, i: [ids] }], h: [ids] } }
   in the `tb` record, which older versions give back whole. An id is a point's, or m~<manifold>. What came after he arranged goes to the group of its kind. A hidden one has no box and is not counted; what was written in it stays.
   Nothing about a field is in this file. */
(function (root) {
  'use strict';
  const X = () => root.APPX, SD = () => root.SEED, MP = () => root.MPAGE, $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), ltr = s => `<bdi dir="ltr">${esc(s)}</bdi>`;
  const NM = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const KIND = [['مانيفولد زيت', 'زيت'], ['مانيفولد جاز', 'جاز'], ['مانيفولد Gas Lift', 'Gas Lift'], ['خط', 'خطوط'], ['مانيفولد مية', 'مية']], kname = k => (KIND.find(x => x[0] === k) || [k, k])[1], korder = k => { const i = KIND.findIndex(x => x[0] === k); return i < 0 ? KIND.length : i; };
  const eng = () => X().canPlan(), mans = () => SD().mman || [], of = id => mans().find(q => q.id === id) || null, short = q => q.n.replace(/\s*manifold$/i, '');

  // ---------------- what goes into what ----------------
  const word = s => String(s).trim().split(/\s+/)[0].toUpperCase();
  // where a manifold goes: `to` = «X · B», or a part for each of its headers, «A: X · C+D | B: Y»; the last place of a way «Shipping line → Oil process». -> [{ m: the manifold it goes into, hs: its headers ('' = all), at }]
  function goesTo(q) {
    return String(q.to || '').split('|').map(s => {
      const [, hs, t] = /^\s*(?:([A-Z](?:\s*[,+]\s*[A-Z])*)\s*:)?\s*(.*?)\s*$/.exec(s), [n, ...at] = t.split('→').pop().split('·').map(x => x.trim()), l = n ? mans().filter(x => x.id !== q.id && word(x.n) === word(n)) : [];
      return l.length === 1 ? { q, m: l[0].id, hs: hs ? hs.split(/\s*[,+]\s*/) : [], at: at.join(' · ') } : null;
    }).filter(Boolean);
  }
  // what comes into a manifold. Several lines of a drawing that carry one manifold are said by their number
  function into(id) {
    const m = MP() && MP().drawn(id);
    return mans().flatMap(goesTo).filter(g => g.m === id).map(g => { const n = m && !g.at ? (m.lines || []).filter(l => l.m === g.q.id).length : 0; return Object.assign(g, { say: g.at ? (/^[A-Z](\+[A-Z])*$/.test(g.at) ? 'Header ' + g.at : g.at) : '', lines: n > 1 ? n : 0 }); });
  }
  // the wells on the manifolds as the person sees them (what he is trying, as on their own pages): n(id, headers) -> { n, on }
  function board() {
    const ap = MP().approved(), P = MP().places(ap, MP().tried(ap)), W = Object.keys(P);
    return { P, n: (id, hs) => { const l = W.filter(w => P[w][0] === id && (!(hs || []).length || P[w][1].split('+').some(h => hs.includes(h)))); return { n: l.length, on: l.filter(w => MP().rate(w).on).length }; } };
  }
  const run = c => MP().onWord(c.on, c.n);

  // ---------------- the rows of an area, in their groups ----------------
  // -> [{ id, n, p: the point with its pressures or null, q: the manifold or null, k: its kind }]
  function items(aid) {
    const ps = (SD().points || []).filter(p => p.a === aid).sort((x, y) => korder(x.kind) - korder(y.kind) || x.o - y.o), used = new Set();
    const l = ps.map(p => { const q = mans().find(x => x.a === aid && NM(x.n) === NM(p.n)) || null; if (q) used.add(q.id); return { id: p.id, n: p.n, p, q, k: p.kind }; });
    return l.concat(mans().filter(q => q.a === aid && !used.has(q.id) && !goesTo(q).length).map(q => ({ id: 'm~' + q.id, n: q.n, p: null, q, k: /gas/i.test(q.n) ? KIND[1][0] : KIND[0][0] })));
  }
  const saved = aid => { const t = ((X().S.cfg.tabs || {}).mf || {})[aid]; return t && Array.isArray(t.g) ? t : null; };
  const hidden = aid => new Set((saved(aid) || {}).h || []);
  // every item in its group: the admin's groups first (an empty one too), then what he has not placed, by its kind
  function groups(aid) {
    const all = items(aid), s = saved(aid), left = new Map(all.map(x => [x.id, x])), G = [];
    for (const g of s ? s.g : []) { if (!g || !g.n) continue; const i = (g.i || []).map(id => { const x = left.get(id); left.delete(id); return x; }).filter(Boolean); G.push({ n: String(g.n), i }); }
    for (const x of left.values()) { const n = kname(x.k); let g = G.find(y => y.n === n); if (!g) G.push(g = { n, i: [] }); g.i.push(x); }
    return G;
  }

  // ---------------- the pressures: how many boxes, how many written ----------------
  const cell = (d, p, h) => { const D = X().S.days[d], x = D && D.p && D.p[p.id]; return x && x.h ? x.h[h || '-'] ?? '' : ''; };
  const lines = (p, d) => ({ n: p.h.length, f: p.h.filter(h => cell(d, p, h) !== '').length });
  const isBox = p => !!root.PBOX && !!p && PBOX_().area() === p.a && PBOX_().host() === p.id, PBOX_ = () => root.PBOX;
  const add = l => l.reduce((a, c) => ({ n: a.n + c.n, f: a.f + c.f }), { n: 0, f: 0 });
  const count = (p, d) => add([lines(p, d)].concat(isBox(p) ? [PBOX_().all(p.a, d)] : []));
  // the area's tile
  function total(aid, d) { const h = hidden(aid); return add((SD().points || []).filter(p => p.a === aid && !h.has(p.id)).map(p => count(p, d))); }
  // the numbers on the screen after a box is written (the page is not drawn again: the keyboard stays)
  function counts(aid, d) {
    const put = (s, c) => { const el = $(s); if (el && c.n) el.textContent = `${c.f}/${c.n}`; }; put('.atab[data-v=press] .ab', total(aid, d));
    const p = (SD().points || []).find(q => q.id === X().V.mpo); if (!p) return; put('[data-mc=row]', count(p, d));
    if (isBox(p)) { put('[data-mc=lines]', lines(p, d)); for (const k in PBOX_().NAME) put(`[data-mc=${k}]`, PBOX_().count(k, d)); }
  }

  // ---------------- the tab ----------------
  const box = (p, h, d, ro) => `<input inputmode="decimal" data-pt="${esc(p.id)}" data-h="${esc(h || '-')}" value="${esc(cell(d, p, h))}" aria-label="${esc(`${p.n} ${h}`.trim())}" ${ro}><span class="u">psi</span>`;
  const badge = ids => { const n = ids.reduce((s, id) => s + MP().pending(id).length, 0); return n ? ` <b class="nbdg">${n}</b>` : ''; };
  function row(it, a, d, ro, B) {
    const { p, q } = it, fd = B && q ? into(q.id) : [], n = B && q ? B.n(q.id) : null, draw = !!(q && q.d), open = X().V.mpo === it.id, bd = B && q ? badge([q.id].concat(fd.filter(g => !(SD().points || []).some(x => NM(x.n) === NM(g.q.n))).map(g => g.q.id))) : '';
    const say = [n ? run(n) : draw && p && p.h.length === 1 && !isBox(p) ? 'الرسمة' : '', fd.length ? `بيدخل عليه ${fd.length}` : ''].filter(Boolean).join(' · ');
    const attr = `data-act="mlopen" data-k="${esc(it.id)}" data-v="${open ? '' : esc(it.id)}" aria-expanded="${open}"`, chev = `<span class="orc${open ? ' up' : ''}">${X().ic('chev')}</span>`;
    let h = '', in1 = '';
    if (p && p.h.length === 1 && !isBox(p)) {   // one pressure: its box is in the row; the name goes on to the drawing or the wells, or opens what comes into it
      const w = X().ptAr(p.h[0]), sub = say || (w ? esc(w) : ''), go = fd.length ? attr : q && (B || draw) ? `data-act="mfopen" data-m="${esc(q.id)}"` : '';
      h = `<div class="irow or1${open && fd.length ? ' oropen' : ''}">${go ? `<button type="button" class="nm" ${go}>` : '<span class="nm">'}${ltr(p.n)}${bd}${sub ? `<small${go ? ' class="lk"' : ''}>${sub}${go ? (fd.length ? '' : ' ‹') : ''}</small>` : ''}${go ? '</button>' : '</span>'}${box(p, p.h[0], d, ro)}</div>`;
      if (!fd.length) return h;
    } else if (!p && !fd.length) return `<button type="button" class="orow" data-act="mfopen" data-m="${esc(q.id)}"><span class="orb"><b dir="ltr">${esc(q.n)}${bd}</b><span class="ort">${say}</span></span><span class="ord">‹</span></button>`;
    else {
      const c = p ? count(p, d) : null;
      h = `<button type="button" class="orow${open ? ' oropen' : ''}" ${attr}><span class="orb"><b dir="ltr">${esc(it.n)}${bd}</b>${say ? `<span class="ort">${say}</span>` : ''}</span>${c ? `<span class="ord"><b dir="ltr"${open ? ' data-mc="row"' : ''}>${c.f}/${c.n}</b><small>ضغوط</small></span>` : ''}${chev}</button>`;
      if (open && p) {
        const V = X().V, sel = isBox(p) && PBOX_().on(a.id, V.mt) ? V.mt : '', l = lines(p, d);
        in1 = (isBox(p) ? PBOX_().strip(sel, d, `${l.f}/${l.n}`) : '') + (sel ? PBOX_().view(sel, d) : p.h.map(x => `<div class="irow"><span class="nm">${X().ptAr(x) ? esc(X().ptAr(x)) : x ? `Header ${esc(x)}` : 'الضغط'}</span>${box(p, x, d, ro)}</div>`).join(''));
      }
    }
    if (!open) return h;
    const btns = (draw ? `<button class="btn sm pen" data-act="mfopen" data-m="${esc(q.id)}">الرسمة</button>` : '') + (n ? `<button class="btn sm" data-act="mfopen" data-m="${esc(q.id)}" data-t="wells">الآبار (${n.n})</button>` : '') + (p ? `<button class="btn sm wa2" data-act="pimg" data-p="${esc(p.id)}" aria-label="ابعت ${esc(p.n)}">${X().ic('share')} ابعته</button>` : '');
    return h + `<div class="orin oropen">${in1}<div class="btns orbt">${btns}</div>${fd.length ? `<p class="orfh">بيدخل عليه</p>${fd.map(g => feed(g, a, B)).join('')}` : ''}</div>`;
  }
  const feed = (g, a, B) => `<button type="button" class="mprow orf" data-act="mfopen" data-m="${esc(g.q.id)}"><span class="nm">${ltr(g.q.n + (g.hs.length ? ' · ' + g.hs.join(' + ') : ''))}<small>${run(B.n(g.q.id, g.hs))}${g.q.a !== a.id ? ' · ' + esc((X().areaOf(g.q.a) || {}).n || '') : ''}</small></span><span class="qv"><small>${g.lines ? (g.lines === 2 ? 'خطين' : g.lines + ' خطوط') : ltr(g.say)}</small></span></button>`;
  const alone = (aid, B) => X().WELLS.filter(w => w.a === aid && !/^W(IW|SW|TU)$/.test(w.t) && !B.P[w.id]);
  function view(a, d) {
    const A = X(), ro = A.editable() ? '' : 'disabled', H = hidden(a.id), B = eng() && MP() && SD().mman ? board() : null, G = groups(a.id).map(g => ({ n: g.n, i: g.i.filter(x => !H.has(x.id) && (x.p || B)) })).filter(g => g.i.length);
    if (!items(a.id).length) return '<p class="empty">مفيش نقط ضغط في المنطقة دي</p>';
    let h = `<div class="orh"><b>المانيفولدات</b>${A.isAdmin() ? `<button class="btn sm" data-act="mlord" data-a="${esc(a.id)}">${A.ic('list')} رتّب</button>` : ''}</div>`;
    h += G.map(g => `<section class="sec orsec"><h3>${esc(g.n)}</h3>${g.i.map(x => row(x, a, d, ro, B)).join('')}</section>`).join('') || '<p class="empty">كل المانيفولدات مخفية</p>';
    if (G.some(g => g.i.some(x => x.p))) h += `<button class="btn wa2 wide" style="margin-top:12px" data-act="pimg">${A.ic('share')} ابعت المانيفولد صورة</button>`;
    const l = B ? alone(a.id, B) : []; if (l.length) h += `<button class="btn wide" style="margin-top:8px" data-act="mplist" data-a="${esc(a.id)}">آبار من غير مانيفولد (${l.length})</button>`;
    return h;
  }

  // ---------------- the admin arranges them ----------------
  const LEN = 30;
  // the arrangement of an area written whole, from what is on the screen; an emptied group goes, a new one stays till it has something
  function put(aid, what, fn) {
    const G = groups(aid), H = hidden(aid); if (!X().isAdmin() || fn(G, H) === false) return false; const nw = X().V.mln;
    root.ADMX.tbSet(x => { x.mf = Object.assign({}, x.mf); x.mf[aid] = { g: G.filter(g => g.i.length || g.n === nw).map(g => ({ n: g.n, i: g.i.map(y => y.id) })), h: [...H] }; }, `${what} · ${(X().areaOf(aid) || {}).n || aid}`); return true;
  }
  // one step up or down: in its group, then to the end (or the head) of the one beside it
  function move(aid, id, dir) {
    return put(aid, 'ترتيب المانيفولدات', G => {
      const k = G.findIndex(g => g.i.some(x => x.id === id)); if (k < 0) return false; const l = G[k].i, i = l.findIndex(x => x.id === id), j = i + dir;
      if (j >= 0 && j < l.length) { [l[i], l[j]] = [l[j], l[i]]; return true; } const to = G[k + dir]; if (!to) return false; const [x] = l.splice(i, 1); if (dir < 0) to.i.push(x); else to.i.unshift(x);
    });
  }
  const hide = (aid, id) => put(aid, 'إظهار وإخفاء مانيفولد', (G, H) => { if (!items(aid).some(x => x.id === id)) return false; if (H.has(id)) H.delete(id); else H.add(id); });
  // a group's name (was = its name now, '' = a new group, at the head)
  function name(aid, was, text) {
    const n = String(text || '').replace(/\s+/g, ' ').trim().slice(0, LEN); if (!n) { X().toast('اكتب اسم المجموعة'); return false; } if (n === was) { X().closeModal(); return false; }
    if (groups(aid).some(g => g.n === n)) { X().toast('فيه مجموعة بالاسم ده'); return false; } if (!was) X().V.mln = n; else if (X().V.mln === was) X().V.mln = n;
    return put(aid, was ? 'اسم مجموعة مانيفولدات' : 'مجموعة مانيفولدات جديدة', G => { if (!was) { G.unshift({ n, i: [] }); return true; } const g = G.find(y => y.n === was); if (!g) return false; g.n = n; });
  }
  function order() {
    const A = X(), aid = A.V.a, a = A.areaOf(aid); if (!A.isAdmin() || !a) return A.top('ترتيب المانيفولدات', '', 'home') + '<main class="wrap"><p class="empty">للأدمن بس</p></main>' + A.tabs('home');
    const G = groups(aid), H = hidden(aid), last = G.length - 1;
    let h = `<header class="top slim"><div class="wrap"><button class="ib" data-act="mlback" aria-label="رجوع">${A.ic('back')}</button><div class="tt"><h1>ترتيب المانيفولدات</h1><div class="sub">${esc(a.n)}</div></div></div></header><main class="wrap"><p class="mute" style="margin:12px 2px 0">↑ و↓ بينقلوا المانيفولد جوه المجموعة، وللمجموعة اللي جنبها. الترتيب شكل بس: مبيغيّرش مكان بير ولا أي رقم، وبيوصل للكل.</p>`;
    G.forEach((g, k) => {
      h += `<section class="sec orsec"><h3><span>${esc(g.n)}</span><button class="btn sm" data-act="mlname" data-v="${esc(g.n)}">✎ الاسم</button></h3>${g.i.map((x, i) => { const off = H.has(x.id), b = (act, dis, t, s) => `<button class="ib3" data-act="${act}" data-k="${esc(x.id)}" ${dis ? 'disabled' : ''} aria-label="${t}">${s}</button>`;
        return `<div class="tbrow${off ? ' off' : ''}"><span class="nm">${ltr(x.n)}</span>${b('mlup', !k && !i, 'لفوق', '↑')}${b('mldn', k === last && i === g.i.length - 1, 'لتحت', '↓')}<button class="btn sm${off ? '' : ' pen'}" data-act="mlhide" data-k="${esc(x.id)}">${off ? 'مخفي' : 'ظاهر'}</button></div>`; }).join('') || '<p class="empty">فاضية. انقل ليها مانيفولد بـ ↑ من المجموعة اللي تحتها</p>'}</section>`;
    });
    return h + '<button class="btn wide" style="margin-top:12px" data-act="mlname" data-v="">+ مجموعة جديدة</button></main>' + A.tabs('home');
  }
  function nameBox(was) { X().modal(`<h3>${was ? 'اسم المجموعة' : 'مجموعة جديدة'}</h3><input class="in" id="mlnm" maxlength="${LEN}" value="${esc(was)}" autocomplete="off"><div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="mlnok" data-v="${esc(was)}">حفظ</button></div>`); }

  function click(b) {
    const A = X(), a = b.dataset.act, V = A.V, k = b.dataset.k;
    if (a === 'mlopen') { V.mpo = b.dataset.v; delete V.mt; return A.still(b, A.render); }
    if (a === 'mlback') return A.go('area', { a: V.a, tab: 'press' });
    if (!A.isAdmin()) return;
    if (a === 'mlord') return A.go('mford', { a: b.dataset.a });
    if (a === 'mlup' || a === 'mldn') return A.still(b, () => move(V.a, k, a === 'mlup' ? -1 : 1));
    if (a === 'mlhide') return A.still(b, () => hide(V.a, k));
    if (a === 'mlname') return nameBox(b.dataset.v || '');
    if (a === 'mlnok') return name(V.a, b.dataset.v || '', ($('#mlnm') || {}).value);
  }
  if (root.document && document.addEventListener) document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-act]'); if (b && /^ml(open|back|ord|up|dn|hide|name|nok)$/.test(b.dataset.act)) click(b); });
  root.MLIST = { view, order, total, counts, lines, groups, items, hidden, into, goesTo, move, hide, name, click };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MLIST;
})(typeof window !== 'undefined' ? window : globalThis);
