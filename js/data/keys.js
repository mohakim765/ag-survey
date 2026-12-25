/* DATA layer: the SCHEMA of the records. Every thing the app saves and sends is a record with a key like "r|2026-12-01|w-ag-1":
   the kind (a short prefix), then the parts that say which one. Last write wins per key. This file is the one list of the kinds and their parts:
   whatever stores the records (the sheet's log today, tables tomorrow) has to know exactly these. Pure: no DOM, no storage, no network.
   Who may write a kind is policy, not schema: domain/perm.js. */
(function (root) {
  'use strict';
  const KINDS = {
    r: ['day', 'well'],            // a well's readings that day
    d: ['day', 'tank'],            // a diesel tank that day
    p: ['day', 'point'],           // a manifold pressure point that day
    c: ['day', 'well'],            // a well's chemicals that day
    e: ['id'],                     // a downtime event
    s: ['id'],                     // a sample
    a: ['id'],                     // a line of the change log
    ps: ['day', 'area'],           // the people in an area that day
    pm: ['day', 'area', 'id'],     // a maintenance item
    pw: ['day', 'area', 'id'],     // work on a well
    pt: ['day', 'area', 'id'],     // a task
    pj: ['day', 'id'],             // a job of the day
    cw: ['well'],                  // what the engineer changed on a well
    nw: ['id'],                    // a well the admin added
    ir: [], wx: [], tk: [], cs: [],// settings: irotation, well fixes, manifold tanks, general
    tb: [],                        // the admin's tabs: area tab order, hidden tabs, follow-up sections, his own tabs (one object, last write wins)
    cv: ['day', 'box'],            // one box of an admin tab for one day: cv|day|area~tab~box
    u: ['user'],                   // an account
    uc: ['user'], ur: ['user'], uq: ['user'],   // activation / reset code, password request, request to change name or number
    ux: ['hash'],                  // a removed (or freed) user name, by its hash
    lk: ['user'],                  // an account's lock
    dv: ['dev'],                   // a device's state (the admin stops one)
    sec: [],                       // the sheet's own security note for the admin
    mv: ['m'], mq: ['id'],         // a manifold valve, a request to change it
    rp: ['day'], wt: ['well'], en: ['day'], as: ['day'], hf: ['day', 'well'],   // reports, well tests, engineer's day, Avocet snapshot, hour fixes
    up: [],                        // the admin's "send the update"
    sd: ['ver', 'n'],              // a part of the wells' data (version, number)
  };
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isKind = p => has(KINDS, p);
  // "r|day|well" -> ['r', 'day', 'well']  (any key, even one that is not of the app)
  const split = k => String(k).split('|');
  // the key of a record. An unknown kind is a bug in the caller: it throws. The parts are joined as they are (no checks on them).
  function make(p, ...parts) { if (!isKind(p)) throw new Error('unknown record kind: ' + p); return [p, ...parts.map(String)].join('|'); }
  // {p, parts} for a key of the app, null for anything else
  function parse(k) { const a = split(k); return isKind(a[0]) ? { p: a[0], parts: a.slice(1) } : null; }
  // a part that is a name every object has ("__proto__", "constructor", ...): the app keeps its records in plain objects, so such a key would write into the prototype of everything.
  // The backend refuses these too; a phone that gets one anyway (already in an old log) ignores it.
  const BAD = /^(__proto__|constructor|prototype|toString|valueOf|hasOwnProperty)$/;
  const safe = k => !split(k).some(x => BAD.test(x));
  const KEYS = { KINDS, isKind, split, make, parse, safe };
  for (const p in KINDS) KEYS[p] = (...parts) => make(p, ...parts);   // KEYS.r(day, well), KEYS.ir(), ...
  root.KEYS = KEYS;
  if (typeof module !== 'undefined' && module.exports) module.exports = KEYS;
})(typeof window !== 'undefined' ? window : globalThis);
