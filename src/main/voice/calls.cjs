'use strict';
// The list of calls on the Call page: with whom, when, how long, how many tokens, and the words. Never sound or pictures.
// A video call comes from the helper online, also when it took place while this PC was off. A voice call in Golem is a talk in the chat of an
// agent, so its words stay in that chat and are only looked up from here.
const { newId, nowIso, clip } = require('../core/util.cjs');
const BOOK = 'calls', MOST = 200, LINES = 600, NAME = { john: 'High John', tutor: 'Tutor bot' };
const whole = n => Math.max(0, Math.round(Number(n) || 0));
class Calls {
  constructor({ store, chats, audit, now = () => new Date() }) { Object.assign(this, { store, chats, audit, now }); this.listeners = new Set(); this.live = null; }
  book() { return { rows: [], gone: [], ...this.store.get(BOOK, {}) }; }
  save(b) {
    b.rows.sort((x, y) => y.t.localeCompare(x.t)); for (const r of b.rows.splice(MOST)) this.store.delete('call-' + r.id); b.gone = b.gone.slice(-300); this.store.set(BOOK, b); for (const fn of this.listeners) fn();
  }
  list() { return this.book().rows; }
  get(id) {
    const r = this.book().rows.find(x => x.id === id); if (!r) throw new Error('That call is not in the list any more.'); if (r.kind === 'video') return { ...r, lines: this.store.get('call-' + id, []) };
    let lines = []; try { lines = this.said(r).map(m => ({ t: m.t, who: m.role === 'user' ? 'owner' : 'them', text: m.text })).filter(m => m.text); } catch { return { ...r, lines, lostChat: true }; } return { ...r, lines };
  }
  remove(id) { const b = this.book(); b.rows = b.rows.filter(r => r.id !== id); b.gone.push(id); this.store.delete('call-' + id); this.save(b); this.audit?.add({ actor: 'owner', action: 'Call deleted from the list' }); return this.list(); }
  clear() { const b = this.book(); for (const r of b.rows) { b.gone.push(r.id); this.store.delete('call-' + r.id); } b.rows = []; this.save(b); this.audit?.add({ actor: 'owner', action: 'List of calls emptied' }); return []; }

  // ---- video calls, from the helper online ----
  // calls: what the helper counted. log: new words, each with the call it belongs to. Words from before Golem 5.13 have none, so they are put together by time.
  merge(calls = [], log = []) {
    const b = this.book(); let n = 0; const put = r => { const old = b.rows.find(x => x.id === r.id); if (old) { if (Object.entries(r).some(([k, v]) => old[k] !== v)) { Object.assign(old, r); n++; } } else { b.rows.push({ kind: 'video', ...r }); n++; } };
    for (const c of calls) if (/^[\w-]{8,40}$/.test(c?.id || '') && NAME[c.who] && !b.gone.includes(c.id) && Number.isFinite(c.t)) put({ id: c.id, who: c.who, name: NAME[c.who], t: new Date(c.t).toISOString(), sec: whole(c.sec), in: whole(c.in), out: whole(c.out), device: clip(String(c.device || ''), 40) });
    const by = new Map(); let last = null; for (const m of log) {
      if (!NAME[m.call]) continue; let id = m.cid; if (!/^[\w-]{8,40}$/.test(id || '')) { if (!last || last.who !== m.call || Date.parse(m.t) - last.t > 5 * 60e3) last = { id: 'old-' + Date.parse(m.t), who: m.call, from: m.t }; last.t = Date.parse(m.t); id = last.id; if (!b.gone.includes(id)) put({ id, who: m.call, name: NAME[m.call], t: last.from, sec: whole((last.t - Date.parse(last.from)) / 1000) }); }
      if (b.gone.includes(id)) continue; if (!by.has(id)) by.set(id, this.store.get('call-' + id, [])); by.get(id).push({ t: m.t, who: m.who === 'owner' ? 'owner' : 'them', text: m.text }); }
    for (const [id, rows] of by) { this.store.set('call-' + id, rows.slice(-LINES)); const r = b.rows.find(x => x.id === id); if (!r) put({ id, who: 'john', name: NAME.john, t: rows[0].t, sec: 0 }); n++; } if (n) this.save(b);
  }

  // ---- voice calls inside Golem ----
  begin({ agent, name }) { this.end(); const row = { id: newId('call'), kind: 'voice', who: agent, name: clip(name, 80), t: nowIso(), sec: 0, in: 0, out: 0 }; this.live = { row, extra: { in: 0, out: 0 } }; return row.id; }
  said(r) { return !r.chatId ? [] : this.chats.get(r.chatId).messages.filter(m => m.t >= r.t && (!r.until || m.t <= r.until)); }
  // Where the talk goes on, once the first words are said. extra: what turning speech into words took at the AI.
  chat(id, chatId) { if (this.live?.row.id === id) this.live.row.chatId = chatId; return this.count(); }
  spent({ input = 0, output = 0 }) { if (this.live) { this.live.extra.in += whole(input); this.live.extra.out += whole(output); } }
  count() { const l = this.live; if (!l) return null; let a = l.extra.in, o = l.extra.out; try { for (const m of this.said(l.row)) { a += m.tokens?.in || 0; o += m.tokens?.out || 0; } } catch { /* the chat was deleted */ } l.row.in = a; l.row.out = o; return { id: l.row.id, in: a, out: o }; }
  // A call in which nothing was said is not worth a line.
  end(id) { const l = this.live; if (!l || (id && l.row.id !== id)) return null; this.count(); this.live = null; const r = l.row; if (!r.chatId) return null; r.until = nowIso(); r.sec = whole((Date.parse(r.until) - Date.parse(r.t)) / 1000); const b = this.book(); b.rows.push(r); this.save(b); return r; }
}
module.exports = { Calls };
