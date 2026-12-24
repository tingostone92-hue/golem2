'use strict';
const { s, id } = require('../core/schema.cjs'), { Classroom, ABOUT_REQUESTS } = require('./class.cjs'), { giveStarter } = require('./starter.cjs');
function install({ core, on, ui }) {
  const room = core.classroom = core.team.classroom = core.supermemory.classroom = new Classroom(core), byAgent = s.obj({ agent: id() }), byId = s.obj({ id: id() });
  // Many small steps in a row become one message to the window. While Golem is locked nothing is sent.
  let timer = null; const live = new Set(); let list = false;
  const tell = () => { timer = null; if (core.sentry.locked) { live.clear(); return; } if (list) { list = false; ui.send('classroom', room.list()); } for (const agent of live) { const r = room.live.get(agent); if (r) ui.send('classroom-live', { agent, kind: r.kind, who: r.who, by: r.by || '', text: r.text, note: r.note }); } live.clear(); };
  room.listeners.add(e => { if (e.type === 'live') live.add(e.agent); else list = true; timer ||= setTimeout(tell, 50); }); core.team.listeners.add(() => { list = true; timer ||= setTimeout(tell, 50); });
  // Agents that write code start with a few lessons. Also one that the owner adds later.
  const starter = () => giveStarter({ store: core.store, team: core.team, lessons: room.lessons }); starter(); core.team.listeners.add(starter);
  on('classroom:list', s.none(), () => ({ agents: room.list(), requests: ABOUT_REQUESTS }));
  on('classroom:get', s.obj({ agent: id(), seen: s.bool({ optional: true }) }), v => room.get(v.agent, v));
  on('classroom:send', s.obj({ agent: id(), text: s.str({ min: 1, max: 6000 }), pasted: s.bool({ optional: true }) }), v => { room.send(v.agent, v.text, { pasted: v.pasted }); });
  on('classroom:quiz', byAgent, v => { room.quiz(v.agent); }); on('classroom:retry', byAgent, v => { room.retry(v.agent); }); on('classroom:stop', byAgent, v => room.stop(v.agent)); on('classroom:clear', byAgent, v => { room.clear(v.agent); });
  on('classroom:lesson-save', s.obj({ id: id(), topic: s.str({ min: 1, max: 80, optional: true }), rule: s.str({ min: 1, max: 200, optional: true }), on: s.bool({ optional: true }) }), ({ id: lesson, ...v }) => { room.lessons.save(lesson, v); });
  on('classroom:lesson-accept', byId, v => { room.lessons.accept(v.id); }); on('classroom:lesson-remove', byId, v => { room.lessons.remove(v.id); });
  on('classroom:teachers', s.none(), () => room.teachers()); on('classroom:teacher', s.obj({ pick: s.str({ max: 20 }), model: s.str({ max: 120, optional: true }), key: s.str({ max: 400, optional: true }) }), v => room.setTeacher(v));
  on('classroom:prove', byId, v => room.prove(v.id)); on('classroom:proof', byId, v => room.proof(v.id));
}
module.exports = { install };
