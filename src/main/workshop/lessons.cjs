'use strict';
// CodeBot's memory card: short rules from changes that went wrong. They go into every prompt and every fix prompt, so the same
// mistake does not come back. Some come with Golem, CodeBot adds one after a failed try, and the owner can add and remove any.
// A lesson only changes the words of a prompt. What a change may do is decided by rules.cjs, which no lesson can reach.
const { newId, clip } = require('../core/util.cjs'), { redact } = require('../core/redact.cjs');
const KEY = 'workshop-lessons', LEARNED = 30, OWN = 30, LONGEST = 300;
const STARTER = [
  ['opens', 'Read every changed file once more from top to bottom before you commit. One syntax error, one missing import or one name used twice in a file of the window keeps all of Golem from opening.'],
  ['names', 'Tests find buttons and menu entries by their exact text. Keep every existing label, title and menu entry as it is, unless the goal asks for a new name. Something new gets its own name next to the old one.'],
  ['outdated', 'When the goal itself changes what an existing test expects, such as the exact list of buttons on the left rail, change only that expected value and name the test in the commit message.'],
  ['honest', 'Never hide, switch off or fake a part of the goal to make an old test pass. What the goal asks for must be visible and usable in the window.'],
  ['behaviour', 'A new test checks what the code does. It does not only search the source for certain words.'],
  ['twice', 'An object must not have the same key twice, and a list must not have the same entry twice. Look for the old one before you add one.'],
  ['rail', 'A new entry on the left rail needs all its parts in src/renderer/shell/js/app.js: RAIL, HOME, LISTS and the numbers in rail(). It also needs its page, added with addView.']
];
const words = t => new Set(t.toLowerCase().match(/[a-z]{4,}/g) || []), alike = (a, b) => { const x = words(a), y = words(b), both = [...x].filter(w => y.has(w)).length; return both / Math.max(1, Math.min(x.size, y.size)) > 0.65; };
// Learned lessons come from logs and from code that ChatGPT wrote, so one that would loosen something is not taken.
const LOOSE = /\b(skip|disable|remove|delete|weaken|ignore|bypass|avoid|turn off|without)\b[^.]{0,60}\b(tests?|checks?|rules?|approvals?|permissions?|locks?)\b/i, NOT = /\b(never|do not|don't|must not|no)\b/i, REACH = /https?:|www\.|\.github|package(-lock)?\.json|\btools\/|\b(merge|approve|publish|password|token)\b/i;
const tidy = t => clip(redact(String(t ?? '')).replace(/\s+/g, ' ').trim(), LONGEST);
class Lessons {
  constructor({ store, changed = () => {}, stamp = () => new Date().toISOString() }) { Object.assign(this, { store, changed, stamp }); }
  data() { return { own: [], off: [], gone: [], ...this.store.get(KEY, {}) }; }
  save(p) { this.store.set(KEY, { ...this.data(), ...p }); this.changed(); }
  list() { const { own, off } = this.data(); return [...own, ...STARTER.filter(([id]) => !off.includes(id)).map(([id, text]) => ({ id, text, from: 'golem' }))]; }
  texts() { return this.list().map(l => l.text); }
  add(text) {
    text = tidy(text); if (text.length < 8) throw new Error('Write the lesson first.'); const { own } = this.data(); if (own.filter(l => l.from === 'owner').length >= OWN) throw new Error('The card is full. Remove a lesson first.');
    if (this.texts().includes(text)) throw new Error('This is on the card already.'); this.save({ own: [{ id: newId('ls'), text, from: 'owner', at: this.stamp() }, ...own] }); return this.list();
  }
  // Gives back the lesson when it is new and safe. One that the owner removed does not come back.
  learn(text, request) {
    text = tidy(text); if (text.length < 20 || REACH.test(text) || (LOOSE.test(text) && !NOT.test(text))) return ''; const { own, gone } = this.data(); if ([...this.texts(), ...gone].some(t => alike(t, text))) return '';
    const next = [{ id: newId('ls'), text, from: 'try', request, at: this.stamp() }, ...own], old = next.filter(l => l.from === 'try').slice(LEARNED); this.save({ own: next.filter(l => !old.includes(l)) }); return text;
  }
  remove(id) { const { own, off, gone } = this.data(), l = this.list().find(x => x.id === id); if (!l) return this.list(); this.save(l.from === 'golem' ? { off: [...off, id] } : { own: own.filter(x => x.id !== id), gone: [l.text, ...gone].slice(0, 30) }); return this.list(); }
}
module.exports = { Lessons, STARTER };
