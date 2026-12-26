'use strict';
// AgentMail (agentmail.to): mailboxes made for assistants, opened with an API key instead of a sign-in.
// Mail from here is outside content, like all email. The key stays in the vault and only goes to AgentMail itself.
const { clip, sha256, sleep } = require('../core/util.cjs'), crypto = require('node:crypto');
const HOSTS = { us: 'https://api.agentmail.to', eu: 'https://api.agentmail.eu' }, CONSOLE = 'https://console.agentmail.to', KEY = 'agentmail', MAX_FILE = 50_000_000;
// AgentMail sets these itself. Everything else on a message is a label somebody chose.
const SYSTEM = new Set(['received', 'sent', 'delivered', 'bounced', 'complained', 'delayed', 'rejected', 'opened', 'unread', 'read', 'spam', 'blocked', 'unauthenticated', 'trash', 'starred', 'archived']);
const MARKS = { read: [['read'], ['unread']], unread: [['unread'], ['read']], star: [['starred'], []], unstar: [[], ['starred']], archive: [['archived'], []], 'move to inbox': [[], ['archived']], trash: [['trash'], []], restore: [[], ['trash']] };
// Gid Bot's inbox gets the owner's answers with a password in them. Nothing but Gid Bot's own script opens it: no list, no search, no agent, no copy on this PC.
const SEALED = 'gidbot@agentmail.to';
const has = (list, x) => list.includes(x), enc = encodeURIComponent;
// AgentMail's labels in the words the rest of Golem uses.
function labelsOf(raw = []) {
  const hidden = has(raw, 'trash') ? 'TRASH' : ['spam', 'blocked', 'unauthenticated'].some(x => has(raw, x)) ? 'SPAM' : '';
  return [hidden, !hidden && has(raw, 'received') && !has(raw, 'archived') && 'INBOX', has(raw, 'sent') && 'SENT', has(raw, 'unread') && 'UNREAD', has(raw, 'starred') && 'STARRED'].filter(Boolean);
}
class AgentMail {
  // slot: where the key and the list of inboxes are kept. A second account, such as Eshu's, gets a slot of its own and never shows in Email.
  constructor({ store, vault, audit, fetcher, base = '', wait = sleep, slot = KEY, title = 'AgentMail', where = 'Systems, Accounts' }) { Object.assign(this, { store, vault, audit, base, wait, slot, title, where, fetcher: fetcher || ((...a) => fetch(...a)) }); this.listeners = new Set(); this.mids = new Map(); }
  emit() { for (const fn of this.listeners) fn(); }
  state() { return this.store.get(this.slot, { region: 'us', inboxes: [] }); }
  may(p) { const l = this.state().permissions; return !Array.isArray(l) || l.includes(p); }
  accounts({ sealed = false } = {}) { if (!this.vault.has(this.slot)) return []; const caps = [this.may('message_read') && 'mail.read', this.may('message_send') && 'mail.draft', this.may('message_update') && 'mail.label'].filter(Boolean); return this.state().inboxes.filter(a => sealed || a.email !== SEALED).map(a => ({ ...a, role: 'agentmail', kind: 'agentmail', caps: a.off ? caps.filter(c => c !== 'mail.draft') : caps, status: this.state().refused ? 'reconnect' : 'ok' })); }
  sealed(id) { return this.state().inboxes.some(a => a.id === id && a.email === SEALED); }
  has(id) { return this.state().inboxes.some(a => a.id === id); }
  account(id) { const a = this.accounts({ sealed: true }).find(x => x.id === id); if (!a) throw new Error('That AgentMail inbox is not connected.'); return a; }
  change(fn) { this.store.update(this.slot, { region: 'us', inboxes: [] }, v => { fn(v); }); this.emit(); }
  patch(id, p) { this.change(v => { const a = v.inboxes.find(x => x.id === id); if (a) Object.assign(a, p); }); }
  describe() { const { scope = '', limit = null, inboxes } = this.state(); return { on: this.vault.has(this.slot), scope, limit, count: inboxes.length, link: CONSOLE, can: { create: scope !== 'inbox' && this.may('inbox_create'), change: this.may('inbox_update'), remove: scope !== 'inbox' && this.may('inbox_delete'), lists: this.may('list_entry_read') }, accounts: this.accounts({ sealed: true }).map(a => a.email === SEALED ? { ...a, sealed: true } : a) }; }

  // ---- talking to AgentMail ----
  async request(path, { method = 'GET', query = {}, body, signal, key = this.vault.get(this.slot), region = this.state().region, once = '' } = {}) {
    if (!key) throw new Error(`AgentMail is not connected. Add its key in ${this.where}.`);
    const q = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])), url = `${this.base || HOSTS[region]}/v0${path}${q.size ? '?' + q : ''}`, sending = !!once;
    for (let turn = 0; ; turn++) {
      let r, data = {}; try {
        r = await this.fetcher(url, { method, headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(once ? { 'Idempotency-Key': once } : {}) }, body: body && JSON.stringify(body), redirect: 'error', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000) });
        data = r.status === 204 ? {} : await r.json().catch(() => ({}));
      } catch (e) {
        if (signal?.aborted) throw e; if (turn < 1 && (method === 'GET' || once)) { await this.wait(800); continue; } // the same key makes AgentMail send it only once
        throw Object.assign(new Error(sending ? 'AgentMail did not answer, so this email may or may not have been sent. Look in Sent before you try again.' : 'AgentMail could not be reached.'), sending ? { code: 'unsure' } : {});
      }
      this.used?.({ from: sending && r.ok ? 'Sending email' : 'Reading and sorting', limited: r.status === 429 }); if (r.ok) return data; if (r.status === 429 && turn < 3 && data.code !== 'limit_exceeded') { await this.wait(Math.min(10, Math.max(1, Number(r.headers.get('retry-after')) || 1)) * 1000); continue; }
      const said = clip(String(data.message || data.fix || ''), 200), fail = (text, code = data.code || String(r.status), status = r.status) => { throw Object.assign(new Error(text), { code, status }); };
      // Its front door answers a wrong or removed key with a bare 403 "Forbidden". The same can come from a filter on one request, so ask once whether the key still works.
      let refused = r.status === 401; if (r.status === 403 && !data.code && !data.name && said === 'Forbidden') refused = path === '/auth/me' || await this.request('/auth/me', { key, region }).then(() => false, e => e.status === 401);
      if (refused) { if (key === this.vault.get(this.slot) && !this.state().refused) this.change(v => { v.refused = true; }); fail(`AgentMail did not accept the key. Make a new one in its console and paste it in ${this.where}.`, '401', 401); }
      if (data.code === 'missing_permission' || data.code === 'forbidden') fail('This AgentMail key is not allowed to do that.'); if (data.code === 'inbox_deactivated') fail('This inbox is switched off in AgentMail.'); if (/suspended$/.test(data.code || '')) fail('AgentMail has stopped this account from sending. Look in its console.'); if (data.code === 'message_rejected') fail('AgentMail did not send this' + (said ? ': ' + said : '. Look at the block and allow lists of this inbox.'));
      if (data.code === 'limit_exceeded') fail('Your AgentMail plan does not allow more' + (said ? ': ' + said : '.')); if (['resource_taken', 'already_exists'].includes(data.code)) fail('That name is already taken.'); if (r.status === 404) fail('AgentMail no longer has this.', '404'); if (r.status === 429) fail('AgentMail says to wait a little before trying again.'); if (r.status === 413) fail('This email is too big for AgentMail.');
      fail(`AgentMail could not do that (error ${r.status})${said ? ': ' + said : '.'}`);
    }
  }
  box(id, rest = '') { return '/inboxes/' + enc(this.account(id).inbox) + rest; }

  // ---- connecting ----
  // need: an address that has to be in this account. Without it nothing is saved.
  async setKey(text, { need = '' } = {}) {
    const key = String(text || '').trim();
    if (!key) { for (const a of this.state().inboxes) this.uncache(a.id); this.vault.delete(this.slot); this.store.set(this.slot, { region: 'us', inboxes: [] }); this.audit.add({ actor: 'owner', action: this.title + ' disconnected' }); this.emit(); return this.describe(); }
    if (/\s/.test(key) || key.length > 400 || key.length < 8) throw new Error('That does not look like an AgentMail key. It starts with am_.');
    let me, region = 'us'; try { me = await this.request('/auth/me', { key, region }); } catch (e) { if (e.status !== 401 || this.base) throw e.status === 401 ? new Error('AgentMail did not accept the key. Check that you copied all of it.') : e; region = 'eu'; try { me = await this.request('/auth/me', { key, region }); } catch (e2) { throw e2.status === 401 ? new Error('AgentMail did not accept the key. Check that you copied all of it.') : e2; } } // accounts in Europe live at their own address
    const next = { region, scope: String(me.scope_type || 'organization'), inbox: me.inbox_id || '', permissions: Array.isArray(me.permissions) ? me.permissions : null, refused: false }; if (next.permissions && !next.permissions.includes('message_read')) throw new Error('This key may not read messages. Make one with full access, or tick message_read.');
    const rows = await this.fetchInboxes({ key, ...next }); if (need && !rows.list.some(a => a.email === need)) throw new Error(`This key works, but ${need} is not in its account. Nothing was saved. Use the key of the account that has this inbox.`); this.vault.set(this.slot, key, { label: this.title }); this.change(v => { const keep = new Map(v.inboxes.map(a => [a.id, a])); Object.assign(v, next, { limit: rows.limit, inboxes: rows.list.map(a => ({ ...keep.get(a.id), ...a, error: '' })) }); for (const id of keep.keys()) if (!rows.list.some(a => a.id === id)) this.uncache(id); });
    this.audit.add({ actor: 'owner', action: this.title + ' connected', target: `${rows.list.length} inboxes` }); return this.describe();
  }
  uncache(id) { if (this.slot === KEY) this.store.delete('mail-' + id); }
  row(x) { return { id: 'am' + sha256(x.inbox_id).slice(0, 20), inbox: x.inbox_id, email: String(x.email || x.inbox_id).toLowerCase(), name: clip(x.display_name || '', 120), off: x.status === 'deactivated', signature: clip(x.signature?.text || '', 1000) }; }
  async fetchInboxes({ key, region, scope, inbox, permissions } = {}) {
    if (scope === 'inbox') return { list: [this.row(await this.request('/inboxes/' + enc(inbox), { key, region }))], limit: null };
    const list = []; let page = ''; for (let n = 0; n < 5; n++) { const d = await this.request('/inboxes', { key, region, query: { limit: 100, page_token: page } }); list.push(...(d.inboxes || []).map(x => this.row(x))); page = d.next_page_token; if (!page) break; }
    let limit = null; if (scope === 'organization' && (!permissions || permissions.length)) limit = await this.request('/organizations', { key, region }).then(o => o.inbox_limit ?? null, () => null); return { list, limit };
  }
  async refresh() { const s = this.state(), rows = await this.fetchInboxes({ key: this.vault.get(this.slot), ...s }); this.change(v => { const old = new Map(v.inboxes.map(a => [a.id, a])); v.refused = false; v.limit = rows.limit; v.inboxes = rows.list.map(a => ({ ...old.get(a.id), ...a })); for (const id of old.keys()) if (!rows.list.some(a => a.id === id)) this.uncache(id); }); return this.describe(); }

  // ---- inboxes ----
  async create({ username, name }) { const x = this.row(await this.request('/inboxes', { method: 'POST', body: { ...(username ? { username } : {}), ...(name ? { display_name: name } : {}) } })); this.change(v => { v.inboxes.unshift(x); }); this.audit.add({ actor: 'owner', action: 'AgentMail inbox made', target: x.email }); return x; }
  async edit({ id, name, signature, on }) { const body = { ...(name !== undefined ? { display_name: name } : {}), ...(signature !== undefined ? { signature: signature ? { text: signature } : null } : {}), ...(on !== undefined ? { status: on ? 'active' : 'deactivated' } : {}) }, x = this.row(await this.request(this.box(id), { method: 'PATCH', body })); this.patch(id, x); this.audit.add({ actor: 'owner', action: 'AgentMail inbox changed', target: x.email, detail: Object.keys(body).join(', ') }); return x; }
  async remove(id, typed) { const a = this.account(id); if (String(typed).trim().toLowerCase() !== a.email) throw new Error('Type the whole address to delete the inbox.'); await this.request(this.box(id), { method: 'DELETE' }); this.change(v => { v.inboxes = v.inboxes.filter(x => x.id !== id); }); this.store.delete('mail-' + id); this.audit.add({ actor: 'owner', action: 'AgentMail inbox deleted', target: a.email }); }
  async lists(id) { const out = []; for (const direction of ['receive', 'send']) for (const type of ['block', 'allow']) { let page = ''; for (let n = 0; n < 5; n++) { const d = await this.request(this.box(id, `/lists/${direction}/${type}`), { query: { limit: 100, page_token: page } }); out.push(...(d.entries || []).map(e => ({ direction, type, entry: e.entry, fixed: !!e.read_only }))); page = d.next_page_token; if (!page) break; } } return out; }
  async listAdd({ id, direction, type, entry }) { await this.request(this.box(id, `/lists/${direction}/${type}`), { method: 'POST', body: { entry } }); this.audit.add({ actor: 'owner', action: `AgentMail ${type} list: added`, target: entry }); }
  async listRemove({ id, direction, type, entry }) { await this.request(this.box(id, `/lists/${direction}/${type}/${enc(entry)}`), { method: 'DELETE' }); this.audit.add({ actor: 'owner', action: `AgentMail ${type} list: removed`, target: entry }); }

  // ---- reading ----
  // One message in the shape Mail works with. The real id is long and has odd characters, so rows carry a short one.
  plain(m) { const raw = m.labels || [], short = 'am' + sha256(m.message_id).slice(0, 24); if (this.mids.size > 5000) this.mids.clear(); this.mids.set(short, m.message_id); return { id: short, mid: m.message_id, threadId: String(m.thread_id), from: String(m.from || ''), to: [].concat(m.to || []).join(', '), cc: [].concat(m.cc || []).join(', '), subject: m.subject || '(no subject)', date: new Date(m.timestamp || m.created_at || Date.now()).toISOString(), snippet: clip(String(m.preview || '').replace(/\s+/g, ' ').trim(), 200), labels: labelsOf(raw), own: raw.filter(l => !SYSTEM.has(l)).slice(0, 20), bulk: false, failed: ['bounced', 'rejected'].find(x => has(raw, x)) || '', unsure: has(raw, 'unauthenticated') }; }
  hidden() { return Object.fromEntries(['spam', 'blocked', 'unauthenticated', 'trash'].filter(x => this.may(`label_${x}_read`)).map(x => ['include_' + x, true])); }
  async recent(id, pages, signal) { const out = []; let page = '', whole = false; for (let n = 0; n < pages; n++) { const d = await this.request(this.box(id, '/messages'), { query: { limit: 100, page_token: page, ...this.hidden() }, signal }); out.push(...(d.messages || []).map(m => this.plain(m))); page = d.next_page_token; if (!page) { whole = true; break; } } return { rows: out, whole }; }
  async search(id, q, signal) { return ((await this.request(this.box(id, '/messages/search'), { query: { q, limit: 30 }, signal })).messages || []).map(m => this.plain(m)); }
  async thread(id, threadId, signal) { const out = []; let page = ''; for (let n = 0; n < 3; n++) { const d = await this.request(this.box(id, '/threads/' + enc(threadId)), { query: { limit: 100, page_token: page }, signal }); out.unshift(...(d.messages || [])); page = d.next_page_token; if (!page) break; } return Promise.all(out.map(async m => m.text || m.html || out.length > 30 ? m : { ...m, ...await this.request(this.box(id, '/messages/' + enc(m.message_id)), { signal }).catch(() => ({})) })); }
  files(m) { return (m.attachments || []).filter(f => f.attachment_id).map(f => ({ id: f.attachment_id, name: clip(f.filename || 'file', 120), type: f.content_type || '', size: f.size || 0 })); }
  async file(id, mid, fileId) {
    const f = await this.request(this.box(id, `/messages/${enc(mid)}/attachments/${enc(fileId)}`)); if (f.size > MAX_FILE) throw new Error('That file is bigger than 50 MB. Open it in AgentMail.'); if (!/^https:\/\//.test(f.download_url || '') && !this.base) throw new Error('AgentMail sent no safe link for this file.');
    let r; try { r = await this.fetcher(f.download_url, { signal: AbortSignal.timeout(120000) }); } catch { throw new Error('The file could not be downloaded.'); } if (!r.ok) throw new Error('The file could not be downloaded.'); const data = Buffer.from(await r.arrayBuffer()); if (data.length > MAX_FILE) throw new Error('That file is bigger than 50 MB. Open it in AgentMail.'); return { name: f.filename || 'file', data };
  }
  async label(id, mid, add, remove) { if ([...add, ...remove].some(l => SYSTEM.has(l) && !['read', 'unread', 'starred', 'archived', 'trash'].includes(l))) throw new Error('AgentMail sets that label by itself.'); return ((await this.request(this.box(id, '/messages/' + enc(mid)), { method: 'PATCH', body: { ...(add.length ? { add_labels: add } : {}), ...(remove.length ? { remove_labels: remove } : {}) } })).labels) || null; }

  // ---- writing ----
  letter({ to, cc = [], subject, text, files = [] }) { return { to, ...(cc.length ? { cc } : {}), subject, text, ...(files.length ? { attachments: files.map(f => ({ filename: f.name, content_type: f.type, content: f.data.toString('base64') })) } : {}) }; }
  async last(id, threadId) { const l = await this.thread(id, threadId), m = [...l].reverse().find(x => !has(x.labels || [], 'sent')) || l.at(-1); if (!m) throw new Error('That conversation is gone.'); return m.message_id; }
  async send(id, d) {
    const once = d.once || crypto.randomUUID(), body = this.letter(d);
    if (d.sendAt) { const x = await this.saveDraft(id, d); return { draftId: x.draftId, scheduled: d.sendAt, sent: false }; }
    let path = '/messages/send'; if (d.forwardOf) path = `/messages/${enc(d.forwardOf)}/forward`; else if (d.threadId) { path = `/messages/${enc(await this.last(id, d.threadId))}/reply`; delete body.subject; }
    const r = await this.request(this.box(id, path), { method: 'POST', body, once }); if (!r.message_id) throw Object.assign(new Error('AgentMail did not confirm that it was sent. Look in Sent before you try again.'), { code: 'unsure' });
    try { this.onSent?.(this.account(id), this.state().inboxes, d); } catch { /* it went out, which is what counts */ }
    const sent = await this.request(this.box(id, '/messages/' + enc(r.message_id))).then(m => has(m.labels || [], 'sent'), () => false); return { id: r.message_id, threadId: String(r.thread_id || ''), sent };
  }
  async drafts(id) { const d = await this.request(this.box(id, '/drafts'), { query: { limit: 100 } }), a = this.account(id); return (d.drafts || []).map(x => ({ draftId: x.draft_id, account: id, accountEmail: a.email, to: [].concat(x.to || []), subject: x.subject || '', snippet: clip(x.preview || '', 200), sendAt: x.send_at || '', state: x.send_status || '', updated: x.updated_at })); }
  draft(id, draftId) { return this.request(this.box(id, '/drafts/' + enc(draftId))); }
  async saveDraft(id, d) {
    const body = this.letter(d); if (d.sendAt) body.send_at = d.sendAt; let r;
    if (d.remote?.draftId) { const { attachments, ...rest } = body; r = await this.request(this.box(id, '/drafts/' + enc(d.remote.draftId)), { method: 'PATCH', body: { cc: [], ...rest, ...(attachments ? { add_attachments: attachments } : {}) } }); }
    else { if (d.forwardOf) body.forward_of = d.forwardOf; else if (d.threadId) body.in_reply_to = await this.last(id, d.threadId); r = await this.request(this.box(id, '/drafts'), { method: 'POST', body }); }
    if (!r.draft_id) throw new Error('AgentMail did not confirm the draft.'); if (d.sendAt && !r.send_at) throw new Error('AgentMail did not confirm the time. Look at the draft before you count on it.'); return { draftId: r.draft_id };
  }
  dropDraft(id, draftId) { return this.request(this.box(id, '/drafts/' + enc(draftId)), { method: 'DELETE' }); }
}
module.exports = { AgentMail, SEALED, MARKS, CONSOLE };
