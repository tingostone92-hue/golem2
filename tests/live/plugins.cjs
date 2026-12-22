'use strict';
// Uses Golem's own plugin code against the real services, without an account. Open services are connected and their tools
// read; the others must let Golem register and must answer with a sign-in page, which is not opened. Google and GitHub need
// something only the owner has, so there only the refusal is checked.
const { world } = require('../unit/helpers.cjs'), { Plugins } = require('../../src/main/plugins/plugins.cjs'), { makeFetch } = require('../../src/main/plugins/net.cjs'), get = makeFetch();
async function look(c) {
  const w = world(); let page = ''; const p = new Plugins({ ...w, google: { find: () => ({ id: 'x' }), token: async () => 'not-a-token' }, openLink: u => { page = u; p.cancel(); } });
  try {
    const r = await p.connect({ id: c.id, key: c.sign === 'key' ? 'not-a-key' : undefined }), row = p.row(c.id); let answer = ''; const TRY = { deepwiki: ['read_wiki_structure', { repoName: 'electron/electron' }], wolfram: null }[c.id]; if (TRY) answer = (await p.use(c.id, ...TRY, { actor: 'owner' })).text.slice(0, 80);
    return { ok: c.sign === 'none', id: c.id, tools: r.tools, names: row.tools.map(t => t.name + (t.read ? '' : '*') + (t.mode === 'off' ? '(off)' : '')).join(' ').slice(0, 500), answer };
  } catch (e) {
    if (!page) return { ok: ['key', 'google'].includes(c.sign) && /did not accept|answered/.test(e.message), id: c.id, said: e.message, last: p.why }; const u = new URL(page); if (!u.searchParams.get('code_challenge') && !u.searchParams.get('request_uri')) return { ok: false, id: c.id, page: page.slice(0, 200) };
    const r = await get(page).catch(x => ({ status: x.message, headers: new Headers(), text: async () => '' })); return { ok: r.status < 400, id: c.id, page: `${r.status} ${(r.headers.get('location') || (await r.text()).replace(/<(script|style)[\s\S]*?<\/\1>|<[^>]+>|\s+/g, ' ').trim()).slice(0, 120)}` };
  } finally { p.hangUpAll(); }
}
(async () => {
  const { catalog } = new Plugins({ ...world(), google: null }), only = process.argv[2]?.split(','), out = await Promise.all(catalog.filter(c => !only || only.includes(c.id)).map(look)); for (const r of out) console.log(JSON.stringify(r)); const bad = out.filter(r => !r.ok).map(r => r.id);
  const found = await new Plugins({ ...world(), google: null }).find('weather').catch(e => e.message); console.log('public list', JSON.stringify(found).slice(0, 900)); console.log(bad.length ? 'NOT AS EXPECTED: ' + bad.join(', ') : 'All as expected'); process.exit(bad.length || !Array.isArray(found) ? 1 : 0);
})();
