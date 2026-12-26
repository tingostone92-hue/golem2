'use strict';
// Encrypted document store. Each collection is one sealed file, held in memory and written atomically.
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { seal, open } = require('./crypto-box.cjs');

// Windows can hold a file for a moment after it was written, for example while a virus scanner reads it. Moving it then fails.
const HELD = new Set(['EPERM', 'EACCES', 'EBUSY']);
function move(from, to) {
  for (let i = 0; ; i++) {
    try { return fs.renameSync(from, to); } catch (e) { if (!HELD.has(e.code) || i >= 7) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5 * 2 ** Math.min(i, 5)); }
  }
}
const NAME = /^[a-z0-9][a-z0-9_-]{0,79}$/;
class Store extends EventEmitter {
  constructor({ dir, key, migrations = {}, delay = 250 }) {
    super();
    this.dir = path.join(dir, 'data'); this.key = key; this.migrations = migrations; this.delay = delay;
    this.cache = new Map(); this.dirty = new Set(); this.timer = null; this.problems = [];
    fs.mkdirSync(this.dir, { recursive: true });
  }
  file(name) { if (!NAME.test(name)) throw new Error('Bad collection name: ' + name); return path.join(this.dir, name + '.gdb'); }
  version(name) { return (this.migrations[name] || []).length; }
  read(name, file) {
    const rec = JSON.parse(open(this.key, 'store:' + name, fs.readFileSync(file)).toString('utf8'));
    let value = rec.value;
    const steps = this.migrations[name] || [];
    if ((rec.schema || 0) > steps.length) throw Object.assign(new Error(`"${name}" was saved by a newer Golem.`), { code: 'newer' });
    for (let v = rec.schema || 0; v < steps.length; v++) value = steps[v](value);
    if ((rec.schema || 0) < steps.length) this.mark(name);
    return value;
  }
  load(name) {
    if (this.cache.has(name)) return this.cache.get(name);
    const file = this.file(name);
    let value = this.waiting(name, file);
    if (value !== undefined) { this.problems.push({ name, note: 'Finished a save that was interrupted' }); this.mark(name); this.cache.set(name, value); return value; }
    // Killed between the two moves in write(): the newest copy is complete, but still has its temporary name.
    for (const candidate of [file, ...(fs.existsSync(file) ? [] : [file + '.tmp']), file + '.prev']) {
      if (!fs.existsSync(candidate)) continue;
      try {
        value = this.read(name, candidate);
        if (candidate !== file) { this.problems.push({ name, note: candidate.endsWith('.tmp') ? 'Finished a save that was interrupted' : 'Recovered from the previous copy' }); this.mark(name); }
        break;
      } catch (e) {
        if (e.code === 'newer') throw e;
        const kept = `${candidate}.damaged-${Date.now()}`;
        fs.renameSync(candidate, kept); // never overwrite something we could not read
        this.problems.push({ name, note: 'Damaged file set aside: ' + path.basename(kept) });
      }
    }
    this.cache.set(name, value);
    return value;
  }
  // Golem was killed while Windows still held the old file, so the new one could not take its place. It is complete and newer, so it counts.
  // One that was cut off while it was written cannot be opened, and then the old file is right.
  waiting(name, file) {
    if (!fs.existsSync(file) || !fs.existsSync(file + '.tmp')) return undefined; const saved = f => JSON.parse(open(this.key, 'store:' + name, fs.readFileSync(f)).toString('utf8')).saved || '';
    try { if (saved(file + '.tmp') > saved(file)) return this.read(name, file + '.tmp'); } catch (e) { if (e.code === 'newer') throw e; } return undefined;
  }
  has(name) { return this.load(name) !== undefined; }
  get(name, fallback) { const v = this.load(name); return v === undefined ? structuredClone(fallback) : structuredClone(v); }
  set(name, value) {
    if (value === undefined) return this.delete(name);
    this.load(name);
    this.cache.set(name, structuredClone(value)); this.mark(name);
    this.emit('change', name);
  }
  update(name, fallback, fn) { const v = this.get(name, fallback); const next = fn(v); this.set(name, next === undefined ? v : next); return this.get(name); }
  delete(name) {
    const file = this.file(name);
    this.cache.set(name, undefined); this.dirty.delete(name);
    for (const f of [file, file + '.prev', file + '.tmp']) fs.rmSync(f, { force: true });
    this.emit('change', name);
  }
  mark(name) {
    this.dirty.add(name);
    if (!this.timer) { this.timer = setTimeout(() => { this.timer = null; this.flush(); }, this.delay); this.timer.unref?.(); }
  }
  write(name) {
    const file = this.file(name);
    const box = seal(this.key, 'store:' + name, Buffer.from(JSON.stringify({ schema: this.version(name), saved: new Date().toISOString(), value: this.cache.get(name) })));
    const fd = fs.openSync(file + '.tmp', 'w', 0o600);
    try { fs.writeSync(fd, box); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    if (fs.existsSync(file)) move(file, file + '.prev');
    move(file + '.tmp', file);
  }
  flush() {
    clearTimeout(this.timer); this.timer = null;
    let failed = null;
    for (const name of [...this.dirty]) {
      if (this.cache.get(name) === undefined) { this.dirty.delete(name); continue; }
      try { this.write(name); this.dirty.delete(name); } catch (e) { failed = e; }
    }
    // Tries again soon, then less often. The owner hears about it only when it keeps failing.
    this.fails = failed ? (this.fails || 0) + 1 : 0;
    if (failed) { if (this.fails === 3) this.emit('problem', failed); this.timer = setTimeout(() => { this.timer = null; this.flush(); }, 250 * 2 ** Math.min(this.fails, 6)); this.timer.unref?.(); }
    return !failed;
  }
  names() { return [...new Set([...fs.readdirSync(this.dir).filter(f => f.endsWith('.gdb')).map(f => f.slice(0, -4)), ...[...this.cache].filter(([, v]) => v !== undefined).map(([k]) => k)])].sort(); }
}
module.exports = { Store };
