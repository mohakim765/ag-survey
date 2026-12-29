/* DATA layer: the way to the backend. The sync engine (sync.js) talks to the backend ONLY through GATEWAY and knows nothing of
   its protocol: what a request looks like, what a reply means, which errors are "no network" and which are "log in again".
   A second backend (Supabase) is a second file with the same members; the engine does not change.

   The contract (this file is the first implementation, the sheet's Apps Script web app: one POST of JSON, one JSON reply):

     exchange(url, req) -> reply        one round of the sync: send what changed, get what the others changed.
        req   = { session: { tok, dev }, app, user, cursor, changes: [{ k, t, u, d }], push? }
        reply = { changes: [{ k, t, u, dev, d }], cursor, more, reset, epoch, renew, admin: { devs, locked } | null, now, raw }
                  cursor/more: where to read from next, and whether there is more to read now
                  reset: the backend lost its history: send everything again
                  epoch: changes when the backend rewrote its history (the phone then reads it again from the start)
                  renew: a new card for this phone; admin: the phones of the people (only for the admin)
                  now: the backend's time (0: it did not say): the phone's clock is held against it (data/clock.js)
        throws an Error with .net (no network / too slow / the backend is busy: try again later) or
        .auth ('login' | 'locked' | 'stopped': this phone has to log in or is stopped; .keep: the card is still good)
     call(url, body, raw) -> reply     any other request, as the backend's own JSON (raw: no ok/err check); same errors
     opBody(op, params, session, app)  the body of an account or app-update request (login, register, forgot, activate, reset,
                                       chpw, ver, apk): { ...params, op, dev, app, tok? }
     bgBody(req)                       the body the phone's background job (ci/native/BgSync.java) sends later, with no headers:
                                       the same as an exchange plus bg:1; it counts a reply as sent only when it holds "ok":true
     send(url, body)                   the bare POST: the parsed reply, or Error "HTTP <code>" / AbortError (30 s) / TypeError (no
                                       network) / SyntaxError (not JSON)
   Everything the engine keeps about the backend (S.sync: url, dev, tok, cursor, gen, adm...) keeps its names. */
(function (root) {
  'use strict';
  async function send(url, body, timeoutMs) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, to = setTimeout(() => ctl && ctl.abort(), timeoutMs || 30000);
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined, redirect: 'follow' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return JSON.parse(await r.text());
    } finally { clearTimeout(to); }
  }

  // the sheet's answers that mean "this phone has to log in / is locked / is stopped"
  const AUTH = { login: 1, locked: 1, stopped: 1 };
  async function call(url, body, raw) {
    try {
      const j = await send(url, body);
      if (j && j.err === 'busy') throw Object.assign(new Error('الشيت مشغول، هيحاول تاني لوحده'), { net: true });
      if (raw || (j && j.op)) return j;
      if (j && !j.ok && (AUTH[j.err] || j.err === 'key')) throw Object.assign(new Error(j.err === 'locked' ? 'الحساب مقفول، كلّم الأدمن' : j.err === 'stopped' ? 'الجهاز ده متوقف من الأدمن' : 'محتاج تكتب الباسورد مرة'), { auth: j.err === 'key' ? 'login' : j.err, keep: !!j.confirm });   // key: the admin closed the old shared key
      if (!j || !j.ok) throw new Error(j && j.err === 'key' ? 'مفتاح الربط غلط' : (j && j.err) || 'رد غلط من الشيت'); return j;
    } catch (e) {
      if (e.net || e.auth) throw e;
      const net = e.name === 'AbortError' || e instanceof TypeError; // no network / too slow: normal in the field, the queue waits
      const m = e.name === 'AbortError' ? 'النت ضعيف والطلب اتأخر' : e instanceof TypeError ? 'مفيش نت' : e instanceof SyntaxError ? 'الشيت رد برد غلط. اتأكد من الرابط ومن الـ Deploy' : /^HTTP \d/.test(e.message) ? 'الشيت مش بيرد (' + e.message + ')' : e.message || String(e);
      throw Object.assign(new Error(m), { net });
    }
  }

  const who = session => session && session.tok ? { tok: session.tok } : null;
  // the sheet's body for a sync round (push: where Firebase sends this phone's notifications)
  const syncBody = req => Object.assign({ dev: req.session.dev, cursor: req.cursor, changes: req.changes, app: req.app, u: req.user || '' }, req.push ? { push: req.push } : {}, who(req.session));
  const bgBody = req => Object.assign({ dev: req.session.dev, cursor: req.cursor, changes: req.changes, app: req.app, bg: 1, u: req.user || '' }, who(req.session));
  const opBody = (op, params, session, app) => Object.assign({}, params, { op, dev: session.dev, app }, who(session) || {});

  // the sheet's reply, in the words of the contract above
  const reply = res => ({
    changes: res.changes || [], cursor: res.cursor, more: !!res.more, reset: !!res.reset, epoch: res.gen, renew: res.renew,
    admin: res.devs ? { devs: res.devs, locked: res.locked || [] } : null, now: Number(res.now) || 0, raw: res,
  });
  async function exchange(url, req) { return reply(await call(url, syncBody(req))); }

  root.GATEWAY = { name: 'sheet', send, call, exchange, opBody, bgBody };
})(typeof window !== 'undefined' ? window : globalThis);
