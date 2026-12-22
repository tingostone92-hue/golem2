// Planner core tests (Phase 4.1): recurrence, time zones, daylight saving, reminders. Pure Node, no browser, no network.
const path = require('path');
const P = require(path.join(process.env.GOLEM_DIR || path.join(__dirname, '..'), 'planner-core.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const LA = 'America/Los_Angeles', NY = 'America/New_York';
const at = (s) => Date.parse(s);
const dates = (t, a, b) => P.occurrences(t, a, b).map(o => o.date);
console.log('# golem-planner-core');
try {
  // ---- time zones and daylight saving ----
  ok(new Date(P.zonedToUtc('2027-01-15', '16:00', LA)).toISOString() === '2027-01-16T00:00:00.000Z', '4:00 PM Seattle in January is 00:00 UTC (PST, UTC-8)');
  ok(new Date(P.zonedToUtc('2027-07-15', '16:00', LA)).toISOString() === '2027-07-15T23:00:00.000Z', '4:00 PM Seattle in July is 23:00 UTC (PDT, UTC-7)');
  ok(new Date(P.zonedToUtc('2027-03-14', '02:30', LA)).toISOString() === '2027-03-14T10:30:00.000Z' && P.utcToZoned(P.zonedToUtc('2027-03-14', '02:30', LA), LA).time === '03:30', 'a time skipped by spring-forward (2:30 AM) moves to 3:30 AM');
  ok(new Date(P.zonedToUtc('2027-11-07', '01:30', LA)).toISOString() === '2027-11-07T08:30:00.000Z', 'a time that happens twice at fall-back (1:30 AM) uses the first one (PDT)');
  ok(P.utcToZoned(P.zonedToUtc('2027-02-01', '16:00', LA), NY).time === '19:00', '4:00 PM Seattle shows as 7:00 PM New York');
  const daily7 = {id: 'd', title: 'Wall ball', date: '2027-03-12', time: '07:00', repeat: 'daily', tz: LA};
  const hrs = P.occurrences(daily7, '2027-03-12', '2027-03-15').map(o => P.utcToZoned(P.zonedToUtc(o.date, o.time, LA), LA).time);
  ok(hrs.length === 4 && hrs.every(h => h === '07:00'), 'a daily 7:00 AM task stays at 7:00 AM across the March clock change');
  const utcGap = P.zonedToUtc('2027-03-15', '07:00', LA) - P.zonedToUtc('2027-03-13', '07:00', LA);
  ok(utcGap === 47 * 36e5, 'and the real gap across that weekend is 47 hours, not 48');

  // ---- recurrence ----
  ok(dates({id: 'a', date: '2027-01-04', repeat: 'weekdays'}, '2027-01-04', '2027-01-12').join() === '2027-01-04,2027-01-05,2027-01-06,2027-01-07,2027-01-08,2027-01-11,2027-01-12', 'weekdays skips Saturday and Sunday');
  ok(dates({id: 'a', date: '2027-01-07', repeat: 'weekly'}, '2027-01-01', '2027-01-31').join() === '2027-01-07,2027-01-14,2027-01-21,2027-01-28', 'weekly repeats on the same weekday (Thursday Faceoff Factory)');
  ok(dates({id: 'a', date: '2027-01-31', repeat: 'monthly'}, '2027-01-01', '2027-05-31').join() === '2027-01-31,2027-03-31,2027-05-31', 'monthly on the 31st skips months without a 31st');
  ok(dates({id: 'a', date: '2028-02-29', repeat: 'yearly'}, '2028-01-01', '2033-12-31').join() === '2028-02-29,2032-02-29', 'yearly on Feb 29 only happens in leap years');
  ok(dates({id: 'a', date: '2027-01-01', recur: {freq: 'daily', interval: 2, count: 3}}, '2027-01-01', '2027-12-31').join() === '2027-01-01,2027-01-03,2027-01-05', 'every 2 days, 3 times');
  ok(dates({id: 'a', date: '2027-01-04', recur: {freq: 'weekly', byday: [1, 3], until: '2027-01-13'}}, '2027-01-01', '2027-02-01').join() === '2027-01-04,2027-01-06,2027-01-11,2027-01-13', 'Mondays and Wednesdays until a set date');
  ok(dates({id: 'a', date: '2027-01-04', title: 'old item', time: '15:00'}, '2027-01-01', '2027-01-31').join() === '2027-01-04', 'old one-off planner items still work unchanged');

  // ---- recurring-task exceptions, rescheduling, completion, history ----
  const wk = {id: 'w', title: 'Gym', date: '2027-01-05', time: '16:00', repeat: 'weekly'};
  P.skipOcc(wk, '2027-01-12', at('2027-01-10T00:00Z'));
  P.moveOcc(wk, '2027-01-19', '2027-01-20', '17:30', at('2027-01-10T00:00Z'));
  const occ = P.occurrences(wk, '2027-01-01', '2027-01-31');
  ok(occ.map(o => o.date + ' ' + o.time).join() === '2027-01-05 16:00,2027-01-20 17:30,2027-01-26 16:00', 'skipping one week and moving another only changes those two');
  ok(occ[1].key === 'w@2027-01-19' && occ[1].moved, 'a moved occurrence keeps its original id');
  P.completeOcc(wk, '2027-01-05', at('2027-01-05T23:00Z'));
  ok(P.occurrences(wk, '2027-01-05', '2027-01-05')[0].done && !P.occurrences(wk, '2027-01-26', '2027-01-26')[0].done, 'completing one occurrence leaves the others open');
  ok(wk.hist.length === 3 && /skipped/.test(wk.hist[0].ev) && /moved/.test(wk.hist[1].ev) && /done/.test(wk.hist[2].ev), 'each change is in the task history');
  const one = {id: 'o', title: 'Essay', date: '2027-01-08', time: '23:59', status: 'todo'};
  P.moveOcc(one, 'o', '2027-01-09', '12:00', at('2027-01-07T00:00Z'));
  ok(one.date === '2027-01-09' && one.time === '12:00' && /rescheduled/.test(one.hist[0].ev), 'rescheduling a one-off task moves it and logs it');
  const pr = P.progress([{id: 'p', date: '2027-01-04', repeat: 'daily', est: 30, doneOn: {'2027-01-04': 'x', '2027-01-05': 'x'}}], '2027-01-04', '2027-01-07');
  ok(pr.total === 4 && pr.done === 2 && pr.minutes === 120 && pr.doneMin === 60, 'completion tracking counts occurrences and estimated minutes');
  ok(P.blockedBy({after: ['x', 'y']}, [{id: 'x', status: 'done'}, {id: 'y', status: 'todo', title: 'Outline'}]).map(t => t.id).join() === 'y', 'a task waits only on dependencies that are not done');
  ok(P.nextOccurrence({id: 'n', date: '2027-01-04', time: '16:00', repeat: 'daily', doneOn: {'2027-01-06': 'x'}}, at('2027-01-06T20:00Z'), LA).date === '2027-01-07', 'next occurrence skips one already done today');

  // ---- reminders: due, duplicates, restart, missed, snooze, dismiss, failure ----
  const T = [{id: 'r', title: 'Practice', date: '2027-01-05', time: '16:00', tz: LA, remindAt: '30 min before', repeat: 'daily'}];
  let st = {};
  ok(P.collectReminders(T, st, at('2027-01-05T23:20Z'), {tz: LA}).due.length === 0, 'nothing is due before the reminder time (3:20 PM)');
  let c = P.collectReminders(T, st, at('2027-01-05T23:30:20Z'), {tz: LA});
  ok(c.due.length === 1 && c.due[0].occ.date === '2027-01-05' && !c.due[0].late, 'the 3:30 PM reminder is due at 3:30 PM');
  P.claim(st, c.due[0], at('2027-01-05T23:30:20Z'), 'pc');
  ok(P.collectReminders(T, st, at('2027-01-05T23:31Z'), {tz: LA}).due.length === 0, 'once claimed it is not shown twice (second tab or device sees the claim)');
  P.recordDelivery(st, c.due[0].key, 'delivered', at('2027-01-05T23:30:21Z'));
  const saved = JSON.parse(JSON.stringify(st));                                  // simulate app restart from saved state
  ok(P.collectReminders(T, saved, at('2027-01-05T23:45Z'), {tz: LA}).due.length === 0, 'after a restart a delivered reminder does not fire again');
  ok(P.collectReminders(T, saved, at('2027-01-06T23:40Z'), {tz: LA}).due.length === 1, 'after a restart the next day\'s reminder still fires (10 min late is within grace)');
  const off = {}; const late = P.collectReminders(T, off, at('2027-01-06T03:00Z'), {tz: LA});
  ok(late.due.length === 0 && late.missed.length === 1, 'a reminder missed while Golem was closed for hours is listed as missed, not fired');
  P.recordMissed(off, late.missed, at('2027-01-06T03:00Z'));
  ok(off.log[late.missed[0].key].status === 'missed' && P.collectReminders(T, off, at('2027-01-06T03:01Z'), {tz: LA}).missed.length === 0, 'a missed reminder is recorded once and not listed again');
  const fs1 = {}; const d1 = P.collectReminders(T, fs1, at('2027-01-05T23:30Z'), {tz: LA}).due[0];
  P.claim(fs1, d1, at('2027-01-05T23:30Z')); const rec = P.recordDelivery(fs1, d1.key, 'failed', at('2027-01-05T23:30Z'), 'permission denied');
  ok(rec.status === 'failed' && rec.status !== 'delivered', 'a failed notification is recorded as failed, never as delivered');
  ok(P.collectReminders(T, fs1, at('2027-01-05T23:30:30Z'), {tz: LA}).due.length === 0 && P.collectReminders(T, fs1, at('2027-01-05T23:31:30Z'), {tz: LA}).due[0].retry, 'it is retried after a back-off');
  P.recordDelivery(fs1, d1.key, 'failed', at('2027-01-05T23:31:30Z')); P.recordDelivery(fs1, d1.key, 'failed', at('2027-01-05T23:37Z'));
  ok(fs1.log[d1.key].status === 'failed-final' && P.collectReminders(T, fs1, at('2027-01-05T23:59Z'), {tz: LA}).due.length === 0, 'after 3 failures it stops retrying (status failed-final)');
  const sn = {}; const d2 = P.collectReminders(T, sn, at('2027-01-05T23:30Z'), {tz: LA}).due[0];
  P.claim(sn, d2, at('2027-01-05T23:30Z')); P.recordDelivery(sn, d2.key, 'shown', at('2027-01-05T23:30Z')); P.snooze(sn, d2.key, 10, at('2027-01-05T23:31Z'));
  ok(P.collectReminders(T, sn, at('2027-01-05T23:35Z'), {tz: LA}).due.length === 0 && P.collectReminders(T, sn, at('2027-01-05T23:41:30Z'), {tz: LA}).due.length === 1, 'snooze 10 min brings it back 10 minutes later, not before');
  P.dismiss(sn, d2.key, at('2027-01-05T23:42Z'));
  ok(P.collectReminders(T, sn, at('2027-01-05T23:50Z'), {tz: LA}).due.length === 0, 'a dismissed reminder stays dismissed');
  const crash = {}; const d3 = P.collectReminders(T, crash, at('2027-01-05T23:30Z'), {tz: LA}).due[0]; P.claim(crash, d3, at('2027-01-05T23:30Z'));
  ok(P.collectReminders(T, crash, at('2027-01-05T23:33Z'), {tz: LA}).due.length === 1, 'if Golem closed while showing a reminder, it shows it again after restart');
  const done = [Object.assign({}, T[0], {doneOn: {'2027-01-05': 'x'}})];
  ok(P.collectReminders(done, {}, at('2027-01-05T23:30Z'), {tz: LA}).due.length === 0, 'no reminder for an occurrence already done');
  const moved = [Object.assign({}, T[0], {moved: {'2027-01-05': {date: '2027-01-05', time: '18:00'}}})];
  const mv = {}; ok(P.collectReminders(moved, mv, at('2027-01-05T23:30Z'), {tz: LA}).due.length === 0 && P.collectReminders(moved, mv, at('2027-01-06T01:30Z'), {tz: LA}).due.length === 1, 'a rescheduled occurrence reminds at its new time (5:30 PM), not the old one');
  const allDay = [{id: 'ad', title: 'Bring cleats', date: '2027-01-05', remindAt: 'at time', tz: LA}];
  ok(P.collectReminders(allDay, {}, at('2027-01-05T16:00Z'), {tz: LA, allDayAt: '08:00'}).due.length === 1, 'an all-day task reminds at 8:00 AM local');
  const nyTask = [{id: 'ny', title: 'Call', date: '2027-01-05', time: '19:00', tz: NY, remindAt: 'at time'}];
  ok(P.collectReminders(nyTask, {}, at('2027-01-06T00:00Z'), {tz: LA}).due.length === 1, 'a task set in New York time reminds at that moment even when the device is in Seattle');
  const big = {log: {}, snooze: {}, dismissed: {}}; big.log.old = {fireAt: at('2026-01-01T00:00Z')}; big.log.newer = {fireAt: at('2027-01-05T00:00Z')};
  P.prune(big, at('2027-01-06T00:00Z')); ok(!big.log.old && big.log.newer, 'old reminder records are pruned so saved data stays small');
} catch (e) { fail++; console.log('  FAIL crashed: ' + (e.stack || e).toString().split('\n').slice(0, 2).join(' ')); }
console.log(`# golem-planner-core: ${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
