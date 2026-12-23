'use strict';
// Web Push (RFC 8291 and 8292). The push company carries a message only the paired phone can open.
const c = require('node:crypto');
const HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
const allowed = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && HOSTS.some(h => h.test(x.hostname)); } catch { return false; } };
const hkdf = (salt, ikm, info, n) => Buffer.from(c.hkdfSync('sha256', ikm, salt, info, n));
function encrypt(text, sub, { salt = c.randomBytes(16), ecdh = null } = {}) {
  const e = ecdh || c.createECDH('prime256v1'); if (!ecdh) e.generateKeys(); const pub = e.getPublicKey(), them = Buffer.from(sub.p256dh, 'base64url'), ikm = hkdf(Buffer.from(sub.auth, 'base64url'), e.computeSecret(them), Buffer.concat([Buffer.from('WebPush: info\0'), them, pub]), 32);
  const key = hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), nonce = hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12), x = c.createCipheriv('aes-128-gcm', key, nonce), body = Buffer.concat([x.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), x.final(), x.getAuthTag()]), head = Buffer.alloc(21); salt.copy(head); head.writeUInt32BE(4096, 16); head[20] = pub.length; return Buffer.concat([head, pub, body]);
}
function newKeys() { const { privateKey } = c.generateKeyPairSync('ec', { namedCurve: 'P-256' }), j = privateKey.export({ format: 'jwk' }); return { jwk: j, pub: Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64url') }; }
function token(keys, endpoint, now = Date.now()) { const part = o => Buffer.from(JSON.stringify(o)).toString('base64url'), t = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: keys.contact }); return t + '.' + c.sign('sha256', Buffer.from(t), { key: c.createPrivateKey({ key: keys.jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }).toString('base64url'); }
// Gives 'gone' when the phone switched notifications off.
async function push(sub, message, keys, fetcher = fetch) { if (!allowed(sub.endpoint)) throw new Error('That is not a push service Golem knows.'); const r = await fetcher(sub.endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000), headers: { TTL: '3600', Urgency: message.important ? 'high' : 'normal', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: `vapid t=${token(keys, sub.endpoint)}, k=${keys.pub}` }, body: encrypt(JSON.stringify(message), sub) }); if (r.status === 404 || r.status === 410) return 'gone'; if (!r.ok) throw new Error(`The push service said no (error ${r.status}).`); return 'sent'; }
module.exports = { push, encrypt, token, newKeys, allowed };
