'use strict';
// The Group Chat: every message between agents, and between them and the owner, written down by the code at the moment it happens.
// No AI writes here, and showing a message costs nothing. Messages are kept in small encrypted parts, so adding one stays fast.
const { newId, nowIso, clip } = require('../core/util.cjs'), { redact } = require('../core/redact.cjs'), { tokens } = require('../knowledge/search.cjs');
const { LEAD, DEV } = require('../agents/team.cjs');
const KNOWS = 'chronos', BOOK = 'groupchat', SIDE = 'other', COLORS = 40, PART = 200, PART_SIZE = 300000, PAGE = 100, SHORT = 1200, LONGEST = 60000;
// Everybody who can be named in a message and is not on the agent team.
const FIXED = { you: { name: 'You', icon: 'user' }, golem: { name: 'High John', icon: 'orb' }, chatgpt: { name: 'ChatGPT', icon: 'external', outside: true }, teacher: { name: 'Teacher', icon: 'classroom' }, anansi: { name: 'Anansi', icon: 'eye', outside: true }, mailer: { name: 'An email', icon: 'mail', outside: true } };
const part = (room, i) => `gc-${room}-${i}`, line = (t, n) => clip(String(t || '').replace(/\s+/g, ' ').trim(), n);

class GroupChat {
  constructor({ store, chats, team, audit, permissions }) { Object.assign(this, { store, chats, team, audit, permissions }); this.listeners = new Set(); this.crew = {}; this.side(); this.heal(); this.meet(); }
  emit(e) { for (const fn of this.listeners) fn(e); }

  // ---- the chats ----
  // kind: 'open' before a project starts, 'project', or 'side' for what belongs to no project. state: open, done or cancelled.
  book() { return this.store.get(BOOK, { rooms: [], people: {}, asks: {} }); }
  change(fn) { let out; this.store.update(BOOK, { rooms: [], people: {}, asks: {} }, b => { out = fn(b); }); return out; }
  rooms() { return this.book().rooms; }
  room(id) { const r = this.rooms().find(x => x.id === id); if (!r) throw new Error('That group chat is gone.'); return r; }
  patch(id, p) { this.change(b => { const r = b.rooms.find(x => x.id === id); if (r) Object.assign(r, p, { updated: nowIso() }); }); this.emit({ type: 'rooms' }); }
  add(p) { const t = nowIso(), r = { id: newId('r'), kind: 'open', title: '', project: '', chatId: '', from: '', state: 'open', created: t, updated: t, ended: '', result: '', parts: [], ...p }; this.change(b => { b.rooms.unshift(r); }); this.emit({ type: 'rooms' }); return r; }
  // Golem was closed between two saves: the messages themselves are right, so they are counted again.
  heal() {
    for (const r of this.rooms()) { if (r.state !== 'open' || !r.parts.length) continue; const n = this.store.get(part(r.id, r.parts.length - 1), []).length, next = this.store.get(part(r.id, r.parts.length), []).length; if (n !== r.parts.at(-1) || next) this.change(b => { const x = b.rooms.find(y => y.id === r.id); x.parts[x.parts.length - 1] = n; if (next) x.parts.push(next); }); }
  }
  has(id) { return this.rooms().some(r => r.id === id); }
  // Messages by number, from the first to just before the last.
  slice(id, from, to) { const r = this.room(id), out = []; let start = 0; r.parts.forEach((n, i) => { if (start < to && start + n > from) out.push(...this.store.get(part(r.id, i), []).slice(Math.max(0, from - start), to - start)); start += n; }); return out; }
  count(r) { return r.parts.reduce((a, n) => a + n, 0); }
  side() { return this.rooms().find(r => r.id === SIDE) || this.add({ id: SIDE, kind: 'side', title: 'Not part of a project' }); }
  // A new, empty chat. One that is still empty is used again.
  fresh({ from = '' } = {}) { const r = this.rooms().find(x => x.kind === 'open' && !this.count(x)); if (r) { this.change(b => { b.rooms.find(x => x.id === r.id).from = from; }); this.emit({ type: 'rooms' }); return this.room(r.id); } return this.add({ from }); }
  ofProject(id) { return this.rooms().find(r => r.project === id); }
  // The chat in which something said in a conversation belongs. Null for a private chat, which is never written down.
  place(chatId) {
    if (!chatId) return this.side(); if (this.chats.secret.has(chatId)) return null; const c = this.store.get('chat-' + chatId); if (!c || c.private) return null; // a chat that is gone may have been a private one
    if (c.project) return this.forProject(c.project); return (c.room && this.rooms().find(r => r.id === c.room)) || this.side();
  }
  // A project from before the Group Chat gets its chat the first time something happens in it.
  forProject(id) { const r = this.ofProject(id); if (r) return r; let p; try { p = this.team.project(id); } catch { return this.side(); } return this.begin(p, true); }

  // ---- who is who ----
  // Each agent keeps one color for good, also when it is renamed or removed. A new one gets the first color that nobody has.
  meet() {
    const known = this.book().people, crew = this.team.list(), now = { ...Object.fromEntries(Object.entries(FIXED).slice(0, 2)), ...Object.fromEntries(crew.map(a => [a.id, { name: a.name, icon: a.icon, ...(a.outside ? { outside: true } : {}) }])), ...FIXED };
    const next = structuredClone(known), used = Object.values(known).map(p => p.color); for (const [id, p] of Object.entries(now)) next[id] = { ...p, color: next[id]?.color ?? this.free(used) };
    for (const id of Object.keys(next)) if (!now[id] && !id.startsWith('in-')) next[id].gone = true; if (JSON.stringify(next) !== JSON.stringify(known)) { this.change(b => { b.people = next; }); this.emit({ type: 'rooms' }); }
  }
  // With more names than colors, the least used one is shared, but never the owner's.
  free(used) { const n = Array(COLORS).fill(0); for (const c of used) n[c]++; let c = n.indexOf(0); if (c < 0) c = n.indexOf(Math.min(...n.slice(1)), 1); used.push(c); return c; }
  // An inbox of an agent, as somebody who writes and gets email.
  inbox({ id, email, name }) { const who = 'in-' + id, p = { name: name || email, icon: 'mail', email }; this.change(b => { b.people[who] = { ...p, color: b.people[who]?.color ?? this.free(Object.values(b.people).map(x => x.color)) }; }); return who; }
  // An agent the owner can write to: by id, or by "@name" at the start of the message.
  reach(text, to) {
    const all = [{ id: 'golem', name: 'Golem' }, ...this.team.list()]; if (to) { const a = all.find(x => x.id === to); if (!a) throw new Error('Golem cannot reach that one.'); return a.id; }
    const t = text.toLowerCase(); return all.flatMap(a => a.was ? [a, { id: a.id, name: a.was }] : [a]).sort((a, b) => b.name.length - a.name.length).find(a => t.startsWith('@' + a.name.toLowerCase()) && !/[\p{L}\p{N}]/u.test(t[a.name.length + 1] || ' '))?.id || (this.team.off(KNOWS) ? LEAD : KNOWS); // without a name it is for Chronos
  }

  // ---- writing a message down ----
  // key: the same event is written once, whatever happens. ref: what the message is about, such as an approval or a chat.
  tell(room, { from, to, kind = 'say', text, ref, key, t, outside = false }) {
    const r = room && this.rooms().find(x => x.id === (room.id || room)); if (!r) return null; let i = Math.max(0, r.parts.length - 1), rows = this.store.get(part(r.id, i), []);
    if (key && [...rows, ...(i ? this.store.get(part(r.id, i - 1), []) : [])].some(m => m.key === key)) return null;
    if (rows.length >= PART || (rows.length && r.size > PART_SIZE)) { i++; rows = []; r.size = 0; }
    const m = { id: newId('m'), n: this.count(r), t: t || nowIso(), from, to, kind, text: clip(redact(text).trim(), LONGEST) || '(no text)', ...(ref ? { ref } : {}), ...(outside ? { outside } : {}), ...(key ? { key } : {}) };
    this.store.set(part(r.id, i), [...rows, m]); this.change(b => { const x = b.rooms.find(y => y.id === r.id); x.parts[i] = rows.length + 1; x.size = (r.size || 0) + m.text.length; x.updated = nowIso(); if (!x.title && from === 'you') x.title = line(m.text, 60); });
    this.emit({ type: 'add', room: r.id, message: this.brief(m) }); return m;
  }
  brief({ key, ...m }) { return m.text.length > SHORT ? { ...m, text: clip(m.text, SHORT), long: m.text.length } : m; }

  // ---- reading ----
  // A page of messages: the newest, the ones before or after a number, or the ones around it.
  page(id, { before, after, around } = {}) {
    const r = this.room(id), all = this.count(r); let a = Math.max(0, (before ?? all) - PAGE), z = before ?? all; if (after !== undefined) { a = after + 1; z = Math.min(all, a + PAGE); } if (around !== undefined) { a = Math.max(0, around - PAGE / 2); z = Math.min(all, a + PAGE); }
    return { room: this.show(r), messages: this.slice(r.id, a, z).map(m => this.brief(m)), older: a > 0, newer: z < all };
  }
  message(id, mid) { const r = this.room(id); for (let i = r.parts.length - 1; i >= 0; i--) { const m = this.store.get(part(r.id, i), []).find(x => x.id === mid); if (m) return m.text; } throw new Error('That message is gone.'); }
  search(query) {
    const words = tokens(query), out = []; if (!words.length) return out;
    for (const r of this.rooms()) { const inTitle = words.every(w => r.title.toLowerCase().includes(w)), hits = []; for (let i = r.parts.length - 1; i >= 0 && hits.length < 5; i--) for (const m of this.store.get(part(r.id, i), []).reverse()) { const t = m.text.toLowerCase(); if (words.every(w => t.includes(w)) && hits.push({ n: m.n, from: m.from, to: m.to, t: m.t, text: clip(m.text.slice(Math.max(0, t.indexOf(words[0]) - 40)).replace(/\s+/g, ' '), 160) }) >= 5) break; } if (inTitle || hits.length) out.push({ room: this.show(r), hits }); if (out.length >= 40) break; }
    return out;
  }
  // Who is answering or working in it right now.
  busy(r) {
    const live = r.chatId && this.chats.live.has(r.chatId) && this.store.get('chat-' + r.chatId)?.messages.at(-1); const p = r.project && this.team.settings(r.project);
    return { talking: live ? live.to || (r.project ? this.team.lead(r.project) : LEAD) : '', working: p?.tasks?.filter(t => t.status === 'working').map(t => t.agent) || [], status: p?.status === 'stopped' && this.team.waits?.(r.project) ? 'code' : p?.status || '' };
  }
  show({ parts, size, ...r }) { return { ...r, title: r.title || 'New chat', count: parts.reduce((a, n) => a + n, 0), ...(r.from ? { fromTitle: this.rooms().find(x => x.id === r.from)?.title || '' } : {}), busy: r.state === 'open' ? this.busy(r) : { talking: '', working: [], status: '' } }; }
  view() { const { rooms, people } = this.book(); return { rooms: rooms.map(r => this.show(r)), people, offers: this.offers(), kinds: Object.fromEntries(this.offers().map(id => { const o = this.book().offers[id]; return [id, { code: !!o.code, research: !!o.research, title: o.title }]; })), orders: this.orders?.() || {} }; }

  // ---- the owner writes ----
  // An agent gets this message, what was said between the two of them here, and the results of the project. Never the whole chat.
  say(id, text, to = '') {
    const r = this.room(id), who = this.reach(text, to); if (who === 'eshu' || who === 'gidbot') { this.writable(r); if (this.team.off(who)) throw new Error(`${this.team.get(who).name} is switched off. Switch it on in its locker.`); this.crew[who](r, text.replace(new RegExp(`^@${this.team.get(who).name}[:,]?\\s*`, 'i'), '') || text); return { to: who }; }
    this.send(r, text, who).done.catch(() => {}); return { to: who };
  }
  writable(r) { if (r.state !== 'open') throw new Error('This chat is saved. Press Follow up to write about it.'); if (r.kind === 'side') throw new Error('This one is only for reading. Open another chat to write.');
  }
  send(room, text, who, more = {}) {
    const r = this.room(room.id); this.writable(r); if (who !== 'hermes') this.team.ready(this.team.leads(who) ? who : ''); let { chatId } = r;
    if (r.project) chatId = this.team.talk(r.project); else if (!chatId || !this.store.has('chat-' + chatId)) { const c = this.chats.create({ title: line(text, 48) || 'Group chat', agent: LEAD }); c.room = r.id; this.chats.put(c); chatId = c.id; }
    if (chatId !== r.chatId) this.change(b => { b.rooms.find(x => x.id === r.id).chatId = chatId; });
    const old = !r.project && r.from && this.rooms().find(x => x.id === r.from), sent = this.chats.send({ chatId, text, to: who, only: true, ...more, ...(old ? { material: [{ title: `The earlier group chat "${old.title}"`, text: [old.goal && 'What the owner wanted: ' + old.goal, old.result && 'Result: ' + old.result].filter(Boolean).join('\n\n') || 'It had no result.' }] } : {}) }); return sent;
  }
  // Chronos can only offer a project. What the owner sees here is word for word what Titan gets when they press the button.
  offers() { return Object.entries(this.book().offers || {}).filter(([, o]) => o.state === 'open' && this.rooms().some(r => r.id === o.room && r.state === 'open')).map(([id]) => id); }
  offer(chatId, { title, goal, outside = false, code = false, research = false }) {
    const r = this.place(chatId); if (!r || r.kind === 'side') throw new Error('The button only works in the Group Chat. Tell the owner to ask there.'); const id = newId('of'), o = { room: r.id, title: clip(redact(title), 80), goal: clip(redact(goal), 6000), outside, ...(code ? { code } : {}), ...(research ? { research } : {}), state: 'open', t: nowIso() };
    this.change(b => { b.offers ||= {}; for (const x of Object.values(b.offers)) if (x.room === r.id && x.state === 'open') x.state = 'replaced'; b.offers[id] = o; for (const k of Object.keys(b.offers).slice(0, -100)) delete b.offers[k]; }); this.tell(r, { from: KNOWS, to: 'you', kind: 'offer', text: research ? `We can research this together: ${o.title}\n\n${o.goal}` : `The team can do this: ${o.title}\n\n${o.goal}`, ref: { offer: id }, outside }); return id;
  }
  // code: the owner's choice who writes the code of it.
  start(id, code = '') {
    if (!this.offers().includes(id)) throw new Error('This offer is no longer open. Ask Chronos again.'); const o = this.book().offers[id], r = this.room(o.room); if (o.research) { this.change(b => { b.offers[id].state = 'started'; }); this.emit({ type: 'rooms' }); return { room: r.id, research: o.title }; } this.team.ready(DEV);
    this.change(b => { b.offers[id].state = 'started'; }); const p = this.team.start({ title: o.title, goal: o.goal, outside: o.outside, via: KNOWS, lead: DEV, code: o.code ? code || 'codebot' : '', chatId: r.kind === 'open' && this.store.has('chat-' + r.chatId) ? r.chatId : '' }); this.emit({ type: 'rooms' }); return { room: this.ofProject(p.id).id, project: p.id };
  }
  stop(id) { const r = this.room(id); if (r.chatId) this.chats.stop(r.chatId); }
  follow(id) { const r = this.room(id); if (r.state === 'open') throw new Error('This chat is still open.'); return this.show(this.fresh({ from: r.id })); }
  remove(id) {
    const r = this.room(id); if (r.project && r.state === 'open') throw new Error('Its project is not finished. Cancel the project first.'); r.parts.forEach((_, i) => this.store.delete(part(id, i)));
    this.change(b => { b.rooms = b.rooms.filter(x => x.id !== id); for (const [k, a] of Object.entries(b.asks)) if (a.room === id) delete b.asks[k]; for (const [k, o] of Object.entries(b.offers || {})) if (o.room === id) delete b.offers[k]; }); this.onRemove?.(id); if (r.kind === 'open' && r.chatId) this.chats.remove(r.chatId); this.audit.add({ actor: 'owner', action: 'Group chat deleted', target: r.title || 'New chat' }); this.emit({ type: 'rooms' });
  }

  // ---- what happens in a project ----
  // The chat in which the owner talked about it becomes the chat of the project. Any other project gets a new, empty one.
  begin(p, late = false) {
    const c = p.talkId && this.store.get('chat-' + p.talkId), open = c?.room && this.rooms().find(r => r.id === c.room && r.kind === 'open'), over = { done: 'done', cancelled: 'cancelled' }[p.status], to = { kind: 'project', project: p.id, title: p.title, goal: clip(redact(p.goal), 3000), chatId: p.talkId };
    if (open) { this.patch(open.id, to); return this.room(open.id); }
    const r = this.add({ ...to, ...(over && late ? { state: over, ended: p.updated, result: clip(redact(p.result), 3000) } : {}) }); if (late || p.grown) for (const m of c?.messages || []) this.said(r, c, m, m.t); return this.room(r.id);
  }
  end(id, state, result = '') { const r = this.ofProject(id); if (r) this.patch(r.id, { state, ended: nowIso(), result: clip(redact(result), 3000) }); this.emit({ type: 'ended', room: r?.id }); }
  // One line of a conversation with the owner.
  said(room, chat, m, t) {
    const who = m.role === 'user' ? m.to || chat.agent || 'golem' : m.agent || chat.agent || 'golem', made = [...(m.steps || []).filter(s => s.creation && s.status === 'done').map(s => s.creation), ...(m.creations || [])].map(c => c.title);
    if (m.role === 'user') return this.tell(room, { from: m.via || 'you', to: who, kind: m.via ? 'question' : m.mail ? 'email' : 'say', text: [m.text, m.images?.length && '[A picture]'].filter(Boolean).join('\n'), key: 'chat-' + m.id, t });
    const text = [m.text, made.length && 'Made: ' + [...new Set(made)].join(', '), m.stopped ? 'You stopped this answer.' : m.error && 'No answer: ' + m.error].filter(Boolean).join('\n\n'); return this.tell(room, { from: who, to: m.via || 'you', kind: m.error || m.stopped ? 'status' : m.via ? 'result' : m.mail ? 'email' : m.kind || 'say', text: text || 'Done.', outside: !!m.outside, key: 'chat-' + m.id, t });
  }
  // Events of the chats: only conversations with the owner in a project or in an open group chat count. Work inside a task stays there.
  heard(e) {
    if (e.type === 'end') { if (this.rooms().some(r => r.chatId === e.chatId)) this.emit({ type: 'rooms' }); return; } if (!['sent', 'done', 'add'].includes(e.type)) return;
    const c = this.store.get('chat-' + e.chatId); if (!c || c.private || !(c.talk || c.room)) return; const r = this.place(e.chatId); if (!r) return;
    if (e.type === 'sent' && e.again) this.tell(r, { from: 'you', to: e.message.to || c.agent || 'golem', kind: 'status', text: 'Try that again.' }); else this.said(r, c, e.message); this.emit({ type: 'rooms' });
  }
  // Events of the team, see Team.say().
  project(id, { type, text = '', ...m }) {
    const LEADER = this.team.lead(id);
    if (type === 'gone') { const r = this.ofProject(id); if (r) { this.tell(r, { from: 'you', to: LEADER, kind: 'stop', text: 'The project was deleted.' }); if (r.state === 'open') this.end(id, 'cancelled', 'The project was deleted.'); this.patch(r.id, { lost: true }); } return; }
    if (type === 'dropped') { const r = this.ofProject(id); if (r) { if (r.state === 'open') this.end(id, 'cancelled', 'It was never finished.'); this.patch(r.id, { lost: true }); } return; }
    if (type === 'begin') { const r = this.begin(this.team.project(id)), had = this.page(r.id).messages.some(x => x.text === m.goal?.trim()); const self = m.from === LEADER;
      if (m.via) { this.tell(r, { from: 'you', to: m.via, kind: 'start', text: `Yes, start the project "${r.title}".`, ref: { project: id } }); this.tell(r, { from: m.via, to: LEADER, kind: 'start', text: `Start the project "${r.title}". The owner pressed "Start project".\n\n${m.goal}`, ref: { project: id } }); return; }
      this.tell(r, { from: m.from, to: self ? 'you' : LEADER, kind: 'start', text: `${self ? 'I started' : 'Start'} the project "${r.title}".${had ? '' : '\n\n' + m.goal}`, ref: { project: id } }); return; }
    const r = this.forProject(id); if (['working', 'start'].includes(type) && r.state !== 'open') this.patch(r.id, { state: 'open', ended: '', result: '' }); if (type === 'working') return;
    if (type === 'saved') { this.end(id, m.state, text); return; } this.tell(r, { kind: type, text, ...m });
  }

  // ---- approvals ----
  asked(row) {
    const room = this.place(row.ref?.chatId); if (!room) return; const c = row.ref?.chatId && this.store.get('chat-' + row.ref.chatId), from = row.actionId === 'hermes_step' ? 'hermes' : row.who || c?.agent || 'golem';
    const via = !!this.crew.gate?.(row, room); this.change(b => { b.asks[row.id] = { room: room.id, from, ...(via ? { via } : {}) }; }); this.tell(room, { from, to: via && from !== 'gidbot' ? 'gidbot' : 'you', kind: 'approval', text: [`May I do this? ${row.title}`, row.summary !== row.title && row.summary, row.reason && row.reason + '.'].filter(Boolean).join('\n'), ref: { approval: row.id }, key: 'ask-' + row.id }); if (via) this.crew.decide(row, room);
  }
  closed(row, detail = '') {
    const ask = this.book().asks[row.id]; if (!ask) return; this.change(b => { delete b.asks[row.id]; }); const said = row.status === 'expired' ? ['golem', 'Nobody answered in time, so this did not happen.'] : detail === 'Stopped' ? ['golem', 'Stopped before there was an answer, so this did not happen.'] : ['you', ['approved', 'used'].includes(row.status) ? 'Yes, do it once.' : 'No.'];
    // With Gid Bot in between, the answer goes to it, and it tells the agent.
    const far = ask.via && ask.from !== 'gidbot', self = row.by === 'gidbot'; if (!self) this.tell(ask.room, { from: said[0], to: far ? 'gidbot' : ask.from, kind: 'approval', text: `${said[1]}${row.by === 'email' ? ' (by email)' : ''}\n${row.title}`, key: 'answer-' + row.id });
    if (far) this.tell(ask.room, { from: 'gidbot', to: ask.from, kind: 'approval', text: `${self ? 'Yes, do it once. ' + row.said : said[0] === 'golem' ? said[1] : ['approved', 'used'].includes(row.status) ? 'The owner said yes. Do it once.' : 'The owner said no.'}\n${row.title}`, key: 'passed-' + row.id }); this.crew.closed?.(row);
  }
  // Questions whose time ran out while nobody waited for them, for example after a restart.
  sweep() { const { asks } = this.book(), ids = Object.keys(asks); if (!ids.length) return; const open = new Set(this.permissions.pending().map(a => a.id)), saved = this.permissions.saved(); for (const id of ids) if (!open.has(id)) { const row = saved.find(a => a.id === id); this.closed({ id, title: row?.title || '', status: row && row.status !== 'waiting' ? row.status : 'expired' }); } }

  // ---- outside a chat of its own ----
  hermes(ctx, { prompt, answer, question, error }) {
    const room = this.place(ctx.ref?.chatId), who = ctx.who || 'golem'; if (!room) return; if (prompt) this.tell(room, { from: who, to: 'hermes', text: prompt }); else if (error) this.tell(room, { from: 'golem', to: who, kind: 'status', text: 'No answer from Hermes: ' + error }); else this.tell(room, { from: 'hermes', to: who, kind: question ? 'question' : 'result', text: question || answer });
  }
  // High John and a lead.
  consulted({ to = '', from = '', text = '', error = '', outside = false }) { this.tell(this.side(), to ? { from: 'golem', to, kind: 'question', text } : { from, to: 'golem', kind: error ? 'status' : 'result', text: error ? 'No answer: ' + error : text, outside }); }
  // Update requests: the lines of their history, with the whole prompt where one was handed over.
  update(job, [who, what, { to = '', text = '' } = {}]) {
    const id = { You: 'you', Golem: 'golem', 'High John': 'golem', Orchestrator: LEAD, Apollo: LEAD, Titan: DEV, CodeBot: 'codebot', ChatGPT: 'chatgpt' }[who]; if (!id) return; const said = clip(what, 1000);
    this.tell(this.side(), { from: id, to: to || ([LEAD, DEV, 'chatgpt'].includes(id) ? 'codebot' : DEV), kind: text ? 'task' : 'status', text: `Update request ${job.request}: ${said}${text ? '\n\n' + text : ''}`, ref: { open: 'requests/' + job.id } });
  }
  // An email from one of the owner's agent inboxes to another one. Email with other people is not agent talk.
  emailed(from, boxes, d) { const own = [...new Set([].concat(d.to || [], d.cc || []).map(a => (/<([^<>]+)>\s*$/.exec(a)?.[1] || a).trim().toLowerCase()))].map(a => boxes.find(b => b.email === a && b.id !== from.id)).filter(Boolean); for (const to of own) this.tell(this.side(), { from: this.inbox(from), to: this.inbox(to), kind: 'email', text: `${d.subject ? d.subject + '\n\n' : ''}${d.text || ''}` }); }
  // A lesson in the Classroom.
  taught(agent, m) { const [from, to] = { me: ['you', 'teacher'], teacher: ['teacher', agent], bot: [agent, 'teacher'] }[m.who] || []; if (from) this.tell(this.side(), { from, to, text: m.text, key: 'class-' + m.id, ref: { open: 'classroom/' + agent } }); }
}
module.exports = { GroupChat, COLORS, SIDE, PAGE, PART };
