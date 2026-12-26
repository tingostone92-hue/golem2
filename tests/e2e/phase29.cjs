'use strict';
// The loading animations: one for each team and each of the staff, where they show, and standing still with "Reduce motion".
const assert = require('node:assert/strict'), H = require('./harness.cjs');
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
const moving = page => page.evaluate(() => document.getAnimations().filter(a => a.effect.target.closest?.('.loader') && a.playState === 'running').length);
module.exports = {
  async 'loaders: each agent has the picture of its team, and it stands still with Reduce motion'() {
    let go = null; const hold = new Promise(r => { go = r; });
    const ai = await H.fakeAI(async b => { const all = JSON.stringify(b); if (/Reply with JSON only/.test(all)) return { text: JSON.stringify({ tasks: [{ title: 'Draw the map', agent: 'writer', brief: 'A map' }] }) }; await hold; return { text: 'Ready.' }; });
    const g = await H.launch(), { page } = g; await H.ready(g, ai);
    await H.step('each picture'); const seen = await page.evaluate(async () => { const { loader, loaders, LOADERS } = await import('./js/loaders.js'), kind = id => loader(id).dataset.loader || loader(id).className; return { LOADERS, of: Object.fromEntries(['orchestrator', 'gradebot', 'coach', 'titan', 'codebot', 'golem', 'chronos', 'eshu', 'gidbot', 'someone-new'].map(id => [id, kind(id)])), two: loaders(['titan', 'writer', 'chronos']).map(x => x.dataset.loader) }; });
    assert.deepEqual(seen.LOADERS, ['productivity', 'development', 'john', 'chronos', 'eshu', 'gidbot']); assert.deepEqual(seen.of, { orchestrator: 'productivity', gradebot: 'productivity', coach: 'productivity', titan: 'development', codebot: 'development', golem: 'john', chronos: 'chronos', eshu: 'eshu', gidbot: 'gidbot', 'someone-new': 'spin' }); assert.deepEqual(seen.two, ['development', 'chronos']);
    await H.step('High John answers'); await H.open(g, 'chat'); await page.fill('.composer textarea', 'hello'); await page.press('.composer textarea', 'Enter'); await page.waitForSelector('.thinking .loader[data-loader=john][aria-label="High John is working"]'); assert.ok(await moving(page) > 0); await shot(page, 'load-john');
    await H.step('a project of Titan'); await g.call('team:start', { title: 'Map', goal: 'Draw a map', lead: 'titan' }); await H.open(g, 'team'); await page.waitForSelector('.agent:has(b:text-is("Writer")) .loader[data-loader=development]'); await shot(page, 'load-team'); const { id } = (await g.call('team:get')).projects[0]; await H.open(g, 'projects/' + id); await page.waitForSelector('.work summary .loader[data-loader=development]'); await page.waitForSelector('.task .loader[data-loader=development]'); await shot(page, 'load-project');
    await H.step('Reduce motion'); assert.ok(await moving(page) > 0); await page.evaluate(() => document.documentElement.classList.add('still')); assert.equal(await moving(page), 0); assert.ok(await page.locator('.work summary .loader rect').first().evaluate(x => getComputedStyle(x).opacity > 0.5 && getComputedStyle(x).transform === 'none')); await page.evaluate(() => document.documentElement.classList.remove('still')); await page.emulateMedia({ reducedMotion: 'reduce' }); assert.equal(await moving(page), 0); await page.emulateMedia({ reducedMotion: 'no-preference' });
    if (process.env.SHOTS) {
      await page.evaluate(async () => { const { loader, LOADERS } = await import('./js/loaders.js'), { h } = await import('./js/lib.js'), NAME = { productivity: 'Productivity', development: 'Development', john: 'High John', chronos: 'Chronos', eshu: 'Eshu', gidbot: 'Gid Bot' }; const box = h('div', { id: 'preview', style: { position: 'fixed', inset: '0', background: 'var(--bg)', display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', placeItems: 'center', zIndex: 999, padding: '24px 40px' } }, LOADERS.map(k => h('div', { style: { display: 'grid', justifyItems: 'center', gap: '18px' } }, loader(k, { size: 96 }), h('b', { style: { fontSize: '17px' } }, NAME[k]), h('div.row.muted.small', loader(k), 'at normal size')))); document.body.append(box); });
      await page.setViewportSize({ width: 720, height: 480 }); await page.evaluate(() => document.getAnimations().forEach(a => a.pause()));
      for (let n = 0; n < 144; n++) { await page.evaluate(t => document.getAnimations().forEach(a => { a.currentTime = t; }), n * 50); await page.screenshot({ path: `${process.env.SHOTS}/f-${String(n).padStart(3, '0')}.png` }); }
      await page.evaluate(() => document.querySelector('#preview').remove());
    }
    go(); assert.deepEqual(g.errors, []); await g.close(); ai.close();
  }
};
