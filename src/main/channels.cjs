'use strict';
// Every message the window may send. ui holds the few things that need Electron (dialogs, opening links).
const { s, id } = require('./core/schema.cjs');
const { SHAPE } = require('./core/prefs.cjs');
const { SCOPES } = require('./core/permissions.cjs');
const { PAGES } = require('./core/windows-pages.cjs');
const pdf = require('./knowledge/pdf-text.cjs');
const IMAGE = s.str({ max: 12_000_000, pattern: /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/ });
const bytes = max => ({ kind: 'bytes', optional: false, check(v, p) { if (!(v instanceof ArrayBuffer) && !ArrayBuffer.isView(v)) throw new Error(p + ' must be a file'); if (v.byteLength > max) throw new Error('That file is too large.'); return v instanceof ArrayBuffer ? Buffer.from(v) : Buffer.from(v.buffer, v.byteOffset, v.byteLength); }, json: () => ({}) });

function register(ipc, core, ui) {
  const { prefs, ai, permissions, chats, notices, sentry, store, audit, memory, records, files, backups } = core;
  const none = s.none(), byId = s.obj({ id: id() }), asks = new Map();
  // While Sentry is up nothing private leaves the main process.
  const on = (channel, schema, fn, open = false) => ipc.on(channel, schema, (input, event) => { if (!open && sentry.locked) throw Object.assign(new Error('Golem is locked.'), { code: 'locked' }); return fn(input, event); });
  const meta = () => store.get('meta', {});

  on('app:state', none, () => sentry.locked ? { locked: true, sentry: sentry.describe(), app: ui.about(), look: (({ theme, accent, glass, textSize, reduceMotion }) => ({ theme, accent, glass, textSize, reduceMotion }))(prefs.get()) }
    : { locked: false, sentry: sentry.describe(), app: ui.about(), prefs: prefs.get(), ai: ai.describe(), permissions: permissions.describe(), approvals: permissions.pending(), chats: chats.list(), notices: notices.list().slice(0, 100), meta: meta(), problems: store.problems, today: store.get('today', null), time: store.get('time-tracking', { appSeconds: 0, agentSeconds: 0 }), pendingMemories: memory.list({ status: 'pending' }).length }, true);
  on('app:open', s.obj({ url: s.str({ max: 2000, pattern: /^https:\/\// }) }), ({ url }) => ui.openLink(url));
  on('tools:list', none, () => ({ tools: core.actions.list().filter(a => a.use.includes('chat')).map(({ id, title, about, scope, level }) => ({ id, title, about, scope, level })), windows: ui.windowsPages ? PAGES : [] }));
  on('windows:open', s.obj({ id: s.str({ enum: PAGES.map(p => p.id) }) }), ({ id }) => ui.windowsPages?.(id));
  on('app:setup-done', none, () => prefs.set({ setupDone: true }));
  on('app:folder', none, () => ui.openFolder());
  on('prefs:set', SHAPE, patch => prefs.set(patch));

  on('chats:list', none, () => chats.list());
  on('chats:get', byId, ({ id }) => chats.get(id));
  on('chats:send', s.obj({ chatId: id({ optional: true }), text: s.str({ max: 60000 }), images: s.arr(IMAGE, { max: 6, optional: true }), isPrivate: s.bool({ optional: true }), agent: id({ optional: true }), to: id({ optional: true }), source: s.str({ enum: ['normal', 'browser'], optional: true }), browserSessionId: s.str({ max: 80, optional: true }) }), input => { if (input.to && input.chatId && core.team && !chats.get(input.chatId).project) core.team.loopIn(input.chatId, input.to); const r = chats.send(input); r.done.catch(() => {}); return r.chat; });
  on('browser:open', s.obj({ url: s.str({ max: 2500, optional: true }) }), ({ url }) => ui.browser.start(url || ''));
  on('browser:state', none, () => ui.browser.state());
  on('browser:logs', none, () => ui.browser.logs());
  on('browser:navigate', s.obj({ url: s.str({ max: 2500 }), id: id({ optional: true }) }), ({ url, id }) => ui.browser.navigate(url, id));
  on('browser:tab-new', s.obj({ url: s.str({ max: 2500, optional: true }) }), ({ url }) => { ui.browser.addTab(url); return ui.browser.state(); });
  on('browser:tab-select', byId, ({ id }) => ui.browser.select(id));
  on('browser:tab-close', s.obj({ id: id({ optional: true }) }), ({ id }) => ui.browser.closeTab(id));
  on('browser:back', none, () => ui.browser.back());
  on('browser:forward', none, () => ui.browser.forward());
  on('browser:reload', none, () => ui.browser.reload());
  on('browser:stop', none, () => ui.browser.stop());
  on('browser:next', s.obj({ back: s.bool({ optional: true }) }), ({ back }) => ui.browser.next(back ? -1 : 1));
  on('browser:outside', none, () => ui.browser.outside());
  on('browser:picture', none, () => ui.browser.picture());
  on('browser:bounds', s.obj({ x: s.num({ min: 0, max: 10000 }), y: s.num({ min: 0, max: 10000 }), width: s.num({ min: 0, max: 10000 }), height: s.num({ min: 0, max: 10000 }), visible: s.bool({ optional: true }) }), bounds => ui.browser.place(bounds));
  on('browser:accounts', none, () => ui.browser.accounts());
  on('browser:account-add', s.obj({ name: s.str({ min: 1, max: 120 }) }), ({ name }) => ui.browser.addAccount(name));
  on('browser:account-rename', s.obj({ id: id(), name: s.str({ min: 1, max: 120 }) }), ({ id, name }) => ui.browser.renameAccount(id, name));
  on('browser:account-use', byId, ({ id }) => ui.browser.useAccount(id));
  on('browser:account-sign-in', byId, ({ id }) => ui.browser.signIn(id));
  on('browser:account-sign-out', byId, ({ id }) => ui.browser.signOut(id));
  on('browser:account-remove', byId, ({ id }) => ui.browser.removeAccount(id));
  // A question next to the page. page: the agent also gets what is in the open tab, for this one answer. It counts as text from outside, so it
  // can never give orders and every change asks first. It is not kept in the chat.
  on('browser:ask', s.obj({ text: s.str({ min: 1, max: 20000 }), chatId: id({ optional: true }), agent: s.str({ enum: ['researcher', 'chronos', 'orchestrator'], optional: true }), page: s.bool({ optional: true }) }), async ({ text, chatId, agent = 'orchestrator', page }) => {
    if (!ui.browser.sessionRow) throw new Error('Start a browser session first.');
    const seen = page ? await ui.browser.read() : null, sessionId = ui.browser.sessionRow?.id; if (!sessionId) throw new Error('Start a browser session first.');
    const name = seen && `The page open in the browser, ${seen.title} (${seen.url.slice(0, 300)})${seen.picked ? ', the part the owner selected' : seen.part ? ', the part around what the owner sees' : ''}`, material = seen ? [{ kind: 'web', title: name, text: seen.private ? 'This is a sign-in page, so Golem does not read it.' : seen.text || (seen.picture ? 'The page has no text that can be read. The picture shows what the owner sees of it.' : 'Nothing on this page could be read.') }] : [];
    const result = chats.send({ chatId: chatId || ui.browser.sessionRow.chatId || undefined, text, agent, to: agent, source: 'browser', browserSessionId: sessionId, material, glance: seen?.picture ? [seen.picture] : [], beside: seen?.host || '' });
    ui.browser.linkChat(result.chat.id); result.done.catch(() => {});
    return { chatId: result.chat.id, saw: seen && !seen.private && (seen.text || seen.picture) ? seen.title : '' };
  });
  on('browser:deploy', s.obj({ text: s.str({ min: 3, max: 5000 }), agent: s.str({ enum: ['assignment-bot', 'calendar-bot', 'gradebot', 'rubric-chaser', 'progress-report-bot'] }) }), ({ text, agent }) => {
    if (!ui.browser.sessionRow) throw new Error('Start a browser session first.');
    const specialist = core.team.worker(agent), title = text.replace(/\s+/g, ' ').slice(0, 80) || 'Browser mission';
    const project = core.team.open({ title, goal: text, members: [agent], by: 'browser' });
    core.team.give(project.id, [{ agent, title: specialist.name + ': ' + title, brief: text }], { who: 'orchestrator' });
    ui.browser.linkChat(project.talkId);
    return { chatId: project.talkId, agentName: specialist.name, projectId: project.id };
  });
  on('browser:end', none, () => ui.browser.end());
  on('anansi:get', none, () => core.anansi.status());
  on('anansi:choose', none, () => core.anansi.choose());
  on('anansi:open', none, () => core.anansi.open());
  on('anansi:sync', none, () => core.anansi.sync());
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
  on('ai:test', none, async () => { const r = await ai.chat([{ role: 'user', content: 'Reply with the single word: ready' }], { timeout: 45000, from: 'Testing the key' }); return { text: r.text.slice(0, 200) }; });
  // One-off requests from Golem's own screens, such as rewriting a draft. No tools, nothing saved.
  on('ai:ask', s.obj({ id: id(), prompt: s.str({ max: 200000 }), system: s.str({ max: 20000, optional: true }), image: s.str({ max: 12_000_000, optional: true }), json: s.bool({ optional: true }) }), async ({ id, prompt, system, image, json }) => {
    const ctl = new AbortController(); asks.set(id, ctl);
    try {
      const messages = [{ role: 'system', content: chats.system() + (system ? '\n\nThis request comes from one of Golem\'s own screens:\n' + system : '') }, { role: 'user', content: prompt, ...(image ? { images: [IMAGE.check(image, 'image')] } : {}) }];
      const r = await ai.chat(messages, { json, from: 'Helping you write', signal: ctl.signal, onText: text => ui.send('ask', { id, text }) }); return { text: r.text };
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
  on('notices:act', s.obj({ id: id({ max: 200, pattern: /^[\w.:|-]+$/ }), act: s.str({ enum: ['done', 'snooze', 'do', 'later', 'open', 'dismiss', 'push', 'drop', 'turned_in', 'not_yet', 'finished', 'on_track', 'behind'] }) }), ({ id, act }) => core.actOnNotice(id, act));

  on('memory:list', none, () => ({ items: memory.list({ status: 'any' }).filter(m => m.status !== 'rejected'), review: memory.review() }));
  on('memory:add', s.obj({ text: s.str({ min: 1, max: 500 }), kind: s.str({ enum: ['personal', 'system'], optional: true }) }), ({ text, kind }) => memory.add(text, { kind }));
  on('memory:edit', s.obj({ id: id(), text: s.str({ min: 1, max: 500, optional: true }), kind: s.str({ enum: ['personal', 'system'], optional: true }), importance: s.num({ int: true, min: 1, max: 3, optional: true }), expires: s.str({ max: 10, pattern: /^\d{4}-\d{2}-\d{2}$/, optional: true }) }), ({ id, ...patch }) => memory.edit(id, patch));
  on('memory:act', s.obj({ id: id(), act: s.str({ enum: ['accept', 'reject', 'archive', 'remove', 'restore'] }), text: s.str({ max: 500, optional: true }) }), ({ id, act, text }) => memory[act](id, act === 'accept' ? text : undefined));
  on('memory:revert', s.obj({ id: id(), at: s.str({ max: 40 }) }), ({ id, at }) => memory.revert(id, at));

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
