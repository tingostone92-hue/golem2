'use strict';
const assert = require('node:assert/strict'), H = require('./harness.cjs'), { fakePlugins } = require('../fake-plugins.cjs');
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
module.exports = {
  async 'search bar: settings, tools, plugins, Windows settings and chats'() {
    const P = await fakePlugins(), ai = await H.fakeAI(() => ({ text: 'Purple elephants it is.' })), g = await H.launch({ env: { GOLEM_TEST_PLUGINS: P.url } }), { page } = g; await H.ready(g, ai); await g.call('plugins:connect', { id: 'notion' }); await g.app.evaluate(({ shell }) => { global.opened = []; shell.openExternal = async u => { global.opened.push(u); }; });
    const top = page.locator('dialog.palette .hit').first(), search = async (q, want) => { await page.click('.searchbar'); await page.fill('dialog.palette input', q); await page.waitForFunction(w => document.querySelector('dialog.palette .hit')?.textContent.includes(w), want); };
    await shot(page, 'bar'); await search('dark mode', 'Theme'); await shot(page, 'theme'); await page.keyboard.press('Enter'); await page.waitForSelector('.setrow.found >> text=Theme'); await shot(page, 'found'); assert.equal(await page.locator('dialog').count(), 0);
    await search('send email', 'Send an email'); await shot(page, 'tool'); await top.click(); await page.waitForSelector('dialog >> text=Always asks first'); await page.click('dialog >> text=Use it in a chat'); await page.waitForFunction(() => document.querySelector('.composer textarea')?.value === 'Send an email: '); await search('add a task', 'Add a task'); await page.keyboard.press('Escape');
    await search('notion create', 'Create page'); await page.keyboard.press('Enter'); await page.waitForSelector('h1 >> text=Notion'); await search('canva', 'Connect Canva'); await page.keyboard.press('Enter'); await page.waitForSelector('[aria-label="Connect Canva"]'); assert.equal(await page.locator('.plugcard').count(), 1);
    await search('wifi', 'Wi-Fi'); await page.keyboard.press('Enter'); await page.waitForSelector('#toasts >> text=Opening Windows'); assert.deepEqual(await g.app.evaluate(() => global.opened), ['ms-settings:network-wifi']); await assert.rejects(g.call('windows:open', { id: 'network-wifi & calc' }));
    await g.call('chats:send', { text: 'What colour are elephants' }); await page.waitForTimeout(600); await page.click('.searchbar'); await page.fill('dialog.palette input', 'purple'); await page.waitForSelector('dialog.palette .hit >> text=Purple elephants'); await page.fill('dialog.palette input', 'qqzz'); await page.waitForFunction(() => document.querySelectorAll('dialog.palette .hit').length === 1); await page.waitForSelector('dialog.palette >> text=Ask Golem: qqzz'); await page.keyboard.press('Escape');
    await page.evaluate(() => window.GolemHost.shell.open('settings')); await g.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('/shell/index.html')).setSize(1000, 700)); await page.fill('[aria-label="Search settings"]', 'mic'); await page.waitForSelector('.settings .hit >> text=Microphone button'); await page.waitForSelector('.settings .hit >> text=Microphone access'); await shot(page, 'insettings'); await page.fill('[aria-label="Search settings"]', ''); await page.waitForSelector('.setlabel >> text=Quiet hours');
    await page.click('#sidebar >> text=Search'); await page.fill('[aria-label="Search everything"]', 'backup'); await page.waitForSelector('.hit >> text=Automatic backups'); await shot(page, 'page'); assert.deepEqual(g.errors, []); await g.close(); ai.close(); P.close();
  },
  async 'search bar: the list matches the settings pages'() {
    const g = await H.launch(), { page } = g; await H.ready(g); const list = await page.evaluate(async () => (await import('/shell/js/settings-list.js')).SETTINGS), wrong = []; await page.evaluate(() => window.GolemHost.shell.open('settings')); await page.waitForSelector('.settings-nav button');
    const sections = [...new Set(list.map(x => x[0]))]; assert.equal(await page.locator('.settings-nav button').count(), sections.length);
    for (const id of sections) {
      await page.evaluate(x => window.GolemHost.shell.open('settings/' + x), id); const mine = list.filter(x => x[0] === id), sure = mine.filter(x => !x[3]).map(x => x[1]); await page.waitForFunction(w => { const t = [...document.querySelectorAll('.settings-body .setlabel, .settings-body h2')].map(e => e.textContent); return w.every(x => t.includes(x)); }, sure, { timeout: 5000 }).catch(() => wrong.push(id + ': not on the page: one of ' + sure.join(', ')));
      for (const t of await page.locator('.settings-body .setlabel').allTextContents()) if (!mine.some(x => x[1] === t) && !/^Golem \d/.test(t)) wrong.push(`${id}: "${t}" cannot be found by the search bar`);
    }
    assert.deepEqual(wrong, []); await g.close();
  }
};
