'use strict';
// Against the real Supermemory, without an account: does it answer at the address Golem uses, and does Golem explain a wrong key?
const assert = require('node:assert/strict'), { world } = require('../unit/helpers.cjs'), { Supermemory } = require('../../src/main/knowledge/supermemory.cjs');
(async () => {
  for (const [m, p] of [['POST', 'golem/list/documents'], ['POST', 'golem/search'], ['POST', 'golem/profile'], ['POST', 'golem/list/memories'], ['POST', 'golem/document/batch'], ['PATCH', 'golem/document/x'], ['DELETE', 'golem/document']]) { const r = await fetch('https://api.supermemory.ai/ns/' + p, { method: m, headers: { Authorization: 'Bearer sm_not_a_real_key_0000', 'Content-Type': 'application/json' }, body: '{}' }); console.log(m, p, r.status, (await r.text()).slice(0, 160)); assert.notEqual(r.status, 405); }
  const w = world(), c = new Supermemory({ ...w, memory: { all: () => [] }, library: { all: () => [] }, chats: { index: () => [] }, fetcher: (...a) => fetch(...a) }); await assert.rejects(c.setKey('sm_not_a_real_key_0000'), /did not accept/); assert.equal(c.on, false); console.log('ok    Supermemory answers and a wrong key is explained');
})().catch(e => { console.error(e); process.exit(1); });
