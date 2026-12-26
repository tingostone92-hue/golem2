'use strict';
// Decides when Golem speaks up. Every check offers its news here. The rules give it a score, and it is said now, held for
// a better moment, kept for the next briefing, or only written down. Plain code from start to finish.
const { newId, localDate, addDays, clip, nice } = require('../core/util.cjs'), R = require('./rules.cjs');
const DEFAULTS = { budget: 4, school: { on: true, from: '08:15', to: '15:00' }, extra: [], travel: 30, sort: false, wording: true };
const FLOOR = { missing: 30, due: 30, game: 30, test: 25 }; // never quieter than this, however often they are waved away
const HOUR = 36e5, ALL = [0, 1, 2, 3, 4, 5, 6], WEEK = 7 * 864e5, FIELDS = ['key', 'kind', 'title', 'body', 'open', 'source', 'why', 'due', 'news', 'act', 'confidence', 'proposal', 'topic', 'asked', 'floor', 'actions', 'ref', 'who'];
const MANY = 6, LEFT = { settled: 'Settled', yours: 'You are on it', waiting: 'Waiting for someone', dropped: 'Dropped', asked_only: 'Only asked about' };
const topicOf = a => 'a:' + String(a.title).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 80);

class Mind {
  constructor({ core, focused = () => false }) { this.core = core; this.store = core.store; this.notices = core.notices; this.focused = focused; this.listeners = new Set(); this.wasQuiet = null; this.lastTick = 0; this.notices.quiet = () => !!this.quiet(); }
  now() { return this.core.now(); }
  emit() { for (const fn of this.listeners) fn(); }

  // ---- settings and quiet times ----
  settings() { const v = this.store.get('mind', {}); return { ...DEFAULTS, ...v, school: { ...DEFAULTS.school, ...v.school } }; }
  set(patch) { this.store.set('mind', { ...this.store.get('mind', {}), ...patch }); this.core.audit.add({ actor: 'owner', action: 'When Golem speaks up changed', target: Object.keys(patch).join(', ') }); this.emit(); return this.settings(); }
  windows() { const s = this.settings(), p = this.core.prefs.get(); return [{ id: 'sleep', label: 'Sleep', from: p.quietFrom, to: p.quietTo, days: ALL }, { id: 'school', label: 'School', from: s.school.from, to: s.school.to, days: [1, 2, 3, 4, 5], school: true, off: !s.school.on }, ...s.extra]; }
  // Up to 5.6 one weekly training stood in the program itself. Now the owner's own quiet times live only on this PC. Once, after that
  // update, Golem looks up the name in its own notes and the times in the owner's calendar, and says what it did.
  carryOver() {
    if (this.store.get('mind', {}).extra) return; const feed = this.store.get('feed', []), label = [...this.log(), ...feed].map(r => /Quiet time: (.{2,60})$/.exec(r.note || '')?.[1]).find(n => n && !['Sleep', 'School'].includes(n)); if (!feed.length && !this.log().length) { this.store.set('mind', { ...this.store.get('mind', {}), extra: [] }); return; } // a new Golem
    const on = label ? (this.core.calendar?.saved().events || []).filter(e => !e.allDay && e.time && e.end && e.end > e.time && e.title.toLowerCase().includes(label.toLowerCase())) : [], same = on.filter(e => e.time === on[0].time && e.end === on[0].end), days = [...new Set(same.map(e => new Date(e.day + 'T12:00').getDay()))].sort();
    this.store.set('mind', { ...this.store.get('mind', {}), extra: on.length ? [{ id: 'own', label, from: on[0].time, to: on[0].end, days }] : [] });
    this.notices.add({ key: 'quiet-moved', title: on.length ? `${label} is still a quiet time` : 'Add your training quiet time again', body: on.length ? 'Its times now come from your calendar and stay on this PC. Check them in Quiet times and alerts.' : `${label || 'Your weekly training'} is no longer part of the program itself, so that it stays private. Add it once in Quiet times and alerts.`, open: 'settings/alerts', source: 'Quiet times', why: 'Your training times moved out of the program and onto this PC' });
  }
  isSchool(d) { return ['1', '2', '3'].includes(this.core.school?.dayType(d) || '2'); }
  quiet(at = this.now()) { return R.quietNow(this.windows(), at, d => this.isSchool(d)); }

  // ---- budget and learning ----
  spent() { const d = this.store.get('mind-day', {}); return d.date === localDate(this.now()) ? d.sent : 0; }
  spend() { this.store.set('mind-day', { date: localDate(this.now()), sent: this.spent() + 1 }); }
  impact(kind) { return this.store.get('mind-weights', {})[kind]?.impact ?? (R.KINDS[kind] || R.KINDS.other)[1]; }
  // Three dismissals in a row make a kind quieter, acting on one makes it louder.
  learn(kind, reaction) {
    if (!R.KINDS[kind] || !['acted', 'dismissed'].includes(reaction)) return; this.store.update('mind-weights', {}, all => {
      const w = all[kind] ||= { impact: R.KINDS[kind][1], no: 0 }; if (reaction === 'acted') { w.no = 0; w.impact = Math.min(R.MOST, w.impact + R.STEP); } else if (++w.no >= 3) { w.no = 0; w.impact = Math.max(FLOOR[kind] || R.LEAST, w.impact - R.STEP); }
    });
  }
  // What the owner did with a notification that came from here.
  react(notice, reaction) { if (!notice?.mind) return; const row = this.log().find(r => r.key === notice.key); if (row?.reaction && row.reaction !== 'ignored') return; this.write(notice.key, { reaction }); this.learn(notice.mind, reaction); this.emit(); }

  // ---- the record of every decision ----
  log() { return this.store.get('mind-log', []); }
  write(key, row) { this.store.update('mind-log', [], rows => { const i = rows.findIndex(r => r.key === key); if (i >= 0) { const [old] = rows.splice(i, 1); rows.unshift({ ...old, ...row }); } else rows.unshift({ key, ...row }); rows.splice(400); }); }
  remember(key) { const t = +this.now(); this.store.update('mind-seen', {}, seen => { seen[key] = t; for (const k in seen) if (t - seen[k] > 120 * 864e5) delete seen[k]; }); }
  queue() { return this.store.get('mind-queue', []); }

  // ---- offering news ----
  // Returns the score, the score it would have outside quiet times, and what should happen with it.
  weigh(c) {
    const now = +this.now(), quiet = !!this.quiet(), left = this.spent() < this.settings().budget, dismissed = this.log().some(r => r.kind === c.kind && r.reaction === 'dismissed' && now - Date.parse(r.t) < WEEK), about = { impact: this.impact(c.kind), due: c.due, news: c.news, act: c.act, confidence: c.confidence, dismissed, spent: !left && !c.asked };
    const raw = R.score(about, now), score = R.score({ ...about, quiet }, now); let route = R.atLeast(R.route(raw), c.asked ? 'next_breakpoint' : c.floor || 'log_only');
    if (route === 'next_brief' && c.due && this.beforeBrief(c.due)) route = 'next_breakpoint'; // the briefing would come too late
    if (route === 'next_breakpoint' && !left && !c.asked) route = 'next_brief';
    return { score, raw, route, now: raw >= R.LIMIT.quiet || (!quiet && route === 'interrupt_now'), quiet };
  }
  beforeBrief(due) { const next = this.core.proactive?.next('briefing'), t = R.time(due); return t !== null && t > +this.now() && t < (next ? Date.parse(next) : +this.now() + 24 * HOUR); }
  offer(input) {
    const now = this.now(), c = Object.fromEntries(FIELDS.filter(k => input[k] !== undefined).map(k => [k, input[k]])); c.key ||= newId('k'); if (!R.KINDS[c.kind]) c.kind = 'other'; c.news ||= 'new'; c.act ||= 'none'; c.confidence ??= 0.85; c.source ||= 'Background checks';
    if (this.store.get('mind-seen', {})[c.key]) return 0; this.remember(c.key); const row = { t: now.toISOString(), kind: c.kind, title: clip(c.title, 160), source: c.source };
    const no = this.settled(c.topic, input.changed) ? 'You already dealt with this' : c.asked ? '' : R.gate({ changes: this.impact(c.kind) > R.LEAST || c.act === 'now' || !!c.floor, due: c.due, known: input.known }, +now); if (no) { this.write(c.key, { ...row, score: 0, what: 'dropped', note: no }); this.emit(); return 0; }
    const w = this.weigh(c), log = (what, note) => { this.write(c.key, { ...row, score: w.score, what, note }); this.emit(); };
    if (w.now) { this.deliver([c], w.score); return 1; } if (w.route === 'log_only') { log('noted', 'Not worth interrupting you'); return 0; }
    if (!w.quiet && w.route === 'next_breakpoint' && this.focused()) { this.deliver([c], w.score); return 1; }
    if (w.route === 'next_brief' && !this.core.proactive?.config('briefing').on) { this.file(c, { silent: true }); log('filed', 'In your inbox, without a sound'); return 1; }
    const due = R.time(c.due), by = Math.min(+now + R.MAX_WAIT, due === null ? Infinity : Math.max(+now, due - HOUR / 2)); this.store.update('mind-queue', [], rows => { rows.push({ ...c, id: newId('q'), t: now.toISOString(), by: new Date(by).toISOString() }); rows.splice(0, Math.max(0, rows.length - 200)); });
    log('held', w.quiet ? `Quiet time: ${this.quiet().label}` : w.route === 'next_brief' ? 'For your next briefing' : 'For a good moment'); return 1;
  }
  // Says one thing, or several as one message. Never a burst.
  deliver(list, score, direct = false) {
    const one = list.length === 1, loud = list.some(c => this.weigh(c).raw >= R.LIMIT.now), filed = list.map(c => ({ c, row: this.file(c, { silent: !one, important: loud && one, direct }) })).filter(x => x.row), rows = filed.map(x => x.row);
    for (const c of list) this.write(c.key, { t: this.now().toISOString(), kind: c.kind, title: clip(c.title, 160), source: c.source, score: score ?? this.weigh(c).score, what: 'said', note: one ? 'Told you' : `Told you together with ${list.length - 1} more` });
    if (!one && rows.length) this.notices.announce({ title: `${rows.length} things for you`, body: rows.map(r => r.title).join('. '), open: 'inbox', important: loud, direct }); if (list.some(c => !c.asked)) this.spend(); this.emit(); try { this.said?.(filed.map(({ c, row }) => ({ id: row.id, kind: c.kind, title: c.title, body: c.body || '' }))); } catch { /* it was said, which is what counts */ } return rows.length;
  }
  // Things that belong to one set moment, said together as one message. "through" names a quiet time that one may break; sleep is never broken.
  tell(items) {
    if (this.core.permissions.settings().paused || this.asleep()) return 0; const q = this.quiet(), list = items.filter(c => (!q || c.through === q.id) && !this.store.get('mind-seen', {})[c.key] && !this.settled(c.topic)).map(c => ({ ...Object.fromEntries(FIELDS.filter(k => c[k] !== undefined).map(k => [k, c[k]])), news: 'new', act: 'now', confidence: 0.85, asked: true }));
    for (const c of list) this.remember(c.key); if (list.length) this.deliver(list, undefined, true); return list.length;
  }
  asleep(at = this.now()) { return R.quietNow(this.windows().filter(w => w.id === 'sleep'), at); }
  // In the Golem part of the inbox. The mark says which kind it was, so a reaction can teach something.
  file(c, more = {}) { return this.notices.add({ key: c.key, title: c.title, body: c.body, open: c.open, proposal: c.proposal || null, actions: c.actions || [], ref: c.ref || null, why: c.why, source: c.source, mind: c.kind, ...(c.who ? { who: c.who } : {}), ...more }); }

  // ---- good moments ----
  // Looks at everything that waits and says what is worth it, as one message.
  breakpoint(why = '', { due = false } = {}) {
    if (this.quiet() || this.core.permissions.settings().paused) return 0; const now = +this.now(), stay = [], say = [], late = [];
    for (const c of this.queue()) { if (this.settled(c.topic)) { this.write(c.key, { what: 'dropped', note: 'You already dealt with this' }); continue; } const over = !c.asked && R.time(c.due) !== null && R.time(c.due) < now, w = this.weigh(c); if (over) late.push(c); else if (['interrupt_now', 'next_breakpoint'].includes(w.route) && (!due || Date.parse(c.by) <= now)) say.push(c); else stay.push(c); }
    if (say.length + late.length || stay.length !== this.queue().length) this.store.set('mind-queue', stay); for (const c of late) { this.file(c, { silent: true }); this.write(c.key, { what: 'filed', note: 'Its time passed, so it only went in your inbox' }); }
    if (say.length) this.deliver(say.sort((a, b) => this.weigh(b).raw - this.weigh(a).raw)); void why; if (late.length) this.emit(); return say.length;
  }
  tick() {
    const now = this.now(), q = this.quiet(), last = this.lastTick || +now, was = this.wasQuiet; this.lastTick = +now; this.wasQuiet = q; if (q) return 0;
    // The morning briefing takes along what waited overnight, so nothing else is said when the night ends.
    if (was && !(was.id === 'sleep' && this.core.proactive?.config('briefing').on)) return this.breakpoint(was.label + ' is over');
    const ended = (this.core.calendar?.saved().events || []).find(e => { if (e.allDay || !R.SPORT.test(e.title) || !e.end) return false; const t = R.time(`${e.day}T${e.end}`); return t > last && t <= +now; }); if (ended) return this.breakpoint(ended.title + ' is over');
    if (this.queue().some(c => Date.parse(c.by) <= +now)) return this.breakpoint('Waited long enough', { due: true }); return 0;
  }
  // The briefing takes everything that waits. What has a button also goes in the inbox, without a sound.
  takeAll() { const rows = this.queue().filter(c => !this.settled(c.topic)); this.store.set('mind-queue', []); for (const c of rows) { if (c.proposal || c.ref) this.file(c, { silent: true }); this.write(c.key, { t: this.now().toISOString(), what: 'briefing', note: 'In your briefing' }); } this.emit(); return rows; }
  // The owner wants to see one now, or never.
  pick(id, what) { const c = this.queue().find(x => x.id === id); if (!c) throw new Error('That one is gone.'); this.store.update('mind-queue', [], rows => { rows.splice(rows.findIndex(x => x.id === id), 1); }); if (what === 'show') { this.file(c, { silent: true }); this.write(c.key, { what: 'said', note: 'You asked to see it', reaction: 'acted' }); this.learn(c.kind, 'acted'); } else { this.write(c.key, { what: 'dropped', note: 'You dismissed it', reaction: 'dismissed' }); this.learn(c.kind, 'dismissed'); } this.emit(); }

  // ---- talked through ----
  talked() { return this.store.get('mind-talked', []); }
  settle(topic, title, left = 'settled') { if (!LEFT[left]) throw new Error('That is not a way to leave it.'); this.store.update('mind-talked', [], rows => { const i = rows.findIndex(r => r.topic === topic); if (i >= 0) rows.splice(i, 1); rows.unshift({ id: newId('t'), topic, title: clip(title, 200), t: this.now().toISOString(), left }); rows.splice(300); }); this.emit(); }
  unsettle(id) { this.store.update('mind-talked', [], rows => { const i = rows.findIndex(r => r.id === id); if (i >= 0) rows.splice(i, 1); }); this.emit(); }
  // Settled or dropped things stay quiet, unless they changed after that.
  settled(topic, changed = '') { const r = topic && this.talked().find(x => x.topic === topic); return !!r && ['settled', 'dropped'].includes(r.left) && !(changed && changed > r.t); }
  // Finds what the owner means by "the essay" or "Friday's practice".
  find(text) { const q = String(text).toLowerCase().match(/[a-z0-9]{3,}/g) || [], all = [...this.work().map(a => ({ topic: topicOf(a), title: a.title, due: a.due })), ...(this.core.follow?.loops().filter(l => l.state === 'open').map(l => ({ topic: 'l:' + l.id, title: l.text, loop: l.id })) || []), ...Object.values(this.items().rows).map(r => ({ topic: 'e:' + r.id, title: r.title, due: r.starts_at }))]; let best = null; for (const x of all) { const t = x.title.toLowerCase(), n = q.filter(w => t.includes(w)).length; if (n && (!best || n > best.n)) best = { ...x, n }; } return best && best.n >= Math.min(2, q.length) ? best : null; }

  // ---- one list of what is on ----
  items() { return this.store.get('mind-items', { rows: {}, checked: '', horizon: '', calendars: [] }); }
  work() { return this.core.school?.open() || []; }
  // Compares the calendar with what it was. The first look only fills the list.
  look() {
    const cal = this.core.calendar?.saved(); if (!cal?.checked) return []; const now = this.now(), today = localDate(now), far = localDate(addDays(now, 14)), old = this.items(), rows = {}, changes = [], own = this.core.calendar.own || new Set(), names = new Map(cal.calendars.map(c => [c.id, c.name])), known = new Set(old.calendars), added = [];
    for (const e of cal.events) {
      if (e.day < today || /canvas/i.test(e.cal)) continue; const id = `${e.calendarId}|${e.id}`, was = old.rows[id], starts = e.allDay ? e.day : e.start, kind = R.GAME.test(e.title) ? 'game' : R.SPORT.test(e.title) ? 'practice' : R.TEST.test(e.title) ? 'test' : 'schedule', same = was && was.starts_at === starts && was.location === e.place;
      const row = rows[id] = { id, source: 'calendar', source_id: e.id, calendar: e.calendarId, kind, title: e.title, starts_at: starts, day: e.day, time: e.time, location: e.place, trust: 'untrusted', checked_at: cal.checked, changed_at: same ? was.changed_at : old.checked ? now.toISOString() : '' };
      if (!old.checked || same || own.has(e.id)) continue; if (was) changes.push({ how: was.starts_at === starts ? 'place' : 'moved', was, row }); else if (known.has(e.calendarId) && e.day <= old.horizon) added.push(row);
    }
    const whole = !cal.bad?.length, gone = !old.checked || !whole ? [] : Object.values(old.rows).filter(r => !rows[r.id] && r.day >= today && names.has(r.calendar) && !own.has(r.source_id) && (R.time(r.time ? r.starts_at : r.day + 'T23:59') || 0) > +now);
    if (!whole) for (const r of Object.values(old.rows)) if (!rows[r.id] && r.day >= today) rows[r.id] = r;
    // A moved event can come back under a new id, so a missing one and a new one with the same name belong together.
    for (const r of gone) { const i = added.findIndex(a => a.calendar === r.calendar && a.title === r.title && Math.abs(Date.parse(a.day) - Date.parse(r.day)) <= WEEK); if (i >= 0) changes.push({ how: 'moved', was: r, row: added.splice(i, 1)[0] }); else changes.push({ how: 'off', was: r, row: r }); } for (const row of added) changes.push({ how: 'new', row });
    this.store.set('mind-items', { rows, checked: cal.checked, horizon: localDate(addDays(now, 58)), calendars: cal.calendars.map(c => c.id) }); const near = changes.filter(c => (c.was && c.was.day < c.row.day ? c.was.day : c.row.day) <= far); if (near.length) this.changed(near, names); return changes;
  }
  changed(list, names) {
    const now = this.now(), at = r => r.time ? R.time(r.starts_at) : R.time(r.day + 'T23:59'), when = r => nice(r.day, r.time); this.store.update('mind-changes', [], rows => { rows.unshift(...list.map(c => ({ t: now.toISOString(), how: c.how, title: c.row.title, day: c.row.day, time: c.row.time, was: c.was ? when(c.was) : '', now: when(c.row) }))); rows.splice(100); });
    const groups = new Map(); for (const c of list) groups.set(c.row.calendar, [...(groups.get(c.row.calendar) || []), c]);
    for (const [id, l] of groups) {
      if (l.length > MANY) { const top = l.map(c => c.row.kind).sort((a, b) => this.impact(b) - this.impact(a))[0]; this.offer({ key: `ev-many-${id}-${now.toISOString()}`, kind: top, title: `${l.length} changes in ${names.get(id) || 'your calendar'}`, body: l.slice(0, 4).map(c => R.plain(c.row.title)).join(', '), open: 'planner', act: 'now', due: Math.min(...l.map(c => at(c.was || c.row)).filter(t => t > +now)), source: 'Calendar', why: 'Many events changed at once' }); continue; }
      for (const c of l) {
        if (c.row.kind === 'schedule' && !c.row.time) continue; const t = R.plain(c.row.title), times = [c.was, c.row].filter(Boolean).map(at).filter(x => x > +now), title = { new: `New: ${t}, ${when(c.row)}`, moved: `${t} moved to ${when(c.row)}`, place: `${t} is at ${clip(c.row.location || 'a new place', 60)}`, off: `${t} was taken off the calendar` }[c.how];
        this.offer({ key: `ev-${c.how}-${c.row.id}-${c.row.starts_at}-${c.row.location}`.slice(0, 400), topic: 'e:' + c.row.id, changed: now.toISOString(), kind: c.row.kind, title, body: c.how === 'moved' ? `It was ${when(c.was)}.` : c.how === 'off' ? `It was ${when(c.was)}.` : c.how === 'place' ? when(c.row) : c.row.location || '', open: 'planner', due: times.length ? Math.min(...times) : at(c.row), act: 'now', source: 'Calendar', why: 'Your calendar changed since the last look' });
      }
    }
  }
  clashes() { const now = this.now(); return R.conflicts({ events: (this.core.calendar?.saved().events || []).filter(e => !/canvas/i.test(e.cal)), work: this.work().map(a => ({ id: topicOf(a), title: a.title, course: a.course, due: a.due })), now, travel: this.settings().travel }); }
  sweep() { let n = 0; for (const c of this.clashes()) n += this.offer({ key: c.key, topic: c.key, kind: c.kind, title: c.title, body: c.body, due: c.due, act: 'now', open: 'planner', source: 'Conflict check', why: 'Your calendar and your schoolwork do not fit together here', proposal: { action: 'add_task', input: { title: clip(c.fix.title, 200), date: c.fix.date }, label: 'Add to planner' } }); return n; }
  // Looks again before speaking when the last look is more than an hour old.
  async fresh(signal) { const { calendar, canvas } = this.core, old = t => !t || +this.now() - Date.parse(t) > HOUR, st = canvas?.state(); void signal; if (calendar?.on() && old(calendar.saved().checked)) await calendar.sync().catch(() => {}); if (st && !st.paused && (st.feed || st.token) && old(st.checked)) await canvas.sync().catch(() => {}); return this.sources(); }
  sources() { const { calendar, canvas, mail } = this.core, st = canvas?.state(), out = []; if (calendar?.on()) out.push({ name: 'Calendar', checked: calendar.saved().checked, ok: !calendar.saved().bad?.length }); if (st && (st.feed || st.token)) out.push({ name: 'Canvas', checked: st.checked, ok: !st.error }); const b = mail?.boxes().filter(a => !a.paused) || []; if (b.length) out.push({ name: 'Email', checked: b.map(a => a.checked || '').sort()[0], ok: !b.some(a => a.error || a.status !== 'ok') }); return out; }
}
module.exports = { Mind, DEFAULTS, LEFT, topicOf };
