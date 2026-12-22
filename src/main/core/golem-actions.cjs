'use strict';
// Actions on Golem's own lists. All local and reversible: each change returns an undo id.
const { s, id, date, time } = require('./schema.cjs');
const { newId, localDate, addDays, clip, nice } = require('./util.cjs');
const P = require('../../shared/planner-core.js');
const REPEAT = ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'], REMIND = ['none', 'at time', '10 min before', '30 min before', '1 hour before', '1 day before'];
const KINDS = ['wallball', 'faceoff', 'shooting', 'gym', 'practice', 'game', 'other'];

function openTasks(records, days = 14, from = new Date()) {
  const a = localDate(from), b = localDate(addDays(from, days)), out = [];
  for (const t of records.list('plan')) {
    if (!t || !t.id || t.status === 'done' || t.status === 'cancelled') continue;
    const occ = P.occurrences(t, a, b).filter(o => !o.done);
    if (occ.length) out.push({ id: t.id, title: t.title, date: occ[0].date, time: occ[0].time || '', repeat: t.repeat || 'none', priority: t.priority || 'normal', remind: t.remindAt || 'none', project: t.project || '', status: t.status || 'todo' });
    else if ((!t.repeat || t.repeat === 'none') && t.date && t.date < a) out.push({ id: t.id, title: t.title, date: t.date, time: t.time || '', repeat: 'none', priority: t.priority || 'normal', overdue: true, project: t.project || '' });
  }
  return out.sort((x, y) => (x.date + (x.time || '99')).localeCompare(y.date + (y.time || '99')));
}
// Merges typed-in assignments with whatever the school screen worked out from Canvas and calendars.
function openAssignments(records, store) {
  const snap = store.get('today', null), seen = new Set(), out = [];
  for (const a of [...records.list('assign').filter(a => !a.done && !a.sample).map(a => ({ id: a.id, title: a.title, course: a.course || '', due: a.due || '', manual: true })), ...(snap?.assignments || [])]) {
    const k = (a.title + '|' + String(a.due).slice(0, 10)).toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(a); }
  }
  return out.sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
}

function golemActions({ records, store, memory }) {
  const L3 = { scope: 'golem', level: 3 }, L1 = { scope: 'golem', level: 1 };
  const changed = (r, note, more = {}) => ({ ok: true, note, undo: r.undo, ...more });
  const setting = (label, fn) => { const st = records.settings(), r = fn(st); records.save({ settings: st }); records.emit(); return { ok: true, note: label, ...r }; };
  return [
    { id: 'get_overview', title: 'Look at your day', about: 'Get the owner\'s current picture: today\'s training plan, open tasks, assignments due, upcoming events, tournaments, study time and training this week. Call this before planning or answering questions about their schedule, school or training.', ...L1, input: s.obj({}),
      run() {
        const snap = store.get('today', null), fresh = snap && snap.date === localDate(), week = localDate(addDays(new Date(), -7));
        return { today: localDate(), dayType: fresh ? snap.dayType : 'unknown', trainingToday: fresh ? snap.training : [], tasks: openTasks(records).slice(0, 40), assignments: openAssignments(records, store).slice(0, 30),
          events: (snap?.events || []).filter(e => e.day >= localDate()).slice(0, 25), tournaments: fresh ? snap.tournaments : records.list('tourn').filter(t => !t.sample && t.date >= localDate()).map(t => ({ name: t.name, date: t.date })),
          trainingLast7Days: records.list('logs').filter(l => l.date >= week).slice(-30).map(l => ({ date: l.date, kind: l.kind, what: l.what, amount: l.amount })), studyTimer: records.settings().studyRun || null, calendarConnected: !!snap?.calendar, schoolNotes: snap?.school || null };
      } },
    { id: 'add_task', title: 'Add a task', about: 'Add a task, plan or reminder to the planner. To remind the owner at a time, set date, time and remind "at time".', ...L3,
      input: s.obj({ title: s.str({ min: 1, max: 200 }), date: date({ description: 'YYYY-MM-DD, first day' }), time: time({ optional: true, description: 'HH:MM, 24 hour' }), repeat: s.str({ enum: REPEAT, optional: true }), remind: s.str({ enum: REMIND, optional: true }), priority: s.str({ enum: ['high', 'normal', 'low'], optional: true }), minutes: s.num({ min: 1, max: 1440, optional: true }), project: s.str({ max: 60, optional: true }) }),
      summary: i => `${i.title}, ${nice(i.date, i.time)}${i.repeat && i.repeat !== 'none' ? ', ' + i.repeat : ''}`,
      run: i => { const row = { id: newId(), title: i.title, date: i.date, time: i.time || '', kind: 'other', priority: i.priority || 'normal', repeat: i.repeat || 'none', remindAt: i.remind || 'none', est: i.minutes ? String(Math.round(i.minutes)) : '', project: i.project || '', status: 'todo', tz: P.localZone() }; return changed(records.change('plan', 'Added task: ' + i.title, l => { l.push(row); }), 'Added to the planner', { taskId: row.id }); } },
    { id: 'change_task', title: 'Update a task', about: 'Finish, reopen, skip, move, cancel or rename a planner task. Get the id from get_overview. For repeating tasks, done, skip and move apply to one day (occurrence).', ...L3,
      input: s.obj({ id: id(), do: s.str({ enum: ['done', 'undo_done', 'skip', 'move', 'cancel', 'rename'] }), occurrence: date({ optional: true, description: 'The day of a repeating task, default the next one' }), date: date({ optional: true }), time: time({ optional: true }), title: s.str({ max: 200, optional: true }) }),
      summary: i => { const t = records.list('plan').find(x => x.id === i.id); return `${i.do.replace('_', ' ')}: ${t?.title || i.id}${i.date ? ' to ' + nice(i.date, i.time) : ''}`; },
      run(i) {
        const t = records.list('plan').find(x => x.id === i.id); if (!t) throw new Error('There is no task with that id.');
        const occ = i.occurrence || (P.nextOccurrence(t, Date.now()) || {}).orig || t.date, now = Date.now();
        return changed(records.change('plan', `${i.do.replace('_', ' ')}: ${t.title}`, l => {
          const p = l.find(x => x.id === i.id);
          if (i.do === 'done' || i.do === 'undo_done') P.completeOcc(p, occ, now, i.do === 'undo_done');
          else if (i.do === 'skip') P.skipOcc(p, occ, now);
          else if (i.do === 'move') { if (!i.date) throw new Error('Moving needs a date.'); P.moveOcc(p, occ, i.date, i.time || p.time || '', now); }
          else if (i.do === 'cancel') { p.status = 'cancelled'; P.history(p, 'cancelled', now); }
          else { if (!i.title) throw new Error('Renaming needs a title.'); p.title = i.title; }
        }), 'Task updated');
      } },
    { id: 'add_assignment', title: 'Add an assignment', about: 'Add a school assignment with its class and due date.', ...L3, input: s.obj({ title: s.str({ min: 1, max: 200 }), course: s.str({ max: 80, optional: true }), due: date({ description: 'YYYY-MM-DD' }), time: time({ optional: true }) }),
      summary: i => `${i.title}, due ${nice(i.due, i.time)}`, run: i => changed(records.change('assign', 'Added assignment: ' + i.title, l => { l.push({ id: newId(), title: i.title, course: i.course || '', due: i.due + 'T' + (i.time || '23:59'), done: false }); }), 'Added to School') },
    { id: 'finish_assignment', title: 'Tick off an assignment', about: 'Mark an assignment the owner typed in as done or not done in Golem. This never submits anything to Canvas.', ...L3, input: s.obj({ id: id(), done: s.bool({ default: true }) }),
      summary: i => `${records.list('assign').find(a => a.id === i.id)?.title || i.id}: ${i.done ? 'done' : 'not done'}`,
      run: i => { const a = records.list('assign').find(x => x.id === i.id); if (!a) throw new Error('Only assignments typed into Golem can be ticked off here. Canvas ones are ticked on the School page.'); return changed(records.change('assign', 'Assignment: ' + a.title, l => { l.find(x => x.id === i.id).done = i.done; }), i.done ? 'Marked done' : 'Marked not done'); } },
    { id: 'log_training', title: 'Log training', about: 'Log a finished training session. kind: wallball, faceoff, shooting, gym, practice, game or other.', ...L3, input: s.obj({ kind: s.str({ enum: KINDS }), what: s.str({ min: 1, max: 160 }), amount: s.num({ min: 0, max: 100000, optional: true, description: 'Reps, shots or minutes' }), date: date({ optional: true }) }),
      summary: i => `${i.what}${i.amount ? ' (' + i.amount + ')' : ''}`, run: i => changed(records.change('logs', 'Logged training: ' + i.what, l => { l.push({ id: newId(), date: i.date || localDate(), kind: i.kind, what: i.what, amount: i.amount ?? '', note: 'Added by Golem' }); }), 'Logged') },
    { id: 'add_tournament', title: 'Add a tournament', about: 'Add a lacrosse tournament. Golem builds a three week training ramp before it.', ...L3, input: s.obj({ name: s.str({ min: 1, max: 120 }), date: date(), place: s.str({ max: 160, optional: true }) }),
      summary: i => `${i.name}, ${nice(i.date)}`, run: i => changed(records.change('tourn', 'Added tournament: ' + i.name, l => { l.push({ id: newId(), name: i.name, date: i.date, loc: i.place || '', note: '' }); }), 'Tournament added') },
    { id: 'add_food', title: 'Add food you made', about: 'Add something the owner cooked or baked to the Food page.', ...L3, input: s.obj({ name: s.str({ min: 1, max: 120 }), kind: s.str({ enum: ['Meal', 'Snack', 'Dessert'] }), date: date({ optional: true }), note: s.str({ max: 300, optional: true }) }),
      summary: i => i.name, run: i => changed(records.change('food' + i.kind, 'Added food: ' + i.name, l => { l.push({ id: newId(), name: i.name, date: i.date || localDate(), note: i.note || '' }); }), 'Added to Food') },
    { id: 'study_timer', title: 'Study timer', about: 'Start, pause, resume or stop the study timer. Stopping logs the minutes.', ...L3, input: s.obj({ do: s.str({ enum: ['start', 'pause', 'resume', 'stop'] }), class: s.str({ max: 80, optional: true }), minutes: s.num({ min: 1, max: 600, optional: true }) }), summary: i => i.do + (i.class ? ' ' + i.class : ''),
      run(i) {
        const now = Date.now(), done = r => (r.acc || 0) + (r.paused ? 0 : now - (r.runAt || r.start));
        const run = records.settings().studyRun; if (i.do !== 'start' && !run) throw new Error('No study timer is running.'); if (i.do === 'start' && run) throw new Error('A study timer is already running.');
        if (i.do === 'stop') { const mins = Math.min(run.plan || 1e9, Math.round(done(run) / 6e4)); setting('', st => { delete st.studyRun; }); if (mins >= 1) return changed(records.change('study', 'Logged study time', l => { l.unshift({ id: newId(), start: new Date(run.start).toISOString(), mins, cls: run.cls || '' }); }), `Logged ${mins} minutes`); return { ok: true, note: 'Under a minute, so nothing was logged' }; }
        return setting({ start: 'Study timer started', pause: 'Paused', resume: 'Resumed' }[i.do], st => { if (i.do === 'start') st.studyRun = { start: now, cls: i.class || '', plan: i.minutes || 0 }; else if (i.do === 'pause') { st.studyRun.acc = done(run); st.studyRun.paused = true; } else { st.studyRun.paused = false; st.studyRun.runAt = now; } });
      } },
    { id: 'set_day_type', title: 'Set the day type', about: 'Correct what kind of day a date is: off (no school), practice, home (picked up early, home training), bus, or auto.', ...L3, input: s.obj({ type: s.str({ enum: ['off', 'practice', 'home', 'bus', 'auto'] }), date: date({ optional: true }) }), summary: i => `${i.date || 'today'}: ${i.type}`,
      run: i => setting('Day type set', st => { st.override = { ...(st.override || {}) }; const d = i.date || localDate(), v = { off: 'O', practice: '1', home: '2', bus: '3' }[i.type]; if (v) st.override[d] = v; else delete st.override[d]; }) },
    { id: 'search_memory', title: 'Search memory', about: 'Search what Golem remembers about the owner.', ...L1, input: s.obj({ query: s.str({ min: 1, max: 300 }) }), summary: i => i.query, run: i => ({ found: memory.recall(i.query, 12).map(m => ({ text: m.text, since: m.created.slice(0, 10) })) }) },
    { id: 'suggest_memory', title: 'Suggest a memory', about: 'Suggest one short fact about the owner to remember. It waits in the review inbox until the owner accepts it. Never suggest passwords, health details, or facts about other people.', scope: 'golem', level: 0, use: ['chat'], input: s.obj({ fact: s.str({ min: 3, max: 300 }) }), summary: i => clip(i.fact, 120),
      run: i => { const m = memory.suggest(i.fact, { ref: 'suggested by Golem' }); return { ok: true, note: m ? 'Waiting for your review in Knowledge' : 'Already known or suggestions are off' }; } }
  ];
}
module.exports = { golemActions, openTasks, openAssignments };
