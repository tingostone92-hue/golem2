'use strict';
// node tests/e2e/run.cjs [word]: runs the tests whose name or file contains the word, a few at a time.
const fs = require('node:fs'), path = require('node:path');
const all = fs.readdirSync(__dirname).filter(f => /^phase\d.*\.cjs$/.test(f)).sort().flatMap(f => Object.entries(require(path.join(__dirname, f))).map(([name, fn]) => ({ name: f.replace('.cjs', '') + ' ' + name, fn })));
const want = (process.argv[2] || '').toLowerCase(), todo = all.filter(t => t.name.toLowerCase().includes(want)), LIMIT = +process.env.E2E_AT_ONCE || 3; let bad = 0;
async function worker() { for (let t; (t = todo.shift());) { const at = Date.now(); let timer; try { await Promise.race([t.fn(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('Took longer than 90 seconds')), 90000); })]); console.log('ok   ', t.name, `(${((Date.now() - at) / 1000).toFixed(1)}s)`); } catch (e) { bad++; console.log('FAIL ', t.name, '\n', e.stack); } finally { clearTimeout(timer); } } }
Promise.all(Array.from({ length: LIMIT }, worker)).then(() => { console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0); });
