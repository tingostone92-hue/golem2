'use strict';
const { s } = require('../core/schema.cjs'), { Usage } = require('./usage.cjs');
function install({ core, on }) {
  const usage = core.usage = new Usage({ store: core.store, vault: core.vault, audit: core.audit, fetcher: core.fetcher, now: core.now });
  core.ai.used = (provider, u) => usage.count(provider, u); core.search.used = provider => usage.count(provider);
  on('usage:get', s.none(), () => usage.view()); on('usage:refresh', s.obj({ force: s.bool({ optional: true }) }), ({ force }) => usage.refresh(!!force));
  on('usage:key', s.obj({ service: s.str({ enum: ['crew', 'tavily', 'steel'] }), key: s.str({ max: 400 }) }), v => usage.setKey(v.service, v.key));
}
module.exports = { install };
