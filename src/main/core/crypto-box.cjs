'use strict';
// AES-256-GCM boxes. The label is authenticated, so a file cannot be swapped for another one.
const crypto = require('node:crypto');
const MAGIC = Buffer.from('GLM3');

function seal(key, label, data) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from('golem3:' + label));
  const body = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}
function open(key, label, box) {
  if (!Buffer.isBuffer(box) || box.length < 32 || !box.subarray(0, 4).equals(MAGIC)) throw new Error('This is not a Golem data file.');
  const d = crypto.createDecipheriv('aes-256-gcm', key, box.subarray(4, 16));
  d.setAAD(Buffer.from('golem3:' + label));
  d.setAuthTag(box.subarray(16, 32));
  return Buffer.concat([d.update(box.subarray(32)), d.final()]);
}
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const passKey = (passphrase, salt) => new Promise((resolve, reject) =>
  crypto.scrypt(String(passphrase).normalize('NFKC'), salt, 32, SCRYPT, (e, k) => e ? reject(e) : resolve(k)));
module.exports = { seal, open, passKey };
