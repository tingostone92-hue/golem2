'use strict';
// Liquid glass: it is really drawn, follows the window, can be turned off, and never makes text hard to read.
const H = require('./harness.cjs'), assert = require('node:assert/strict');
// The weakest contrast between small grey text and the glass under it, with a card on top, over a whole pane
const weakest = (page, id) => page.evaluate(async sel => {
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const el = document.querySelector(sel), r = el.getBoundingClientRect(), cv = document.querySelector('#frost'), k = cv.width / innerWidth, rgb = v => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return c.getImageData(0, 0, 1, 1).data; };
  const lum = c => [0, 1, 2].reduce((n, i) => { const v = c[i] / 255; return n + [0.2126, 0.7152, 0.0722][i] * (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0), css = getComputedStyle(el), text = lum(rgb(css.getPropertyValue('--mute'))), card = rgb(css.getPropertyValue('--card')), a = card[3] / 255;
  const d = cv.getContext('2d').getImageData((r.left + 18) * k, (r.top + 18) * k, (r.width - 36) * k, (r.height - 36) * k).data; let low = 99;
  for (let i = 0; i < d.length; i += 28) { if (d[i + 3] < 250) return 0; const u = lum([0, 1, 2].map(n => d[i + n] * (1 - a) + card[n] * a)); low = Math.min(low, (Math.max(u, text) + 0.05) / (Math.min(u, text) + 0.05)); }
  return low;
}, id);
const drawnAt = (page, sel) => page.evaluate(async s => { await new Promise(r => setTimeout(r, 120)); const r = document.querySelector(s).getBoundingClientRect(), cv = document.querySelector('#frost'), k = cv.width / innerWidth; return cv.getContext('2d').getImageData((r.left + r.width / 2) * k, (r.top + r.height / 2) * k, 1, 1).data[3]; }, sel);
module.exports = {
  async 'glass: easy to read at noon and at sunset, in dark, light and frosted'() {
    const g = await H.launch(), { page } = g; await page.clock.install({ time: new Date('2026-12-22T12:30:00') }); await H.ready(g);
    for (const at of ['2026-12-22T12:30:00', '2026-12-22T16:18:00']) {
      await page.clock.setSystemTime(new Date(at)); await page.reload(); await page.waitForSelector('#rail button'); await H.open(g, 'settings/look');
      for (const [theme, glass] of [['dark', 'clear'], ['dark', 'frosted'], ['light', 'clear']]) {
        await g.call('prefs:set', { theme, glass }); await page.waitForFunction(([t, s]) => document.documentElement.dataset.theme === t && document.documentElement.dataset.glass === s, [theme, glass]);
        for (const id of ['#stage', '#sidebar', '#rail']) { const n = await weakest(page, id); assert.ok(n >= 4.5, `${id} at ${at} in ${theme} ${glass}: contrast ${n.toFixed(2)}`); }
      }
    }
    assert.deepEqual(g.errors, []); await g.close();
  },
  async 'glass: follows the side list, bends behind menus, and switches off'() {
    const g = await H.launch(), { page } = g; await H.ready(g); await H.open(g, 'settings/look');
    assert.equal(await drawnAt(page, '#sidebar'), 255); await page.click('[aria-label^="Hide or show the menu"]'); const stage = await page.locator('#stage').boundingBox(); assert.ok(stage.x < 120); assert.equal(await drawnAt(page, '#stage'), 255); await page.click('[aria-label^="Hide or show the menu"]');
    await page.click('.status'); assert.match(await page.locator('.popmenu').evaluate(e => getComputedStyle(e).backdropFilter), /url\(.*lens/); await page.keyboard.press('Escape');
    await page.selectOption('[aria-label="Liquid glass"]', 'off'); await page.waitForSelector('html:not(.glass)'); assert.equal(await page.locator('#frost').isVisible(), false); assert.doesNotMatch(await page.locator('.searchbar').evaluate(e => getComputedStyle(e).backdropFilter), /lens/);
    await page.reload(); await page.waitForSelector('#rail button'); assert.equal(await page.locator('html.glass').count(), 0);
    await H.open(g, 'settings/look'); await page.selectOption('[aria-label="Liquid glass"]', 'clear'); await page.waitForSelector('html.glass'); assert.equal(await drawnAt(page, '#stage'), 255);
    assert.deepEqual(g.errors, []); await g.close();
  }
};
