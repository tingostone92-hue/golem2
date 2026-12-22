'use strict';
// Sentry hides Golem behind a PIN. It is a privacy screen against people nearby, not protection against someone who
// can use this Windows account. The PIN is never stored, only a slow salted hash of it.
const crypto = require('node:crypto');
const hash = (pin, salt) => new Promise((ok, no) => crypto.scrypt(String(pin), salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => e ? no(e) : ok(k)));
class Sentry {
  constructor({ store, audit, now = Date.now }) { this.store = store; this.audit = audit; this.now = now; this.locked = !!this.get().salt && !!this.get().locked; }
  get() { return this.store.get('sentry', {}); }
  describe() { const v = this.get(); return { set: !!v.salt, locked: this.locked, autoMinutes: v.autoMinutes || 0, waitUntil: v.waitUntil > this.now() ? v.waitUntil : 0 }; }
  async check(pin) {
    const v = this.get(); if (!v.salt) return true;
    if (v.waitUntil > this.now()) throw new Error(`Too many tries. Wait ${Math.ceil((v.waitUntil - this.now()) / 1000)} seconds.`);
    const good = crypto.timingSafeEqual(await hash(pin, Buffer.from(v.salt, 'base64')), Buffer.from(v.hash, 'base64'));
    const fails = good ? 0 : (v.fails || 0) + 1;
    this.store.set('sentry', { ...this.get(), fails, waitUntil: fails >= 5 ? this.now() + Math.min(300, 15 * 2 ** Math.min(fails - 5, 5)) * 1000 : 0 }); this.store.flush();
    return good;
  }
  async setPin(pin, old) {
    if (this.get().salt && !await this.check(old)) throw new Error('The current PIN is wrong.');
    if (!pin) { this.store.set('sentry', {}); this.locked = false; this.audit.add({ actor: 'owner', action: 'Sentry PIN removed' }); return; }
    if (!/^[A-Za-z0-9]{4,24}$/.test(pin)) throw new Error('Use 4 to 24 letters or numbers.');
    const salt = crypto.randomBytes(16), h = await hash(pin, salt);
    this.store.set('sentry', { autoMinutes: this.get().autoMinutes || 0, salt: salt.toString('base64'), hash: h.toString('base64') }); this.store.flush();
    this.audit.add({ actor: 'owner', action: 'Sentry PIN set' });
  }
  setAuto(minutes) { this.store.set('sentry', { ...this.get(), autoMinutes: minutes }); }
  lock() { if (!this.get().salt) throw new Error('Set a PIN first.'); this.locked = true; this.store.set('sentry', { ...this.get(), locked: true }); this.store.flush(); this.audit.add({ actor: 'owner', action: 'Sentry locked' }); }
  async unlock(pin) { if (!await this.check(pin)) return false; this.locked = false; this.store.set('sentry', { ...this.get(), locked: false }); this.audit.add({ actor: 'owner', action: 'Sentry unlocked' }); return true; }
}
module.exports = { Sentry };
