'use strict';
// Used by the jobs on GitHub. It never runs anything that came from the workshop, it only reads it.
//   check <base> <commit>      do the rules allow this change?
//   prepare update <commit>    makes one release commit out of an approved change
//   prepare back <version>     makes one release commit with the code of an older version
//   prepare main               releases main as it is
const fs = require('node:fs'), { execFileSync } = require('node:child_process'), { judge, stops, flags, SHA } = require('../src/main/workshop/rules.cjs'), { newer } = require('../src/main/updates/updates.cjs');
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1e8 }).trimEnd(), ok = (...a) => { try { git(...a); return true; } catch { return false; } };
const stop = why => { throw Object.assign(new Error(why), { plain: true }); }, read = f => fs.readFileSync(f, 'utf8'), version = () => JSON.parse(read('package.json')).version;
const FIRST = '4.11.0'; // the first version that came through this system. Going back further is done by hand.
const KIND = { A: 'added', M: 'modified', D: 'removed', T: 'type' };

function changes(base, commit) {
  const names = git('-c', 'core.quotePath=false', 'diff', '--no-renames', '--raw', '--no-abbrev', base, commit).split('\n').filter(Boolean);
  return names.map(l => { const [meta, file] = l.split('\t'), [from, to, , , kind] = meta.slice(1).split(' '), mode = m => m === '000000' || m === '100644'; return { file, status: mode(from) && mode(to) ? KIND[kind] || kind : 'type', patch: git('diff', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '--text', base, commit, '--', file) }; });
}
function check(base, commit) {
  const files = changes(base, commit), found = judge(files), say = w => `- ${w.file ? w.file + ': ' : ''}${w.why}`, wrong = stops(found), red = flags(found); for (const f of files) console.log(`${f.status}  ${f.file}`);
  if (wrong.length) stop('This change is not allowed:\n' + wrong.map(say).join('\n')); if (red.length) console.log('The owner is asked about this:\n' + red.map(say).join('\n')); console.log('The rules allow this change.'); return files;
}
const bump = v => { const p = v.split('.').map(Number); p[2]++; return p.join('.'); };
function put(file, change) { const before = read(file), after = change(before); if (after === before) stop('Could not write the new version into ' + file); fs.writeFileSync(file, after); }
function setVersion(to) {
  const from = version(); if (from !== to) { put('package.json', t => t.replace(`"version": "${from}"`, `"version": "${to}"`)); let n = 0; put('package-lock.json', t => t.replace(/"version": "[^"]+"/g, m => ++n <= 2 ? `"version": "${to}"` : m)); }
  const habits = 'src/main/habits/habits.cjs', rx = /VERSION = '[\d.]+'/; if (!rx.test(read(habits))) stop('Could not find the version of the habits.'); fs.writeFileSync(habits, read(habits).replace(rx, `VERSION = '${to}'`));
}
// The words for the update come from commit messages, so they are cut down to plain text.
const plain = t => t.replace(/[^\p{L}\p{N} .,:;'!?()+-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
function notes(to, title, lines) {
  fs.writeFileSync('docs/RELEASE_NOTES.md', `## New in ${to}\n${lines.map(l => '- ' + l).join('\n')}\n\nInstalling by hand: run \`Golem-Setup-${to}.exe\`. Windows warns because it is not signed: choose More info, then Run anyway. Your data stays.\n`);
  put('docs/CHANGELOG.md', t => t.replace(/^# Change log\n/, `# Change log\n\n## ${to}\n\n${title}\n${lines.map(l => '- ' + l).join('\n')}\n`));
}
function commit(message) { git('add', '-A'); git('-c', 'user.name=Golem release', '-c', 'user.email=actions@users.noreply.github.com', 'commit', '-q', '-m', message); return git('rev-parse', 'HEAD'); }

function prepare(kind, code = '') {
  const base = git('rev-parse', 'HEAD'), now = version(); code = code.trim(); if (git('status', '--porcelain')) stop('There are unsaved changes here.'); let made = base, to = now, change = '';
  if (kind === 'main') { if (ok('rev-parse', '-q', '--verify', `refs/tags/v${now}`)) stop(`Version ${now} is published already. Raise the version first.`); }
  else if (kind === 'update') {
    if (!SHA.test(code)) stop('That is not an approval code. Golem sends it when you press Approve. It has 40 letters and numbers.'); if (!ok('cat-file', '-e', code + '^{commit}')) stop('The workshop does not have this change.');
    let from = ''; try { from = git('merge-base', base, code); } catch { /* no common history */ } if (!from) stop('This change does not start from Golem\'s code.');
    const files = check(from, code), said = git('log', '--no-merges', '--format=%s', `${from}..${code}`).split('\n').map(plain).filter(Boolean).slice(0, 8); if (!ok('merge', '--squash', '--no-commit', code)) stop('Golem changed in the same place in the meantime. Send the request again in Golem, so ChatGPT starts from the newest code.');
    if (git('diff', '--cached', '--name-only').split('\n').filter(Boolean).some(f => !files.some(x => x.file === f))) stop('The change became something else while it was put in.'); to = bump(now); change = code; setVersion(to); notes(to, 'Changed', said.length ? said : ['A small change.']); made = commit(`Golem ${to}\n\nApproved by the owner. Workshop change: ${code}`);
  } else if (kind === 'back') {
    const want = code.replace(/^v/, ''); if (!/^\d+\.\d+\.\d+$/.test(want) || !ok('rev-parse', '-q', '--verify', `refs/tags/v${want}`)) stop('There is no such version. Write it like 4.11.0.'); if (newer(FIRST, want)) stop(`Going back works from version ${FIRST} on. For an older one, run its installer from the Releases page.`); if (!newer(now, want)) stop('That is not an older version.');
    // An older Golem cannot read data that a newer one saved in another form.
    const shape = t => /const MIGRATIONS = [\s\S]*?;\n/.exec(t)?.[0]; if (shape(git('show', `v${want}:src/main/core/core.cjs`) + '\n') !== shape(read('src/main/core/core.cjs'))) stop('Saved data changed since then, so an automatic way back is not safe.');
    to = bump(now); const parts = ['src', 'tests', 'helper', 'package.json', 'package-lock.json']; git('rm', '-rq', '--', ...parts); git('checkout', `v${want}`, '--', ...parts); setVersion(to); notes(to, 'Taken back', [`Golem is back to how it was in version ${want}.`]); made = commit(`Golem ${to}\n\nBack to version ${want}`);
  } else stop('Unknown kind of release.');
  const out = { base, commit: made, version: to, change }; if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(out).map(([k, v]) => `${k}=${v}\n`).join('')); console.log(out); return out;
}
module.exports = { changes, prepare, check };
if (require.main === module) { const [what, ...rest] = process.argv.slice(2); try { if (what === 'check') check(...rest); else if (what === 'prepare') prepare(...rest); else stop('Say check or prepare.'); } catch (e) { console.error(e.plain ? e.message : e); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**Stopped.** ${e.message}\n`); process.exit(1); } }
