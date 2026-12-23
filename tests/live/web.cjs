'use strict';
// Talks to the real public services Golem uses without an account. Needs the open internet, so it is not part of npm test.
const { Web } = require('../../src/main/research/web.cjs'), { read } = require('../../src/main/research/read.cjs'), { Search } = require('../../src/main/research/search.cjs'), { Scorecard } = require('../../src/main/recruiting/scorecard.cjs');
const vault = { get: () => '', has: () => false }, store = { get: (_n, d) => d }, fetcher = (...a) => fetch(...a); let bad = 0;
const check = async (name, fn) => { const t = Date.now(); try { console.log('ok   ', name, '-', await fn(), `(${Date.now() - t} ms)`); } catch (e) { bad++; console.log('FAILED', name, '-', e.message); } };
(async () => {
  const web = new Web();
  await check('read a page', async () => { const p = await read(await web.page('https://en.wikipedia.org/wiki/Faceoff')); if (p.text.length < 500) throw new Error('almost no text'); return `${p.title}, ${p.text.length} characters`; });
  await check('search without a key', async () => { const r = await new Search({ store, vault, fetcher }).search('college lacrosse faceoff rules'); if (!r.length) throw new Error('no results'); return `${r.length} results`; });
  await check('official college data', async () => { const r = await new Scorecard({ vault, fetcher }).search({ name: 'Amherst College' }); if (!r.schools.some(x => /Amherst/.test(x.name))) throw new Error('not found'); return r.schools[0].name; });
  await check('private addresses stay closed', async () => { for (const u of ['http://127.0.0.1/', 'http://localtest.me/']) try { await web.page(u); throw new Error(u + ' opened'); } catch (e) { if (/opened/.test(e.message)) throw e; } return 'refused'; });
  process.exit(bad ? 1 : 0);
})();
