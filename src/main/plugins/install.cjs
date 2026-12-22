'use strict';
// Plugins: channels for the window, and the list of tools for the chat.
const { s } = require('../core/schema.cjs'), { Plugins } = require('./plugins.cjs');
function install({ core, on, ui, app }) {
  const pretend = !app?.isPackaged && process.env.GOLEM_TEST_PLUGINS || '', pid = () => s.str({ min: 1, max: 40, pattern: /^[a-z0-9]+$/ }); // pretend: plugins on this PC, automated tests only
  core.actions.add({ id: 'find_plugin_tools', title: 'Look for a plugin tool', about: 'Find more tools of the connected plugins by what they do. The ones found can be used in the next step.', scope: 'plugins', level: 0, use: ['plugin'], input: s.obj({ query: s.str({ min: 1, max: 200, description: 'The plugin and what you want to do, for example "notion create page"' }) }), summary: i => i.query, run: ({ query }) => { const tools = core.plugins.search(query); return { note: `${tools.length} found`, tools }; } });
  const plugins = core.plugins = core.chats.plugins = new Plugins({ store: core.store, vault: core.vault, audit: core.audit, actions: core.actions, permissions: core.permissions, google: core.google, openLink: pretend ? u => fetch(u).then(r => r.text()).catch(() => {}) : u => ui.openLink(u), version: ui.about?.().version, pretend }), send = () => ui.send('plugins', plugins.describe()); plugins.listeners.add(send);
  // An account that was just connected again may allow more, or less, than before.
  let caps = ''; core.google.listeners.add(() => { const now = JSON.stringify(core.google.accounts().map(a => [a.id, a.caps, a.status])); if (now === caps) return; caps = now; for (const r of plugins.rows()) if (r.sign === 'google' && !r.paused && core.google.find(r.need)) plugins.refresh(r.id).catch(() => {}); });
  core.addJob('look at plugins', 1440, () => plugins.refreshAll());
  on('plugins:state', s.none(), () => plugins.describe()); on('plugins:cancel', s.none(), () => plugins.cancel());
  on('plugins:connect', s.obj({ id: s.str({ max: 40, optional: true, pattern: /^[a-z0-9]+$/ }), url: s.str({ max: 500, optional: true }), name: s.str({ max: 40, optional: true }), key: s.str({ max: 2000, optional: true }) }), v => { if (!v.id && !v.url) throw new Error('Choose a plugin or type an address.'); return plugins.connect(v); });
  on('plugins:mode', s.obj({ id: pid(), tools: s.arr(s.str({ max: 128 }), { max: 150 }), mode: s.str({ enum: ['allow', 'ask', 'off'] }) }), ({ id, tools, mode }) => plugins.setMode(id, tools, mode)); on('plugins:pause', s.obj({ id: pid(), paused: s.bool() }), ({ id, paused }) => plugins.pause(id, paused));
  on('plugins:check', s.obj({ id: pid() }), ({ id }) => plugins.refresh(id)); on('plugins:remove', s.obj({ id: pid() }), ({ id }) => plugins.remove(id)); on('plugins:find', s.obj({ query: s.str({ min: 2, max: 80 }) }), ({ query }) => plugins.find(query));
}
module.exports = { install };
