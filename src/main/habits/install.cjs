'use strict';
const { s } = require('../core/schema.cjs'), { Habits, VERSION } = require('./habits.cjs');
function install({ core, on }) {
  const habits = core.habits = core.chats.habits = core.supermemory.habits = new Habits(core); habits.refresh();
  on('habits:get', s.none(), () => { const r = habits.row(); return { id: r?.id || '', on: habits.on, version: VERSION, count: habits.words.size, cloud: core.supermemory.on && core.supermemory.state().send.habits }; });
  on('habits:back', s.none(), () => habits.back());
}
module.exports = { install };
