'use strict';
// A locker holds what the owner decided about one agent: on or off, how far it may go in each area, its tools, its AI and more.
// The permission code asks here before every step (see Permissions.decide), and a locker can only take away, never give.
// Only channels of the window reach change(), so no agent has a way to touch a locker.
const { newId, nowIso, clip } = require('../core/util.cjs');
const BOOK = 'lockers', FULL = 4, KEEP = 200;
const LEVELS = ['Nothing', 'Read only', 'Prepare drafts', 'Changes that can be undone', 'Everything Golem allows']; // the last one still asks for every risky step
const MEMORY_TOOLS = new Set(['search_memory', 'suggest_memory']);
const NEW = { off: false, levels: {}, no: [], ai: null, extra: '', quiet: false, memory: true };

class Lockers {
  constructor({ store, audit, permissions, team, chats, actions, boost, scopes }) { Object.assign(this, { store, audit, permissions, team, chats, actions, boost, scopes }); this.listeners = new Set(); this.starts = {}; this.cards = {}; }
  emit() { for (const fn of this.listeners) fn(); }
  book() { return this.store.get(BOOK, { set: {}, past: [] }); }
  who(id) { if (id === 'golem') return { id, name: 'Golem', icon: 'orb', role: 'The main chat of this app', builtIn: true, tools: null, instructions: '' }; return this.team.get(id); }
  // starts: what a new kind of agent begins with. An agent that was there before begins with everything it had.
  get(id) { return { ...NEW, ...this.starts[id], ...Object.fromEntries(Object.entries(this.cards[id]?.fields || {}).map(([k, f]) => [k, f.start])), ...this.book().set[id] }; }
  level(id, scope) { return this.get(id).levels[scope] ?? FULL; }
  // Something only this agent has in its locker: { start, say(value), before(value), check(value) }.
  field(id, key) { const f = Object.hasOwn(this.cards[id]?.fields || {}, key) && this.cards[id].fields[key]; if (!f) throw new Error('A locker does not have this.'); return f; }
  off(id) { return !!this.get(id).off; }
  // Asked by the permission code. A text means no.
  blocks(id, action) {
    const l = this.get(id), name = () => { try { return this.who(id).name; } catch { return 'This agent'; } };
    if (l.off) return `${name()} is switched off in its locker`;
    if (l.no.includes(action.id)) return `The locker of ${name()} does not allow this tool`;
    if (!l.memory && MEMORY_TOOLS.has(action.id)) return `The locker of ${name()} keeps your memory closed`;
    const most = l.levels[action.scope] ?? FULL; if (most === 0 || action.level > most) return `The locker of ${name()} allows "${LEVELS[most]}" for ${this.scopes[action.scope]?.label || action.scope}`;
    return '';
  }

  // ---- what the owner changes ----
  change(id, patch) {
    const a = this.who(id), old = this.get(id), put = {}; if (patch.off && id === 'golem') throw new Error('Golem itself cannot be switched off. Pause it instead.');
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) continue; if (this.locked(id)[k]) throw new Error(this.locked(id)[k]);
      if (k === 'levels') { const next = { ...old.levels }; for (const [scope, n] of Object.entries(v)) { if (!this.scopes[scope] || !Number.isInteger(n) || n < 0 || n > FULL) throw new Error('That level is not allowed here.'); next[scope] = n; } put.levels = next; }
      else if (k === 'no') put.no = [...new Set(v)].filter(x => this.actions.map.has(x)); else if (k === 'ai') put.ai = v?.provider ? this.boost.valid(v) : null; else if (k === 'extra') put.extra = clip(v.trim(), 4000); else if (Object.hasOwn(NEW, k)) put[k] = !!v; else { const f = this.field(id, k); if (typeof v !== typeof f.start) throw new Error('That does not fit here.'); f.check?.(v); put[k] = v; }
    }
    return this.put(id, a.name, old, put);
  }
  put(id, name, old, put, undone = '', by = 'owner') {
    const before = {}, after = {}; for (const [k, v] of Object.entries(put)) if (JSON.stringify(old[k]) !== JSON.stringify(v)) { before[k] = old[k]; after[k] = v; } if (!Object.keys(after).length) return null;
    const row = { id: newId('lk'), t: nowIso(), who: id, name, before, after, what: this.say(before, after, id) }; this.store.update(BOOK, { set: {}, past: [] }, b => { b.set[id] = { ...b.set[id], ...after }; if (undone) b.past.find(x => x.id === undone).undone = true; b.past.unshift(row); b.past.splice(KEEP); });
    this.audit.add({ actor: by, action: undone ? 'Locker change undone' : 'Locker changed', target: name, detail: row.what }); if (after.off) for (const c of this.chats.live.keys()) if (this.answering(c) === id) this.chats.stop(c); this.emit(); return row;
  }
  answering(chatId) { let c; try { c = this.chats.get(chatId); } catch { return ''; } return [...c.messages].reverse().find(m => m.role === 'user')?.to || c.agent || 'golem'; }
  say(before, after, id) {
    const out = []; for (const [k, v] of Object.entries(after)) {
      if (k === 'off') out.push(v ? 'Switched off' : 'Switched on'); if (k === 'quiet') out.push(v ? 'Its notifications are silent' : 'Its notifications show'); if (k === 'memory') out.push(v ? 'May read your memory' : 'May not read your memory'); if (k === 'ai') out.push('AI: ' + (v ? this.boost.label(v) : 'as before lockers')); if (k === 'extra') out.push(v ? 'Your extra instructions changed' : 'Your extra instructions removed');
      if (k === 'levels') for (const [s, n] of Object.entries(v)) if ((before.levels[s] ?? FULL) !== n) out.push(`${this.scopes[s].label}: ${LEVELS[n]}`);
      if (k === 'no') { const t = x => this.actions.map.get(x)?.title || x, off = v.filter(x => !before.no.includes(x)), on = before.no.filter(x => !v.includes(x)); if (off.length) out.push('Not allowed: ' + off.map(t).join(', ')); if (on.length) out.push('Allowed again: ' + on.map(t).join(', ')); }
      if (k === 'text') out.push('Its instructions changed'); const f = this.cards[id]?.fields?.[k]; if (f) out.push(f.say(v));
    } return out.join('. ');
  }
  // The instructions of the owner's own agents live with the agent, and their changes are kept here with the others.
  instruct(id, text) { const a = this.team.own().find(x => x.id === id); if (!a) throw new Error('The core instructions of a built-in agent are part of Golem and cannot be changed. Add your own below them.'); const was = a.instructions; this.team.saveAgent({ ...a, instructions: text }); return this.put(id, a.name, { text: was }, { text }); }
  undo(rowId) {
    const row = this.book().past.find(x => x.id === rowId); if (!row || row.undone) throw new Error('That change can no longer be undone.'); const a = this.who(row.who), now = 'text' in row.after ? { text: a.instructions } : this.get(row.who);
    for (const [k, v] of Object.entries(row.before)) if (this.cards[row.who]?.fields?.[k]) this.cards[row.who].fields[k].check?.(v);
    for (const [k, v] of Object.entries(row.after)) if (JSON.stringify(now[k]) !== JSON.stringify(v)) throw new Error('This was changed again afterwards. Undo the newer change first.');
    if ('text' in row.after) this.team.saveAgent({ ...this.team.own().find(x => x.id === row.who), instructions: row.before.text }); return this.put(row.who, a.name, now, row.before, rowId);
  }
  forget(id) { this.store.update(BOOK, { set: {}, past: [] }, b => { delete b.set[id]; b.past = b.past.filter(x => x.who !== id); }); }

  // ---- what the window shows ----
  // What cannot be changed here, and why.
  locked(id) { return { ...(id === 'golem' ? { off: 'Golem itself cannot be switched off. Pause it instead.' } : {}), ...(id === 'hermes' ? { ai: 'Hermes thinks with its own AI, set in Hermes itself.', extra: 'Hermes has its own instructions, set in Hermes itself.', memory: 'Hermes has its own memory. Golem never hands it yours.' } : {}), ...this.cards[id]?.locked }; }
  tools(id) {
    const a = this.who(id), l = this.get(id), rule = a.tools, may = this.team.allows({ agent: id === 'golem' ? '' : id }, id === 'golem' ? '' : id);
    return this.actions.list().filter(x => x.use.includes('chat') || x.use.includes('plugin')).filter(x => !rule || may(x.id) || x.id === 'give_tasks').map(x => ({ id: x.id, title: x.title, scope: x.scope, level: x.level, on: !l.no.includes(x.id) }));
  }
  now(id) { const p = this.team.projects().filter(x => x.active), t = p.flatMap(x => x.tasks.map(t => ({ ...t, project: x.title }))).find(t => t.agent === id && ['working', 'waiting'].includes(t.status)); if (t) return `${t.status === 'waiting' ? 'Waiting for a yes' : 'Working'}: ${t.title}, in "${t.project}"`; const led = this.team.leads(id) ? p.filter(x => x.leader === id) : []; if (led.length) return 'Running: ' + led.map(x => x.title).join(', '); if ([...this.chats.live.keys()].some(c => this.answering(c) === id)) return 'Answering in a chat'; return this.cards[id]?.now?.() || 'Nothing right now'; }
  show(id) {
    const a = this.who(id), l = this.get(id), card = this.cards[id] || {}, script = a.runs === 'scripts', main = this.permissions.settings().levels, last = this.store.get('audit', []).filter(x => x.who === id).slice(0, 25), asked = this.permissions.saved().filter(x => (x.who || (x.actor === 'chat' ? 'golem' : '')) === id).slice(0, 15).map(({ id: i, at, title, summary, status, by }) => ({ id: i, at, title, summary, status, by: by || '' }));
    return { id, name: a.name, icon: a.icon, role: a.role, builtIn: !!a.builtIn, outside: !!a.outside, runs: a.outside ? 'its own app' : script ? 'scripts' : 'AI', now: l.off ? 'Switched off' : this.now(id), off: !!l.off, locked: this.locked(id), names: LEVELS,
      areas: script || a.outside && id !== 'hermes' ? [] : Object.entries(this.scopes).map(([s, x]) => ({ id: s, label: x.label, level: l.levels[s] ?? FULL, main: main[s], most: x.max })), tools: script || a.outside ? [] : this.tools(id),
      ai: l.ai, aiLabel: l.ai ? this.boost.label(l.ai) : '', instructions: a.instructions || '', extra: l.extra, quiet: l.quiet, memory: l.memory, memoryText: card.memory || (a.outside ? 'Its own memory, which Golem does not see.' : 'Reads what Golem remembers about you. It can suggest something new, and you decide. It also reads its own lessons from the Classroom.'),
      last: last.map(({ t, action, target, outcome }) => ({ t, action, target, outcome })), asked, past: this.book().past.filter(x => x.who === id).slice(0, 20).map(({ id: i, t, what, undone }) => ({ id: i, t, what, undone: !!undone })), ...(card.more ? card.more() : {}) };
  }
  list() { return ['golem', ...this.team.list().map(a => a.id)].map(id => { const a = this.who(id); return { id, name: a.name, icon: a.icon, role: a.role, dept: a.staff ? 'staff' : a.dept || '', off: this.off(id), runs: a.outside ? 'its own app' : a.runs === 'scripts' ? 'scripts' : 'AI', now: this.off(id) ? 'Switched off' : this.now(id) }; }); }
}
module.exports = { Lockers, LEVELS, FULL };
