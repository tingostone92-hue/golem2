'use strict';
// What Golem tells the owner by email on its own, through Eshu. Only things to act on, never a copy of every notification.
// Each one waits a few minutes first. What was seen or answered in Golem by then is not emailed, and what is left goes out as one email.
const { nowIso, clip, localDate } = require('../core/util.cjs');
const BOOK = 'crew-news', MIN = 60e3, WAIT = 5 * MIN, ASK_WAIT = 3 * MIN, LATE = 6 * 60 * MIN, MOST = 8;
// Each kind has its own switch in Eshu's locker. kinds: the news of the background checks that belongs to it. who: the agent it is from.
const GROUPS = {
  work: { label: 'Work that is due, missing or not turned in', about: 'Also moved due dates and tests', on: true, who: 'assignment-bot', kinds: ['due', 'missing', 'due_change', 'test'] },
  asks: { label: 'Questions that need your yes', about: 'Only when you have not answered in Golem within 3 minutes. In projects Gid Bot asks right away', on: true },
  done: { label: 'Finished projects', about: 'One email when a project is done', on: true },
  grades: { label: 'New grades and new assignments', about: 'They are always in Golem', on: false, who: 'assignment-bot', kinds: ['grade', 'assignment'] },
  calendar: { label: 'Calendar changes and clashes', about: 'Games, practice and other events that moved', on: false, who: 'calendar-bot', kinds: ['game', 'practice', 'schedule', 'clash'] }
};
class News {
  constructor({ store, post, notices, permissions, wants, asleep = () => false, now = () => Date.now() }) { Object.assign(this, { store, post, notices, permissions, wants, asleep, now }); }
  book() { return { rows: [], ...this.store.get(BOOK, {}) }; }
  save(fn) { const b = this.book(), out = fn(b); this.store.set(BOOK, b); return out; }
  add(row) { if (this.post.ready('eshu')) this.save(b => { if (!b.rows.some(x => x.id === row.id)) b.rows = [...b.rows, { t: this.now(), ...row }].slice(-50); }); }
  // News that the background checks just told in Golem.
  told(list) { for (const n of list) { const [id, g] = Object.entries(GROUPS).find(([, x]) => x.kinds?.includes(n.kind)) || []; if (id && this.wants(id)) this.add({ id: n.id, group: id, who: n.who || g.who, title: n.title, body: clip(n.body, 400) }); } }
  asked(row) { if (this.wants('asks')) this.add({ id: row.id, group: 'asks', who: row.who || 'golem', title: row.title, body: clip(row.summary, 600), until: row.expires }); }
  // At most so many a day. True while there is room.
  count(what, most) { const day = localDate(new Date(this.now())); return this.save(b => { const c = b.counts?.day === day ? b.counts : { day }; if ((c[what] || 0) >= most) return false; b.counts = { ...c, [what]: (c[what] || 0) + 1 }; return true; }); }
  open(r) { return r.group === 'asks' ? this.permissions.pending().some(a => a.id === r.id) : this.notices.list().some(n => n.id === r.id && !n.read); }
  tick() {
    const { rows } = this.book(); if (!rows.length || this.permissions.settings().paused || this.asleep()) return 0; const t = this.now(), live = rows.filter(r => this.wants(r.group) && t - r.t < LATE && this.open(r)), old = r => t - r.t >= (r.group === 'asks' ? ASK_WAIT : WAIT);
    if (!live.some(old)) { if (live.length !== rows.length) this.save(b => { b.rows = b.rows.filter(r => live.some(l => l.id === r.id)); }); return 0; }
    // Something waited long enough, so everything that is open goes along in the same email.
    this.save(b => { b.rows = []; }); if (!this.count('news', MOST)) return 0; // enough for one day; the rest is in Golem
    const names = [...new Set(live.map(r => r.who))], say = r => [r.title, r.body, r.group === 'asks' ? `It needs your yes in Golem or in its phone app, before ${new Date(r.until).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}. An answer to this email does not count.` : ''].filter(Boolean).join('\n');
    const one = names.length === 1, text = one ? live.map(say).join('\n\n') : names.map(w => `From ${this.post.name(w)}:\n${live.filter(r => r.who === w).map(say).join('\n\n')}`).join('\n\n\n');
    return this.post.queue(one ? names[0] : names, { subject: live.length === 1 ? (live[0].group === 'asks' ? 'Needs your yes: ' : '') + live[0].title : `${live.length} things for you`, text, key: 'news-' + live.map(r => r.id).join('-').slice(0, 300) + '-' + nowIso() }) ? live.length : 0;
  }
}
module.exports = { News, GROUPS, MOST };
