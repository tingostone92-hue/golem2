'use strict';
// Looks whether schoolwork is really turned in, at two moments: in the evening, for what is due that night or early the next
// morning, and one hour before it is due. It reads Canvas again right before it speaks. What it could not see it never calls
// "not turned in": it says that it could not look, or asks. Golem never hands anything in.
const { localDate, addDays, clip, nice } = require('../core/util.cjs'), R = require('./rules.cjs'), { topicOf } = require('./mind.cjs');
const MIN = 6e4, HOUR = 36e5, BEFORE_NIGHT = 90 * MIN, EARLY = '10:00', TRY = 10 * MIN, FRESH = 5 * MIN, WARN = 4;
const DONE = ['in', 'graded', 'excused'], EXAM = /\b(test|exam|quiz|assessment|midterm)s?\b/i, count = (n, one) => `${n} ${n === 1 ? one : one + 's'}`;
const on = (day, hhmm) => { const d = new Date(day); d.setHours(+hhmm.slice(0, 2), +hhmm.slice(3), 0, 0); return d; }, clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

// When the night starts on that day. A night that starts after midnight belongs to the day before.
function night(mind, day) { const s = mind.windows().find(w => w.id === 'sleep'), from = s?.from && s.from !== s.to ? s.from : '21:00'; return +on(from < '12:00' ? addDays(day, 1) : day, from); }
// The moments to look at something due at that time: [{ id, t, until, through }]. Quiet times the owner set are kept, except that
// school may be interrupted for work that is due before school ends.
function moments(due, mind) {
  const D = +due, quiet = t => mind.asleep(new Date(t)) || mind.quiet(new Date(t)), out = [];
  const free = (t, last, deep = 0) => {
    const q = quiet(t); if (!q) { const soon = quiet(t + 6 * MIN); return { t: soon && !(soon.id === 'school' && D <= +soon.until + 15 * MIN) ? t - 6 * MIN : t }; } if (q.id === 'school' && D <= +q.until + 15 * MIN) return { t, through: 'school' }; if (+q.until <= last && deep < 4) return free(+q.until, last, deep + 1); if (q.id === 'sleep') return null;
    let s = t; while (quiet(s) && t - s < 12 * HOUR) s -= 5 * MIN; if (quiet(s)) return null; return { t: quiet(s - 10 * MIN) ? s : s - 10 * MIN }; // it would end too late, so just before it starts
  };
  const last = free(D - HOUR, D - 15 * MIN);
  for (const day of [addDays(due, -1), new Date(due)]) { const dark = night(mind, day), eve = dark - BEFORE_NIGHT; if (eve >= D || D > +on(addDays(day, 1), EARLY)) continue; const f = free(eve, dark - 10 * MIN); if (f && f.t < D && !(last && last.t - f.t < 45 * MIN)) out.push({ id: 'evening', ...f, until: Math.min(D, dark) }); }
  if (last) out.push({ id: 'last', ...last, until: D }); return out;
}

function install(core) {
  const { proactive: pro, mind, canvas, notices, permissions } = core, school = () => core.school, now = () => core.now(), idOf = a => a.same || a.id;
  const allowed = () => permissions.settings().levels.canvas >= 1, looks = () => { const s = canvas.state(); return s.token && !s.paused && allowed(); }, seen = a => !!a.turned.read && +now() - Date.parse(a.turned.read) < FRESH;
  // Work that could still be missing. Paper, work without hand-in and tests on a calendar are left out.
  const open = () => { const have = new Set(), t = +now(); return school().assignments().filter(a => { const id = idOf(a), w = a.turned, due = R.time(a.due); if (have.has(id) || !due || due <= t || due - t > 48 * HOUR || a.opens) return false; have.add(id); return !DONE.includes(w.state) && !['paper', 'none'].includes(w.how) && !(w.state === 'said' && !(w.how === 'online' && looks())) && !(!w.how && EXAM.test(a.title)) && !mind.settled(topicOf(a)); }); };
  const key = (a, m) => `turned-${idOf(a).slice(0, 200)}-${a.due}-${m.id}`, told = a => core.store.get('mind-seen', {})[a];
  const ready = a => { const t = +now(), again = Date.parse(school().log()[idOf(a)]?.again || ''), all = moments(new Date(a.due), mind); if (again) all.push({ id: 'again-' + again, t: again, until: Math.min(+new Date(a.due), again + HOUR) }); return all.filter(m => m.t <= t && t < m.until && !told(key(a, m))); };
  // Nothing can be said in a quiet time, so nothing is looked up then either.
  const can = m => { if (mind.asleep()) return false; const q = mind.quiet(); return !q || q.id === m.through; };
  const waiting = () => open().map(a => ({ a, all: ready(a).filter(can) })).filter(x => x.all.length);
  const reason = () => canvas.state().error || 'Canvas did not answer.', dueText = a => `due ${a.due.slice(0, 10) === localDate(now()) ? 'today' : a.due.slice(0, 10) === localDate(addDays(now(), 1)) ? 'tomorrow' : nice(a.due.slice(0, 10))} at ${clock(a.due)}`;
  // What Progress report bot and GradeBot know about it, and what that means right before it is due.
  const STAGES = { ready: { who: 'gradebot', title: n => `${n} is ready to turn in`, end: 'Now turn it in yourself.' }, open: { who: 'gradebot', title: (n, l) => `${n} is not turned in, and ${count(l.parts.length, 'part')} ${l.parts.length === 1 ? 'is' : 'are'} not there yet`, end: '' }, part: { who: 'progress-report-bot', title: n => `${n} is not finished yet`, end: '' }, done: { who: 'progress-report-bot', title: n => `${n} is finished, but not turned in`, end: 'Now turn it in yourself.' } };
  const looked = new Map(), look = async (a, signal) => { try { looked.set(idOf(a), await core.progress.look(idOf(a), { signal })); } catch { looked.delete(idOf(a)); } };
  function words(a) {
    const l = looked.get(idOf(a)), st = STAGES[l?.stage], w = plain(a), sees = a.turned.how === 'online' && looks() && seen(a); if (!l) return w; if (!st || a.turned.state === 'said') return { ...w, body: [w.body, l.say].filter(Boolean).join(' ') };
    return { ...w, ...(sees ? { title: st.title(clip(a.title, 90), l) } : {}), body: [w.body, l.say, st.end].filter(Boolean).join(' '), why: sees ? 'Golem looked in Canvas and at what it knows about your work' : w.why, who: st.who };
  }
  const acts = a => ['open', 'ready', 'done'].includes(looked.get(idOf(a))?.stage) || a.turned.state === 'said' ? ['turned_in', 'not_yet'] : ['turned_in', 'finished', 'not_yet'], pageOf = a => 'school/' + encodeURIComponent(idOf(a));
  function plain(a) {
    const w = a.turned, where = [a.course, dueText(a)].filter(Boolean).join(', '), name = clip(a.title, 90);
    if (w.how === 'online' && looks() && seen(a)) return w.state === 'said' ? { title: `Canvas has nothing for ${name}`, body: `${where}. You ticked it off, but Canvas shows nothing turned in.`, why: 'Golem looked in Canvas just now' } : { title: `${name} is not turned in yet`, body: `${where}. Canvas shows nothing turned in.`, why: 'Golem looked in Canvas just now' };
    if (w.how === 'online' && looks()) return { title: `I could not check ${name} in Canvas`, body: `${where}. ${reason()} Look in Canvas yourself to be sure.`, why: 'It is due soon, and Golem could not see whether it is turned in' };
    return { title: `Did you turn in ${name}?`, body: `${where}.${w.how === 'tool' ? ' It is handed in through another site, so Canvas may not know.' : ''}`, why: 'It is due soon, and Canvas does not tell Golem whether it is turned in' };
  }
  const say = list => mind.tell(list.map(({ a, m }) => ({ ...words(a), key: key(a, m), kind: 'due', due: R.time(a.due), topic: topicOf(a), open: pageOf(a), source: 'Turned-in check', actions: acts(a), ref: { work: idOf(a), title: a.title }, through: m.through || '' })));
  // Reads Canvas again. True when it worked, or when there is nothing to read.
  async function read() { const s = canvas.state(); if (s.paused || !allowed() || !(s.token || s.feed)) return true; try { await canvas.sync(); return true; } catch (e) { canvas.patch({ error: clip(e.message, 200) }); return false; } finally { core.refreshToday?.(); } }

  pro.add({ id: 'turnedin', title: 'Turned-in check', about: 'Looks whether your work is turned in: 90 minutes before your quiet hours for what is due that night or before 10 AM, and one hour before it is due. For what is missing it says how far along it is and which part of the rubric is not there yet. When Canvas cannot tell, it asks you. It never turns anything in.', scope: 'golem', data: 'Your School list, what Canvas shows about your own work, and a Google Doc that you linked to an assignment, read only. GradeBot uses your AI here only for assignments where you switched that on', every: 5, async run({ byHand, signal }) {
    ending(); if (byHand) return byHandLook(signal); const first = waiting(); if (!first.length) return { note: 'Nothing to check right now' };
    await read(); if (signal?.aborted) return { note: 'Stopped' }; const list = waiting(), blind = x => x.a.turned.how === 'online' && looks() && !seen(x.a);
    // One failed look is not worth a message: it tries again for ten minutes, then says that it could not see.
    if (list.some(blind) && list.every(x => x.all.every(m => +now() - m.t < TRY))) return { note: 'Canvas did not answer. Trying again in five minutes' };
    // What is still missing: how far along is it, and is every part of the rubric there?
    await Promise.all(list.map(x => look(x.a, signal))); if (signal?.aborted) return { note: 'Stopped' }; const rows = list.map(({ a, all }) => ({ a, m: all.at(-1) })), found = say(rows); if (found) for (const { a, all } of list) for (const m of all) mind.remember(key(a, m)); // two moments at once are one message
    return { found, note: found ? `${count(found, 'assignment')} to look at` : `Checked ${count(first.length, 'assignment')}, all turned in` };
  } });
  // Pressed by hand: the same look, without a sound, at everything due until tomorrow at 10, whatever the time is.
  async function byHandLook(signal) {
    const ok = await read(); if (signal?.aborted) return { note: 'Stopped' }; const until = +on(addDays(now(), 1), EARLY), soon = school().assignments().filter(a => { const d = R.time(a.due); return d > +now() && d <= until; }), list = open().filter(a => R.time(a.due) <= until); if (!soon.length) return { note: 'Nothing is due until tomorrow at 10 AM' };
    await Promise.all(list.map(a => look(a, signal))); if (signal?.aborted) return { note: 'Stopped' };
    for (const a of list) if (!notices.list().some(x => x.ref?.work === idOf(a) && !x.read)) mind.file({ ...words(a), key: `${key(a, { id: 'hand' })}-${+now()}`, kind: 'due', open: pageOf(a), source: 'Turned-in check', actions: acts(a), ref: { work: idOf(a), title: a.title } }, { silent: true }); // on School and in the inbox, with its buttons
    const not = list.filter(a => a.turned.how === 'online' && looks() && seen(a)).length, ask = list.length - not; return { found: list.length, note: [ok || !looks() ? '' : reason(), `${count(soon.length, 'assignment')} due until tomorrow at 10 AM`, not && `${not} not turned in`, ask && `${ask} Golem cannot see`, !list.length && 'nothing is missing'].filter(Boolean).join(', ') };
  }
  // A student's token stops after a while, and then Golem is blind again.
  function ending() {
    const s = canvas.state(); if (!s.token || !s.tokenEnds || mind.quiet()) return; const left = Math.round((new Date(s.tokenEnds + 'T00:00') - new Date(localDate(now()) + 'T00:00')) / (24 * HOUR)); if (left < 0 || left > WARN) return;
    mind.tell([{ key: 'cv-token-' + s.tokenEnds, kind: 'other', title: `Your Canvas token ${s.tokenGuess ? 'may run' : 'runs'} out ${left === 0 ? 'today' : left === 1 ? 'tomorrow' : 'on ' + nice(s.tokenEnds)}`, body: 'Make a new one in Canvas and add it in Systems, Accounts. Without it Golem cannot see what is turned in.', open: 'settings/accounts', source: 'Turned-in check', why: 'Canvas lets a token live only for a while' }]);
  }
  // The two buttons under a question.
  async function answer(n, act) {
    const id = n.ref.work, find = () => school().assignments().find(x => idOf(x) === id), quietly = () => { for (const x of notices.list()) if (x.ref?.work === id && !x.read) notices.read(x.id); }; let a = find(); if (!a) { quietly(); return { note: 'That assignment is not on the list any more.' }; }
    if (act === 'turned_in') {
      if (looks() && a.turned.how === 'online') { await read(); a = find() || a; if (DONE.includes(a.turned.state)) { quietly(); mind.react(n, 'acted'); return { note: 'Canvas has it. Well done.' }; } }
      if (!a.done) school().tick(a.id, true); core.refreshToday?.(); quietly(); mind.react(n, 'acted'); return { note: looks() && a.turned.how === 'online' ? seen(a) ? 'Noted. Canvas still shows nothing, so have a look there.' : 'Noted, but I could not check it in Canvas.' : 'Noted as turned in.' };
    }
    let first = '';
    if (act === 'finished') { core.progress.say(id, 100); await look(a); const l = looked.get(id), r = core.rubrics.get(id); first = l?.stage === 'open' ? l.say + ' ' : l?.stage === 'ready' ? 'GradeBot found every part. Turn it in now. ' : r ? 'Good. Paste it on its page, and GradeBot checks it. ' : 'Good. Turn it in now. '; }
    if (a.done && a.turned.state === 'said') { school().tick(a.id, false); core.refreshToday?.(); } quietly(); mind.react(n, 'acted'); const t = +now(), D = R.time(a.due); if (!D || D <= t) return { note: first + 'It is past the due time. Ask your teacher if late work counts.' };
    const next = moments(new Date(D), mind).find(m => m.t > t + 5 * MIN && !told(key(a, m))); if (next) return { note: first + `I will check again ${sayTime(next.t)}.` };
    let at = Math.min(night(mind, now()) - 15 * MIN, D - 20 * MIN); if (at - t < 20 * MIN || mind.quiet(new Date(at))) return { note: first + `It is ${dueText(a)}.` }; school().again(id, new Date(at).toISOString()); return { note: first + `I will check again ${sayTime(at)}.` };
  }
  const sayTime = t => (localDate(new Date(t)) === localDate(now()) ? '' : 'tomorrow ') + 'at ' + clock(t);
  core.turnedIn = { answer, moments: due => moments(due, mind), open };
}
module.exports = { install, moments };
