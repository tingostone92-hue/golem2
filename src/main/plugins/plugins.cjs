'use strict';
// Connections: the services inside plugins, through the same open standard Claude's connectors use (MCP). Golem is the
// client. No code from a service ever runs here: Golem only sends requests and reads the answers. Packages: packs.cjs.
// Each tool becomes an ordinary Golem action, so the permission check, approvals, the log and Pause all apply to it.
const { Client, StreamableHTTPClientTransport, UnauthorizedError } = require('@modelcontextprotocol/client');
const { newId, nowIso, clip } = require('../core/util.cjs'), { looksLikeSteering } = require('../ai/policy.cjs'), { tokens } = require('../knowledge/search.cjs');
const { CATALOG, CLOSED } = require('./catalog.cjs'), { SEALED } = require('../integrations/agentmail.cjs'), { makeFetch, pluginUrl } = require('./net.cjs'), { Session, doorway, problem } = require('./signin.cjs'), { restore, inputFor, readable, signature, said } = require('./tools.cjs');
const MODES = ['allow', 'ask', 'off'], AT_ONCE = 40, MAX_TOOLS = 150, QUIET = 10 * 60e3, WAIT = 90e3, REGISTRY = 'https://registry.modelcontextprotocol.io/v0.1/servers';

class Plugins {
  constructor({ store, vault, audit, actions, permissions, google, openLink, version = '3', pretend = '' }) {
    Object.assign(this, { store, vault, audit, actions, permissions, google, openLink, version, pretend }); this.fetch = makeFetch(pretend); this.open = new Map(); this.queue = new Map(); this.now = new Map(); this.made = new Map(); this.flow = null; this.listeners = new Set(); this.enabled = () => true;
    this.catalog = pretend ? CATALOG.map(c => ({ ...c, real: c.url, url: `${pretend}/${c.id}` })) : CATALOG; this.registry = pretend ? pretend + '/registry' : REGISTRY; this.build();
  }
  emit() { this.build(); for (const fn of this.listeners) fn(); }
  rows() { return this.store.get('plugins', []); }
  row(id) { const r = this.rows().find(x => x.id === id); if (!r) throw new Error('That plugin is not connected.'); return r; }
  put(row) { this.store.update('plugins', [], rows => { const i = rows.findIndex(x => x.id === row.id); if (i < 0) rows.push(row); else rows[i] = row; }); this.emit(); }
  patch(id, p) { const r = this.rows().find(x => x.id === id); if (r) this.put({ ...r, ...p }); }
  entry(id) { return this.catalog.find(c => c.id === id); }
  describe() {
    const rows = this.rows();
    return { signingIn: this.flow?.id || '', closed: CLOSED, plugins: rows.map(r => ({ id: r.id, name: r.name, about: r.about, kind: r.kind, site: new URL(r.url).hostname, custom: !!r.custom, sign: r.sign, status: r.status, error: r.error || '', added: r.added, used: r.used || '', tools: r.tools.map(t => ({ name: t.name, title: t.title, about: t.about, read: t.read, danger: !!t.danger, mode: t.mode, changed: !!t.changed })) })),
      store: this.catalog.map(c => ({ id: c.id, name: c.name, kind: c.kind, about: c.about, sign: c.sign, need: c.need || '', keyPage: c.keyPage || '', keyHint: c.keyHint || '', url: c.real || c.url, on: rows.some(r => r.id === c.id) })) };
  }

  // ---- talking to a plugin ----
  session(row) { return new Session({ vault: this.vault, name: 'plugin-' + row.id, label: row.name }); }
  signer(row, session) {
    if (row.sign === 'google') return { token: async () => { const a = this.google.find(row.need); if (!a) throw problem('Connect your Google account in Systems, Accounts first.', 'signin'); return this.google.token(a.id); } };
    if (row.sign === 'key') return { token: async () => session.data.key }; session.local = !!this.pretend; return session;
  }
  // Headers a package asks for. ${NAME} is filled in with what the owner typed, which stays in the vault.
  headers(row, session) { return Object.fromEntries(Object.entries(row.headers || {}).map(([k, v]) => [k, v.replace(/\$\{(?:user_config\.)?([A-Za-z_]\w*)(?::-([^}]*))?\}/g, (_, n, d) => session.data.values?.[n] || d || '').replace(/[\r\n]/g, '')])); }
  async dial(row, session, signal) {
    const tryOnce = async mode => {
      const client = new Client({ name: 'Golem', version: this.version }, { capabilities: { elicitation: { form: {} } }, versionNegotiation: { mode, probe: { timeoutMs: 12000 } } }), transport = new StreamableHTTPClientTransport(new URL(row.url), { ...(row.sign === 'headers' ? { requestInit: { headers: this.headers(row, session) } } : { authProvider: this.signer(row, session) }), fetch: this.fetch });
      client.onerror = () => {}; client.setRequestHandler('elicitation/create', r => this.question(row, r.params)); try { await client.connect(transport, { signal, timeout: 30000 }); } catch (e) { client.close().catch(() => {}); throw Object.assign(e, { transport }); } return client;
    };
    try { return await tryOnce('auto'); } catch (e) { if (signal?.aborted || e.code === 'signin' || e.code === 'reconnect' || UnauthorizedError.isInstance(e) || session.visited) throw e; return tryOnce('legacy'); }
  }
  // Keeps the line open for a while, so a chat with several steps does not start over each time.
  async line(row) {
    const have = this.open.get(row.id); if (have) { clearTimeout(have.timer); have.timer = setTimeout(() => this.hangUp(row.id), QUIET); have.timer.unref?.(); return have.client; }
    const client = await this.dial(row, this.session(row)), timer = setTimeout(() => this.hangUp(row.id), QUIET); timer.unref?.(); this.open.set(row.id, { client, timer }); client.onclose = () => { if (this.open.get(row.id)?.client === client) this.hangUp(row.id); }; return client;
  }
  hangUp(id) { const x = this.open.get(id); if (!x) return; this.open.delete(id); clearTimeout(x.timer); x.client.close().catch(() => {}); }
  hangUpAll() { for (const id of [...this.open.keys()]) this.hangUp(id); }
  words(row, e) {
    const raw = clip(String(e?.message || ''), 200), http = e?.status || e?.data?.status;
    if (e?.code === 'reconnect' || e?.code === 'signin') return e.message; if (e?.code === 'denied' || e?.code === 'timeout' && e.transport === undefined) return e.message;
    if (UnauthorizedError.isInstance(e) || http === 401 || (['key', 'headers'].includes(row.sign) && /authori[sz]ation|credential/i.test(raw))) return row.sign === 'google' ? 'Google did not accept Golem\'s app details. Make them again with the one-page setup in Systems, Accounts.' : ['key', 'headers'].includes(row.sign) ? `${row.name} did not accept that key.` : `Sign in to ${row.name} again.`;
    if (/registration|register|client id metadata/i.test(raw)) return `${row.name} does not let a new app connect by itself, so Golem cannot use it.`; if (http === 403) return `${row.name} says this account may not do that.`; if (http === 429) return `${row.name} says it is too busy. Try again later.`;
    if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|fetch failed|EAI_AGAIN/.test(raw + e?.cause?.code)) return `${row.name} could not be reached.`; return `${row.name} did not answer the way Golem expected.`;
  }
  // Some plugins ask one more question before they act. The owner sees it like any other approval.
  async question(row, q) {
    const c = this.now.get(row.id); if (!c || (q.mode && q.mode !== 'form')) return { action: 'decline' }; const content = yesTo(q.requestedSchema); if (!content) { c.unanswered = true; return { action: 'decline' }; }
    c.hold(); try {
      const action = { id: 'plugin_question', title: `${row.name} asks`, level: 4, scope: 'plugins' }, input = { question: clip(q.message, 3000), ...content }, ask = this.permissions.request(action, input, { actor: c.ctx.actor, reason: `${row.name} wants to be sure`, summary: clip(q.message, 400), ref: c.ctx.ref || null });
      c.ctx.onApproval?.(ask); if (await this.permissions.wait(ask.id, c.ctx.signal) !== 'approved') { c.refused = true; return { action: 'decline' }; } this.permissions.redeem(ask.id, action, input); return { action: 'accept', content };
    } finally { c.go(); }
  }
  // One request at a time per plugin.
  // Email with Gid Bot can hold the owner's password for approvals, so no plugin opens it for an agent.
  sealed(v) { if (JSON.stringify(v ?? '').toLowerCase().includes(SEALED)) throw new Error('This touches email with Gid Bot, which can hold the owner\'s password. Golem does not open it.'); return v; }
  use(id, tool, args, ctx = {}) { const before = this.queue.get(id) || Promise.resolve(), job = before.catch(() => {}).then(() => this.ask(id, tool, this.sealed(args), ctx)).then(r => this.sealed(r)); this.queue.set(id, job); job.catch(() => {}).finally(() => { if (this.queue.get(id) === job) this.queue.delete(id); }); return job; }
  async ask(id, tool, args, ctx) {
    const row = this.row(id), t = row.tools.find(x => x.name === tool); if (!this.enabled(id) || !t || t.mode === 'off') throw new Error(`${row.name} is switched off for this.`); ctx.signal?.throwIfAborted();
    const ctl = new AbortController(); let timer; const c = { ctx, hold: () => clearTimeout(timer), go: () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(problem(`${row.name} took too long.`, 'slow')), WAIT); } }; c.go(); this.now.set(id, c); const signal = ctx.signal ? AbortSignal.any([ctx.signal, ctl.signal]) : ctl.signal;
    try {
      const client = await this.line(row), result = await client.callTool({ name: tool, arguments: restore(args, t.schema, t.schema) }, { signal, timeout: 3600e3, toolDefinition: { name: t.name, inputSchema: t.schema } }), text = said(result);
      if (c.refused) throw problem('You said no.', 'refused'); if (result.isError) throw Object.assign(new Error(c.unanswered ? `${row.name} asked something Golem cannot show here, so nothing was done.` : `${row.name} could not do that.`), { code: 'plugin', outside: clip(text, 4000) });
      this.store.update('plugins', [], rows => { const r = rows.find(x => x.id === id); if (r) { r.used = nowIso(); r.status = 'ok'; r.error = ''; } }); return { note: row.name, text: clip(text, 28000) };
    } catch (e) {
      if (ctx.signal?.aborted) throw ctx.signal.reason; if (['refused', 'plugin'].includes(e.code)) throw e; this.hangUp(id); if (ctl.signal.aborted) throw ctl.signal.reason;
      if (c.refused) throw problem('You said no.', 'refused'); const message = this.words(row, e), sign = ['signin', 'reconnect'].includes(e.code) || UnauthorizedError.isInstance(e); if (sign) this.patch(id, { status: 'signin', error: message });
      // The plugin's own words go to the AI fenced as outside text, never as Golem's.
      throw Object.assign(new Error(t.read ? message : message + ' Check there whether it went through before trying again.'), { outside: clip(e.message, 600) });
    } finally { clearTimeout(timer); this.now.delete(id); }
  }

  // ---- connecting ----
  toolRows(row, list, old = []) {
    const canWrite = row.sign !== 'google' || !row.write || !!this.google.find(row.write);
    return list.filter(t => typeof t.name === 'string' && t.name.length <= 128).slice(0, MAX_TOOLS).map(t => {
      const read = t.annotations?.readOnlyHint === true || !!row.facts, sig = signature(t), was = old.find(x => x.name === t.name), about = clip(t.description, 900), odd = looksLikeSteering(t.description);
      let mode = was?.mode || (odd ? 'off' : read && !row.custom ? 'allow' : 'ask'), changed = !!was && was.sig !== sig && !!row.custom; if (changed && mode === 'allow') mode = 'ask'; if (mode === 'allow' && !read) mode = 'ask';
      return { name: t.name, title: clip(t.title || t.annotations?.title || readable(t.name), 80), about, read, danger: t.annotations?.destructiveHint === true, sig, mode, schema: t.inputSchema || { type: 'object' }, ...(changed || (was?.changed && !changed) ? { changed: true } : {}) };
    }).filter(t => t.read || canWrite);
  }
  cancel() { this.flow?.stop(problem('Sign-in was cancelled.', 'cancelled')); }
  async connect({ id, url, name, key, headers = null, values = {} }) {
    if (this.flow) throw new Error('A sign-in is already open in your browser.'); const c = id && this.entry(id), old = id && this.rows().find(x => x.id === id); if (id && !c && !old) throw new Error('Golem does not know that plugin.');
    const base = old || (c ? { id: c.id, name: c.name, about: c.about, kind: c.kind, url: c.url, sign: c.sign, ...(c.need ? { need: c.need, write: c.write } : {}), ...(c.facts ? { facts: true } : {}) } : { id: 'own' + newId().slice(0, 8), name: clip(name || '', 40), about: 'Added by you', kind: 'Added by you', url: this.pretend && url.startsWith(this.pretend) ? url : pluginUrl(url).href, sign: key ? 'key' : headers && Object.keys(headers).length ? 'headers' : 'oauth', ...(headers && Object.keys(headers).length ? { headers } : {}), custom: true });
    if (!old && this.rows().some(r => r.url === base.url)) throw new Error('That plugin is already connected.'); if (base.sign === 'google' && !this.google.find(base.need)) throw problem('Connect your Google account first.', 'google');
    const session = this.session(base); if (base.sign === 'key') { const k = String(key || '').trim(); if (k) { if (/\s/.test(k) || k.length > 2000) throw new Error('That does not look like a key.'); session.data.key = k; } if (!session.data.key) throw new Error('Paste the key first.'); }
    if (base.sign === 'headers') { for (const [k, v] of Object.entries(values)) if (v) session.data.values = { ...session.data.values, [k]: String(v).trim() }; const need = Object.values(base.headers).flatMap(v => [...v.matchAll(/\$\{(?:user_config\.)?([A-Za-z_]\w*)\}/g)].map(m => m[1])); if (need.some(n => !session.data.values?.[n])) throw new Error('Fill in every box first.'); }
    const before = this.vault.get('plugin-' + base.id), ctl = new AbortController(); let door, client; this.flow = { id: base.id, stop: e => { door?.stop(e); ctl.abort(e); } };
    try {
      if (['google', 'key', 'headers'].includes(base.sign)) client = await this.dial(base, session, ctl.signal);
      else {
        door = await doorway(session, { openLink: u => { session.visited = true; this.emit(); this.openLink(u); } }); delete session.data.client; delete session.data.tokens; delete session.data.found;
        try { client = await this.dial(base, session, ctl.signal); } catch (e) { if (!session.visited || !e.transport) throw e; const back = await door.got; await e.transport.finishAuth(back); session.visited = false; client = await this.dial(base, session, ctl.signal); }
      }
      const { tools } = await client.listTools(undefined, { signal: ctl.signal, timeout: 30000 }), about = client.getServerVersion() || {}; if (!base.name) base.name = clip(about.title || about.name || new URL(base.url).hostname, 40);
      // Google lists its tools to anyone, so ask for something small to be sure the sign-in really works.
      if (base.sign === 'google') { const probe = tools.find(t => ['list_recent_files', 'list_task_lists'].includes(t.name)); if (probe) { const r = await client.callTool({ name: probe.name, arguments: {} }, { signal: ctl.signal, timeout: 30000 }); if (r.isError) throw Object.assign(new Error('refused'), { said: clip(said(r), 200) }); } }
      const row = { ...base, status: 'ok', error: '', paused: false, added: old?.added || nowIso(), tools: this.toolRows(base, tools, old?.tools) }; if (['key', 'headers'].includes(base.sign)) session.save(); this.hangUp(row.id); this.put(row);
      this.audit.add({ actor: 'owner', action: 'Plugin connected', target: row.name, detail: `${new URL(row.url).hostname}, ${row.tools.length} tools` }); return { id: row.id, name: row.name, tools: row.tools.length };
    } catch (e) {
      this.why = clip([e.message, e.cause?.message, e.cause?.code].filter(Boolean).join(' / '), 300); // the technical reason, for the live check
      if (before) this.vault.set('plugin-' + base.id, before, { label: base.name }); else this.vault.delete('plugin-' + base.id); const said = e.said ? `${base.name} answered: ${e.said}` : ctl.signal.aborted ? ctl.signal.reason.message : this.words({ ...base, name: base.name || 'That plugin' }, e);
      this.audit.add({ actor: 'owner', action: 'Plugin not connected', target: base.name || base.url, outcome: 'failed', detail: said }); throw problem(said, e.code === 'cancelled' ? 'cancelled' : 'plugin');
    } finally { door?.close(); client?.close().catch(() => {}); this.flow = null; this.emit(); }
  }
  // Looks whether the tools are still the same.
  async refresh(id) { const row = this.row(id); try { const client = await this.line(row), { tools } = await client.listTools(undefined, { cacheMode: 'refresh', timeout: 30000 }); this.put({ ...this.row(id), status: 'ok', error: '', checked: nowIso(), tools: this.toolRows(row, tools, this.row(id).tools) }); } catch (e) { this.hangUp(id); const sign = ['signin', 'reconnect'].includes(e.code) || UnauthorizedError.isInstance(e); this.patch(id, { ...(sign ? { status: 'signin' } : {}), error: this.words(row, e) }); throw new Error(this.words(row, e)); } }
  async refreshAll() { for (const r of this.rows()) if (this.enabled(r.id) && r.status === 'ok') await this.refresh(r.id).catch(() => {}); }
  setMode(id, names, mode) {
    if (!MODES.includes(mode)) throw new Error('Unknown choice.'); const row = this.row(id), tools = row.tools.map(t => names.includes(t.name) ? { ...t, mode: mode === 'allow' && !t.read ? t.mode : mode, changed: false } : t); if (mode === 'allow' && names.length === 1 && !row.tools.find(t => t.name === names[0])?.read) throw new Error('This can change things, so Golem always asks first.');
    this.put({ ...row, tools }); this.audit.add({ actor: 'owner', action: 'Plugin permission changed', target: row.name, detail: `${names.length === 1 ? row.tools.find(t => t.name === names[0])?.title : names.length + ' tools'}: ${mode}` });
  }
  async remove(id) {
    const row = this.row(id), { data } = this.session(row); this.hangUp(id); this.vault.delete('plugin-' + id); this.store.update('plugins', [], rows => rows.filter(x => x.id !== id)); this.emit(); let told = false; const at = data.found?.authorizationServerMetadata?.revocation_endpoint, token = data.tokens?.set?.refresh_token || data.tokens?.set?.access_token, info = data.client?.info;
    if (at && token && info) try { const r = await this.fetch(at, { method: 'POST', body: new URLSearchParams({ token, client_id: info.client_id, ...(info.client_secret ? { client_secret: info.client_secret } : {}) }), signal: AbortSignal.timeout(10000) }); told = r.ok; } catch { /* said below */ }
    this.audit.add({ actor: 'owner', action: 'Plugin removed', target: row.name, detail: told ? 'Access was also withdrawn there' : 'The sign-in was deleted here' }); return { told, name: row.name, signedIn: row.sign === 'oauth' && !!token };
  }
  // The public list of every plugin anyone has published. Nobody checks these, so they count as "added by you".
  async find(query, signal) {
    const r = await this.fetch(this.registry + '?' + new URLSearchParams({ search: query, limit: '60', version: 'latest' }), { headers: { Accept: 'application/json' }, signal: AbortSignal.any([AbortSignal.timeout(15000), ...(signal ? [signal] : [])]) }).catch(() => null); if (!r?.ok) throw new Error('The public plugin list could not be reached.'); const j = await r.json(), have = new Set(this.rows().map(x => x.url)), out = [];
    for (const { server: v } of j.servers || []) { const at = (v?.remotes || []).find(x => x.type === 'streamable-http' && /^https:\/\/[^{}]+$/.test(x.url || '') || (this.pretend && x.url?.startsWith(this.pretend))); if (!at) continue; const must = (at.headers || []).filter(x => x.isRequired); if (must.some(x => !/^authorization$/i.test(x.name))) continue; out.push({ name: clip(v.title || v.name.split('/').pop(), 40), by: clip(v.name.split('/')[0].split('.').reverse().join('.'), 60), about: clip(v.description, 200), url: at.url, key: must.length > 0, on: have.has(at.url) }); }
    return out;
  }

  // ---- offering tools to the chat ----
  build() {
    for (const id of this.made.keys()) this.actions.remove(id); this.made.clear();
    for (const row of this.rows()) if (this.enabled(row.id)) for (const t of row.tools) if (t.mode !== 'off') {
      const slug = (row.custom ? row.name : row.id).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 18) || 'own', stem = `x_${slug}_${t.name.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z0-9]+/g, '_')}`.slice(0, 56).replace(/_+$/, ''); let id = stem; for (let i = 2; this.made.has(id); i++) id = `${stem}_${i}`;
      this.actions.add({ id, title: `${row.name}: ${t.title}`, about: `[${row.name} plugin] ${t.about || t.title}`, scope: 'plugins', level: t.mode === 'allow' && t.read ? 1 : 4, untrusted: true, use: ['plugin'], input: inputFor(t.schema), summary: i => sum(i), run: (i, ctx) => this.use(row.id, t.name, i, ctx) }); this.made.set(id, { row: row.name, plugin: row.id, words: { name: new Set(tokens(row.name + ' ' + row.id)), title: new Set(tokens(readable(t.name) + ' ' + t.title)), about: new Set(tokens(t.about)) } });
    }
  }
  // Every tool costs the AI attention, and some providers refuse long lists, so a big collection is narrowed to what fits.
  pick(text, more = new Set()) {
    const all = [...this.made]; let ids = all.map(x => x[0]);
    if (all.length > AT_ONCE) { const words = new Set(tokens(text)), score = ({ words: w }) => { let n = 0; for (const x of words) n += (w.name.has(x) ? 6 : 0) + (w.title.has(x) ? 3 : 0) + (w.about.has(x) ? 1 : 0); return n; }; ids = all.map(([id, m]) => [id, more.has(id) ? 1000 : score(m)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, AT_ONCE).map(x => x[0]); }
    return [...(all.length > AT_ONCE ? ['find_plugin_tools'] : []), ...ids].map(id => this.actions.tool(id));
  }
  note() { const names = [...new Set([...this.made.values()].map(m => m.row))]; return names.length ? `Connected plugins: ${names.join(', ')}.${this.made.size > AT_ONCE ? ' Only some of their tools are listed; use find_plugin_tools to get others.' : ''}` : ''; }
  search(query) { const words = new Set(tokens(query)); return [...this.made].map(([id, m]) => { let n = 0; for (const x of words) n += (m.words.name.has(x) ? 6 : 0) + (m.words.title.has(x) ? 3 : 0) + (m.words.about.has(x) ? 1 : 0); return [id, n]; }).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id]) => { const a = this.actions.get(id); return { tool: id, about: clip(a.about, 160) }; }); }
}
const sum = i => clip(Object.entries(i).filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join(', '), 400);
// The smallest "yes, this once" a form accepts, or nothing when it wants something only a person can type.
function yesTo(schema) {
  const out = {}; for (const [k, v] of Object.entries(schema?.properties || {})) {
    const choices = (v.enum || (v.oneOf || v.anyOf || []).map(x => x.const)).filter(x => typeof x === 'string'), yes = choices.filter(x => /^(allow|accept|approve|confirm|yes|proceed)([ _-].*)?$/i.test(x) && !/(^|[ _-])(always|all|forever|session)([ _-]|$)/i.test(x)), best = yes.find(x => /once/i.test(x)) || yes[0];
    if (choices.length && !best && choices.some(x => /allow|accept|approve|always/i.test(x))) return null;
    if (best) out[k] = best; else if (v.type === 'boolean' && /confirm|approve|accept|proceed|agree|allow/i.test(k)) out[k] = true; else if ((schema.required || []).includes(k)) return null;
  } return out;
}
module.exports = { Plugins, yesTo };
