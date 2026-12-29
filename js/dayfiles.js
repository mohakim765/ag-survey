/* «ملفات اليوم» (the tab «النت قاطع» of the settings, the engineer and the admin): everything of one production day as ordinary files, made with no network.
   Each file is made by the function its own button uses (APPX.dayOut: the email, the Avocet sheet, the report's readings, the survey PDF, the diesel sheets,
   the Excel), so whatever changes there changes here.
   On Android: into the phone's Documents/Hudhud/<day>, or all of them as one .zip to the share list. In a browser: the .zip is downloaded. */
(function (root) {
  'use strict';
  const X = () => root.APPX;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // [the function in APPX.dayOut, its name for the person]
  const KINDS = [['mail', 'ميل الإنتاج'], ['avocet', 'شيت الأفوزيت'], ['report', 'تقرير الإنتاج'], ['survey', 'ورق السيرفاي PDF'], ['diesel', 'ورق الديزل'], ['excel', 'الإكسل بكل الداتا']];
  let DAY = null, BUSY = false, LAST = null;   // LAST: { day, files, miss } made last, for the .zip after the folder
  const day = () => DAY || X().avDay();

  // -> { day, files: [{ name, bytes, k }], miss: [names of what could not be made] }
  async function make(d) {
    const A = X(), files = [], miss = [];
    for (const [k, n] of KINDS) {
      let l = null; try { l = await A.dayOut[k](d); } catch (e) { l = null; }
      if (l && l.length) for (const f of l) files.push({ name: f.name, bytes: f.bytes, k }); else miss.push(n);
    }
    return { day: d, files, miss };
  }
  const zipOf = m => ({ name: `Hudhud_${m.day}.zip`, bytes: root.XLSX.zip(m.files.map(f => ({ name: f.name, data: f.bytes }))) });
  const missTxt = m => m.miss.length ? `<div class="banner">مطلعش: ${esc(m.miss.join('، '))}. جرّبه من الزرار بتاعه وشوف الرسالة.</div>` : '';

  async function run(how) {
    const A = X(); if (!A.canPlan() || BUSY) return; const d = day(); if (!/^\d{4}-\d\d-\d\d$/.test(d) || d > A.curDay()) return A.toast('راجع اليوم');
    BUSY = true; A.modal('<h3>بيجهّز ملفات اليوم…</h3><p class="mute">سيبه ثواني لحد ما يخلص.</p>'); await new Promise(r => setTimeout(r, 60));
    try {
      const m = how === 'again' && LAST && LAST.day === d ? LAST : LAST = await make(d); A.closeModal();
      if (!m.files.length) return A.toast('مفيش ملفات طلعت لليوم ده');
      if (how === 'save') { let at = ''; try { at = await A.saveFiles(m.day, m.files.map(f => /\.xlsm$/.test(f.name) ? root.AVBOOK.zipped(f) : f)); }   // (a workbook with macros travels in a .zip of its own)
        catch (e) { return failed(m, e); } return saved(m, at); }
      const z = zipOf(m), r = await A.shareFile(z.name, z.bytes, 'application/zip'); if (r === 'ok' && m.miss.length) A.modal(missTxt(m) + '<div class="btns" style="margin-top:14px"><button class="btn pen" data-act="mclose">تمام</button></div>');
    } catch (e) { A.closeModal(); A.toast('حصلت مشكلة في ملفات اليوم: ' + (e && e.message || e)); } finally { BUSY = false; }
  }
  function saved(m, at) {
    X().modal(`<h3>ملفات اليوم اتحفظت</h3><p style="margin:0"><bdi dir="ltr">${esc(at)}</bdi></p>${missTxt(m)}
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="dzip">ابعتهم ZIP</button><button class="btn pen" data-act="mclose">تمام</button></div>`);
  }
  function failed(m, e) {
    X().modal(`<h3>الموبايل مرضيش يحفظ الفولدر</h3><p>الملفات جاهزة، ابعتهم ملف واحد مضغوط.</p><p class="mute" dir="ltr">${esc(e && e.message || e)}</p><div class="btns" style="margin-top:14px"><button class="btn" data-act="mclose">إلغاء</button><button class="btn pen" data-act="dzip">ابعتهم ZIP</button></div>`);
  }
  function card() {
    const A = X(), app = A.canSave();
    return `<div class="card"><h3 style="margin:0 0 6px">ملفات اليوم</h3><p class="mute" style="margin:0 0 10px">الميل، شيت الأفوزيت، تقرير الإنتاج، السيرفاي، الديزل، الإكسل.</p>
      <label class="lab">يوم الإنتاج</label><input class="in" type="date" id="dfd" value="${esc(day())}" max="${esc(A.curDay())}">
      ${app ? `<button class="btn pen wide" style="margin-top:10px" data-act="dsave">${A.ic('dl')} احفظهم في فولدر</button>` : ''}
      <button class="btn${app ? '' : ' pen'} wide" style="margin-top:8px" data-act="dsend">${A.ic(app ? 'share' : 'dl')} ${app ? 'ابعتهم' : 'نزّلهم'} ملف واحد مضغوط (ZIP)</button></div>`;
  }
  if (root.document && document.addEventListener) {
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-act]'), a = b && b.dataset.act; if (!a || !X()) return;
      if (a === 'dsave') return run('save'); if (a === 'dsend') return run('zip'); if (a === 'dzip') return run('again');
    });
    document.addEventListener('change', e => { const t = e.target; if (t && t.id === 'dfd') DAY = t.value || null; });
  }
  root.DAYFILES = { card, make, run, zipOf, KINDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.DAYFILES;
})(typeof window !== 'undefined' ? window : globalThis);
