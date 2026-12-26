/* AG Survey web: keep every file of the app so it opens with no network. A new build has a new cache name. */
const V = 'ags-37edfb7724', FILES = ["./", "css/AG_Survey_Field.css", "css/app.css", "img/icon-180.png", "img/icon-192.png", "img/icon-512.png", "img/icon-maskable-512.png", "img/icon.webp", "index.html", "js/admx.js", "js/app.js", "js/av.js", "js/avbook.js", "js/avl.js", "js/avpage.js", "js/boot.js", "js/copymacro.js", "js/data/gateway_sheet.js", "js/data/gateway_supabase.js", "js/data/keys.js", "js/data/records.js", "js/data/repo.js", "js/data/repo_accounts.js", "js/data/repo_config.js", "js/data/repo_field.js", "js/data/repo_plan.js", "js/data/store.js", "js/dayfiles.js", "js/domain/handfile.js", "js/domain/people.js", "js/domain/perm.js", "js/domain/rules.js", "js/guard.js", "js/handover.js", "js/kmlx.js", "js/lib.js", "js/live.js", "js/meoh.js", "js/mfd.js", "js/pbox.js", "js/pdf.js", "js/pmail.js", "js/rep.js", "js/repday.js", "js/repfill.js", "js/reports.js", "js/sync.js", "js/theme.js", "js/users.js", "js/wf.js", "js/xl.js", "js/xlsx.js", "manifest.webmanifest"];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ags-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return; // the sheet goes straight to the network
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => hit || fetch(r).catch(() => r.mode === 'navigate' ? caches.match('./') : Response.error())));
});
