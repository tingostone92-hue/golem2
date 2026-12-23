'use strict';
// Installed plugins. A plugin is a package in Claude's format: skills and commands Golem can follow, and services to sign in
// to. The files stay in the encrypted store; the services go through the connections in plugins.cjs.
const { newId, nowIso, clip, sha256 } = require('../core/util.cjs'), { unzip, root, pack, zip, readPackage, front, slug, nice, skillText } = require('./package.cjs');
const LIBRARIES = [{ id: 'knowledge', name: 'Claude\'s work plugins', repo: 'anthropics/knowledge-work-plugins' }, { id: 'official', name: 'Claude\'s plugin directory', repo: 'anthropics/claude-plugins-official' }];
const REPO = /^[A-Za-z0-9][\w.-]{0,38}\/[\w.-]{1,100}$/, DAY = 864e5, MAX_ZIP = 80_000_000;
// Google mail and calendar are part of Golem itself, so a plugin that asks for them uses those.
const OWN = [['gcal', 'Google Calendar', /^(gcal\.mcp\.claude\.com|calendarmcp\.googleapis\.com)$/, 'https://calendarmcp.googleapis.com/mcp/v1'], ['gmail', 'Gmail', /^(gmail\.mcp\.claude\.com|gmailmcp\.googleapis\.com)$/, 'https://gmailmcp.googleapis.com/mcp/v1']];
const same = u => { try { const x = new URL(u); return x.host + x.pathname.replace(/\/+$/, ''); } catch { return u; } };

class Packs {
  constructor({ store, vault, audit, links, builtin, fetch, pretend = '' }) { Object.assign(this, { store, vault, audit, links, builtin, fetch, pretend }); this.read = new Map(); this.looked = new Map(); this.zips = new Map(); this.listeners = new Set(); links.enabled = id => this.wanted(id); }
  emit() { this.links.build(); for (const fn of this.listeners) fn(); }
  rows() { return this.store.get('packs', []); }
  row(id) { const r = this.rows().find(x => x.id === id); if (!r) throw new Error('That plugin is not installed.'); return r; }
  files(id) { return this.store.get('pack-' + id, {}); }
  // The parsed package, read once.
  get(id) { let p = this.read.get(id); if (!p) { const r = this.row(id); try { p = readPackage(this.files(id), { entry: r.entry, fallback: r.id }); } catch (e) { p = { name: r.id, title: r.title, about: e.message, version: '', author: '', skills: [], commands: [], servers: [], config: [], left: [], odd: [] }; } this.read.set(id, p); } return p; }
  free(name) { let id = name; for (let i = 2; this.rows().some(r => r.id === id); i++) id = `${name}-${i}`; return id; }

  // ---- services inside plugins ----
  // Which connection a package's service means: one of Golem's own, a known one, or one of its own.
  service(s) {
    const host = (() => { try { return new URL(s.url).hostname; } catch { return ''; } })(), own = OWN.find(o => o[2].test(host)); if (own) return { key: s.key, builtin: own[0], name: own[1], host: 'Built into Golem', state: this.builtin[own[0]]() ? 'on' : 'off', fields: [] };
    const c = this.links.catalog.find(x => same(x.url) === same(s.url) || (x.real && same(x.real) === same(s.url))), conn = this.links.rows().find(r => c ? r.id === c.id : same(r.url) === same(s.url)), base = { key: s.key, host, conn: conn?.id || '', state: !conn ? 'off' : conn.status === 'signin' ? 'signin' : 'on', error: conn?.error || '' };
    if (!c && /\.mcp\.claude\.com$/.test(host)) return { ...base, name: nice(s.key), state: 'closed', fields: [] }; if (c) return { ...base, known: c.id, name: c.name, sign: c.sign, need: c.need || '', keyPage: c.keyPage || '', keyHint: c.keyHint || '', fields: [] };
    return { ...base, name: conn?.name || nice(s.key), sign: s.fields.length ? 'fields' : 'oauth', fields: s.fields.map(id => ({ id, label: this.label(s, id) })) };
  }
  label(s, id) { return s.labels?.[id] || nice(id.toLowerCase()); }
  services(id) { const p = this.get(id); return p.servers.map(s => this.service({ ...s, labels: Object.fromEntries(p.config.map(c => [c.id, c.label])) })); }
  wanted(conn) { return this.rows().some(r => r.on && this.services(r.id).some(s => s.conn === conn)); }
  async connect({ id, key, values = {}, secret = '' }) {
    const s = this.get(id).servers.find(x => x.key === key); if (!s) throw new Error('That plugin does not have this connection.'); const v = this.service(s); if (v.builtin) throw new Error('Connect it under Systems, Accounts.'); if (v.state === 'closed') throw new Error('Only Claude itself may use this address.');
    if (v.known) return this.links.connect({ id: v.known, key: secret }); if (v.conn) return this.links.connect({ id: v.conn, values }); return this.links.connect({ url: s.url, name: v.name, headers: s.headers, values });
  }

  // ---- installing ----
  look(files, { source, entry, fallback }) { const p = readPackage(files, { entry, fallback }), token = newId('look'); this.looked.clear(); this.looked.set(token, { files, source, entry: entry ? { name: entry.name, displayName: entry.displayName, description: entry.description, version: entry.version, author: entry.author, mcpServers: entry.mcpServers, skills: entry.skills, commands: entry.commands, agents: entry.agents } : null, p }); return { token, ...this.view(p), files: Object.keys(files).length, again: this.rows().find(r => r.name === p.name && r.source.kind === source.kind && r.source.from === source.from)?.id || '' }; }
  view(p) { const row = x => ({ id: x.id, kind: x.kind, title: x.title, about: x.about, hint: x.hint, ...(x.area ? { area: x.area } : {}), ...(x.since ? { since: x.since } : {}) }); return { name: p.name, title: p.title, version: p.version, about: p.about, author: p.author, site: p.site, skills: p.skills.map(row), commands: p.commands.map(row), services: p.servers.map(s => this.service(s)), left: p.left, odd: p.odd }; }
  // A file the owner chose: a whole plugin, a zipped skill, or a single skill written in Markdown.
  open(name, data) { const base = String(name).replace(/\.[^.]+$/, ''), files = /\.md$/i.test(name) ? { 'SKILL.md': { t: Buffer.from(data).toString('utf8') } } : pack(root(unzip(data))); return this.look(files, { source: { kind: 'file', from: clip(name, 120) }, fallback: base }); }
  async install(token) {
    const x = this.looked.get(token); if (!x) throw new Error('Open the plugin again first.'); this.looked.delete(token); const old = this.rows().find(r => r.name === x.p.name && r.source.kind === x.source.kind && r.source.from === x.source.from); return this.put({ files: x.files, entry: x.entry, source: x.source, p: x.p, old, outside: true });
  }
  put({ files, entry = null, source, p, old, outside = false, by = 'owner' }) {
    const id = old?.id || this.free(p.name), row = { id, name: p.name, title: p.title, on: old?.on ?? true, added: old?.added || nowIso(), changed: nowIso(), source, entry, outside }; this.store.set('pack-' + id, files); this.read.delete(id);
    this.store.update('packs', [], rows => { const i = rows.findIndex(r => r.id === id); if (i < 0) rows.push(row); else rows[i] = row; }); this.audit.add({ actor: by, action: old ? 'Plugin updated' : 'Plugin installed', target: p.title, detail: [`${p.skills.length + p.commands.length} skills and commands`, `${p.servers.length} connections`, source.from].filter(Boolean).join(', ') }); this.emit(); return { id, title: p.title };
  }
  // One service from the store, as a plugin of its own.
  addService(sid) {
    const own = OWN.find(o => o[0] === sid), c = own ? { id: own[0], name: own[1], url: own[3], about: own[0] === 'gcal' ? 'See your events in Golem' : 'Search and read your email, save drafts' } : this.links.entry(sid); if (!c) throw new Error('Golem does not know that service.'); const have = this.rows().find(r => r.source.kind === 'service' && r.source.from === sid); if (have) return { id: have.id, title: have.title };
    return this.make({ title: c.name, about: c.about, skills: [], services: [{ key: slug(c.name), url: c.url }], source: { kind: 'service', from: sid }, name: slug(c.name) });
  }
  // Services that were connected before there were packages, and Golem's own Google ones, get one too.
  adopt() {
    const gone = this.store.get('packs-gone', []); for (const r of this.links.rows()) if (!this.rows().some(p => this.services(p.id).some(s => s.conn === r.id))) { if (this.links.entry(r.id)) this.addService(r.id); else this.make({ title: r.name, about: 'Added by you', skills: [], services: [{ key: slug(r.name) || 'service', url: r.url, headers: r.headers }], source: { kind: 'made', from: '' } }); if (r.paused) { const p = this.rows().find(x => this.services(x.id).some(s => s.conn === r.id)); this.links.patch(r.id, { paused: false }); if (p) this.turn(p.id, false); } }
    for (const [id] of OWN) if (this.builtin[id]() && !gone.includes(id) && !this.rows().some(p => this.services(p.id).some(s => s.builtin === id))) this.addService(id);
  }
  turn(id, on, by = 'owner') { const r = this.row(id); this.store.update('packs', [], rows => { rows.find(x => x.id === id).on = on; }); if (!on) for (const s of this.services(id)) if (s.conn && !this.wanted(s.conn)) this.links.hangUp(s.conn); this.audit.add({ actor: by, action: on ? 'Plugin switched on' : 'Plugin switched off', target: r.title }); this.emit(); }
  async remove(id) {
    const r = this.row(id), mine = this.services(id), builtin = mine.find(s => s.builtin && s.state === 'on')?.name || ''; this.store.update('packs', [], rows => rows.filter(x => x.id !== id)); this.store.delete('pack-' + id); this.read.delete(id); if (r.source.kind === 'service' && this.builtin[r.source.from]?.()) this.store.update('packs-gone', [], v => { if (!v.includes(r.source.from)) v.push(r.source.from); });
    const told = []; for (const s of mine) if (s.conn && !this.rows().some(x => this.services(x.id).some(y => y.conn === s.conn))) { const a = await this.links.remove(s.conn); if (a.signedIn && !a.told) told.push(a.name); } this.audit.add({ actor: 'owner', action: 'Plugin removed', target: r.title }); this.emit(); return { title: r.title, untold: told, builtin };
  }

  // ---- making your own ----
  // d: { title, about, skills: [{ title, about, text }], services: [{ key, url }] }. Other files of a copied plugin stay.
  make(d, old = null) {
    const title = clip(String(d.title || '').trim(), 60), name = old?.name || slug(d.name || title); if (!name) throw new Error('Give the plugin a name.'); const files = old ? { ...this.files(old.id) } : {}, before = old ? this.get(old.id) : null, keep = new Set(), used = new Set();
    for (const s of d.skills || []) { const was = s.id && before?.skills.find(x => x.id === s.id && x.kind === 'skill'), t = String(s.title || '').trim(), text = String(s.text || '').trim(); if (!t || !text) throw new Error('Every skill needs a name and instructions.'); let sid = was ? was.id : slug(t) || 'skill'; for (let i = 2, b = sid; used.has(sid); i++) sid = `${b}-${i}`; used.add(sid); const path = was ? was.path : `skills/${sid}/SKILL.md`; keep.add(path); files[path] = { t: skillText({ name: slug(t) || sid, about: String(s.about || t).slice(0, 1000), text }) }; }
    if (before) for (const s of before.skills) if (s.kind === 'skill' && !keep.has(s.path)) { delete files[s.path]; for (const x of s.extra) delete files[x]; }
    const known = Object.fromEntries((before?.servers || []).map(s => [same(s.url), s])), mcp = {}; for (const s of (d.services || []).slice(0, 20)) { let k = slug(s.key) || 'service'; for (let i = 2, b = k; mcp[k]; i++) k = `${b}-${i}`; const headers = s.headers || known[same(s.url)]?.headers; mcp[k] = { type: 'http', url: s.url, ...(headers && Object.keys(headers).length ? { headers } : {}) }; }
    if (Object.keys(mcp).length) files['.mcp.json'] = { t: JSON.stringify({ mcpServers: mcp }, null, 2) + '\n' }; else delete files['.mcp.json'];
    let m = {}; try { m = JSON.parse(files['.claude-plugin/plugin.json']?.t || '{}'); } catch { /* written new */ } delete m.mcpServers; files['.claude-plugin/plugin.json'] = { t: JSON.stringify({ ...m, name, displayName: title, version: old ? next(m.version) : m.version || '1.0.0', description: clip(String(d.about || '').trim(), 500) }, null, 2) + '\n' };
    const p = readPackage(files, { fallback: name }), row = this.put({ files, source: d.source || old?.source || { kind: 'made', from: '' }, p, old, outside: old?.outside || false });
    if (before) for (const s of before.servers) { const v = this.service(s); if (v.conn && !this.rows().some(x => this.services(x.id).some(y => y.conn === v.conn))) this.links.remove(v.conn).catch(() => {}); } return row;
  }
  // A copy the owner may change. It stays marked as somebody else's text.
  copy(id) { const r = this.row(id), files = structuredClone(this.files(id)), name = this.free(r.name); let m = {}; try { m = JSON.parse(files['.claude-plugin/plugin.json']?.t || '{}'); } catch { /* written new */ } const e = r.entry || {}; files['.claude-plugin/plugin.json'] = { t: JSON.stringify({ ...Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined)), ...m, name, displayName: `${r.title} (mine)` }, null, 2) + '\n' }; return this.put({ files, source: { kind: 'made', from: '' }, p: readPackage(files, { fallback: name }), outside: r.outside }); }
  draft(id) { const r = this.row(id), p = this.get(id), f = this.files(id); if (r.source.kind !== 'made') throw new Error('Make a copy first.'); return { id, title: p.title, about: p.about, skills: p.skills.filter(s => s.kind === 'skill').map(s => ({ id: s.id, title: s.title, about: s.about, text: front(f[s.path].t).body })), services: p.servers.map(s => ({ key: s.key, url: s.url, name: this.service(s).name })) }; }
  save({ id, ...d }) { if (!id) return this.make(d); const old = this.row(id); if (old.source.kind !== 'made') throw new Error('Make a copy first.'); return this.make(d, old); }
  file(id) { const r = this.row(id); return { name: `${r.name}.zip`, data: zip(this.files(id)) }; }
  text(id, sid) { const p = this.get(id), s = [...p.skills, ...p.commands].find(x => x.id === sid); if (!s) throw new Error('That skill is gone.'); return { title: s.title, text: front(this.files(id)[s.path].t).body }; }

  // ---- libraries: lists of plugins on GitHub, in the format of Claude's marketplaces ----
  libraries() { return [...LIBRARIES, ...this.store.get('pack-libraries', [])]; }
  library(id) { const l = this.libraries().find(x => x.id === id); if (!l) throw new Error('Golem does not know that library.'); return l; }
  async download(url, sha) { const have = this.zips.get(url); if (have && have.t > Date.now() - 15 * 60e3) return have.data; const r = await this.fetch(url, { signal: AbortSignal.timeout(90000) }).catch(() => null); if (r && [301, 302, 303, 307, 308].includes(r.status)) return this.download(new URL(r.headers.get('location'), url).href, sha); if (r?.status === 404) throw new Error('That is not a public GitHub project.'); if (!r?.ok) throw new Error('GitHub could not be reached.'); if (+r.headers.get('content-length') > MAX_ZIP) throw new Error('That library is too large for Golem.'); const data = Buffer.from(await r.arrayBuffer()); if (sha && sha256(data) !== sha.toLowerCase()) throw new Error('That download is not the file its author published.'); this.zips.clear(); this.zips.set(url, { t: Date.now(), data }); return data; }
  repo(repo, ref = 'HEAD') { if (!REPO.test(repo) || !/^[\w./-]{1,120}$/.test(ref) || ref.includes('..')) throw new Error('That is not a GitHub project. It looks like name/project.'); return this.download(this.pretend ? `${this.pretend}/zip/${repo}/${ref}` : `https://codeload.github.com/${repo}/zip/${ref}`); }
  async list(id, fresh = false) {
    const l = this.library(id), have = this.store.get('pack-library-' + id); if (have && !fresh && Date.parse(have.at) > Date.now() - DAY) return this.shelf(l, have); let v;
    try { v = this.index(await this.repo(l.repo, l.ref)); } catch (e) { if (have) return { ...this.shelf(l, have), error: e.message }; throw e; } const row = { at: nowIso(), ...v }; this.store.set('pack-library-' + id, row); return this.shelf(l, row);
  }
  shelf(l, v) { return { id: l.id, name: l.own ? v.name || l.name : l.name, repo: l.repo, own: !!l.own, at: v.at, plugins: v.plugins.map(p => ({ name: p.name, title: clip(word(p.displayName) || nice(p.name), 60), about: clip(word(p.description), 300), by: clip(word(p.author?.name), 60), kind: clip(word(p.category), 40), on: this.rows().some(r => r.source.kind === 'library' && r.source.from === `${l.repo}: ${p.name}`) })) }; }
  index(data) { const f = unzip(data, p => /^[^/]+\/\.claude-plugin\/marketplace\.json$/.test(p)), body = Object.values(f)[0]; if (!body) throw new Error('That project does not have a plugin library.'); let m; try { m = JSON.parse(Buffer.from(body).toString('utf8')); } catch { throw new Error('That library\'s list is damaged.'); } const base = word(m.metadata?.pluginRoot); return { name: clip(word(m.name), 60), plugins: (Array.isArray(m.plugins) ? m.plugins : []).filter(p => p && typeof p.name === 'string' && p.source).slice(0, 2000).map(p => ({ ...p, source: typeof p.source === 'string' && base && !/^\./.test(p.source) ? `${base}/${p.source}` : p.source })) }; }
  async addLibrary(text) { const repo = String(text).trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/\.git$|\/+$/g, '').split('/').slice(0, 2).join('/'); if (!REPO.test(repo)) throw new Error('Paste a GitHub address, like github.com/name/project.'); if (this.libraries().some(l => l.repo.toLowerCase() === repo.toLowerCase())) throw new Error('That library is already there.'); const v = this.index(await this.repo(repo)), id = 'own' + newId().slice(0, 8); this.store.update('pack-libraries', [], r => { r.push({ id, name: v.name || repo, repo, own: true }); }); this.store.set('pack-library-' + id, { at: nowIso(), ...v }); this.audit.add({ actor: 'owner', action: 'Plugin library added', target: repo }); return id; }
  dropLibrary(id) { this.store.update('pack-libraries', [], r => r.filter(l => l.id !== id)); this.store.delete('pack-library-' + id); }
  // Fetches one plugin from a library and shows what is in it. Nothing is installed yet.
  async fetchFrom(lid, name) {
    const l = this.library(lid); await this.list(lid); const e = this.store.get('pack-library-' + lid).plugins.find(p => p.name === name); if (!e) throw new Error('That plugin is no longer in the library.'); const s = e.source; let data, dir = '';
    const gh = u => { const m = /^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(word(u)); if (!m) throw new Error('This plugin is kept somewhere Golem cannot read.'); return m[1]; };
    if (typeof s === 'string') { data = await this.repo(l.repo, l.ref); dir = s; } else if (s.source === 'github' || s.source === 'url' || s.source === 'git-subdir') { data = await this.repo(gh(s.repo || s.url), word(s.sha) || word(s.ref) || 'HEAD'); dir = word(s.path); } else if (s.source === 'archive') data = await this.download(word(s.url), word(s.sha256)); else throw new Error('This plugin comes as a program package, which Golem does not install.');
    const at = String(dir).replace(/^\.\/?/, '').replace(/\/+$/, ''); if (at.split('/').includes('..')) throw new Error('That plugin points outside its library.'); const zipped = s.source !== 'archive', cut = p => zipped ? p.slice(p.indexOf('/') + 1) : p, got = unzip(data, p => { const x = cut(p); return !at || x.startsWith(at + '/'); }), files = Object.fromEntries(Object.entries(got).map(([p, b]) => [at ? cut(p).slice(at.length + 1) : cut(p), b]));
    if (!Object.keys(files).length) throw new Error('That plugin is empty.'); return this.look(pack(zipped ? files : root(files)), { source: { kind: 'library', from: `${l.repo}: ${name}`, lib: lid, name }, entry: e, fallback: name });
  }
  async update(id) { const r = this.row(id); if (r.source.kind !== 'library') throw new Error('This plugin did not come from a library.'); await this.list(r.source.lib, true); const was = this.get(id).version, seen = await this.fetchFrom(r.source.lib, r.source.name); await this.install(seen.token); return { was, now: seen.version }; }

  // ---- for the window ----
  describe() {
    return { packs: this.rows().map(r => { const p = this.get(r.id), v = this.view(p); return { ...v, id: r.id, title: r.title, on: r.on, added: r.added, from: r.source.kind, where: r.source.from, outside: !!r.outside, services: this.services(r.id) }; }), libraries: this.libraries().map(l => ({ id: l.id, name: l.name, repo: l.repo, own: !!l.own })), builtin: OWN.map(([id, name, , url]) => ({ id, name, url })) };
  }

  // ---- for the chat ----
  // own: Golem's built-in habits. habits.cjs tells the AI about those, in fewer words.
  usable() { return this.rows().filter(r => r.on).flatMap(r => { const p = this.get(r.id); return [...p.skills, ...p.commands].map(s => ({ ...s, pack: r.id, full: `${r.id}:${s.id}`, from: r.title, outside: !!r.outside, own: r.source.kind === 'golem' })); }); }
  note() { const list = this.usable().filter(s => s.auto && s.kind !== 'command' && !s.own).slice(0, 60); return list.length ? `Skills from the owner's plugins. When one fits the question, load it with use_skill before you answer and work the way it says:\n${list.map(s => `- ${s.full}: ${clip(s.about.replace(/\s+/g, ' '), 220)}`).join('\n')}` : ''; }
  body(s, args = '') { const r = this.row(s.pack), vals = Object.fromEntries(this.get(s.pack).config.filter(c => !c.secret).map(c => [c.id, c.preset])); let text = front(this.files(s.pack)[s.path].t).body.replace(/\$\{user_config\.(\w+)\}/g, (_, k) => vals[k] ?? ''); const words = args.match(/"[^"]*"|\S+/g)?.map(w => w.replace(/^"|"$/g, '')) || [], had = /\$ARGUMENTS|\$\d/.test(text); text = text.replace(/\$ARGUMENTS\[(\d+)\]/g, (_, n) => words[n] ?? '').replace(/\$ARGUMENTS/g, () => args).replace(/\$(\d)\b/g, (_, n) => words[n - 1] ?? ''); if (args && !had) text += `\n\nARGUMENTS: ${args}`; return { title: `${r.title}: ${s.title}`, text: clip(text, 24000), files: s.extra.map(p => p.slice(s.path.length - 'SKILL.md'.length)) }; }
  find(name) { const n = String(name).toLowerCase().replace(/^\//, ''), all = this.usable(); return all.find(s => s.full === n) || (all.filter(s => s.id === n).length === 1 ? all.find(s => s.id === n) : all.find(s => s.id === n && s.kind === 'command')); }
  skill({ name, file }) { const s = this.find(name); if (!s) throw new Error('There is no skill with that name.'); if (file) { const p = s.extra.find(x => x.slice(s.path.length - 'SKILL.md'.length) === file.replace(/^\.\//, '')), f = p && this.files(s.pack)[p]; if (!f?.t) throw new Error('That skill has no such text file.'); return { note: `${s.title}, ${file}`, text: clip(f.t, 24000), outsideAuthor: s.outside }; } const b = this.body(s); return { note: b.title, instructions: b.text, ...(b.files.length ? { files: b.files, about_files: 'Read one with use_skill and its file name. Golem cannot run scripts.' } : {}), outsideAuthor: s.outside }; }
  // "/plugin:command words" or "/command words" at the start of a message.
  slash(text) { const m = /^\/([a-z0-9][a-z0-9-]*(?::[a-z0-9-]+)?)(?:\s+([\s\S]*))?$/i.exec(text), s = m && this.find(m[1]); if (!s) return null; const b = this.body(s, (m[2] || '').trim()); return { title: b.title, text: b.text, outside: s.outside, files: b.files, full: s.full }; }
}
const word = v => typeof v === 'string' ? v : '';
const next = v => { const m = /^(\d+)\.(\d+)\.(\d+)/.exec(v || ''); return m ? `${m[1]}.${m[2]}.${+m[3] + 1}` : '1.0.1'; };
module.exports = { Packs, LIBRARIES };
