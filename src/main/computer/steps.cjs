'use strict';
// The complete list of things a computer session can do, and which of them always need a yes.
const { s, id } = require('../core/schema.cjs');
const { clip } = require('../core/util.cjs');
const target = s.str({ max: 200, optional: true }), ref = id({ optional: true }), xy = s.num({ int: true, min: 0, max: 10000, optional: true });
const KEYS = /^((ctrl|alt|shift)\+){0,3}([a-z0-9]|enter|tab|esc|escape|space|backspace|delete|insert|home|end|pageup|pagedown|left|right|up|down|f([1-9]|1[0-2])|plus|minus|comma|period|slash)$/i;
const STEPS = {
  click: s.obj({ ref, x: xy, y: xy, target, button: s.str({ enum: ['left', 'right'], optional: true }), times: s.num({ int: true, min: 1, max: 3, optional: true }) }),
  drag: s.obj({ x: xy, y: xy, tx: xy, ty: xy, target }),
  type: s.obj({ ref, text: s.str({ min: 1, max: 6000, trim: false }), target, enter: s.bool({ optional: true }) }),
  keys: s.obj({ keys: s.str({ max: 40, pattern: KEYS }), target }),
  scroll: s.obj({ ref, x: xy, y: xy, amount: s.num({ int: true, min: -20, max: 20 }), target }),
  open_app: s.obj({ name: s.str({ min: 1, max: 200 }) }),
  open_url: s.obj({ url: s.str({ max: 2000, pattern: /^https:\/\/[^\s@]+$/i }) }),
  switch_window: s.obj({ window: id() }),
  wait: s.obj({ seconds: s.num({ min: 0.5, max: 15 }) }),
  ask: s.obj({ question: s.str({ min: 1, max: 500 }) }),
  done: s.obj({ summary: s.str({ min: 1, max: 1500 }), evidence: s.str({ min: 1, max: 800 }) }),
  give_up: s.obj({ reason: s.str({ min: 1, max: 800 }) })
};
// Words on a control that mean something leaves the PC, costs money, is lost, or changes an account.
const HEAVY = /\b(send|submit|turn in|hand in|post|publish|tweet|reply all|share|invite|buy|purchase|pay|order|checkout|check out|subscribe|donate|transfer|withdraw|book|reserve|delete|remove|erase|discard|empty|trash|unsend|format|reset|uninstall|install|update now|restart|shut ?down|sign out|log ?out|sign up|create account|register|agree|accept|allow|authori[sz]e|grant|approve|confirm|change password|deactivate|unsubscribe|block|report|apply|enroll|drop class|call|join|go live|save changes|overwrite|replace|yes|place)\b/i;
const MAIL_APPS = /outlook|olk|thunderbird|teams|slack|discord|whatsapp|telegram|signal|messenger|zoom|skype|imessage|phonelink/i, MAIL_PAGES = /gmail|inbox|outlook|messenger|whatsapp|discord|slack|teams|instagram|direct message|compose|canvas|instructure|submission|quiz|checkout|cart|payment/i;

// control: what Windows says is really under the pointer; front: the window in front
function weigh(kind, a, { control = null, front = null } = {}) {
  const words = [a.target, control?.name].filter(Boolean).join(' '), social = front && (MAIL_APPS.test(front.app) || MAIL_PAGES.test(front.title || ''));
  if (kind === 'click' || kind === 'drag') { const m = HEAVY.exec(words); if (m) return { level: 4, why: `The button looks like it will "${m[0].toLowerCase()}"` }; if (kind === 'click' && !words.trim()) return { level: 4, why: 'Golem cannot tell what this button does' }; }
  if (kind === 'keys') { const k = a.keys.toLowerCase(); if (/(^|\+)enter$/.test(k) && (social || k.includes('ctrl'))) return { level: 4, why: 'Enter can send or submit here' }; if (/^(shift\+)?delete$|^ctrl\+shift\+delete$/.test(k)) return { level: 4, why: 'Delete can remove something' }; if (k === 'alt+f4' || k === 'ctrl+w') return { level: 4, why: 'This closes a window, and unsaved work could be lost' }; }
  if (kind === 'type' && (a.enter || /\n/.test(a.text)) && social) return { level: 4, why: 'Enter can send or submit here' };
  return { level: 3, why: '' };
}
const say = (kind, a, control) => {
  const what = clip(a.target || control?.name || 'something on the screen', 80);
  return { click: () => `${a.button === 'right' ? 'Right-click' : a.times === 2 ? 'Double-click' : 'Click'} ${what}`, drag: () => 'Drag ' + what, type: () => `Type "${clip(a.text.replace(/\s+/g, ' '), 120)}"${a.enter ? ' and press Enter' : ''}`, keys: () => 'Press ' + a.keys, scroll: () => a.amount > 0 ? 'Scroll down' : 'Scroll up', open_app: () => 'Open ' + a.name, open_url: () => 'Open ' + a.url, switch_window: () => 'Switch window', wait: () => 'Wait a moment', ask: () => a.question, done: () => a.summary, give_up: () => a.reason }[kind]();
};
module.exports = { STEPS, weigh, say, KEYS };
