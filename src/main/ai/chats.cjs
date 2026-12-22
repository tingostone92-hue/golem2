'use strict';
// Conversations. Each one is stored encrypted; private ones live only in memory. The tool loop runs here, and every
// tool goes through the permission check.
const { newId, nowIso, clip } = require('../core/util.cjs');
const { POLICY, fence, looksLikeSteering, persona, verifyPolicy } = require('./policy.cjs');
const { noticeFacts } = require('../knowledge/memory.cjs');
const { tokens } = require('../knowledge/search.cjs');
const MAX_STEPS = 8, HISTORY = 24;

class Chats {
  // context: async query => [{ kind, title, text, ref, untrusted }] extra material picked for this question
  constructor({ store, ai, actions, memory, audit, prefs, now = () => new Date() }) {
    Object.assign(this, { store, ai, actions, memory, audit, prefs, now }); this.context = null; this.live = new Map(); this.secret = new Map(); this.listeners = new Set();
  }
  emit(e) { for (const fn of this.listeners) fn(e); }
  index() { return this.store.get('chats', []); }
  list() { return this.index().sort((a, b) => (b.pinned - a.pinned) || b.updated.localeCompare(a.updated)); }
  get(id) { const c = this.secret.get(id) || this.store.get('chat-' + id); if (!c) throw new Error('That chat no longer exists.'); return { ...structuredClone(c), running: this.live.has(id), ...(this.live.get(id)?.partial ? { partial: structuredClone(this.live.get(id).partial) } : {}) }; }
  clean(id) { const c = this.get(id); delete c.running; delete c.partial; return c; }
  put(chat) {
    if (chat.private) { this.secret.set(chat.id, chat); return; }
    this.store.set('chat-' + chat.id, chat);
    this.store.update('chats', [], rows => { const i = rows.findIndex(c => c.id === chat.id), { messages, ...row } = chat; row.count = messages.length; if (i < 0) rows.push(row); else rows[i] = row; });
  }
  create({ title = 'New chat', isPrivate = false } = {}) { const t = nowIso(); return { id: newId('c'), title, created: t, updated: t, pinned: false, private: isPrivate, messages: [] }; }
  rename(id, title) { const c = this.clean(id); c.title = clip(title.trim() || 'Chat', 80); this.put(c); this.emit({ type: 'list' }); }
  pin(id, pinned) { const c = this.clean(id); c.pinned = !!pinned; this.put(c); this.emit({ type: 'list' }); }
  remove(id) { this.stop(id); this.secret.delete(id); if (this.store.has('chat-' + id)) { this.store.delete('chat-' + id); this.store.update('chats', [], rows => rows.filter(c => c.id !== id)); this.audit.add({ actor: 'owner', action: 'Chat deleted' }); } this.emit({ type: 'list' }); }
  search(query) {
    const words = tokens(query); if (!words.length) return [];
    return this.list().map(c => {
      const full = this.store.get('chat-' + c.id); if (!full) return null;
      const hit = full.messages.find(m => { const t = m.text.toLowerCase(); return words.every(w => t.includes(w)); }), inTitle = words.every(w => c.title.toLowerCase().includes(w));
      return hit || inTitle ? { ...c, snippet: hit ? clip(hit.text.slice(Math.max(0, hit.text.toLowerCase().indexOf(words[0]) - 40)), 140) : '' } : null;
    }).filter(Boolean).slice(0, 40);
  }
  stop(id) { const run = this.live.get(id); if (run) run.abort(Object.assign(new Error('Stopped.'), { name: 'AbortError' })); return !!run; }
  stopAll() { for (const id of this.live.keys()) this.stop(id); }
  // Starts a reply and returns the chat at once; progress arrives as events.
  send({ chatId, text, images = [], isPrivate = false }) {
    text = String(text || '').trim(); if (!text && !images.length) throw new Error('Write a message first.');
    const chat = chatId ? this.clean(chatId) : this.create({ title: clip(text.replace(/\s+/g, ' ') || 'Picture', 48), isPrivate });
    if (this.live.has(chat.id)) throw new Error('Golem is still answering. Stop it first.');
    const mine = { id: newId('g'), role: 'user', text, t: nowIso(), ...(images.length ? { images } : {}) };
    chat.messages.push(mine); chat.updated = mine.t; this.put(chat);
    const suggestions = [];
    if (!chat.private) for (const note of noticeFacts(text)) { const s = this.memory.suggest(note, { ref: chat.id }); if (s) suggestions.push(s.text); }
    const ctl = new AbortController(); this.live.set(chat.id, ctl);
    const done = this.answer(chat, ctl.signal, suggestions).finally(() => { this.live.delete(chat.id); this.emit({ type: 'end', chatId: chat.id }); });
    return { chat: { ...structuredClone(chat), running: true }, done };
  }
  retry(id) {
    const chat = this.clean(id); if (this.live.has(id)) throw new Error('Golem is still answering.');
    while (chat.messages.length && chat.messages.at(-1).role !== 'user') chat.messages.pop();
    const last = chat.messages.pop(); if (!last) throw new Error('There is nothing to try again.');
    this.put(chat); return this.send({ chatId: id, text: last.text, images: last.images || [] });
  }
  system() {
    const prefs = this.prefs(), rules = this.memory.list({ kind: 'system' }).slice(0, 40).map(m => '- ' + m.text).join('\n');
    return [POLICY, persona(prefs), rules && 'How the owner wants you to work (written by the owner):\n' + rules].filter(Boolean).join('\n\n');
  }
  async answer(chat, signal, suggestions) {
    const question = chat.messages.at(-1), used = [], steps = [];
    const reply = { id: newId('g'), role: 'assistant', text: '', t: nowIso(), steps, used };
    const run = this.live.get(chat.id), push = () => { run.partial = reply; this.emit({ type: 'delta', chatId: chat.id, message: { ...reply } }); };
    let tainted = false;
    try {
      verifyPolicy();
      const notes = this.memory.recall(question.text, 8);
      for (const m of notes) used.push({ kind: 'memory', title: m.text, ref: m.id });
      const extra = this.context ? await this.context(question.text, { signal, chat }) : [];
      for (const x of extra) used.push({ kind: x.kind, title: x.title, ref: x.ref || '' });
      const now = this.now();
      const facts = [`Right now it is ${now.toLocaleString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}.`,
        notes.length && 'Things you remember about the owner that may matter here:\n' + notes.map(m => `- ${m.text}${m.confirmed ? '' : ' (not confirmed)'}`).join('\n'),
        ...extra.filter(x => !x.untrusted).map(x => `${x.title}:\n${x.text}`), ...extra.filter(x => x.untrusted).map(x => fence(x.title, x.text))].filter(Boolean).join('\n\n');
      if (extra.some(x => x.untrusted)) tainted = true;
      const past = chat.messages.slice(-HISTORY - 1, -1).map(m => ({ role: m.role, content: m.text + (m.images?.length ? '\n[A picture was attached here]' : '') })).filter(m => m.content);
      while (past.length && past[0].role !== 'user') past.shift();
      const talk = [{ role: 'system', content: this.system() }, ...past, { role: 'user', content: `<app_notes>\n${facts}\n</app_notes>\n\n${question.text || 'Look at this picture.'}`, images: question.images }];
      const tools = this.actions.tools('chat');
      push();
      for (let step = 0; ; step++) {
        const base = reply.text ? reply.text + '\n\n' : '';
        const r = await this.ai.chat(talk, { signal, tools: step < MAX_STEPS ? tools : [], onText: t => { reply.text = base + t; push(); } });
        reply.text = (base + r.text).trim(); if (r.cut) reply.cut = true;
        if (!r.toolCalls.length || step >= MAX_STEPS) break;
        talk.push({ role: 'assistant', content: r.text, toolCalls: r.toolCalls, raw: r.raw });
        for (const call of r.toolCalls) {
          signal.throwIfAborted();
          let spec = null; try { spec = this.actions.get(call.name); } catch { /* handled below */ }
          const row = { id: newId('s'), action: call.name, title: spec?.title || call.name, status: 'running', detail: '' }; steps.push(row); push();
          let out;
          try {
            if (spec && !(spec.use || ['chat']).includes('chat')) throw new Error('That action is not available in chat.');
            out = await this.actions.execute(call.name, call.args, { actor: 'chat', tainted, signal, ref: { chatId: chat.id }, onApproval: a => { row.status = 'waiting'; row.detail = a.summary; row.approvalId = a.id; push(); } });
          } catch (e) { if (signal.aborted) throw e; out = { status: 'failed', message: e.message }; }
          row.status = out.status; delete row.approvalId;
          row.detail = clip(out.message || out.result?.note || row.detail || '', 300); if (out.result?.undo) row.undo = out.result.undo; if (out.result?.sources) row.sources = out.result.sources.slice(0, 12); if (out.result?.open) row.open = out.result.open;
          const plain = { ...out.result }; delete plain.undo; delete plain.open;
          let content = out.status === 'done' ? JSON.stringify(plain) : `${out.status}: ${out.message || ''}`;
          content = clip(content, 30000);
          if (out.untrusted && out.status === 'done') { tainted = true; if (looksLikeSteering(content)) row.warning = 'This page or message contains text that tries to give Golem orders. Golem treats it as plain text.'; content = fence(row.title, content); }
          talk.push({ role: 'tool', name: call.name, toolCallId: call.id, content }); push();
        }
      }
    } catch (e) {
      reply.stopped = signal.aborted; if (!signal.aborted) { reply.error = e.message; reply.code = e.code || ''; }
      for (const s of steps) if (['running', 'waiting'].includes(s.status)) { s.status = signal.aborted ? 'stopped' : 'failed'; delete s.approvalId; }
    }
    if (suggestions.length) reply.remembered = suggestions;
    if (!this.secret.has(chat.id) && !this.store.has('chat-' + chat.id)) return reply; // deleted while answering
    const fresh = this.clean(chat.id); fresh.messages.push(reply); fresh.updated = nowIso(); this.put(fresh);
    this.emit({ type: 'done', chatId: chat.id, message: reply });
    return reply;
  }
}
module.exports = { Chats, MAX_STEPS };
