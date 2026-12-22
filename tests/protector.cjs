'use strict';
const crypto = require('node:crypto');
// Stands in for Windows DPAPI in tests: reversible, but never plain text.
module.exports = (secret = 'pc') => ({
  available: () => true, label: 'test',
  wrap(t) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', crypto.createHash('sha256').update(secret).digest(), iv); return Buffer.concat([iv, c.update(t, 'utf8'), c.final(), c.getAuthTag()]); },
  unwrap(b) { const d = crypto.createDecipheriv('aes-256-gcm', crypto.createHash('sha256').update(secret).digest(), b.subarray(0, 12)); d.setAuthTag(b.subarray(-16)); return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8'); }
});
