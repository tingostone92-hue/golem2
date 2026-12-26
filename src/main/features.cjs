'use strict';
// Larger parts of Golem plug in here, one line each.
function install({ core, ipc, ui, app, getWindow }) {
  core.shortcuts = []; core.extraShortcuts = (bind, prefs) => { for (const fn of core.shortcuts) fn(bind, prefs); };
  // Same rule as channels.cjs: while Sentry is up, nothing private leaves the main process.
  const on = (channel, schema, fn) => ipc.on(channel, schema, (input, event) => { if (core.sentry.locked) throw Object.assign(new Error('Golem is locked.'), { code: 'locked' }); return fn(input, event); });
  const env = { core, on, ui, app, getWindow };
  core.events = new (require('node:events').EventEmitter)(); // things automations can wait for
  require('./computer/install.cjs').install(env); require('./research/install.cjs').install(env); require('./command/install.cjs').install(env);
  require('./usage/install.cjs').install(env); require('./integrations/install.cjs').install(env); require('./school/install.cjs').install(env); require('./agents/install.cjs').install(env); require('./classroom/install.cjs').install(env); require('./creations/install.cjs').install(env); require('./automation/install.cjs').install(env); require('./recruiting/install.cjs').install(env); require('./phone/install.cjs').install(env); require('./texts/install.cjs').install(env); require('./updates/install.cjs').install(env); require('./plugins/install.cjs').install(env); require('./habits/install.cjs').install(env); require('./workshop/install.cjs').install(env); require('./groupchat/install.cjs').install(env); require('./lockers/install.cjs').install(env); require('./crew/install.cjs').install(env); require('./knowledge/john.cjs').install(env); require('./school/work.cjs').install(env);
}
module.exports = { install };
