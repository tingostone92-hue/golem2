'use strict';
// Secrets: API keys, OAuth tokens, Canvas tokens. Values are wrapped by the operating system and then sealed again in
// the store. Only main-process code can read them; the window can see names and dates.
class Vault {
  constructor(store, protector) { this.store = store; this.protector = protector; }
  all() { return this.store.get('vault', {}); }
  set(name, value, meta = {}) {
    if (typeof value !== 'string' || !value) throw new Error('A secret needs a value.');
    const items = this.all();
    items[name] = { box: this.protector.wrap(value).toString('base64'), meta, saved: new Date().toISOString() };
    this.store.set('vault', items); this.store.flush();
  }
  get(name) {
    const item = this.all()[name];
    if (!item) return '';
    try { return this.protector.unwrap(Buffer.from(item.box, 'base64')); } catch { return ''; }
  }
  has(name) { return !!this.all()[name]; }
  delete(name) {
    const items = this.all();
    if (!items[name]) return false;
    delete items[name];
    this.store.set('vault', items); this.store.flush(); this.store.write('vault'); // twice, so the previous copy loses it too
    return true;
  }
  list() { return Object.entries(this.all()).map(([name, x]) => ({ name, saved: x.saved, meta: x.meta })); }
}
module.exports = { Vault };
