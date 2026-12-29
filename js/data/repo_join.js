/* DATA layer, repository: two phones' edits of one record that never met (domain/join.js says how they are put together; SYNC calls REPO.join when it finds such two).
   Here is what the rule needs from the change log (what somebody emptied on purpose), and the lines the log gets:
     - both wrote the same box: the newer number stays, and the other one is in the log as if it had been changed («القيمة القديمة», who, when), or nobody would ever know of it. */
(function (root) {
  'use strict';
  const R = root.REPO, K = root.KEYS || (typeof require === 'function' ? require('./keys.js') : null);
  const Lib = () => root.L || (typeof require === 'function' ? require('../lib.js') : null), Join = () => root.JOIN || (typeof require === 'function' ? require('../domain/join.js') : null);
  const empty = x => x == null || x === '';
  // how the change log names a box: the field of a reading by its code, a chemical's part in words (its name ends the well's), a point's line at the end of the point's name
  const CHEM = { v: '%', f: 'وقت التفويل', dr: 'عدد البراميل', rt: 'معدل الاستهلاك' }, NOTE = 'كومنت', WHY = 'رقمين من موبايلين لنفس الخانة';
  /* goneIn(key, the record) -> (box, t): does the log say that somebody emptied that box after t? For a stop: ('up', t): was it said after t that the well is still down? */
  function goneIn(k, d) {
    const [p, day, id] = K.split(k); let rows = null;
    const all = () => rows || (rows = R.S().audit.filter(x => x && (p === 'e' ? d && x.ref === d.w && !empty(x.b) : x.day === day && x.ref === id && !empty(x.a) && empty(x.b))));
    const is = {
      r: (x, f) => x.f === (f === 'n' ? NOTE : f),
      c: (x, f) => { const i = f.indexOf('.'), c = f.slice(i + 1); return x.f === CHEM[f.slice(0, i)] && String(x.refn).endsWith(' · ' + (Lib().CHEM_N[c] || c)); },
      p: (x, f) => x.f === 'psi' && (f === '-' || String(x.refn).endsWith(' ' + f)),
      d: x => x.f === '%',
      e: x => (x.f === 'تعديل وقفة' && /-لسه$/.test(x.b) && !/-لسه$/.test(String(x.a))) || (x.f === 'رجع اشتغل' && x.b === 'لسه واقف'),
    }[p];
    return (f, t) => !!is && all().some(x => x.ts > t && is(x, f));
  }
  // the engine's: the newer and the older side of a record (JOIN.merge), o = { base, sure }
  function join(k, a, b, o) {
    const r = Join().merge(k, a, b, Object.assign({ gone: goneIn(k, a.d || b.d) }, o)); if (r.lost.length) logLost(k, r.lost);
    return r;
  }
  function logLost(k, lost) {
    const [p, day, id] = K.split(k), L = Lib(), nm = R.nameOf(p, id);
    for (const x of lost) {
      const i = x.f.indexOf('.'), c = x.f.slice(i + 1), f = p === 'r' ? (x.f === 'n' ? NOTE : x.f) : p === 'c' ? CHEM[x.f.slice(0, i)] : p === 'p' ? 'psi' : '%', refn = nm + (p === 'c' ? ' · ' + (L.CHEM_N[c] || c) : p === 'p' && x.f !== '-' ? ' ' + x.f : '');
      R.auditAs({ id: 'aj' + L.uhash([k, x.f, x.a, x.b].join('|')), ts: x.t, by: x.by, byn: x.byn, day, ref: id, refn, f, a: String(x.a), b: String(x.b), why: WHY });
    }
  }
  Object.assign(R, { join, goneIn });
  if (typeof module !== 'undefined' && module.exports) module.exports = R;
})(typeof window !== 'undefined' ? window : globalThis);
