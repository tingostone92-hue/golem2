'use strict';
// Every message from the window passes through here: known channel, trusted sender, valid input.
const { redact } = require('./redact.cjs');
const ORIGIN = 'golem://app';
function trustedSender(event) {
  const frame = event.senderFrame;
  if (!frame || frame.parent) return false; // the main frame only; the 2.2 modules go through the shell
  try { const u = new URL(frame.url); return u.protocol === 'golem:' && u.host === 'app' && u.pathname === '/shell/index.html'; } catch { return false; }
}
class Ipc {
  constructor(ipcMain, { isTrusted = trustedSender } = {}) { this.map = new Map(); this.ipcMain = ipcMain; this.isTrusted = isTrusted; }
  on(channel, schema, handler) {
    if (this.map.has(channel)) throw new Error('Duplicate channel ' + channel);
    this.map.set(channel, true);
    this.ipcMain.handle(channel, async (event, payload) => {
      if (!this.isTrusted(event)) throw new Error('Blocked: unknown sender.');
      try { return { ok: true, value: await handler(schema.check(payload), event) }; }
      catch (e) { return { ok: false, error: redact(e?.message || 'Something went wrong.').slice(0, 500), code: e?.code || '' }; }
    });
    return this;
  }
  channels() { return [...this.map.keys()].sort(); }
}
module.exports = { Ipc, trustedSender, ORIGIN };
