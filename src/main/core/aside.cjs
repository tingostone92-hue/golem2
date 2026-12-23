'use strict';
// Data that cannot be unlocked is moved to a "locked-..." folder. Nothing is ever deleted here.
const fs = require('node:fs'), path = require('node:path');
const PARTS = ['keyring.json', 'data', 'backups', 'files'];
function putAside(dir) { const to = path.join(dir, 'locked-' + Date.now()); fs.mkdirSync(to); for (const f of PARTS) if (fs.existsSync(path.join(dir, f))) fs.renameSync(path.join(dir, f), path.join(to, f)); return to; }
// Chromium writes the Windows-protected key that wraps ours to disk up to 10 seconds after the very first start. When Golem is
// killed before that, the data of those few seconds can never be unlocked. True only when nothing was saved after them.
function onlyFirstSeconds(dir, seconds = 30) {
  try {
    const start = Date.parse(JSON.parse(fs.readFileSync(path.join(dir, 'keyring.json'), 'utf8')).created);
    const newest = at => !fs.existsSync(at) ? 0 : fs.statSync(at).isDirectory() ? Math.max(0, ...fs.readdirSync(at).map(f => newest(path.join(at, f)))) : fs.statSync(at).mtimeMs;
    return Number.isFinite(start) && Math.max(...PARTS.map(f => newest(path.join(dir, f)))) < start + seconds * 1000;
  } catch { return false; }
}
module.exports = { putAside, onlyFirstSeconds };
