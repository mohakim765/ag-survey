/* Light or dark, picked in the app («شكل البرنامج» in the settings) and kept on this device. The phone's own setting changes nothing.
   The colours of the dark look stay where they are in the CSS, in `@media (prefers-color-scheme:dark)` blocks: this file takes those blocks in
   hand and turns them on or off (`all` / `not all`), so a colour is still written in one place. Loaded in <head>, right after the CSS and before
   anything is drawn, so the page never flashes in the other look (the web version loads it the same way, before the login).
   The first time ever, the look the person already sees is written down as his pick; from then on only the button changes it. */
(function (root) {
  'use strict';
  const KEY = 'ags_theme', ok = t => t === 'dark' || t === 'light';
  const read = () => { try { const t = localStorage.getItem(KEY); return ok(t) ? t : ''; } catch (e) { return ''; } };
  const write = t => { try { localStorage.setItem(KEY, t); } catch (e) { } };
  let cur = read(), rules = null;
  if (!cur) { let d = false; try { d = !!(root.matchMedia && root.matchMedia('(prefers-color-scheme:dark)').matches); } catch (e) { } cur = d ? 'dark' : 'light'; write(cur); }
  // the dark blocks of the page's style sheets (found once: after the first change their text no longer says «dark»)
  function blocks() {
    const out = [];
    for (const sh of root.document.styleSheets || []) {
      let rs; try { rs = sh.cssRules; } catch (e) { continue; }   // (a sheet of another site: there is none)
      for (const r of rs || []) if (r.media && /prefers-color-scheme\s*:\s*dark/i.test(r.media.mediaText)) out.push(r);
    }
    return out;
  }
  function apply() {
    if (!rules || !rules.length) rules = blocks();
    for (const r of rules) r.media.mediaText = cur === 'dark' ? 'all' : 'not all';
    const h = root.document.documentElement; if (h && h.setAttribute) h.setAttribute('data-theme', cur);
  }
  const THEME = { get: () => cur, set(t) { if (!ok(t)) return cur; cur = t; write(t); apply(); return cur; } };
  root.THEME = THEME;
  apply(); if (!rules.length && root.addEventListener) root.addEventListener('load', apply);   // the CSS was not there yet
})(typeof window !== 'undefined' ? window : globalThis);
