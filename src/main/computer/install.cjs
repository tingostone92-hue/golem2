'use strict';
const { s } = require('../core/schema.cjs');
const { Helper, command } = require('./helper.cjs'), { ComputerSession } = require('./session.cjs'), { Voice } = require('../voice/voice.cjs');
const none = s.none();
function install({ core, on, ui, app, getWindow }) {
  const helper = new Helper(command({ packaged: !!app?.isPackaged, resources: process.resourcesPath })), { permissions, audit, store, prefs, ai, actions } = core;
  const pc = core.computer = new ComputerSession({ helper, ai, actions, permissions, audit, store, prefs, notify: text => core.showNotice?.({ title: 'Golem', body: text, open: 'computer' }) });
  if (app) { const { Overlay } = require('./overlay.cjs'); pc.overlay = new Overlay({ electron: require('electron'), session: pc, permissions, getWindow, answer: (a, yes) => core.answerApproval(a, yes), locked: () => core.sentry.locked }); }
  let last = 0, timer = null; pc.listeners.add(() => { const wait = Math.max(0, 80 - (Date.now() - last)); if (!timer) timer = setTimeout(() => { timer = null; last = Date.now(); ui.send('computer', pc.view()); }, wait); });
  actions.add({ id: 'hand_to_computer', title: 'Prepare a computer task', about: 'When the owner asks you to do something in an app or website on their own PC, write the goal here. It opens the Computer tab with the goal filled in. The owner then starts the session. This does not control anything by itself.', scope: 'computer', level: 0, use: ['chat'], input: s.obj({ goal: s.str({ min: 3, max: 1500 }) }), summary: a => a.goal, run: ({ goal }) => { pc.suggested = goal; ui.send('computer', pc.view()); return { note: 'Ready in the Computer tab. Press Start there.', open: 'computer' }; } });
  on('computer:state', none, () => ({ ...pc.view(), suggested: pc.suggested || '' }));
  on('computer:start', s.obj({ screen: s.str({ max: 60, optional: true }) }), v => { pc.suggested = ''; return pc.start(v); });
  on('computer:tell', s.obj({ text: s.str({ min: 1, max: 2000 }) }), ({ text }) => { pc.tell(text).catch(e => ui.send('toast', e.message)); if (!ai.ready()) throw new Error('Choose an AI provider in Settings first.'); });
  on('computer:plan-answer', s.obj({ text: s.str({ min: 1, max: 1000 }) }), ({ text }) => { pc.answerPlan(text).catch(e => ui.send('toast', e.message)); });
  on('computer:go', s.obj({ steps: s.arr(s.str({ min: 1, max: 300 }), { max: 14 }) }), ({ steps }) => { pc.go(steps); });
  on('computer:replan', none, () => { if (pc.s?.state === 'approve') { pc.set('idle'); } });
  on('computer:pause', none, () => pc.pause('You paused it.')); on('computer:resume', none, () => pc.resume()); on('computer:stop', none, () => pc.stopTask()); on('computer:end', none, () => pc.end());
  on('computer:screens', none, async () => { if (!helper.available) return []; await helper.start(); const list = await helper.call('screens'); if (!voice.mode && !voice.busy()) helper.stop(); return list; }); // sizes only, no picture
  on('computer:picture', none, () => pc.picture());
  on('computer:config', s.obj({ speed: s.str({ enum: ['slow', 'normal', 'fast'], optional: true }), asks: s.str({ enum: ['plan', 'step'], optional: true }), screen: s.str({ max: 60, optional: true }), maxSteps: s.num({ int: true, min: 5, max: 120, optional: true }), maxMinutes: s.num({ int: true, min: 1, max: 60, optional: true }), blocked: s.arr(s.str({ min: 1, max: 80 }), { max: 100, optional: true }) }), patch => { audit.add({ actor: 'owner', action: 'Computer settings changed', detail: Object.keys(patch).join(', ') }); return pc.setConfig(patch); });

  const voice = core.voice = new Voice({ helper, ai, prefs, send: ui.send, busy: () => !!pc.s && pc.s.state !== 'ended' }); Object.defineProperty(pc, 'listening', { get: () => !!voice.mode });
  pc.onStop = () => { voice.stop(); };
  on('voice:info', none, () => voice.info()); on('voice:start', s.obj({ mode: s.str({ enum: ['talk', 'wake'] }) }), ({ mode }) => voice.start(mode)); on('voice:stop', none, () => voice.stop());
  const wav = { optional: false, check(v, p) { if (!(v instanceof ArrayBuffer) || v.byteLength > 6_000_000) throw new Error(p + ' is not a short recording'); const b = Buffer.from(v); if (b.toString('latin1', 0, 4) !== 'RIFF') throw new Error(p + ' is not a recording'); return b; }, json: () => ({}) };
  on('voice:transcribe', s.obj({ sound: wav }), ({ sound }) => voice.transcribe(sound));
  core.shortcuts.push((bind, p) => { bind(p.stopKey, () => { if (pc.s && pc.s.state !== 'ended') { pc.stopTask('You pressed the stop keys.'); } voice.stop(); ui.send('voice', { kind: 'off', text: '' }); }); bind(p.pushToTalk, () => ui.send('talk')); });

}
module.exports = { install };
