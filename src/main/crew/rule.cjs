'use strict';
// The approval rule of Gid Bot. It is fixed code, not an AI's judgment, and no agent can change it.
// Gid Bot may say yes alone only when the step passed its test AND can be undone. Anything else goes to the owner.
const { Records } = require('../core/records.cjs'), { golemActions } = require('../core/golem-actions.cjs'), { canonical } = require('../core/util.cjs');
// The only steps with a test: changes to the owner's own lists. The test does the step and its undo on a copy of the lists.
const TESTED = new Set(['add_task', 'change_task', 'add_assignment', 'finish_assignment', 'log_training', 'add_tournament']);
function tryOnCopy({ records, now }, id, input) {
  const data = { app: structuredClone(records.all()) }, copyOf = v => structuredClone(v), store = { get: (k, d) => copyOf(k in data ? data[k] : d), set: (k, v) => { data[k] = copyOf(v); }, update: (k, d, fn) => { const v = store.get(k, d); fn(v); store.set(k, v); } };
  const copy = new Records({ store, audit: { add() {} } }), shape = () => canonical(Object.fromEntries(Object.entries(copy.all()).filter(([, v]) => !Array.isArray(v) || v.length))), before = shape();
  try {
    const action = golemActions({ records: copy, store, memory: null, now }).find(a => a.id === id), r = action.run(action.input.check(input), {}); if (shape() === before) return { ok: false, why: 'The test on a copy changed nothing.' };
    if (!r?.undo) return { ok: false, why: 'The test on a copy could not be undone.' }; copy.undo(r.undo); return shape() === before ? { ok: true } : { ok: false, why: 'Undoing it on a copy did not bring everything back.' };
  } catch (e) { return { ok: false, why: 'The test on a copy failed: ' + e.message }; }
}
// row: the saved request. Every check has to hold, and the first one that does not decides.
function alone(core, row, { on, paused }) {
  const no = why => ({ yes: false, why }); if (!on) return no('Gid Bot may not approve anything alone.'); if (paused) return no('Golem is paused.'); if (row.who === 'gidbot') return no('Gid Bot cannot approve its own requests.');
  if (row.level >= 4) return no('This always asks you.'); if (!TESTED.has(row.actionId) || (row.actionId === 'change_task' && row.input.do === 'cancel')) return no('There is no test for this.'); if (row.tainted) return no('Text from outside played a part in this.');
  const t = tryOnCopy(core, row.actionId, row.input); return t.ok ? { yes: true, why: 'It was tested on a copy of your lists, and undoing it brought everything back.' } : no(t.why);
}

// What the owner may approve by email. Each kind has its own switch in Gid Bot's locker.
const KINDS = {
  messages: { label: 'Email and messages to other people', on: true, risk: 'Once it is sent, it cannot be taken back.' }, calendar: { label: 'Changes to your calendar', on: true, risk: 'The event could be wrong, or people who are invited could get a message.' }, lists: { label: 'Changes to your tasks, lists and notes', on: true, risk: 'Something wrong could end up in your lists. You can undo it in Golem.' },
  services: { label: 'Steps in services you connected', on: true, risk: 'It changes something outside Golem, which Golem may not be able to undo.' }, computer: { label: 'Steps on this computer', on: true, risk: 'It could press or type something wrong on your screen.' }, hermes: { label: 'Steps of Hermes', on: true, risk: 'Hermes does this outside Golem, and Golem cannot undo it.' },
  code: { label: 'Code you pasted for a project', on: false, risk: 'Reviewer only saw that it opens. It may still do something you did not want. It runs closed off inside Golem.' }, projects: { label: 'Trying again when a project is stuck', on: true, risk: 'It uses more of your AI limits and may get stuck again.' }, money: { label: 'Spending money', on: true, risk: 'Money that is spent may not come back.' }, other: { label: 'Everything else', on: true, risk: 'Golem cannot say for sure what this changes.' },
  security: { label: 'Security', on: false, risk: 'It could make an account or this PC less safe.' }, permissions: { label: 'Permissions and access', on: false, risk: 'Somebody or something could get more access than you want.' }, keys: { label: 'Keys and passwords', on: false, risk: 'A key in the wrong hands opens your accounts.' }, deletion: { label: 'Deleting for good', on: false, risk: 'What is deleted may be gone for good.' }
};
const WORDS = [['deletion', /\b(delet|remov|eras|destroy|purg|wip(e|ing)|trash|unlink|rm\b|rmdir|drop\b|empt(y|ies)|clear|format|cancel|archiv|discard)/i], ['keys', /\b(keys?|secrets?|tokens?|credentials?|pass(word|code|phrase)s?|pin)\b/i], ['permissions', /\b(permissions?|access|shar(e|es|ing)|roles?|invit|collaborators?|members?|grant|admin|owner(ship)?|plugins?|install)/i], ['security', /\b(security|secure|log-?ins?|sign-?ins?|2fa|mfa|firewall|protect|visibility|public|registry|sudo|chmod)/i], ['money', /\b(buy|pay|paid|payments?|purchas|order|checkout|subscri|donat|transfer|invoice|card|\$ ?\d)/i]];
function kindOf(row) {
  const name = `${row.actionId} ${row.title}`.replace(/_/g, ' '), at = t => WORDS.find(([, re]) => re.test(t))?.[0]; if (row.actionId === 'carry_on_project') return 'projects'; if (row.actionId === 'use_pasted_code') return 'code'; if (row.actionId === 'send_mail') return 'messages';
  const wide = ['plugins', 'hermes', 'computer'].includes(row.scope), found = at(row.scope === 'plugins' ? name.replace(/\bplugins?\b/gi, '') : name) || (wide && at(`${row.summary} ${JSON.stringify(row.input)}`.replace(/_/g, ' '))); if (found) return found; if (row.scope === 'mail') return 'messages';
  return { calendar: 'calendar', golem: 'lists', files: 'lists', plugins: 'services', computer: 'computer', hermes: 'hermes' }[row.scope] || 'other';
}

// The owner's answer by email. Only "yes" with the password, or a plain "no". Anything else is not clear.
function parse(text) {
  const lines = String(text || '').split('\n').map(l => l.trim()), end = lines.findIndex(l => /^(--|—)\s*$|^(sent|get outlook|von meinem|gesendet) (from|for|von|mit|iphone|ios|android)/i.test(l)), rows = (end < 0 ? lines : lines.slice(0, end)).filter(Boolean), m = /^(yes|no)\b[ .,:;!-]*(.*)$/i.exec(rows[0] || ''); if (!m) return { say: '' };
  const rest = [m[2].trim(), ...rows.slice(1)].filter(Boolean); if (rest.length > 1) return { say: '' }; return { say: m[1].toLowerCase(), pass: rest[0] || '' };
}
module.exports = { alone, tryOnCopy, kindOf, parse, KINDS, TESTED };
