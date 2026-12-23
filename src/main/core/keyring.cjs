'use strict';
// Holds the one data key. On disk it only exists wrapped by the operating system (Windows DPAPI through safeStorage).
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { seal, open } = require('./crypto-box.cjs');

class KeyringError extends Error { constructor(message, code) { super(message); this.name = 'KeyringError'; this.code = code; } }

// protector: { available(): bool, label: string, wrap(text): Buffer, unwrap(Buffer): text }
function openKeyring(dir, protector) {
  const file = path.join(dir, 'keyring.json');
  fs.mkdirSync(dir, { recursive: true });
  if (!protector.available()) throw new KeyringError('Windows key protection is not available, so Golem will not store private data.', 'no-protection');
  if (fs.existsSync(file)) {
    let saved, key;
    try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); key = Buffer.from(protector.unwrap(Buffer.from(saved.wrapped, 'base64')), 'base64'); }
    catch { throw new KeyringError('Golem could not unlock its data key. This happens when the data was copied from another Windows account.', 'locked'); }
    try { open(key, 'keyring-check', Buffer.from(saved.check, 'base64')); }
    catch { throw new KeyringError('The data key does not match the stored data.', 'mismatch'); }
    return key;
  }
  // A missing keyring next to existing data must never be replaced silently: that would orphan the data.
  if (fs.existsSync(path.join(dir, 'data')) && fs.readdirSync(path.join(dir, 'data')).some(f => f.endsWith('.gdb')))
    throw new KeyringError('The key file is missing but encrypted data exists. Restore from a backup.', 'missing');
  const key = crypto.randomBytes(32);
  const body = JSON.stringify({ v: 1, protector: protector.label, created: new Date().toISOString(),
    wrapped: protector.wrap(key.toString('base64')).toString('base64'), check: seal(key, 'keyring-check', Buffer.from('ok')).toString('base64') });
  fs.writeFileSync(file + '.tmp', body, { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
  return key;
}
module.exports = { openKeyring, KeyringError };
