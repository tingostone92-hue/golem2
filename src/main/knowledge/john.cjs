'use strict';
// High John's memory: the search over everything Golem keeps, his tool for it, and its page under Knowledge.
const { s } = require('../core/schema.cjs'), { Streams, STREAMS } = require('./streams.cjs'), { looksSecret } = require('../classroom/lessons.cjs');
function install({ core, on, ui }) {
  const st = core.streams = new Streams({ store: core.store, vault: core.vault, audit: core.audit, memory: core.memory, chats: core.chats, library: core.library, hub: core.hub, lessons: () => core.classroom.toSend(), groupchat: core.groupchat, team: core.team, calls: core.calls, texts: () => core.texts.book().log, cloud: core.supermemory, now: core.now });
  // What the owner said by text and on video calls, for Supermemory: one item for each call and for each day of texts, only the owner's words.
  core.supermemory.spoken = () => {
    const rows = [], done = t => +core.now() - Date.parse(t) > 180000, mine = list => list.filter(m => m.who === 'owner' && m.text && m.text.length <= 1500).map(m => m.text).join('\n'), say = (id, how, day, list) => { const text = mine(list), last = list.at(-1)?.t; if (text && done(last)) rows.push({ id, text: `On ${day} the owner said ${how}:\n${text}`, updated: last }); };
    for (const c of core.calls.list()) if (c.kind === 'video') say('call-' + c.id, `on a call with ${c.name}`, c.t.slice(0, 10), core.store.get('call-' + c.id, []));
    const days = new Map(); for (const m of core.texts.book().log) if (!m.call) { const d = m.t.slice(0, 10); if (!days.has(d)) days.set(d, []); days.get(d).push(m); } for (const [d, list] of days) say('text-' + d, 'in texts to High John', d, list); return rows;
  };
  core.chats.streams = st; core.texts.memo = () => st.away(); core.texts.learn = note => { if (!looksSecret(note)) core.memory.suggest(note, { type: 'chat', ref: 'texts' }); };
  core.actions.add({ id: 'look_back', title: 'Look back', about: 'Search everything Golem remembers in one go: saved memories, every earlier chat with you or another agent, projects, group chats, Classroom lessons, notes and documents, school and lists, calls, texts and Supermemory. Use it when the owner refers to something from before, or before you say that you do not know something about them. Use a few key words. sure: no means that the owner has not confirmed it.', scope: 'golem', level: 1, untrusted: true, only: ['golem'], use: ['chat'], input: s.obj({ query: s.str({ min: 2, max: 200 }), where: s.str({ enum: Object.keys(STREAMS), optional: true }) }), summary: i => i.query, run: async (i, { signal } = {}) => { const found = await st.look(i.query, { signal, where: i.where || '' }); return { note: found.length ? `${found.length === 1 ? '1 thing' : found.length + ' things'} found` : 'Nothing found', found }; } });
  // The copy for texts and calls follows at the next look, and at once when a switch was changed.
  st.listeners.add(() => { if (core.texts.on) core.texts.sync().catch(() => {}); ui.send('john-memory', true); });
  on('john-memory:get', s.none(), () => ({ ...st.describe(), helper: core.texts.on ? core.texts.describe().old ? 'old' : 'on' : '' }));
  on('john-memory:set', s.obj({ on: s.obj(Object.fromEntries(Object.keys(STREAMS).map(k => [k, s.bool({ optional: true })])), { optional: true }), private: s.bool({ optional: true }), away: s.bool({ optional: true }), cloud: s.bool({ optional: true }) }), v => { if (v.cloud && !core.supermemory.on) throw new Error('Connect Supermemory first, in the tab next to this one.'); const has = o => Object.fromEntries(Object.entries(o || {}).filter(([, x]) => x !== undefined)); const { on: some, ...rest } = v; st.set({ ...has(rest), on: has(some) }); return st.describe(); });
  on('john-memory:try', s.obj({ query: s.str({ min: 2, max: 200 }) }), ({ query }) => st.look(query, { limit: 12 }));
}
module.exports = { install };
