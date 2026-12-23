'use strict';
// What Golem remembers. Personal facts and working rules are separate kinds. Anything Golem noticed by itself waits in
// the review inbox until the owner accepts it. Web pages, emails and documents can never write here directly.
const { newId, nowIso, localDate, clip } = require('../core/util.cjs');
const { Index, similarity } = require('./search.cjs');
const KINDS = ['personal', 'system'];
const labelOf = t => { const i = t.indexOf(':'); return i > 0 && i < 60 ? t.slice(0, i).trim().toLowerCase() : ''; };
// Labels that hold one value at a time, so a second one is a conflict and not just another fact.
const SINGLE = /^(main sport|birthday|name|height|weight|graduation year|class year|school|grade|gpa|position|jersey number|gym|hometown|home|intended major|writing style|assistant voice|call me)$/;

class Memory {
  constructor(store, audit) { this.store = store; this.audit = audit; this.index = null; store.on('change', n => { if (n === 'memory') this.index = null; }); }
  all() { return this.store.get('memory', []); }
  list({ status = 'active', kind } = {}) { return this.all().filter(m => (status === 'any' || m.status === status) && (!kind || m.kind === kind)); }
  text(kind) { return this.list({ kind }).map(m => m.text).join('\n'); }
  make(text, kind, source, confirmed, extra = {}) {
    const clean = clip(String(text).replace(/\s+/g, ' ').trim(), 500);
    if (!clean) throw new Error('Write something to remember first.');
    if (!KINDS.includes(kind)) throw new Error('Unknown kind of memory.');
    return { id: newId('m'), kind, text: clean, status: confirmed ? 'active' : 'pending', confirmed, importance: 1, expires: '', source: { type: 'owner', ref: '', ...source }, created: nowIso(), updated: nowIso(), versions: [], ...extra };
  }
  add(text, { kind = 'personal', source = {}, importance, expires } = {}) {
    const row = this.make(text, kind, source, true, { ...(importance ? { importance } : {}), ...(expires ? { expires } : {}) });
    const same = this.list({ kind }).find(m => m.text.toLowerCase() === row.text.toLowerCase()); if (same) return same;
    this.store.update('memory', [], rows => { rows.push(row); });
    this.audit.add({ actor: 'owner', action: 'Memory added', target: kind }); return row;
  }
  suggest(text, source = {}) {
    if (this.store.get('prefs', {}).memorySuggestions === false) return null;
    const row = this.make(text, 'personal', { type: 'chat', ...source }, false);
    if (this.all().some(m => m.kind === 'personal' && ['active', 'pending', 'rejected'].includes(m.status) && m.text.toLowerCase() === row.text.toLowerCase())) return null;
    this.store.update('memory', [], rows => { rows.push(row); const p = rows.filter(m => m.status === 'pending'); if (p.length > 100) { const drop = new Set(p.slice(0, p.length - 100).map(m => m.id)); return rows.filter(m => !drop.has(m.id)); } });
    return row;
  }
  change(id, fn, action) {
    let out = null;
    this.store.update('memory', [], rows => { const m = rows.find(x => x.id === id); if (!m) throw new Error('That memory no longer exists.'); fn(m); m.updated = nowIso(); out = { ...m }; });
    this.audit.add({ actor: 'owner', action, target: out.kind }); return out;
  }
  edit(id, patch) {
    return this.change(id, m => {
      if (patch.text !== undefined) { const t = clip(patch.text.replace(/\s+/g, ' ').trim(), 500); if (!t) throw new Error('A memory cannot be empty.'); if (t !== m.text) { m.versions.unshift({ text: m.text, at: m.updated }); m.versions.splice(20); m.text = t; m.confirmed = true; } }
      for (const k of ['kind', 'importance', 'expires']) if (patch[k] !== undefined) m[k] = patch[k];
    }, 'Memory edited');
  }
  accept(id, text) { return this.change(id, m => { if (text) m.text = clip(text, 500); m.status = 'active'; m.confirmed = true; }, 'Memory accepted'); }
  reject(id) { return this.change(id, m => { m.status = 'rejected'; }, 'Memory suggestion dismissed'); }
  archive(id) { return this.change(id, m => { m.status = 'archived'; }, 'Memory archived'); }
  remove(id) { return this.change(id, m => { m.status = 'deleted'; m.deletedAt = nowIso(); }, 'Memory deleted'); }
  restore(id) { return this.change(id, m => { m.status = 'active'; delete m.deletedAt; }, 'Memory restored'); }
  revert(id, at) { return this.change(id, m => { const v = m.versions.find(x => x.at === at); if (!v) throw new Error('That version is gone.'); m.versions.unshift({ text: m.text, at: m.updated }); m.text = v.text; }, 'Memory put back to an earlier version'); }
  purge() { // deleted items can be undone for 30 days
    const limit = Date.now() - 30 * 864e5;
    if (this.all().some(m => m.status === 'deleted' && Date.parse(m.deletedAt) < limit)) this.store.update('memory', [], rows => rows.filter(m => !(m.status === 'deleted' && Date.parse(m.deletedAt) < limit)));
  }
  // The memory tree and the 2.2 screens edit plain lines. Match lines to items so history and sources survive.
  saveLines(kind, text) {
    const lines = [...new Set(String(text || '').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean))].map(x => clip(x, 500));
    const now = this.list({ kind }); if (now.map(m => m.text).join('\n') === lines.join('\n')) return;
    this.store.update('memory', [], rows => {
      const active = rows.filter(m => m.kind === kind && m.status === 'active'), byText = new Map(active.map(m => [m.text, m]));
      const fresh = lines.filter(l => !byText.has(l)), gone = active.filter(m => !lines.includes(m.text));
      for (const line of fresh) {
        const twin = gone.find(m => labelOf(m.text) && labelOf(m.text) === labelOf(line)) || gone.find(m => similarity(m.text, line) > 0.4) || (fresh.length === 1 && gone.length === 1 ? gone[0] : null);
        if (twin) { gone.splice(gone.indexOf(twin), 1); twin.versions.unshift({ text: twin.text, at: twin.updated }); twin.text = line; twin.updated = nowIso(); }
        else rows.push(this.make(line, kind, {}, true));
      }
      for (const m of gone) { m.status = 'deleted'; m.deletedAt = nowIso(); }
    });
    this.audit.add({ actor: 'owner', action: 'Memory edited', target: kind });
  }
  usable() { const t = localDate(); return this.list().filter(m => m.kind === 'personal' && (!m.expires || m.expires >= t)); }
  recall(query, limit = 8) {
    if (!this.index) { this.index = new Index(); for (const m of this.usable()) this.index.add(m.id, { title: labelOf(m.text), text: m.text, data: m }); }
    return this.index.search(query, { limit: 40 }).map(r => ({ ...r.data, score: r.score * (1 + 0.15 * (r.data.importance - 1)) })).sort((a, b) => b.score - a.score).slice(0, limit);
  }
  // Duplicates, conflicts and old facts, shown to the owner. Nothing is changed automatically.
  review() {
    const items = this.list({ kind: 'personal' }), out = [], old = Date.now() - 365 * 864e5, today = localDate();
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j], l = labelOf(a.text);
      if (l && l === labelOf(b.text) && SINGLE.test(l)) out.push({ type: 'conflict', ids: [a.id, b.id], note: `Two different values for "${l}"` });
      else if (similarity(a.text, b.text) > 0.75) out.push({ type: 'duplicate', ids: [a.id, b.id], note: 'These say almost the same thing' });
    }
    for (const m of items) {
      if (m.expires && m.expires < today) out.push({ type: 'expired', ids: [m.id], note: 'Expired on ' + m.expires });
      else if (Date.parse(m.updated) < old) out.push({ type: 'stale', ids: [m.id], note: 'Not updated for over a year' });
    }
    return out;
  }
}

// Facts the owner states about themself in chat. These become suggestions, never saved facts.
function noticeFacts(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > 350 || /^(what|when|where|why|who|how|can|could|would|should|is|are|do|does|did|will)\b/i.test(raw)) return [];
  const notes = [], cap = t => t.trim().replace(/^\w/, c => c.toUpperCase());
  const a = raw.match(/\b([a-z][a-z -]{1,35}?)\s+is\s+my\s+(?:main|primary|favou?rite)\s+sport\b/i), b = raw.match(/\bmy\s+(?:main|primary|favou?rite)\s+sport\s+is\s+([a-z][a-z -]{1,35}?)(?:[.!?,]|$)/i);
  if (a || b) notes.push('Main sport: ' + (a || b)[1].trim());
  const labeled = !b && raw.match(/\bmy\s+([a-z][a-z ' -]{1,34}?)\s+is\s+(?!not\b|the\b|so\b|too\b|really\b|broken\b|dead\b)([^.!?]{2,120})/i);
  if (labeled) notes.push(cap(labeled[1]) + ': ' + labeled[2].trim());
  if (!notes.length) {
    const self = raw.match(/\b(?:i play|i attend|i go to|i live in|call me|i prefer|i love|i hate|i don't like|i'm allergic to|i am allergic to)\s+[^.!?]{2,150}/i);
    if (self) notes.push(cap(self[0]));
    else if (/^(please\s+)?(remember|keep in mind)\b/i.test(raw)) notes.push(cap(raw.replace(/^(please\s+)?(remember|keep in mind)\s+(that\s+)?/i, '')));
  }
  return [...new Set(notes)].map(n => clip(n, 300)).filter(n => n.length > 3);
}
module.exports = { Memory, noticeFacts, labelOf };
