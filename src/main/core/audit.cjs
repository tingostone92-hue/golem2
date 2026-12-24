'use strict';
// The activity log the owner can read: what ran, on whose behalf, and how it ended.
const { newId, nowIso, clip } = require('./util.cjs');
const { redact } = require('./redact.cjs');
class Audit {
  constructor(store, { max = 4000 } = {}) { this.store = store; this.max = max; this.listeners = new Set(); }
  add({ actor = 'golem', action, target = '', level = 0, outcome = 'done', detail = '', why = '', who = '', undo = '' }) {
    const row = { id: newId('a'), t: nowIso(), actor, action: clip(redact(action), 160), target: clip(redact(target), 200), level, outcome, detail: clip(redact(detail), 600), why: clip(redact(why), 300), ...(who ? { who } : {}), ...(undo ? { undo } : {}) };
    this.store.update('audit', [], rows => { rows.unshift(row); if (rows.length > this.max) rows.length = this.max; });
    for (const fn of this.listeners) fn(row);
    return row;
  }
  list({ limit = 200, actor, query } = {}) {
    const q = (query || '').toLowerCase();
    return this.store.get('audit', []).filter(r => (!actor || r.actor === actor) && (!q || `${r.action} ${r.target} ${r.detail}`.toLowerCase().includes(q))).slice(0, limit);
  }
}
module.exports = { Audit };
