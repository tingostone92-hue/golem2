'use strict';
const assert = require('node:assert/strict'), path = require('node:path'), H = require('./harness.cjs');
const env = { GOLEM_TEST_WEB: path.join(__dirname, '../fake-web.cjs') }, J = o => ({ text: JSON.stringify(o) });
module.exports = {
  async 'research: question to cited report, saved in knowledge'() {
    const R = [J({ queries: ['whitfield deadline'] }), J({ order: [1, 2, 3] }), J({ facts: [{ claim: 'The Regular Decision deadline is January 15, 2027', quote: 'The Regular Decision deadline is January 15, 2027.' }], follow: [] }), J({ facts: [{ claim: 'Applications are due January 10, 2027', quote: 'applications are due January 10, 2027.' }] }), J({ points: [{ text: 'Whitfield says January 15, 2027.', facts: [1] }], disagreements: [{ text: 'A guide says January 10, 2027.', facts: [1, 2] }], unknown: ['Fees for visitors'] })].filter((_, i) => i !== 1);
    const ai = await H.fakeAI(() => R.shift() || J({})), g = await H.launch({ env }), { page } = g; await H.ready(g, ai); await H.open(g, 'research'); await page.fill('.askcard textarea', 'When is the Whitfield deadline?'); await page.keyboard.press('Enter');
    await page.waitForSelector('.points >> text=January 15, 2027'); await page.waitForSelector('text=Where sources disagree'); await page.waitForSelector('text=Official'); await page.click('.points .cite'); await page.waitForSelector('.popmenu >> text=Regular Decision deadline is'); await page.keyboard.press('Escape');
    await page.click('.page-head >> text=More'); await page.click('.popmenu >> text=Open in Knowledge'); await page.waitForSelector('.doc >> text=Sources'); await H.open(g, 'knowledge/search'); await page.fill('.input.big', 'whitfield'); await page.waitForSelector('.list .item >> text=Whitfield'); await H.open(g, 'settings/research'); await page.waitForSelector('text=Where Golem searches'); assert.deepEqual(g.errors, []); await g.close(); ai.close();
  },
  async 'knowledge: map and tidy open'() {
    const g = await H.launch({ env }), { page } = g; await H.ready(g); for (const text of ['Faceoff clamp drill with partner reps', 'Faceoff clamp drill with coach reps', 'Something else entirely here']) await g.call('library:add', { text });
    await H.open(g, 'knowledge/map'); await page.waitForSelector('.graph .node'); assert.ok(await page.locator('.graph line').count() >= 1); await H.open(g, 'knowledge/tidy'); await page.waitForSelector('text=Worth a look'); assert.deepEqual(g.errors, []); await g.close();
  }
};
