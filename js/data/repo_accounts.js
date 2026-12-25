/* DATA layer, repository slice "accounts": users, activation codes, password requests, profile requests, locks and devices.
   The rules are in repo.js (what a repository function is, and may not do). Functions are added to REPO.accounts.

   The screen reads the page, checks the input (domain/rules.js, domain/perm.js) and hashes the password / the code (pinHash, codeHash are
   async and stay in the screen: a function here gets the HASH). It passes plain values, and what it read BEFORE an await or a confirm
   (a user record, "now", a time): the function writes exactly what the screen meant at that moment. The screen then saves, syncs and draws.

   Kinds written here (data/keys.js): u (an account), ur (a password request), uq (a request to change the name or number), uc (an
   activation / reset code), ux (a removed or freed user name, by hash), lk (an account's lock), dv (a device the admin stopped or resumed);
   S.ui.tries (the wrong-password count of this phone) is kept with them. The change-log lines of those writes are written here too, right
   after the write, as the screen did. */
(function (root) {
  'use strict';
  const R = root.REPO, K = root.KEYS || (typeof require === 'function' ? require('./keys.js') : null);
  const RU = () => root.RULES || (typeof require === 'function' ? require('../domain/rules.js') : null);   // TRIES, wrongPin, digits, staffP

  // ---- the answer of the sheet (login, register, activate, reset, change of password): the people it names are kept as they are, the
  // password hash this phone already knew stays when the answer has none, and the lock and the wrong-password count of such a person end.
  function putUsers(list) {
    const S = R.S();
    for (const x of list || []) { if (!x || !x.u) continue; const o = S.users[x.u], n = Object.assign({}, x); if (o && o.ph && !n.ph) n.ph = o.ph; S.users[x.u] = n; if (S.locks) delete S.locks[x.u]; if (S.ui.tries) delete S.ui.tries[x.u]; }
  }

  // ---- wrong passwords without network: the count of this phone, and the lock at the 7th (until the admin opens it).
  // us = the accounts the typed password was tried against. Returns {locked: some account got locked now, n: the highest count}.
  function offWrong(us) {
    const S = R.S(), RULES = RU();
    S.ui.tries = S.ui.tries || {}; let locked = false, n = 0;
    for (const u of us) { const w = RULES.wrongPin(S.ui.tries[u]), k = w.n; S.ui.tries[u] = k; n = Math.max(n, k); if (w.lock) { S.locks = S.locks || {}; S.locks[u] = { on: 1, n: k, t: Date.now(), why: 'offline' }; delete S.ui.tries[u]; R.mark(K.lk(u)); locked = true; } }
    return { locked, n };
  }
  // the password was right for these accounts (us = user names): their count starts again
  function clearTries(us) {
    const S = R.S();
    if (S.ui.tries) for (const u of us) delete S.ui.tries[u];
  }

  // ---- a new account made on this phone (not linked to a sheet): it waits for the admin. ph = the hash of the password.
  function register({ u, name, emp, phone, ph }) {
    const S = R.S();
    S.users[u] = { u, name, emp, phone, ph, at: Date.now(), role: 'tech', st: 'wait' }; R.mark(K.u(u));
    return S.users[u];
  }

  // ---- forgot the password, without network: a request for the admin. false = a code the admin already sent for it is still good, nothing written.
  function askReset(u) {
    const S = R.S(), r = S.ureq[u], cd = S.ucode[u];
    if (r && r.st === 'sent' && cd && cd.p === 'reset') return false;
    S.ureq[u] = { t: Date.now(), st: 'wait' }; R.mark(K.ur(u));
    return true;
  }
  // the new password after the admin's code (without network). x = the user record the screen read before it hashed, hash = the new hash.
  function resetPassword(u, x, hash, day) {
    const S = R.S();
    x.ph = hash; x.pt = Date.now(); delete x._seed; R.mark(K.u(u));
    if (S.ureq[u]) { delete S.ureq[u]; R.mark(K.ur(u)); }
    R.audit('user', u, 'الباسورد', '', 'اتغير بكود من الأدمن', day);
  }
  // a code the admin sent was typed right: it works once
  function codeUsed(u) {
    const S = R.S();
    delete S.ucode[u]; R.mark(K.uc(u));
  }

  // ---- the person's own account
  // activated with the admin's code (without network). u = the user record (the screen read it before the awaits).
  function activate(u, day) {
    u.st = 'ok'; u.act = { t: Date.now(), by: 'code' }; R.mark(K.u(u.u));
    R.audit('user', u.u, 'تفعيل الحساب', '', 'بكود الواتساب', day);
  }
  // a new password (not linked to a sheet: only this phone knows it). x = the user record, hash = the new hash.
  function setPassword(x, hash, day) {
    x.ph = hash; x.pt = Date.now(); delete x._seed; R.mark(K.u(x.u));
    R.audit('user', x.u, 'الباسورد', '', 'اتغير', day);
  }
  // a request to change the name, the job number or the phone: it goes to the admin
  function requestProfile(uid, { name, emp, phone }) {
    const S = R.S();
    S.uprof[uid] = { name, emp, phone, t: Date.now(), st: 'wait' }; R.mark(K.uq(uid));
  }
  // the person takes the request back. false = there was none.
  function cancelProfile(uid) {
    const S = R.S();
    if (!S.uprof[uid]) return false;
    delete S.uprof[uid]; R.mark(K.uq(uid));
    return true;
  }

  // ---- the admin
  // the admin edits an account. vals = {name, emp, phone}, fields = [[field, label], ...] (the screen's list), rc = null or {role, from, to}
  // (the new job and the two names the change log shows), u = the user record. Returns whether anything changed (nothing is marked if not).
  function editUser(u, vals, fields, rc, day) {
    let ch = false;
    for (const [f, l] of fields) { const nv = f === 'name' ? vals.name : f === 'emp' ? vals.emp : vals.phone; if (String(u[f] ?? '') !== String(nv)) { R.audit('user', u.u, l, u[f] ?? '', nv, day); u[f] = nv; ch = true; } }
    if (rc) { R.audit('user', u.u, 'الوظيفة', rc.from, rc.to, day); u.role = rc.role; ch = true; }
    if (ch) { delete u._seed; R.mark(K.u(u.u)); }
    return ch;
  }
  // the job picked in the list of people
  function setRole(u, role, from, to, day) {
    R.audit('user', u.u, 'الوظيفة', from, to, day); u.role = role; R.mark(K.u(u.u));
  }
  // the admin sends a code (p = 'act' | 'reset'). t = the time the screen took before hashing, h = the hash of the code (never the code itself).
  function issueCode(id, p, t, h, day) {
    const S = R.S();
    S.ucode[id] = { p, t, h, by: S.me }; R.mark(K.uc(id));
    if (p === 'reset' && S.ureq[id]) { S.ureq[id] = Object.assign({}, S.ureq[id], { st: 'sent', at: t }); R.mark(K.ur(id)); }
    R.audit('user', id, p === 'act' ? 'كود التفعيل' : 'كود باسورد جديد', '', 'اتعمل', day);
  }
  // the admin activates an account without a code. u = the user record (read when he tapped, before the question).
  function activateByAdmin(u, day) {
    const S = R.S();
    u.st = 'ok'; u.act = { t: Date.now(), by: S.me }; R.mark(K.u(u.u)); if (S.ucode[u.u]) { delete S.ucode[u.u]; R.mark(K.uc(u.u)); }
    R.audit('user', u.u, 'تفعيل الحساب', '', 'من الأدمن', day);
  }
  // the admin answers a request to change the name or number: ok = take it in, otherwise refuse. fields as in editUser.
  function decideProfile(id, ok, fields, day) {
    const S = R.S(), u = S.users[id], q = S.uprof[id];
    if (ok) {
      for (const [f, l] of fields) if (String(u[f] ?? '') !== String(q[f] ?? '')) { R.audit('user', id, l, u[f] ?? '', q[f], day); u[f] = q[f]; }
      delete u._seed; R.mark(K.u(id));
    }
    S.uprof[id] = Object.assign({}, q, { st: ok ? 'ok' : 'no', at: Date.now(), by: S.me }); R.mark(K.uq(id));
  }
  // the admin clears a password request. false = there was none.
  function dropResetRequest(id) {
    const S = R.S();
    if (!S.ureq[id]) return false;
    delete S.ureq[id]; R.mark(K.ur(id));
    return true;
  }
  // the admin opens a locked account. now = the time the screen took before its question.
  function unlock(u, now, day) {
    const S = R.S();
    S.locks = S.locks || {}; S.locks[u] = { on: 0, n: 0, t: now, by: S.me }; R.mark(K.lk(u));
    R.audit('user', u, 'فتح الحساب', 'مقفول', 'مفتوح', day);
  }
  // the admin stops (stop = true) or resumes a phone, d = its id, who = the people on it (for the change log)
  function setDevice(d, stop, now, who, day) {
    const S = R.S();
    S.devst = S.devst || {}; S.devst[d] = { st: stop ? 'stop' : 'ok', t: now, by: S.me }; R.mark(K.dv(d));
    R.audit('user', d, 'جهاز', stop ? 'شغال' : 'متوقف', stop ? 'متوقف' : 'شغال', day, who);
  }
  // a removed user name (h = its hash) is free again: anybody may register with it
  function freeName(h, day) {
    const S = R.S();
    delete S.gone[h]; S.freed = S.freed || {}; S.freed[h] = Date.now(); R.mark(K.ux(h));
    R.audit('user', '', 'تحرير اسم مستخدم اتمسح', '', 'اتحرر', day);
  }
  // this phone only remembers the hash of a name that was removed
  function rememberGone(h) {
    const S = R.S();
    S.gone = S.gone || {}; S.gone[h] = 1;
  }

  // ---- the admin account of the private seed is on every phone, also before the first sync (A = SEED.admin). No password hash in the seed:
  // a known one stays. Nothing is marked: every phone makes it itself.
  function seedAdmin(A) {
    const S = R.S();
    if (!A || !A.u) return; const x = S.users[A.u];
    if (!x || (x._seed && ((A.ph && x.ph !== A.ph) || x.phone !== A.phone))) S.users[A.u] = { u: A.u, name: A.name || 'AG admin', emp: '', phone: A.phone || '', ph: A.ph || (x && x.ph) || '', at: A.at || 0, role: 'admin', st: 'ok', _seed: 1 };
  }

  // ---- a person removed on another phone (us = the user names whose hash it was): gone from this phone, no mark (the other phone sent it)
  function dropUsers(us) {
    const S = R.S();
    for (const u of us) { delete S.users[u]; for (const m of ['ucode', 'ureq', 'uprof']) if (S[m]) delete S[m][u]; S.ui.here = (S.ui.here || []).filter(v => v !== u); if (S.me === u) S.me = null; }
  }

  // ---- remove a registered person completely: from every phone and from the sheet. The user name is kept only as a hash (h = its hash),
  // and the name and phone are wiped from everything they wrote or were written in (readings keep their values). Returns how many records changed.
  function scrubUser(x, h) {
    const S = R.S(), RULES = RU(), digits = RULES.digits, staffP = RULES.staffP, SYNC = root.SYNC;
    const u = S.users[x] || null, name = u ? String(u.name || '').trim() : '', ph = u ? digits(u.phone).replace('+', '') : '';
    delete S.users[x]; S.ui.here = (S.ui.here || []).filter(v => v !== x); S.gone = S.gone || {}; S.gone[h] = 1;
    if (SYNC) SYNC.forget(K.u(x)); R.mark(K.ux(h));
    const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nameRe = name ? new RegExp('(^|[\\s·،,(:-])' + reEsc(name) + '(?=$|[\\s·،,):-])', 'gi') : null;
    const phHit = v => ph.length >= 7 && digits(v).includes(ph);
    const hit = v => typeof v === 'string' && (v === x || (name && v.trim().toLowerCase() === name.toLowerCase()) || phHit(v) || (nameRe && (nameRe.lastIndex = 0, nameRe.test(v))));
    const clean = v => { let t = v; if (nameRe) t = t.replace(nameRe, '$1'); if (ph.length >= 7) t = t.replace(/\+?\d[\d ]{6,}\d/g, m => digits(m).includes(ph) ? '' : m); t = t.replace(/\s*·\s*$/, '').replace(/^\s*·\s*/, '').replace(/،\s*،/g, '،').replace(/^\s*،\s*|\s*،\s*$/g, '').trim(); return t === x ? '' : t; };
    const person = v => { const p = staffP(v); return (name && p.n.toLowerCase() === name.toLowerCase()) || (p.ph && phHit(p.ph)); };
    const walk = v => {
      if (Array.isArray(v)) return v.filter(e => !(typeof e === 'string' && person(e))).map(walk);
      if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = (k === 'by' || k === 'u' || k === 'refn') && v[k] === x ? '' : walk(v[k]); return o; }
      return hit(v) ? clean(v) : v;
    };
    let n = 0;
    if (SYNC) SYNC.each(k => {
      if (k.startsWith('u|') || k.startsWith('ux|')) return;
      const d = SYNC._get(k); if (d == null) return; const s0 = JSON.stringify(d);
      const d2 = walk(d); if (JSON.stringify(d2) === s0) return;
      SYNC._set(k, d2); SYNC.mark(k, 0, true); n++;
    });
    for (const [m, p] of [['ucode', 'uc'], ['ureq', 'ur'], ['uprof', 'uq']]) if (S[m] && S[m][x]) { delete S[m][x]; R.mark(K[p](x)); }
    if (S.me === x) S.me = null;
    return n;
  }

  R.accounts = Object.assign(R.accounts || {}, {
    putUsers, offWrong, clearTries, register, askReset, resetPassword, codeUsed, activate, setPassword, requestProfile, cancelProfile,
    editUser, setRole, issueCode, activateByAdmin, decideProfile, dropResetRequest, unlock, setDevice, freeName, rememberGone, seedAdmin, dropUsers, scrubUser,
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = R.accounts;
})(typeof window !== 'undefined' ? window : globalThis);
