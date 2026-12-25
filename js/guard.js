/* The first script of the page. A copy of the screens that came by the quiet update (docs/LIVE-UPDATE.md) and cannot even start tells the phone so at once,
   and the phone goes back to the copy before it. Until LIVE.ready() any error counts: a file that is missing, a script that does not parse, a throw while the app
   starts. On the APK's own screens and in the web version it does nothing. Keep this file small and without anything new in it: it has to run when nothing else does. */
(function (root) {
  'use strict';
  var up = false;
  function plugin() { var c = root.Capacitor; return c && c.Plugins && c.Plugins.LiveUpdate; }
  function broken(why) {
    if (up) return; up = true;
    try { var p = plugin(), q = p && p.broken && p.broken({ why: String(why).slice(0, 120) }); if (q && q.catch) q.catch(function () { }); } catch (e) { }
  }
  root.GUARD = { up: function () { up = true; } };
  if (!root.addEventListener) return;
  root.addEventListener('error', function (e) {
    var t = e && e.target;
    if (t && t !== root && t.tagName) { if (t.tagName === 'SCRIPT') broken('file ' + String(t.src || '').split('/').pop()); return; }   // (a picture that is missing is not a page that cannot start)
    if (e && /ResizeObserver loop/.test(e.message || '')) return;
    broken((e && e.message || 'error') + ' ' + String(e && e.filename || '').split('/').pop() + ':' + (e && e.lineno || 0));
  }, true);
  root.addEventListener('unhandledrejection', function (e) { var r = e && e.reason; broken('promise ' + (r && r.message || r)); });
})(typeof window !== 'undefined' ? window : globalThis);
