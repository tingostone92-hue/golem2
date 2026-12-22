'use strict';
const assert = require('node:assert/strict'), H = require('./harness.cjs'), { fakeGitHub } = require('../fake-github.cjs');
module.exports = {
  async 'updates: add a key, download, see what is new, later, a blocked start is explained'() {
    const KEY = 'github_pat_' + 'k'.repeat(40), hub = await fakeGitHub({ version: '9.0.0', file: Buffer.alloc(400000, 'not a program'), key: KEY, notes: '## New\n- A shiny thing' }), g = await H.launch({ env: { GOLEM_TEST_UPDATES: hub.url } }), { page } = g; await H.ready(g);
    await page.evaluate(() => window.GolemHost.shell.open('settings/updates')); await page.click('text="Check now"'); await page.waitForSelector('text=repository is private'); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-key.png' });
    await page.fill('[aria-label="Update key"]', KEY); await page.click('.settings-body >> text="Save"'); await page.waitForSelector('text="Restart to update"'); await page.waitForSelector('.up-ready'); assert.equal(await page.locator('text="Make a new key"').count(), 1); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-ready.png' });
    await page.keyboard.press('Control+n'); await page.click('.up-ready'); await page.waitForSelector('dialog >> text=A shiny thing'); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-ask.png' }); await page.click('text="Later"'); assert.equal((await g.call('updates:state')).status, 'ready');
    if (process.platform !== 'win32') { await page.click('.up-ready'); await page.click('text="Restart now"'); await page.waitForSelector('text=Windows did not let the update start'); }
    assert.ok(!JSON.stringify(await g.call('app:state')).includes(KEY)); assert.deepEqual(g.errors, []); await g.close(); hub.close();
  }
};
