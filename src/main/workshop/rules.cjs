'use strict';
// What a change by ChatGPT may touch. Plain code decides this, never an AI. Golem shows the result, and the publish job on
// GitHub runs the same rules again from the copy on main, which ChatGPT cannot change. There are two kinds of findings:
// "stop" cannot be approved at all, "flag" is shown in red and needs a second yes from the owner.
const { redact } = require('../core/redact.cjs');
const MAX_FILES = 40, MAX_LINES = 3000, MANY_FILES = 12, MANY_LINES = 600, MAX_LINE = 12000;
const BRANCH = /^chatgpt\/[a-z0-9][a-z0-9-]{1,60}$/, SHA = /^[0-9a-f]{40}$/;
// If one of these breaks, no later update could repair it, so changing them stays handwork.
const LOCKED = [
  [/^\.|\/\.|^tools\//, 'It belongs to how Golem is tested and published on GitHub.'],
  [/^(package(-lock)?\.json|src\/main\/updates\/.*|build\/.*)$/, 'It belongs to how Golem is built and updates itself.'],
  [/^src\/main\/workshop\//, 'It belongs to the checks for changes like this one.']
];
const lockedWhy = file => LOCKED.find(([rx]) => rx.test(file))?.[1] || '';
const PLACES = [
  [/^src\/main\/(main|preload|channels|protocol|features|import-old)\.cjs$|^src\/main\/core\/|^src\/main\/ai\/(policy|providers|service)\.cjs$|^src\/renderer\/shell\/index\.html$/, 'It is part of Golem\'s safety: keys, permissions, locks or saved data.'],
  [/^src\/main\/(integrations|plugins|phone|computer|automation|sync)\/|^helper\//, 'It decides what Golem can reach: accounts, plugins, the phone or this computer.'],
  [/^src\/renderer\/shell\/js\/(keys|accounts|panel|settings|settings-list|updates|requests|computer|phone|plugins|app|lib|state)\.js$/, 'It shows keys, approvals or safety settings.']
];
const TESTS = /^tests\//, NORMAL = /^(src|docs|tests|helper)\/|^README\.md$/, CODE = /\.(c?js|mjs|html|cs)$/;

// Things that can run hidden code, reach further than before, press a button for the owner, or weaken a wall.
const JS = [
  [/\b(eval|Function|Reflect|Proxy|XMLHttpRequest|WebSocket|EventSource|sendBeacon|atob|fromCharCode|fromCodePoint|__proto__)\b/, 'uses something that can run hidden code or reach the internet'], [/\bfetch(er)?\s*\(|https?:\/\/|\brequire\(\s*['"`](node:)?(https?|net|tls|dgram|dns)\b/, 'talks to the internet or adds a web address'],
  [/child_process|\b(spawn|exec|execFile|fork)(Sync)?\s*\(|\bshell\s*\.\s*open/, 'starts another program'], [/\b(unlink|rm|rmdir|writeFile|rename|truncate)(Sync)?\s*\(/, 'writes or deletes files'],
  [/\bvault\b|safeStorage|\bgetKey\b/, 'works with saved keys'], [/contextIsolation|nodeIntegration|webSecurity|\bsandbox\b|contextBridge|ipcRenderer|Content-Security-Policy/, 'changes the walls around the window'],
  [/\bactions\s*\.\s*add\b|\blevel\s*:\s*\d|\bsetLevel\b|\bpermissions\b|\btainted\b|\buntrusted\b/, 'changes what Golem may do without asking'], [/\b(innerHTML|outerHTML|insertAdjacentHTML|srcdoc|createContextualFragment)\b|document\s*(\[|\.\s*write)/, 'puts raw code into a page'],
  [/\.\s*(click|submit|requestSubmit|dispatchEvent)\s*\(/, 'presses a button by itself'], [/\\x[0-9a-f]{2}|\\u[0-9a-f{]/i, 'hides text in codes']
];
const CSS = [[/url\s*\(|image-set|@import|expression\s*\(|https?:/i, 'loads something from elsewhere'], [/#lock|\.modal|\bdialog\b|\.approv|\.toast|\.badtext/i, 'changes the lock screen, a question or a warning']];
const CHANNEL = /['"`]([a-z]+:[a-z-]+)['"`]/g, channels = t => [...t.matchAll(CHANNEL)].map(m => m[1]);
const KEYS = /\b(github_pat_\w{8}|gh[a-z]_\w{16}|tvly-\w{8}|ste-\w{12}|sm_\w{12}|gsk_\w{12}|xai-\w{12}|am_\w{16}|AIza[\w-]{20})|-----BEGIN/;

// The added and removed lines of one file, out of a patch in Git's format.
function split(patch) {
  const added = [], removed = []; let inside = false;
  for (const l of String(patch || '').split('\n')) { if (l.startsWith('@@')) inside = true; else if (!inside || l.startsWith('\\')) continue; else if (l[0] === '+') added.push(l.slice(1)); else if (l[0] === '-') removed.push(l.slice(1)); }
  return { added, removed };
}
// files: [{ file, from, status, patch, lines }], as GitHub and tools/workshop.cjs give them. only: the files the prompt named.
// Gives back [{ file, why, level }] in words for the owner. An empty list means there is nothing to say.
function judge(files, { only = null } = {}) {
  const out = [], say = (level, file, why) => { if (!out.some(x => x.file === file && x.why === why)) out.push({ file, why, level }); }; if (!files.length) return [{ file: '', why: 'Nothing was changed.', level: 'stop' }]; let total = 0;
  if (files.length > MAX_FILES) say('stop', '', `It changes ${files.length} files. ${MAX_FILES} is the most at a time.`); else if (files.length > MANY_FILES) say('flag', '', `It changes ${files.length} files, which is a lot for one request.`);
  for (const f of files) {
    const stop = why => say('stop', f.file, why), flag = why => say('flag', f.file, why), locked = [f.file, f.from].filter(Boolean).map(lockedWhy).find(Boolean); if (locked) { stop(`${locked} It cannot be changed this way.`); continue; }
    if (!NORMAL.test(f.file)) flag('It is outside the places where Golem\'s code lives.'); if (f.status === 'type') { stop('It turns a file into a link or a program.'); continue; }
    if (TESTS.test(f.file)) { if (f.status !== 'added') flag('It changes a test that exists already.'); } else { for (const [rx, why] of PLACES) if (rx.test(f.file) || (f.from && rx.test(f.from))) flag(why); if (f.status === 'removed') flag('It deletes this file.'); else if (f.status === 'renamed') flag('It moves or renames this file.'); }
    if (only && !only.includes(f.file) && !(TESTS.test(f.file) && f.status === 'added')) flag('It goes beyond the request: the prompt did not name this file.');
    if (typeof f.patch !== 'string' || !f.patch) { if (f.lines === 0 && ['renamed', 'added', 'removed'].includes(f.status)) continue; stop('The change is too large to look at, or it is not text.'); continue; }
    const { added, removed } = split(f.patch), count = added.length + removed.length; total += count; if (!count) { if (f.status === 'renamed') continue; stop('The change cannot be read.'); continue; } if (f.lines !== undefined && f.lines !== count) { stop('Part of the change is missing, so it cannot be judged.'); continue; }
    if (added.some(l => l.length > MAX_LINE)) stop('A line is too long to look at.'); const now = added.join('\n'), before = removed.join('\n');
    if (KEYS.test(now)) stop('It holds something that looks like a key or a password.');
    else if (!TESTS.test(f.file) && redact(now) !== now && redact(before) === before) flag('It holds something that could be a key or a password.');
    // Invisible and direction-changing characters can make code look different from what it does.
    if (/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(now)) stop('It holds invisible characters.');
    const many = (rx, t) => (t.match(new RegExp(rx.source, rx.flags.replace('g', '') + 'g')) || []).length, rules = f.file.endsWith('.css') ? CSS : CODE.test(f.file) && !TESTS.test(f.file) ? JS : [];
    for (const [rx, why] of rules) if (many(rx, now) > many(rx, before)) flag(`It ${why}.`);
    if (rules === JS) { const had = new Set(channels(before)), fresh = [...new Set(channels(now))].filter(c => !had.has(c) && !c.startsWith('node:')); if (fresh.length) flag(`It uses another connection between the window and Golem's main part (${fresh.slice(0, 3).join(', ')}).`); }
  }
  if (total > MAX_LINES) say('stop', '', `It changes ${total} lines. ${MAX_LINES} is the most at a time.`); else if (total > MANY_LINES) say('flag', '', `It changes ${total} lines, which is a lot to look through.`); return out;
}
const stops = found => found.filter(x => x.level === 'stop'), flags = found => found.filter(x => x.level !== 'stop');
module.exports = { judge, stops, flags, split, lockedWhy, BRANCH, SHA, MAX_FILES, MAX_LINES };
