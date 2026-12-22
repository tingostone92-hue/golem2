'use strict';
// Against the real, private GitHub repository: does an older Golem find, download and check the release that was just published?
const assert = require('node:assert/strict'), { world } = require('../unit/helpers.cjs'), { Updates } = require('../../src/main/updates/updates.cjs'), about = require('../../package.json');
(async () => {
  const w = world(), up = new Updates({ version: '3.0.0', feed: about.golemUpdates, dir: w.dir, vault: w.vault, store: w.store, audit: w.audit, run: () => { throw new Error('never here'); } });
  assert.equal((await up.check()).status, 'key', 'the repository is private'); w.vault.set('updates-key', process.env.GH_TOKEN); // the workflow's own short-lived key
  const v = await up.check(); assert.equal(v.status, 'ready', v.error); assert.equal(v.version, about.version); console.log('ok    found, downloaded and checked', v.version);
})().catch(e => { console.error(e); process.exit(1); });
