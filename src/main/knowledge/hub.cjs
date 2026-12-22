'use strict';
// One search over everything the owner keeps in Golem, plus how items relate, duplicates and things that may be out of date.
const { Index, plain, similarity, snippet, tokens } = require('./search.cjs'), { clip } = require('../core/util.cjs');
const words = o => Object.entries(o).filter(([k, v]) => typeof v === 'string' && v && !/^(none|normal|todo|done)$/.test(v) && !/^\d{4}-\d\d-\d\d/.test(v) && !/^(id|url|key|tz|kind|created|updated|status|link|src)$/i.test(k)).map(([, v]) => v).join(' · ');
const LISTS = { plan: ['task', 'tab/planner'], assign: ['school', 'tab/school'], tourn: ['lacrosse', 'tab/lacrosse'], logs: ['training', 'tab/lacrosse'], colleges: ['recruiting', 'recruiting'], highs: ['highlight', 'tab/recruiting'], awards: ['highlight', 'tab/recruiting'], wbaTasks: ['project', 'tab/wba'], wbaIdeas: ['project', 'tab/wba'], recipes: ['food', 'tab/baking'], cars: ['cars', 'tab/cars'] };
class Hub {
  constructor({ store, memory, chats, library, records }) { Object.assign(this, { store, memory, chats, library, records }); this.sources = []; this.index = null; store.on('change', n => { if (/^(memory|chats|chat-|library|doc-|app|ext|hub|college|mail-)/.test(n)) this.index = null; }); }
  settings() { return { chats: true, useInChat: true, ...this.store.get('hub', {}) }; }
  addSource(fn) { this.sources.push(fn); this.index = null; }
  items() {
    const out = []; for (const m of this.memory.list()) out.push({ id: m.id, type: 'memory', title: clip(m.text, 90), text: m.text, date: m.updated, source: m.source?.type === 'chat' ? 'From a chat, accepted by you' : 'You', open: 'knowledge/memory', private: false });
    for (const d of this.library.list()) out.push({ id: d.id, type: d.type, title: d.title, text: this.store.get('doc-' + d.id, {}).text || '', date: d.updated, project: d.project, tags: d.tags, source: d.source.url || d.source.name || (d.source.kind === 'owner' ? 'You' : d.source.kind), url: d.source.url || '', open: 'knowledge/library/' + d.id, private: d.private, links: d.links, outside: d.type !== 'note', checked: d.source.checked || '' });
    if (this.settings().chats) for (const c of this.chats.list()) { const full = this.store.get('chat-' + c.id); if (full) out.push({ id: c.id, type: 'chat', title: c.title, text: full.messages.map(m => m.text).join('\n').slice(0, 60000), date: c.updated, source: 'Chat', open: 'chat/' + c.id, private: false }); }
    for (const [key, [type, open]] of Object.entries(LISTS)) for (const r of this.records.list(key)) if (r?.id && !r.sample) out.push({ id: key + '.' + r.id, type, title: clip(r.title || r.name || r.what || r.text || type, 120), text: words(r), date: String(r.date || r.due || '').slice(0, 10), project: r.project || '', source: 'Golem', open, private: false });
    for (const fn of this.sources) out.push(...fn()); return out;
  }
  build() { if (!this.index) { const ix = new Index(); for (const it of this.items()) ix.add(it.id, { title: it.title, text: it.text, data: it }); this.index = ix; } return this.index; }
  search(query, { types, from, to, project, source, hidePrivate, limit = 40, more = [] } = {}) {
    const ok = d => (!types?.length || types.includes(d.type)) && (!from || (d.date && d.date.slice(0, 10) >= from)) && (!to || (d.date && d.date.slice(0, 10) <= to)) && (!project || (d.project || '').toLowerCase() === project.toLowerCase()) && (!source || String(d.source).toLowerCase().includes(source.toLowerCase())) && (!hidePrivate || !d.private), ix = this.build();
    if (!query.trim()) return [...ix.docs.values()].map(d => d.data).filter(ok).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, limit).map(d => this.brief(d, ''));
    const hits = new Map(); for (const [q, w] of [[query, 1], ...more.map(m => [m, 0.45])]) for (const r of ix.search(q, { limit: limit * 2, filter: ok })) { const h = hits.get(r.id); if (h) h.score += r.score * w; else hits.set(r.id, { data: r.data, score: r.score * w }); }
    return [...hits.values()].sort((a, b) => b.score - a.score).slice(0, limit).map(h => this.brief(h.data, [query, ...more].join(' ')));
  }
  brief(d, q) { return { id: d.id, type: d.type, title: d.title, snippet: q ? snippet(plain(d.text, d.title), q) : clip(plain(d.text, d.title), 180), date: d.date, project: d.project || '', source: d.source, url: d.url || '', open: d.open, private: !!d.private }; }
  projects() { return [...new Set(this.items().map(i => i.project).filter(Boolean))].sort(); }
  // Links the owner made, same project, and strong overlap in unusual words.
  related(id, limit = 8) {
    const ix = this.build(), me = ix.docs.get(id); if (!me) return []; const out = new Map(), add = (k, score, why) => { if (k === id || !ix.docs.has(k)) return; const o = out.get(k); if (!o || o.score < score) out.set(k, { score, why }); };
    for (const l of me.data.links || []) add(l, 10, 'You linked these'); for (const [k, d] of ix.docs) if ((d.data.links || []).includes(id)) add(k, 10, 'You linked these'); if (me.data.project) for (const [k, d] of ix.docs) if (d.data.project === me.data.project) add(k, 3, 'Same project');
    const N = ix.docs.size, top = [...me.tf].map(([w, f]) => [w, Math.min(f, 6) * Math.log(1 + N / ix.df.get(w))]).filter(([w]) => ix.df.get(w) > 1 && ix.df.get(w) < Math.max(4, N * 0.3)).sort((a, b) => b[1] - a[1]).slice(0, 14), max = top.reduce((n, [, s]) => n + s, 0) || 1;
    for (const [k, d] of ix.docs) { if (k === id) continue; const shared = top.filter(([w]) => d.tf.has(w)), s = shared.reduce((n, [, v]) => n + v, 0) / max; if (shared.length >= 2 && s > 0.22) add(k, 1 + s, 'Both mention ' + shared.slice(0, 3).map(([w]) => w).join(', ')); }
    return [...out].sort((a, b) => b[1].score - a[1].score).slice(0, limit).map(([k, v]) => ({ ...this.brief(ix.docs.get(k).data, ''), why: v.why, strong: v.score >= 3 }));
  }
  graph(limit = 70) { const ix = this.build(), ids = [...ix.docs.values()].map(d => d.data).filter(d => !['training', 'task'].includes(d.type)).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, limit), keep = new Set(ids.map(d => d.id)), edges = new Map(); for (const d of ids) for (const r of this.related(d.id, 4)) if (keep.has(r.id)) edges.set([d.id, r.id].sort().join('|'), { a: d.id, b: r.id, why: r.why, strong: r.strong }); return { nodes: ids.map(d => ({ id: d.id, type: d.type, title: clip(d.title, 60), open: d.open })), edges: [...edges.values()] }; }
  review() {
    const out = [], docs = this.library.list(), sets = docs.map(d => [d, this.store.get('doc-' + d.id, {}).text?.slice(0, 8000) || '']);
    for (let i = 0; i < sets.length && i < 300; i++) for (let j = i + 1; j < sets.length && j < 300; j++) { const [a, ta] = sets[i], [b, tb] = sets[j]; if ((a.source.url && a.source.url === b.source.url) || (Math.min(ta.length, tb.length) > 40 && Math.min(ta.length, tb.length) / Math.max(ta.length, tb.length) > 0.5 && similarity(ta, tb) > 0.8)) out.push({ type: 'duplicate', note: 'These look like the same thing', ids: [a.id, b.id], titles: [a.title, b.title] }); }
    const old = new Date(Date.now() - 90 * 864e5).toISOString(); for (const d of docs) if (['page', 'report'].includes(d.type) && (d.source.checked || d.created) < old) out.push({ type: 'old', note: 'Last checked over three months ago', ids: [d.id], titles: [d.title] }); return out.slice(0, 40);
  }
  // Extra material for a chat answer. Private items never go to an AI.
  forChat(query, { limit = 4 } = {}) { if (!this.settings().useInChat || tokens(query).length < 2) return []; const ix = this.build(), rows = ix.search(query, { limit, filter: d => !d.private && ['note', 'document', 'page', 'report', 'recruiting'].includes(d.type) }); const best = rows[0]?.score || 0; return rows.filter(r => r.score > 1.2 && r.score > best * 0.45).map(r => ({ kind: r.data.type === 'recruiting' ? 'college' : 'document', title: r.data.title, text: snippet(r.data.text, query, 1800), ref: r.id, untrusted: r.data.type !== 'recruiting' && r.data.type !== 'note' })); }
}
module.exports = { Hub };
