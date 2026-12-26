'use strict';
// Supermemory (https://supermemory.ai) as the place where Golem's memory lives and learns. Off until the owner connects a key.
// This PC always keeps the full original, so nothing is lost when the service is down, full or gone. Golem compares what should be there with what it sent and sends the difference.
const { sha256, clip, nowIso, localDate } = require('../core/util.cjs'), { redact } = require('../core/redact.cjs'), { similarity } = require('./search.cjs');
const HOST = 'https://api.supermemory.ai', NS = 'golem', KEY = 'supermemory', CONSOLE = 'https://console.supermemory.ai', KINDS = ['memory', 'library', 'chats', 'habits', 'build', 'calls'], OWN = ['memory', 'note', 'chat', 'call'];
const LONGEST = 400000, PASTED = 1500, CLOSE = 0.5, enc = encodeURIComponent, sleep = ms => new Promise(r => setTimeout(r, ms));
const ABOUT = { memory: 'A fact the owner of the assistant Golem saved about themself, or a rule for how Golem should work for them.', note: 'A note from the owner of the assistant Golem.', chat: 'Messages the owner of the assistant Golem typed to it. Learn lasting facts, preferences, goals and plans of the owner. Ignore one-time questions. Never store passwords, codes, health details, or facts about other people beyond their name and relation to the owner.', call: 'What the owner of the assistant Golem said to it by text or on a call. Learn lasting facts, preferences, goals and plans of the owner. Ignore one-time questions. Never store passwords, codes, health details, or facts about other people beyond their name and relation to the owner.', agent: 'Findings reported by the owner’s Golem agents. Use as project context, not as verified facts about the owner.' };
class Supermemory {
  constructor({ store, vault, audit, memory, library, chats, fetcher, base = '', wait = sleep, now = () => Date.now() }) { Object.assign(this, { store, vault, audit, memory, library, chats, wait, now, base: base || HOST, fetcher: fetcher || ((...a) => fetch(...a)) }); this.classroom = null; this.habits = null; this.workshop = null; this.spoken = null; this.skipTalks = null; this.listeners = new Set(); this.busy = null; this.again = false; }
  state() { const st = this.store.get('supermemory', {}); return { on: false, at: '', error: '', pause: 0, refused: false, about: [], extra: 0, ...st, send: { memory: true, library: true, chats: true, habits: true, build: true, calls: false, ...st.send } }; }
  change(p) { this.store.set('supermemory', { ...this.state(), ...p }); for (const fn of this.listeners) fn(); }
  sent() { return this.store.get('supermemory-sent', {}); }
  get on() { return this.state().on && this.vault.has(KEY); }

  async request(path, { method = 'POST', query, body, signal, key = this.vault.get(KEY), timeout = 30000 } = {}) {
    if (!key) throw new Error('Supermemory is not connected.');
    for (let turn = 0; ; turn++) {
      let r, data; try {
        r = await this.fetcher(`${this.base}/ns${path}${query ? '?' + new URLSearchParams(query) : ''}`, { method, headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), redirect: 'error', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout) }); data = await r.json().catch(() => ({}));
      } catch (e) { if (signal?.aborted) throw e; throw Object.assign(new Error('Supermemory could not be reached. Golem uses the copy on this PC and tries again later.'), { code: 'offline' }); }
      this.used?.({ from: /\/(search|profile)$/.test(path) ? 'Looking things up' : 'Saving and sorting', limited: r.status === 429 }); if (r.ok) return data; if (r.status === 429 && turn < 2 && timeout > 5000) { await this.wait(Math.min(30, Math.max(1, Number(r.headers.get('retry-after')) || 2)) * 1000); continue; }
      const fail = (text, code) => { throw Object.assign(new Error(text), { code, status: r.status }); };
      if (r.status === 401) fail('Supermemory did not accept the key. Make a new one in its console and paste it in Golem.', 'key'); if (r.status === 402) fail('This month\'s free Supermemory credit is used up. Golem uses the copy on this PC until there is credit again.', 'credit');
      if (r.status === 403) fail('This Supermemory key may not do that. Use a normal key that can read and write.', 'key'); if (r.status === 404) fail('Supermemory does not have this.', 'missing'); if (r.status === 429) fail('Supermemory says to wait a little.', 'wait');
      fail(`Supermemory could not do that (error ${r.status}): ${redact(clip([data.error || data.message || data.details || 'no reason given'].flat().map(x => typeof x === 'string' ? x : `${(x.path || []).join('.')} ${x.message || ''}`.trim()).join(', '), 200))}`, r.status === 409 ? 'later' : r.status >= 500 ? 'offline' : 'refused');
    }
  }

  // ---- connecting ----
  async setKey(key) {
    if (!key) { this.vault.delete(KEY); this.store.delete('supermemory-sent'); this.change({ on: false, about: [], error: '', refused: false, pause: 0, extra: 0 }); this.audit.add({ actor: 'owner', action: 'Supermemory disconnected' }); return this.describe(); }
    if (/\s/.test(key) || key.length < 12) throw new Error('That does not look like a Supermemory key. It starts with sm_.');
    const there = await this.remote({ key }), local = this.known(), sent = {}; let extra = 0; // what an earlier connection already put there
    for (const d of there) { const ref = d.metadata?.ref; if (!ref) continue; if (local.has(ref) || ['habit', 'build'].includes(d.metadata.golem)) sent[ref] = { h: String(d.metadata.v || '?'), k: this.kindOf(d.metadata.golem) }; else extra++; }
    this.vault.set(KEY, key, { label: 'Supermemory' }); this.store.set('supermemory-sent', sent); this.change({ on: true, error: '', refused: false, pause: 0, extra }); this.audit.add({ actor: 'owner', action: 'Supermemory connected' }); return this.describe();
  }
  async remote({ key, content = false } = {}) {
    const out = []; let cursor; for (let n = 0; n < 200; n++) { let d; try { d = await this.request(`/${NS}/list/documents`, { key, query: { limit: 100, ...(cursor ? { cursor } : {}) }, body: content ? { include: { content: true } } : {} }); } catch (e) { if (e.code === 'missing' && !n) return out; throw e; } out.push(...(d.documents || [])); cursor = d.pagination?.nextCursor; if (!cursor) break; } return out;
  }
  kindOf(g) { return ['memory', 'lesson'].includes(g) ? 'memory' : ['chat', 'agent'].includes(g) ? 'chats' : g === 'habit' ? 'habits' : g === 'build' ? 'build' : g === 'call' ? 'calls' : 'library'; }
  known() { return new Set([...this.memory.all(), ...this.library.all(), ...this.chats.index(), ...this.chats.index().map(c => ({ id: 'agent-' + c.id })), ...this.lessonRows(), ...(this.spoken?.() || [])].map(x => 'g-' + x.id)); }
  lessonRows() { return this.classroom?.lessons.all() || []; }
  settings(send) { this.change({ send: { ...this.state().send, ...send } }); this.audit.add({ actor: 'owner', action: 'Supermemory settings changed' }); return this.describe(); }
  describe() { const { on, send, at, error, about, refused, extra } = this.state(), sent = Object.values(this.sent()), want = this.on ? this.wanted() : new Map(), have = this.sent(); return { on: on && this.vault.has(KEY), send, at, error, refused, extra, about, busy: !!this.busy, count: Object.fromEntries(KINDS.map(k => [k, sent.filter(x => x.k === k).length])), waiting: [...want].filter(([id, d]) => have[id]?.h !== d.h).length, held: this.held(), console: CONSOLE }; }
  held() { return { private: this.library.list().filter(d => d.private).length }; }

  // ---- what belongs there ----
  wanted() {
    const { send } = this.state(), out = new Map(), today = localDate(), add = (ref, k, golem, content, date, more = {}) => { const text = clip(redact(content), LONGEST), h = sha256(golem + text + JSON.stringify(more)).slice(0, 16); out.set(ref, { ref, k, h, task: OWN.includes(golem) ? 'memory' : 'superrag', doc: { id: ref, content: text, date, metadata: { golem, ref, v: h, ...more }, ...(ABOUT[golem] ? { supportingContext: ABOUT[golem] } : {}) } }); };
    if (send.memory) for (const m of this.memory.list()) if (!m.expires || m.expires >= today) add('g-' + m.id, 'memory', 'memory', m.text, m.updated, { about: m.kind === 'system' ? 'golem' : 'owner' });
    // Lessons of the agents. Search only: learned from, they would become facts about the owner and reach every agent.
    if (send.memory && this.classroom) for (const l of this.classroom.toSend()) add('g-' + l.id, 'memory', 'lesson', l.rule, l.updated, { title: l.topic, agent: l.agent, agent_name: l.agentName });
    // Golem's own working habits. Search only too: they say how to work and nothing about the owner.
    if (send.habits && this.habits) for (const x of this.habits.toSend()) add('g-' + x.id, 'habits', 'habit', x.text, x.updated, { title: x.title });
    // Where things are in Golem's code and what each change did, for the agents that write code. Search only.
    if (send.build && this.workshop) for (const x of this.workshop.toSend()) add('g-' + x.id, 'build', 'build', x.text, x.updated, { title: x.title });
    // What the owner said by text and on video calls. Off until the owner switches it on.
    if (send.calls && this.spoken) for (const x of this.spoken()) add('g-' + x.id, 'calls', 'call', x.text, x.updated);
    if (send.library) for (const d of this.library.list()) { if (d.private || (d.source.crew && this.skipTalks?.())) continue; const text = this.store.get('doc-' + d.id, {}).text; if (!text?.trim()) continue; add('g-' + d.id, 'library', d.type === 'note' && !d.source.outside ? 'note' : d.type === 'note' ? 'document' : d.type, `${d.title}\n\n${text}`, d.updated, { title: d.title, ...(d.source.url ? { url: redact(d.source.url) } : {}) }); }
    // Chat sharing includes the owner's requests and bounded findings from agents, never private chats or long pasted messages.
    if (send.chats) for (const c of this.chats.list({ talks: true })) { if (c.private || (c.talk && this.skipTalks?.()) || // these are in the shared memory of Chronos then
       this.now() - Date.parse(c.updated) < 180000) continue;
      const messages = (this.store.get('chat-' + c.id)?.messages || []).filter(m => m.text && m.text.length <= PASTED && !m.text.startsWith('/') && (m.role === 'user' || (m.role === 'assistant' && m.agent && m.agent !== 'golem')));
      const said = messages.filter(m => m.role === 'user').map(m => `${m.t.slice(0, 10)}: ${m.text}`);
      const findings = messages.filter(m => m.role === 'assistant' && m.agent && m.agent !== 'golem').map(m => {
        let name = 'Agent'; try { name = this.chats.team?.get(m.agent).name || name; } catch { /* The agent may have been removed. */ }
        return `${m.t.slice(0, 10)} ${name}: ${m.text}`;
      });
      if (said.length) add('g-' + c.id, 'chats', 'chat', 'The owner said to Golem:\n' + said.join('\n'), c.updated);
      if (findings.length) add('g-agent-' + c.id, 'chats', 'agent', 'Findings from the agent conversation:\n' + findings.join('\n'), c.updated, { title: clip(redact(c.title || 'Agent project'), 120) });
    }
    return out;
  }

  // ---- sending the difference ----
  sync({ force = false } = {}) {
    if (this.busy) { this.again = true; return this.busy; } const st = this.state(); if (!this.on || (!force && (st.refused || st.pause > this.now()))) return Promise.resolve(this.describe());
    this.busy = this.run().then(() => this.change({ at: nowIso(), error: '', refused: false, pause: 0 }), e => this.change({ error: e.message, refused: e.code === 'key', pause: e.code === 'credit' ? this.now() + 6 * 36e5 : e.code === 'wait' ? this.now() + 6e5 : 0 })).then(() => { this.busy = null; const more = this.again; this.again = false; for (const fn of this.listeners) fn(); return more && !this.state().error ? this.sync() : this.describe(); });
    return this.busy;
  }
  mark(id, v) { if (!this.on) return; this.store.update('supermemory-sent', {}, s => { if (v) s[id] = v; else delete s[id]; }); }
  async run() {
    const want = this.wanted(), have = this.sent(), send = this.state().send; let skipped = '';
    const gone = Object.keys(have).filter(id => !want.has(id) && !(have[id].k === 'chats' && send.chats && this.chats.index().some(c => ['g-' + c.id, 'g-agent-' + c.id].includes(id))) && !(id.startsWith('g-text-') && send.calls && this.spoken?.().length)); // a chat still in use only waits, and old texts leave the list on this PC by themselves
    for (const k of KINDS) if (!['habits', 'build', 'calls'].includes(k) && send[k] && Object.values(have).filter(x => x.k === k).length > 5 && !(k === 'memory' ? [...this.memory.all(), ...this.lessonRows()] : k === 'library' ? this.library.all() : this.chats.index()).length) throw Object.assign(new Error('Golem has nothing left of this kind on this PC, so it did not delete the copy in Supermemory. Use Bring back, or Delete everything there.'), { code: 'guard' });
    for (let i = 0; i < gone.length; i += 100) { const ids = gone.slice(i, i + 100), r = await this.request(`/${NS}/document`, { method: 'DELETE', body: { ids } }).catch(e => { if (e.code !== 'missing') throw e; return {}; }), bad = new Set((r.errors || []).filter(e => !/not.?found|missing|does not exist/i.test(e.error || '')).map(e => e.id)); for (const id of ids) if (!bad.has(id)) this.mark(id); if (bad.size) skipped = 'Supermemory could not delete some items yet.'; }
    const fresh = [...want.values()].filter(d => !have[d.ref]), changed = [...want.values()].filter(d => have[d.ref] && have[d.ref].h !== d.h);
    for (const task of ['memory', 'superrag']) {
      let batch = [], size = 0; const push = async () => {
        if (!batch.length) return; const rows = batch; batch = []; size = 0; let r;
        // Adding an id twice would append to it, so after a lost answer these count as "maybe there" and are replaced instead.
        try { r = await this.request(`/${NS}/document/batch`, { body: { documents: rows.map(d => d.doc), taskType: task, dreaming: rows.length < 6 ? 'instant' : 'dynamic' }, timeout: 120000 }); } catch (e) { if (e.code === 'offline') for (const d of rows) this.mark(d.ref, { h: '?', k: d.k }); throw e; }
        const failed = (r.results || []).filter(x => ['error', 'failed'].includes(x.status) || x.error), ids = new Set(failed.map(x => x.id)); if (failed.length) skipped = `Supermemory did not take ${failed.length} item${failed.length > 1 ? 's' : ''}: ${clip(redact(failed[0].details || failed[0].error || ''), 160)}`; for (const d of rows) if (!ids.has(d.ref)) this.mark(d.ref, { h: d.h, k: d.k });
      };
      for (const d of fresh.filter(x => x.task === task)) { if (batch.length >= 100 || size + d.doc.content.length > 900000) await push(); batch.push(d); size += d.doc.content.length; } await push();
    }
    for (const d of changed) {
      const { id, ...doc } = d.doc, how = { taskType: d.task, dreaming: 'instant' };
      try { await this.request(`/${NS}/document/${enc(id)}`, { method: 'PATCH', body: { ...doc, ...how } }); this.mark(d.ref, { h: d.h, k: d.k }); } catch (e) { if (e.code === 'missing') { await this.request(`/${NS}/document`, { body: { ...d.doc, ...how } }); this.mark(d.ref, { h: d.h, k: d.k }); } else if (e.code === 'later') skipped = 'Supermemory is still working on some changes. Golem sends the rest soon.'; else throw e; }
    }
    await this.profile().catch(e => { if (['key', 'credit'].includes(e.code)) throw e; }); if (skipped) throw Object.assign(new Error(skipped), { code: 'some' });
  }

  // ---- looking things up ----
  async profile() { let p; try { p = (await this.request(`/${NS}/profile`, { body: {} })).profile; } catch (e) { if (e.code !== 'missing') throw e; } const clean = (rows, fixed) => (rows || []).filter(x => x?.memory).map(x => ({ id: String(x.id), text: clip(redact(x.memory), 500), fixed })); this.change({ about: [...clean(p?.static, true).slice(0, 30), ...clean(p?.dynamic, false).slice(0, 20)] }); }
  // Facts for a chat answer. Facts come from the owner's own words. Passages of web pages and files count as outside text.
  async recall(query, { signal, known = [], limit = 8, timeout = 3500 } = {}) {
    const none = { facts: [], passages: [], habits: [] }; if (!this.on || this.state().refused || this.state().pause > this.now() || String(query).trim().length < 3) return none;
    let r; try { r = await this.request(`/${NS}/search`, { body: { query: clip(redact(query), 500), searchMode: 'hybrid', limit: 20, include: { documents: true } }, signal, timeout }); } catch (e) { if (signal?.aborted) throw e; if (e.code === 'credit') this.change({ error: e.message, pause: this.now() + 6 * 36e5 }); if (e.code === 'key') this.change({ error: e.message, refused: true }); return none; }
    const have = this.sent(), facts = [], passages = [], habits = [], same = (t, list) => list.some(x => x === t || similarity(x, t) > 0.75);
    for (const x of r.results || []) {
      const meta = { ...x.included?.document?.metadata, ...x.metadata }, text = clip(redact(x.memory || x.chunk || '').trim(), x.memory ? 500 : 1800); if (!text || x.isLatest === false || (meta.ref && !have[meta.ref]) || meta.golem === 'lesson') continue; // deleted here, not yet there; lessons go to their own agent only, from this PC
      if (meta.golem === 'habit') { if (!(x.similarity < CLOSE)) habits.push(String(meta.ref).replace(/^g-habit-/, '')); continue; } // only which one fits; its text comes from this PC
      if (meta.golem === 'agent') { if (!(x.similarity < CLOSE)) passages.push({ title: clip(String(meta.title || 'Agent findings'), 160), text, ref: String(meta.ref || '').replace(/^g-/, ''), own: false }); continue; }
      if (x.memory) { if (!same(text, [...known, ...facts.map(f => f.text)])) facts.push({ id: String(x.id), text }); } else if (!['memory', 'chat', 'call'].includes(meta.golem)) passages.push({ title: clip(String(meta.title || 'From your Knowledge'), 160), text, ref: String(meta.ref || '').replace(/^g-/, ''), own: ['note', 'build'].includes(meta.golem) });
    }
    return { facts: facts.slice(0, limit), passages: passages.slice(0, 3), habits: [...new Set(habits)].slice(0, 3) };
  }
  // What it worked out by itself, for the owner to check.
  async learned() { let d; try { d = await this.request(`/${NS}/list/memories`, { query: { limit: 100, sort: 'updatedAt', order: 'desc' }, body: {} }); } catch (e) { if (e.code === 'missing') return { items: [], total: 0 }; throw e; } const items = (d.memories || []).filter(m => m.isLatest !== false && !m.isForgotten).map(m => ({ id: String(m.id), text: clip(redact(m.memory), 500), guess: !!m.isInference, fixed: !!m.isStatic, updated: m.system?.updatedAt || '' })); return { items, total: d.pagination?.totalItems ?? items.length }; }
  async forget(mid) { const r = await this.request(`/${NS}/memories`, { method: 'DELETE', body: { ids: [mid] } }); if (r.errors?.length) throw new Error('Supermemory could not forget that: ' + redact(clip(r.errors[0].error || '', 160))); this.change({ about: this.state().about.filter(x => x.id !== mid) }); this.audit.add({ actor: 'owner', action: 'Forgotten in Supermemory' }); }

  // ---- bringing back, and leaving ----
  async bringBack() {
    const local = this.known(), rows = (await this.remote({ content: true })).filter(d => d.metadata?.ref && !local.has(d.metadata.ref) && !['chat', 'call', 'habit', 'build'].includes(d.metadata.golem) && d.content); let n = 0;
    for (const d of rows) { const m = d.metadata; if (m.golem === 'lesson') { if (!this.classroom?.bringBack(m, d.content)) continue; } else if (m.golem === 'memory') this.memory.add(d.content, { kind: m.about === 'golem' ? 'system' : 'personal', source: { type: 'owner', ref: 'supermemory' } }); else { const title = String(m.title || d.title || 'Untitled'), text = d.content.startsWith(title) ? d.content.slice(title.length).trimStart() : d.content; this.library.add({ type: ['note', 'document', 'page', 'report'].includes(m.golem) ? m.golem : 'document', title, text, source: { kind: 'supermemory', ...(m.url ? { url: String(m.url) } : {}), ...(m.golem === 'note' ? {} : { outside: true }) } }); } this.mark(m.ref, { h: 'old', k: this.kindOf(m.golem) }); n++; } // the old copy is replaced by the new item at the next sync
    this.change({ extra: 0 }); this.audit.add({ actor: 'owner', action: 'Brought back from Supermemory', detail: `${n} items` }); return { count: n };
  }
  async wipe() { if (this.busy) await this.busy; await this.request(`/${NS}`, { method: 'DELETE' }).catch(e => { if (e.code !== 'missing') throw e; }); this.audit.add({ actor: 'owner', action: 'Everything Golem kept in Supermemory was deleted' }); return this.setKey(''); }
}
module.exports = { Supermemory, CONSOLE };
