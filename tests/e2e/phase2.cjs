'use strict';
const assert = require('node:assert/strict'), path = require('node:path'), H = require('./harness.cjs');
const env = { GOLEM_HELPER: path.join(__dirname, '../fake-helper.cjs'), GOLEM_NODE: process.execPath }, J = o => ({ text: JSON.stringify(o) });
const ref = (b, name) => new RegExp(`(e\\d+_\\d+) \\w+ "${name}"`).exec(b.messages.at(-1).content)?.[1];
const barOf = async g => { for (let i = 0; i < 300; i++) { const w = g.app.windows().find(x => x.url().endsWith('/bar.html')); if (w) return w; await new Promise(r => setTimeout(r, 50)); } throw new Error('no bar'); };
module.exports = {
  async 'computer: consent, plan, bar approval, proof, stop key, lock'() {
    let n = 0; const steps = [() => J({ understood: 'Mail the coach', steps: ['Open mail', 'Send it'] }), () => J({ plan_step: 1, seen: 's', do: 'open_app', args: { name: 'Mail' } }), b => J({ plan_step: 2, seen: 's', do: 'click', args: { ref: ref(b, 'Send') } }), () => J({ do: 'done', args: { summary: 'Sent the mail', evidence: 'x' } }), () => J({ reached: true, evidence: 'Send shows sent' }), () => J({ understood: 'x', steps: ['wait'] }), () => ({ text: 'x '.repeat(500), delay: 20 })];
    const ai = await H.fakeAI(b => { const s = steps[n++]; return s ? s(b) : J({ do: 'give_up', args: { reason: 'end' } }); }), g = await H.launch({ env }), { page } = g; await H.ready(g, ai); await g.call('computer:config', { speed: 'fast' });
    await page.click('#sidebar >> text=Computer'); await page.click('text=Start session'); assert.equal((await g.call('computer:state')).session, null, 'nothing starts before the owner agrees'); await page.click('dialog >> text=Start session'); await page.waitForSelector('.pc-on'); const bar = await barOf(g); await bar.waitForSelector('text=Golem can see this display');
    await page.fill('.pc-box textarea', 'Mail the coach'); await page.keyboard.press('Enter'); await page.waitForSelector('.planedit'); assert.equal(await page.locator('.planedit input').count(), 2); await page.click('.plan .btn.primary');
    await bar.waitForSelector('text=Allow once', { timeout: 8000 }); assert.match(await bar.textContent('#bar'), /Click Send/); await bar.click('text=Allow once'); await page.waitForSelector('.result.good >> text=Send shows sent'); await assert.rejects(g.call('approvals:answer', { id: 'nope', yes: true }), /no longer waiting/);
    await page.fill('.pc-box textarea', 'Wait'); await page.keyboard.press('Enter'); await page.click('.plan .btn.primary'); await bar.click('.stop'); await page.waitForSelector('.pc-log >> text=You stopped it.'); assert.equal((await g.call('computer:state')).session.state, 'idle');
    await g.call('sentry:pin', { pin: '7391' }); await g.call('sentry:lock').catch(() => {}); await page.waitForSelector('#lock form'); await new Promise(r => setTimeout(r, 200)); assert.equal(g.app.windows().filter(w => /bar|overlay/.test(w.url())).length, 0, 'locking ends the session'); assert.deepEqual(g.errors, []); await g.close(); ai.close();
  },
  async 'chat hands a task over, speech goes to the chat, and speech stop works'() {
    let n = 0; const ai = await H.fakeAI(() => ++n === 1 ? { tools: [{ name: 'hand_to_computer', args: { goal: 'Tidy my desktop' } }] } : { text: 'Ready when you are.' }), g = await H.launch({ env }), { page } = g; await H.ready(g, ai); await g.call('prefs:set', { voiceEngine: 'windows', voiceMode: 'toggle' });
    await page.fill('.composer textarea', 'tidy my desktop'); await page.keyboard.press('Enter'); await page.click('.step >> text=Open'); await page.waitForSelector('.pc-start >> text=Tidy my desktop'); await page.keyboard.press('Control+n');
    await page.click('.composer .mic'); await page.waitForSelector('#voice.open'); await page.waitForSelector('.bubble >> text=plan my day'); assert.equal(await page.locator('#voice.open').count(), 0, 'the microphone closes after the turn');
    await page.waitForFunction(() => document.querySelector('.composer .mic') && !document.querySelector('.composer .send.busy')); await page.click('.composer .mic'); await page.waitForSelector('#voice.open'); await page.keyboard.press('Escape'); await page.waitForSelector('#voice', { state: 'detached' });
    await page.evaluate(() => window.GolemHost.shell.open('settings/voice')); await page.waitForSelector('text=turns your speech into text on this PC'); await page.evaluate(() => window.GolemHost.shell.open('settings/computer')); await page.waitForSelector('text=Apps Golem must not touch'); assert.deepEqual(g.errors, []); await g.close(); ai.close();
  }
};
