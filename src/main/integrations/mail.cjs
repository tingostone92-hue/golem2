'use strict';
const crypto = require('node:crypto');
// Connected mailboxes: reading, sorting, drafts, and sending after a yes. Email text is always outside content.
const { nowIso, clip } = require('../core/util.cjs'), { textOf } = require('../research/read.cjs'), { parseHTML } = require('linkedom'), { MARKS: AGENT_MARKS, CONSOLE, SEALED } = require('./agentmail.cjs');
const ADDRESS = /^[^\s@<>(),;:"[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i, addressOf = s => (/<([^<>\s]+@[^<>\s]+)>/.exec(s || '') || /([^\s<>"']+@[^\s<>"']+)/.exec(s || '') || [])[1]?.toLowerCase() || '', nameOf = s => String(s || '').replace(/<[^>]*>/, '').replace(/^["'\s]+|["'\s]+$/g, '') || addressOf(s);
const dec = s => Buffer.from(String(s || ''), 'base64url').toString('utf8'), entities = s => String(s || '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const header = (m, n) => (m.payload?.headers || []).find(h => h.name.toLowerCase() === n)?.value || '';
// Sorting happens on this PC with plain rules. Order matters.
function sort({ from, subject, snippet, labels, bulk }) {
  const f = addressOf(from), t = `${subject} ${snippet}`;
  if (/(verification|security|sign-?in|login|one-?time|passcode|2-step|confirmation) (code|alert|link)|reset your password|password (reset|was changed)|new sign-?in|\bOTP\b|\bcode is:? ?\d{4,8}\b/i.test(t)) return 'security';
  if (/(^|[@.])instructure\.com$/.test(f)) return 'canvas'; if (/\b(coach|recruit|recruiting|prospect day|roster|lacrosse)\b/i.test(t + ' ' + from) && !/unsubscribe/i.test(snippet) && !labels.includes('CATEGORY_PROMOTIONS')) return 'recruiting';
  if (/\b(receipt|your order|invoice|shipped|delivered|payment)\b/i.test(subject)) return 'receipt'; if (bulk || labels.some(l => /CATEGORY_(PROMOTIONS|SOCIAL|FORUMS)/.test(l))) return 'newsletter';
  if (/\b(homework|assignment|class|teacher|advisory|quiz|field trip|permission slip)\b/i.test(t)) return 'school'; return 'personal';
}
const ASK = /[^.!?\n]*\b(please (reply|send|bring|sign|confirm|fill|register|let|complete|submit)|can you|could you|rsvp|reply by|register by|sign up by|due (by|on)|deadline|action required)\b[^.!?\n]*[.!?]?/i;
const request = m => ['newsletter', 'security', 'receipt', 'canvas'].includes(m.kind) ? '' : clip((ASK.exec(`${m.subject}. ${m.snippet}`)?.[0] || '').trim(), 200);
// The words of an email that only has an HTML version. The parser needs exactly one html and body around it.
const readable = html => {
  const inner = String(html).slice(0, 400000).replace(/<!doctype[^>]*>|<\/?(?:html|body)\b[^>]*>|<head\b[\s\S]*?<\/head>/gi, '');
  let deep = 0, most = 0; for (const m of inner.matchAll(/<(\/?)(?:div|span|table|tbody|tr|td|p|a|b|i|font|center|section|blockquote|ul|li)\b/gi)) most = Math.max(most, deep += m[1] ? -1 : 1); // hostile email nests thousands deep to freeze a reader
  if (most < 1500) try { return textOf(parseHTML(`<html><body>${inner}</body></html>`).document.body).trim(); } catch { /* read it the plain way below */ }
  return inner.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
};
function body(payload) { const parts = []; const walk = p => { if (!p) return; if (p.parts) p.parts.forEach(walk); else if (p.body?.data && /^text\/(plain|html)/.test(p.mimeType || '')) parts.push([p.mimeType, dec(p.body.data)]); }; walk(payload); const plain = parts.filter(p => p[0].startsWith('text/plain')).map(p => p[1]).join('\n').trim(); if (plain) return plain; const html = parts.map(p => p[1]).join('\n'); return html ? readable(html) : ''; }
const files = payload => { const out = []; const walk = p => { if (!p) return; if (p.filename) out.push({ id: p.body?.attachmentId ? 'p' + p.partId : '', name: clip(p.filename, 120), type: p.mimeType || '', size: p.body?.size || 0 }); p.parts?.forEach(walk); }; walk(payload); return out; };
const line = s => String(s || '').replace(/[\r\n]+/g, ' ').trim(), word = s => /^[\x20-\x7e]*$/.test(s) ? s : (s.match(/[\s\S]{1,18}/gu) || []).map(x => `=?UTF-8?B?${Buffer.from(x).toString('base64')}?=`).join('\r\n ');
const lines76 = b => (b.toString('base64').match(/.{1,76}/g) || []).join('\r\n');
function compose({ from, to, cc = [], subject, text, replyId, refs, files: add = [] }) {
  for (const a of [...to, ...cc]) if (!ADDRESS.test(a)) throw new Error(`"${clip(a, 80)}" is not an email address.`); if (!to.length) throw new Error('Add who it goes to.');
  const edge = 'golem-' + crypto.randomUUID();
  return Buffer.from([`From: ${from}`, `To: ${to.join(', ')}`, ...(cc.length ? [`Cc: ${cc.join(', ')}`] : []), `Subject: ${word(line(subject))}`, ...(replyId ? [`In-Reply-To: ${line(replyId)}`, `References: ${line(`${refs || ''} ${replyId}`)}`] : []), 'MIME-Version: 1.0', ...(add.length ? [`Content-Type: multipart/mixed; boundary="${edge}"`, '', '--' + edge] : []), 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', lines76(Buffer.from(text.replace(/\r?\n/g, '\r\n'))),
    ...add.flatMap(f => ['--' + edge, `Content-Type: ${/^[\w.+-]+\/[\w.+-]+$/.test(f.type) ? f.type : 'application/octet-stream'}`, `Content-Disposition: attachment; filename*=UTF-8''${encodeURIComponent(line(f.name)).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`, 'Content-Transfer-Encoding: base64', '', lines76(f.data)]), ...(add.length ? [`--${edge}--`, ''] : [])].join('\r\n')).toString('base64url');
}
const MARKS = { read: [[], ['UNREAD']], unread: [['UNREAD'], []], star: [['STARRED'], []], unstar: [[], ['STARRED']], archive: [[], ['INBOX']], 'move to inbox': [['INBOX'], []] };
const GONE = ['TRASH', 'SPAM'];
// Email with Gid Bot can hold the owner's password for approvals, also the copy under Sent in the owner's own mailbox. Golem does not list, open, search or keep it.
const private_ = r => [r.from, r.to, r.cc].some(x => String(x || '').toLowerCase().includes(SEALED));
class Mail {
  constructor({ store, google, agent, events, now = () => new Date() }) { Object.assign(this, { store, google, agent, events, now }); this.listeners = new Set(); }
  emit() { for (const fn of this.listeners) fn(); }
  // Google accounts and AgentMail inboxes, side by side. An AgentMail id starts with "am".
  accounts() { return [...this.google.accounts(), ...(this.agent?.accounts() || [])]; }
  guard(id) { if (this.agent?.sealed(id)) throw new Error('Only Gid Bot reads this inbox.'); }
  account(id) { this.guard(id); return this.agent?.has(id) ? this.agent.account(id) : this.google.account(id); }
  boxes() { return this.accounts().filter(a => a.caps.includes('mail.read')); }
  find(cap, id) { const mine = (this.agent?.accounts() || []).filter(a => a.caps.includes(cap) && !a.paused && a.status === 'ok'); return this.google.find(cap, id) || (id ? mine.find(a => a.id === id || a.email === String(id).toLowerCase()) : mine[0]); }
  patch(id, p) { return this.agent?.has(id) ? this.agent.patch(id, p) : this.google.patch(id, p); }
  saved(id) { const v = this.store.get('mail-' + id, { history: '', rows: [], checked: '' }); return v.rows.some(private_) ? { ...v, rows: v.rows.filter(r => !private_(r)) } : v; }
  // Sorts a message and decides what of it may be kept.
  finish(r) { r.kind = sort(r); if (r.kind === 'security') r.snippet = `Open this one in ${r.mid ? 'AgentMail' : 'Gmail'}. Golem does not keep sign-in codes or security links.`; r.request = request(r); r.important = (r.kind === 'recruiting' || !!r.request || r.labels.includes('IMPORTANT')) && !['newsletter', 'receipt', 'security', 'canvas'].includes(r.kind) && !r.labels.some(l => GONE.includes(l)); return r; }
  row(m) { return this.finish({ id: m.id, threadId: m.threadId, from: header(m, 'from'), to: header(m, 'to'), cc: header(m, 'cc'), subject: header(m, 'subject') || '(no subject)', date: new Date(+m.internalDate || Date.parse(header(m, 'date')) || Date.now()).toISOString(), snippet: entities(m.snippet), labels: m.labelIds || [], bulk: !!header(m, 'list-unsubscribe') }); }
  fetch(id, mid, format = 'metadata', signal) { return this.google.api(id, 'gmail', '/messages/' + encodeURIComponent(mid), { query: { format, ...(format === 'metadata' ? { metadataHeaders: ['From', 'To', 'Cc', 'Subject', 'Date', 'List-Unsubscribe', 'Message-ID'] } : {}) }, signal }); }
  async many(id, ids, signal, format) { const out = []; for (let i = 0; i < ids.length; i += 5) out.push(...await Promise.all(ids.slice(i, i + 5).map(x => this.fetch(id, x, format, signal).catch(e => { if (e.code === '404') return null; throw e; })))); return out.filter(Boolean); }
  // Looks at what changed since last time. The first look only fills the list and sets off nothing.
  async check(id, signal) { return this.agent?.has(id) ? this.checkAgent(id, signal) : this.checkGoogle(id, signal); }
  // AgentMail has no list of changes, so the newest messages are read again and compared.
  async checkAgent(id, signal) {
    const a = this.account(id), old = this.saved(id), first = !old.checked, known = new Map(old.rows.map(r => [r.id, r])), { rows: got, whole } = await this.agent.recent(id, first ? 3 : 1, signal), seen = got.filter(r => !private_(r)).map(r => this.finish(r)), ids = new Set(seen.map(r => r.id)), edge = whole || !seen.length ? '' : seen.at(-1).date;
    const rows = [...seen, ...(whole ? [] : old.rows.filter(r => !ids.has(r.id) && r.date <= edge))].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 400);
    if (!this.agent.has(id)) return { fresh: [], first, total: 0 }; this.store.set('mail-' + id, { history: '', checked: nowIso(), rows }); this.agent.patch(id, { checked: nowIso(), error: '' }); this.emit();
    const fresh = first ? [] : seen.filter(r => !known.has(r.id) && !r.labels.includes('SENT') && !r.labels.some(l => GONE.includes(l)) && (!old.rows.length || r.date >= old.rows.at(-1).date)); for (const r of fresh) this.events?.emit('mail', { ...r, account: id, accountEmail: a.email });
    if (!first) for (const r of seen) { const was = known.get(r.id); if (was) for (const label of r.own.filter(l => !(was.own || []).includes(l))) this.events?.emit('mail-label', { ...r, account: id, accountEmail: a.email, label }); } return { fresh, first, total: rows.length };
  }
  async checkGoogle(id, signal) {
    const a = this.google.account(id), old = this.saved(id), fresh = [], labelled = []; let history = old.history, first = !history;
    if (!first) try {
      const added = new Set(), marks = new Map(); let page = ''; for (let n = 0; n < 5; n++) { const h = await this.google.api(id, 'gmail', '/history', { query: { startHistoryId: old.history, historyTypes: ['messageAdded', 'labelAdded'], pageToken: page, maxResults: 100 }, signal }); for (const x of h.history || []) { for (const m of x.messagesAdded || []) added.add(m.message.id); for (const m of x.labelsAdded || []) marks.set(m.message.id, [...(marks.get(m.message.id) || []), ...m.labelIds]); } history = h.historyId || history; page = h.nextPageToken; if (!page) break; }
      const known = new Set(old.rows.map(r => r.id)); fresh.push(...(await this.many(id, [...added].filter(x => !known.has(x)).slice(0, 100), signal)).map(m => this.row(m)));
      for (const [mid, ls] of marks) if (!added.has(mid)) { const [m] = await this.many(id, [mid], signal); if (m) labelled.push([this.row(m), ls]); }
    } catch (e) { if (e.code !== '404') throw e; first = true; } // Google forgets changes after about a week
    if (first) { history = String((await this.google.api(id, 'gmail', '/profile', { signal })).historyId); const l = await this.google.api(id, 'gmail', '/messages', { query: { q: 'newer_than:21d -in:spam -in:trash -in:drafts', maxResults: 60 }, signal }), known = new Set(old.rows.map(r => r.id)); fresh.push(...(await this.many(id, (l.messages || []).map(m => m.id).filter(x => !known.has(x)), signal)).map(m => this.row(m))); }
    const keep = r => !private_(r) && !r.labels.some(l => ['SPAM', 'TRASH', 'DRAFT'].includes(l)), good = fresh.filter(keep), rows = new Map(old.rows.map(r => [r.id, r])); for (const r of good) rows.set(r.id, r); for (const [r] of labelled) { if (keep(r)) rows.set(r.id, r); else rows.delete(r.id); }
    this.store.set('mail-' + id, { history, checked: nowIso(), rows: [...rows.values()].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 400) }); this.google.patch(id, { checked: nowIso(), error: '' }); this.emit();
    const incoming = first ? [] : good.filter(r => !r.labels.includes('SENT')); for (const r of incoming) this.events?.emit('mail', { ...r, account: id, accountEmail: a.email }); const names = labelled.length ? await this.labels(id).catch(() => []) : []; for (const [r, ls] of labelled) for (const l of ls) this.events?.emit('mail-label', { ...r, account: id, accountEmail: a.email, label: names.find(x => x.id === l)?.name || l });
    return { fresh: incoming, first, total: rows.size };
  }
  async labels(id) { return ((await this.google.api(id, 'gmail', '/labels')).labels || []).map(l => ({ id: l.id, name: l.name })); }
  // folder: inbox, starred, sent, all, or spam and trash of AgentMail. Without one it is everything that came in.
  list({ account, folder = '', kind, query = '', limit = 100 } = {}) { const q = query.toLowerCase(), fits = r => ['spam', 'trash'].includes(folder) ? r.labels.includes(folder.toUpperCase()) : r.labels.some(l => GONE.includes(l)) ? false : folder === 'all' ? true : folder === 'sent' ? r.labels.includes('SENT') : !(r.labels.includes('SENT') && !r.labels.includes('INBOX')) && (folder === 'starred' ? r.labels.includes('STARRED') : folder === 'inbox' ? r.labels.includes('INBOX') : !r.labels.includes('SENT')); return this.boxes().filter(a => !account || a.id === account).flatMap(a => this.saved(a.id).rows.map(r => ({ ...r, account: a.id, accountEmail: a.email }))).filter(r => fits(r) && (!kind || r.kind === kind || (kind === 'important' && r.important)) && (!q || `${r.from} ${r.subject} ${r.snippet}`.toLowerCase().includes(q))).sort((x, y) => y.date.localeCompare(x.date)).slice(0, limit); }
  unread() { return Object.fromEntries(this.boxes().map(a => [a.id, this.saved(a.id).rows.filter(r => r.labels.includes('UNREAD') && r.labels.includes('INBOX')).length])); }
  async search(query, account, signal) { return (await this.searchAll(query, account, signal)).filter(r => !private_(r)); }
  async searchAll(query, account, signal) { const boxes = account ? [this.find('mail.read', account)].filter(Boolean) : this.boxes().filter(a => !a.paused && a.status === 'ok'); if (!boxes.length) throw new Error('No mailbox is connected. The owner can connect one in Systems, Accounts.'); const out = []; for (const a of boxes) { if (a.kind === 'agentmail') { out.push(...(await this.agent.search(a.id, query, signal)).map(m => ({ ...this.finish(m), account: a.id, accountEmail: a.email }))); continue; } const l = await this.google.api(a.id, 'gmail', '/messages', { query: { q: query, maxResults: 15 }, signal }); out.push(...(await this.many(a.id, (l.messages || []).map(m => m.id), signal)).map(m => ({ ...this.row(m), account: a.id, accountEmail: a.email }))); } return out; }
  async open(account, threadId, signal) { const t = await this.openAll(account, threadId, signal); if (t.messages.some(private_)) throw new Error('This is email with Gid Bot. It can hold your password, so Golem does not open it. Look in the mailbox itself.'); return t; }
  async openAll(account, threadId, signal) {
    this.guard(account);
    if (this.agent?.has(account)) return { threadId, account, messages: (await this.agent.thread(account, threadId, signal)).map(m => { const r = this.finish(this.agent.plain(m)), secret = r.kind === 'security', html = m.html ? readable(m.html) : ''; return { ...r, messageId: r.mid, text: secret ? 'This looks like a sign-in or security email, so Golem does not show or use it. Open it in AgentMail.' : clip(String(m.text || '').trim() || html || r.snippet, 40000), files: secret ? [] : this.agent.files(m) }; }) };
    const t = await this.google.api(account, 'gmail', '/threads/' + encodeURIComponent(threadId), { query: { format: 'full' }, signal });
    return { threadId, account, messages: (t.messages || []).map(m => { const r = this.row(m), secret = r.kind === 'security'; return { ...r, messageId: header(m, 'message-id'), text: secret ? 'This looks like a sign-in or security email, so Golem does not show or use it. Open it in Gmail.' : clip(body(m.payload) || r.snippet, 40000), files: files(m.payload) }; }) };
  }
  link(account, threadId) { if (this.agent?.has(account)) return CONSOLE; return `https://mail.google.com/mail/?authuser=${encodeURIComponent(this.google.account(account).email)}#all/${encodeURIComponent(threadId)}`; }
  async raw(input, cap) { const a = this.google.find(cap, input.account); if (!a) throw new Error(cap === 'mail.draft' ? 'No connected mailbox allows drafts. Tick "Save drafts" when connecting it.' : 'That mailbox does not allow this.'); let replyId, refs; if (input.threadId) { const t = await this.google.api(a.id, 'gmail', '/threads/' + encodeURIComponent(input.threadId), { query: { format: 'metadata', metadataHeaders: ['Message-ID', 'References'] } }), last = t.messages?.at(-1); if (last) { replyId = header(last, 'message-id'); refs = header(last, 'references'); } } return { a, message: { raw: compose({ from: a.email, to: input.to, cc: input.cc, subject: input.subject, text: input.text, replyId, refs, files: input.files }), ...(input.threadId ? { threadId: input.threadId } : {}) } }; }
  async draft(input) { const box = this.find('mail.draft', input.account); if (box?.kind === 'agentmail') return { ...await this.agent.saveDraft(box.id, input), account: box.email, where: 'AgentMail' }; const { a, message } = await this.raw(input, 'mail.draft'), r = await this.google.api(a.id, 'gmail', '/drafts', { method: 'POST', body: { message } }); if (!r.id) throw new Error('Gmail did not confirm the draft.'); return { draftId: r.id, account: a.email, where: 'Gmail' }; }
  // A file somebody sent. It only goes where the owner saves it.
  async file({ account, message, file }) {
    this.guard(account);
    if (this.agent?.has(account)) { const r = this.saved(account).rows.find(x => x.id === message), mid = r?.mid || this.agent.mids.get(message); if (!mid) throw new Error('Open the email again first.'); return this.agent.file(account, mid, file); }
    const m = await this.fetch(account, message, 'full'); let part = null; const walk = p => { if (p?.body?.attachmentId && 'p' + p.partId === file) part = p; p?.parts?.forEach(walk); }; walk(m.payload); if (!part) throw new Error('That file is gone.');
    const d = await this.google.api(account, 'gmail', `/messages/${encodeURIComponent(message)}/attachments/${encodeURIComponent(part.body.attachmentId)}`); return { name: part.filename, data: Buffer.from(String(d.data || ''), 'base64url') };
  }
  // Says it was sent only after Gmail itself shows the message under Sent.
  async send(input) {
    const box = this.find('mail.draft', input.account); if (box?.kind !== 'agentmail') { if (input.sendAt) throw new Error('Only AgentMail inboxes can send later.'); if (input.forwardOf) throw new Error('Only AgentMail inboxes can forward the original.'); return this.sendGmail(input); }
    for (const a of [...input.to, ...(input.cc || [])]) if (!ADDRESS.test(a)) throw new Error(`"${clip(a, 80)}" is not an email address.`); if (!input.to.length) throw new Error('Add who it goes to.');
    const r = await this.agent.send(box.id, input); setTimeout(() => this.check(box.id).catch(() => {}), 1500).unref?.(); return { ...r, account: box.email, note: r.scheduled ? `Goes out from ${box.email} at the time you chose.` : r.sent ? `Sent from ${box.email}` : 'AgentMail accepted it, but Golem could not confirm it is in Sent' };
  }
  async sendGmail(input) { const { a, message } = await this.raw(input, 'mail.draft'), r = await this.google.api(a.id, 'gmail', '/messages/send', { method: 'POST', body: message }); if (!r.id) throw new Error('Gmail did not confirm that it was sent. Check your Sent folder before trying again.'); let sure = (r.labelIds || []).includes('SENT'); if (!sure) try { sure = ((await this.fetch(a.id, r.id, 'minimal')).labelIds || []).includes('SENT'); } catch { /* reported below */ } return { id: r.id, threadId: r.threadId, account: a.email, sent: sure, note: sure ? `Sent from ${a.email}` : 'Gmail accepted it, but Golem could not confirm it is in Sent' }; }
  async label({ account, id, add = [], remove = [] }) {
    const box = this.find('mail.label', account); if (!box) throw new Error('That mailbox does not allow label changes.'); if (box.kind !== 'agentmail') return this.labelGmail({ account: box.id, id, add, remove });
    const turn = { STARRED: 'starred', UNREAD: 'unread', TRASH: 'trash', SPAM: 'spam' }, plus = [], minus = []; for (const l of add) l.toUpperCase() === 'INBOX' ? minus.push('archived') : plus.push(turn[l.toUpperCase()] || l); for (const l of remove) l.toUpperCase() === 'INBOX' ? plus.push('archived') : minus.push(turn[l.toUpperCase()] || l);
    if ([...plus, ...minus].some(l => ['trash', 'spam'].includes(l.toLowerCase()))) throw new Error('Golem does not delete email.'); await this.markAgent(box.id, id, plus, minus); return { note: 'Labels changed' };
  }
  async markAgent(account, id, add, remove) { this.guard(account); const mid = this.saved(account).rows.find(x => x.id === id)?.mid || this.agent.mids.get(id); if (!mid) throw new Error('Golem does not have that message any more. Press Refresh.'); const now = await this.agent.label(account, mid, add, remove), v = this.saved(account), r = v.rows.find(x => x.id === id); if (r && now) { const p = this.agent.plain({ message_id: mid, labels: now }); Object.assign(r, { labels: p.labels, own: p.own }); this.store.set('mail-' + account, v); } else if (!r || !now) await this.check(account).catch(() => {}); this.emit(); }
  async labelGmail({ account, id, add = [], remove = [] }) { const a = this.google.find('mail.label', account); if (!a) throw new Error('That mailbox does not allow label changes.'); const all = await this.labels(a.id), pick = n => { const l = all.find(x => x.name.toLowerCase() === n.toLowerCase()); if (!l) throw new Error(`There is no label called "${n}".`); if (['TRASH', 'SPAM'].includes(l.id)) throw new Error('Golem does not delete email.'); return l.id; }; await this.google.api(a.id, 'gmail', `/messages/${encodeURIComponent(id)}/modify`, { method: 'POST', body: { addLabelIds: add.map(pick), removeLabelIds: remove.map(pick) } }); return { note: 'Labels changed' }; }
  // The owner pressed Archive, Star or Mark as read. The saved copy follows once Google agreed.
  async mark({ account, id, do: what }) { if (this.agent?.has(account)) return this.markAgent(account, id, ...AGENT_MARKS[what]); if (!MARKS[what]) throw new Error('Golem does not delete email in Gmail.'); const [add, remove] = MARKS[what]; await this.label({ account: this.google.account(account).email, id, add, remove }); const v = this.saved(account), r = v.rows.find(x => x.id === id); if (r) { r.labels = [...r.labels.filter(l => !remove.includes(l) && !add.includes(l)), ...add]; this.store.set('mail-' + account, v); } this.emit(); }
  // Waiting for the owner: the last message is from someone else, asks for something and is a few days old.
  waiting(days = 2) { const threads = new Map(); for (const a of this.boxes()) for (const r of this.saved(a.id).rows.filter(x => !x.labels.some(l => GONE.includes(l)))) { const t = threads.get(a.id + r.threadId); if (!t || t.date < r.date) threads.set(a.id + r.threadId, { ...r, account: a.id, accountEmail: a.email }); } const t = +this.now(); return [...threads.values()].filter(r => !r.labels.includes('SENT') && r.request && !/no-?reply|notifications?@/i.test(r.from) && t - Date.parse(r.date) > days * 864e5 && t - Date.parse(r.date) < 21 * 864e5); }
}
module.exports = { readable, Mail, MARKS, compose, sort, addressOf, nameOf, body, ADDRESS };
