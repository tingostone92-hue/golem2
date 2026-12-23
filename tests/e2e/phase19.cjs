'use strict';
// Golem's own habits: on the Plugins page, in a chat, in Supermemory, and removed and put back.
const assert = require('node:assert/strict'), H = require('./harness.cjs'), { fakeSupermemory } = require('../fake-supermemory.cjs');
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
const last = b => [...b.messages].reverse().find(m => m.role === 'user')?.content || '';
module.exports = {
  async 'habits: read them, use one in a chat, remove and put back'() {
    const ai = await H.fakeAI(() => ({ text: 'Found it.' })), g = await H.launch(), { page } = g; await H.ready(g, ai); await H.open(g, 'plugins'); await page.click('.tabs >> text=Installed (1)'); await page.click('.item >> text=Golem\'s habits'); await page.waitForSelector('h1 >> text=Golem\'s habits'); assert.deepEqual((await page.locator('.page h2').allTextContents()), ['Coding', 'All work']); assert.equal(await page.locator('details.skill').count(), 26); await page.waitForSelector('text=they do not change the AI model itself'); await shot(page, 'habits');
    await page.click('details.skill:has-text("Fix bugs") summary b'); await page.waitForSelector('pre >> text=See it happen'); await shot(page, 'habits-open'); await page.click('details.skill:has-text("Test code") >> text=Try'); await page.waitForFunction(() => document.querySelector('.composer textarea')?.value === '/golem-habits:test-code ');
    await page.fill('.composer textarea', 'My website has a bug'); await page.keyboard.press('Enter'); await page.waitForSelector('.md >> text=Found it.'); assert.ok(ai.seen.some(b => /<habit name="fix-bugs">/.test(last(b)))); await shot(page, 'habits-chat');
    await H.open(g, 'plugins/golem-habits'); await page.click('text=Remove plugin'); await page.waitForSelector('.modal >> text=put them back'); await page.click('.modal .danger'); await page.click('.tabs >> text=Installed'); await page.click('text=Put them back'); await page.waitForSelector('h1 >> text=Golem\'s habits'); assert.equal((await g.call('habits:get')).on, true); assert.deepEqual(g.errors, []); await g.close(); ai.close();
  },
  async 'habits: a copy in Supermemory, with its own switch'() {
    const S = await fakeSupermemory(), g = await H.launch({ env: { GOLEM_TEST_SUPERMEMORY: S.url } }), { page } = g, there = () => [...S.docs.values()].filter(d => d.metadata.golem === 'habit').length, until = async n => { for (let i = 0; there() !== n; i++) { if (i > 200) throw new Error(`${there()} habits instead of ${n}`); await new Promise(r => setTimeout(r, 50)); } };
    await H.ready(g); await g.call('supermemory:key', { key: S.key }); await until(26); await H.open(g, 'knowledge/supermemory'); await page.waitForSelector('text=26 habits are there'); await shot(page, 'habits-supermemory'); await H.open(g, 'plugins/golem-habits'); await page.waitForSelector('text=Also kept in your Supermemory');
    await H.open(g, 'knowledge/supermemory'); await page.click('[aria-label="Golem\'s working habits"]'); await page.click('.modal .danger'); await until(0); await page.waitForSelector('text=0 habits are there'); assert.deepEqual(g.errors, []); await g.close(); S.close();
  }
};
