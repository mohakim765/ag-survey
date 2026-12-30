/* الدخول والسيرفر. الدخول بحساب هدهد (api)، والتستات في دالة tests.
   اللي ما اتبعتش (النت مقطوع) بيتحفظ على الجهاز في IndexedDB لحد ما يتبعت. */
window.Net = (() => {
  const local = location.hostname === '127.0.0.1', BASE = local ? '/functions/v1/' : 'https://jllvudrozpkbsqmjjffv.supabase.co/functions/v1/', REGION = local ? '' : '?forceFunctionRegion=eu-west-1';
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* المتصفح مانع الحفظ */ } };
  let card = get('wt_card'), onOut = () => {};
  const device = () => { let d = get('wt_dev'); if (!d) { d = 'tst-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); put('wt_dev', d); } return d; };

  async function post(fn, body) {
    const a = new AbortController(), timer = setTimeout(() => a.abort(), 30000);
    try {
      const r = await fetch(BASE + fn + REGION, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: a.signal, redirect: 'error', cache: 'no-store' });
      return JSON.parse(await r.text());
    } catch (e) { throw Object.assign(new Error('مفيش نت، أو السيرفر مش بيرد'), { net: true }); } finally { clearTimeout(timer); }
  }
  const AUTH = { login: 'ادخل بحسابك تاني', locked: 'الحساب مقفول. كلم الأدمن يفتحه', stopped: 'الجهاز ده متوقف من الأدمن', role: 'البرنامج ده للمهندسين بس' };
  /* عملية على التستات. بيرجع الرد، وبيرمي net أو auth */
  async function call(op, args) {
    if (!card) throw Object.assign(new Error(AUTH.login), { auth: 'login' });
    const j = await post('tests', { op, dev: card.dev, tok: card.tok, ...args });
    if (j && j.ok) return j;
    const err = (j && j.err) || 'failed';
    if (AUTH[err]) { const e = Object.assign(new Error(AUTH[err]), { auth: err }); card = null; put('wt_card', null); onOut(e.message); throw e; }
    if (err === 'busy' || err === 'failed') throw Object.assign(new Error('السيرفر مشغول'), { net: true });
    return j;
  }
  /* بيرجع نص الغلط، أو null لو دخل */
  async function login(idf, pin) {
    const dev = device(); let j;
    try { j = await post('api', { op: 'login', idf, pin, dev, app: 'tests' }); } catch (e) { return e.message + '. جرب تاني'; }
    if (!j || !j.ok) { const e = j && j.err; return e === 'pin' ? `الباسورد غلط${j.left ? `. فاضل ${j.left} محاولات وبعدها الحساب يتقفل` : ''}` : e === 'nouser' ? 'مفيش حساب بالاسم أو الرقم ده' : e === 'locked' ? 'الحساب اتقفل بعد محاولات غلط كتير. كلم الأدمن يفتحه' : e === 'wait' ? 'حسابك لسه مستني تفعيل الأدمن من هدهد' : e === 'stopped' ? AUTH.stopped : e === 'busy' ? 'محاولات كتير ورا بعض. استنى شوية وجرب تاني' : e === 'admdev' ? 'الجهاز ده داخل بحساب الأدمن' : 'ماقدرش يدخل. جرب تاني'; }
    card = { dev, tok: j.tok, me: null };
    try { const m = await call('me'); card.me = m.me; put('wt_card', card); return null; } catch (e) { card = null; put('wt_card', null); return e.auth === 'role' ? 'الحساب ده مش حساب مهندس على هدهد. البرنامج للمهندسين بس' : e.message; }
  }

  /* ---------- اللي مستني يتبعت ---------- */
  let dbp = null;
  const idb = () => dbp = dbp || new Promise((ok, no) => { const r = indexedDB.open('well-tests', 1); r.onupgradeneeded = () => r.result.createObjectStore('out', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async (mode, f) => { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction('out', mode), q = f(t.objectStore('out')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
  const out = { all: () => tx('readonly', s => s.getAll()).catch(() => []), put: v => tx('readwrite', s => s.put(v)).catch(() => {}), del: id => tx('readwrite', s => s.delete(id)).catch(() => {}) };

  return { call, login, out, me: () => card && card.me, logout() { card = null; put('wt_card', null); }, set onOut(f) { onOut = f; } };
})();

/* دمج تعديلين على نفس التست: كل خانة لوحدها. اللي اتغيرت عندي تفضل بتاعتي، والباقي ياخد اللي على السيرفر */
window.merge3 = function merge3(base, mine, theirs) {
  const obj = v => v && typeof v === 'object' && !Array.isArray(v), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!obj(mine) || !obj(theirs)) return eq(base, mine) ? theirs : mine;
  const b = obj(base) ? base : {}, o = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) { const v = merge3(b[k], mine[k], theirs[k]); if (v !== undefined) o[k] = v; }
  return o;
};
