'use strict';
const { s } = require('../core/schema.cjs'), { Usage } = require('./usage.cjs'), { fileIn } = require('./athena.cjs');
function install({ core, on, app }) {
  const usage = core.usage = new Usage({ store: core.store, vault: core.vault, audit: core.audit, fetcher: core.fetcher, now: core.now, ai: core.ai, athena: (!app?.isPackaged && process.env.GOLEM_TEST_ATHENA) || fileIn(process.platform === 'win32' ? app?.getPath?.('appData') : '') });
  core.ai.used = (provider, u) => { usage.count(provider, u); if (u.from === 'Voice') core.calls?.spent(u); }; core.search.used = (provider, u) => usage.count(provider, u); core.supermemory.used = u => usage.count('supermemory', u);
  on('usage:get', s.none(), () => usage.view()); on('usage:refresh', s.obj({ force: s.bool({ optional: true }) }), ({ force }) => usage.refresh(!!force));
  on('usage:key', s.obj({ service: s.str({ enum: ['crew', 'tavily', 'steel'] }), key: s.str({ max: 400 }) }), v => usage.setKey(v.service, v.key));
}
module.exports = { install };
