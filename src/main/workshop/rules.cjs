'use strict';
// What a change from the workshop may touch. Plain code decides this, never an AI. Golem shows the result, and the
// publish job on GitHub runs the same rules again from the copy on main, which ChatGPT cannot change.
// This first version allows looks and texts only: the style files, and pages that hold no keys, approvals or locks.
const { redact } = require('../core/redact.cjs');
const MAX_FILES = 8, MAX_LINES = 400, MAX_LINE = 6000;
const BRANCH = /^chatgpt\/[a-z0-9][a-z0-9-]{1,60}$/, SHA = /^[0-9a-f]{40}$/;
const STYLE = /^src\/renderer\/shell\/(shell|glass|classroom)\.css$/, NEW_TEST = /^tests\/unit\/look-[a-z0-9-]{1,50}\.test\.cjs$/;
const PAGES = new Set(['background', 'ball', 'boost', 'chat', 'classroom', 'finder', 'glass', 'inbox', 'knowledge', 'library', 'mind', 'planner', 'recruiting', 'research', 'school', 'setup', 'sky', 'slash', 'team', 'usage'].map(p => `src/renderer/shell/js/${p}.js`));
const allowed = file => STYLE.test(file) || PAGES.has(file);

// Things a page could use to press a button for the owner, reach further than before, or hide what it does.
const JS = [
  [/\b(eval|Function|Reflect|Proxy|XMLHttpRequest|WebSocket|EventSource|Worker|sendBeacon|fetch|atob|btoa|fromCharCode|fromCodePoint|constructor|__proto__|prototype)\b/, 'uses something that can run hidden code or reach the internet'],
  [/\bimport\b/, 'loads another file'], [/\b(window|globalThis|self|top|parent|frames)\s*[.[]/, 'reaches outside the page'], [/\bgolem\s*[.[]/, 'talks to Golem\'s main part directly'],
  [/\b(innerHTML|outerHTML|insertAdjacentHTML|srcdoc|createContextualFragment)\b|document\s*(\[|\.\s*write)/, 'puts raw code into the page'], [/\.\s*(click|submit|requestSubmit|dispatchEvent|showModal)\s*\(/, 'presses a button or opens a window by itself'],
  [/\b(localStorage|sessionStorage|indexedDB|cookie|postMessage|clipboard)\b/, 'stores or passes on data'], [/https?:|\/\/[a-z0-9-]+\.[a-z]/i, 'adds a web address'], [/\\x[0-9a-f]|\\u[0-9a-f{]/i, 'hides text in codes'], [/\]\s*\(/, 'calls something by a name that is put together']
];
const CSS = [[/url\s*\(|image-set|@import|expression\s*\(|https?:/i, 'loads something from elsewhere'], [/#lock|\.modal|\bdialog\b|\.approv|\.toast|\.badtext/i, 'changes the lock screen, a question or a warning'], [/\\[0-9a-f]/i, 'hides text in codes']];
const CHANNEL = /['"`]([a-z]+:[a-z-]+)['"`]/g, channels = t => [...t.matchAll(CHANNEL)].map(m => m[1]), calls = t => (t.match(/\bcall\s*\(/g) || []).length;
const KEYS = /\b(github_pat_\w{8}|gh[a-z]_\w{16}|tvly-\w{8}|ste-\w{12}|sm_\w{12}|gsk_\w{12}|xai-\w{12}|am_\w{16})|-----BEGIN/;

// The added and removed lines of one file, out of a patch in Git's format.
function split(patch) {
  const added = [], removed = []; let inside = false;
  for (const l of String(patch || '').split('\n')) { if (l.startsWith('@@')) inside = true; else if (!inside || l.startsWith('\\')) continue; else if (l[0] === '+') added.push(l.slice(1)); else if (l[0] === '-') removed.push(l.slice(1)); }
  return { added, removed };
}
// files: [{ file, status, patch, lines }], as GitHub and tools/workshop.cjs give them. only: the files the prompt named.
// Gives back what is wrong, in words for the owner. An empty list means the change may go on.
function judge(files, { only = null } = {}) {
  const wrong = [], bad = (file, why) => wrong.push({ file, why }); if (!files.length) return [{ file: '', why: 'Nothing was changed.' }];
  if (files.length > MAX_FILES) bad('', `It changes ${files.length} files. ${MAX_FILES} is the most at a time.`); let total = 0;
  for (const f of files) {
    const test = NEW_TEST.test(f.file); if (test ? f.status !== 'added' : !allowed(f.file)) { bad(f.file, test ? 'It changes a test that exists already.' : 'This file is protected.'); continue; }
    if (!test && f.status !== 'modified') { bad(f.file, 'It may be changed, but not added, renamed or deleted.'); continue; } if (only && !test && !only.includes(f.file)) bad(f.file, 'The prompt did not name this file.');
    if (typeof f.patch !== 'string') { bad(f.file, 'The change is too large to look at.'); continue; } const { added, removed } = split(f.patch); total += added.length + removed.length;
    if (!added.length && !removed.length) { bad(f.file, 'The change cannot be read.'); continue; } if (f.lines !== undefined && f.lines !== added.length + removed.length) { bad(f.file, 'Part of the change is missing, so it cannot be judged.'); continue; }
    if (added.some(l => l.length > MAX_LINE)) bad(f.file, 'A line is too long to look at.'); const now = added.join('\n'), before = removed.join('\n');
    if (KEYS.test(now) || redact(now).length !== now.length && redact(before) === before) bad(f.file, 'It holds something that looks like a key or a password.');
    // Invisible and direction-changing characters can make code look different from what it does.
    if (/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(now)) bad(f.file, 'It holds invisible characters.'); if (test) continue;
    const many = (rx, t) => (t.match(new RegExp(rx.source, rx.flags.replace('g', '') + 'g')) || []).length;
    for (const [rx, why] of f.file.endsWith('.css') ? CSS : JS) if (many(rx, now) > many(rx, before)) bad(f.file, `It ${why}.`);
    if (f.file.endsWith('.js')) { const had = new Set(channels(before)), fresh = [...new Set(channels(now))].filter(c => !had.has(c)); if (fresh.length) bad(f.file, `It asks Golem's main part for something new (${fresh.slice(0, 3).join(', ')}).`); else if (calls(now) > calls(before)) bad(f.file, 'It asks Golem\'s main part more often than before.'); }
  }
  if (total > MAX_LINES) bad('', `It changes ${total} lines. ${MAX_LINES} is the most at a time.`); return wrong;
}
module.exports = { judge, split, allowed, BRANCH, SHA, PAGES, MAX_FILES, MAX_LINES };
