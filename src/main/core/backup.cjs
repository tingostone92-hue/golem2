'use strict';
// Backups. Two kinds: automatic ones sealed with this PC's key, and exports sealed with a passphrase that open anywhere.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { seal, open, passKey } = require('./crypto-box.cjs');
const SKIP = new Set(['vault', 'google-tokens', 'sync-devices', 'phones', 'phone']); // secrets never leave this PC inside a backup

class Backups {
  constructor({ store, key, dir, files = null, keep = 10 }) { this.files = files; this.store = store; this.key = key; this.dir = path.join(dir, 'backups'); this.keep = keep; fs.mkdirSync(this.dir, { recursive: true }); }
  collect() {
    const data = {};
    for (const name of this.store.names()) if (!SKIP.has(name)) { const v = this.store.get(name); if (v !== undefined) data[name] = { schema: this.store.version(name), value: v }; }
    return { golem: 3, made: new Date().toISOString(), data };
  }
  auto(reason = 'daily', extra) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(this.dir, `golem-${stamp}-${reason.replace(/[^a-z0-9]/gi, '')}.gbk`);
    const body = Buffer.from(JSON.stringify({ ...this.collect(), ...(extra ? { extra } : {}) }));
    const box = seal(this.key, 'backup', body);
    fs.writeFileSync(file, box, { mode: 0o600 });
    if (!open(this.key, 'backup', fs.readFileSync(file)).equals(body)) throw new Error('The backup could not be verified.');
    // Pre-change backups are kept until the owner deletes them; routine ones rotate.
    const daily = this.list().filter(b => b.reason === 'daily');
    for (const old of daily.slice(this.keep)) fs.rmSync(path.join(this.dir, old.name), { force: true });
    return path.basename(file);
  }
  list() {
    return fs.readdirSync(this.dir).filter(f => /^golem-.*\.gbk$/.test(f)).sort().reverse()
      .map(name => ({ name, size: fs.statSync(path.join(this.dir, name)).size, made: fs.statSync(path.join(this.dir, name)).mtime.toISOString(), reason: name.match(/-([a-z0-9]+)\.gbk$/i)?.[1] || '' }));
  }
  due() { const last = this.list().find(b => b.reason === 'daily'); return !last || Date.now() - Date.parse(last.made) > 20 * 3600e3; }
  readAuto(name) {
    if (!/^golem-[\w-]+\.gbk$/.test(name)) throw new Error('Unknown backup.');
    return JSON.parse(open(this.key, 'backup', fs.readFileSync(path.join(this.dir, name))).toString('utf8'));
  }
  async exportTo(passphrase) {
    if (String(passphrase).length < 10) throw new Error('Use a passphrase of at least 10 characters.');
    const salt = crypto.randomBytes(16);
    return Buffer.concat([Buffer.from('GLMX1'), salt, seal(await passKey(passphrase, salt), 'export', Buffer.from(JSON.stringify({ ...this.collect(), files: this.files?.pack() || undefined })))]);
  }
  async readExport(buffer, passphrase) {
    if (!buffer.subarray(0, 5).equals(Buffer.from('GLMX1'))) throw new Error('This is not a Golem 3 backup.');
    const key = await passKey(passphrase, buffer.subarray(5, 21));
    try { return JSON.parse(open(key, 'export', buffer.subarray(21)).toString('utf8')); } catch { throw new Error('Wrong passphrase, or the file is damaged.'); }
  }
  remove(name) { if (!/^golem-[\w-]+\.gbk$/.test(name)) throw new Error('Unknown backup.'); fs.rmSync(path.join(this.dir, name), { force: true }); }
  restore(pack) {
    if (pack?.golem !== 3 || !pack.data) throw new Error('This backup cannot be read.');
    for (const [name, rec] of Object.entries(pack.data)) if ((rec.schema || 0) > this.store.version(name)) throw new Error('This backup comes from a newer Golem.');
    this.auto('beforerestore');
    if (pack.files) this.files?.unpack(pack.files);
    let n = 0;
    for (const [name, rec] of Object.entries(pack.data)) {
      if (SKIP.has(name)) continue;
      const steps = this.store.migrations[name] || [];
      let v = rec.value; for (let i = rec.schema || 0; i < steps.length; i++) v = steps[i](v);
      this.store.set(name, v); n++;
    }
    if (!this.store.flush()) throw new Error('The restored data could not be written.');
    return n;
  }
}
module.exports = { Backups, SKIP };
