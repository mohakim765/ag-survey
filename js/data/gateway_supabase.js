/* DATA layer: the way to the backend, second implementation. Same contract as data/gateway_sheet.js (read the header there): the Supabase Edge
   Function `api` speaks the very same protocol, one POST of JSON as text/plain with no headers of ours (so the browser sends no preflight and the
   phone's background job can replay a body as it is), one JSON reply that is HTTP 200 for every answer of the backend, `busy` and `failed` included.
   What is its own here:
     - the texts: the sheet does not exist in this backend, so no error says "الشيت" (the Apps Script web app);
     - HTTP statuses: a reply that is not 200 did not come from our function but from the platform in front of it (it is waking up, over its
       limit, starting a worker: 408 425 429 and every 5xx), so those are "try again later" (.net), as `busy` is; 401/403 and the rest are not.
     - redirects: our own function never redirects, so the request says `redirect: 'error'` (the sheet's says 'follow': Apps Script answers through one); a redirect rejects as a TypeError, read like a lost connection ("no internet", .net).
   The request bodies are the sheet's, byte for byte (tests/gateway_supabase.test.js runs both on the same cases): this file keeps its own copy of
   the builders on purpose, so the sheet gateway can be dropped without touching this one.
   Which gateway the app uses is decided here: this file is loaded after gateway_sheet.js (which sets GATEWAY first) and takes over only when
   the build says CONFIG.backend === 'supabase' (ci/pick_backend.js appends that to config.js; the web client's boot.js sets it from the link).
   Any other value, or none, leaves the sheet gateway. The apk reply of this backend ({ ok, url, size }: a short-lived Storage link) is read by the
   phone's native code (ci/native/BgSync.java), not here. */
(function (root) {
  'use strict';
  async function send(url, body, timeoutMs) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, to = setTimeout(() => ctl && ctl.abort(), timeoutMs || 30000);
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined, redirect: 'error' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return JSON.parse(await r.text());
    } finally { clearTimeout(to); }
  }

  // the backend's answers that mean "this phone has to log in / is locked / is stopped" (key: the old shared key, closed, never sent by this client)
  const AUTH = { login: 1, locked: 1, stopped: 1 };
  // a status that is not 200 is the platform's, not ours: these say "later" (it is starting, or over its limit), the rest say "no"
  const LATER = s => s === 408 || s === 425 || s === 429 || s >= 500;
  const httpText = e => { const s = Number(/^HTTP (\d+)/.exec(e.message)[1]); return LATER(s) ? 'السيرفر مش بيرد دلوقتي (' + e.message + ')، هيحاول تاني' : s === 401 || s === 403 ? 'السيرفر رفض الطلب (' + e.message + '). كلّم الأدمن' : 'السيرفر مش بيرد (' + e.message + ')'; };
  async function call(url, body, raw) {
    try {
      const j = await send(url, body);
      if (j && j.err === 'busy') throw Object.assign(new Error('السيرفر مشغول، هيحاول تاني لوحده'), { net: true });
      if (raw || (j && j.op)) return j;
      if (j && !j.ok && (AUTH[j.err] || j.err === 'key')) throw Object.assign(new Error(j.err === 'locked' ? 'الحساب مقفول، كلّم الأدمن' : j.err === 'stopped' ? 'الجهاز ده متوقف من الأدمن' : 'محتاج تكتب الباسورد مرة'), { auth: j.err === 'key' ? 'login' : j.err, keep: !!j.confirm });
      if (!j || !j.ok) throw new Error((j && j.err) || 'رد غلط من السيرفر'); return j;
    } catch (e) {
      if (e.net || e.auth) throw e;
      const http = /^HTTP \d/.test(e.message), net = e.name === 'AbortError' || e instanceof TypeError || (http && LATER(Number(e.message.slice(5))));   // no network / too slow / the platform is busy: normal, the queue waits
      const m = e.name === 'AbortError' ? 'النت ضعيف والطلب اتأخر' : e instanceof TypeError ? 'مفيش نت' : e instanceof SyntaxError ? 'السيرفر رد برد غلط. اتأكد من الرابط' : http ? httpText(e) : e.message || String(e);
      throw Object.assign(new Error(m), { net });
    }
  }

  const who = session => session && session.tok ? { tok: session.tok } : null;
  // the body for a sync round (push: where Firebase sends this phone's notifications): the sheet's, key order included
  const syncBody = req => Object.assign({ dev: req.session.dev, cursor: req.cursor, changes: req.changes, app: req.app, u: req.user || '' }, req.push ? { push: req.push } : {}, who(req.session));
  const bgBody = req => Object.assign({ dev: req.session.dev, cursor: req.cursor, changes: req.changes, app: req.app, bg: 1, u: req.user || '' }, who(req.session));
  const opBody = (op, params, session, app) => Object.assign({}, params, { op, dev: session.dev, app }, who(session) || {});

  // the reply, in the words of the contract
  const reply = res => ({
    changes: res.changes || [], cursor: res.cursor, more: !!res.more, reset: !!res.reset, epoch: res.gen, renew: res.renew,
    admin: res.devs ? { devs: res.devs, locked: res.locked || [] } : null, now: Number(res.now) || 0, raw: res,
  });
  async function exchange(url, req) { return reply(await call(url, syncBody(req))); }

  if (root.CONFIG && root.CONFIG.backend === 'supabase') root.GATEWAY = { name: 'supabase', send, call, exchange, opBody, bgBody };
})(typeof window !== 'undefined' ? window : globalThis);
