/* «تحديث من التقارير»: the morning's production and engineering reports against the app, for the engineer and the admin.
   What the files say is worked out in rep.js (REP.plan); this file asks and draws, and data/repo_config.js writes.
   A report changes one day only, the production day before its date, and nothing of a well by itself: every difference in the hours, the state or the
   target stands as the app has it until he takes the report's, one by one or all together. A well that is stopped in one of the two and running in
   the other is a question of its own when he takes the report's hours: still down, or back?
   Approved, it is kept with what was there before it (rec.un), and one button puts all of it back.
   And «تقرير الإنتاج»: the report of the day, built on the last one that was uploaded (repday.js), with its wells and the new ones that have no row in it.
   RP: the files being read; RF: what he picked for the day's report. The app gives X (window.APPX). */
(function (root) {
  'use strict';
  const X = () => root.APPX, L = root.L, REP = root.REP, $ = s => document.querySelector(s), esc = s => X().esc(s), ltr = s => `<bdi dir="ltr">${esc(s)}</bdi>`;
  const H = () => X().S.cfg.prodDayStart, AR = t => X().TYPE_AR[t] || t;
  const num = v => REP.num(v), cnt = (n, one, two, many) => n === 1 ? one : n === 2 ? two : `${n} ${n > 10 ? many[1] : many[0]}`;
  const wells = n => cnt(n, 'بير واحد', 'بيرين', ['آبار', 'بير']);
  // { busy } | { err } | { files, day, plan, ty: { well: its new type }, hs: { well: 'rep' | 'own' | hours }, nw: { well: 'down' | 'up' }, tp: { well: 1 } }
  let RP = null;

  // ================= reading the files, and what they come to =================
  // the gas wells of the newest engineering report the app has (a production report writes them SI)
  const gasWells = () => { const E = X().S.eng || {}, ds = Object.keys(E).sort(); for (let i = ds.length - 1; i >= 0; i--) if ((E[ds[i]].gw || []).length) return E[ds[i]].gw; return []; };
  function replan() {
    const A = X(), S = A.S, fix = Object.keys((S.hfix || {})[RP.day] || {}).map(id => [id, L.hfixOf(S, RP.day, id)]).filter(x => x[1] !== undefined);
    RP.plan = REP.plan({ files: RP.files, wells: A.WELLS, alias: A.SEED.alias, dt: S.dt, day: RP.day, L, h: H(), now: Date.now(), today: A.curDay(), ty: RP.ty, hs: RP.hs, nw: RP.nw, tp: RP.tp,
      tests: S.tests, gasw: gasWells(), engD: Object.keys(S.eng || {}).sort().pop(), hfix: Object.fromEntries(fix) });
  }
  const start = (files, day) => { RP = { files, day, ty: {}, hs: {}, nw: {}, tp: {} }; replan(); };
  async function read(list) {
    const fl = [...(list || [])]; if (!fl.length) return; RP = { busy: 1 }; X().render();
    try {
      const files = []; for (const f of fl) { const sh = await root.XL.read(new Uint8Array(await f.arrayBuffer())), x = REP.extract(sh, f.name); if (x.kind === 'oil') try { x.base = baseOf(sh, f.name); } catch (e) { X().logErr('report base: ' + (e && e.message || e)); } files.push(x); }
      const ok = files.filter(f => f.kind !== 'other'); if (!ok.length) throw new Error('مفيش فيها جدول آبار (WELL NAME) البرنامج يعرفه');
      const d = ok.filter(f => f.kind === 'oil').concat(ok).map(f => f.date).filter(Boolean)[0];
      start(ok, d ? L.addDays(d, -1) : L.addDays(X().curDay(), -1));   // the report of a morning is of the day before it
    } catch (e) { RP = { err: 'مقدرتش أقرا الملف: ' + (e && e.message || e) }; X().logErr('report: ' + (e && e.message || e)); }
    X().render();
  }
  /* the type a report gives a well it has and the app does not: its status word, else where it is (the water flood injectors and source wells, the
     engineering report's gas wells); '' when it does not say */
  function typeOf(r) {
    const st = String(r.st || '').trim().toUpperCase(), sh = String(r.sheet || '');
    if (/^G\s*\/\s*L$|^GL$|GAS\s*LIFT/.test(st)) return 'GL'; if (/^ESP$/.test(st)) return 'ESP'; if (/^SRP$|^ROD/.test(st)) return 'SRP';
    if (/^INJ/.test(st)) return 'WIW'; if (/^WSW$/.test(st)) return 'WSW'; if (/^(LIFT|P\.?\s*L)$/.test(st)) return 'PL'; if (/^(NF|N\.F|G\.?\s*W)$/.test(st)) return 'NF';
    if (/water\s*flood/i.test(sh)) return (r.cols || []).includes('req') ? 'WIW' : 'WSW';
    if (r.gt || /gas\s*wells/i.test(sh)) return 'NF';
    return '';
  }

  // ================= the words =================
  const it = (w, x) => ({ i: w.id, n: w.n, x: x || '' });
  const when = (t, day) => { const d = new Date(t); return (day && L.prodDay(t, H()) === day ? '' : `${d.getDate()}/${d.getMonth() + 1} `) + X().hmA(t); };
  const TB = { gas: 'في شيت الـ Gas Lift', water: 'في جدول آبار المية', oil: 'في جدول آبار الزيت' };
  const typeWhy = a => `في البرنامج ${AR(a.from)} · ${a.why === 'table' ? TB[REP.tableOf(a.r)] : 'في التقرير'}: ${a.r.st || '—'}`;
  const twice = d => d.rows ? 'مرتين في التقرير: ' + d.rows.map(r => `${r.st}${num(r.hrs) != null ? ' ' + root.L.hrsWord(num(r.hrs)) : ''}`).join(' و') : `التارجت في التقرير مرتين: ${d.v.join(' و')}`;
  const says = q => q.r.rig ? 'على الحفار ' + ltr(q.r.rig) : [ltr(q.r.st || '—'), root.L.hrsWord(q.rep), q.r.cause ? ltr(q.r.cause) : ''].filter(Boolean).join(' · ');   // (html: each English word by itself, or the line reads backwards)
  // what the app has of the well that day: its stops, and when a technician read it (that day and the day after)
  function appSays(w, day) {
    const S = X().S, [s0, e0] = L.dayWindow(day, H()), fx = L.hfixRec(S, day, w.id), open = L.openEvent(S.dt, w.id);
    const evs = S.dt.filter(e => e.w === w.id && e.s < e0 && (e.e == null || e.e > s0)).sort((a, b) => a.s - b.s), out = [];
    if (fx) out.push(`ساعاته اتعدلت من تقرير قبل كده`);
    else if (open && open.s < e0) out.push(`واقف من ${when(open.s, day)}${open.r && open.r !== 'SI' ? ' · ' + open.r : ''}`);
    else out.push(evs.length ? evs.map(e => `وقف من ${when(Math.max(e.s, s0), day)} لـ ${when(e.e, day)}`).join('، ') : 'شغال اليوم كله');
    for (const d of [day, L.addDays(day, 1)]) { const r = S.days[d] && (S.days[d].r || {})[w.id]; if (r && r.t && r.v && L.isDone(r)) out.push(`قراية ${when(r.t, day)}${L.toNum(r.v.SIP) != null ? ' (مقفول)' : ''}`); }
    return out.join(' · ');
  }

  // ================= the report that is kept =================
  function record(P) {
    const A = X(), u = A.me(), hl = (q, x) => `التقرير ${root.L.hrsWord(q.rep)} · البرنامج ${q.app}${x || ''}${q.r.cause ? ' · ' + q.r.cause : ''}`, tl = c => `التارجت: ${c.a || '—'}`;
    return { day: P.day, files: RP.files.map(f => f.name), date: RP.files.map(f => f.date).filter(Boolean).sort().pop() || '', by: A.S.me, byn: u ? u.name : '', t: Date.now(), stale: P.stale ? 1 : 0,
      close: P.close.map(c => it(c.w, `من ${L.stamp(c.from)}${c.r.cause ? ' · ' + c.r.cause : ''}`)), running: P.running.map(c => it(c.w, `كان واقف من ${L.stamp(c.e.s)} · اشتغل ${L.stamp(c.at)}`)),
      hrt: P.hrs.filter(q => q.v != null).map(q => it(q.w, hl(q, ` · بقت ${q.v}`))), hrk: P.hrs.filter(q => q.v == null).map(q => it(q.w, hl(q) + (q.cf ? ' · ' + q.cf : ''))),
      tg: P.tg.filter(c => c.on).map(c => it(c.w, `${tl(c)} ← ${c.b || '—'}`)), tgk: P.tg.filter(c => !c.on).map(c => it(c.w, `البرنامج ${c.a || '—'} · التقرير ${c.b || '—'}`)),
      hidRun: P.hidRun.map(c => it(c.w, `${root.L.hrsWord(num(c.r.hrs))} · ${c.r.st}`)),
      types: P.ask.map(a => it(a.w, `${typeWhy(a)} · ${a.set ? 'اتغير لـ ' + AR(a.set) : 'متغيرش، فضل ' + AR(a.from)}`)),
      dup: P.dup.map(d => it(d.w, twice(d))), xd: P.xd.map(d => it(d.w, d.x)), xdate: P.xdate || null, tgs: P.tgs || null, nt: P.tests.length, gskip: P.gasSkip || 0, gwarn: gwarn(P) ? 1 : 0, defm: P.defm, eng: P.eng ? P.eng.d : null,
      miss: P.miss.map(missing), absent: P.absent.map(w => it(w)) };
  }
  const missing = r => { const t = typeOf(r), g = t === 'WIW' && num(r.req) > 0 ? num(r.req) : null; return Object.assign({ n: String(r.n).trim(), x: r.st || '', t }, g ? { g } : {}); };
  const gwarn = P => RP.files.some(f => f.kind === 'oil') && !RP.files.some(f => f.kind === 'eng') && !P.gas;

  function approve() {
    const A = X(); if (!RP || !RP.plan || !A.canWells()) return; replan();
    const P = RP.plan, own = P.hrs.find(q => RP.hs[q.w.id] === 'own');
    if (own) { A.toast(`اكتب ساعات ${own.w.n}، أو اختار البرنامج أو التقرير`); return jump(own.w.id); }
    if (P.need.length) { A.toast(`${P.need[0].w.n}: لسه واقف ولا رجع اشتغل؟`); return jump(P.need[0].w.id); }
    const rec = record(P), lab = rec.date || P.day, ids = P.close.map(() => A.uid()), un = root.REPO.config.repBefore(P, ids);
    const by = { by: A.S.me, byn: rec.byn, t: Date.now() };
    for (const a of P.ask) if (a.set) A.setEdit(a.w.id, 't', a.set);
    root.REPO.config.repResults(P, by, { lab, s0: L.dayWindow(P.day, H())[0], ids, today: A.curDay() });   // the tests, the engineers' sheet, the stops closed and ended
    for (const c of P.tg) if (c.on) A.setEdit(c.w.id, c.f, c.b || 0, 1);
    root.REPO.config.repSave(P, rec, by, { lab, un, ordFile: (RP.files.find(f => f.kind === 'oil') || {}).name || '' });   // the hours of the day, the report
    const oil = RP.files.find(f => f.kind === 'oil' && f.base && !f.base.err); if (oil && keepBase(oil.base, oil.name)) RF = null;   // the next day's report is built on this one
    A.save(); RP = null; A.V.rpd = P.day; A.rebuildWells(); A.render(); root.scrollTo(0, 0); root.SYNC.run(false);
    A.toast(rec.hrt.length || rec.tg.length || rec.close.length || rec.running.length ? 'اتعمد: اتغير اللي اخترته بس' : 'اتحفظ التقرير، ومفيش بير اتغير');
  }

  // ================= the page before he approves =================
  const seg = (act, w, opts) => `<div class="tg2${opts[0][3] == null ? '' : ' tgn'}">${opts.map(([v, on, small, big]) => `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${!!on}" data-act="${act}" data-w="${esc(w)}" data-t="${v}"><span>${small}</span>${big == null ? '' : `<b>${esc(String(big))}</b>`}</button>`).join('')}</div>`;
  const all = (k, on) => `<div class="tg2 rpall"><button type="button" class="${on === 0 ? 'on' : ''}" aria-pressed="${on === 0}" data-act="rpall" data-k="${k}" data-t="0">سيب الكل</button><button type="button" class="${on === 1 ? 'on' : ''}" aria-pressed="${on === 1}" data-act="rpall" data-k="${k}" data-t="1">خد الكل</button></div>`;
  function hourRow(q, P) {
    const id = q.w.id, p = RP.hs[id], own = typeof p === 'number' || p === 'own', by = q.cf && q.cf.startsWith('الإنتاج') ? 'تقرير الهندسية' : 'التقرير';
    const c = P.close.find(x => x.w.id === id), r = P.running.find(x => x.w.id === id);
    return `<div class="rask" data-rq="${esc(id)}"><div class="nm">${ltr(q.w.n)}${q.cf ? ' <span class="tag att">التقريرين مختلفين</span>' : ''}<small>${by}: ${says(q)}</small>${q.cf ? `<small>${esc(q.cf)}</small>` : ''}<small>البرنامج: ${esc(appSays(q.w, P.day))}</small></div>
      ${seg('rphs', id, [['app', !p, 'سيب البرنامج', root.L.hrsWord(q.app)], ['rep', p === 'rep', 'خد التقرير', root.L.hrsWord(q.rep)], ['own', own, 'اكتب رقم', typeof p === 'number' ? root.L.hrsWord(p) : '…']])}
      ${own ? `<div class="rphn"><input class="in" inputmode="numeric" data-rphn="${esc(id)}" value="${typeof p === 'number' ? p : ''}" placeholder="من 0 لـ 24" aria-label="ساعات تشغيل ${esc(q.w.n)}"><span class="mute">ساعة تشغيل</span></div>` : ''}
      ${q.ask && q.v != null ? `<div class="rnow${q.now ? '' : ' ask'}"><p>${q.ask === 'down' ? 'التقرير كاتبه واقف في آخر اليوم، والبرنامج شايفه شغال دلوقتي. هو دلوقتي:' : 'التقرير كاتبه شغال، والبرنامج شايفه لسه واقف. هو دلوقتي:'}</p>${seg('rpnw', id, [['down', q.now === 'down', 'لسه واقف'], ['up', q.now === 'up', 'رجع اشتغل']])}${c ? `<small>هيتسجل واقف من ${esc(when(c.from))}</small>` : r ? `<small>الوقفة هتخلص ${esc(when(r.at))}</small>` : ''}</div>` : ''}</div>`;
  }
  // what approving changes, in words; the button under it says the same thing in one word
  function sumHtml(P) {
    const li = [], nm = l => l.length <= 8 ? ': ' + l.map(c => ltr(c.w.n)).join('، ') : '', took = P.hrs.filter(q => q.v != null), tg = P.tg.filter(c => c.on), ty = P.ask.filter(a => a.set);
    if (took.length) li.push(`ساعات يوم ${esc(dm(P.day))} في ${wells(took.length)}${nm(took)}`);
    if (P.close.length) li.push(`هيتسجل واقف لحد دلوقتي ${wells(P.close.length)}${nm(P.close)}`);
    if (P.running.length) li.push(`هيرجع شغال ${wells(P.running.length)}${nm(P.running)}`);
    if (tg.length) li.push(`تارجت ${wells(tg.length)}${nm(tg)}`);
    if (ty.length) li.push(`نوع ${wells(ty.length)}${nm(ty)}`);
    const auto = [P.tests.length ? cnt(P.tests.length, 'تست واحد', 'تستين', ['تستات', 'تست']) : '', P.eng ? 'جدول الـ Rig & Rigless' : ''].filter(Boolean);
    return `${li.length ? `<ul class="rl">${li.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p style="margin:0 0 8px">مفيش بير هيتغير فيه حاجة. التقرير بيتحفظ للمقارنة بس.</p>'}
      ${auto.length ? `<p class="mute" style="margin:0 0 8px">وبيتحدّث لوحده: ${auto.join(' و')}. دول معلومات من التقرير بس، ومبيغيروش حالة بير ولا ساعاته.</p>` : ''}
      ${P.need.length ? `<button type="button" class="linkbtn rneed" data-act="rpjump" data-w="${esc(P.need[0].w.id)}">لسه واقف ولا رجع؟ ناقص إجابة ${wells(P.need.length)}</button>` : ''}`;
  }
  const dm = d => `${+d.slice(8)}/${+d.slice(5, 7)}`;
  function preview() {
    const P = RP.plan, A = X(), date = RP.files.filter(f => f.kind === 'oil').concat(RP.files).map(f => f.date).filter(Boolean)[0], next = L.addDays(P.day, 1);
    const free = P.hrs.filter(q => !q.cf), hAll = P.hrs.every(q => !RP.hs[q.w.id]) ? 0 : free.length && free.every(q => RP.hs[q.w.id] === 'rep') ? 1 : -1, tAll = P.tg.every(c => !c.on) ? 0 : P.tg.every(c => c.on) ? 1 : -1;
    const chip = (n, t, cls) => n ? `<span class="chip ${cls || ''}"><b>${n}</b> ${t}</span>` : '';
    let h = `<div class="card"><h3 style="margin:0 0 4px">تقرير ${esc(A.arDay(date || next))}</h3><p style="margin:0">بيعدّل يوم الإنتاج <b>${esc(A.arDay(P.day))}</b> بس: من ${H()} الصبح لـ ${H()} الصبح اللي بعده.</p><p class="mute" style="margin:4px 0 0">${RP.files.map(f => ltr(f.name)).join('، ')} <button type="button" class="linkbtn rother" data-act="repfile">غيّر الملفات</button></p>
      <label class="lab" style="margin-top:10px">يوم الإنتاج <em>(لو غلط غيّره)</em></label><input class="in" type="date" id="rpday" value="${P.day}" max="${A.curDay()}">`;
    if (P.open) h += `<div class="banner" style="margin-top:10px">يوم ${dm(P.day)} لسه مخلصش (بيقفل ${H()} الصبح)، فالساعات متقارنتش. ارفع التقرير تاني بعد ما يقفل.</div>`;
    if (P.stale) h += `<div class="banner" style="margin-top:10px">التقرير ده عن يوم قديم: بيعدّل ساعات اليوم ده بس، ومبيغيرش حالة أي بير دلوقتي.</div>`;
    if (gwarn(P)) h += `<div class="banner" style="margin-top:10px">تقرير الإنتاج بيكتب آبار الغاز SI حتى لو شغالة، والبرنامج لسه معندوش قايمة آبار الغاز. ارفع معاه تقرير الهندسية.</div>`;
    { const x = RP.files.find(f => f.base && f.base.err); if (x) h += `<div class="banner" style="margin-top:10px">شكل تقرير الإنتاج اتغير عند ${ltr(x.base.err)}، فتقرير بكرة هيتبني على اللي قبله لحد ما شكله يتظبط في البرنامج.</div>`; }
    if (P.xdate) h += `<div class="banner" style="margin-top:10px">تقرير الهندسية بتاريخ ${esc(dm(P.xdate.eng))} وتقرير الإنتاج بتاريخ ${esc(dm(P.xdate.oil))}: مش نفس اليوم، فمتقارنوش ببعض.</div>`;
    if (P.tgs && P.tgs.old) h += `<div class="banner" style="margin-top:10px">تقرير الهندسية ده بتاريخ ${esc(dm(P.tgs.d))}، والبرنامج عنده أحدث منه (${esc(dm(P.tgs.old))})، فتارجت الـ Gas Lift مش معروض.</div>`;
    h += `<div class="rchips">${chip(P.hrs.length, 'فرق في الساعات أو الحالة', 'w')}${chip(P.tg.length, 'فرق في التارجت', 'w')}${chip(P.ask.length, 'نوعه مختلف', 'w')}${P.open || P.hrs.length ? '' : '<span class="chip up">الساعات والحالة زي البرنامج</span>'}</div></div>`;
    if (P.ask.length) h += `<section class="sec rsec w"><h3>نوعه في التقرير غير البرنامج: اتغير؟ <small>${P.ask.length}</small></h3>
      <p class="mute rnote">طول ما النوع متغيرش، أرقام البير من الجدول ده مش بتتاخد.</p>${P.ask.map(a => `<div class="rask"><div class="nm">${ltr(a.w.n)}<small>${esc(typeWhy(a))}</small></div>
      <div class="tg2"><button type="button" class="${a.set ? '' : 'on'}" data-act="rpty" data-w="${esc(a.w.id)}" data-t="">متغيرش · ${esc(AR(a.from))}</button>${a.ty ? `<button type="button" class="${a.set ? 'on' : ''}" data-act="rpty" data-w="${esc(a.w.id)}" data-t="${esc(a.ty)}">اتغير لـ ${esc(AR(a.ty))}</button>` : ''}</div>
      ${a.ty ? '' : '<p class="mute" style="margin:6px 0 0">لو اتغير، غيّره من بيانات البير.</p>'}</div>`).join('')}</section>`;
    if (P.hrs.length) h += `<section class="sec rsec w"><h3>الساعات والحالة يوم ${dm(P.day)} <small>${P.hrs.length}</small></h3>
      <p class="mute rnote">اللي تاخده من التقرير بيبقى ساعات البير في اليوم ده بس. ووقفات الفني مبتتمسحش.</p>${P.hrs.length > 1 ? all('h', hAll) : ''}${P.hrs.map(q => hourRow(q, P)).join('')}</section>`;
    if (P.tg.length) h += `<section class="sec rsec w"><h3>التارجت <small>${P.tg.length}</small></h3><p class="mute rnote">الحقن من تقرير الإنتاج، والـ Gas Lift من آخر تست في تقرير الهندسية.</p>${P.tg.length > 1 ? all('t', tAll) : ''}${P.tg.map(c => `<div class="rask rtg"><div class="nm">${ltr(c.w.n)}<small>${c.w.t === 'WIW' ? 'BWPD' : 'MMSCFD'}</small></div>${seg('rptp', c.w.id, [['', !c.on, 'البرنامج', c.a || '—'], ['1', c.on, 'التقرير', c.b || '—']])}</div>`).join('')}</section>`;
    h += `<div class="card rsum"><h3 style="margin:0 0 6px">اللي هيتغير لما تعتمد</h3><div id="rpsum">${sumHtml(P)}</div><div class="btns" style="margin-top:12px"><button class="btn" data-act="repclear">إلغاء</button><button class="btn pen" data-act="repok">اعتمد</button></div></div>`;
    // for his information: nothing here changes anything
    const list = (t, a, sub) => a.length ? `<details class="acc rinf"><summary><span class="act"><b>${t} (${a.length})</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="chev">${A.ic('chev')}</span></summary><div class="accb">${a.map(x => `<button class="wrow" data-act="well" data-w="${esc(x.i)}"><span class="wn">${esc(x.n)}</span><span class="ws">${esc(x.x)}</span><span class="wm"></span></button>`).join('')}</div></details>` : '';
    const miss = P.miss.map(missing);
    if (miss.length) h += `<section class="sec rsec"><h3>في التقرير ومش في البرنامج <small>${miss.length}</small></h3><p class="mute rnote">لو ده بير جديد دوس «ضيفه»: الاسم والنوع جايين من التقرير، وانت تكمل المنطقة ومكانه في الطريق.</p>${miss.map(missRow).join('')}</section>`;
    h += list('مكرر في التقرير بحالتين أو رقمين', P.dup.map(d => it(d.w, twice(d)))) + list('فروق بين الإنتاج والهندسية', P.xd.map(d => it(d.w, d.x))) + list('شغالين في التقرير ومخفيين عن الفنيين', P.hidRun.map(c => it(c.w, `${root.L.hrsWord(num(c.r.hrs))} · ${c.r.st}`)), 'هتتسأل عليهم بعد ما تعتمد') + list('ظاهرين للفنيين ومش في التقرير', P.absent.map(w => it(w)));
    if (P.gasSkip) h += `<p class="mute">آبار الغاز حالتها من تقرير الهندسية بس، فمتقارنتش بتقرير الإنتاج.</p>`;
    if (P.tgs && (P.tgs.miss || []).length) h += `<p class="mute">ملهمش تارجت جاز في تقرير الهندسية: ${ltr(P.tgs.miss.join(', '))}.</p>`;
    return h;
  }
  const missRow = x => `<div class="irow"><span class="nm">${ltr(x.n)}<small>${esc(x.x)}${x.t ? ' · ' + esc(x.t) : ''}</small></span><button class="btn sm" data-act="repadd" data-n="${esc(x.n)}" data-t="${esc(x.t || '')}" data-g="${x.g || ''}">ضيفه</button></div>`;

  // ================= a report that was approved =================
  // (hrs, xs, keep and hidStop: the reports approved before 0.6.60, which closed and opened wells by themselves)
  const LISTS = [['close', 'اتسجلوا واقفين', 'dn'], ['running', 'رجعوا شغالين', 'up'], ['hrt', 'ساعات اليوم ده اتعدلت', ''], ['tg', 'اتحدّث التارجت', ''], ['types', 'النوع مختلف', 'w'], ['hrk', 'ساعات مختلفة وفضلت زي البرنامج', 'w'], ['hrs', 'ساعات التشغيل مختلفة', 'w'], ['tgk', 'تارجت مختلف وفضل زي البرنامج', 'w'],
    ['hidRun', 'شغالين في التقرير ومخفيين عن الفنيين', 'w'], ['dup', 'مكرر في التقرير بحالتين أو رقمين', 'w'], ['xs', 'الإنتاج والهندسية مختلفين: واقف ولا شغال', 'w'], ['xd', 'فروق بين الإنتاج والهندسية', 'w'], ['keep', 'واقفين في التقرير ومتقفلوش', 'w'], ['miss', 'في التقرير ومش في البرنامج', ''], ['absent', 'ظاهرين للفنيين ومش في التقرير', '']];
  function saved(rec) {
    const n = k => (rec[k] || []).length, chip = (k, t, cls) => n(k) ? `<span class="chip ${cls || ''}"><b>${n(k)}</b> ${t}</span>` : '', A = X();
    let h = `<div class="card"><h3 style="margin:0 0 4px">تقرير يوم ${esc(A.arDay(rec.day))}</h3><p class="mute" style="margin:0">${(rec.files || []).map(ltr).join('، ')} · عمله ${esc(rec.byn || '')} ${esc(L.stamp(rec.t))}</p>
      <div class="rchips">${chip('close', 'اتسجلوا واقفين', 'dn')}${chip('running', 'رجعوا شغالين', 'up')}${chip('hrt', 'ساعات اتعدلت')}${chip('tg', 'تارجت')}${rec.nt ? `<span class="chip"><b>${rec.nt}</b> تست</span>` : ''}${rec.eng ? `<span class="chip">Rig & Rigless ${esc(dm(rec.eng))}</span>` : ''}${chip('hrk', 'ساعات فضلت زي البرنامج', 'w')}${chip('hrs', 'ساعات مختلفة', 'w')}${chip('tgk', 'تارجت فضل زي البرنامج', 'w')}</div>`;
    if (rec.xdate) h += `<div class="banner" style="margin-top:10px">تقرير الهندسية بتاريخ ${esc(rec.xdate.eng)} وتقرير الإنتاج بتاريخ ${esc(rec.xdate.oil)}: مش نفس اليوم، فمتقارنوش ببعض.</div>`;
    if (rec.tgs && rec.tgs.old) h += `<div class="banner" style="margin-top:10px">تقرير الهندسية ده بتاريخ ${esc(rec.tgs.d)}، والبرنامج كان عنده أحدث منه (${esc(rec.tgs.old)})، فتارجت الـ Gas Lift متغيرش.</div>`;
    if (rec.hidStop) h += `<p class="mute" style="margin:8px 0 0">ومن المخفيين عن الفنيين ${root.L.cntWord(rec.hidStop, 'بير واحد واقف', 'بيرين واقفين', 'آبار واقفة', 'بير واقف')} في التقرير، ومتقفلوش في البرنامج.</p>`;
    h += `<button class="btn wa wide" style="margin-top:12px" data-act="repshare" data-d="${rec.day}">${A.ic('share')} ابعت المقارنة</button>`;
    if (rec.un && A.canWells()) h += `<button class="btn wide" style="margin-top:8px" data-act="repundo" data-d="${rec.day}">رجّع كل اللي التقرير ده غيّره</button>`;
    h += '</div>';
    for (const [k, title, cls] of LISTS) {
      const a = rec[k] || []; if (!a.length) continue;
      if (k === 'miss' && A.canWells()) { h += `<section class="sec rsec"><h3>${title} <small>${a.length}</small></h3>${a.map(missRow).join('')}</section>`; continue; }
      h += `<section class="sec rsec ${cls}"><h3>${title} <small>${a.length}</small></h3>${a.map(x => x.i ? `<button class="wrow" data-act="well" data-w="${esc(x.i)}"><span class="wn">${esc(x.n)}</span><span class="ws">${esc(x.x)}</span><span class="wm"></span></button>` : `<div class="irow"><span class="nm">${esc(x.n)}<small>${esc(x.x)}</small></span></div>`).join('')}</section>`;
    }
    return h;
  }
  function view() {
    const A = X(), S = A.S, busy = RP && RP.busy, pick = '<input type="file" id="rpf" accept=".xls,.xlsx,.xlsm,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12" multiple hidden>';
    let h = A.top('تحديث من التقارير', 'المهندس والأدمن', 'settings') + '<main class="wrap">';
    if (RP && RP.plan) return h + pick + preview() + '</main>' + A.tabs('settings');
    h += `<div class="card">${pick}<ul class="rl"><li><b>تقرير الإنتاج</b> ${ltr('AG OIL REPORT')}: الساعات والحالة، وتارجت آبار الحقن.</li><li><b>تقرير الهندسية</b> ${ltr('WD Dist Eng Activities')}: التستات، وتارجت الـ Gas Lift (${ltr('INJ. GAS')} بتاع آخر تست)، والآبار اللي على الحفار.</li></ul>
      <p style="margin:0 0 10px">تقرير الصبح بيعدّل اليوم اللي قبله بس، ومفيش حاجة بتتغير في بير غير اللي تختاره.</p>
      <button class="btn pen wide" data-act="repfile" ${busy ? 'disabled' : ''}>${A.ic('dl')} ${busy ? 'بيقرا الملفات…' : 'اختار الملفات'}</button><p class="mute" style="margin:8px 0 0">تقدر تختار الاتنين مع بعض.</p></div>`;
    if (RP && RP.err) h += `<div class="banner">${esc(RP.err)}</div>`;
    if (A.canWells() && root.AVP) h += root.AVP.banner();   // what the approved report left to ask (a new well, a hidden one that ran)
    const days = Object.keys(S.reps || {}).sort().reverse(), d = A.V.rpd && S.reps[A.V.rpd] ? A.V.rpd : days[0];
    if (d) {
      if (days.length > 1) h += `<div class="stabs avt">${days.slice(0, 7).map(x => `<button class="stab ${x === d ? 'on' : ''}" data-act="go" data-v="rep" data-d="${x}">${dm(x)}</button>`).join('')}</div>`;
      h += saved(S.reps[d]);
      if (A.isAdmin()) h += `<div class="card"><h3 style="margin:0 0 4px">مسح التقارير</h3><p class="mute" style="margin:0 0 10px">بيتمسح التقرير والمقارنة بس، واللي اتغير منه بيفضل زي ما هو. عشان ترجّع اللي اتغير استعمل الزرار اللي فوق.</p>
        <div class="btns"><button class="btn" data-act="repdel" data-d="${d}">امسح تقرير يوم ${dm(d)}</button>${days.length > 1 ? `<button class="btn" data-act="repdel" data-d="old">امسح القديم كله (${days.length - 1})</button>` : ''}</div></div>`;
    }
    return h + '</main>' + A.tabs('settings');
  }

  // ================= putting it back, deleting, sending =================
  function undo(day) {
    const A = X(), rec = (A.S.reps || {})[day], un = rec && rec.un; if (!un || !A.canWells()) return;
    const n = k => Object.keys(un[k] || {}).length, li = [n('hf') ? `ساعات ${wells(n('hf'))}` : '', n('ev') ? `وقفات ${wells(n('ev'))}` : '', n('up') ? `${wells(n('up'))} يرجع واقف` : '', n('tg') ? `تارجت ${wells(n('tg'))}` : '', n('ty') ? `نوع ${wells(n('ty'))}` : '', n('wt') ? cnt(n('wt'), 'تست واحد', 'تستين', ['تستات', 'تست']) : ''].filter(Boolean);
    A.confirmBox(`ترجّع كل اللي تقرير يوم ${dm(day)} غيّره؟${li.length ? ` هيرجع: ${li.join('، ')}.` : ''} اللي حد عدّله بعد التقرير هيفضل زي ما هو. والتقرير نفسه هيتمسح، وتقدر ترفعه تاني.`, 'رجّع', () => {
      const left = [], WB = () => A.WBY, back = (k, M) => { for (const id in M || {}) { const [a, b] = M[id], w = WB()[id]; if (!w || String(w[k] || '') !== String(b || '')) left.push(id); else A.setEdit(id, k, a || (k === 'tg' ? 0 : ''), 1); } };
      back('tg', un.tg); back('t', un.ty);
      const nm = id => WB()[id] ? WB()[id].n : id, r = root.REPO.config.repUndo(day, { today: A.curDay(), name: nm });
      A.save(); A.V.rpd = null; A.rebuildWells(); A.render(); root.scrollTo(0, 0); root.SYNC.run(false);
      const names = [...new Set(left.concat(r.left))].map(nm);
      if (!names.length && !r.cut) return A.toast('رجع كل حاجة زي ما كانت قبل التقرير');
      A.modal(`<h3>رجع اللي التقرير غيّره</h3>${names.length ? `<p>ما عدا دول، عشان حد عدّلهم بعد التقرير: ${ltr(names.join(', '))}. راجعهم بنفسك.</p>` : ''}${r.cut ? '<p>التستات فضلت زي ما التقرير كتبها: كانت كتير على إنها تتحفظ.</p>' : ''}<div class="btns" style="margin-top:14px"><button class="btn pen" data-act="mclose">تمام</button></div>`);
    });
  }
  // the admin deletes saved reports (the report and its comparison); what was changed from them stays
  function del(which) {
    const A = X(); if (!A.isAdmin()) return;
    const days = Object.keys(A.S.reps || {}).sort().reverse(), l = which === 'old' ? days.slice(1) : days.filter(x => x === which); if (!l.length) return;
    A.confirmBox(l.length > 1 ? `تمسح ${root.L.cntWord(l.length, 'تقرير قديم', 'تقريرين قدام', 'تقارير قديمة', 'تقرير قديم')} ومقارناتهم؟ آخر تقرير (يوم ${dm(days[0])}) هيفضل.` : `تمسح تقرير يوم ${dm(l[0])} ومقارنته؟`, 'امسح', () => {
      root.REPO.config.delReports(l, A.curDay());
      A.save(); A.V.rpd = null; A.render(); root.SYNC.run(false); A.toast(l.length > 1 ? `اتمسح ${root.L.repsWord(l.length)}` : 'اتمسح التقرير');
    });
  }
  function text(rec) {
    const sec = (t, a) => a && a.length ? `\n\n*${t} (${a.length})*\n` + a.map(x => `- ${x.n}${x.x ? ' · ' + x.x : ''}`).join('\n') : '';
    return `مقارنة تقرير الإنتاج مع AG Survey\nيوم ${rec.day}${rec.date ? ' · تقرير ' + rec.date : ''}` + (rec.xdate ? `\n\nتقرير الهندسية (${rec.xdate.eng}) مش نفس يوم تقرير الإنتاج (${rec.xdate.oil})، فمتقارنوش.` : '') + LISTS.map(([k, t]) => sec(t, rec[k])).join('') + (rec.hidStop ? `\n\nومن المخفيين ${root.L.cntWord(rec.hidStop, 'بير واحد واقف', 'بيرين واقفين', 'آبار واقفة', 'بير واقف')} في التقرير.` : '');
  }

  // ================= «تقرير الإنتاج»: the day's report, ready on the last one that was uploaded (repday.js) =================
  let RF = null;   // { busy } | { err } | { name, base (of the file he picked), day (his own) }
  const DAY = () => root.REPDAY, seedDay = () => X().SEED.repday || null, FILES = '.xls,.xlsx,.xlsm,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12';
  // the last uploaded report: the file he picked just now, the one everybody has, or the one that came with the app; the newest of them
  function lastBase() { const s = seedDay(), a = DAY().join(X().S.cfg.rbs), l = [RF && RF.base, a, s && s.base].filter(Boolean); return RF && RF.base ? RF.base : l.sort((x, y) => x.d < y.d ? 1 : -1)[0] || null; }
  // the production day of the next report: the one after the last uploaded; an older or a newer one when he picks it
  function repDay(b) { const A = X(), t = A.curDay(); if (RF && RF.day) return RF.day; const d = b ? b.d : A.avDay(); return d > t ? t : d < L.addDays(t, -1) ? A.avDay() : d; }
  const answers = () => X().S.cfg.rnw || {};
  function work(day) {
    const A = X(), S = A.S, s = seedDay(), base = lastBase(), d = day || repDay(base); if (!s || !base) return { err: 'لسه مفيش تقرير مرفوع يتبني عليه' };
    const has = new Set(DAY().rowsIn(base).map(r => r.n.trim().toUpperCase())), add = Object.entries(answers()).filter(([id, x]) => x.a && A.WBY[id] && !has.has(A.WBY[id].n.toUpperCase())).map(([id, x]) => ({ k: x.k, n: A.WBY[id].n, after: x.after }));
    const o = { base, look: s.look, names: s.names, add, S, A: A.avList(), L, AV: root.AV, wells: A.WELLS, alias: A.SEED.alias, H: H(), now: Date.now(), rot: A.rotNow(), gasw: gasWells(), causes: (A.SEED.repx || {}).causes, day: d,
      mtk: S.cfg.mtk || A.SEED.mtk || null, fix: A.SEED.pmfix, pmail: A.SEED.pmail, net: A.wfNet(), testOf: w => (S.tests && S.tests[w.id]) || null };
    const r = DAY().make(o); if (r.err) return r; r.o = o; r.none = r.asked.filter(w => !answers()[w.id]); return r;
  }
  // the report a file has, as the base of the next one; null when it is not a production report (or its columns moved: err says which)
  function baseOf(sheets, name) { const s = seedDay(), d = REP.fileDate(name) || REPDATE(sheets); return s && d ? DAY().base(sheets, s.look, d) : null; }
  const REPDATE = sheets => { const x = REP.extract(sheets, 'x.xls'); return x.date || ''; };
  // kept for everybody when it is not older than the one they have
  function keepBase(b, name) { const A = X(), cur = DAY().join(A.S.cfg.rbs), s = seedDay(), old = [cur && cur.d, s && s.base && s.base.d].filter(Boolean).sort().pop() || ''; if (!b || b.err || b.d < old || !A.canPlan()) return false; root.REPO.config.setBase(DAY().split(b), name, A.curDay()); return true; }
  async function fillRead(list) {
    const A = X(), f = [...(list || [])][0]; if (!f) return; const day = RF && RF.day; RF = { busy: 1 }; A.render();
    try {
      const b = baseOf(await root.XL.read(new Uint8Array(await f.arrayBuffer())), f.name); if (!b) throw new Error('مش عارف تاريخ التقرير من اسمه ولا من جواه'); if (b.err) throw new Error('ده مش تقرير الإنتاج، أو شكله اتغير عند ' + b.err);
      const kept = keepBase(b, f.name); RF = kept ? (day ? { day } : null) : { base: b, name: f.name, day }; if (kept) { A.save(); root.SYNC.run(false); }
    } catch (e) { RF = { err: 'مقدرتش أقرا الملف: ' + (e && e.message || e) }; A.logErr('report base: ' + (e && e.message || e)); }
    A.render();
  }
  // the file of a day: { name, bytes, mime }, or { err }
  function dayFile(day) { const r = work(day); return r.err ? r : DAY().file(r, r.o); }
  async function fillSend(day) {
    const A = X(); let f; try { f = dayFile(day); if (!f.err) f = root.AVBOOK.zipped(f); } catch (e) { A.logErr('report day: ' + (e.message || e)); return A.toast('حصلت مشكلة في الملف: ' + (e.message || e)); }
    return f.err ? A.toast(f.err) : A.shareFile(f.name, f.bytes, f.mime);
  }
  const TAB = { wd: 'WELL DATA', wi: 'آبار الحقن', ws: 'آبار المصدر', mf: 'MANIFOLDS' };
  const fold = (t, small, body) => `<details class="acc rinf"><summary><span class="act"><b>${t}</b>${small ? `<small>${small}</small>` : ''}</span><span class="chev">${X().ic('chev')}</span></summary><div class="accb">${body}</div></details>`;
  // a well of the app the report has no row for: under which one?
  function askRow(w, b) {
    const k = DAY().tableOf(w), at = DAY().placeOf(b, w, L), rows = DAY().rowsIn(b).filter(r => r.k === k);
    return `<div class="rask" data-rn="${esc(w.id)}"><div class="nm">${ltr(w.n)} <span class="tag">${ltr(root.AV.RSTAT[w.t] || w.t)}</span><small>في البرنامج، وملوش صف في تقرير ${dm(b.d)}. نضيفه؟</small></div>
      <label class="lab">مكانه بعد</label><select class="in" data-rnat="${esc(w.id)}" dir="ltr">${rows.map(r => `<option${r.n === at ? ' selected' : ''}>${esc(r.n)}</option>`).join('')}</select>
      <div class="btns" style="margin-top:8px"><button class="btn" data-act="rnno" data-w="${esc(w.id)}">مش في التقرير</button><button class="btn pen" data-act="rnyes" data-w="${esc(w.id)}">ضيفه</button></div></div>`;
  }
  function fill() {
    const A = X(), busy = RF && RF.busy, pick = `<input type="file" id="rff" accept="${FILES}" hidden>`;
    let h = A.top('تقرير الإنتاج', '', 'export') + '<main class="wrap">', r = null; const end = '</main>' + A.tabs('export'), err = RF && RF.err;
    if (!seedDay()) return h + '<div class="banner">شكل التقرير لسه بينزل للنسخة دي. سيب البرنامج مفتوح والنت شغال شوية.</div>' + end;
    if (!busy) try { r = work(); } catch (e) { r = { err: 'حصلت مشكلة في التقرير: ' + (e && e.message || e) }; A.logErr('report day: ' + (e && e.message || e)); }   // (never a page that does not open)
    if (busy || r.err) return h + `<div class="card">${pick}<p style="margin:0 0 10px">${busy ? 'بيقرا التقرير…' : esc(r.err)}</p><button class="btn pen wide" data-act="rfpick" ${busy ? 'disabled' : ''}>${A.ic('dl')} اختار ملف التقرير</button></div>` + end;
    const b = r.o.base, chip = (n, t, cls) => n ? `<span class="chip ${cls || ''}"><b>${n}</b> ${t}</span>` : '', todo = r.look.filter(x => x.todo);
    const dn = d => `${+d.slice(8)}/${+d.slice(5, 7)}`, from = RF && RF.base ? `الملف ${ltr(RF.name)}` : `تقرير ${dn(b.d)}`;
    h += `<div class="card snc">${pick}<div class="snh"><h3>تقرير ${dn(r.date)}</h3>${root.HELP.btn('report')}<span class="snsp"></span><label class="dchip"><span>إنتاج ${dn(r.day)}</span>${A.ic('chev')}<input type="date" id="rfday" value="${r.day}" max="${A.curDay()}" aria-label="يوم الإنتاج"></label></div>
      <p class="snl">مبني على ${from} · <button type="button" class="linkbtn rother" data-act="rfpick">غيّر الملف</button></p>`;
    if (r.open) h += `<p class="snl">${root.HELP.warn('اليوم لسه مخلصش')}</p>`;
    if (err) h += `<div class="banner" style="margin-top:10px">${esc(err)}</div>`;
    if (b.d < r.day) h += `<div class="banner" style="margin-top:10px">آخر تقرير اترفع بتاريخ ${dm(b.d)}، والتقرير ده ${dm(r.date)}. ارفع تقرير ${dm(r.day)} من «تحديث من التقارير» عشان يتبني عليه.</div>`;
    if (b.d > r.date) h += `<div class="banner" style="margin-top:10px">التقرير ده بتاريخ ${dm(r.date)}، ومبني على تقرير أحدث منه (${dm(b.d)}). الساعات والقرايات اتكتبت من البرنامج ليوم ${dm(r.day)}، والتشوك والتستات لسه بتوع ${dm(b.d)}.<br>لو معاك تقرير ${dm(r.day)}، دوس «غيّر الملف» واختاره.</div>`;
    h += `<div class="rchips">${chip(r.old.length, 'صف لسه متدخلش', 'w')}${chip(todo.length, 'محتاج تبص عليه', 'w')}${chip(r.none.length, 'جديد مش في التقرير', 'w')}${r.old.length || todo.length || r.none.length ? '' : '<span class="chip up">كله مدخل</span>'}</div>
      <div class="snb" style="margin-top:12px"><button class="btn pen m" data-act="rfsend">${A.ic('share')} طلّع التقرير</button><button class="btn" data-act="go" data-v="repw">الآبار</button></div></div>`;
    if (r.none.length) h += `<section class="sec rsec w"><h3>آبار جديدة مش في التقرير <small>${r.none.length}</small></h3>${r.none.map(w => askRow(w, b)).join('')}</section>`;
    if (todo.length) h += `<section class="sec rsec w"><h3>بص على دول <small>${todo.length}</small></h3>${todo.map(x => `<div class="rask"><div class="nm" style="margin:0">${ltr(x.n)}${x.ref ? ` <span class="tag">${ltr(x.ref)}</span>` : ''}<small>${esc(x.what)}</small><small>${esc(x.did)} · <b>${esc(x.todo)}</b></small></div></div>`).join('')}</section>`;
    if (r.later && r.later.length && b.d > r.date) h += fold(`لسه برقم تقرير ${dm(b.d)} (${r.later.length})`, 'ملهمش أرقام في البرنامج لليوم ده', r.later.map(x => `<div class="irow"><span class="nm">${ltr(x.n)}</span></div>`).join(''));
    const col = (k, c) => { const y = r.o.look[k].hd.filter(q => q[1] === c && q[0] >= r.o.look[k].h && typeof q[2] === 'string' && q[2]).pop(); return y ? y[2].replace(/\s+/g, ' ') : ''; };
    if (r.old.length) h += fold(`لسه متدخلش يوم ${dm(r.day)} (${r.old.length})`, 'طالعين بآخر داتا، بالبرتقالي', r.old.map(x => `<div class="irow"><span class="nm">${ltr(x.n)}<small>${TAB[x.k]} · ${ltr([...new Set(x.c.map(c => col(x.k, c)))].filter(Boolean).join(', '))}</small></span></div>`).join(''));
    return h + end;
  }
  // ---- «آبار التقرير»: the report's wells in its own order, with the type it gives each one and the app's
  function wellsPage() {
    const A = X(), end = '</main>' + A.tabs('export'); let h = A.top('آبار التقرير', 'الترتيب والنوع في التقرير وفي البرنامج', 'repf') + '<main class="wrap">'; const b = seedDay() && lastBase(); if (!b) return h + '<div class="banner">لسه مفيش تقرير مرفوع.</div>' + end;
    const mt = REP.matcher(A.WELLS, A.SEED.alias), rows = DAY().rowsIn(b), ans = answers(), gas = new Set(gasWells()), T = { wd: [], wi: [], ws: [], mf: [] }; let odd = 0, out = 0;
    for (const r of rows) {
      const w = r.k === 'mf' ? null : mt(r.n), stop = root.AV.STOPST.test(r.st), rt = /^LIFT$/i.test(r.st) ? 'PL' : REP.TYPE[r.st.toUpperCase()], bad = w && !stop && rt && rt !== w.t && !(rt === 'NF' && (w.t === 'PL' || gas.has(w.id))) && !w.hid, no = r.k !== 'mf' && !w; if (bad) odd++; if (no) out++;
      const inn = `<span class="nm"><span class="mute" dir="ltr">${r.r}</span> ${ltr(r.n)}${w && AN(w.n) !== AN(r.n) ? `<small>في البرنامج: ${ltr(w.n)}</small>` : ''}${no ? '<small>مش في البرنامج</small>' : ''}</span><span>${r.st ? `<span class="tag">${ltr(r.st)}</span>` : ''}${w ? ` <span class="tag ${bad ? 'dn' : ''}">${ltr(root.AV.RSTAT[w.t] || w.t)}${w.hid && !w.int ? ' · مخفي' : ''}</span>` : ''}</span>`;
      T[r.k].push({ bad: bad || no, h: w ? `<button class="wrow irow" data-act="well" data-w="${esc(w.id)}">${inn}</button>` : `<div class="irow">${inn}</div>` });
    }
    h += `<div class="card"><p style="margin:0">من تقرير ${esc(A.arDay(b.d))}. الرقم اللي قبل الاسم هو رقم الصف في التقرير، وبعده نوعه في التقرير ثم في البرنامج.</p><div class="rchips"><span class="chip"><b>${rows.filter(r => r.k !== 'mf').length}</b> بير</span>${odd ? `<span class="chip w"><b>${odd}</b> نوعه مختلف</span>` : ''}${out ? `<span class="chip w"><b>${out}</b> مش في البرنامج</span>` : ''}</div></div>`;
    const has = new Set(rows.map(r => AN(r.n))), news = A.WELLS.filter(w => ans[w.id] && !has.has(AN(w.n)));
    if (news.length) h += `<section class="sec rsec"><h3>آبار جديدة جاوبت عليها <small>${news.length}</small></h3>${news.map(w => `<div class="irow"><span class="nm">${ltr(w.n)}<small>${ans[w.id].a ? `بيطلع بعد ${ltr(ans[w.id].after)}` : 'مش بيطلع في التقرير'}</small></span><button class="btn sm" data-act="rnask" data-w="${esc(w.id)}">غيّر</button></div>`).join('')}</section>`;
    const bad = KEYS4.flatMap(k => T[k].filter(x => x.bad)); if (bad.length) h += `<section class="sec rsec w"><h3>راجع دول <small>${bad.length}</small></h3>${bad.map(x => x.h).join('')}</section>`;
    for (const k of KEYS4) h += fold(`${TAB[k]} (${T[k].length})`, '', T[k].map(x => x.h).join(''));
    return h + end;
  }
  const KEYS4 = ['wd', 'wi', 'ws', 'mf'], AN = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  // ================= the presses =================
  const keep = fn => { const y = root.scrollY; fn(); replan(); X().render(); root.scrollTo(0, y); };
  const by = (k, id) => [...document.querySelectorAll(`[data-${k}]`)].find(e => e.dataset[k] === id);   // (an id of a well may have any letter in it)
  function jump(id) { const el = by('rq', id); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600); } }
  function act(b) {
    const A = X(), d = b.dataset, w = d.w, a = d.act;
    if (a === 'repfile') { const i = $('#rpf'); if (i) i.click(); return; }
    if (a === 'repclear') { RP = null; return A.render(); }
    if (a === 'repshare') { const rec = (A.S.reps || {})[d.d]; return rec ? A.shareText(text(rec), 'ابعت المقارنة') : null; }
    if (a === 'repundo') return undo(d.d);
    if (a === 'repdel') return del(d.d);
    if (a === 'rfpick') { const i = $('#rff'); if (i) i.click(); return; }
    if (a === 'rfsend') return A.canPlan() ? fillSend() : null;
    if (a === 'rnyes' || a === 'rnno' || a === 'rnask') {
      const x = A.WBY[w]; if (!x || !A.canPlan()) return; const at = by('rnat', w), y = root.scrollY;
      root.REPO.config.setNewRow(x, a === 'rnask' ? null : a === 'rnno' ? { a: 0 } : { a: 1, k: DAY().tableOf(x), after: at ? at.value : '' }, A.curDay()); A.save(); if (a === 'rnask') A.go('repf'); else { A.render(); root.scrollTo(0, y); } root.SYNC.run(false);
      return A.toast(a === 'rnyes' ? 'هيطلع في التقرير. ضيف صفه في التقرير الأصلي كمان' : a === 'rnno' ? 'مش هيطلع ولا هيتسأل عليه تاني' : 'اختار مكانه من جديد');
    }
    if (!RP || !RP.plan || !A.canWells()) return;
    if (a === 'repok') return approve();
    if (a === 'rpjump') return jump(w);
    if (a === 'rpty') return keep(() => { if (d.t) RP.ty[w] = d.t; else delete RP.ty[w]; });
    if (a === 'rptp') return keep(() => { if (d.t) RP.tp[w] = 1; else delete RP.tp[w]; });
    if (a === 'rpnw') return keep(() => { RP.nw[w] = d.t; });
    if (a === 'rphs') {
      keep(() => { if (d.t === 'app') { delete RP.hs[w]; delete RP.nw[w]; } else if (d.t === 'rep') RP.hs[w] = 'rep'; else if (typeof RP.hs[w] !== 'number') RP.hs[w] = 'own'; });
      if (d.t === 'own') { const i = by('rphn', w); if (i) i.focus(); } return;
    }
    if (a === 'rpall') {
      const P = RP.plan, on = d.t === '1';
      if (d.k === 't') return keep(() => { RP.tp = on ? Object.fromEntries(P.tg.map(c => [c.w.id, 1])) : {}; });
      keep(() => { if (!on) { RP.hs = {}; RP.nw = {}; } else for (const q of P.hrs) if (!q.cf) RP.hs[q.w.id] = 'rep'; });
      const cf = P.hrs.filter(q => q.cf).length, nd = RP.plan.need.length;
      if (on && (cf || nd)) A.toast([nd ? `جاوب على ${wells(nd)}: لسه واقف ولا رجع؟` : '', cf ? `${wells(cf)} التقريرين مختلفين فيه: اختارله بنفسك` : ''].filter(Boolean).join(' · '));
    }
  }
  function change(t) {
    const A = X();
    if (t.id === 'rpf') return read(t.files);
    if (t.id === 'rff') return fillRead(t.files);
    if (t.id === 'rfday') { if (t.value) { RF = Object.assign({}, RF && RF.base ? RF : {}, { day: t.value }); A.render(); } return; }
    if (t.id === 'rpday') { if (RP && RP.files && t.value) { start(RP.files, t.value); A.render(); } return; }   // (another day: the choices were of the first one)
    const id = t.dataset.rphn; if (!id || !RP || !RP.plan || !A.canWells()) return;
    const v = L.normNum(t.value).trim(), x = L.toNum(v), bad = m => { t.classList.add('bad'); RP.hs[id] = 'own'; replan(); A.toast(m); };
    if (v === '') { RP.hs[id] = 'own'; t.classList.remove('bad'); return replan(); }
    if (x == null || x < 0 || x > 24) return bad('الساعات من 0 لـ 24'); if (x !== Math.round(x)) return bad('من غير كسور: ساعات كاملة');
    t.classList.remove('bad'); RP.hs[id] = x; replan();
    // the question of now comes up under the row; the other rows stay as they are (he may be on his way to another button)
    const P = RP.plan, q = P.hrs.find(y => y.w.id === id), row = t.closest('[data-rq]'), s = $('#rpsum'); if (q && q.ask && row) row.outerHTML = hourRow(q, P); if (s) s.innerHTML = sumHtml(P);
  }
  // a well of the report's list was added to the app: the comparison again
  const again = () => { if (RP && RP.files) replan(); };
  root.REPORTS = { view, fill, wellsPage, dayFile, act, change, again, typeOf };
})(typeof self !== 'undefined' ? self : this);
