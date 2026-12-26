'use strict';
// School, grades, study time and what kind of day it is. One set of rules for the window, chat, briefings and the phone.
const { localDate, addDays, pad, newId } = require('../core/util.cjs');
const P = require('../../shared/planner-core.js');
const DAY = 864e5, DAY_NAMES = { 1: 'Practice day', 2: 'Picked up early, home training', 3: 'Bus day', W: 'Weekend', O: 'No school today' };
const SPORT = /🥍|🏀|practice|lacrosse|\blax\b|basketball|bball|scrimmage|game|training|metro|faceoff|tournament|gym|shoot/i, OFF = /no school|no classes|school closed|holiday|break\b|vacation|day off|in-?service|conferences?\b|teacher work|professional day|pd day/i;
const ASSIGN = /\bdue\b|assignment|homework|\bhw\b|quiz|\btest\b|exam|essay|project|\blab\b|reading|worksheet|problem set|\bpset\b|presentation|paper|canvas|submit/i, MATH = /algebra|math|calc|geometry|trig|statistic|stats/i, TEST = /assessment|\btest\b|exam|quiz|final/i, NOT_TEST = /review|corrections|checkpoint|\bhw\b|cw\//i;
const TOURNAMENT = /tournament|tourney|showcase|jamboree|playoff|invitational|classic|\bcup\b|championship|festival|sandstorm|shootout/i;
const PLANS = { types: { 1: [['After school', 'Team practice', 'practice'], ['Evening', 'Wall ball, 100 reps', 'wallball']], 2: [['After pickup', 'Faceoffs at home, 50 clamps', 'faceoff'], ['After pickup', 'Wall ball, 200 reps', 'wallball']], 3: [['After the bus', 'Wall ball, 150 reps', 'wallball']], W: [['Morning', 'Shooting, 100 shots', 'shooting']], O: [['11:00 AM', 'Shooting, 150 shots', 'shooting'], ['12:30 PM', 'Wall ball, 200 reps', 'wallball']] }, days: {} };
const list = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [], str = v => v === null || v === undefined ? '' : String(v), num = v => typeof v === 'number' && Number.isFinite(v) ? v : null, when = v => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; }, link = u => /^https:\/\//i.test(str(u)) ? str(u) : '';
const key = t => str(t).toLowerCase().replace(/\([^()]*block[^()]*(\([^()]*\))?[^()]*\)/g, '').replace(/[^a-z0-9]+/g, ''), short = c => str(c).split(' - ')[0].split(' · ')[0];
const localStamp = v => { if (!v) return ''; const s = str(v); if (/^\d{4}-\d\d-\d\d$/.test(s)) return s + 'T23:59'; if (!/Z$|[+-]\d\d:\d\d$/.test(s)) return s.slice(0, 16); const d = when(s); return d ? `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}` : ''; };
const IGNORE = r => /\bsumer\b/i.test(str(r.title)) || str(r.id) === '3344/26729'; // the owner excluded this one for good
const BUCKET = /\bstandards?\b/i; // Canvas grade buckets, not real tasks
const days = (day, now) => Math.round((new Date(str(day).slice(0, 10) + 'T00:00') - new Date(localDate(now) + 'T00:00')) / DAY);

class School {
  constructor({ store, records, calendar, now = () => new Date() }) { Object.assign(this, { store, records, calendar, now }); }
  ext() { return this.store.get('ext', {}); }
  events() { const c = this.calendar(); return c || []; }
  // Without the access token nobody looks any more, so "nothing is turned in" from before counts as not known.
  unlocks() { const looks = !!this.store.get('canvas', {}).token; return list(this.ext().canvasUnlocks?.items).filter(u => u.title && !IGNORE(u)).map(u => looks || u.state !== 'open' ? u : { ...u, state: '' }); }
  // An assignment stays hidden until two days before it opens.
  hidden(u, now) { const opens = u.assignedKind === 'available' && when(u.unlock); if (!opens) return false; const from = new Date(opens); from.setHours(0, 0, 0, 0); return now < addDays(from, -2); }
  // The same assignment in what Canvas said. Its number is sure, and so is the same name due on the same day. A name that is only
  // alike, or due on another day, may fill in a link or a date, but never says that something is turned in.
  match(a, unlocks) {
    const t = key(a.title), c = key(short(a.course)), no = /^cv:(.+)$/.exec(a.id)?.[1], sure = u => ({ u, sure: true }), byId = no && unlocks.find(u => str(u.id) === no); if (byId) return sure(byId); if (!t) return null;
    const near = unlocks.filter(u => { const uc = key(u.course); return !c || !uc || uc.includes(c) || c.includes(uc); }), same = near.filter(u => key(u.title) === t); if (same.length === 1) return { u: same[0], sure: !same[0].due || localStamp(same[0].due).slice(0, 10) === str(a.due).slice(0, 10) };
    if (same.length) { const day = same.filter(u => localStamp(u.due).slice(0, 10) === str(a.due).slice(0, 10)); return day.length === 1 ? sure(day[0]) : null; } // "Weekly log" exists many times
    const u = near.find(x => { const ut = key(x.title); return t.length > 6 && ut.length > 6 && (ut.includes(t) || t.includes(ut)); }); return u ? { u, sure: false } : null;
  }
  // Everything there is to hand in: typed in, from Canvas, and from calendars.
  assignments() {
    const now = this.now(), st = this.records.settings(), ticks = st.calDone || {}, seen = st.seen || {}, unlocks = this.unlocks(), out = [], used = new Set(), from = localDate(addDays(now, -3));
    for (const a of this.records.list('assign')) if (a && !a.sample) out.push({ id: a.id, title: str(a.title), course: str(a.course), due: localStamp(a.due), done: !!a.done, manual: true });
    for (const a of out) { const m = this.match(a, unlocks); if (m?.sure) a.same = 'cv:' + m.u.id; this.turned(a, m?.sure ? m.u : null, a.done); }
    const events = this.events(), feedOnCalendar = events.some(e => /canvas/i.test(e.cal)), rows = [];
    if (!feedOnCalendar) for (const i of list(this.ext().canvasFeed?.items)) if (!IGNORE(i) && localStamp(i.due).slice(0, 10) >= from) rows.push({ id: 'cv:' + i.id, title: str(i.title), course: short(i.course), due: localStamp(i.due), link: link(i.url), from: 'Canvas' });
    for (const e of events) {
      const canvas = /^(.*?)\s*\[([^\]]+)\]\s*$/.exec(e.title); if (e.day < from || !(ASSIGN.test(e.title) || canvas)) continue;
      if (!/canvas/i.test(e.cal) && SPORT.test(e.title) && !/\bdue\b|assignment|homework/i.test(e.title)) continue;
      const named = !canvas && /^\s*([^:|]{2,30})[:|]\s*(.+)$/.exec(e.title);
      rows.push({ id: `cal:${e.title}|${e.day}`, title: canvas ? canvas[1].trim() : named ? named[2] : e.title, course: canvas ? short(canvas[2]) : named ? named[1].trim() : '', due: `${e.day}T${e.at24 || '23:59'}`, from: canvas ? 'Canvas' : e.cal });
    }
    for (const a of rows) { const m = this.match(a, unlocks), u = m?.u; if (u) { used.add(u); this.enrich(a, u, m.sure); if (this.hidden(u, now)) continue; } out.push(this.turned(this.ticked(a, ticks), m?.sure ? u : null, ticks[a.id])); }
    for (const u of unlocks) { const due = localStamp(u.due); if (used.has(u) || !due || due.slice(0, 10) < localDate(now) || this.hidden(u, now)) continue; const a = { id: 'cu:' + (u.id || u.title), title: str(u.title), course: short(u.course), due, from: 'Canvas' }; this.enrich(a, u); out.push(this.turned(this.ticked(a, ticks), u, ticks[a.id])); }
    const once = new Set(); return out.filter(a => { const k = key(a.title) + '|' + a.due.slice(0, 10) + '|' + (a.manual ? a.id : ''); if (once.has(k) || BUCKET.test(a.title) && !a.manual) return false; once.add(k); return true; })
      .map(a => { const first = a.assigned?.slice(0, 10) || seen[a.id] || ''; return { ...a, isNew: !a.done && !a.manual && !!first && days(first, now) >= -2, late: !a.done && !!a.due && new Date(a.due) < now }; }).sort((x, y) => (x.due || '9').localeCompare(y.due || '9'));
  }
  enrich(a, u, sure = true) { if (sure && u.done) a.onCanvas = true; if (sure && u.id) a.same = 'cv:' + u.id; if (u.assigned) a.assigned = localStamp(u.assigned); if (u.due) a.due = localStamp(u.due); if (!a.link) a.link = link(u.url); const opens = when(u.unlock); if (opens && opens > this.now()) a.opens = localStamp(u.unlock); }
  ticked(a, ticks) { const t = ticks[a.id]; return { ...a, done: a.onCanvas ? t !== 'undo' : !!t && t !== 'undo' }; }
  // Whether it is handed in, and who says so. Canvas goes first, then a grade from an email, then the owner's own word.
  // state: in, graded, excused, said (the owner says so), open. how: online, tool, paper, none, or empty when Canvas did not say.
  turned(a, u, tick) {
    const by = u?.state ? 'Canvas' : '', mail = !by && list(this.ext().canvasGrades?.recent).find(r => 'cv:' + r.id === (a.same || a.id) || (key(r.title) === key(a.title) && key(short(r.course)) === key(a.course))), said = tick && tick !== 'undo';
    const more = u?.state ? { how: u.how || 'online', read: u.read || '', late: !!u.late, at: localStamp(u.turnedIn), ...(num(u.score) !== null ? { score: u.score, points: num(u.points) } : {}) } : { how: u?.how || '' };
    a.turned = { state: by && u.state !== 'open' ? u.state : mail && num(mail.score) ? 'graded' : said ? 'said' : 'open', by: by && (u.state !== 'open' || !said) ? by : mail && num(mail.score) ? 'Canvas' : said ? 'you' : '', ...(said && /^\d{4}-/.test(tick) ? { day: tick } : {}), ...more, ...(!by && mail && num(mail.score) ? { score: mail.score, points: num(mail.points) } : {}) }; return a;
  }
  // One line for each assignment: what was known, since when and from whom. Later work on grades starts from here.
  log() { return this.store.get('turned-in', {}); }
  keepLog() {
    const now = this.now(), t = now.toISOString(), old = this.log(), rows = { ...old }, today = localDate(now), put = (id, a, w) => {
      const past = a.due && new Date(a.due) < now, state = w.state === 'open' ? !past ? 'open' : w.by === 'Canvas' && ['online', 'tool'].includes(w.how) && w.read && new Date(w.read) > new Date(a.due) ? 'not turned in' : 'not known' : { in: 'turned in', said: 'turned in' }[w.state] || w.state, was = old[id], row = { title: a.title, course: a.course, due: a.due, state, by: w.by, at: w.at || '', late: !!w.late, ...(w.score !== undefined ? { score: w.score, points: w.points } : {}) };
      const { t: since, seen: _seen, again, ...rest } = was || {}; if (was && JSON.stringify(rest) === JSON.stringify(row)) { if (_seen !== today) rows[id] = { ...was, seen: today }; return; } rows[id] = { ...row, t: was && was.state === state && was.by === w.by ? since : t, seen: today, ...(again && was.due === a.due ? { again } : {}) };
    };
    const have = new Set(); for (const a of this.assignments()) { const id = a.same || a.id; if (have.has(id)) continue; have.add(id); put(id, a, a.turned); }
    for (const u of this.unlocks()) { const id = 'cv:' + u.id; if (!u.id || !u.due || !u.state || have.has(id) || BUCKET.test(u.title) || this.hidden(u, now)) continue; const a = { title: str(u.title), course: short(u.course), due: localStamp(u.due) }; put(id, a, this.turned({ ...a, id }, u, '').turned); }
    const keep = localDate(addDays(now, -200)); for (const k in rows) if (rows[k].seen < keep) delete rows[k]; if (JSON.stringify(rows) !== JSON.stringify(old)) this.store.set('turned-in', rows);
  }
  // Ask again about this one at that time.
  again(id, at) { this.store.update('turned-in', {}, rows => { if (rows[id]) rows[id].again = at; }); }
  open() { return this.assignments().filter(a => !a.done); }
  // Remembers when each item was first seen, so "new" works for sources without a posting date.
  markSeen() { const seen = { ...(this.records.settings().seen || {}) }, today = localDate(this.now()), old = localDate(addDays(this.now(), -120)); let changed = false; for (const a of this.assignments()) if (!seen[a.id]) { seen[a.id] = today; changed = true; } for (const k in seen) if (seen[k] < old) { delete seen[k]; changed = true; } if (changed) this.setting(s => { s.seen = seen; }); }
  setting(fn) { const s = structuredClone(this.records.settings()); fn(s); this.records.save({ settings: s }); }
  tick(id, done) {
    const a = this.assignments().find(x => x.id === id); if (!a) throw new Error('That assignment is not on the list any more.');
    if (a.manual) { this.records.change('assign', `${done ? 'Done' : 'Not done'}: ${a.title}`, l => { l.find(x => x.id === id).done = done; }); return; }
    this.setting(s => { const t = s.calDone = { ...(s.calDone || {}) }, old = localDate(addDays(this.now(), -60)); if (a.onCanvas) { if (done) delete t[id]; else t[id] = 'undo'; } else if (done) t[id] = localDate(this.now()); else delete t[id]; for (const k in t) if (t[k] !== 'undo' && t[k] < old) delete t[k]; }); this.records.emit();
  }
  tests() { const now = this.now(); return this.open().filter(a => MATH.test(a.course + ' ' + a.title) && TEST.test(a.title) && !NOT_TEST.test(a.title) && a.due).map(a => ({ title: a.title, due: a.due, days: days(a.due, now) })).filter(a => a.days >= 0 && a.days <= 7); }
  // ---- grades ---- The school hides class grades, so Golem never works one out.
  grades() {
    const e = this.ext(), g = e.canvasGrades || {}, have = new Set(), keep = r => str(r.title) && !IGNORE(r), recent = [...list(g.recent), ...list(e.emailGrades?.recent)].filter(keep).filter(r => { const k = str(r.id) || r.title; if (have.has(k)) return false; have.add(k); return true; }).map(r => ({ id: str(r.id), title: str(r.title), course: short(r.course), score: num(r.score), points: num(r.points), grade: str(r.grade), at: when(r.gradedAt)?.toISOString() || '', link: link(r.url), excused: !!r.excused, late: !!r.late })).sort((a, b) => b.at.localeCompare(a.at));
    const past = list(this.records.list('pastGrades')).slice().sort((a, b) => (b.added || 0) - (a.added || 0)), now = past.find(p => p.gpa !== '' && p.gpa !== null && p.gpa !== undefined && !isNaN(+p.gpa)), clean = v => (Array.isArray(v) ? v : []).filter(Boolean).map(String).filter(x => !/\bsumer\b/i.test(x)), site = list(g.missing).concat(recent).map(x => /^https:\/\/[^/]+/.exec(link(x.url || x.link))?.[0]).find(Boolean) || (this.store.get('canvas', {}).school ? 'https://' + this.store.get('canvas', {}).school : '');
    const classes = list(g.classes).filter(c => c.name).map(c => { const id = str(c.id).replace(/\D/g, ''); return { id, name: short(c.name), link: id && site ? `${site}/courses/${id}/grades` : '' }; }).sort((a, b) => a.name.localeCompare(b.name)), rubric = [1, 2, 3].flatMap(n => list(e['canvasRubrics' + n]?.classes));
    const plan = list(e.canvasAPlan?.classes).filter(c => c.course).map(c => ({ course: short(c.course), weights: str(c.weights) || rubric.filter(r => short(r.course || r.id).toLowerCase() === short(c.course).toLowerCase()).flatMap(r => list(r.groups)).filter(x => num(x.weight) !== null).map(x => `${x.name} ${x.weight}%`).join(', '), focus: clean(c.focus), fix: clean(c.fix), link: classes.find(x => x.name.toLowerCase() === short(c.course).toLowerCase())?.link || '' }));
    return { gpa: now ? (+now.gpa).toFixed(2) : '', term: now ? str(now.term) : '', recent: recent.slice(0, 30), missing: list(g.missing).filter(keep).map(m => ({ title: str(m.title), course: short(m.course), due: localStamp(m.due), link: link(m.url) })), classes, plan, past: past.map(p => ({ id: p.id, term: str(p.term), gpa: str(p.gpa), notes: str(p.notes), file: str(p.file), classes: list(p.classes).map(c => ({ name: str(c.name), grade: str(c.grade) })) })), checked: when(g.at)?.toISOString() || '' };
  }
  // ---- study time ----
  study() {
    const now = this.now(), rows = this.records.list('study'), run = this.records.settings().studyRun || null, monday = addDays(now, -((now.getDay() + 6) % 7)), week = Array.from({ length: 7 }, (_, i) => { const d = localDate(addDays(monday, i)); return { day: d, mins: rows.filter(r => when(r.start) && localDate(new Date(r.start)) === d).reduce((n, r) => n + (+r.mins || 0), 0) }; });
    return { run, week, total: week.reduce((n, d) => n + d.mins, 0), log: rows.slice(0, 20).map(r => ({ id: r.id, start: r.start, mins: +r.mins || 0, cls: str(r.cls) })) };
  }
  // ---- the day ----
  // The names the owner gave their own quiet times, such as a weekly training. They stay on this PC.
  places() { return list(this.store.get('mind', {}).extra).map(w => str(w.label).trim().toLowerCase()).filter(l => l.length > 2); }
  dayType(d = this.now()) {
    const day = localDate(d), own = this.places(), set = this.records.settings().override?.[day]; if (set) return set; if (d.getDay() === 0 || d.getDay() === 6) return 'W';
    const all = this.events(), on = all.filter(e => e.day === day), rotation = /^(odd|even)\s+(rev|fwd)$/i, turns = all.filter(e => !e.at24 && rotation.test(e.title.trim())); if (on.some(e => !e.at24 && OFF.test(e.title))) return 'O';
    if (turns.some(e => e.day > day) && turns.some(e => e.day < day) && !turns.some(e => e.day === day)) return 'O'; if (on.some(e => e.at24 && /\bbus\b/i.test(e.title))) return '3';
    return on.some(e => e.at24 && SPORT.test(e.title) && !own.some(l => e.title.toLowerCase().includes(l)) && e.at24 >= '14:30' && e.at24 < (/\bvs\.?\b|\bgame\b/i.test(e.title) ? '18:01' : '17:30')) ? '1' : '2';
  }
  training(d = this.now()) {
    const type = this.dayType(d), day = localDate(d), plans = this.records.all().plans || {}, on = this.events().filter(e => e.day === day && e.at24 && SPORT.test(e.title)), done = new Set(this.records.list('logs').filter(l => l.date === day).map(l => l.src)), rows = [], onCalendar = what => this.places().some(l => str(what).toLowerCase().includes(l) && on.some(e => e.title.toLowerCase().includes(l)));
    (plans.types?.[type] || PLANS.types[type] || []).forEach((r, i) => rows.push({ key: 't' + type + i, time: r[0], what: r[1], kind: r[2] })); (plans.days?.[d.getDay()] || []).forEach((r, i) => { if (!(type === 'O' && /after school|after pickup/i.test(r[0])) && !onCalendar(r[1])) rows.push({ key: 'd' + d.getDay() + i, time: r[0], what: r[1], kind: r[2] }); });
    for (const e of on) rows.push({ key: 'c' + e.title + e.day, time: e.time, what: e.title.replace(/[🥍🏀]/gu, '').trim(), kind: /faceoff/i.test(e.title) ? 'faceoff' : /game|tournament/i.test(e.title) ? 'game' : 'practice' }); return rows.map(r => ({ ...r, done: done.has(r.key) }));
  }
  tournaments() { const now = this.now(), today = localDate(now), out = this.records.list('tourn').filter(t => t && !t.sample && t.date >= today).map(t => ({ name: t.name, date: t.date, place: t.loc || '' })), have = new Set(out.map(t => t.name.toLowerCase())); for (const e of this.events()) { const n = e.title.replace(/[🥍🏀]/gu, '').trim(); if (e.day >= today && TOURNAMENT.test(e.title) && /🥍|lacrosse|\blax\b|showcase/i.test(e.title + ' ' + (e.place || '')) && !have.has(n.toLowerCase())) { have.add(n.toLowerCase()); out.push({ name: n, date: e.day, place: e.place || '' }); } } return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8).map(t => ({ ...t, days: days(t.date, now) })); }
  streak() { const on = new Set(this.records.list('logs').map(l => l.date)); let d = this.now(), n = 0; if (!on.has(localDate(d))) d = addDays(d, -1); while (on.has(localDate(d))) { n++; d = addDays(d, -1); } return n; }
  bedtime() { const d = this.now(), m = d.getHours() * 60 + d.getMinutes(); return m >= 300 && m < 1170 ? '' : m >= 1170 && m < 1230 ? 'Start getting ready for bed.' : 'Time to sleep.'; }
  // What chat, briefings and the phone need to know about today.
  snapshot() {
    const now = this.now(), code = this.dayType(now), g = this.grades(), monday = localDate(addDays(now, -((now.getDay() + 6) % 7))), plan = this.records.list('plan').flatMap(p => p?.id ? P.occurrences(p, localDate(now), localDate(now)).map(o => ({ key: 'p' + p.id, time: o.time || 'Today', what: p.title, kind: p.kind || 'other', done: !!o.done })) : []);
    return { date: localDate(now), dayType: DAY_NAMES[code] || '', dayCode: code, training: [...this.training(now), ...plan], assignments: this.open().slice(0, 60).map(a => ({ id: a.id, title: a.title, course: a.course, due: a.due, assigned: a.assigned?.slice(0, 10) || '', url: a.link || '' })),
      events: this.events().filter(e => e.day >= localDate(now)).slice(0, 60).map(e => ({ title: e.title, day: e.day, at24: e.at24, time: e.time, cal: e.cal || '' })), tournaments: this.tournaments(), mathTests: this.tests().slice(0, 5).map(t => ({ title: t.title, due: t.due })), streak: this.streak(), week: this.records.list('logs').filter(l => l.date >= monday && l.date <= localDate(now)).length, studyMinutes: this.study().total, calendar: !!this.calendar(), bedtime: this.bedtime(), school: { gpa: g.gpa, missing: g.missing.slice(0, 10).map(m => ({ title: m.title, course: m.course })) } };
  }
  addPast({ term, gpa, notes, classes, file }) { return this.records.change('pastGrades', 'Added report: ' + term, l => { l.push({ id: newId(), added: +this.now(), term, gpa: gpa || '', notes: notes || '', classes: classes || [], ...(file ? { file } : {}) }); }); }
}
module.exports = { School, DAY_NAMES, localStamp, short };
