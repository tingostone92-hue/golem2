'use strict';
// The lists behind the Golem 2 screens (planner, school, training, food...). One copy, owned by the main process.
// The screens save changed lists; chat and automations change single items and can be undone.
const { newId, nowIso } = require('./util.cjs');
const KEEP_UNDO = 60;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

class Records {
  constructor({ store, audit }) { this.store = store; this.audit = audit; this.listeners = new Set(); }
  all() { return this.store.get('app', {}); }
  list(key) { const v = this.all()[key]; return Array.isArray(v) ? v : []; }
  settings() { return this.all().settings || {}; }
  // From the screens. Only known-shape keys; the whole list replaces the old one.
  save(part) {
    const app = this.all();
    for (const [k, v] of Object.entries(part)) if (/^[a-zA-Z]{2,30}$/.test(k) && k !== 'chats') app[k] = v;
    this.store.set('app', app);
  }
  emit() { for (const fn of this.listeners) fn(); }
  // Changes items inside one list and remembers how to put them back. fn gets the list and edits it in place.
  change(key, label, fn) {
    const app = this.all(), list = Array.isArray(app[key]) ? app[key] : [], before = new Map(list.map(x => [x.id, structuredClone(x)]));
    const result = fn(list); app[key] = list;
    const diff = [];
    for (const item of list) { if (!item.id) item.id = newId(); const old = before.get(item.id); if (!old) diff.push({ id: item.id, before: null, after: structuredClone(item) }); else if (!same(old, item)) diff.push({ id: item.id, before: old, after: structuredClone(item) }); before.delete(item.id); }
    for (const [id, old] of before) diff.push({ id, before: old, after: null });
    if (!diff.length) return { result, undo: '' };
    this.store.set('app', app);
    const undo = newId('u');
    this.store.update('undo', [], rows => { rows.unshift({ id: undo, at: nowIso(), key, label, diff }); rows.splice(KEEP_UNDO); });
    this.emit();
    return { result, undo };
  }
  undoable() { return this.store.get('undo', []).map(({ id, at, label }) => ({ id, at, label })); }
  // Puts items back only if nobody changed them since.
  undo(id) {
    const step = this.store.get('undo', []).find(u => u.id === id);
    if (!step) throw new Error('That change can no longer be undone.');
    const app = this.all(), list = Array.isArray(app[step.key]) ? app[step.key] : [];
    for (const d of step.diff) { const now = list.find(x => x.id === d.id) || null; if (!same(now, d.after)) throw new Error('This item was changed again afterwards, so undo would lose the newer change.'); }
    for (const d of step.diff) { const i = list.findIndex(x => x.id === d.id); if (!d.before) list.splice(i, 1); else if (i < 0) list.push(d.before); else list[i] = d.before; }
    app[step.key] = list; this.store.set('app', app);
    this.store.update('undo', [], rows => rows.filter(u => u.id !== id));
    this.audit.add({ actor: 'owner', action: 'Undid a change', target: step.label });
    this.emit();
  }
}
module.exports = { Records };
