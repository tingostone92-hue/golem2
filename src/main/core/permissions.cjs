'use strict';
// Decides what Golem may do. The model proposes; this file decides.
// Level 0 suggest, 1 read, 2 draft, 3 reversible local change, 4 external or irreversible.
const { newId, nowIso, sha256, canonical } = require('./util.cjs');

const LEVELS = ['Suggest only', 'Read and remind', 'Prepare drafts', 'Reversible changes', 'Consequential, always asks'];
const SCOPES = {
  golem: { label: 'Golem\'s own lists', about: 'Tasks, reminders, training log, notes and recruiting records on this PC', max: 3 },
  web: { label: 'Public web', about: 'Searching and reading public pages', max: 2 },
  mail: { label: 'Email', about: 'Connected mailboxes. Sending always asks.', max: 2 },
  calendar: { label: 'Calendar', about: 'Connected Google Calendars. Changes always ask.', max: 2 },
  canvas: { label: 'Canvas', about: 'Assignments and announcements, read only', max: 1 },
  computer: { label: 'This computer', about: 'Seeing and controlling the screen during a session you start', max: 3 },
  plugins: { label: 'Plugins', about: 'Services you connect on the Plugins page. Each tool has its own switch there; changes always ask.', max: 1 },
  hermes: { label: 'Hermes', about: 'Sending prompts to your own Hermes Agent. What Hermes wants to do on its side still asks.', max: 3 },
  files: { label: 'Documents', about: 'Documents saved inside Golem', max: 3 }
};
// Everything starts at read-only or lower. The computer is off until the owner starts a session.
const DEFAULTS = { golem: 1, web: 1, mail: 1, calendar: 1, canvas: 1, computer: 0, plugins: 1, hermes: 1, files: 1 };
const APPROVAL_TTL = 15 * 60 * 1000;

class Permissions {
  constructor({ store, audit, now = Date.now }) {
    this.store = store; this.audit = audit; this.now = now;
    this.lockers = null; this.waiting = new Map(); this.listeners = new Set(); this.watchers = new Set(); // watchers hear about each question and each answer, one by one
  }
  settings() {
    const saved = this.store.get('permissions', {});
    const levels = {};
    for (const [scope, info] of Object.entries(SCOPES)) {
      const v = saved.levels?.[scope];
      levels[scope] = Number.isInteger(v) ? Math.min(Math.max(v, 0), info.max) : DEFAULTS[scope];
    }
    return { paused: !!saved.paused, levels };
  }
  describe() { const st = this.settings(); return { paused: st.paused, names: LEVELS, scopes: Object.entries(SCOPES).map(([id, x]) => ({ id, ...x, level: st.levels[id] })) }; }
  setLevel(scope, level) {
    if (!SCOPES[scope]) throw new Error('Unknown permission.');
    if (!Number.isInteger(level) || level < 0 || level > SCOPES[scope].max) throw new Error('That level is not allowed here.');
    const st = this.settings(); st.levels[scope] = level;
    this.store.set('permissions', st);
    this.audit.add({ actor: 'owner', action: 'Permission changed', target: SCOPES[scope].label, detail: LEVELS[level] });
  }
  setPaused(paused) {
    const st = this.settings(); st.paused = !!paused; this.store.set('permissions', st);
    this.audit.add({ actor: 'owner', action: paused ? 'Golem paused' : 'Golem resumed' });
  }
  // ctx: { actor: 'chat'|'automation'|'proactive'|'owner'|'computer', tainted, levels (a workflow's own lower limits) }
  decide(action, ctx = {}) {
    const st = this.settings();
    if (ctx.actor === 'owner') return { verdict: 'allow', reason: 'You did this yourself' };
    if (ctx.actor === 'phone' && action.scope === 'golem' && action.level <= 3) return { verdict: 'allow', reason: 'You did this on your phone' };
    if (action.only && !action.only.includes(ctx.who || (ctx.actor === 'chat' ? 'golem' : ''))) return { verdict: 'deny', reason: 'This tool belongs to another agent' };
    // What the owner set for this one agent comes on top of everything below, and only ever takes away.
    const agent = ctx.who || (ctx.actor === 'chat' ? 'golem' : ''), no = agent && this.lockers?.blocks(agent, action); if (no) return { verdict: 'deny', reason: no };
    if (st.paused) return { verdict: 'deny', reason: 'Golem is paused' };
    const cap = Math.min(st.levels[action.scope] ?? 0, ctx.levels?.[action.scope] ?? 4);
    if (action.level >= 4) return { verdict: 'ask', reason: 'This reaches outside Golem or cannot be undone' };
    // Inside a computer session the owner started, after they approved the plan on screen.
    if (ctx.grant === true && ctx.actor === 'computer' && action.scope === 'computer' && action.level <= 3) return { verdict: 'allow', reason: 'You approved this plan' };
    if (action.level === 0) return { verdict: 'allow', reason: 'Suggestion only' };
    // The owner gave this one workflow permission for this area when they set it up.
    if (ctx.granted === true && ctx.actor === 'automation' && action.scope !== 'computer' && action.level <= SCOPES[action.scope].max) return { verdict: 'allow', reason: 'You allowed this in the workflow' };
    if (cap === 0) return { verdict: ['chat', 'computer'].includes(ctx.actor) ? 'ask' : 'deny', reason: `${SCOPES[action.scope]?.label || action.scope} is set to suggest only` };
    // Reading outside text can carry hidden instructions, so any change after that needs a person.
    if (ctx.tainted && action.level >= 3) return { verdict: 'ask', reason: 'Golem read outside content in this task, so changes need your OK' };
    if (action.level <= cap) return { verdict: 'allow', reason: LEVELS[cap] };
    return { verdict: 'ask', reason: `${SCOPES[action.scope]?.label || action.scope} is set to "${LEVELS[cap]}"` };
  }
  hash(action, input) { return sha256(action.id + '\n' + canonical(input)); }
  emit() { const list = this.pending(); for (const fn of this.listeners) fn(list); }
  watch(what, row, detail) { for (const fn of this.watchers) try { fn(what, row, detail); } catch { /* writing it down must never change a decision */ } }
  saved() { return this.store.get('approvals', []); }
  pending() { const t = this.now(); return this.saved().filter(a => a.status === 'waiting' && a.expires > t); }
  request(action, input, { actor = 'chat', reason = '', summary = '', ref = null, who = '', ttl = APPROVAL_TTL, tainted = false } = {}) {
    const row = { id: newId('ok'), at: nowIso(), expires: this.now() + ttl, status: 'waiting', actionId: action.id, title: action.title, level: action.level, scope: action.scope, input, hash: this.hash(action, input), actor, reason, summary, ref, ...(who ? { who } : {}), ...(tainted ? { tainted } : {}) };
    this.store.update('approvals', [], rows => { rows.unshift(row); rows.splice(200); });
    this.audit.add({ actor, action: 'Asked for approval', target: action.title, level: action.level, outcome: 'waiting', detail: summary, why: reason, who });
    this.watch('asked', row); this.emit(); // first the ones who write it down, because Gid Bot may answer it right there
    return row;
  }
  // Resolves with the final status: approved, denied or expired.
  wait(id, signal) {
    return new Promise(resolve => {
      const row = this.saved().find(a => a.id === id);
      if (!row || row.status !== 'waiting') return resolve(row?.status || 'expired');
      const finish = status => { clearTimeout(timer); signal?.removeEventListener('abort', stop); this.waiting.delete(id); resolve(status); };
      const stop = () => { this.close(id, 'denied', 'Stopped'); finish('denied'); };
      const timer = setTimeout(() => { this.close(id, 'expired'); finish('expired'); }, Math.max(0, row.expires - this.now()));
      timer.unref?.();
      if (signal?.aborted) return stop();
      signal?.addEventListener('abort', stop, { once: true });
      this.waiting.set(id, finish);
    });
  }
  // by: who answered, when it was not the owner in Golem itself: 'email' (the owner, by email) or 'gidbot'.
  close(id, status, detail = '', by = '') {
    let row = null;
    this.store.update('approvals', [], rows => { const r = rows.find(a => a.id === id); if (r && r.status === 'waiting') { r.status = status; r.closed = nowIso(); if (by) { r.by = by; r.said = detail; } row = { ...r }; } });
    if (row) { this.audit.add({ actor: status === 'expired' ? 'golem' : by === 'gidbot' ? 'gidbot' : 'owner', action: `Approval ${status}`, target: row.title, level: row.level, outcome: status, detail: detail || row.summary, who: row.who }); this.emit(); this.watch('closed', row, detail); }
    return row;
  }
  answer(id, approved, { by = '', detail = '' } = {}) {
    const row = this.saved().find(a => a.id === id);
    if (!row || row.status !== 'waiting') throw new Error('That request is no longer waiting.');
    if (row.expires <= this.now()) { this.close(id, 'expired'); this.waiting.get(id)?.('expired'); throw new Error('That request expired. Ask Golem to try again.'); }
    const status = approved ? 'approved' : 'denied';
    const closed = this.close(id, status, detail, by);
    const waiter = this.waiting.get(id); waiter?.(status);
    return { ...closed, handled: !!waiter };
  }
  // An approval covers exactly one run of exactly the input that was shown.
  redeem(id, action, input) {
    let ok = false;
    this.store.update('approvals', [], rows => { const r = rows.find(a => a.id === id); if (r && r.status === 'approved' && r.hash === this.hash(action, input)) { r.status = 'used'; ok = true; } });
    if (!ok) throw new Error('The approval does not match this action.');
  }
}
module.exports = { Permissions, SCOPES, LEVELS };
