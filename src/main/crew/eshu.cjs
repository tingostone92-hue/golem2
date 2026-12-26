'use strict';
// Eshu, the messenger. Only events and fixed texts, no AI. It passes on the owner's exact words and brings back the answer. Passing something on is never an approval.
const { clip } = require('../core/util.cjs');
class Eshu {
  constructor({ groupchat, team, lockers, notices, post }) { Object.assign(this, { chat: groupchat, team, lockers, notices, post }); }
  get on() { return !this.lockers.off('eshu'); }
  // "Titan: how far are you?" goes to Titan. Without a name at the start it goes to Chronos.
  target(text) {
    const m = /^\s*@?([\p{L}\p{N}][\p{L}\p{N} ._()-]{0,40}?)\s*[:,]\s*([\s\S]+)$/u.exec(text), all = [{ id: 'golem', name: 'Golem' }, ...this.team.list()], name = m?.[1].toLowerCase().replace(/\s+/g, ''), a = name && all.find(x => x.id !== 'eshu' && [x.id, ...[x.name, x.was || x.name].map(n => n.toLowerCase().replace(/\s+/g, ''))].includes(name));
    return a ? { id: a.id, name: a.name, words: m[2].trim() } : { id: 'chronos', name: 'Chronos', words: text.trim() };
  }
  // Returns the answer as a promise, so that an email can wait for it. Throws at once when it cannot be passed on.
  pass(room, text, { mail = false } = {}) {
    const to = this.target(text); if (this.team.list().find(a => a.id === to.id)?.runs === 'scripts') { const say = this.scripts?.(to.id) || `${to.name} works with scripts and does not answer questions.`; this.chat.tell(room, { from: 'eshu', to: to.id, kind: 'question', text: to.words }); this.chat.tell(room, { from: to.id, to: 'eshu', kind: 'result', text: say }); return Promise.resolve(this.back(room, to, say, mail)); }
    const sent = this.chat.send(room, to.words, to.id, { via: 'eshu', mail, outside: mail }); return sent.done.then(r => this.back(room, to, r.text || (r.error ? 'No answer: ' + r.error : 'No answer.'), mail));
  }
  // In an email the label already says who it is from.
  back(room, to, text, mail) { const said = `${to.name} says:\n\n${text}`; this.chat.tell(room, { from: 'eshu', to: 'you', text: said }); return mail ? { from: to.id, text } : said; }
  asked(room, text) { this.chat.tell(room, { from: 'you', to: 'eshu', text }); let p; try { p = this.pass(room, text); } catch (e) { this.sorry(room, e.message); return; } p.catch(e => this.sorry(room, e.message)); }
  sorry(room, why) { this.chat.tell(room, { from: 'eshu', to: 'you', kind: 'status', text: 'I could not pass this on: ' + clip(why, 300) }); }
}
module.exports = { Eshu };
