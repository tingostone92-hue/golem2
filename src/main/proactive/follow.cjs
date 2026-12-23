'use strict';
// Things Golem keeps an eye on: open loops (what the owner said he would do) and watches (tell me when this happens).
// Loops only come from the owner's own words or mail he sent. Watches only read, fire once and always end.
const { newId, localDate, addDays, clip, nice } = require('../core/util.cjs'), { nameOf } = require('../integrations/mail.cjs'), R = require('./rules.cjs');
const DAY = 864e5, QUIET_DAYS = 3, KINDS = { mail: 'New email', grade: 'A grade', event: 'A calendar event', page: 'A web page' }, MAX_WATCHES = 20;
const has = (text, words) => { const t = String(text).toLowerCase(), w = String(words).toLowerCase().split(/\s+/).filter(Boolean); return w.length > 0 && w.every(x => t.includes(x)); };
class Follow {
  constructor({ core }) { this.core = core; this.store = core.store; this.listeners = new Set(); this.busy = false; }
  now() { return this.core.now(); }
  emit() { for (const fn of this.listeners) fn(); }

  // ---- open loops ----
  loops() { return this.store.get('mind-loops', []); }
  addLoop({ text, due = '', from = 'said', ref = '' }) { const all = this.loops(), t = clip(text, 200), same = all.find(l => (ref && l.ref === ref) || (l.state === 'open' && l.text.toLowerCase() === t.toLowerCase())); if (same) return same; const at = this.now().toISOString(), row = { id: newId('l'), text: t, due, last: at, created: at, from, ref, state: 'open', raised: '' }; this.store.update('mind-loops', [], rows => { rows.unshift(row); rows.splice(200); }); this.emit(); return row; }
  change(id, what) {
    const l = this.loops().find(x => x.id === id); if (!l) throw new Error('That one is gone.'); const now = this.now(); this.store.update('mind-loops', [], rows => { const x = rows.find(y => y.id === id); x.last = now.toISOString(); if (what === 'push') { x.raised = ''; if (x.due && x.due <= localDate(addDays(now, 3))) x.due = localDate(addDays(now, 3)); } else x.state = what === 'done' ? 'done' : 'dropped'; });
    this.core.audit.add({ actor: 'owner', action: { push: 'Open loop pushed', done: 'Open loop done', drop: 'Open loop dropped' }[what], target: l.text }); this.emit(); return { note: { push: `I will ask again in ${QUIET_DAYS} days.`, done: 'Done.', drop: 'Dropped. I will not bring it up again.' }[what] };
  }
  stale() { const now = this.now(), today = localDate(now); return this.loops().filter(l => l.state === 'open' && (l.due ? l.due <= today : now - Date.parse(l.last) >= QUIET_DAYS * DAY)); }
  // Each loop is raised once. Pushing it starts it again.
  raise() { let n = 0; for (const l of this.stale()) { if (l.raised) continue; this.store.update('mind-loops', [], rows => { rows.find(x => x.id === l.id).raised = this.now().toISOString(); }); n += this.core.mind.offer({ key: `loop-${l.id}-${l.last}`, topic: 'l:' + l.id, kind: 'loop', title: `Still open: ${l.text}`, body: l.due ? `You said ${nice(l.due)}. Push it or drop it?` : `Nothing happened for ${QUIET_DAYS} days. Push it or drop it?`, act: 'now', floor: 'next_brief', actions: ['push', 'done', 'drop'], ref: { loop: l.id }, open: 'mind', source: 'Open loops', why: l.from === 'sent' ? 'You promised it in an email you sent' : 'You told Golem about it' }); } return n; }
  // Promises in mail the owner sent from his own accounts. Golem's own mailbox does not count.
  promises() {
    const { mail } = this.core, from = this.store.get('mind-sent', ''), first = !from; let newest = from, n = 0;
    for (const a of mail?.boxes().filter(x => x.kind !== 'agentmail') || []) for (const m of mail.saved(a.id).rows) { if (!m.labels.includes('SENT') || m.date <= from) continue; if (m.date > newest) newest = m.date; if (first || !m.from.toLowerCase().includes(String(a.email).toLowerCase())) continue; const p = R.promise(m.snippet); if (p) { this.addLoop({ text: `${p} (to ${nameOf(m.to)})`, due: R.dayIn(p, new Date(m.date)), from: 'sent', ref: 'sent-' + m.id }); n++; } }
    if (newest !== from || first) this.store.set('mind-sent', newest || this.now().toISOString()); return n;
  }

  // ---- watches ----
  watches() { return this.store.get('mind-watches', []); }
  watch({ kind, words = '', from = '', url = '', every, days = 14, about = '' }) {
    if (!KINDS[kind]) throw new Error('Golem cannot watch that.'); if (kind === 'page' ? !url : !words && !(kind === 'mail' && from)) throw new Error(kind === 'page' ? 'Give the page\'s address.' : 'Say which words to look for.'); if (this.watches().filter(w => w.state === 'active').length >= MAX_WATCHES) throw new Error(`Golem watches at most ${MAX_WATCHES} things at once. Stop one first.`);
    const now = this.now(), row = { id: newId('w'), kind, words: clip(words, 120), from: clip(from, 120), url, about: clip(about || { mail: `email ${from ? 'from ' + from : ''}${words ? ` about ${words}` : ''}`, grade: `a grade for ${words}`, event: `a change to ${words}`, page: `${words ? `"${words}" on` : 'a change on'} ${url}` }[kind].replace(/\s+/g, ' '), 200), every: Math.max(kind === 'page' ? 60 : 15, every || (kind === 'page' ? 180 : 15)), created: now.toISOString(), expires: addDays(now, Math.min(60, Math.max(1, days))).toISOString(), last: '', note: '', state: 'active', base: null };
    if (kind === 'event') row.base = this.eventMark(row.words); this.store.update('mind-watches', [], rows => { rows.unshift(row); rows.splice(100); }); this.emit(); return row;
  }
  patch(id, p) { this.store.update('mind-watches', [], rows => { const w = rows.find(x => x.id === id); if (w) Object.assign(w, p); }); this.emit(); }
  cancel(id) { if (!this.watches().some(w => w.id === id)) throw new Error('That watch is gone.'); this.patch(id, { state: 'cancelled' }); }
  forget(id) { this.store.update('mind-watches', [], rows => { const i = rows.findIndex(w => w.id === id); if (i >= 0) rows.splice(i, 1); }); this.emit(); }
  eventMark(words) { const today = localDate(this.now()); return (this.core.calendar?.saved().events || []).filter(e => e.day >= today && has(e.title, words)).slice(0, 10).map(e => `${e.title}|${e.start}|${e.place}`); }
  // Gives what was found, or nothing. Throws when it could not look.
  async look(w, signal) {
    const since = w.created;
    if (w.kind === 'mail') { const m = this.core.mail.list({ limit: 400 }).find(x => x.date > since && (!w.from || has(x.from, w.from)) && (!w.words || has(`${x.subject} ${x.snippet}`, w.words))); return m && { text: `${nameOf(m.from)}: ${m.subject}`, open: `email/open/${m.account}/${m.threadId}` }; }
    if (w.kind === 'grade') { const g = this.core.school.grades().recent.find(x => x.at > since && has(`${x.title} ${x.course}`, w.words)); return g && { text: `${g.title}${g.score !== null && g.points ? `: ${g.score} out of ${g.points}` : g.grade ? ': ' + g.grade : ''}`, open: 'grades' }; }
    if (w.kind === 'event') { const now = this.eventMark(w.words), today = this.now().toISOString(), old = (w.base || []).filter(x => x.split('|').at(-2) > today), lost = old.find(x => !now.includes(x)), extra = now.find(x => !(w.base || []).includes(x)); if (!lost && !extra) return null; const [title, start, place] = (extra || lost).split('|'), d = /T/.test(start) ? new Date(start) : null; return { text: extra ? `${title}: ${d ? nice(localDate(d), d.toTimeString().slice(0, 5)) : nice(start)}${place ? ', ' + place : ''}` : `${title} is gone from the calendar`, open: 'planner' }; }
    if (this.core.permissions.settings().levels.web < 1) throw new Error('Reading web pages is switched off in Permissions.'); const { read } = require('../research/read.cjs'), p = await read(await this.core.web.page(w.url, { signal })), text = String(p.text || '');
    if (w.words) return has(text, w.words) ? { text: `"${w.words}" is on ${p.title || w.url} now`, open: 'mind' } : null; const { sha256 } = require('../core/util.cjs'), mark = sha256(text.replace(/\s+/g, ' ')); if (!w.base) { this.patch(w.id, { base: mark }); return null; } return w.base === mark ? null : { text: `${p.title || w.url} changed`, open: 'mind' };
  }
  async tick(signal) {
    if (this.busy || this.core.permissions.settings().paused) return; this.busy = true;
    try {
      for (const w of this.watches().filter(x => x.state === 'active')) {
        const now = +this.now(), say = (key, title, body, more) => this.core.mind.offer({ key: `watch-${w.id}-${key}`, kind: 'watch', title: clip(title, 160), body, act: 'now', source: 'Watches', why: 'You asked Golem to watch this', open: 'mind', ...more });
        if (now >= Date.parse(w.expires)) { this.patch(w.id, { state: 'expired' }); say('end', `Stopped watching for ${w.about}`, 'It did not happen in time. Ask again if you still want it.', { floor: 'next_brief' }); continue; }
        if (w.last && now - Date.parse(w.last) < w.every * 6e4 - 5000) continue; let hit = null, note = ''; try { hit = await this.look(w, signal); } catch (e) { note = clip(e.message, 160); } const live = this.watches().find(x => x.id === w.id); if (live?.state !== 'active') continue; // stopped while Golem was looking
        this.patch(w.id, { last: this.now().toISOString(), note, ...(hit ? { state: 'met', found: clip(hit.text, 200) } : {}) }); if (hit) say('met', hit.text, `You asked me to watch for ${w.about}. I have stopped watching now.`, { asked: true, open: hit.open });
      }
    } finally { this.busy = false; }
  }
}
module.exports = { Follow, WATCH_KINDS: KINDS };
