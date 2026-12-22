/* Golem planner core (Phase 4.1): recurrence, time zones, reminders.
   Pure logic, no DOM and no network. Loaded by index.html before app.js and by the Node tests.

   Task fields (all optional except title; old planner items {id,date,time,title,kind} keep working):
     date 'YYYY-MM-DD', time 'HH:MM' (24h, blank = all day), tz (IANA zone the time is in),
     priority 'high'|'normal'|'low', status 'todo'|'doing'|'done'|'cancelled', est (minutes),
     project, after [task ids it waits on], repeat 'none'|'daily'|'weekdays'|'weekly'|'monthly'|'yearly',
     recur {freq, interval, byday:[0-6], until:'YYYY-MM-DD', count} (wins over repeat),
     skip ['YYYY-MM-DD' of occurrences removed], moved {'YYYY-MM-DD': {date, time}} (one occurrence moved),
     doneOn {'YYYY-MM-DD': iso} (completed occurrences of a repeating task),
     remindAt ('none'|'at time'|'10 min before'|'30 min before'|'1 hour before'|'1 day before') or remind [minutes before],
     hist [{at, ev}] (task history).

   Reminder state (persisted by the app, so restarts resume where they left off):
     {lastCheck: ms, log: {key: {status, at, tries, next, title, fireAt, late}}, snooze: {key: untilMs}, dismissed: {key: ms}}
   status: 'claimed' (being shown) | 'delivered' (the notification system confirmed it) | 'shown' (shown inside Golem only)
           | 'failed' (delivery error, will retry) | 'missed' (too old to alert; listed only) | 'dismissed' | 'snoozed'
   A reminder is never marked 'delivered' unless the delivery mechanism confirmed it. */
(function (root) {
  'use strict';
  const DAY = 864e5, MIN = 6e4;
  const pad = n => String(n).padStart(2, '0');
  const isYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const isHm = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
  const ymdParts = s => String(s).split('-').map(Number);
  const ymdOf = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate()); };
  const addDaysYmd = (s, n) => { const [y, m, d] = ymdParts(s); return ymdOf(y, m, d + n); };
  const dowOf = s => { const [y, m, d] = ymdParts(s); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
  const daysBetween = (a, b) => { const [y1, m1, d1] = ymdParts(a), [y2, m2, d2] = ymdParts(b); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY); };
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

  function localZone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } }
  function validZone(tz) { try { new Intl.DateTimeFormat('en-US', {timeZone: tz}); return true; } catch (e) { return false; } }
  const fmtCache = {};
  function partsIn(ms, tz) {
    const f = fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'}));
    const o = {}; f.formatToParts(new Date(ms)).forEach(p => { o[p.type] = p.value; });
    return {y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second};
  }
  function offsetAt(ms, tz) { const p = partsIn(ms, tz); return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000; }

  /* Wall-clock date+time in a zone -> UTC ms.
     Spring-forward gap (time that doesn't exist): moves forward by the gap (02:30 -> 03:30).
     Fall-back overlap (time that happens twice): uses the first one. */
  function zonedToUtc(date, time, tz) {
    const [y, m, d] = ymdParts(date), [hh, mm] = (isHm(time) ? time : '00:00').split(':').map(Number);
    const wall = Date.UTC(y, m - 1, d, hh, mm);
    const cands = [];
    for (const probe of [wall - DAY, wall, wall + DAY]) { const ms = wall - offsetAt(probe, tz); const p = partsIn(ms, tz); if (Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) === wall) cands.push(ms); }
    if (cands.length) return Math.min(...cands);
    return wall - offsetAt(wall - DAY, tz);   // gap: use the offset in force before the change
  }
  function utcToZoned(ms, tz) { const p = partsIn(ms, tz); return {date: p.y + '-' + pad(p.mo) + '-' + pad(p.d), time: pad(p.h) + ':' + pad(p.mi)}; }

  function recurOf(task) {
    if (task.recur && task.recur.freq && task.recur.freq !== 'none') return Object.assign({interval: 1}, task.recur);
    const r = String(task.repeat || 'none').toLowerCase();
    if (r === 'daily') return {freq: 'daily', interval: 1};
    if (r === 'weekdays') return {freq: 'weekly', interval: 1, byday: [1, 2, 3, 4, 5]};
    if (r === 'weekly' || r === 'monthly' || r === 'yearly') return {freq: r, interval: 1};
    return null;
  }
  const isRepeating = task => !!recurOf(task);

  /* Original (unmoved) occurrence dates from the start date up to toYmd, in order. */
  function baseDates(task, toYmd, limit = 2000) {
    if (!isYmd(task.date)) return [];
    const r = recurOf(task); if (!r) return task.date <= toYmd ? [task.date] : [];
    const out = [], iv = Math.max(1, parseInt(r.interval, 10) || 1), until = isYmd(r.until) ? r.until : null, count = parseInt(r.count, 10) || 0;
    const [sy, sm, sd] = ymdParts(task.date);
    const stop = d => (until && d > until) || d > toYmd || (count && out.length >= count) || out.length >= limit;
    if (r.freq === 'daily') { for (let i = 0; ; i += iv) { const d = addDaysYmd(task.date, i); if (stop(d)) break; out.push(d); } }
    else if (r.freq === 'weekly') {
      const days = (Array.isArray(r.byday) && r.byday.length ? r.byday : [dowOf(task.date)]).map(Number).sort();
      const week0 = addDaysYmd(task.date, -dowOf(task.date));
      outer: for (let w = 0; ; w += iv) { for (const dw of days) { const d = addDaysYmd(week0, w * 7 + dw); if (d < task.date) continue; if (stop(d)) break outer; out.push(d); } if (addDaysYmd(week0, w * 7) > toYmd) break; }
    } else if (r.freq === 'monthly') {
      for (let i = 0; ; i += iv) { const y = sy + Math.floor((sm - 1 + i) / 12), m = (sm - 1 + i) % 12 + 1; const first = ymdOf(y, m, 1); if (first > toYmd || (until && first > until) || (count && out.length >= count) || out.length >= limit) break; if (sd > daysInMonth(y, m)) continue; const d = ymdOf(y, m, sd); if (!stop(d)) out.push(d); }
    } else if (r.freq === 'yearly') {
      for (let i = 0; ; i += iv) { const y = sy + i; if (ymdOf(y, 1, 1) > toYmd || (count && out.length >= count) || out.length >= limit) break; if (sd > daysInMonth(y, sm)) continue; const d = ymdOf(y, sm, sd); if (stop(d)) break; out.push(d); }
    }
    return out;
  }

  /* Occurrences that fall between fromYmd and toYmd (inclusive), after skips and moves.
     Each: {key, orig, date, time, moved, done}. key = taskId@originalDate stays stable across moves. */
  function occurrences(task, fromYmd, toYmd) {
    if (!task || task.status === 'cancelled') return [];
    const moved = task.moved || {}, skip = new Set(task.skip || []), out = [];
    const farthestBack = Object.keys(moved).reduce((mx, k) => { const v = moved[k]; return v && isYmd(v.date) ? Math.max(mx, daysBetween(v.date, k)) : mx; }, 0);
    for (const orig of baseDates(task, addDaysYmd(toYmd, farthestBack))) {
      if (skip.has(orig)) continue;
      const mv = moved[orig], date = mv && isYmd(mv.date) ? mv.date : orig, time = mv && mv.time !== undefined ? mv.time : (task.time || '');
      if (date < fromYmd || date > toYmd) continue;
      out.push({key: task.id + '@' + orig, orig, date, time: isHm(time) ? time : '', moved: !!mv, done: isOccDone(task, orig)});
    }
    return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }
  function isOccDone(task, orig) { return isRepeating(task) ? !!(task.doneOn && task.doneOn[orig]) : task.status === 'done'; }

  function nextOccurrence(task, nowMs, tz) {
    const zone = task.tz || tz || localZone(), today = utcToZoned(nowMs, zone).date;
    const list = occurrences(task, addDaysYmd(today, -1), addDaysYmd(today, 800));
    return list.find(o => !o.done && (o.date > today || (o.date === today && (!o.time || zonedToUtc(o.date, o.time, zone) >= nowMs - 60 * MIN)))) || null;
  }

  function blockedBy(task, tasks) {
    return (task.after || []).map(id => tasks.find(t => t && t.id === id)).filter(t => t && t.status !== 'done' && t.status !== 'cancelled');
  }

  const REMIND_WORDS = {'none': [], 'at time': [0], '10 min before': [10], '30 min before': [30], '1 hour before': [60], '1 day before': [1440]};
  function remindOffsets(task) {
    if (Array.isArray(task.remind)) return task.remind.map(Number).filter(n => Number.isFinite(n) && n >= 0 && n <= 40320);
    return (REMIND_WORDS[String(task.remindAt || 'none').toLowerCase()] || []).slice();
  }

  /* Reminders whose time has come since the last check.
     opts: {tz, graceMin (default 15), lookbackHours (default 24), allDayAt 'HH:MM' (default 08:00)}.
     Returns {due: [...], missed: [...]}: due ones should alert now (late=true if after their time);
     missed ones are older than the grace window (or than the lookback) and are only listed, never re-alerted one by one. */
  function collectReminders(tasks, state, nowMs, opts = {}) {
    const tz = opts.tz || localZone(), grace = (opts.graceMin ?? 15) * MIN, lookback = (opts.lookbackHours ?? 24) * 36e5, allDayAt = isHm(opts.allDayAt) ? opts.allDayAt : '08:00';
    const st = normState(state), due = [], missed = [];
    const todayLocal = utcToZoned(nowMs, tz).date;
    for (const task of tasks || []) {
      if (!task || !task.id || task.status === 'done' || task.status === 'cancelled') continue;
      const offs = remindOffsets(task); if (!offs.length) continue;
      const zone = task.tz && validZone(task.tz) ? task.tz : tz;
      for (const o of occurrences(task, addDaysYmd(todayLocal, -2), addDaysYmd(todayLocal, 3))) {
        if (o.done) continue;
        const at = zonedToUtc(o.date, o.time || allDayAt, zone);
        for (const off of offs) {
          const key = o.key + '|' + off + '|' + new Date(at).toISOString().slice(0, 16);
          if (st.dismissed[key]) continue;
          const rec = st.log[key], snoozedTo = st.snooze[key], fireAt = snoozedTo || at - off * MIN;
          let retry = false;
          if (rec) {
            if (rec.status === 'claimed' && nowMs - rec.at > 2 * MIN) retry = true;          // crashed while showing
            else if (rec.status === 'failed' && !(rec.next > nowMs)) retry = true;            // retry after back-off
            else if (rec.status === 'snoozed' && snoozedTo && snoozedTo <= nowMs) retry = true;
            else continue;                                                                    // delivered, shown, missed, final failure, waiting
          }
          if (fireAt > nowMs) continue;
          const item = {key, task: task.id, title: task.title, occ: o, fireAt, offset: off, late: nowMs - fireAt > MIN, retry};
          if (nowMs - fireAt > lookback || (!retry && nowMs - fireAt > grace)) missed.push(item); else due.push(item);
        }
      }
    }
    due.sort((a, b) => a.fireAt - b.fireAt); missed.sort((a, b) => a.fireAt - b.fireAt);
    return {due, missed};
  }

  function normState(s) {
    s = s && typeof s === 'object' ? s : {};
    if (!s.log || typeof s.log !== 'object') s.log = {};
    if (!s.snooze || typeof s.snooze !== 'object') s.snooze = {};
    if (!s.dismissed || typeof s.dismissed !== 'object') s.dismissed = {};
    return s;
  }
  /* Mark a reminder as being shown before showing it, so a second tab/device that loads the same state
     doesn't show it again (the saved claim is what other copies see). */
  function claim(state, r, nowMs, device) {
    const s = normState(state), prev = s.log[r.key];
    s.log[r.key] = {status: 'claimed', at: nowMs, tries: (prev && prev.tries) || 0, title: r.title, fireAt: r.fireAt, late: !!r.late, device: device || ''};
    delete s.snooze[r.key];
    return s.log[r.key];
  }
  /* result: 'delivered' only when the notification system confirmed it; 'shown' = inside Golem only; 'failed' = error. */
  function recordDelivery(state, key, result, nowMs, detail) {
    const s = normState(state), rec = s.log[key] || {tries: 0};
    rec.tries = (rec.tries || 0) + 1; rec.at = nowMs;
    if (result === 'delivered' || result === 'shown') { rec.status = result; delete rec.next; }
    else { rec.status = rec.tries >= 3 ? 'failed-final' : 'failed'; rec.next = nowMs + [1, 5, 15][Math.min(rec.tries - 1, 2)] * MIN; rec.error = String(detail || 'delivery failed').slice(0, 120); }
    s.log[key] = rec; return rec;
  }
  function recordMissed(state, items, nowMs) {
    const s = normState(state);
    for (const m of items) if (!s.log[m.key]) s.log[m.key] = {status: 'missed', at: nowMs, tries: 0, title: m.title, fireAt: m.fireAt};
    return s;
  }
  function snooze(state, key, minutes, nowMs) { const s = normState(state); s.snooze[key] = nowMs + Math.max(1, minutes) * MIN; s.log[key] = Object.assign(s.log[key] || {}, {status: 'snoozed', at: nowMs}); return s.snooze[key]; }
  function dismiss(state, key, nowMs) { const s = normState(state); s.dismissed[key] = nowMs; delete s.snooze[key]; s.log[key] = Object.assign(s.log[key] || {}, {status: 'dismissed', at: nowMs}); }
  /* Keep the saved state small: forget entries older than `days`. */
  function prune(state, nowMs, days = 14) {
    const s = normState(state), old = nowMs - days * DAY;
    for (const k of Object.keys(s.log)) if ((s.log[k].fireAt || s.log[k].at || 0) < old) delete s.log[k];
    for (const k of Object.keys(s.dismissed)) if (s.dismissed[k] < old) delete s.dismissed[k];
    for (const k of Object.keys(s.snooze)) if (s.snooze[k] < old) delete s.snooze[k];
    return s;
  }

  /* Complete, skip or move one occurrence; plain tasks complete as a whole. Adds a history line. */
  function history(task, ev, nowMs) { task.hist = (Array.isArray(task.hist) ? task.hist : []).concat({at: new Date(nowMs).toISOString(), ev: String(ev).slice(0, 120)}).slice(-50); }
  function completeOcc(task, orig, nowMs, undo) {
    if (isRepeating(task)) { task.doneOn = task.doneOn || {}; if (undo) delete task.doneOn[orig]; else task.doneOn[orig] = new Date(nowMs).toISOString(); history(task, (undo ? 'undid done ' : 'done ') + orig, nowMs); }
    else { task.status = undo ? 'todo' : 'done'; task.doneAt = undo ? '' : new Date(nowMs).toISOString(); history(task, undo ? 'reopened' : 'done', nowMs); }
  }
  function skipOcc(task, orig, nowMs) { task.skip = Array.from(new Set((task.skip || []).concat(orig))); history(task, 'skipped ' + orig, nowMs); }
  function moveOcc(task, orig, date, time, nowMs) {
    if (!isYmd(date)) throw new Error('bad date'); if (time && !isHm(time)) throw new Error('bad time');
    if (isRepeating(task)) { task.moved = Object.assign({}, task.moved, {[orig]: {date, time: time || ''}}); history(task, 'moved ' + orig + ' to ' + date + (time ? ' ' + time : ''), nowMs); }
    else { task.date = date; task.time = time || ''; history(task, 'rescheduled to ' + date + (time ? ' ' + time : ''), nowMs); }
  }
  /* Totals for completion tracking over a date range. */
  function progress(tasks, fromYmd, toYmd) {
    let total = 0, done = 0, minutes = 0, doneMin = 0;
    for (const t of tasks || []) for (const o of occurrences(t, fromYmd, toYmd)) { total++; const m = +t.est || 0; minutes += m; if (o.done) { done++; doneMin += m; } }
    return {total, done, minutes, doneMin};
  }

  const api = {zonedToUtc, utcToZoned, occurrences, nextOccurrence, isRepeating, recurOf, blockedBy, remindOffsets, collectReminders,
    claim, recordDelivery, recordMissed, snooze, dismiss, prune, completeOcc, skipOcc, moveOcc, progress, history, localZone, validZone, addDaysYmd, REMIND_WORDS};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GolemPlanner = api;
})(typeof window !== 'undefined' ? window : globalThis);
