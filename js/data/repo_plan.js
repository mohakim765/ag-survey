/* DATA layer, repository slice "plan": the plan of an area and a day: staff, jobs, maintenance, work on wells, tasks.
   The rules are in repo.js (what a repository function is, and may not do). Functions are added to REPO.plan.

   Record kinds: ps (the people of an area that day, S.plan[day|area].staff), pj (a job box of the day, S.jobs[day]: its own
   people), pm / pw / pt (maintenance, work on a well, a task: S.plan[day|area].maint / work / tasks).
   Each function below is the old handler's writes, in the same order: change the state, mark the record, write the change-log
   line. The screen reads the inputs, checks them (RULES), and passes plain values: the area's NAME for the change log (areaName),
   the id of a new item (`uid()` of the screen, taken just before the call), the day (the production day being viewed).
   The screen saves and draws after the call. The people are entries like "name" or "name · phone". */
(function (root) {
  'use strict';
  const R = root.REPO, K = root.KEYS || (typeof require === 'function' ? require('./keys.js') : null);
  const KIND = { maint: 'pm', work: 'pw', tasks: 'pt' };   // the list of a plan -> the record kind of its items
  const blank = () => ({ staff: [], maint: [], work: [], tasks: [] });
  // reads (the repository's own copy; the screens read through their own planFor / jobsFor)
  const get = (day, aid) => { const S = R.S(); return (S.plan && S.plan[day + '|' + aid]) || blank(); };
  const jobsOf = day => { const S = R.S(); return (S.jobs && S.jobs[day]) || []; };
  const jobGet = (day, id) => jobsOf(day).find(j => j.id === id);

  // the plan of an area on a day; made (empty) when there is none
  function obj(day, aid) { const S = R.S(); S.plan = S.plan || {}; return S.plan[day + '|' + aid] || (S.plan[day + '|' + aid] = blank()); }

  // ---- staff (ps) and the job boxes (pj)
  // `add` = the people who are not in the list yet (the screen checks that, by name). Into an area's list:
  function addStaff(day, aid, add, areaName) {
    R.hold(K.ps(day, aid)); obj(day, aid).staff.push(...add); R.mark(K.ps(day, aid));
    R.audit('plan', areaName, 'توزيعة الأفراد', '', add.join('، '), day);
    return add;
  }
  // ...into a job box (it carries the time of the change)
  function addJobStaff(day, jobId, add) {
    const j = jobGet(day, jobId); if (!j) return null;
    R.hold(K.pj(day, j.id)); j.staff.push(...add); j.t = Date.now(); R.mark(K.pj(day, j.id));
    R.audit('plan', j.k, 'توزيعة الأفراد', '', add.join('، '), day);
    return add;
  }
  // a new job box: id (taken by the screen), its name `k`, its people
  function addJob(day, id, k, people) {
    const S = R.S(); S.jobs = S.jobs || {}; const list = S.jobs[day] || (S.jobs[day] = []);
    const j = Object.assign({ id, k, staff: people }, R.stamp()); list.push(j); R.mark(K.pj(day, j.id));
    R.audit('plan', k, 'خانة في التوزيعة', '', people.join('، '), day);
    return j;
  }
  // delete a job box. `j` = the box as the screen showed it when it asked "sure?" (the change log keeps what was in it then)
  function delJob(day, j) {
    const S = R.S(); S.jobs[day] = jobsOf(day).filter(x => x.id !== j.id); R.mark(K.pj(day, j.id));
    R.audit('plan', j.k, 'مسح خانة', j.staff.join('، '), '', day);
  }
  // take the person at place `i` out of an area's list (a place that is not there takes nobody, and is still logged)
  function removeStaff(day, aid, i, areaName) {
    R.hold(K.ps(day, aid)); const pl = obj(day, aid); const n = pl.staff.splice(i, 1)[0]; R.mark(K.ps(day, aid));
    R.audit('plan', areaName, 'توزيعة الأفراد', n, '', day);
    return n;
  }
  // ...out of a job box
  function removeJobStaff(day, jobId, i) {
    const j = jobGet(day, jobId); if (!j) return undefined;
    R.hold(K.pj(day, j.id)); const n = j.staff.splice(i, 1)[0]; j.t = Date.now(); R.mark(K.pj(day, j.id));
    R.audit('plan', j.k, 'توزيعة الأفراد', n, '', day);
    return n;
  }
  // an area's list as yesterday's (not logged, as before)
  function copyStaff(day, aid, prevDay) {
    R.hold(K.ps(day, aid)); const pl = obj(day, aid); pl.staff = get(prevDay, aid).staff.slice(); R.mark(K.ps(day, aid));
  }
  // every area that has people yesterday and none today, and (when today has no job box) yesterday's job boxes: one line in the
  // change log. `areaIds` = the ids of the areas; `newId` = the screen's uid, called once for each job box copied.
  function copyDay(day, prevDay, areaIds, newId) {
    const S = R.S();
    for (const aid of areaIds) { const y = get(prevDay, aid).staff; if (y.length && !get(day, aid).staff.length) { R.hold(K.ps(day, aid)); obj(day, aid).staff = y.slice(); R.mark(K.ps(day, aid)); } }
    if (!jobsOf(day).length) for (const j of jobsOf(prevDay)) { S.jobs[day] = S.jobs[day] || []; const n = Object.assign({ id: newId(), k: j.k, staff: j.staff.slice() }, R.stamp()); S.jobs[day].push(n); R.mark(K.pj(day, n.id)); }
    R.audit('plan', 'كل المناطق', 'توزيعة الأفراد', '', 'زي امبارح', day);
  }

  // ---- maintenance (pm), work on a well (pw), tasks (pt)
  // an item = { id, by, byn, t } + `f` (its own fields) + { st: 1 } when the well is going to stop (`st` true). `what` = the text of the change log
  function addMaint(day, aid, id, f, st, areaName, what) {
    const it = Object.assign({ id }, R.stamp(), f, st ? { st: 1 } : {}); obj(day, aid).maint.push(it); R.mark(K.pm(day, aid, it.id));
    R.audit('plan', areaName, 'صيانة', '', what, day);
    return it;
  }
  function addWork(day, aid, id, f, st, areaName, what) {
    const it = Object.assign({ id }, R.stamp(), f, st ? { st: 1 } : {}); obj(day, aid).work.push(it); R.mark(K.pw(day, aid, it.id));
    R.audit('plan', areaName, 'شغل على بير', '', what, day);
    return it;
  }
  // a task: what is wanted (x), on which well (w, or null); not done yet
  function addTask(day, aid, id, x, w, areaName) {
    const it = Object.assign({ id }, R.stamp(), { x, w, done: null }); obj(day, aid).tasks.push(it); R.mark(K.pt(day, aid, it.id));
    R.audit('plan', areaName, 'مهمة', '', x, day);
    return it;
  }
  // delete an item of the list `k` ('maint' | 'work' | 'tasks') of an area's plan: no matter if it is there
  function del(day, aid, k, id, areaName) {
    const pl = obj(day, aid); pl[k] = pl[k].filter(x => x.id !== id); R.mark(K.make(KIND[k], day, aid, id));
    R.audit('plan', areaName, 'مسح', k, '', day);
  }
  // a task done (checked) or not done again. false when there is no such task (nothing marked or logged)
  function taskDone(day, aid, taskId, checked, areaName) {
    const pl = obj(day, aid), x = pl.tasks.find(q => q.id === taskId); if (!x) return false;
    x.done = checked ? R.stamp() : null; R.mark(K.pt(day, aid, x.id));
    R.audit('plan', areaName, 'مهمة', checked ? '' : 'خلصت', checked ? 'خلصت: ' + x.x : x.x, day);
    return true;
  }

  R.plan = Object.assign(R.plan || {}, { obj, addStaff, addJobStaff, addJob, delJob, removeStaff, removeJobStaff, copyStaff, copyDay, addMaint, addWork, addTask, del, taskDone });
  if (typeof module !== 'undefined' && module.exports) module.exports = R.plan;
})(typeof window !== 'undefined' ? window : globalThis);
