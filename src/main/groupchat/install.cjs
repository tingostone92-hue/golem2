'use strict';
const { s, id } = require('../core/schema.cjs'), { GroupChat } = require('./groupchat.cjs');
function install({ core, on, ui }) {
  const chat = core.groupchat = new GroupChat(core), byId = s.obj({ id: id() }), quiet = fn => (...a) => { try { return fn(...a); } catch { return undefined; } }; // writing something down must never stop the work itself
  // Every place where agents really hand something to each other tells the Group Chat about it.
  core.team.say = (p, m) => chat.project(p, m); core.team.toHermes = quiet((ctx, v) => chat.hermes(ctx, v)); core.team.listeners.add(() => chat.meet()); core.hermes.listeners.add(() => chat.meet()); core.chats.listeners.add(quiet(e => chat.heard(e)));
  core.permissions.watchers.add((what, row, detail) => what === 'asked' ? chat.asked(row) : chat.closed(row, detail)); core.workshop.heard = (job, l) => chat.update(job, l); core.agentMail.onSent = (from, boxes, d) => chat.emailed(from, boxes, d); core.classroom.heard = (agent, m) => chat.taught(agent, m);
  for (const p of core.team.woken) core.team.tell(p, { type: 'status', from: 'golem', to: 'orchestrator', text: 'Golem was closed while the team was working, so the work stopped.' });
  core.addJob('group chat', 1, () => chat.sweep());
  // New messages and the list of chats go to the window together, a few times a second at most.
  let timer = null, fresh = []; chat.listeners.add(e => { if (e.type === 'add') fresh.push({ room: e.room, message: e.message }); timer ||= setTimeout(() => { timer = null; const added = fresh.slice(-300); fresh = []; if (!core.sentry.locked) ui.send('groupchat', { ...chat.view(), added }); }, 60); });
  const num = s.num({ int: true, min: 0, max: 1e9, optional: true });
  on('groupchat:get', s.none(), () => chat.view()); on('groupchat:page', s.obj({ id: id(), before: num, after: num, around: num }), v => chat.page(v.id, v)); on('groupchat:message', s.obj({ room: id(), id: id() }), v => chat.message(v.room, v.id)); on('groupchat:search', s.obj({ query: s.str({ max: 200 }) }), v => chat.search(v.query));
  on('groupchat:say', s.obj({ id: id(), text: s.str({ min: 1, max: 20000 }), to: s.str({ max: 80, optional: true }) }), v => chat.say(v.id, v.text, v.to)); on('groupchat:stop', byId, v => chat.stop(v.id)); on('groupchat:new', s.none(), () => chat.show(chat.fresh())); on('groupchat:follow', byId, v => chat.follow(v.id)); on('groupchat:delete', byId, v => chat.remove(v.id));
}
module.exports = { install };
