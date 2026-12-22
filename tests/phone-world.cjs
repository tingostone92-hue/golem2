'use strict';
// Golem's core without a window, with every part installed. For tests.
const { protector, tmp } = require('./unit/helpers.cjs'), { createCore } = require('../src/main/core/core.cjs');
module.exports = (dir = tmp(), now) => {
  process.env.GOLEM_TEST_WEB = require.resolve('./fake-web.cjs'); process.env.GOLEM_TEST_GOOGLE = ''; const core = createCore({ dir, protector: protector(), ...(now ? { now: () => new Date(now) } : {}) }), map = new Map(); core.ui = { send() {}, openLink() {} };
  require('../src/main/features.cjs').install({ core, ipc: { on: (c, sch, fn) => map.set(c, i => fn(sch.check(i))) }, ui: core.ui, app: null, getWindow: () => null }); return { core, dir, phone: core.phone, call: async (c, i) => map.get(c)(i), send: (p, v) => core.phone.handle('POST', p, JSON.stringify(v)) };
};
