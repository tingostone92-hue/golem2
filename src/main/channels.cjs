'use strict';
// Every message the window may send. ui holds the few things that need Electron (dialogs, opening links).
const { s, id } = require('./core/schema.cjs');
const { SHAPE } = require('./core/prefs.cjs');
const { SCOPES } = require('./core/permissions.cjs');
const pdf = require('./knowledge/pdf-text.cjs');
const IMAGE = s.str({ max: 12_000_000, pattern: /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/ });
const bytes = max => ({ kind: 'bytes', optional: false, check(v, p) { if (!(v instanceof ArrayBuffer) && !ArrayBuffer.isView(v)) throw new Error(p + ' must be a file'); if (v.byteLength > max) throw new Error('That file is too large.'); return v instanceof ArrayBuffer ? Buffer.from(v) : Buffer.from(v.buffer, v.byteOffset, v.byteLength); }, json: () => ({}) });
const TEXT_KEYS = ['golem.memory', 'golem.system.memory', 'golem.device', 'golem.studio.v1', 'golem.studio.prefs.v1'];

function register(ipc, core, ui) {
  const { prefs, ai, permissions, chats, notices, sentry, store, audit, memory, records, files, backups } = core;
  const none = s.none(), byId = s.obj({ id: id() }), asks = new Map();
  // While Sentry is up nothing private leaves the main process.
  const on = (channel, schema, fn, open = false) => ipc.on(channel, schema, (input, event) => { if (!open && sentry.locked) throw Object.assign(new Error('Golem is locked.'), { code: 'locked' }); return fn(input, event); });
  const meta = () => store.get('meta', {});

  on('app:state', none, () => sentry.locked ? { locked: true, sentry: sentry.describe(), app: ui.about(), look: (({ theme, accent, textSize, reduceMotion }) => ({ theme, accent, textSize, reduceMotion }))(prefs.get()) }
    : { locked: false, sentry: sentry.describe(), app: ui.about(), prefs: prefs.get(), ai: ai.describe(), permissions: permissions.describe(), approvals: permissions.pending(), chats: chats.list(), notices: notices.list().slice(0, 100), meta: meta(), problems: store.problems, today: store.get('today', null), pendingMemories: memory.list({ status: 'pending' }).length }, true);
  on('app:open', s.obj({ url: s.str({ max: 2000, pattern: /^https:\/\// }) }), ({ url }) => ui.openLink(url));
  on('app:setup-done', none, () => prefs.set({ setupDone: true }));
  on('app:folder', none, () => ui.openFolder());
  on('prefs:set', SHAPE, patch => prefs.set(patch));

  on('chats:list', none, () => chats.list());
  on('chats:get', byId, ({ id }) => chats.get(id));
  on('chats:send', s.obj({ chatId: id({ optional: true }), text: s.str({ max: 60000 }), images: s.arr(IMAGE, { max: 6, optional: true }), isPrivate: s.bool({ optional: true }) }), input => { const r = chats.send(input); r.done.catch(() => {}); return r.chat; });
  on('chats:retry', byId, ({ id }) => { const r = chats.retry(id); r.done.catch(() => {}); return r.chat; });
  on('chats:stop', byId, ({ id }) => chats.stop(id));
  on('chats:rename', s.obj({ id: id(), title: s.str({ min: 1, max: 80 }) }), ({ id, title }) => chats.rename(id, title));
  on('chats:pin', s.obj({ id: id(), pinned: s.bool() }), ({ id, pinned }) => chats.pin(id, pinned));
  on('chats:delete', byId, ({ id }) => chats.remove(id));
  on('chats:search', s.obj({ query: s.str({ max: 200 }) }), ({ query }) => chats.search(query));

  on('ai:describe', none, () => ai.describe());
  on('ai:save', s.obj({ provider: s.str({ max: 20, optional: true }), model: s.str({ max: 120, optional: true }), base: s.str({ max: 300, optional: true }), privateMode: s.bool({ optional: true }) }), v => { ai.save(v); return ai.describe(); });
  on('ai:key', s.obj({ provider: s.str({ max: 20 }), key: s.str({ max: 400 }) }), ({ provider, key }) => { ai.setKey(provider, key); return ai.describe(); });
  on('ai:models', none, () => ai.models());
  on('ai:test', none, async () => { const r = await ai.chat([{ role: 'user', content: 'Reply with the single word: ready' }], { timeout: 45000 }); return { text: r.text.slice(0, 200) }; });
  // One-off requests from the Golem 2 screens (Krillion, Workspace). No tools, nothing saved.
  on('ai:ask', s.obj({ id: id(), prompt: s.str({ max: 200000 }), system: s.str({ max: 20000, optional: true }), image: s.str({ max: 12_000_000, optional: true }), json: s.bool({ optional: true }) }), async ({ id, prompt, system, image, json }) => {
    const ctl = new AbortController(); asks.set(id, ctl);
    try {
      const messages = [{ role: 'system', content: chats.system() + (system ? '\n\nThis request comes from one of Golem\'s own screens:\n' + system : '') }, { role: 'user', content: prompt, ...(image ? { images: [IMAGE.check(image, 'image')] } : {}) }];
      const r = await ai.chat(messages, { json, signal: ctl.signal, onText: text => ui.send('ask', { id, text }) }); return { text: r.text };
    } finally { asks.delete(id); }
  });
  on('ai:ask-stop', byId, ({ id }) => { asks.get(id)?.abort(Object.assign(new Error('Stopped.'), { name: 'AbortError' })); });

  on('permissions:level', s.obj({ scope: s.str({ enum: Object.keys(SCOPES) }), level: s.num({ int: true, min: 0, max: 4 }) }), ({ scope, level }) => { permissions.setLevel(scope, level); return permissions.describe(); });
  on('permissions:pause', s.obj({ paused: s.bool() }), ({ paused }) => { permissions.setPaused(paused); if (paused) core.stopEverything('Golem was paused'); return permissions.describe(); });
  on('approvals:answer', s.obj({ id: id(), yes: s.bool() }), ({ id, yes }) => core.answerApproval(id, yes));
  on('audit:list', s.obj({ query: s.str({ max: 100, optional: true }), actor: s.str({ max: 20, optional: true }), limit: s.num({ int: true, min: 1, max: 1000, optional: true }) }), q => audit.list(q));
  on('undo:list', none, () => records.undoable());
  on('undo:run', byId, ({ id }) => records.undo(id));
  on('notices:read', byId, ({ id }) => notices.read(id));
  on('notices:clear', none, () => notices.clear());
  on('notices:act', s.obj({ id: id({ max: 200, pattern: /^[\w.:|-]+$/ }), act: s.str({ enum: ['done', 'snooze', 'do', 'later'] }) }), async ({ id, act }) => {
    const n = notices.list().find(x => x.id === id); if (!n) return undefined; if (act === 'later') { notices.snooze(id, 60); return undefined; }
    if (act === 'do') { if (!n.proposal || n.taken) throw new Error('That suggestion is gone.'); const r = await core.actions.execute(n.proposal.action, n.proposal.input, { actor: 'owner' }); if (r.status !== 'done') throw new Error(r.message); store.update('notices', [], rows => { const x = rows.find(y => y.id === id); if (x) x.taken = true; }); notices.read(id); return { note: r.result.note, undo: r.result.undo }; }
    if (n.ref?.task) core.reminders.answer(n.ref, act); notices.read(id); return undefined;
  });

  on('memory:list', none, () => ({ items: memory.list({ status: 'any' }).filter(m => m.status !== 'rejected'), review: memory.review() }));
  on('memory:add', s.obj({ text: s.str({ min: 1, max: 500 }), kind: s.str({ enum: ['personal', 'system'], optional: true }) }), ({ text, kind }) => memory.add(text, { kind }));
  on('memory:edit', s.obj({ id: id(), text: s.str({ min: 1, max: 500, optional: true }), kind: s.str({ enum: ['personal', 'system'], optional: true }), importance: s.num({ int: true, min: 1, max: 3, optional: true }), expires: s.str({ max: 10, pattern: /^\d{4}-\d{2}-\d{2}$/, optional: true }) }), ({ id, ...patch }) => memory.edit(id, patch));
  on('memory:act', s.obj({ id: id(), act: s.str({ enum: ['accept', 'reject', 'archive', 'remove', 'restore'] }), text: s.str({ max: 500, optional: true }) }), ({ id, act, text }) => memory[act](id, act === 'accept' ? text : undefined));
  on('memory:revert', s.obj({ id: id(), at: s.str({ max: 40 }) }), ({ id, at }) => memory.revert(id, at));

  on('legacy:load', none, () => ({ app: store.get('app', null), texts: { ...store.get('legacy', {}), 'golem.memory': memory.text('personal'), 'golem.system.memory': memory.text('system') }, ext: store.get('ext', {}) }));
  on('legacy:save', s.any({ maxJson: 30_000_000 }), part => { records.save(part); });
  on('legacy:text', s.obj({ key: s.str({ enum: TEXT_KEYS }), value: s.str({ max: 20_000_000, trim: false }) }), ({ key, value }) => { if (key === 'golem.memory') memory.saveLines('personal', value); else if (key === 'golem.system.memory') memory.saveLines('system', value); else store.update('legacy', {}, l => { l[key] = value; }); });
  on('legacy:today', s.any({ maxJson: 400_000 }), snap => { store.set('today', snap); });

  on('files:add', s.obj({ name: s.str({ max: 260 }), type: s.str({ max: 120, optional: true }), data: bytes(200 * 1024 * 1024) }), f => files.add(f));
  on('files:save-as', byId, ({ id }) => ui.save(files.info(id).name, files.read(id)));
  on('files:remove', byId, ({ id }) => files.remove(id));
  on('files:pdf-text', s.obj({ data: bytes(10_000_000) }), ({ data }) => pdf.extract(data));
  on('files:save-text', s.obj({ name: s.str({ min: 1, max: 160 }), text: s.str({ max: 50_000_000, trim: false }) }), ({ name, text }) => ui.save(name, Buffer.from(text, 'utf8')));

  on('backups:list', none, () => backups.list());
  on('backups:now', none, () => { const name = backups.auto('manual'); audit.add({ actor: 'owner', action: 'Backup made' }); return name; });
  on('backups:export', s.obj({ passphrase: s.str({ min: 10, max: 200, trim: false }) }), async ({ passphrase }) => { const done = await ui.save(`golem-backup-${new Date().toISOString().slice(0, 10)}.golembackup`, await backups.exportTo(passphrase)); if (done) audit.add({ actor: 'owner', action: 'Backup exported' }); return done; });
  on('backups:import', s.obj({ passphrase: s.str({ min: 1, max: 200, trim: false }) }), async ({ passphrase }) => { const f = await ui.pick([{ name: 'Golem backup', extensions: ['golembackup'] }]); if (!f) return false; const n = backups.restore(await backups.readExport(f.data, passphrase)); audit.add({ actor: 'owner', action: 'Backup restored', detail: n + ' collections' }); ui.reload(); return true; });
  on('backups:restore', s.obj({ name: s.str({ max: 120 }) }), ({ name }) => { const n = backups.restore(backups.readAuto(name)); audit.add({ actor: 'owner', action: 'Backup restored', detail: n + ' collections' }); ui.reload(); return true; });
  on('backups:delete', s.obj({ name: s.str({ max: 120 }) }), ({ name }) => { backups.remove(name); audit.add({ actor: 'owner', action: 'Backup deleted' }); });
  on('upgrade:remove-old', none, () => ui.removeOldCopies());

  on('sentry:lock', none, () => { sentry.lock(); core.stopForLock(); ui.reload(); });
  on('sentry:unlock', s.obj({ pin: s.str({ max: 24 }) }), ({ pin }) => sentry.unlock(pin), true);
  on('sentry:pin', s.obj({ pin: s.str({ max: 24 }), old: s.str({ max: 24, optional: true }) }), async ({ pin, old }) => { await sentry.setPin(pin, old); return sentry.describe(); });
  on('sentry:auto', s.obj({ minutes: s.num({ int: true, min: 0, max: 240 }) }), ({ minutes }) => { sentry.setAuto(minutes); return sentry.describe(); });
  return { on };
}
module.exports = { register };
