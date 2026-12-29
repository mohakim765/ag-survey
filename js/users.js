/* The admin's page of the people («المستخدمين»). The rules (the search, the states, the order) are in domain/people.js; what a button does to an account
   is in app.js (sendCode, userEditOk, devAct, the cases uact / uqok / udel / ufree…) and data/repo_accounts.js: this file only draws and finds.
   A phone: the list, and a page for each person. A computer (WIDE): the list on one side, the person or the requests on the other.
   What is kept in the view V: q the search, r the job, s the state, o the order, u the person that is open, y where the list was, nw the devices that
   were new when he came in, x the parts he opened. The app gives X (window.APPX). */
(function (root) {
  'use strict';
  const X = () => root.APPX, A = () => root.APPX.people, PP = () => root.PEOPLE;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ltr = s => `<bdi dir="ltr">${esc(s)}</bdi>`;
  const WIDE = '(min-width:900px)', wide = () => !!(root.matchMedia && root.matchMedia(WIDE).matches);
  const ago = t => PP().ago(Date.now() - t);
  const GRP = { admin: 'الأدمن', eng: 'المهندسين', lead: 'رؤساء الورش', tech: 'الفنيين' };
  const STATE = { wait: 'مستني التفعيل', lock: 'مقفول', stop: 'جهاز متوقف', old: 'نسخة قديمة', none: 'من غير جهاز' };
  const MAY = { tech: 'القرايات والعينات.', lead: 'زي الفني، وكمان توزيعة الأفراد.', eng: 'زي رئيس الورشة، وكمان كل حاجة في الآبار والإعدادات والتقارير والأفوزيت، والصيانات والشغل والمهام، وتعديل الأيام اللي فاتت.' };
  const btn = (act, u, label, cls, more) => `<button class="btn sm ${cls || ''}" data-act="${act}" data-u="${esc(u)}"${more || ''}>${label}</button>`;
  const tag = (t, cls) => `<span class="tag ${cls || ''}">${t}</span>`;

  // everything known now, one row for each account
  function data() {
    const S = X().S, P = A(), ai = root.SYNC.admInfo();
    if (ai) { const ev = P.secEvents().filter(e => e.k[0] === 'd').map(e => e.k.split(':')[1]); X().V.nw = [...new Set([...(X().V.nw || []), ...ev])]; P.secSeen(); }   // seen now, and marked «جديد» until he leaves the page
    return PP().build({ users: S.users, adm: P.ADM(), devs: ai ? ai.devs || [] : null, locked: ai ? ai.locked || [] : [], reqs: P.pendingReqs(), fresh: new Set(X().V.nw || []), version: X().version, pending: P.isPending, role: P.roleOf });
  }

  // ================= what waits for him =================
  // the code is with the person already: nothing for the admin to do but send another
  const sent = r => r.k === 'reset' ? r.r.st === 'sent' : r.k === 'act' && !!(X().S.ucode[r.u.u] && X().S.ucode[r.u.u].p === 'act');
  const HEAD = { act: 'حساب جديد', reset: 'نسي الباسورد', prof: 'طلب تعديل بيانات' };
  // one request with its buttons. own: on the person's page, where the name is written already
  function req(r, own) {
    const u = r.u, id = u.u, ok = sent(r), P = A(); let t = '', b = '';
    if (r.k === 'act') { t = `${ltr(u.phone || '—')}${PP().jobNo(u) ? ' · وظيفي ' + ltr(PP().jobNo(u)) : ''}${ok ? '<br>الكود اتبعت، ومستني يتكتب.' : ''}`; b = btn('ucode', id, ok ? 'ابعت كود تاني' : 'ابعت كود التفعيل', 'wa', ' data-p="act"') + btn('uact', id, 'فعّل من غير كود') + (own ? '' : btn('udel', id, 'امسح', 'udl')); }
    else if (r.k === 'reset') { t = `${ltr(u.phone || '—')}${ok ? '<br>الكود اتبعت، ومستني يتكتب.' : ''}`; b = btn('ucode', id, ok ? 'ابعت كود تاني' : 'ابعت كود', 'wa', ' data-p="reset"') + btn('ureqdel', id, 'تجاهل'); }
    else { t = P.PROF.filter(([f]) => String(r.q[f] ?? '') !== String(u[f] ?? '')).map(([f, l]) => `${l}: <s>${esc(u[f] || '—')}</s> ← <b>${esc(r.q[f])}</b>`).join('<br>'); b = btn('uqok', id, 'وافق', 'pen') + btn('uqno', id, 'ارفض'); }
    return card(id, HEAD[r.k], u.name, ago(r.t), t, b, own, ok);
  }
  const lockCard = (id, name, own) => card(id, 'حساب مقفول', name, '', `${A().TRIES} محاولات غلط في الباسورد. اتأكد إنه صاحب الحساب قبل ما تفتحه.`, btn('unlock', id, 'افتح الحساب', 'pen'), own);
  function card(id, kind, name, when, text, btns, own, quiet) {
    const known = !own && !!X().S.users[id];
    return `<div class="unc${quiet ? ' quiet' : ''}"><div class="unh">${own ? '' : known ? `<button class="unn" data-act="uopen" data-u="${esc(id)}">${esc(name)}</button>` : `<b class="unn">${ltr(name)}</b>`}${tag(kind, 'att')}${when ? `<small>${when}</small>` : ''}</div><p>${text}</p>${btns ? `<div class="btns${btns.split('<button').length > 3 ? ' b3' : ''}">${btns}</div>` : ''}</div>`;
  }
  // the locked accounts and the requests first, then the ones whose code is out, then the new devices
  function needs(D) {
    const N = [], reqs = D.all.flatMap(p => p.reqs).sort((a, b) => b.t - a.t);
    for (const p of D.all) if (p.lock) N.push(lockCard(p.id, p.u.name));
    for (const id of D.strange) N.push(lockCard(id, id));
    for (const r of reqs) if (!sent(r)) N.push(req(r)); for (const r of reqs) if (sent(r)) N.push(req(r));
    for (const p of D.all) for (const d of p.devs) if ((X().V.nw || []).includes(d.dev) && d.users[0] === p.id) N.push(card(p.id, 'جهاز جديد', p.u.name, '', `${d.app ? 'نسخة ' + ltr(d.app) + ' · ' : ''}آخر اتصال ${ago(d.last)}. لو مش جهاز تعرفه، افتح الحساب ووقّفه.`, '', false, true));
    return N;
  }
  const SHOW = 2;
  function needBox(D, all) {
    const N = needs(D), V = X().V, open = all || (V.x || {}).needs || N.length <= SHOW + 1; if (!N.length) return '';
    return `<section class="sec uneed"><h3>محتاج ردك <small>${N.length}</small></h3>${(open ? N : N.slice(0, SHOW)).join('')}${open ? '' : `<button class="unmore" data-act="ufold" data-k="needs">اعرض الباقي (${N.length - SHOW})</button>`}</section>`;
  }

  // ================= the list =================
  function tags(p, flat) {
    const g = []; if (flat && !p.adm) g.push(tag(esc(A().roleName(p.u)))); if (flat && p.adm) g.push(tag('أدمن'));
    if (p.wait) g.push(tag(STATE.wait, 'att')); if (p.lock) g.push(tag(STATE.lock, 'bad')); if (p.stop) g.push(tag(STATE.stop, 'bad'));
    for (const r of p.reqs) if (r.k !== 'act') g.push(tag(HEAD[r.k], 'att')); if (p.fresh) g.push(tag('جهاز جديد', 'att'));
    return g.join('');
  }
  // the row: who on one side, the newest contact and its version on the other. While searching: what can be searched for
  function row(p, flat, q) {
    const u = p.u, id = [u.phone && ltr(u.phone), PP().jobNo(u) && 'وظيفي ' + ltr(PP().jobNo(u)), q && ltr(u.u)].filter(Boolean).join(' · ');
    const at = p.last ? `<span class="upv">${ago(p.last)}${p.app ? `<small class="${p.old ? 'old' : ''}">${ltr(p.app)}</small>` : ''}</span>` : `<span class="upv no">${p.none ? STATE.none : ''}</span>`;
    return `<button class="upr${X().V.u === p.id ? ' on' : ''}" data-act="uopen" data-u="${esc(p.id)}"><span class="upn"><b>${esc(u.name)}</b>${tags(p, flat)}</span><span class="ups">${id}</span>${at}</button>`;
  }
  const nWord = n => n === 1 ? 'حساب واحد' : n === 2 ? 'حسابين' : n <= 10 ? n + ' حسابات' : n + ' حساب';
  function listHtml(D) {
    const V = X().V, q = String(V.q || '').trim(), P = PP(); D = D || data();
    if (q) {
      const l = P.find(D.all, q);
      return l.length ? `<section class="sec ulst"><h3>نتيجة البحث <small>${l.length}</small></h3>${l.map(p => row(p, true, q)).join('')}</section>`
        : `<div class="card center"><p style="margin:4px 0 12px">مفيش حساب فيه «${esc(q)}»</p><p class="mute" style="margin:0 0 12px">جرّب جزء من الاسم، أو آخر أرقام الموبايل، أو الرقم الوظيفي.</p><button class="btn" data-act="uclr">امسح البحث</button></div>`;
    }
    const n = P.counts(D.all, V.r), on = !!(V.r || V.s), sts = P.ST.filter(s => n[s] || V.s === s);
    let h = `<div class="seg mtabs urt" role="group" aria-label="الوظيفة">${[['', 'الكل', n.all], ['tech', 'فني', n.tech], ['lead', 'رئيس ورشة', n.lead], ['eng', 'مهندس', n.eng]].map(([r, l, c]) => `<button type="button" class="${(V.r || '') === r ? 'on' : ''}" aria-pressed="${(V.r || '') === r}" data-act="ufr" data-r="${r}"><b>${c}</b>${l}</button>`).join('')}</div>`;
    if (sts.length) h += `<div class="tfbar ustb">${sts.map(s => `<button class="tfb${V.s === s ? ' on' : ''}" aria-pressed="${V.s === s}" data-act="ufs" data-s="${s}">${STATE[s]} <b>${n[s]}</b></button>`).join('')}</div>`;
    if (!D.known) h += `<p class="mute">الأجهزة وآخر اتصال هيظهروا هنا بعد ما تأكّد الباسورد على جهازك ${X().BKW('ويتصل بالشيت')}.</p>`;
    if (!on && !wide()) h += needBox(D);
    const l = P.filter(D.all, { role: V.r, st: V.s, order: V.o });
    h += `<div class="uord"><span>${on ? nWord(l.length) : 'كل الحسابات'}</span><div class="tg2" role="group" aria-label="الترتيب">${[['', 'بالاسم'], ['last', 'بآخر اتصال']].map(([o, t]) => `<button type="button" class="${(V.o || '') === o ? 'on' : ''}" aria-pressed="${(V.o || '') === o}" data-act="uord" data-o="${o}">${t}</button>`).join('')}</div></div>`;
    if (!l.length) h += `<div class="card center"><p style="margin:4px 0 12px">مفيش حسابات بالاختيار ده</p><button class="btn" data-act="uclr">اعرض الكل</button></div>`;
    else if (V.o === 'last' || V.r) h += `<section class="sec ulst">${l.map(p => row(p, !V.r)).join('')}</section>`;
    else h += P.groups(l).map(([r, g]) => `<section class="sec ulst"><h3>${GRP[r]} <small>${g.length}</small></h3>${g.map(p => row(p, false)).join('')}</section>`).join('');
    return h + (on ? '' : tools(D));
  }
  // rarely needed, so closed at the end of the list
  const fold = (k, title, body) => { const o = (X().V.x || {})[k]; return `<section class="ufo"><button class="ufh" data-act="ufold" data-k="${k}" aria-expanded="${!!o}"><span>${title}</span><span class="chev${o ? ' up' : ''}">${X().ic('chev')}</span></button>${o ? `<div class="ufb">${body}</div>` : ''}</section>`; };
  function tools(D) {
    let h = '';
    if (D.lost.length) h += fold('lost', `أجهزة مش على أي حساب (${D.lost.length})`, D.lost.map(d => device(d, '')).join(''));
    if (Object.keys(X().S.gone || {}).length) h += fold('free', 'حرّر اسم مستخدم اتمسح', `<p class="mute">الأسماء اللي اتمسحت محفوظة متشفّرة، فاكتب الاسم زي ما كان مكتوب. لما تحرّره، أي حد يقدر يعمل حساب جديد بيه.</p><div class="two"><input class="in" id="ufree" dir="ltr" autocapitalize="off" autocomplete="off" placeholder="user name"><button class="btn" data-act="ufree">حرّر الاسم</button></div>`);
    return h;
  }

  // ================= one person =================
  // a device: what it runs, its last contact, who else is on it, working or stopped
  function device(d, id) {
    const S = X().S, mine = S.sync && S.sync.dev === d.dev, stop = d.st === 'stop', who = (d.users || []).filter(u => u !== id).map(u => (S.users[u] && S.users[u].name) || u);
    const st = (s, l) => { const on = stop === (s === 'stop'); return `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}"${on ? '' : ` data-act="devst" data-d="${esc(d.dev)}" data-s="${s}"`}>${l}</button>`; };
    return `<div class="udv"><div class="nm"><b>${d.app ? 'نسخة ' + ltr(d.app) : 'نسخة مش معروفة'}</b>${mine ? tag('الجهاز ده') : ''}${(X().V.nw || []).includes(d.dev) ? tag('جديد', 'att') : ''}${d.old ? tag('من غير كارنيه') : ''}<small>آخر اتصال ${ago(d.last)}</small>${who.length ? `<small>${id ? 'عليه كمان: ' : 'عليه: '}${esc(who.join('، '))}</small>` : ''}</div>${mine ? '' : `<div class="tg2" role="group" aria-label="حالة الجهاز">${st('ok', 'شغال')}${st('stop', 'متوقف')}</div>`}</div>`;
  }
  function person(p, D) {
    const u = p.u, P = A(), id = esc(p.id);
    let h = '';
    if (p.lock) h += lockCard(p.id, '', true); for (const r of p.reqs) h += req(r, true);
    if (h) h = `<section class="sec uneed"><h3>محتاج ردك</h3>${h}</section>`;
    h += `<section class="sec"><h3>البيانات <button class="btn sm ued" data-act="uedit" data-u="${id}">عدّل</button></h3><div class="ukv"><span>الاسم</span><b>${esc(u.name)}</b><span>الموبايل</span><b>${ltr(u.phone || '—')}</b>${PP().jobNo(u) ? `<span>الرقم الوظيفي</span><b>${ltr(PP().jobNo(u))}</b>` : ''}<span>اسم المستخدم</span><b>${ltr(u.u)}</b></div></section>`;
    h += `<section class="sec"><h3>الوظيفة والصلاحيات</h3>${p.adm ? `<p class="mute uft">أدمن: كل الصلاحيات، وزيادة عليها المستخدمين ${X().BKW('والربط بالشيت')}.</p>`
      : `<div class="urs" role="radiogroup" aria-label="الوظيفة">${P.ROLES.map(([r, l]) => { const on = p.role === r; return `<button type="button" class="uro${on ? ' on' : ''}" role="radio" aria-checked="${on}"${on ? '' : ` data-act="urole" data-u="${id}" data-r="${r}"`}><i class="cb">${on ? X().ic('check') : ''}</i><span><b>${l}</b><small>${MAY[r]}</small></span></button>`; }).join('')}</div>`}</section>`;
    if (!p.adm && !p.wait && !p.reqs.some(r => r.k === 'reset')) h += `<section class="sec"><h3>الباسورد</h3><p class="mute uft">ابعت كود على الواتساب، وصاحب الحساب يختار بيه باسورد جديد.</p><div class="uft">${btn('ucode', p.id, 'ابعت كود باسورد جديد', 'wa', ' data-p="reset"')}</div></section>`;
    h += `<section class="sec"><h3>الأجهزة${D.known ? ` <small>${p.devs.length}</small>` : ''}</h3>${!D.known ? `<p class="mute uft">هتظهر هنا بعد ما تأكّد الباسورد على جهازك ${X().BKW('ويتصل بالشيت')}.</p>` : p.devs.length ? p.devs.map(d => device(d, p.id)).join('') + '<p class="mute uft">الجهاز المتوقف مش بيبعت ولا بيستلم. واللي يغيب 3 شهور لازم صاحبه يكتب الباسورد تاني.</p>' : '<p class="mute uft">مفيش جهاز على الحساب ده دلوقتي.</p>'}</section>`;
    if (!p.adm && p.id !== X().S.me) h += `<button class="btn wide udl" data-act="udel" data-u="${id}">امسح الحساب</button>`;
    return h;
  }

  // ================= the page =================
  function view() {
    const Y = X(), V = Y.V; if (V.u && !Y.S.users[V.u]) { V.u = null; V.lst = 1; }   // removed, here or on another phone: back to the list
    const D = data(), p = V.u && D.all.find(x => x.id === V.u), W = wide(), one = p && !W, adm = '<span class="tag uadm">أدمن</span>';
    const role = p ? (p.adm ? 'أدمن' : esc(A().roleName(p.u))) : '', sub = p ? role + (p.last ? ' · آخر اتصال ' + ago(p.last) : '') : '';
    const mk = p ? (p.stop ? tag(STATE.stop, 'bad') : '') + (p.fresh ? tag('جهاز جديد', 'att') : '') : '', marks = mk ? `<div class="chips utg">${mk}</div>` : '';   // (what waits for him is the first box of the page: not said twice)
    const search = `<div class="usr">${Y.ic('search')}<input id="uq" placeholder="اسم، أو رقم موبايل، أو رقم وظيفي" aria-label="ابحث عن مستخدم" value="${esc(V.q || '')}" autocomplete="off" autocapitalize="off" enterkeyhint="search"><button class="usx" id="uqx" data-act="uclr" aria-label="امسح البحث"${V.q ? '' : ' hidden'}>${Y.ic('close')}</button></div>`;
    if (one) return `<header class="top slim utop"><div class="wrap"><button class="ib" data-act="uback" aria-label="رجوع للقايمة">${Y.ic('back')}</button><div class="tt"><h1>${esc(p.u.name)}</h1><p class="sub">${sub}</p></div>${adm}</div></header><main class="wrap uone">${marks}${person(p, D)}</main>` + Y.tabs('settings');
    const pane = !W ? '' : `<div class="upane" id="upane">${p ? `<div class="uph"><div><h2>${esc(p.u.name)}</h2><p>${sub}</p></div><button class="btn sm" data-act="uback">اقفل</button></div>${marks}${person(p, D)}` : needBox(D, true) || '<div class="card center"><p class="mute" style="margin:28px 0">اختار حد من القايمة، وكل حاجة عنه هتظهر هنا.</p></div>'}</div>`;
    return `<header class="top slim utop"><div class="wrap${W ? ' uwide' : ''}"><button class="ib" data-act="go" data-v="settings" aria-label="رجوع">${Y.ic('back')}</button><div class="tt"><h1>المستخدمين</h1><p class="sub">${nWord(D.all.length)}</p></div>${adm}${search}</div></header><main class="wrap${W ? ' uwide' : ''}"><div class="ulist" id="ulist">${listHtml(D)}</div>${pane}</main>` + Y.tabs('settings');
  }
  // the box is not drawn again while he types: the keyboard stays, and a word it is still writing is not cut
  function typed(t) { const V = X().V; V.q = t.value; const l = $('#ulist'), x = $('#uqx'); if (l) l.innerHTML = listHtml(); if (x) x.hidden = !V.q; if (!wide()) root.scrollTo(0, 0); }
  // after a draw: the person's side stays where it was (a sync draws the page again), another person starts from the top
  let PANE = { u: null, y: 0 };
  function drawn() {
    const V = X().V, e = $('#upane'), u = V.u || null; if (V.lst) { V.lst = 0; if (!wide()) root.scrollTo(0, V.y || 0); } if (!e) return;
    if (PANE.u === u) e.scrollTop = PANE.y; PANE = { u, y: e.scrollTop || 0 }; if (e.addEventListener) e.addEventListener('scroll', () => { PANE.y = e.scrollTop; }, { passive: true });
  }
  const top0 = () => root.scrollTo(0, 0);
  function back() { const V = X().V; V.u = null; X().render(); if (!wide()) root.scrollTo(0, V.y || 0); }
  function act(b) {
    const Y = X(), V = Y.V, a = b.dataset.act, d = b.dataset;
    if (a === 'uopen') { if (!Y.S.users[d.u]) return; if (!V.u) V.y = root.scrollY || 0; V.u = d.u; Y.render(); if (!wide()) top0(); return; }
    if (a === 'uback') return back();
    if (a === 'ufr') V.r = d.r || ''; else if (a === 'ufs') V.s = V.s === d.s ? '' : d.s; else if (a === 'uord') V.o = d.o || '';
    else if (a === 'uclr') { if (V.q) V.q = ''; else V.r = V.s = ''; Y.render(); top0(); const i = $('#uq'); if (b.id === 'uqx' && i) i.focus(); return; }   // (the search first: the filters he had come back)
    else if (a === 'ufold') { V.x = Object.assign({}, V.x, { [d.k]: !(V.x || {})[d.k] }); }
    else if (a === 'urole') return role(d.u, d.r);
    Y.render();
  }
  function role(id, r) {
    const Y = X(), u = Y.S.users[id], to = A().ROLES.find(x => x[0] === r); if (!u || !to || id === A().ADM() || A().roleOf(u) === r) return;
    Y.confirmBox(`تغيّر وظيفة ${u.name} من «${A().roleName(u)}» لـ «${to[1]}»؟`, 'غيّر', () => {
      const x = Y.S.users[id]; if (!x) return; root.REPO.accounts.setRole(x, r, A().roleName(x), to[1], Y.curDay()); Y.save(); Y.render(); root.SYNC.run(false); Y.toast('اتغيرت الوظيفة');
    });
  }
  // the computer's window made narrow or wide: the other shape
  if (root.matchMedia) { const m = root.matchMedia(WIDE), f = () => { if (root.APPX && X().V.v === 'users' && X().isAdmin()) X().render(); }; if (m && m.addEventListener) m.addEventListener('change', f); }

  root.USERS = { view, typed, drawn, act, back };
})(typeof window !== 'undefined' ? window : globalThis);
