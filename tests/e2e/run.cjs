'use strict';
// E2E_PART=1/2 runs only the first of two shares, so that two machines can do the work.
// node tests/e2e/run.cjs [word]: runs the tests whose name or file contains the word, a few at a time.
const fs = require('node:fs'), path = require('node:path'), H = require('./harness.cjs');
const all = fs.readdirSync(__dirname).filter(f => /^phase\d+\.cjs$/.test(f)).sort().flatMap(f => Object.entries(require(path.join(__dirname, f))).map(([name, fn]) => ({ name: f.replace('.cjs', '') + ' ' + name, fn })));
const [part, parts] = (process.env.E2E_PART || '1/1').split('/').map(Number), want = (process.argv[2] || '').toLowerCase(), todo = all.filter(t => t.name.toLowerCase().includes(want)).filter((_, i) => i % parts === part - 1), LIMIT = +process.env.E2E_AT_ONCE || 3; let bad = 0;
const once = async t => { const at = Date.now(); try { await H.guarded(t.fn, 90000); console.log('ok   ', t.name, `(${((Date.now() - at) / 1000).toFixed(1)}s)`); return true; } catch (e) { console.log('FAIL ', t.name, '\n', e.stack); return false; } }, failed = [];
async function worker() { for (let t; (t = todo.shift());) if (!await once(t)) failed.push(t); }
// The machines on GitHub sometimes stand still for some seconds, and then clicks in every open app time out. So up to three failed tests
// get one more try, alone. What is really broken fails again. A test that needed it is named in the log: look into it, it can be a real, rare bug.
Promise.all(Array.from({ length: LIMIT }, worker)).then(async () => {
  const shaky = []; for (const t of failed) { if (failed.length <= 3) { console.log('AGAIN', t.name); if (await once(t)) { shaky.push(t.name); continue; } } bad++; }
  if (shaky.length) console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : ''}Passed only at the second try: ${shaky.join('; ')}`); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
});
