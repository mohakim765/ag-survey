/* DATA layer: the satellite pictures of the wells' map, kept on the phone itself (IndexedDB, a small database of its own: the readings' one is not touched), so an update of the app does not have
   to bring that megabyte every time (the owner, 29 December 2026). The very same files, byte for byte. js/mapsat.js fills it from the folder map/ of a copy that has the pictures, and reads from it.
     list() -> { id, info } or null     get(name) -> the picture (Blob) or null     save(id, info, { name: ArrayBuffer }): all of it in one step, in the place of what was there */
(function (root) {
  'use strict';
  const DBN = 'hudhud-map', ST = 'm';
  let db = null;
  function open() {
    return db = db || new Promise((res, rej) => {
      if (!root.indexedDB) return rej(new Error('no idb'));
      const r = root.indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST);
      r.onsuccess = () => { r.result.onclose = () => { db = null; }; res(r.result); }; r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
    }).catch(e => { db = null; throw e; });
  }
  const one = k => open().then(d => new Promise((res, rej) => { const q = d.transaction(ST).objectStore(ST).get(k); q.onsuccess = () => res(q.result === undefined ? null : q.result); q.onerror = () => rej(q.error); }));
  const list = () => one('list').then(x => x && x.id && x.info && Array.isArray(x.info.levels) && x.info.levels.length ? x : null);
  const get = name => one('p:' + name).then(b => b ? new Blob([b], { type: 'image/webp' }) : null);
  const save = (id, info, files) => open().then(d => new Promise((res, rej) => {
    const t = d.transaction(ST, 'readwrite'), s = t.objectStore(ST); t.oncomplete = () => res(true); t.onerror = t.onabort = () => rej(t.error || new Error('not kept'));
    s.clear(); for (const n in files) s.put(files[n], 'p:' + n); s.put({ id, info }, 'list');
  }));
  root.MAPST = { list, get, save };
})(typeof window !== 'undefined' ? window : globalThis);
