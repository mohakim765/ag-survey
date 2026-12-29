/* DATA layer: the phone's clock against the server's. A reading's production day, the time of a stop and which of two edits is the newer all come from the phone's own time, so a phone that is
   36 minutes fast put its old number back over the engineer's correction, and wrote 05:30 on the next day. Every answer of the server carries its time (GATEWAY.exchange: now):
     - off by 2 minutes or more: from then on `Date` itself (Date.now(), new Date() with nothing in it) tells the server's time in this app, and the home page says so (text());
     - less than that, or never heard from the server: the phone's `Date` is not touched at all;
     - the phone's zone is not Egypt's: its hands may well be right and its time wrong (somebody moved them by hand), and to mend one would break the other. It is told, not mended.
   What was learned is kept (S.sync.clk) for the days with no network, and dropped as soon as somebody sets the phone's clock (look()): the next answer says it again.
   The server takes a time up to 5 minutes ahead of its own and no further (SKEW: supabase core/ctx.ts, gas SKEW_). */
(function (root) {
  'use strict';
  const D0 = root.Date, raw = () => D0.now(), LIMIT = 2 * 60000, SKEW = 5 * 60000, SLOW = 30000, JIT = 5000;
  const mono = () => { const p = root.performance; return p && typeof p.now === 'function' ? p.now() : null; };
  let off = 0, by = 0, zone = true, seen = null;   // off: what is added to the phone's time; by: how far ahead the phone is (minus: behind); zone: is it on Egypt's time; seen: its clock and its running time, last looked at

  class Now extends D0 {
    constructor(...a) { if (a.length) super(...a); else super(D0.now() + off); }
    static now() { return D0.now() + off; }
    static [Symbol.hasInstance](x) { return x instanceof D0; }
  }
  const set = o => { off = o; root.Date = o ? Now : D0; };
  // the zone's hands and the phone's at the moment t: the same hour and minute? (a phone that cannot say is taken as right)
  function zoneAt(t) {
    try {
      const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new D0(t)), n = k => Number(p.find(x => x.type === k).value), d = new D0(t);
      return n('hour') % 24 === d.getHours() && n('minute') === d.getMinutes();
    } catch (e) { return true; }
  }
  const glance = () => { seen = [raw(), mono()]; };
  const keep = () => by || !zone ? { off, by, zone: zone ? 1 : 0, at: raw() } : null;
  // at the start: k = what was kept (S.sync.clk). The phone's clock is before the time it was kept at: it was set since
  function start(k) { glance(); if (k && typeof k.off === 'number' && isFinite(k.off) && raw() >= (Number(k.at) || 0) - 60000) { by = Number(k.by) || 0; zone = k.zone !== 0; set(k.off); } else { by = 0; zone = true; set(0); } }
  /* the server's time came with an answer; a, b: the phone's own (real()) when the question left and when the answer came. -> did anything change */
  function learn(now, a, b) {
    glance(); if (!(now > 0) || !(b >= a) || b - a > SLOW) return false;
    let d = now - Math.round((a + b) / 2); if (off && Math.abs(d - off) < JIT) d = off;   // (a slow answer is not a new time)
    const z = zoneAt(now), far = Math.abs(d) >= LIMIT, o = far && z ? d : 0, w = far ? -d : 0, ch = o !== off || w !== by || z !== zone;
    by = w; zone = z; if (o !== off) set(o); return ch;
  }
  /* was the phone's clock set since the last look? It went back; or it jumped ahead of its running time by just what it was behind. (The running time stands still while the phone sleeps, so any other
     jump ahead says nothing.) -> true: what was learned is dropped */
  function look() {
    const was = seen; glance(); if (!was || !off) return false; const d = seen[0] - was[0], m = seen[1] != null && was[1] != null ? seen[1] - was[1] : null;
    if (d < -60000 || (m != null && d - m < -60000) || (m != null && off > 0 && Math.abs(d - m - off) < 60000)) { by = 0; set(0); return true; }
    return false;
  }

  const many = (n, one, two, few, lots) => n === 1 ? one : n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? n + ' ' + few : n + ' ' + lots;
  function long(ms) {
    const m = Math.round(Math.abs(ms) / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (d) return many(d, 'يوم', 'يومين', 'أيام', 'يوم'); if (!h) return many(m, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة');
    return many(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') + (m % 60 ? ' و' + many(m % 60, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة') : '');
  }
  // what the person is told, '' when the clock is right
  function text() {
    if (!by && zone) return ''; const auto = 'من إعدادات الموبايل شغّل «ضبط الوقت تلقائيًا»', two = auto + ' و«ضبط المنطقة الزمنية تلقائيًا».', w = by ? `ساعة الموبايل ${by > 0 ? 'مقدّمة' : 'متأخرة'} ${long(by)}` : '';
    if (zone) return `${w}. البرنامج بيسجّل بالوقت الصح، بس ${auto}.`;
    return `${w ? w + '، والمنطقة الزمنية مش توقيت مصر' : 'المنطقة الزمنية في الموبايل مش توقيت مصر'}. القراية ممكن تتسجل بوقت غلط: ${two}`;
  }
  root.CLOCK = { real: raw, start, learn, look, keep, text, off: () => off, SKEW, LIMIT };
})(typeof window !== 'undefined' ? window : globalThis);
