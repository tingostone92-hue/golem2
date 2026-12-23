'use strict';
const { s } = require('../core/schema.cjs'), { Updates } = require('./updates.cjs');
const about = require('../../../package.json'), none = s.none();
function install({ core, on, ui, app }) {
  const up = core.updates = new Updates({ version: about.version, feed: (!app?.isPackaged && process.env.GOLEM_TEST_UPDATES) || about.golemUpdates, dir: core.dir, vault: core.vault, store: core.store, audit: core.audit, fetcher: core.fetcher }), { notices } = core;
  up.listeners.add(v => {
    ui.send('updates', v);
    if (v.status === 'ready') notices.add({ key: 'update-' + v.version, title: `Golem ${v.version} is ready`, body: 'Press Restart to use it. Your data stays as it is.', open: 'settings/updates', source: 'Updates' });
    if (v.status === 'key') notices.add({ key: 'update-key-' + (v.hasKey ? new Date().toISOString().slice(0, 10) : 'first'), title: v.hasKey ? 'Updates need a new key' : 'Let Golem update itself', body: v.error, open: 'settings/updates', source: 'Updates' });
  });
  on('updates:state', none, () => up.view()); on('updates:check', none, () => up.check());
  on('updates:auto', s.obj({ on: s.bool() }), v => { up.setAuto(v.on); core.audit.add({ actor: 'owner', action: v.on ? 'Automatic updates on' : 'Automatic updates off' }); return up.view(); });
  on('updates:key', s.obj({ key: s.str({ max: 300 }) }), ({ key }) => { up.setKey(key); return key ? up.check() : up.view(); });
  on('updates:restart', none, async () => { if (!app) throw new Error('Only the installed app can do this.'); core.backups.auto('beforeupdate'); await up.install(); core.stopEverything('Golem is restarting for an update'); setTimeout(() => app.quit(), 300); });
  if (app?.isPackaged) core.addJob('updates', 240, () => up.settings().auto ? up.check() : undefined); // a source checkout never updates itself
}
module.exports = { install };
