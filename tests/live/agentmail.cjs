'use strict';
// Against the real AgentMail, without an account: does it answer at the address Golem uses, and does Golem explain a wrong key?
const assert = require('node:assert/strict'), { world } = require('../unit/helpers.cjs'), { AgentMail } = require('../../src/main/integrations/agentmail.cjs');
(async () => {
  const res = await fetch('https://api.agentmail.to/v0/auth/me', { headers: { Authorization: 'Bearer am_not_a_real_key_0000' } }); console.log('answer', res.status, (await res.text()).slice(0, 200)); assert.ok([401, 403].includes(res.status), 'a wrong key is refused by AgentMail itself');
  const w = world(), am = new AgentMail({ ...w, fetcher: (...a) => fetch(...a) }); await assert.rejects(am.setKey('am_not_a_real_key_0000'), /did not accept/); assert.equal(am.describe().on, false); console.log('ok    AgentMail answers and a wrong key is explained');
})().catch(e => { console.error(e); process.exit(1); });
