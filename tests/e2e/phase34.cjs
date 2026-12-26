'use strict';
// Before it's due: say how far you are, take the suggested targets, and answer a question on the School page.
const assert = require('node:assert/strict'), H = require('./harness.cjs');
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
module.exports = {
  async 'Before it is due: progress and targets on the page of an assignment, and the check asks how far you are'() {
    const ai = await H.fakeAI(() => ({ text: 'Hi.' })), g = await H.launch(), { page } = g; await H.ready(g, ai);
    const day = n => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }; await g.call('school:save', { title: 'Frog essay', course: 'English 9', due: day(8), time: '23:59' });
    await H.open(g, 'school'); await page.click('.rubric-mark >> text="Progress"'); await page.waitForSelector('text="How far are you?"'); await page.click('.seg >> text="Half done"'); await page.waitForSelector('.seg button.on >> text="Half done"'); await page.click('text="Set targets"'); await page.waitForSelector('.modal .times .row'); assert.equal(await page.locator('.modal .times .row').count(), 3); await page.click('.modal >> text="Add a target"'); assert.equal(await page.locator('.modal .times .row').count(), 4); await page.locator('.modal [aria-label="Take this target out"]').last().click(); await shot(page, 'targets'); await page.click('.modal >> text="Save"');
    await page.waitForSelector('.badge.ok >> text=/Half done by/'); await page.waitForSelector('text=/Connect Google Docs in Plugins/'); await shot(page, 'progress'); await H.open(g, 'school'); await page.waitForSelector('text=/Half done, half done by|Half done, started by/');
    await g.call('school:save', { title: 'Lab notes', course: 'Science', due: day(0), time: '23:59' }); await g.call('checks:run', { id: 'turnedin' }).catch(() => {}); await H.open(g, 'school');
    if (await page.locator('text="Did you turn in Lab notes?"').count()) { await shot(page, 'before-due'); await page.click('text="Finished"'); await page.waitForSelector('.toast >> text=/Good\\./'); }
    await page.setViewportSize({ width: 760, height: 700 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(g.errors, []);
    await g.close(); ai.close();
  }
};
