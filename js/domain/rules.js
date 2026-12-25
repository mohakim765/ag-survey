/* DOMAIN layer: the small rules of the app, moved out of app.js. Pure functions of plain data: no DOM, no storage, no network,
   no app state (the caller passes in what a rule needs: the user, the plan, the list of stops, "now").
   Phone numbers and the staff list, plans and what is new in them, the lock of an account and its wrong-password count,
   chemical readings, the time of a stop and the checks before a stop is saved, the version compare.
   The messages are the ones the screen shows (Arabic), so a check returns the text to toast, or '' when all is well. */
(function (root) {
  'use strict';
  const lib = () => root.L || require('../lib.js');   // lib.js is the other pure module (production day, normNum)

  // ---- phone numbers and people
  const digits = s => String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d+]/g, '');
  // phone numbers are compared as 01xxxxxxxxx (also when written +20…)
  const phoneKey = p => { let d = digits(lib().normNum(String(p || ''))).replace(/^\+/, ''); if (/^20\d{10}$/.test(d)) d = '0' + d.slice(2); else if (/^1\d{9}$/.test(d)) d = '0' + d; return d; };
  // a person in the staff list is kept as "name" or "name · phone" (the sheet shows it as it is)
  const staffP = s => { s = String(s); const i = s.lastIndexOf(' · '), ph = i > 0 ? s.slice(i + 3).trim() : ''; return /^\+?[\d ]{7,}$/.test(ph) ? { n: s.slice(0, i).trim(), ph } : { n: s.trim(), ph: '' }; };
  const staffS = (n, ph) => n + (ph ? ' · ' + ph : '');
  // is this staff entry {n, ph} the person u ({name, phone})?
  const isMe = (e, u) => !!u && ((e.ph && u.phone && digits(e.ph) === digits(u.phone)) || e.n === u.name);

  // ---- plans: staff, maintenance, work on wells, tasks of an area on a day
  const PLK = [['maint', 'صيانة'], ['work', 'شغل على بير'], ['tasks', 'مهمة']];
  const planItems = (pl, aid) => { const out = []; for (const [k, lab] of PLK) for (const it of pl[k]) out.push({ k, lab, it, aid }); return out; };
  // new items from someone else (not `meName`) that this phone has not opened yet (`seen` = {itemId: 1})
  const unseenItems = (items, seen, meName) => items.filter(x => !(seen || {})[x.it.id] && x.it.by !== meName && !(x.k === 'tasks' && x.it.done));
  // the areas where u is in the staff list; planOf(areaId) gives that area's plan
  const myAreas = (areas, planOf, u) => areas.filter(a => planOf(a.id).staff.some(s => isMe(staffP(s), u))).map(a => a.id);

  // ---- locks and wrong passwords
  const TRIES = 7;
  // a lock with an end time (the sheet's pause on the admin account after wrong passwords) ends by itself; the others wait for the admin
  const lockActive = (l, now) => !!(l && l.on && !(Number(l.until) > 0 && Number(l.until) <= now));
  // a wrong password without network: 7 lock the account on this phone too. prev = the count so far -> the new count, and whether it locks
  const wrongPin = prev => { const n = (prev || 0) + 1; return { n, lock: n >= TRIES }; };

  // ---- chemical readings: is the box wrong? (part v = percent, dr = barrels, anything else = litres a day)
  const chemBad = (part, x) => part === 'v' ? x == null || x < 0 || x > 100 : part === 'dr' ? x == null || x < 0 || x > 999 || Math.round(x) !== x : x == null || x < 0 || x > 100000;

  // ---- the time of a stop
  /* which production day a stop's time is on: النهارده / امبارح (6 الصبح لـ 6 الصبح), so the morning shift can write a stop of
     4 الفجر. hmv = "H:MM" in 24 h, day = the production day "YYYY-MM-DD", startHour = when the production day starts */
  const tsOn = (hmv, day, startHour) => { const [hh, mm] = hmv.split(':').map(Number), [a] = lib().dayWindow(day, startHour), d = new Date(a); d.setHours(hh, mm || 0, 0, 0); if (hh < startHour) d.setDate(d.getDate() + 1); return d.getTime(); };
  const SKEW = 60000;   // a clock a minute ahead is not "the future"
  const MSG = {
    future: 'الساعة دي لسه مجتش. لو كانت امبارح اختار «امبارح»',
    pickReason: 'اختار سبب الوقفة', writeReason: 'اكتب السبب',
    needBack: 'اكتب رجع الساعة كام. لو البير لسه واقف استخدم "لأ، واقف"', backAfter: 'وقت الرجوع لازم يبقى بعد وقت الوقفة',
    clash: 'الوقت ده متداخل مع وقفة تانية', clashOpen: 'الوقت ده متداخل مع وقفة تانية. عدّل الوقفة اللي قبلها',
    beforeStop: 'الوقت ده قبل ما البير يقف',
  };
  // the reason of a stop: picked, and written when it is "Other" (OTHER = the value of that option)
  const stopReasonErr = (reason, other, OTHER) => !reason ? MSG.pickReason : reason === OTHER && !other ? MSG.writeReason : '';
  // editing or adding a stop with a start s and an end e (null = still down). stops = all the stops, editId = the one being edited
  const stopTimeErr = ({ s, e, isEdit, wellId, editId, stops, now }) => {
    if (s > now + SKEW || (e != null && e > now + SKEW)) return MSG.future;
    if (!isEdit && e == null) return MSG.needBack;
    if (e != null && e <= s) return MSG.backAfter;
    if (stops.some(x => x.w === wellId && x.id !== editId && x.s < (e == null ? Infinity : e) && (x.e == null || x.e > s))) return MSG.clash;
    return '';
  };
  // a well goes down at s: not in the future, and not inside another stop of that well
  const downErr = ({ s, wellId, stops, now }) => s > now + SKEW ? MSG.future : stops.some(x => x.w === wellId && (x.e == null || x.e > s)) ? MSG.clashOpen : '';
  // the well runs again at t, ending the open stop `open`
  const upErr = (t, open, now) => t > now + SKEW ? MSG.future : t < open.s ? MSG.beforeStop : '';

  // ---- versions: is "a" newer than "b" (x.y.z)?
  const newerV = (a, b) => { const x = String(a || '').split('.').map(Number), y = String(b || '').split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false; };

  root.RULES = { digits, phoneKey, staffP, staffS, isMe, PLK, planItems, unseenItems, myAreas, TRIES, lockActive, wrongPin, chemBad, tsOn, SKEW, MSG, stopReasonErr, stopTimeErr, downErr, upErr, newerV };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RULES;
})(typeof window !== 'undefined' ? window : globalThis);
