/* DOMAIN layer: who is who and who may do what. Pure functions of plain data: no DOM, no storage, no network, no app state.
   The four roles: tech 0, lead 1, eng 2, admin 3. The admin is ONE account (its name comes from the private seed).
   WRITE_NEED is the table the backend enforces too (gas/Code.gs NEED_; tests/layers.test.js fails when the two differ):
   the app uses it to know what it may send, the backend to refuse what a card may not write. Keys are the record kinds of data/keys.js. */
(function (root) {
  'use strict';
  const ROLES = [['tech', 'فني'], ['lead', 'رئيس ورشة'], ['eng', 'مهندس']];
  const RANK = { tech: 0, lead: 1, eng: 2, admin: 3 };
  const T_ACT = 1795435200000;   // 2026-11-23 12:00 UTC: accounts made before this version stay as they are (no waiting for the admin)
  const WRITE_NEED = {
    r: 0, d: 0, p: 0, c: 0, cv: 0, e: 0, s: 0, a: 0, pt: 0, ps: 1, pj: 1,   // (cv: a box of the admin's own tabs, filled by the technician)
    pm: 2, pw: 2, cw: 2, nw: 2, cs: 2, ir: 2, wx: 2, tk: 2, rp: 2, wt: 2, en: 2, hf: 2, as: 2, mq: 2, sd: 2,
    u: 0, ur: 0, uq: 0, lk: 0,   // (the person's own account: more rules in the backend)
    uc: 3, ux: 3, dv: 3, sec: 3, mv: 3, up: 3, tb: 3,   // (tb: the admin's tabs and the order of the screens)
  };
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const roleOf = (u, adminU) => !u ? '' : u.u === adminU ? 'admin' : u.role || 'tech';
  const roleName = (u, adminU) => roleOf(u, adminU) === 'admin' ? 'أدمن' : (ROLES.find(r => r[0] === roleOf(u, adminU)) || ROLES[0])[1];
  const rankOf = (u, adminU) => { const r = roleOf(u, adminU); return has(RANK, r) ? RANK[r] : 0; };
  // a new account waits for the admin (WhatsApp code or his OK)
  const isPending = (u, adminU) => !!u && u.u !== adminU && (u.st === 'wait' || (!u.st && (u.at || 0) > T_ACT));
  const canStaff = (u, isAdm) => !!isAdm || !!(u && (u.role === 'lead' || u.role === 'eng'));   // the staff list of an area: lead, engineer
  const canPlan = (u, isAdm) => !!isAdm || !!(u && u.role === 'eng');                            // maintenance, work on wells, tasks: engineer
  const canWells = canPlan;                                                                      // wells, settings, reports: engineer (people and the sheet link: admin)
  // the rank a record key needs (null: not a key of the app), and whether a person of this rank may write it
  const needOf = key => { const k = String(key), i = k.indexOf('|'), p = i < 0 ? k : k.slice(0, i); return has(WRITE_NEED, p) ? WRITE_NEED[p] : null; };
  const canWrite = (rank, key) => { const n = needOf(key); return n !== null && rank >= n; };
  root.PERM = { ROLES, RANK, T_ACT, WRITE_NEED, roleOf, roleName, rankOf, isPending, canStaff, canPlan, canWells, needOf, canWrite };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PERM;
})(typeof window !== 'undefined' ? window : globalThis);
