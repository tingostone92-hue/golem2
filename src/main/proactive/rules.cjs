'use strict';
// The rules for when Golem may speak without being asked. Only plain arithmetic and clocks in here: no AI, no network,
// no storage. Whatever an email says, it cannot talk its way past this file.
const { localDate, localTime, addDays, clip, nice } = require('../core/util.cjs');
const HOUR = 36e5, MIN = 6e4;
// What each kind of news is worth, 0 to 40. Learning moves these a little, between LEAST and MOST.
const KINDS = {
  missing: ['Missing work', 40], due: ['Work that is due', 40], game: ['Games and tournaments', 40], practice: ['Practice changes', 30], test: ['Tests', 30], grade: ['Grades', 30],
  due_change: ['Moved due dates', 30], clash: ['Conflicts', 30], coach: ['Coaches and recruiting', 30], loop: ['Open loops', 15], schedule: ['Other calendar changes', 15],
  assignment: ['New assignments', 15], request: ['Email that asks you something', 15], slipped: ['Tasks that slipped', 15], watch: ['Watches', 30], announcement: ['Class announcements', 5], other: ['Nice to know', 5]
};
const LEAST = 5, MOST = 40, STEP = 5, NEWS = { new: 15, changed: 10, known: 0 }, ACT = { now: 15, other: 5, none: 0 };
const ROUTES = ['log_only', 'next_brief', 'next_breakpoint', 'interrupt_now'], LIMIT = { now: 90, breakpoint: 70, brief: 40, quiet: 95 }, MAX_WAIT = 3 * HOUR;
const time = v => { const t = typeof v === 'number' ? v : Date.parse(v || ''); return Number.isFinite(t) ? t : null; };

function urgency(due, now) { const t = time(due); if (t === null) return 0; const left = (t - now) / HOUR; return left < 0 ? 0 : left < 3 ? 30 : left < 24 ? 20 : left < 72 ? 10 : 0; }
// Score = C x (I + U + N + A) - P
function score({ impact = 5, due = null, news = 'new', act = 'none', confidence = 0.85, quiet = false, dismissed = false, spent = false }, now) {
  const i = Math.min(MOST, Math.max(0, impact)), c = Math.min(1, Math.max(0.5, confidence)), p = (quiet ? 30 : 0) + (dismissed ? 10 : 0) + (spent ? 10 : 0);
  return Math.max(0, Math.round(c * (i + urgency(due, now) + (NEWS[news] ?? 0) + (ACT[act] ?? 0)) - p));
}
const route = n => n >= LIMIT.now ? 'interrupt_now' : n >= LIMIT.breakpoint ? 'next_breakpoint' : n >= LIMIT.brief ? 'next_brief' : 'log_only';
const atLeast = (r, floor) => ROUTES.indexOf(floor) > ROUTES.indexOf(r) ? floor : r;
// The three questions. Any "no" and it is dropped.
function gate({ changes = true, due = null, known = false }, now) { const t = time(due); return !changes ? 'It would not change what you do next' : t !== null && t < now ? 'It is too late to act on it' : known ? 'You already know this' : ''; }

// ---- quiet times ---- windows: [{ id, label, from, to, days: [0-6], school }]. A window may run past midnight; its days are the days it starts on.
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
function quietNow(windows, now, isSchool = () => true) {
  const m = mins(localTime(now)), today = now.getDay(), before = addDays(now, -1); let best = null;
  for (const w of windows) {
    if (w.off || !w.from || !w.to || w.from === w.to) continue; const a = mins(w.from), b = mins(w.to), over = a > b, starts = (d, wd) => w.days.includes(wd) && (!w.school || isSchool(d)); let end = null;
    if (m >= a && (over || m < b) && starts(now, today)) end = over ? addDays(now, 1) : new Date(now); else if (over && m < b && starts(before, before.getDay())) end = new Date(now);
    if (end) { end.setHours(Math.floor(b / 60), b % 60, 0, 0); if (!best || end > best.until) best = { id: w.id, label: w.label, until: end }; }
  }
  return best;
}

// ---- conflicts ---- events: [{ id, title, day, time, end, start, allDay, place }], work: [{ id, title, course, due (local), test }]
const SPORT = /🥍|🏀|practice|lacrosse|\blax\b|basketball|bball|scrimmage|\bgame\b|\bvs\.?\b|faceoff|tournament|tourney|showcase|jamboree/i, GAME = /\bgame\b|\bvs\.?\b|scrimmage|tournament|tourney|showcase|jamboree|playoff|championship|sandstorm/i, AWAY = /tournament|tourney|showcase|jamboree|sandstorm|flight|travel|road trip/i, TEST = /\btest\b|\bexam\b|\bquiz\b|\bfinal\b|assessment/i;
const span = e => { const a = time(e.start), end = e.end && e.day ? time(`${e.day}T${e.end}`) : null; return a === null ? null : [a, end !== null && end > a ? end : a + HOUR]; };
const words = t => new Set(String(t).toLowerCase().match(/[a-z]{4,}/g) || []), alike = (a, b) => { const x = words(a), y = words(b); return [...x].some(w => y.has(w)); };
const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), plain = t => String(t).replace(/[🥍🏀]/gu, '').trim();
function conflicts({ events, work = [], now, travel = 30, days = 14 }) {
  const out = [], t0 = +now, last = localDate(addDays(now, days)), today = localDate(now), add = (kind, ids, x) => out.push({ key: `clash-${kind}-${ids.join('|')}`, ids, ...x });
  const before = day => { const [y, m, d] = day.split('-').map(Number), p = localDate(new Date(y, m - 1, d - 1)); return p < today ? today : p; };
  const list = events.filter(e => !e.allDay && e.day >= today && e.day <= last).map(e => ({ e, s: span(e) })).filter(x => x.s && x.s[1] > t0 && x.s[1] - x.s[0] < 6 * HOUR).sort((a, b) => a.s[0] - b.s[0]);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], gap = b.s[0] - a.s[1]; if (gap > travel * MIN) { if (b.s[0] - a.s[0] > 8 * HOUR) break; continue; } if (![a, b].some(x => SPORT.test(x.e.title) || TEST.test(x.e.title))) continue;
    if (Math.abs(a.s[0] - b.s[0]) <= 30 * MIN && alike(a.e.title, b.e.title)) continue; // the same thing on two calendars
    const A = plain(a.e.title), B = plain(b.e.title), big = GAME.test(a.e.title) || GAME.test(b.e.title), base = { kind: big ? 'game' : 'clash', due: a.s[0], day: a.e.day };
    if (gap < 0) add('overlap', [a.e.id, b.e.id], { ...base, title: `${A} and ${B} overlap`, body: `${nice(a.e.day)}: ${A} runs until ${clock(a.s[1])}, ${B} starts at ${clock(b.s[0])}.`, fix: { title: `Choose between ${A} and ${B}`, date: before(a.e.day) } });
    else if (a.e.place && b.e.place && a.e.place !== b.e.place) add('travel', [a.e.id, b.e.id], { ...base, title: `Tight: ${A}, then ${B}`, body: `${nice(a.e.day)}: ${Math.round(gap / MIN)} minutes to get from ${clip(a.e.place, 60)} to ${clip(b.e.place, 60)}.`, fix: { title: `Sort out the ride from ${A} to ${B}`, date: before(a.e.day) } });
  }
  const due = work.filter(w => w.due && w.due.slice(0, 10) >= today && w.due.slice(0, 10) <= last);
  // A test or a due date within 12 hours after a late game or a day away.
  const late = events.filter(e => e.day >= today && e.day <= last).map(e => { const s = e.allDay ? null : span(e); return AWAY.test(e.title) ? { e, end: s && s[1] - s[0] > 3 * HOUR ? s[1] : time(e.day + 'T20:00') } : GAME.test(e.title) && s && localTime(new Date(s[1])) >= '20:30' ? { e, end: s[1] } : null; }).filter(Boolean);
  const exams = events.filter(e => !e.allDay && TEST.test(e.title) && !SPORT.test(e.title)).map(e => ({ id: e.id, title: e.title, due: `${e.day}T${e.time}`, test: true }));
  for (const w of [...due, ...exams]) { const at = time(w.due), g = at > t0 && late.find(x => at > x.end && at - x.end <= 12 * HOUR); if (g) add('late', [w.id, g.e.id], { kind: 'clash', due: g.end, day: g.e.day, title: `${clip(w.title, 80)} comes right after ${plain(g.e.title)}`, body: `${plain(g.e.title)} ends about ${clock(g.end)} on ${nice(g.e.day)}, and this is ${w.test ? 'at' : 'due'} ${clock(at)} the next day.`, fix: { title: `${w.test ? 'Study for' : 'Finish'} ${clip(w.title, 120)}`, date: before(g.e.day) } }); }
  const byDay = new Map(); for (const w of due) { const d = w.due.slice(0, 10); byDay.set(d, [...(byDay.get(d) || []), w]); }
  for (const [d, l] of byDay) if (l.length >= 3 && d > today) add('stack', [d], { kind: 'clash', due: time(d + 'T08:00'), day: d, title: `${l.length} things are due on ${nice(d)}`, body: l.slice(0, 5).map(w => w.title).join(', '), fix: { title: `Get ahead on ${clip(l[0].title, 120)}`, date: before(before(d)) } });
  return out;
}

// ---- times in an email ---- Finds "Friday at 4:30 PM" or "tomorrow, 5pm". Gives null when it is not sure.
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function dayIn(text, now) {
  const t = String(text).toLowerCase(); if (/\b(today|tonight|this (afternoon|evening))\b/.test(t)) return localDate(now); if (/\btomorrow\b/.test(t)) return localDate(addDays(now, 1));
  const m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b/.exec(t), n = m ? null : /\b(\d{1,2})\/(\d{1,2})\b/.exec(t);
  if (m || n) { const mo = m ? MONTHS.indexOf(m[1]) : +n[1] - 1, d = m ? +m[2] : +n[2]; if (mo < 0 || mo > 11 || d < 1 || d > 31) return ''; const at = new Date(now.getFullYear(), mo, d); if (at.getMonth() !== mo) return ''; if (now - at > 60 * 864e5) at.setFullYear(at.getFullYear() + 1); return localDate(at); }
  const w = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/.exec(t); return w ? localDate(addDays(now, (DAYS.indexOf(w[1]) - now.getDay() + 7) % 7)) : '';
}
function timesIn(text) { return [...String(text).matchAll(/\b(\d{1,2})(?::([0-5]\d))?\s*(a|p)\.?m\b/gi)].filter(m => +m[1] >= 1 && +m[1] <= 12).map(m => `${String(+m[1] % 12 + (m[3].toLowerCase() === 'p' ? 12 : 0)).padStart(2, '0')}:${m[2] || '00'}`); }
// "Practice moved from 5:30 to 4:30 PM": the new time is the last one.
function newTime(text) { const all = timesIn(text), to = /\b(?:to|now(?: at)?|instead at)\s+(\d{1,2}(?::[0-5]\d)?\s*[ap]\.?m)\b/i.exec(text); return to ? timesIn(to[1])[0] : new Set(all).size === 1 ? all[0] : ''; }

// ---- promises ---- Only used on email he sent himself.
function promise(text) { const own = String(text).split(/\bOn .{4,90} wrote:|-{3,} ?Original|^>/m)[0], m = /\bI(?:['’]ll| will| am going to|['’]m going to)\s+((?:send|bring|get back|let you know|call|text|finish|turn in|email|share|check|sign|fill|pay|pick up|drop off|write)\b[^.!?\n]{0,120})/i.exec(own); return m ? clip(m[1].trim(), 140) : ''; }

module.exports = { KINDS, LEAST, MOST, STEP, ROUTES, LIMIT, MAX_WAIT, SPORT, GAME, TEST, urgency, score, route, atLeast, gate, quietNow, conflicts, dayIn, timesIn, newTime, promise, time, clock, plain, alike };
