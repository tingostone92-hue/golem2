'use strict';
const assert = require('node:assert/strict'), H = require('./harness.cjs'), { fakeGitHub } = require('../fake-github.cjs');
module.exports = {
  async 'side menu: hide it and open it again, and no button sits where Windows drags the window'() {
    const g = await H.launch(), { page } = g; await H.ready(g); const width = () => page.evaluate(() => document.querySelector('#sidebar').getBoundingClientRect().width), ok = async where => assert.deepEqual(await H.undraggable(page), [], where), open = '.side-open button';
    await ok('at the start'); await page.click('[aria-label^="Hide menu"]'); await page.waitForSelector(open); assert.equal(await width(), 0); await ok('menu hidden');
    if (process.platform === 'win32') { assert.equal(await H.windowsSees(g, open), 1, 'Windows gives the click to the button'); assert.equal(await H.windowsSees(g, '.searchbar'), 1, 'and to the search bar'); assert.equal(await H.windowsSees(g, '#top > .grow >> nth=0'), 2, 'the empty part still drags the window'); }
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-hidden.png' });
    for (const view of ['command', 'computer', 'settings']) { await page.evaluate(v => window.GolemHost.shell.open(v), view); await page.waitForTimeout(150); await ok('menu hidden, ' + view); }
    await page.click(open); assert.ok(await width() > 200); assert.equal(await page.locator(open).count(), 0);
    await page.keyboard.press('Control+b'); await page.waitForSelector(open); await page.keyboard.press('Control+b'); assert.ok(await width() > 200);
    await page.click('[aria-label="Details"]'); await ok('details open'); await g.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(x => x.webContents.getURL() === 'golem://app/shell/index.html').setSize(800, 600)); await page.waitForFunction(() => innerWidth < 900); await ok('small window, details open');
    await page.click('[aria-label^="Hide menu"]'); await ok('small window, menu hidden'); await page.keyboard.press('Control+k'); await page.waitForSelector('dialog'); await ok('search open');
    assert.deepEqual(g.errors, []); await g.close();
  },
  async 'updates: add a key, download, see what is new, later, a blocked start is explained'() {
    const KEY = 'github_pat_' + 'k'.repeat(40), hub = await fakeGitHub({ version: '9.0.0', file: Buffer.alloc(400000, 'not a program'), key: KEY, notes: '## New\n- A shiny thing' }), g = await H.launch({ env: { GOLEM_TEST_UPDATES: hub.url } }), { page } = g; await H.ready(g);
    await page.evaluate(() => window.GolemHost.shell.open('settings/updates')); await page.click('text="Check now"'); await page.waitForSelector('text=repository is private'); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-key.png' });
    await page.fill('[aria-label="Update key"]', KEY); await page.click('.settings-body >> text="Save"'); await page.waitForSelector('text="Restart to update"'); await page.waitForSelector('.up-ready'); assert.equal(await page.locator('text="Make a new key"').count(), 1); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-ready.png' });
    await page.keyboard.press('Control+n'); await page.click('.up-ready'); await page.waitForSelector('dialog >> text=A shiny thing'); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-ask.png' }); await page.click('text="Later"'); assert.equal((await g.call('updates:state')).status, 'ready');
    if (process.platform !== 'win32') { await page.click('.up-ready'); await page.click('text="Restart now"'); await page.waitForSelector('text=Windows did not let the update start'); }
    assert.ok(!JSON.stringify(await g.call('app:state')).includes(KEY)); assert.deepEqual(g.errors, []); await g.close(); hub.close();
  }
};
