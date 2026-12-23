'use strict';
// Everything Golem checks without being asked. Each check can be seen, timed, paused and switched off, and every look
// is written in the feed: what, when, under which permission, and what came of it.
const { nowIso, localDate, addDays, clip } = require('../core/util.cjs'), { SCOPES, LEVELS } = require('../core/permissions.cjs');
const RETRY = [5, 15, 60], LATE = 3 * 60;
class Proactive {
  constructor({ store, permissions, audit, notices, now = () => new Date() }) { Object.assign(this, { store, permissions, audit, notices, now }); this.map = new Map(); this.busy = new Map(); this.listeners = new Set(); this.paused = false; }
  // spec: { id, title, about, scope, data, every (minutes) or at ['HH:MM'], days, on, ready() => '' or why not, run({ slot, late, signal }) => { found, note } }
  add(spec) { if (this.map.has(spec.id)) throw new Error('Duplicate check ' + spec.id); if (!SCOPES[spec.scope]) throw new Error('Unknown area ' + spec.scope); this.map.set(spec.id, spec); return this; }
  config(id) { const c = this.map.get(id), s = this.store.get('checks', {})[id] || {}; return { on: s.on ?? c.on !== false, at: c.at ? s.at || (typeof c.at === 'function' ? c.at() : c.at) : undefined, every: c.every ? s.every || c.every : undefined, days: s.days || c.days || [0, 1, 2, 3, 4, 5, 6], since: s.since || '' }; }
  set(id, patch) { if (!this.map.has(id)) throw new Error('There is no such check.'); this.store.update('checks', {}, all => { all[id] = { ...all[id], ...patch, since: nowIso() }; }); this.audit.add({ actor: 'owner', action: 'Background check changed', target: this.map.get(id).title, detail: patch.on === false ? 'Off' : patch.on ? 'On' : 'New times' }); this.emit(); }
  emit() { for (const fn of this.listeners) fn(); }
  state(id) { return { last: '', slot: '', fails: 0, again: '', note: '', ok: true, ...this.store.get('checks-state', {})[id] }; }
  mark(id, p) { this.store.update('checks-state', {}, all => { all[id] = { ...this.state(id), ...p }; }); }
  // The latest time today or yesterday that this should have run.
  slot(cfg, dir = -1) { const now = this.now(); let best = null; for (let i = 0; i < 9; i++) for (const t of cfg.at) { const d = addDays(now, dir * i), [h, m] = t.split(':').map(Number); d.setHours(h, m, 0, 0); if (!cfg.days.includes(d.getDay())) continue; if (dir < 0 ? d <= now && (!best || d > best) : d > now && (!best || d < best)) best = d; } return best; }
  next(id) { const cfg = this.config(id), st = this.state(id); if (!cfg.on) return ''; if (cfg.at) return this.slot(cfg, 1)?.toISOString() || ''; return new Date(Math.max(+this.now(), (Date.parse(st.last) || 0) + cfg.every * 60e3)).toISOString(); }
  list() { const lv = this.permissions.settings(); return [...this.map.values()].map(c => { const cfg = this.config(c.id), st = this.state(c.id); return { id: c.id, title: c.title, about: c.about, scope: c.scope, area: SCOPES[c.scope].label, data: c.data || '', kind: c.at ? 'at' : 'every', ...cfg, last: st.last, note: st.note, ok: st.ok, next: this.next(c.id), running: this.busy.has(c.id), blocked: lv.paused ? 'Golem is paused' : lv.levels[c.scope] < 1 ? `${SCOPES[c.scope].label} is set to suggest only` : c.ready?.() || '' }; }); }
  feed() { return this.store.get('feed', []); }
  note(c, status, note, found = 0) { this.store.update('feed', [], rows => { const top = rows.find(r => r.check === c.id), same = top && !found && !top.found && top.status === status && top.note === note && Date.now() - Date.parse(top.first || top.t) < 864e5; if (same) { top.first ||= top.t; top.t = nowIso(); top.times = (top.times || 1) + 1; rows.splice(rows.indexOf(top), 1); rows.unshift(top); } else rows.unshift({ t: nowIso(), check: c.id, title: c.title, status, note: clip(note, 300), found, permission: `${SCOPES[c.scope].label}: ${LEVELS[this.permissions.settings().levels[c.scope]]}` }); rows.splice(500); }); this.emit(); }
  tick() {
    if (this.permissions.settings().paused) return Promise.resolve([]); const now = this.now(), jobs = [];
    for (const c of this.map.values()) {
      const cfg = this.config(c.id), st = this.state(c.id); if (!cfg.on || this.busy.has(c.id) || c.ready?.() || this.permissions.settings().levels[c.scope] < 1) continue; if (st.again) { if (Date.parse(st.again) <= +now) jobs.push(this.run(c.id, { slot: st.slot, retry: true })); continue; }
      if (cfg.every) { if (+now - (Date.parse(st.last) || 0) >= cfg.every * 60e3 - 5000) jobs.push(this.run(c.id)); continue; }
      const s = this.slot(cfg); if (!s) continue; const key = s.toISOString();
      // A time that Golem works out can differ from day to day: only today's counts, once.
      if (c.moves && !this.store.get('checks', {})[c.id]?.at && (localDate(s) !== localDate(now) || (st.slot && localDate(new Date(st.slot)) === localDate(now)))) continue; if (st.slot && st.slot >= key) continue; if (!st.slot && !st.last && (now - s) / 60e3 > 10) { this.mark(c.id, { slot: key }); continue; } // just installed: do not catch up
      if (cfg.since && key < cfg.since) { this.mark(c.id, { slot: key }); continue; } const late = (now - s) / 60e3; this.mark(c.id, { slot: key }); if (late > LATE) { this.note(c, 'missed', 'Golem was not running at ' + s.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })); continue; } jobs.push(this.run(c.id, { slot: key, late: late > 10 }));
    }
    return Promise.all(jobs);
  }
  async run(id, { slot = '', late = false, retry = false, byHand = false } = {}) {
    const c = this.map.get(id); if (!c) throw new Error('There is no such check.'); if (this.busy.has(id)) return null; const lv = this.permissions.settings(), no = lv.paused ? 'Golem is paused.' : lv.levels[c.scope] < 1 ? 'You turned this area off in Permissions.' : c.ready?.(); if (no) { if (byHand) throw new Error(no); return null; }
    const ctl = new AbortController(); this.busy.set(id, ctl); this.emit();
    try { const r = await c.run({ slot, late, byHand, signal: ctl.signal }) || {}; this.mark(id, { last: this.now().toISOString(), ok: true, fails: 0, again: '', note: clip(r.note || 'Nothing new', 200) }); this.note(c, 'done', r.note || 'Nothing new', r.found || 0); return r; }
    catch (e) {
      if (ctl.signal.aborted) { this.mark(id, { last: this.now().toISOString(), again: '' }); return null; } const st = this.state(id), fails = (retry ? st.fails : 0) + 1, wait = e.code === 'reconnect' ? 0 : RETRY[fails - 1], text = clip(e.message, 200); this.mark(id, { last: this.now().toISOString(), ok: false, fails, note: text, again: wait && !byHand ? new Date(+this.now() + wait * 60e3).toISOString() : '' }); this.note(c, 'failed', text + (wait && !byHand ? ` Trying again in ${wait} minutes.` : '')); if (byHand) throw e;
      if (!wait) this.notices.add({ key: `check-${id}-${localDate(this.now())}`, title: `${c.title} is not working`, body: text, open: e.code === 'reconnect' ? 'settings/accounts' : 'background', source: 'Background checks', why: 'It failed several times in a row' }); return null;
    } finally { this.busy.delete(id); this.emit(); }
  }
  stopAll() { for (const c of this.busy.values()) c.abort(new Error('Golem was paused')); }
}
module.exports = { Proactive };
