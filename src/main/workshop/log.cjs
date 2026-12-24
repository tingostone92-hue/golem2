'use strict';
// Reads the log of a failed test job on GitHub and keeps what helps: the tests that failed in the end, each with its error.
// Tests that passed at their second try, long lists of the same error and what the machine says about itself are left out.
const { clip } = require('../core/util.cjs'), { redact } = require('../core/redact.cjs');
const PLACE = /tests[\\/](unit|e2e)[\\/]((?:phase\d+|[\w-]+\.test)\.cjs):(\d+)/g, NEXT = /^\s*(ok\s|FAIL\s|AGAIN\s|✔|✖|ℹ|\d+ failed|all passed|Passed only|::|##\[)/, NOISE = /node_modules|node:internal|^\s*at async (worker|Promise|once|Object\.guarded)|^\s*windows: /, MOST = 60;
const clean = log => log.split('\n').map(l => l.replace(/^\uFEFF?\S+Z /, '').replace(/\x1b\[[0-9;]*m/g, '').trimEnd());
function readLog(log) {
  let all = clean(log); const end = all.findIndex(l => /^##\[error\]Process completed/.test(l)); if (end >= 0) all = all.slice(0, end); const marker = all.findIndex(l => /^✖ failing tests:/.test(l)), found = new Map();
  const block = i => { const out = []; for (let k = i + 1; k < all.length && out.length < 40 && !NEXT.test(all[k]); k++) if (all[k].trim() && !NOISE.test(all[k])) out.push(all[k]); return out; };
  all.forEach((l, i) => {
    const bad = /^FAIL\s+(.+)$/.exec(l) || (i > marker && /^\s*✖ (?!failing tests)(.+?)(?: \([\d.]+m?s\))?$/.exec(l)), good = /^ok\s+(.+?) \([\d.]+s\)$/.exec(l), late = /Passed only at the second try: (.+)$/.exec(l);
    if (bad) found.set(bad[1].trim(), block(i)); else if (good) found.delete(good[1].trim()); else if (late) for (const n of late[1].split('; ')) found.delete(n.trim());
  });
  const rule = all.findIndex(l => /^This change is not allowed/.test(l)); if (rule >= 0) return { names: [], places: [], lines: all.slice(rule, rule + 14).filter(l => /^This|^- /.test(l)).map(l => clip(redact(l), 300)) };
  if (!found.size) { const near = all.map((l, i) => /AssertionError|##\[error\]|Error:/.test(l) ? i : -1).filter(i => i >= 0).slice(0, 8).flatMap(i => all.slice(i, i + 4)); return { names: [], places: [], lines: [...new Set(near)].filter(l => l.trim()).slice(0, 30).map(l => clip(redact(l), 300)) }; }
  // Many tests with the same error have one cause, so the error is shown once.
  const groups = new Map(), same = b => b.filter(l => !/^\s*(at |last step)/.test(l)).slice(0, 4).join('\n').replace(/\d+/g, '0'); for (const [name, b] of found) { const k = same(b), g = groups.get(k); if (g) g.more.push(name); else groups.set(k, { name, b, more: [] }); }
  const lines = [], places = []; for (const g of groups.values()) lines.push('FAILED: ' + g.name, ...g.b.slice(0, 18), ...(g.more.length ? [`The same error in ${g.more.length} more: ${g.more.slice(0, 5).join('; ')}`] : []));
  if (lines.some(l => l.includes('#app:not([hidden])'))) lines.unshift('In these tests the window of Golem did not open at all. Most often that is a syntax error, a missing import or a name used twice in a file of the window.');
  for (const b of found.values()) for (const m of b.join('\n').matchAll(PLACE)) if (!places.some(p => p.file.endsWith('/' + m[2]) && p.line === +m[3])) places.push({ file: `tests/${m[1]}/${m[2]}`, line: +m[3] });
  return { names: [...found.keys()].map(n => clip(redact(n), 200)), places: places.slice(0, 6), lines: lines.slice(0, MOST).map(l => clip(redact(l), 300)) };
}
module.exports = { readLog };
