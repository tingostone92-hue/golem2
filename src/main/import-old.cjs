'use strict';
// Reads what Golem 2.2 kept in browser storage. 2.2 ran from file://, so a hidden, empty file:// page can see it.
const { BrowserWindow, session } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const { migrate22, removeOldFiles } = require('./core/migrate.cjs');
const PAGE = path.join(__dirname, 'old-storage.html');
const marker = dir => path.join(dir, 'remove-old-storage');

async function withOldPage(fn) {
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  try { await win.loadFile(PAGE); return await fn(js => win.webContents.executeJavaScript(js)); } finally { win.destroy(); }
}
async function importOld(core) {
  if (core.store.get('meta', {}).migrated22) return null;
  return withOldPage(async run => {
    const entries = JSON.parse(await run('JSON.stringify(Object.entries(localStorage))'));
    const r = migrate22({ dir: core.dir, entries, store: core.store, vault: core.vault, backups: core.backups, audit: core.audit });
    if (r.found) { // the plain-text key goes as soon as the encrypted copy is proven
      await run(`for (const k of ${JSON.stringify(r.removeKeysNow)}) localStorage.removeItem(k); for (const [k, v] of Object.entries(${JSON.stringify(r.rewrite)})) localStorage.setItem(k, v);`);
      await session.defaultSession.flushStorageData();
    }
    return r;
  });
}
// The owner agreed to remove the unencrypted copies.
async function removeOld(core) {
  await withOldPage(run => run('localStorage.clear()'));
  session.defaultSession.flushStorageData();
  const gone = removeOldFiles(core.dir);
  fs.writeFileSync(marker(core.dir), 'The owner approved removing the Golem 2.2 browser storage.'); // the database keeps deleted bytes until its folder goes
  core.store.set('meta', { ...core.store.get('meta', {}), oldCopies: 'removed' }); core.store.flush();
  core.audit.add({ actor: 'owner', action: 'Removed the unencrypted Golem 2.2 copies', detail: ['browser storage', ...gone].join(', ') });
}
// Before the browser opens its storage folder at start-up.
function finishRemoval(dir) { if (!fs.existsSync(marker(dir))) return false; fs.rmSync(path.join(dir, 'Local Storage'), { recursive: true, force: true }); fs.rmSync(marker(dir), { force: true }); return true; }
module.exports = { importOld, removeOld, finishRemoval };
