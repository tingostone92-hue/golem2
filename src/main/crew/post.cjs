'use strict';
// The three inboxes of the crew at AgentMail. They write only to the owner's own address, and only while the owner has switched them on.
// Mail counts as the owner's only when AgentMail checked the sender. Everything else is shown as information and starts nothing.
const { newId, nowIso, clip } = require('../core/util.cjs'), { scrub } = require('../core/redact.cjs'), { ADDRESS } = require('../integrations/mail.cjs');
const INBOXES = { gidbot: 'gidbot@agentmail.to', eshu: 'eshu-m@agentmail.to', chronos: 'chronos-t@agentmail.to' }, BOOK = 'crew-post', enc = encodeURIComponent;
const WAIT = [1, 5, 15, 60].map(m => m * 60e3), BAD = ['spam', 'blocked', 'unauthenticated', 'trash'], LONGEST = 6000, SEEN = 500;
const blank = () => ({ address: '', out: [], seen: {}, since: {}, keys: [], jobs: [], error: {}, checked: '' });
const senders = from => String(from || '').toLowerCase().match(/[^\s<>,;"()]+@[^\s<>,;"()]+/g) || [];

// Only what the owner newly typed: the text up to the first quoted line, whatever the mail app calls it.
// loose: for questions, where the worst that can happen is a strange answer.
function fresh(m, loose = false) {
  const cut = t => { const out = []; for (const l of String(t || '').replace(/\r\n?/g, '\n').split('\n')) { if (/^\s*(>|\|)|^\s*[-_*]{5,}|^\s*-+\s*(original|forwarded) message|^\s*(from|von|sent|gesendet)\s*:/i.test(l) || /^\s*(on|am|le|el)\b.{0,300}(\bwrote|\bschrieb|\bécrit|\bescribió|@|\d{4}|\d{1,2}:\d{2})/i.test(l)) break; out.push(l); } return out.join('\n').trim(); };
  const flat = t => t.replace(/\s+/g, ' '), whole = cut(m.text), short = m.extracted_text ? cut(m.extracted_text) : whole; return m.text && !flat(whole).includes(flat(short)) ? loose ? whole : '' : short; // both have to agree, or it is unclear
}

class Post {
  constructor({ store, agentMail, permissions, audit, say, wants, now = () => Date.now() }) { Object.assign(this, { store, mail: agentMail, permissions, audit, say, wants, now }); this.on = {}; this.busy = false; this.flushing = null; this.again = false; this.sweep(); }
  book() { return { ...blank(), ...this.store.get(BOOK, {}) }; }
  save(fn) { const b = this.book(), out = fn(b); this.store.set(BOOK, b); return out; }
  get address() { return this.book().address; }
  setAddress(text) { const a = String(text || '').trim().toLowerCase(); if (a && (!ADDRESS.test(a) || Object.values(INBOXES).includes(a))) throw new Error('That is not your own email address.'); this.save(b => { if (b.address !== a) b.out = b.out.filter(x => x.state !== 'waiting'); b.address = a; }); this.audit.add({ actor: 'owner', action: a ? 'Address for emails from the crew set' : 'Address for emails from the crew removed' }); }
  account(who) { return this.mail.state().inboxes.find(a => a.email === INBOXES[who]); }
  // Why this inbox cannot be used. An empty text means it can.
  problem(who) { if (!this.mail.describe().on) return 'AgentMail is not connected. Connect it in Systems, Accounts.'; const a = this.account(who); if (!a) return `${INBOXES[who]} is not in the AgentMail account that Golem is connected to. Golem does not make it by itself.`; if (this.mail.state().refused) return 'AgentMail does not accept the saved key any more.'; if (a.off) return 'This inbox is switched off in AgentMail.'; if (!this.address) return 'Type your own email address first.'; return ''; }
  ready(who) { return this.wants(who) && !this.problem(who); }
  describe(who) { const b = this.book(), p = this.problem(who); return { inbox: INBOXES[who], address: b.address, on: this.wants(who), problem: p, error: b.error[who] || '', checked: b.checked, waiting: b.out.filter(x => x.who === who && x.state === 'waiting').length }; }
  request(who, rest, o) { return this.mail.request(`/inboxes/${enc(this.account(who).inbox)}${rest}`, o); }

  // ---- sending: each email once, also after a restart ----
  // key: the event it is about. A second email for the same event is never written.
  queue(who, { subject, text, room = '', key, mid = '' }) {
    if (!this.ready(who)) return ''; const id = newId('po'), full = scrub(text), row = { id, who, to: this.address, subject: clip(scrub(subject).replace(/\s+/g, ' '), 150), text: full.length > LONGEST ? full.slice(0, LONGEST) + '\n\nThe rest is in Golem.' : full, room, mid, state: 'waiting', tries: 0, next: 0, t: nowIso() };
    if (!this.save(b => { if (b.keys.includes(key)) return false; b.keys = [...b.keys, key].slice(-1000); b.out.push(row); b.out = b.out.slice(-300); return true; })) return ''; this.store.flush(); this.flush().catch(() => {}); return id;
  }
  set(id, p) { this.save(b => { const r = b.out.find(x => x.id === id); if (r) Object.assign(r, p); }); }
  flush() { if (this.flushing) { this.again = true; return this.flushing; } this.flushing = this.sendAll().finally(() => { this.flushing = null; if (this.again) { this.again = false; return this.flush(); } return undefined; }); return this.flushing; }
  async sendAll() {
    if (this.permissions.settings().paused) return;
    for (const r of this.book().out.filter(x => x.state === 'waiting' && x.next <= this.now())) {
      if (!this.wants(r.who) || r.to !== this.address) { this.set(r.id, { state: 'dropped', text: '' }); continue; } const p = this.problem(r.who); if (p) { this.fail(r, p); continue; }
      try {
        // The same key every time makes AgentMail send it only once, even when its answer got lost.
        const d = await this.request(r.who, r.mid ? `/messages/${enc(r.mid)}/reply` : '/messages/send', { method: 'POST', body: { to: [r.to], ...(r.mid ? {} : { subject: r.subject }), text: r.text }, once: r.id }); this.set(r.id, { state: 'sent', text: '', sent: d.message_id || '', thread: String(d.thread_id || '') }); this.onSent?.({ ...r, sent: d.message_id || '', thread: String(d.thread_id || '') });
      } catch (e) { if (e.status && e.status < 500 && e.status !== 429) this.fail(r, e.message); else if (r.tries >= WAIT.length) this.fail(r, e.message); else this.set(r.id, { tries: r.tries + 1, next: this.now() + WAIT[r.tries] }); }
    }
  }
  fail(r, why) { this.set(r.id, { state: 'failed', text: '' }); this.say(r.room, r.who, `My email "${r.subject}" could not be sent: ${clip(why, 200)}`); this.onFailed?.(r); }
  sent(messageId) { return this.book().out.find(x => x.sent && x.sent === messageId); }

  // ---- reading ----
  // The sender is checked by AgentMail when the mail arrives. DMARC says that the domain in the From line really sent it.
  genuine(m) {
    const from = senders(m.from), mine = this.address, a = m.authentication_results || {}, domain = mine.split('@')[1]; if (!mine || from.length !== 1 || from[0] !== mine) return { ok: false, why: 'It does not come from your address.' };
    if ((m.labels || []).some(l => BAD.includes(l)) || a.dmarc !== 'pass' || String(a.dmarc_domain || '').toLowerCase() !== domain) return { ok: false, why: 'It says it comes from you, but it did not pass the sender check.' }; if (a.arc_sealer) return { ok: false, why: 'It was forwarded, so the sender is not certain.' }; return { ok: true };
  }
  async poll() { if (this.busy || this.permissions.settings().paused) return; this.busy = true; try { for (const who of Object.keys(INBOXES)) await this.look(who).then(() => this.save(b => { b.checked = nowIso(); delete b.error[who]; }), e => this.save(b => { b.error[who] = clip(e.message, 200); })); await this.work(); await this.flush(); } finally { this.busy = false; } }
  async look(who) {
    if (!this.wants(who)) { if (this.book().seen[who]) this.save(b => { delete b.seen[who]; }); return; } if (!this.ready(who) || !this.on[who]) return;
    const d = await this.request(who, '/messages', { query: { limit: 50, ...this.mail.hidden() } }), rows = (d.messages || []).filter(m => (m.labels || []).includes('received')), had = this.book().seen[who];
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
      const end = text => { this.save(b => { b.jobs = b.jobs.filter(x => x.id !== j.id); }); this.queue(j.who, { subject: 'Re: ' + j.subject, text, room: j.room, key: 'answer-' + j.id, mid: j.mid }); };
      if (j.tries >= 2 || this.now() - Date.parse(j.t) > 6 * 36e5) { end('I could not get an answer to this. Please ask again in Golem.'); continue; }
      let run; try { run = this.answer(j); } catch (e) { if (/still answering/.test(e.message)) continue; end(e.message); continue; }
      this.save(b => { const r = b.jobs.find(x => x.id === j.id); r.state = 'asked'; r.tries++; }); run.then(end, e => end('No answer: ' + clip(e.message, 200)));
    }
  }
}
module.exports = { Post, INBOXES, fresh, senders };
