'use strict';
// Every file can be read, and every import of the window finds what it asks for. One mistake here keeps all of Golem from opening,
// and the tests of the whole app would only say that after ten minutes.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { spawnSync } = require('node:child_process'), Module = require('node:module');
const ROOT = path.join(__dirname, '../..'), JS = path.join(ROOT, 'src/renderer/shell/js');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? ['node_modules', 'vendor'].includes(e.name) ? [] : walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
// Reads all given files as modules and joins their imports, without running any of them.
const JOIN = `const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path'), made = new Map(), bad = [];
const get = f => { if (!made.has(f)) made.set(f, new vm.SourceTextModule(fs.readFileSync(f, 'utf8'), { identifier: f })); return made.get(f); };
(async () => { for (const f of process.argv.slice(1)) try { const m = get(f); if (m.status === 'unlinked') await m.link((to, from) => get(path.resolve(path.dirname(from.identifier), to))); } catch (e) { bad.push(path.basename(f) + ': ' + e.message + ' ' + String(e.stack).split('\\n')[0]); } console.log(JSON.stringify(bad)); })();`;
const join = files => { const r = spawnSync(process.execPath, ['--no-warnings', '--experimental-vm-modules', '-e', JOIN, ...files], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };

test('every file of the main part and the tests can be read', () => {
  for (const f of [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'tests'))].filter(x => x.endsWith('.cjs'))) assert.doesNotThrow(() => new vm.Script(Module.wrap(fs.readFileSync(f, 'utf8').replace(/^#!.*/, '')), { filename: f }), path.relative(ROOT, f));
});
test('every file of the window can be read, and finds its imports', () => {
  assert.deepEqual(join(walk(JS).filter(x => x.endsWith('.js'))), []);
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'golem-js-')), W = (n, t) => { fs.writeFileSync(path.join(dir, n), t); return path.join(dir, n); }; W('a.js', 'export const one = 1;');
  assert.match(join([W('b.js', "import { two } from './a.js';")])[0], /two/); assert.match(join([W('c.js', 'const a = 1; const a = 2;')])[0], /already been declared/); assert.match(join([W('d.js', "import { x } from './none.js';")])[0], /none\.js/); fs.rmSync(dir, { recursive: true, force: true });
});
