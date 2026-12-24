'use strict';
// One place for everything that wants the owner's attention: kept in a list, shown as a Windows notification, and
// silenced by quiet hours unless it is marked important.
const { newId, nowIso, localTime, clip } = require('./util.cjs');
class Notices {
  constructor({ store, prefs, show = () => {}, now = () => new Date() }) { this.store = store; this.prefs = prefs; this.show = show; this.now = now; this.listeners = new Set(); }
  quiet() { const p = this.prefs(), t = localTime(this.now()); if (!p.quietFrom || !p.quietTo || p.quietFrom === p.quietTo) return false; return p.quietFrom < p.quietTo ? t >= p.quietFrom && t < p.quietTo : t >= p.quietFrom || t < p.quietTo; }
  // key: the same key is never shown twice. silent: only in the list. direct: he asked for it at this time, so quiet hours do not hold it back.
  add({ id, key, kind = 'info', title, body = '', open = '', actions = [], ref = null, important = false, why = '', source = '', proposal = null, mind = '', silent = false, direct = false, who = '' }) {
    if (who && this.lockers?.get(who).quiet) silent = true; // switched to silent in the locker of that agent: only in the list
    const list = this.store.get('notices', []); if (key && list.some(n => n.key === key)) return null;
    const row = { id: id || newId('n'), key: key || '', t: nowIso(), kind, title: clip(title, 160), body: clip(body, 400), open, actions, ref, important, why: clip(why, 300), source, proposal, ...(who ? { who } : {}), ...(mind ? { mind } : {}), read: false };
    this.store.update('notices', [], rows => { rows.unshift(row); rows.splice(300); });
    if (this.prefs().notifications !== false && !silent && (important || direct || !this.quiet())) this.show(row);
    for (const fn of this.listeners) fn(silent ? null : { ...row, direct });
    return row;
  }
  // One message about several things that are already in the list.
  announce(row) { if (this.prefs().notifications !== false) this.show(row); for (const fn of this.listeners) fn(row); }
  list() { return this.store.get('notices', []); }
  unread() { return this.list().filter(n => !n.read).length; }
  read(id) { this.store.update('notices', [], rows => { for (const n of rows) if (id === 'all' || n.id === id) { n.read = true; if (id !== 'all') n.actions = []; } }); for (const fn of this.listeners) fn(null); }
  // Puts it away and brings it back later, also after a restart.
  snooze(id, minutes) { this.store.update('notices', [], rows => { const n = rows.find(x => x.id === id); if (n) { n.read = true; n.until = new Date(+this.now() + minutes * 60e3).toISOString(); } }); for (const fn of this.listeners) fn(null); }
  tick() { const t = +this.now(), back = []; if (!this.list().some(n => n.until && Date.parse(n.until) <= t)) return; this.store.update('notices', [], rows => { for (const n of rows) if (n.until && Date.parse(n.until) <= t) { delete n.until; n.read = false; n.t = nowIso(); back.push({ ...n }); } rows.sort((a, b) => b.t.localeCompare(a.t)); }); for (const n of back) { if (this.prefs().notifications !== false && (n.important || !this.quiet())) this.show(n); for (const fn of this.listeners) fn(n); } }
  clear() { this.store.set('notices', []); for (const fn of this.listeners) fn(null); }
}
module.exports = { Notices };
