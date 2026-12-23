'use strict';
// Keeps Golem up to date from its own GitHub releases. A new version is downloaded in the background and checked against
// the SHA-256 that GitHub lists for it. Nothing is installed until the owner presses Restart.
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto'), { spawn } = require('node:child_process');
const KEY = 'updates-key', MAX = 400e6, QUIET = 60e3;
const parts = v => /^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec(v || '')?.slice(1).map(Number) || null;
const newer = (a, b) => { const x = parts(a), y = parts(b); if (!x || !y) return false; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const problem = (message, code) => Object.assign(new Error(message), { code });

class Updates {
  constructor({ version, feed, dir, vault, store, audit, fetcher = fetch, run = spawn }) {
    Object.assign(this, { version, feed, vault, store, audit, fetcher, run }); this.dir = path.join(dir, 'updates'); this.listeners = new Set(); this.busy = null; this.ready = null;
    this.s = { status: 'idle', version: '', notes: '', percent: 0, error: '' };
  }
  settings() { return { auto: true, checked: '', ...this.store.get('updates', {}) }; }
  patch(p) { this.store.set('updates', { ...this.settings(), ...p }); }
  view() { return { ...this.s, ...this.settings(), current: this.version, hasKey: this.vault.has(KEY) }; }
  set(p) { this.s = { ...this.s, ...p }; const v = this.view(); for (const fn of this.listeners) fn(v); }
  setAuto(auto) { this.patch({ auto }); this.set({}); }
  setKey(key) {
    if (!key) { this.vault.delete(KEY); this.audit.add({ actor: 'owner', action: 'Update key removed' }); this.set({}); return; }
    if (/^gh[a-z]_/.test(key)) throw new Error('That kind of key can change all your repositories. Make a fine-grained key that can only read this one.');
    if (!/^github_pat_\w{20,250}$/.test(key)) throw new Error('That does not look like the right key. It starts with github_pat_');
    this.vault.set(KEY, key, { label: 'Updates from GitHub' }); this.audit.add({ actor: 'owner', action: 'Update key saved' }); this.set({ error: '' });
  }
  async get(where, accept, signal) {
    const key = this.vault.get(KEY); let r;
    try { r = await this.fetcher(this.feed + where, { signal, headers: { Accept: accept, 'User-Agent': 'Golem', 'X-GitHub-Api-Version': '2022-11-28', ...(key ? { Authorization: 'Bearer ' + key } : {}) } }); } // the key is not passed on when GitHub sends the download to its file server
    catch (e) { throw signal.aborted ? problem('GitHub stopped answering. Golem tries again later.', 'network') : problem('Could not reach GitHub. Check your internet connection.', e.code || 'network'); }
    if (r.ok) return r; r.body?.cancel().catch(() => {});
    if (r.status === 401) throw problem('GitHub does not accept the update key any more. Make a new one.', 'key');
    if (r.status === 404) throw problem(key ? 'The update key cannot see Golem\'s repository. Make a new one and pick golem2 in it.' : 'Golem\'s repository is private. Add a key once, then updates come by themselves.', 'key');
    if (r.status === 403 || r.status === 429) throw problem(key ? 'GitHub refused for now. If this stays, make a new key that can read "Contents".' : 'GitHub is busy. Golem tries again later.', 'limit');
    throw problem(`GitHub had a problem (error ${r.status}). Golem tries again later.`, 'network');
  }
  // One check at a time. Resolves to the view and never throws.
  check() { this.busy ||= this.look().catch(e => this.set({ status: this.ready ? 'ready' : e.code === 'key' ? 'key' : 'error', error: e.message })).then(() => { this.busy = null; return this.view(); }); return this.busy; }
  async look() {
    if (this.s.status === 'installing') return; const had = this.ready; if (!had) this.set({ status: 'checking', error: '', percent: 0 });
    const list = await (await this.get('/releases?per_page=20', 'application/vnd.github+json', AbortSignal.timeout(30e3))).json(); if (!Array.isArray(list)) throw problem('GitHub sent something Golem could not read.', 'network');
    this.patch({ checked: new Date().toISOString() });
    const all = list.filter(r => r && !r.draft && newer(r.tag_name, this.version)).sort((a, b) => newer(a.tag_name, b.tag_name) ? -1 : 1).map(r => this.pick(r)).filter(Boolean), best = all[0];
    if (!best) { this.ready = null; this.tidy(''); this.set({ status: 'current', version: '', notes: '', error: '' }); return; }
    if (had?.version === best.version && fs.existsSync(had.file)) { this.set({ status: 'ready' }); return; }
    this.ready = null; const file = path.join(this.dir, best.name); this.set({ status: 'downloading', version: best.version, notes: best.notes, percent: 0 });
    if (!await this.matches(file, best)) await this.download(best, file);
    this.ready = { ...best, file }; this.tidy(best.name); this.audit.add({ actor: 'golem', action: 'Update downloaded and checked', target: 'Golem ' + best.version }); this.set({ status: 'ready', percent: 100 });
  }
  pick(r) {
    const version = parts(r.tag_name).join('.'), name = `Golem-Setup-${version}.exe`, a = (r.assets || []).find(x => x.name === name && x.state === 'uploaded');
    if (!a || !Number.isInteger(a.id) || !(a.size > 0 && a.size <= MAX) || !/^sha256:[0-9a-f]{64}$/.test(a.digest || '')) return null;
    return { version, name, id: a.id, size: a.size, hash: a.digest.slice(7), notes: String(r.body || '').slice(0, 4000) };
  }
  async download(u, file) {
    fs.mkdirSync(this.dir, { recursive: true }); const part = file + '.part', stop = new AbortController(), hash = createHash('sha256'); let timer = null, got = 0, shown = 0;
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), QUIET); }; alive(); let out = null;
    try {
      const r = await this.get('/releases/assets/' + u.id, 'application/octet-stream', stop.signal); out = await fs.promises.open(part, 'w');
      try { for await (const piece of r.body) { alive(); got += piece.length; if (got > u.size) break; hash.update(piece); await out.write(piece); const percent = Math.floor(got / u.size * 100); if (percent > shown) { shown = percent; this.set({ percent }); } } }
      catch (e) { if (e.code === 'ENOSPC') throw problem('There is not enough space on this PC for the update.', 'disk'); throw problem('The download was cut off. Golem tries again later.', 'network'); }
      await out.close(); out = null; if (got !== u.size || hash.digest('hex') !== u.hash) throw problem('The download did not match what GitHub lists, so Golem threw it away.', 'mismatch');
      fs.renameSync(part, file);
    } finally { clearTimeout(timer); await out?.close(); fs.rmSync(part, { force: true }); }
  }
  async matches(file, u) {
    try { if (fs.statSync(file).size !== u.size) return false; } catch { return false; }
    const hash = createHash('sha256'); for await (const piece of fs.createReadStream(file)) hash.update(piece); return hash.digest('hex') === u.hash;
  }
  tidy(keep) { let names = []; try { names = fs.readdirSync(this.dir); } catch { return; } for (const n of names) if (n !== keep && /^Golem-Setup-[\d.]+\.exe(\.part)?$/.test(n)) try { fs.rmSync(path.join(this.dir, n), { force: true }); } catch { /* still in use, next time */ } }
  // The owner pressed Restart. The file is checked again, because it has been lying on the disk since the download.
  async install() {
    const u = this.ready; if (!u || this.s.status !== 'ready') throw new Error('There is no update to install.');
    this.set({ status: 'installing' });
    try {
      if (!await this.matches(u.file, u)) { this.ready = null; throw new Error('The update file was changed after the download. Check for updates again.'); }
      await new Promise((ok, no) => { const p = this.run(u.file, ['/S', '/currentuser', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }); p.once('error', () => no(new Error('Windows did not let the update start.'))); p.once('spawn', () => { p.unref(); ok(); }); });
    } catch (e) { this.set({ status: this.ready ? 'ready' : 'error', error: e.message }); throw e; }
    this.audit.add({ actor: 'owner', action: 'Update started', target: 'Golem ' + u.version });
  }
}
module.exports = { Updates, newer };
