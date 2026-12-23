'use strict';
// The locked envelope between a paired phone and this PC. Whatever carries it (home Wi-Fi or a relay) sees only noise.
const c = require('node:crypto');
const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // no look-alikes
const newCode = () => { let out = ''; while (out.length < 12) for (const b of c.randomBytes(24)) if (b < 240 && out.length < 12) out += ALPHABET[b % 30]; return out; };
const cleanCode = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const mac = (code, ...parts) => c.createHmac('sha256', 'golem-pair|' + code).update(parts.join('|')).digest('base64url');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && c.timingSafeEqual(x, y); };
const pairId = code => mac(code, 'id').slice(0, 22);
// One side of the key exchange. The code goes into the key, so a machine in the middle without it ends up with a different key.
function agree(code, phonePub) { const e = c.createECDH('prime256v1'), pub = e.generateKeys('base64url'), shared = e.computeSecret(Buffer.from(phonePub, 'base64url')), key = Buffer.from(c.hkdfSync('sha256', shared, c.createHash('sha256').update(code).digest(), 'golem phone v1', 32)); return { pub, key, check: checkNumber(code, phonePub, pub) }; }
const checkNumber = (code, a, b) => String(c.createHash('sha256').update([code, a, b].join('|')).digest().readUInt32BE(0) % 1e6).padStart(6, '0');
function seal(key, text, aad) { const iv = c.randomBytes(12), x = c.createCipheriv('aes-256-gcm', key, iv); x.setAAD(Buffer.from(aad)); return { iv: iv.toString('base64url'), b: Buffer.concat([x.update(text, 'utf8'), x.final(), x.getAuthTag()]).toString('base64url') }; }
function open(key, { iv, b }, aad) { const raw = Buffer.from(b, 'base64url'), v = Buffer.from(iv, 'base64url'); if (raw.length < 16 || v.length !== 12) throw new Error('bad'); const x = c.createDecipheriv('aes-256-gcm', key, v); x.setAAD(Buffer.from(aad)); x.setAuthTag(raw.subarray(-16)); return Buffer.concat([x.update(raw.subarray(0, -16)), x.final()]).toString('utf8'); }
module.exports = { newCode, cleanCode, mac, same, pairId, agree, checkNumber, seal, open };
