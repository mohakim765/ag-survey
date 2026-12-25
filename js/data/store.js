/* DATA layer: the phone's own copy of the app state: IndexedDB, with localStorage when that is not there.
   It knows nothing of what the state means: it keeps one object and gives it back. The app says where the object is (init). */
(function (root) {
  'use strict';
  const DBN = 'well-survey', KV = 'kv';
  let idb = null, saveT = 0, C = { get: () => null, onQuota() { } };
  function openIdb() { return new Promise((res, rej) => { if (!root.indexedDB) return rej(new Error('no idb')); const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore(KV); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  async function load() {
    try { idb = await openIdb(); const v = await new Promise((res, rej) => { const q = idb.transaction(KV).objectStore(KV).get('state'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); if (v) return v; } catch (e) { idb = null; }
    try { const raw = localStorage.getItem(DBN); if (raw) return JSON.parse(raw); } catch (e) { }
    return null;
  }
  function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 120); }
  async function saveNow() {
    clearTimeout(saveT);
    if (idb) { try { await new Promise((res, rej) => { const t = idb.transaction(KV, 'readwrite'); t.objectStore(KV).put(JSON.parse(JSON.stringify(C.get())), 'state'); t.oncomplete = res; t.onerror = () => rej(t.error); }); return; } catch (e) { } }
    try { localStorage.setItem(DBN, JSON.stringify(C.get())); } catch (e) { C.onQuota(); }
  }
  // the wells' data that the web version receives from the sheet in parts and keeps next to the state (localStorage 'ags_seed'; ci/web/boot.js reads it at start)
  const seedCache = {
    parts() { try { return JSON.parse(localStorage.getItem('ags_seed_parts') || 'null'); } catch (e) { return null; } },   // the parts received so far: { v, n, p: {i: text} } or null
    setParts(P) { try { localStorage.setItem('ags_seed_parts', JSON.stringify(P)); } catch (e) { } },
    clearParts() { localStorage.removeItem('ags_seed_parts'); },
    put(text, ver) { try { if (JSON.parse(text).version === ver) { localStorage.setItem('ags_seed', text); return true; } } catch (e) { } return false; },   // the whole text, only if it is that version
  };
  // ctx: { get: () => the state object, onQuota: () => told when the phone has no room left }
  root.STORE = { init(ctx) { C = Object.assign({ get: () => null, onQuota() { } }, ctx); }, load, save, saveNow, seedCache };
})(typeof window !== 'undefined' ? window : globalThis);
