/* DOMAIN layer: the people of the app as the admin looks for them. Pure functions of plain data: no DOM, no storage, no network, no app state.
   - norm / rank: the search. A name is found however it is written: أحمد / احمد, مصطفى / مصطفي, هبة / هبه, رؤوف / رءوف, «عبد الله» / «عبدالله», with or without
     the vowel marks; the words in any order; a part of a phone number (also +20…), of the job number or of the user name, in Arabic or English digits.
   - build: one row for each account with everything known about it: its job, what it waits for, whether it is locked, its devices, the newest contact.
   - counts / filter / order / groups: the list on the screen. ago: how long since, in words.
   The screen is users.js; the caller passes the accounts, the server's list of devices and locked accounts, the requests, "now". */
(function (root) {
  'use strict';
  const RU = () => root.RULES || require('./rules.js');

  // ---- the search
  const latin = s => String(s == null ? '' : s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  // one spelling for the ones that sound and look the same; a doubled Arabic letter counts once
  const norm = s => latin(s).toLowerCase().replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/[ىئی]/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه').replace(/ک/g, 'ك').replace(/ء/g, '').replace(/([\u0620-\u064A])\1+/g, '$1')
    .replace(/[^a-z0-9\u0620-\u064A]+/g, ' ').trim();
  const flat = s => s.replace(/ /g, '');
  const NUM = /^[\d\s+()-]+$/;
  // the job number of an account, or ''. Nobody is asked for one since v0.6.64: the sign-up sends the phone number in its place (the server still wants something there)
  const jobNo = u => { const e = String(u.emp || ''); return /^01\d{9}$/.test(e) ? '' : e; };
  // how well the account u answers the text q: 0 is best, -1 is not at all. An empty text takes everybody.
  function rank(u, q) {
    const raw = latin(q).trim(); if (!raw) return 0;
    const phone = RU().phoneKey(u.phone), emp = jobNo(u), user = String(u.u || '').toLowerCase();
    const inPhone = d => d.length >= 3 && !!phone && ('2' + phone).includes(d);   // (2010…: as it is saved on many phones)
    if (NUM.test(raw)) {
      const d = raw.replace(/\D/g, '').replace(/^00/, ''); if (!d) return -1;
      if (emp === d || phone === d) return 0;
      if (emp && emp.startsWith(d) || d.length >= 3 && (phone.startsWith(d) || phone.endsWith(d))) return 1;
      return emp.includes(d) || inPhone(d) ? 2 : user.includes(d) ? 3 : -1;
    }
    const t = norm(raw); if (!t) return -1;
    const n = norm(u.name), nj = flat(n), tj = flat(t), words = n.split(' '), un = norm(user);
    if (n === t || user === raw.toLowerCase()) return 0;
    if (n.startsWith(t) || nj.startsWith(tj)) return 1;
    const toks = t.split(' '), bare = x => x.length >= 5 && x.startsWith('ال') ? x.slice(2) : x;   // («الشريف» finds «شريف»)
    const inName = x => n.includes(x) || nj.includes(x);
    if (toks.every(x => words.some(w => w.startsWith(x) || bare(w).startsWith(x)))) return 2;
    if (nj.includes(tj) || toks.every(x => inName(x) || inName(bare(x)))) return 3;
    return toks.every(x => inName(x) || inName(bare(x)) || un.includes(x) || user.includes(x) || /^\d+$/.test(x) && (emp.includes(x) || inPhone(x))) ? 4 : -1;
  }

  // ---- one row for each account. c = { users: {u: account}, adm: the admin's user name, devs: the server's devices or null (not known yet), locked: [user names],
  // reqs: the requests as pendingReqs gives them, fresh: Set of the device ids that are new to the admin, version: this app's, pending: u => bool, role: u => role }
  function build(c) {
    const by = new Map(), lost = [], lock = new Set(c.locked || []), known = !!c.devs;
    for (const u of Object.values(c.users)) by.set(u.u, { id: u.u, u, role: c.role(u), adm: u.u === c.adm, wait: c.pending(u), lock: lock.has(u.u), reqs: [], devs: [], last: 0, app: '', old: false, stop: false, fresh: false, none: false });
    for (const r of c.reqs || []) { const p = by.get(r.u.u); if (p) p.reqs.push(r); }
    for (const d of (c.devs || []).slice().sort((a, b) => b.last - a.last)) {
      const ps = (d.users || []).map(x => by.get(x)).filter(Boolean); if (!ps.length) { lost.push(d); continue; }
      for (const p of ps) { p.devs.push(d); if (d.st === 'stop') p.stop = true; if (c.fresh && c.fresh.has(d.dev)) p.fresh = true; if (!p.last) { p.last = d.last; p.app = d.app || ''; } }
    }
    const all = [...by.values()];
    for (const p of all) { p.old = !!p.app && RU().newerV(c.version, p.app); p.none = known && !p.devs.length && !p.wait; }
    return { all, lost, strange: [...lock].filter(x => !by.has(x)), known };
  }

  // ---- the list
  const ST = ['wait', 'lock', 'stop', 'old', 'none'];   // the states one can filter by, the ones that need him first
  const ofRole = (all, r) => !r ? all : all.filter(p => p.role === r);
  const counts = (all, r) => { const l = ofRole(all, r), o = { all: all.length }; for (const k of ['tech', 'lead', 'eng', 'admin']) o[k] = all.filter(p => p.role === k).length; for (const s of ST) o[s] = l.filter(p => p[s]).length; return o; };
  const AR = typeof Intl !== 'undefined' && Intl.Collator ? new Intl.Collator('ar').compare : (a, b) => a < b ? -1 : a > b ? 1 : 0;   // (made once: localeCompare makes one for every pair)
  const byName = (a, b) => AR(String(a.u.name), String(b.u.name)) || (a.id < b.id ? -1 : 1);
  const byLast = (a, b) => b.last - a.last || byName(a, b);
  const filter = (all, f) => ofRole(all, f && f.role).filter(p => !(f && f.st) || p[f.st]).sort(f && f.order === 'last' ? byLast : byName);
  // the search looks in everybody, whatever the filters say
  const find = (all, q) => all.map(p => [rank(p.u, q), p]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0] || byName(a[1], b[1])).map(x => x[1]);
  // by job: the small groups first, so the many technicians do not push them away; his own account at the end
  const groups = list => ['eng', 'lead', 'tech', 'admin'].map(r => [r, list.filter(p => p.role === r)]).filter(g => g[1].length);

  // ---- how long since: «من ساعتين»
  const many = (n, one, two, few, lots) => n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + lots;
  function ago(ms) {
    const m = Math.floor(ms / 6e4), h = Math.floor(ms / 36e5), d = Math.floor(ms / 864e5);
    if (m < 2) return 'دلوقتي'; if (h < 1) return 'من ' + many(m, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة'); if (d < 1) return 'من ' + many(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
    if (d < 30) return 'من ' + many(d, 'يوم', 'يومين', 'أيام', 'يوم'); return 'من ' + many(Math.floor(d / 30), 'شهر', 'شهرين', 'شهور', 'شهر');
  }

  root.PEOPLE = { norm, rank, jobNo, build, ST, counts, filter, find, groups, ago };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PEOPLE;
})(typeof window !== 'undefined' ? window : globalThis);
