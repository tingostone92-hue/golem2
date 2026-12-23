'use strict';
// CodeBot's short map of golem2: the main files, what each one does, and how to test. It is made from the code on GitHub at
// one exact commit. Files that this Golem already has are not downloaded: Git's own fingerprint shows that they are the same.
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto'), { clip } = require('../core/util.cjs');
const ROOT = path.join(__dirname, '../../..'), MOST = 80, MAPPED = /^(src|helper)\/.*\.(cjs|js|css|html|cs)$/, SKIP = /(^|\/)(vendor|skills|assets|bin|obj|node_modules)\//;
const TESTING = ['Unit tests: tests/unit/*.test.cjs, only Node itself. Run "npm ci --ignore-scripts", then "npm test".', 'Tests of the whole app: tests/e2e/phase*.cjs with pretend services from tests/fake-*.cjs. Run "node tests/e2e/run.cjs phase7" for one file.', 'GitHub runs all of them on Windows after every save to a chatgpt/ branch.'];
const print = text => { const b = Buffer.from(text); return createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'); };
const local = file => { try { return fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n'); } catch { return null; } };
function describe(file, t) {
  const head = t.slice(0, 1500).split('\n').filter(l => /^(\/\/|\/\*|\s\*)/.test(l)).slice(0, 2).map(l => l.replace(/^[\s/*]+|\*\/\s*$/g, '')).join(' ');
  const names = [...new Set([...t.matchAll(/^(?:export )?(?:async )?(?:function|class) (\w+)/gm)].map(m => m[1]))], pages = [...new Set([...t.matchAll(/\bpage\('([^']{2,40})'/g)].map(m => m[1]))];
  return { file, about: clip(head, 220), names: names.slice(0, 12), pages };
}
class CodeMap {
  // read: asks golem2 on GitHub, see Workshop.read.
  constructor({ store, read }) { Object.assign(this, { store, read }); }
  get() { return this.store.get('codemap', null); }
  async at(commit) {
    const old = this.get(); if (old?.commit === commit) return old; const had = new Map((old?.rows || []).map(r => [r.file, r])), d = await this.read(`/git/trees/${commit}?recursive=1`), files = (d.tree || []).filter(x => x.type === 'blob' && typeof x.path === 'string' && /^[\w./-]+$/.test(x.path)), rows = []; let loads = 0;
    for (const f of files) { if (!MAPPED.test(f.path) || SKIP.test(f.path)) continue; const row = had.get(f.path); if (row?.id === f.sha) { rows.push(row); continue; } let text = local(f.path); if (text === null || print(text) !== f.sha) text = f.size < 400000 && loads++ < MOST ? await this.blob(f.sha) : ''; rows.push({ ...describe(f.path, text), id: f.sha }); }
    const map = { commit, rows, tests: files.map(f => f.path).filter(p => /^tests\/(unit|e2e)\/.*\.cjs$/.test(p)) }; this.store.set('codemap', map); return map;
  }
  blob(id) { return this.read('/git/blobs/' + id, { text: true, raw: true }); }
  async source(map, file) { const row = map.rows.find(r => r.file === file), here = local(file); return here !== null && print(here) === row.id ? here : this.blob(row.id); }
}
const rowsText = rows => rows.map(r => `${r.file}: ${r.about || 'no description'}${r.pages.length ? ` Pages: ${r.pages.join(', ')}.` : ''}${r.names.length ? ` Has: ${r.names.join(', ')}.` : ''}`).join('\n');
const mapText = map => `${rowsText(map.rows)}\n\nHow to test\n${TESTING.join('\n')}\nTest files: ${map.tests.map(t => t.replace(/^tests\//, '')).join(', ')}`;
module.exports = { CodeMap, describe, rowsText, mapText, print, TESTING };
