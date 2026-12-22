/* Golem calendar, email and briefing core (Phase 4.2). Pure logic, no DOM, no network.
   Loaded by index.html after planner-core.js and before app.js, and by the Node tests.
   Events here: {id, calId, cal, title, start (ms), end (ms|null), allDay, loc, declined, free}.
   Email threads here hold metadata only (subject, sender, date, snippet); bodies are never kept. */
(function (root) {
  'use strict';
  const MIN = 6e4, DAY = 864e5;
  const P = root.GolemPlanner || (typeof require === 'function' ? require('./planner-core.js') : null);
  const norm = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const isYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const isHm = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
  const endOf = e => (e.end && e.end > e.start ? e.end : e.start + 60 * MIN);   // unknown end: assume 1 hour

  /* Busy intervals: timed events that block time (not all-day, not declined, not marked free),
     plus timed planner occurrences (est minutes, default 30). */
  function busyFrom(events, planBlocks) {
    const out = [];
    for (const e of events || []) if (e && !e.allDay && !e.declined && !e.free && Number.isFinite(e.start)) out.push({start: e.start, end: endOf(e), title: e.title, src: 'calendar', id: e.id, cal: e.cal});
    for (const b of planBlocks || []) if (b && Number.isFinite(b.start)) out.push({start: b.start, end: b.end || b.start + 30 * MIN, title: b.title, src: 'planner', id: b.id});
    return out.sort((a, b) => a.start - b.start);
  }
  /* Planner occurrences between two dates as busy blocks. */
  function planBlocks(tasks, fromYmd, toYmd, tz) {
    const out = [];
    if (!P) return out;
    for (const t of tasks || []) for (const o of P.occurrences(t, fromYmd, toYmd)) {
      if (!o.time || o.done) continue;
      const start = P.zonedToUtc(o.date, o.time, t.tz || tz), mins = Math.max(5, Math.min(600, +t.est || 30));
      out.push({start, end: start + mins * MIN, title: t.title, id: o.key});
    }
    return out;
  }
  /* Overlaps between busy items. The same event copied on two calendars (same title and start) is not a conflict. */
  function conflicts(events, blocks) {
    const busy = busyFrom(events, blocks), out = [];
    for (let i = 0; i < busy.length; i++) for (let j = i + 1; j < busy.length && busy[j].start < busy[i].end; j++) {
      const a = busy[i], b = busy[j];
      if (a.start === b.start && norm(a.title) === norm(b.title)) continue;
      if (b.start < a.end && a.start < b.end) out.push({a, b, start: Math.max(a.start, b.start), end: Math.min(a.end, b.end)});
    }
    return out;
  }
  /* Free gaps of at least `minutes` inside [from, to). */
  function freeSlots(busy, from, to, minutes) {
    const out = []; let cur = from;
    for (const b of busy.filter(x => x.end > from && x.start < to).sort((x, y) => x.start - y.start)) {
      if (b.start - cur >= minutes * MIN) out.push({start: cur, end: b.start});
      cur = Math.max(cur, b.end);
    }
    if (to - cur >= minutes * MIN) out.push({start: cur, end: to});
    return out;
  }
  /* Suggest start times for a block of `minutes` over the next `days` days, inside a daily window,
     on 15-minute steps, earliest first, never in the past. */
  function suggestTimes(events, blocks, opts) {
    const o = Object.assign({days: 7, minutes: 60, window: ['07:00', '21:30'], limit: 5, perDay: 2}, opts || {});
    if (!P || !isYmd(o.from) || !(o.minutes > 0)) return [];
    const busy = busyFrom(events, blocks), out = [];
    for (let d = 0; d < o.days && out.length < o.limit; d++) {
      const day = P.addDaysYmd(o.from, d);
      let from = P.zonedToUtc(day, o.window[0], o.tz); const to = P.zonedToUtc(day, o.window[1], o.tz);
      if (o.now && from < o.now) from = Math.ceil(o.now / (15 * MIN)) * 15 * MIN;
      let n = 0;
      for (const g of freeSlots(busy, from, to, o.minutes)) {
        if (n >= o.perDay || out.length >= o.limit) break;
        const start = Math.ceil(g.start / (15 * MIN)) * 15 * MIN;
        if (start + o.minutes * MIN <= g.end) { const z = P.utcToZoned(start, o.tz); out.push({date: z.date, time: z.time, start, end: start + o.minutes * MIN}); n++; }
      }
    }
    return out;
  }
  function searchEvents(events, query, limit = 20) {
    const words = norm(query).split(' ').filter(Boolean); if (!words.length) return [];
    return (events || []).filter(e => { const h = norm(e.title + ' ' + (e.loc || '') + ' ' + (e.cal || '')); return words.every(w => h.includes(w)); }).slice(0, limit);
  }
  /* An event that already looks like this one: same title (ignoring case and punctuation), start within 15 minutes. */
  function findDuplicate(events, title, start) {
    return (events || []).find(e => !e.allDay && norm(e.title) === norm(title) && Math.abs(e.start - start) <= 15 * MIN) || null;
  }
  /* create_event input. Never adds guests; notifications off, so nobody is emailed. */
  function buildCreate(req) {
    const title = String(req.title || '').trim();
    if (!title || title.length > 200) throw new Error('A title is needed (200 characters at most).');
    if (!isYmd(req.date) || !isHm(req.time)) throw new Error('A date (YYYY-MM-DD) and a time (HH:MM) are needed.');
    const minutes = Math.round(+req.minutes || 60);
    if (!(minutes >= 5 && minutes <= 720)) throw new Error('Length must be 5 minutes to 12 hours.');
    if (!req.tz || (P && !P.validZone(req.tz))) throw new Error('Unknown time zone.');
    const start = P.zonedToUtc(req.date, req.time, req.tz), end = P.utcToZoned(start + minutes * MIN, req.tz);
    const input = {summary: title, startTime: req.date + 'T' + req.time + ':00', endTime: end.date + 'T' + end.time + ':00', timeZone: req.tz, notificationLevel: 'NONE'};
    if (req.calendarId) input.calendarId = String(req.calendarId);
    if (req.location) input.location = String(req.location).slice(0, 200);
    if (req.description) input.description = String(req.description).slice(0, 1000);
    return {input, start, end: start + minutes * MIN};
  }
  function buildMove(ev, date, time, tz) {
    if (!ev || !ev.id) throw new Error('That event can\'t be changed from Golem.');
    if (!isYmd(date) || !isHm(time)) throw new Error('A date (YYYY-MM-DD) and a time (HH:MM) are needed.');
    const mins = Math.round((endOf(ev) - ev.start) / MIN), start = P.zonedToUtc(date, time, tz), end = P.utcToZoned(start + mins * MIN, tz);
    const input = {eventId: ev.id, startTime: date + 'T' + time + ':00', endTime: end.date + 'T' + end.time + ':00', timeZone: tz, notificationLevel: 'NONE'};
    if (ev.calId) input.calendarId = ev.calId;
    return input;
  }

  /* ---- email (metadata only) ---- */
  const addr = s => { const m = String(s || '').match(/<([^>]+)>/); return (m ? m[1] : String(s || '')).trim().toLowerCase(); };
  /* Turn a search_threads / get_thread payload into small records; keeps no message bodies. */
  function cleanThreads(payload) {
    const list = Array.isArray(payload) ? payload : (payload && (payload.threads || payload.items)) || [];
    return list.filter(t => t && t.id).map(t => {
      const msgs = Array.isArray(t.messages) ? t.messages : [], last = msgs.reduce((a, m) => (!a || +new Date(m.date) >= +new Date(a.date) ? m : a), null) || t;
      return {id: String(t.id), subject: String(t.subject || last.subject || '(no subject)').slice(0, 160), snippet: String(last.snippet || t.snippet || '').slice(0, 200),
        from: String(last.sender || t.sender || ''), date: +new Date(last.date || t.date) || 0, labels: (last.labelIds || t.labelIds || []).map(String),
        count: +t.messageCount || msgs.length || 1, url: /^https:\/\//.test(String(t.viewUrl || '')) ? String(t.viewUrl) : ''};
    });
  }
  const ASK = /\?|\b(please|can you|could you|let me know|rsvp|confirm|reply|respond|deadline|due|sign up|form)\b/i;
  /* Threads that probably want a reply: the last message is from someone else, it asks something,
     it isn't promotions/social/updates, and it is 1-14 days old (or unread). */
  function followUps(threads, myAddresses, now, opts) {
    const o = Object.assign({minDays: 1, maxDays: 14}, opts || {}), me = new Set((myAddresses || []).map(addr));
    return (threads || []).filter(t => {
      if (!t.date || me.has(addr(t.from)) || t.labels.includes('SENT')) return false;   // last message is mine
      if (t.labels.some(l => /CATEGORY_(PROMOTIONS|SOCIAL|UPDATES|FORUMS)|SPAM|TRASH/.test(l))) return false;
      if (/no-?reply|notifications?@|mailer-daemon/i.test(t.from)) return false;
      const age = (now - t.date) / DAY, unread = t.labels.includes('UNREAD');
      return age <= o.maxDays && (age >= o.minDays || unread) && ASK.test(t.subject + ' ' + t.snippet);
    }).sort((a, b) => a.date - b.date).map(t => Object.assign({}, t, {days: Math.floor((now - t.date) / DAY)}));
  }

  /* ---- briefings ---- */
  const SECTIONS = ['schedule', 'tasks', 'deadlines', 'conflicts', 'followups'];
  /* data: {now, tz, events, tasks, assignments:[{title,course,due(ms),done}], followUps (null = email not checked),
           calendarState: 'ok'|'none'|'err'|..., emailState}. opts: {kind:'daily'|'weekly', sections:[...]}.
     Returns {title, sections:[{key, name, items:[string], note}]}: missing sources say so instead of inventing. */
  function briefing(data, opts) {
    const o = Object.assign({kind: 'daily', sections: SECTIONS}, opts || {}), d = data || {}, tz = d.tz || (P ? P.localZone() : 'UTC');
    const today = P.utcToZoned(d.now, tz).date, days = o.kind === 'weekly' ? 7 : 1, last = P.addDaysYmd(today, days - 1);
    const fromMs = P.zonedToUtc(today, '00:00', tz), toMs = P.zonedToUtc(P.addDaysYmd(last, 1), '00:00', tz);
    const when = ms => { const z = P.utcToZoned(ms, tz); return (o.kind === 'weekly' ? z.date + ' ' : '') + z.time; };
    const out = [], calOk = d.calendarState === 'ok';
    const add = (key, name, items, note) => { if (o.sections.includes(key)) out.push({key, name, items, note: note || ''}); };
    const evs = (d.events || []).filter(e => e.start < toMs && (e.allDay ? e.start >= fromMs - DAY : endOf(e) > fromMs) && !e.declined);
    add('schedule', o.kind === 'weekly' ? 'This week' : 'Today', calOk ? evs.slice(0, 40).map(e => (e.allDay ? (o.kind === 'weekly' ? P.utcToZoned(e.start + 12 * 36e5, tz).date + ' ' : '') + 'All day' : when(e.start)) + ' · ' + e.title) : [],
      calOk ? (evs.length ? '' : 'Nothing on the calendar.') : 'Google Calendar isn\'t connected here, so the schedule is unknown.');
    const tasks = [];
    for (const t of d.tasks || []) for (const oc of P.occurrences(t, today, last)) if (!oc.done) tasks.push({k: oc.date + (oc.time || '99'), s: (o.kind === 'weekly' ? oc.date + ' ' : '') + (oc.time || 'any time') + ' · ' + t.title + (t.priority === 'high' ? ' (high)' : '')});
    add('tasks', 'Planner', tasks.sort((a, b) => a.k.localeCompare(b.k)).map(x => x.s), tasks.length ? '' : 'Nothing in the planner.');
    const dl = (d.assignments || []).filter(a => !a.done && a.due && a.due < toMs + (o.kind === 'weekly' ? 0 : DAY)).sort((a, b) => a.due - b.due);
    add('deadlines', 'Due', dl.map(a => (a.due < d.now ? 'OVERDUE ' : '') + P.utcToZoned(a.due, tz).date + ' ' + P.utcToZoned(a.due, tz).time + ' · ' + a.title + (a.course ? ' (' + a.course + ')' : '')), dl.length ? '' : 'Nothing due.');
    const cf = calOk ? conflicts(d.events, planBlocks(d.tasks, today, last, tz)).filter(c => c.start < toMs && c.end > fromMs) : [];
    add('conflicts', 'Clashes', cf.map(c => when(c.start) + ' · ' + c.a.title + ' overlaps ' + c.b.title), calOk ? (cf.length ? '' : 'No clashes.') : 'Calendar not connected, so clashes can\'t be checked.');
    const fu = d.followUps;
    add('followups', 'Emails to answer', Array.isArray(fu) ? fu.slice(0, 8).map(t => t.subject + ' · from ' + (t.from.replace(/<.*>/, '').trim() || 'unknown') + ' · ' + t.days + 'd') : [],
      !Array.isArray(fu) ? (d.emailState === 'none' ? 'Gmail isn\'t connected here.' : 'Email not checked yet.') : fu.length ? '' : 'Nothing waiting on a reply.');
    return {title: (o.kind === 'weekly' ? 'Week from ' : 'Briefing for ') + today, sections: out};
  }
  function briefingText(b) {
    return [b.title].concat(b.sections.map(s => s.name + ':\n' + (s.items.length ? s.items.map(i => '- ' + i).join('\n') : '- ' + s.note) + (s.items.length && s.note ? '\n(' + s.note + ')' : ''))).join('\n\n');
  }

  const api = {busyFrom, planBlocks, conflicts, freeSlots, suggestTimes, searchEvents, findDuplicate, buildCreate, buildMove, cleanThreads, followUps, briefing, briefingText, SECTIONS};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GolemCalendar = api;
})(typeof window !== 'undefined' ? window : globalThis);
