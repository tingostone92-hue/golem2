'use strict';
// The email of the crew at AgentMail. Everything that Golem emails the owner leaves from one inbox, the one of Eshu, and says which agent it is from.
// It goes only to the owner's own address, and only while the owner has switched Eshu's inbox on. Chronos and Gid Bot can have an inbox too, only to receive.
// Eshu's inbox can be in an AgentMail account of its own, with its own key. That account is looked at first, then the one that Email uses.
// Mail counts as the owner's only when AgentMail checked the sender. Everything else is shown as information and starts nothing.
const { newId, nowIso, clip } = require('../core/util.cjs'), { scrub } = require('../core/redact.cjs'), { ADDRESS } = require('../integrations/mail.cjs');
const INBOXES = { gidbot: 'gidbot@agentmail.to', eshu: 'eshu-m@agentmail.to', chronos: 'chronos-t@agentmail.to' }, BOOK = 'crew-post', enc = encodeURIComponent;
const WAIT = [1, 5, 15, 60].map(m => m * 60e3), BAD = ['spam', 'blocked', 'unauthenticated', 'trash'], LONGEST = 6000, SEEN = 500;
const blank = () => ({ address: '', inbox: '', out: [], seen: {}, since: {}, keys: [], jobs: [], error: {}, checked: '' });
const bare = id => String(id || '').trim().replace(/^<|>$/g, '');
const senders = from => String(from || '').toLowerCase().match(/[^\s<>,;"()]+@[^\s<>,;"()]+/g) || [];

// Only what the owner newly typed: the text up to the first quoted line, whatever the mail app calls it.
// loose: for questions, where the worst that can happen is a strange answer.
function fresh(m, loose = false) {
  const cut = t => { const out = []; for (const l of String(t || '').replace(/\r\n?/g, '\n').split('\n')) { if (/^\s*(>|\|)|^\s*[-_*]{5,}|^\s*-+\s*(original|forwarded) message|^\s*(from|von|sent|gesendet)\s*:/i.test(l) || /^\s*(on|am|le|el)\b.{0,300}(\bwrote|\bschrieb|\bécrit|\bescribió|@|\d{4}|\d{1,2}:\d{2})/i.test(l)) break; out.push(l); } return out.join('\n').trim(); };
  const flat = t => t.replace(/\s+/g, ' '), whole = cut(m.text), short = m.extracted_text ? cut(m.extracted_text) : whole; return m.text && !flat(whole).includes(flat(short)) ? loose ? whole : '' : short; // both have to agree, or it is unclear
}

class Post {
  constructor({ store, agentMail, eshuMail, permissions, audit, say, wants, name = who => who, now = () => Date.now() }) { Object.assign(this, { store, mail: agentMail, own: eshuMail, permissions, audit, say, wants, name, now }); this.on = {}; this.busy = false; this.flushing = null; this.again = false; this.sweep(); }
  book() { return { ...blank(), ...this.store.get(BOOK, {}) }; }
  save(fn) { const b = this.book(), out = fn(b); this.store.set(BOOK, b); return out; }
  get address() { return this.book().address; }
  setAddress(text) { const a = String(text || '').trim().toLowerCase(); if (a && (!ADDRESS.test(a) || [this.inboxOf('eshu'), ...Object.values(INBOXES)].includes(a))) throw new Error('That is not your own email address.'); this.save(b => { if (b.address !== a) b.out = b.out.filter(x => x.state !== 'waiting'); b.address = a; }); this.audit.add({ actor: 'owner', action: a ? 'Address for emails from the crew set' : 'Address for emails from the crew removed' }); }
  // Which inbox is Eshu's is the owner's choice. Golem never makes, renames or deletes one.
  inboxOf(who) { return who === 'eshu' && this.book().inbox || INBOXES[who]; }
  setInbox(text) {
    const a = String(text || '').trim().toLowerCase() || INBOXES.eshu; if (!ADDRESS.test(a) || [this.address, INBOXES.gidbot, INBOXES.chronos].includes(a)) throw new Error('That cannot be the inbox of Eshu.'); if (a === this.inboxOf('eshu')) return;
    this.save(b => { b.inbox = a; delete b.seen.eshu; delete b.since.eshu; delete b.error.eshu; }); this.audit.add({ actor: 'owner', action: 'Inbox of Eshu changed', target: a }); // what is already in the new inbox starts nothing
  }
  async setKey(key) { const r = await this.own.setKey(key, { need: this.inboxOf('eshu') }); this.save(b => { delete b.error.eshu; }); return r; }
  // The account that holds this inbox.
  home(who) { const e = this.inboxOf(who); for (const m of [this.own, this.mail]) { const a = m?.describe().on && m.state().inboxes.find(x => x.email === e); if (a) return { m, a }; } return null; }
  account(who) { return this.home(who)?.a; }
  // Why this inbox cannot be used. An empty text means it can.
  problem(who) {
    const at = this.home(who), e = this.inboxOf(who); if (!at) return who === 'eshu' ? this.own?.describe().on ? `${e} is not in the AgentMail account of the saved key. Golem does not make it by itself.` : `Golem needs the AgentMail key for ${e} first.` : this.mail.describe().on || this.own?.describe().on ? `${e} is not in an AgentMail account that Golem is connected to. Golem does not make it by itself.` : 'AgentMail is not connected. Connect it in Systems, Accounts.';
    if (at.m.state().refused) return `AgentMail does not accept the saved key any more.${at.m === this.own ? ' Paste a new one here.' : ''}`; if (at.a.off) return 'This inbox is switched off in AgentMail.'; if (!this.address) return 'Type your own email address first.'; if (who !== 'eshu' && !this.ready('eshu')) return 'Switch on Eshu\'s inbox first, in the locker of Eshu. Every answer to you comes from there.'; return '';
  }
  ready(who) { return this.wants(who) && !this.problem(who); }
  describe(who) { const b = this.book(), p = this.problem(who); return { inbox: this.inboxOf(who), key: !!this.own?.describe().on, address: b.address, on: this.wants(who), problem: p, error: b.error[who] || '', checked: b.checked, waiting: who === 'eshu' ? b.out.filter(x => x.state === 'waiting').length : 0 }; }
  request(who, rest, o) { const { m, a } = this.home(who); return m.request(`/inboxes/${enc(a.inbox)}${rest}`, o); }

  // ---- sending: each email once, also after a restart ----
  // from: the agent it is from, or several. The owner sees the name in the subject and in the first line. This is set here, so no agent can write as another one.
  // key: the event it is about. A second email for the same event is never written. mid: the email in Eshu's inbox it answers. answerTo: where an answer goes.
  queue(from, { subject, text, room = '', key, mid = '', answerTo = '' }) {
    if (!this.ready('eshu')) return ''; const names = [].concat(from).map(x => this.name(x)), label = names.length > 2 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names.join(' and '); const id = newId('po'), full = `From ${label}\n\n${scrub(text)}`, title = clip(scrub(subject).replace(/\s+/g, ' '), 150), row = { id, who: [].concat(from)[0], to: this.address, title, subject: clip(`${label}: ${title}`, 200), ...(answerTo ? { answerTo } : {}), by: 'eshu', text: full.length > LONGEST ? full.slice(0, LONGEST) + '\n\nThe rest is in Golem.' : full, room, mid, state: 'waiting', tries: 0, next: 0, t: nowIso() };
    if (!this.save(b => { if (b.keys.includes(key)) return false; b.keys = [...b.keys, key].slice(-1000); b.out.push(row); b.out = b.out.slice(-300); return true; })) return ''; this.store.flush(); this.flush().catch(() => {}); return id;
  }
  set(id, p) { this.save(b => { const r = b.out.find(x => x.id === id); if (r) Object.assign(r, p); }); }
  flush() { if (this.flushing) { this.again = true; return this.flushing; } this.flushing = this.sendAll().finally(() => { this.flushing = null; if (this.again) { this.again = false; return this.flush(); } return undefined; }); return this.flushing; }
  async sendAll() {
    if (this.permissions.settings().paused) return;
    for (const r of this.book().out.filter(x => x.state === 'waiting' && x.next <= this.now())) {
      if (!this.wants('eshu') || r.to !== this.address) { this.set(r.id, { state: 'dropped', text: '' }); continue; } const p = this.problem('eshu'); if (p) { this.fail(r, p); continue; }
      try { const mid = r.by && r.mid; // one that an older Golem left behind belongs to another inbox
        // The same key every time makes AgentMail send it only once, even when its answer got lost.
        const d = await this.request('eshu', mid ? `/messages/${enc(mid)}/reply` : '/messages/send', { method: 'POST', body: { to: [r.to], ...(mid ? {} : { subject: r.subject }), ...(r.answerTo ? { reply_to: r.answerTo } : {}), text: r.text }, once: r.id }); this.set(r.id, { state: 'sent', text: '', sent: d.message_id || '', thread: String(d.thread_id || '') }); this.audit.add({ actor: 'golem', action: 'Email sent to you by Eshu', target: r.title || r.subject, who: r.who }); this.onSent?.({ ...r, sent: d.message_id || '', thread: String(d.thread_id || '') });
      } catch (e) { if (e.status && e.status < 500 && e.status !== 429) this.fail(r, e.message); else if (r.tries >= WAIT.length) this.fail(r, e.message); else this.set(r.id, { tries: r.tries + 1, next: this.now() + WAIT[r.tries] }); }
    }
  }
  fail(r, why) { this.set(r.id, { state: 'failed', text: '' }); this.say(r.room, 'eshu', `My email "${r.title || r.subject}" could not be sent: ${clip(why, 200)}`); this.onFailed?.(r); }
  // The email from Eshu that this one answers.
  answers(m) { const re = bare(m.in_reply_to); return re && this.book().out.find(x => x.sent && bare(x.sent) === re); }

  // ---- reading ----
  // The sender is checked by AgentMail when the mail arrives. DMARC says that the domain in the From line really sent it.
  genuine(m) {
    const from = senders(m.from), mine = this.address, a = m.authentication_results || {}, domain = mine.split('@')[1]; if (!mine || from.length !== 1 || from[0] !== mine) return { ok: false, why: 'It does not come from your address.' };
    if ((m.labels || []).some(l => BAD.includes(l)) || a.dmarc !== 'pass' || String(a.dmarc_domain || '').toLowerCase() !== domain) return { ok: false, why: 'It says it comes from you, but it did not pass the sender check.' }; if (a.arc_sealer) return { ok: false, why: 'It was forwarded, so the sender is not certain.' }; return { ok: true };
  }
  async poll() { if (this.busy || this.permissions.settings().paused) return; this.busy = true; try { for (const who of Object.keys(INBOXES)) await this.look(who).then(() => this.save(b => { b.checked = nowIso(); delete b.error[who]; }), e => this.save(b => { b.error[who] = clip(e.message, 200); })); await this.work(); await this.flush(); } finally { this.busy = false; } }
  async look(who) {
    if (!this.wants(who)) { if (this.book().seen[who]) this.save(b => { delete b.seen[who]; }); return; } if (!this.ready(who) || !this.on[who]) return;
    const d = await this.request(who, '/messages', { query: { limit: 50, ...this.home(who).m.hidden() } }), rows = (d.messages || []).filter(m => (m.labels || []).includes('received')), had = this.book().seen[who];
    if (!had) { this.save(b => { b.seen[who] = rows.map(m => m.message_id); b.since[who] = rows.map(m => String(m.timestamp || '')).sort().at(-1) || ''; }); return; } // what was there before the inbox was switched on starts nothing
    const since = Date.parse(this.book().since[who]) || 0; // an older one can move up into this list when newer ones are deleted
    for (const x of rows.filter(m => !had.includes(m.message_id) && !(Date.parse(m.timestamp) <= since)).reverse()) {
      const m = await this.request(who, '/messages/' + enc(x.message_id)); this.save(b => { b.seen[who] = [...b.seen[who], x.message_id].slice(-SEEN); }); this.store.flush(); // first remembered, then acted on, so nothing counts twice
      await this.on[who](m, this.genuine(m));
    }
  }
  // Questions that came by email. They are kept until they are answered, also over a restart, but asked twice at most.
  ask(job) { this.save(b => { b.jobs = [...b.jobs, { id: newId('jb'), state: 'waiting', tries: 0, t: nowIso(), ...job }].slice(-50); }); }
  sweep() { if (this.book().jobs.some(j => j.state === 'asked')) this.save(b => { for (const j of b.jobs) if (j.state === 'asked') j.state = 'waiting'; }); }
  async work() {
    for (const j of this.book().jobs.filter(x => x.state === 'waiting')) {
      const end = said => { const { from = j.who, text } = typeof said === 'string' ? { text: said } : said; this.save(b => { b.jobs = b.jobs.filter(x => x.id !== j.id); }); this.queue(from, { subject: 'Re: ' + j.subject, text, room: j.room, key: 'answer-' + j.id, mid: j.who === 'eshu' ? j.mid : '' }); };
      if (j.tries >= 2 || this.now() - Date.parse(j.t) > 6 * 36e5) { end('I could not get an answer to this. Please ask again in Golem.'); continue; }
      let run; try { run = this.answer(j); } catch (e) { if (/still answering/.test(e.message)) continue; end(e.message); continue; }
      this.save(b => { const r = b.jobs.find(x => x.id === j.id); r.state = 'asked'; r.tries++; }); run.then(end, e => end('No answer: ' + clip(e.message, 200)));
    }
  }
}
module.exports = { Post, INBOXES, fresh, senders, bare };
