'use strict';
const { s, id } = require('../core/schema.cjs'), { Creations, KINDS, LIMIT, shown, ref } = require('./creations.cjs'), { Fixes } = require('./fixes.cjs');
function install({ core, on, ui }) {
  const made = core.creations = core.chats.creations = new Creations(core), G = { scope: 'golem', level: 1, use: ['chat', 'automation'] }, byId = s.obj({ id: id() }), TEXT = o => s.str({ min: 1, max: LIMIT, trim: false, ...o });
  let timer = null; made.listeners.add(() => { clearTimeout(timer); timer = setTimeout(() => { if (!core.sentry.locked) ui.send('creations', made.list({ hidden: true })); }, 60); });
  const back = (c, note) => { const r = ref(made.row(c)); return { note, creation: r, tell: 'The owner sees it next to the chat. Do not repeat its text; say in a sentence or two what it is.' }; };
  // A page somebody else had a hand in stays marked, so reading it later makes changes ask first again.
  const read = c => ({ note: c.title, id: c.id, title: c.title, kind: c.kind, version: c.version, text: c.text, ...(c.outside ? { outsideAuthor: true } : {}) });
  core.actions.add({ id: 'make_creation', title: 'Make a creation', ...G, about: 'Make something the owner will keep, use or change, and show it next to the chat. Use it for documents and notes longer than about 15 lines, any real piece of code, small web pages, games, quizzes and tools, and pictures or diagrams as SVG. Not for short answers. kind "document" is Markdown. kind "code" needs a language. kind "page" is one complete HTML file with its own CSS and JavaScript inside; it runs without internet, so no outside scripts, fonts or pictures, and no alert(). kind "picture" is SVG. Always write the complete thing, never "rest stays the same".',
    input: s.obj({ title: s.str({ min: 1, max: 100, description: 'Short name' }), kind: s.str({ enum: KINDS }), language: s.str({ max: 30, optional: true, description: 'Only for code, such as python or lua' }), content: TEXT({ description: 'The complete text or code' }) }), summary: i => i.title,
    run: (i, ctx) => { const from = ctx.ref?.chatId, chat = from ? core.chats.get(from) : null, who = ctx.who || chat?.agent || ''; return back(made.add({ title: i.title, kind: i.kind, language: i.language || '', text: i.content, by: who || 'golem', agent: who, chatId: from || '', project: chat?.project || '', hidden: !!chat?.private, outside: !!ctx.tainted }), 'Made'); } })
    .add({ id: 'change_creation', title: 'Change a creation', ...G, about: 'Change something that was made before. It becomes the next version and the older ones are kept. For small changes give edits: exact pieces of the current text, each found only once, and what replaces them. For bigger changes give the complete new content.',
      input: s.obj({ id: id({ description: 'Its id, such as cr_...' }), title: s.str({ max: 100, optional: true, description: 'Only to rename it' }), edits: s.arr(s.obj({ find: TEXT({ description: 'Exact text that is in it once' }), replace: s.str({ max: LIMIT, trim: false }) }), { max: 40, optional: true }), content: TEXT({ optional: true, description: 'The complete new text, instead of edits' }) }), summary: i => made.at(i.id).title,
      run: (i, ctx) => { const more = { by: ctx.who || (ctx.ref?.chatId && core.chats.get(ctx.ref.chatId).agent) || 'golem', outside: !!ctx.tainted, title: i.title || '' }; if (i.content) return back(made.save(i.id, i.content, more), 'Changed'); if (i.edits?.length) return back(made.change(i.id, i.edits, more), 'Changed'); if (i.title) return back(made.rename(i.id, i.title), 'Renamed'); throw new Error('Say what to change: edits, or the complete new content.'); } })
    .add({ id: 'read_creation', title: 'Read a creation', ...G, about: 'Read the current text of something that was made before.', input: byId, summary: i => made.at(i.id).title, run: i => read(made.at(i.id)) })
    .add({ id: 'list_creations', title: 'Look through creations', ...G, about: 'Find things that were made before, in any chat: documents, code, pages and pictures. Gives ids for read_creation and change_creation.', input: s.obj({ words: s.str({ max: 200, optional: true, description: 'Words in the name or kind. Leave out for the newest.' }) }), summary: i => i.words || 'newest', run: i => ({ creations: made.find(i.words).slice(0, 30).map(c => ({ id: c.id, title: c.title, kind: c.kind, language: c.language, version: c.version, updated: c.updated })) }) });
  on('creations:list', s.none(), () => made.list({ hidden: true }));
  on('creations:get', s.obj({ id: id(), version: s.num({ int: true, min: 0, max: 1e6, optional: true }) }), v => { const c = made.get(v.id); return { ...made.at(v.id, v.version), versions: c.versions.map(({ n, t, by }) => ({ n, t, by })), hasChat: !!c.chatId && (core.chats.secret.has(c.chatId) || core.store.has('chat-' + c.chatId)) }; });
  on('creations:save', s.obj({ id: id(), text: TEXT() }), v => ref(made.row(made.save(v.id, v.text))));
  on('creations:rename', s.obj({ id: id(), title: s.str({ min: 1, max: 100 }) }), v => { made.rename(v.id, v.title); }); on('creations:remove', byId, v => made.remove(v.id));
  on('creations:download', s.obj({ id: id(), version: s.num({ int: true, min: 0, max: 1e6, optional: true }) }), v => { const f = made.file(v.id, v.version); return ui.save(f.name, Buffer.from(f.text, 'utf8')); });
  // ---- fixed by Claude ----
  const fixes = core.fixes = core.chats.fixes = new Fixes({ store: core.store, ai: core.ai, audit: core.audit, creations: made });
  on('fixes:copy', s.obj({ id: id(), problem: s.str({ max: 3000, optional: true }) }), v => fixes.handover(v)); on('fixes:paste', s.obj({ id: id({ optional: true }), text: s.str({ min: 1, max: LIMIT * 2, trim: false }) }), v => fixes.paste(v));
  on('fixes:learn', s.obj({ id: id(), from: s.num({ int: true, min: 0, max: 1e6 }), words: s.str({ max: LIMIT * 2, trim: false }) }), v => fixes.learn(v)); on('fixes:notes', s.none(), () => fixes.notes()); on('fixes:forget', byId, v => fixes.forget(v.id));
  core.shownCreation = (cid, n) => shown(made.at(cid, n));
  // Once: code in the chats from before Golem 4.6.
  core.addJob('older code', 1440, () => {
    if (core.store.get('creations-info', {}).swept) return; for (const row of core.chats.index()) { const chat = core.store.get('chat-' + row.id); for (const m of chat?.messages || []) if (m.role === 'assistant' && m.text) try { made.collect(chat, m, { outside: true }); } catch { /* one odd chat must not stop the rest */ } }
    core.store.set('creations-info', { swept: true });
  });
}
module.exports = { install };
