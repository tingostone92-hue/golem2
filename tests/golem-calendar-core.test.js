// Calendar, email and briefing core tests (Phase 4.2). Pure Node, made-up data, no network.
const path = require('path');
const DIR = process.env.GOLEM_DIR || path.join(__dirname, '..');
global.GolemPlanner = require(path.join(DIR, 'planner-core.js'));
const C = require(path.join(DIR, 'calendar-core.js'));
const P = global.GolemPlanner;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const LA = 'America/Los_Angeles', at = (d, t) => P.zonedToUtc(d, t, LA), H = 36e5;
const ev = (id, title, d, t, mins = 60, extra = {}) => Object.assign({id, calId: 'cal1', cal: 'Personal', title, start: at(d, t), end: at(d, t) + mins * 6e4, allDay: false}, extra);
console.log('# golem-calendar-core');
try {
  const D = '2027-03-10';
  const events = [ev('e1', 'Practice', D, '15:30', 120), ev('e2', 'Dentist', D, '16:00', 60), ev('e3', 'Practice', D, '15:30', 120, {calId: 'cal2', cal: 'Family'}),
    ev('e4', 'Party', D, '19:00', 120, {declined: true}), ev('e5', 'Lunch', D, '12:00', 60, {free: true}), Object.assign(ev('e6', 'No school', D, '00:00'), {allDay: true})];
  // ---- conflicts ----
  const cf = C.conflicts(events, []);
  ok(cf.length === 2 && cf.every(c => [c.a.title, c.b.title].sort().join() === 'Dentist,Practice'), 'Practice 3:30-5:30 and Dentist 4:00 clash (both calendar copies), nothing else does');
  ok(!cf.some(c => c.a.title === 'Practice' && c.b.title === 'Practice'), 'the same event on two calendars is not a clash');
  ok(!C.conflicts(events, []).some(c => /Party|Lunch|No school/.test(c.a.title + c.b.title)), 'declined, "free" and all-day events never clash');
  const blocks = C.planBlocks([{id: 'p', title: 'Wall ball', date: D, time: '17:00', est: '45', tz: LA}], D, D, LA);
  ok(blocks.length === 1 && blocks[0].end - blocks[0].start === 45 * 6e4 && C.conflicts(events, blocks).some(c => /Wall ball/.test(c.a.title + c.b.title)), 'a planner task at 5:00 PM (45 min) clashes with practice until 5:30');
  ok(C.conflicts([ev('a', 'A', D, '10:00', 60), ev('b', 'B', D, '11:00', 60)], []).length === 0, 'back-to-back events (10-11, 11-12) do not clash');
  // ---- free time ----
  const sug = C.suggestTimes(events, blocks, {from: D, days: 1, minutes: 60, tz: LA, window: ['15:00', '21:30']});
  ok(sug.length && sug[0].time === '17:45' && sug.every(s => s.date === D), 'the first free hour after school is 5:45 PM (after practice + wall ball)');
  const sug2 = C.suggestTimes(events, [], {from: D, days: 2, minutes: 60, tz: LA, window: ['15:00', '18:00'], now: at(D, '16:10')});
  ok(sug2.length && sug2[0].date === '2027-03-11' && sug2[0].time === '15:00', 'times already past today are never suggested');
  const dst = C.suggestTimes([], [], {from: '2027-03-14', days: 1, minutes: 30, tz: LA, window: ['07:00', '08:00']});
  ok(dst[0].time === '07:00' && P.utcToZoned(dst[0].start, LA).time === '07:00', 'suggestions stay at the right local time on the day the clocks change');
  ok(C.suggestTimes(events, [], {from: D, days: 1, minutes: 600, tz: LA, window: ['15:00', '21:30']}).length === 0, 'no suggestion when no gap is long enough');
  // ---- search, duplicates, create/move requests ----
  ok(C.searchEvents(events, 'dent').map(e => e.id).join() === 'e2' && C.searchEvents(events, 'practice family').map(e => e.id).join() === 'e3', 'search matches every word in title, place or calendar name');
  ok(C.findDuplicate(events, 'practice!', at(D, '15:40')) && !C.findDuplicate(events, 'Practice', at(D, '17:00')), 'a near-identical event within 15 minutes counts as a duplicate');
  const cr = C.buildCreate({title: 'Study', date: '2027-11-06', time: '23:30', minutes: 90, tz: LA});
  ok(cr.input.startTime === '2027-11-06T23:30:00' && cr.input.endTime === '2027-11-07T01:00:00' && cr.input.timeZone === LA && cr.input.notificationLevel === 'NONE' && !cr.input.attendees, 'a new event crosses midnight correctly, carries its time zone, and invites nobody');
  const fb = C.buildCreate({title: 'Late', date: '2027-11-07', time: '00:30', minutes: 120, tz: LA});
  ok(fb.input.endTime === '2027-11-07T01:30:00' && fb.end - fb.start === 2 * H, 'across the fall-back night a 2-hour event ends at 1:30 AM wall time (2 real hours)');
  let threw = 0; for (const bad of [{title: '', date: D, time: '10:00', tz: LA}, {title: 'x', date: 'soon', time: '10:00', tz: LA}, {title: 'x', date: D, time: '25:00', tz: LA}, {title: 'x', date: D, time: '10:00', minutes: 2, tz: LA}, {title: 'x', date: D, time: '10:00', tz: 'Mars/Base'}]) { try { C.buildCreate(bad); } catch (e) { threw++; } }
  ok(threw === 5, 'bad titles, dates, times, lengths and time zones are refused before anything is sent');
  const mv = C.buildMove(events[1], '2027-03-11', '09:00', LA);
  ok(mv.eventId === 'e2' && mv.calendarId === 'cal1' && mv.endTime === '2027-03-11T10:00:00' && mv.notificationLevel === 'NONE', 'moving an event keeps its length and calendar');
  // ---- email ----
  const now = at('2027-03-10', '12:00'), d = n => new Date(now - n * 864e5).toISOString();
  const raw = {threads: [
    {id: 't1', subject: 'Can you send the form?', messages: [{sender: 'Coach Test <coach@example.test>', date: d(2), snippet: 'please reply by Friday', labelIds: ['INBOX'], plaintextBody: 'SECRET BODY'}], viewUrl: 'https://mail.google.com/x'},
    {id: 't2', subject: 'Sale 50% off?', messages: [{sender: 'shop@example.test', date: d(2), snippet: 'buy now?', labelIds: ['CATEGORY_PROMOTIONS']}]},
    {id: 't3', subject: 'Re: plans?', messages: [{sender: 'Friend <f@example.test>', date: d(3), snippet: 'see you?'}, {sender: 'Me <me@example.test>', date: d(1), snippet: 'yes!'}]},
    {id: 't4', subject: 'Question?', messages: [{sender: 'no-reply@example.test', date: d(2), snippet: 'rsvp?'}]},
    {id: 't5', subject: 'Old question?', messages: [{sender: 'a@example.test', date: d(40), snippet: 'still?'}]},
    {id: 't6', subject: 'FYI newsletter', messages: [{sender: 'b@example.test', date: d(2), snippet: 'just so you know'}]}]};
  const th = C.cleanThreads(raw);
  ok(th.length === 6 && !JSON.stringify(th).includes('SECRET BODY'), 'thread records keep subject, sender, date and snippet only, never the email body');
  const fu = C.followUps(th, ['me@example.test'], now);
  ok(fu.map(t => t.id).join() === 't1' && fu[0].days === 2, 'follow-ups: only the coach question (not promotions, not already answered, not no-reply, not 40 days old, not an FYI)');
  ok(C.cleanThreads({}).length === 0 && C.cleanThreads(null).length === 0, 'an empty search result is an empty list, not an error');
  // ---- briefings ----
  const tasks = [{id: 'w', title: 'Wall ball', date: D, time: '17:00', repeat: 'daily', est: '45', tz: LA, priority: 'high'}];
  const asg = [{title: 'Essay', course: 'English', due: at('2027-03-10', '23:59')}, {title: 'Lab', due: at('2027-03-09', '08:00')}, {title: 'Done thing', due: at(D, '10:00'), done: true}];
  const b = C.briefing({now: at(D, '07:00'), tz: LA, events, tasks, assignments: asg, followUps: fu, calendarState: 'ok'}, {kind: 'daily'});
  const sec = k => b.sections.find(s => s.key === k);
  ok(sec('schedule').items.some(i => /^15:30 · Practice/.test(i)) && !sec('schedule').items.some(i => /Party/.test(i)), 'daily briefing lists today\'s events and leaves out declined ones');
  ok(sec('tasks').items.join() === '17:00 · Wall ball (high)', 'it lists today\'s planner tasks');
  ok(sec('deadlines').items.length === 2 && /^OVERDUE/.test(sec('deadlines').items[0]) && !sec('deadlines').items.some(i => /Done thing/.test(i)), 'deadlines: overdue first, finished work left out');
  ok(sec('conflicts').items.some(i => /Dentist/.test(i)) && sec('followups').items[0].startsWith('Can you send the form?'), 'it shows clashes and emails to answer');
  const wk = C.briefing({now: at(D, '07:00'), tz: LA, events, tasks, assignments: [], followUps: null, calendarState: 'ok'}, {kind: 'weekly', sections: ['tasks', 'followups']});
  ok(wk.sections.length === 2 && wk.sections[0].items.length === 7 && wk.sections[1].note === 'Email not checked yet.', 'weekly briefing covers 7 days and only the chosen sections; unchecked email says so');
  const off = C.briefing({now: at(D, '07:00'), tz: LA, events: [], tasks: [], assignments: [], followUps: null, calendarState: 'none', emailState: 'none'});
  ok(off.sections.find(s => s.key === 'schedule').items.length === 0 && /isn't connected/.test(off.sections.find(s => s.key === 'schedule').note) && /isn't connected/.test(off.sections.find(s => s.key === 'followups').note), 'without connections the briefing says so and invents nothing');
  ok(/Briefing for 2027-03-10/.test(C.briefingText(b)) && C.briefingText(off).includes("- Google Calendar isn't connected"), 'the briefing has a plain-text version for copying');
} catch (e) { fail++; console.log('  FAIL crashed: ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' ')); }
console.log(`# golem-calendar-core: ${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
