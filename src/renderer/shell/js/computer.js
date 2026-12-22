// The Computer tab: start a session, watch what Golem sees, agree on a plan, follow and steer it.
import { h, fill, icon, iconBtn, call, run, toast, row, select, badge, dialog, clock } from './lib.js';
import { state, on, emit, nav, scope } from './state.js';
import { addSection } from './settings.js';
import { approvalCard } from './chat.js';
import { micButton } from './voice.js';
let data = null; on('computer', d => { data = { ...d, suggested: d.suggested || data?.suggested || '' }; emit('computer-view'); });
const WORDS = { idle: ['Ready for a task', ''], planning: ['Making a plan', 'gold'], clarify: ['Has a question', 'warn'], approve: ['Check the plan', 'gold'], working: ['Working', 'gold'], checking: ['Checking the result', 'gold'], waiting: ['Needs your OK', 'warn'], question: ['Has a question', 'warn'], paused: ['Paused, you have control', 'warn'], ended: ['Not running', ''] };
const live = () => data?.session && data.session.state !== 'ended';

const begin = run(async () => {
  const go = await dialog({ title: 'Let Golem see and use this PC?', body: [h('ul.plainlist', h('li', 'Golem looks at the display you picked and can move the mouse and type there.'), h('li', state.ai.provider === 'ollama' ? 'Pictures of that display go to the AI model on this PC.' : `Pictures of that display are sent to ${state.ai.providers?.find(p => p.id === state.ai.provider)?.label || 'your AI provider'} while it works. Close anything private first.`), h('li', 'Golem saves no pictures. Password managers, command lines and security settings are blacked out and off limits.'), h('li', 'You see a gold border and a bar with Stop the whole time. Moving the mouse or typing takes control back at once.'), h('li', `Emergency stop: ${state.prefs.stopKey.replace('Control', 'Ctrl')}`))], actions: [{ label: 'Cancel', value: false }, { label: 'Start session', value: true, primary: true }] });
  if (go) data = { ...await call('computer:start', { screen: data.config.screen || undefined }), suggested: data.suggested }; emit('computer-view');
});
const displayPick = list => select(data.config.screen, [['', 'Main display'], ...list.map((s, i) => [s.id, `Display ${i + 1} (${s.w} × ${s.h})${s.primary ? ', main' : ''}`])], run(async v => { data.config = await call('computer:config', { screen: v }); }), 'Display');
export function computerView(root) {
  const sc = scope(), left = h('div.pc-scroll'), right = h('div.pc-side'), shot = h('img', { alt: 'What Golem sees' }); let seen = -1, steps = null, planOf = '', suggestion = '', screens = [];
  const input = h('textarea.input', { rows: 1, 'aria-label': 'Tell Golem what to do', onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); tell(); } } });
  const tell = run(async () => { const text = input.value.trim(); if (!text) return; const s = data.session; input.value = ''; try { if (s.state === 'clarify') await call('computer:plan-answer', { text }); else await call('computer:tell', { text }); } catch (e) { input.value = text; throw e; } });
  const box = h('div.pc-box', input, micButton(), h('button.send', { title: 'Send', 'aria-label': 'Send', onclick: tell }, icon('send', 18))), logEl = h('div.pc-log', { role: 'log' });
  root.append(h('div.pc', h('div.pc-main', left, box), right));
  const plan = s => {
    if (!s.plan) return null; if (planOf !== s.goal + s.plan.steps.length + s.state) { planOf = s.goal + s.plan.steps.length + s.state; steps = [...s.plan.steps]; }
    if (s.state === 'approve') {
      const list = h('div.planedit'), draw = () => fill(list, ...steps.map((t, i) => h('div.row', h('span.num', i + 1), h('input.input', { value: t, maxLength: 300, 'aria-label': 'Step ' + (i + 1), oninput: e => { steps[i] = e.target.value; } }), iconBtn('close', 'Remove step', () => { steps.splice(i, 1); draw(); }))), h('button.link', { onclick: () => { steps.push(''); draw(); list.querySelectorAll('input')[steps.length - 1].focus(); } }, 'Add a step')); draw();
      return h('section.card.plan', h('h3', 'The plan'), h('p.muted', s.plan.understood), list, h('p.muted.small', 'Golem still asks before anything that sends, submits, buys, deletes or changes an account.'), h('div.row', h('button.btn.primary', { onclick: run(async () => { const ok = steps.map(x => x.trim()).filter(Boolean); if (!ok.length) { toast('The plan needs at least one step.', { bad: true }); return; } await call('computer:go', { steps: ok }); }) }, icon('play', 15), 'Go'), h('button.btn', { onclick: run(() => call('computer:replan')) }, 'Change the task')));
    }
    return h('section.card.plan', h('h3', 'Plan'), h('ol', s.plan.steps.map((t, i) => h('li', { class: i + 1 < s.at ? 'done' : i + 1 === s.at && !['idle', 'ended'].includes(s.state) ? 'now' : '' }, i + 1 < s.at ? icon('check', 15) : h('span.num', i + 1), h('span', t)))));
  };
  const draw = () => {
    if (!data) return; const s = data.session, running = live();
    box.hidden = !running; left.classList.toggle('tight', !!s && (s.state === 'approve' || state.approvals.some(a => a.ref?.computer === s.id)));
    if (!running) {

      fill(left, h('div.pc-start', h('div.pc-mark', icon('computer', 40)), h('h1', 'Let Golem use this computer'), h('p.muted', 'Tell it what you want done in any app. It shows you a plan first, points at what it is about to click, and you can stop it or take over at any moment.'), !data.available ? h('div.note', h('p', 'This part needs Golem running on Windows.')) : !state.ai.ready ? h('button.btn.primary', { onclick: () => nav.go('settings/ai') }, 'Choose an AI provider first') : h('button.btn.primary.big', { onclick: begin }, icon('play', 16), 'Start session'), screens.length > 1 && h('label.field', 'Which display may Golem see?', displayPick(screens)), h('button.link', { onclick: () => nav.go('settings/computer') }, 'Speed and limits'),
        data.suggested && h('div.card', h('b', 'Waiting to start'), h('p', data.suggested))));
      fill(right, h('h3', s ? 'Last session' : 'Activity'), s ? logEl : h('p.muted.small', 'What Golem does shows up here, step by step.')); if (s) log(s); return;
    }
    if (seen !== s.shot) { seen = s.shot; call('computer:picture').then(p => { if (p) shot.src = p; }).catch(() => {}); }
    if (data.suggested && s.state === 'idle' && suggestion !== data.suggested) { suggestion = data.suggested; input.value = data.suggested; data.suggested = ''; }
    const [word, tone] = WORDS[s.state] || WORDS.idle, busy = !['idle', 'approve', 'clarify'].includes(s.state), ap = state.approvals.find(a => a.ref?.computer === s.id);
    input.placeholder = s.state === 'clarify' || s.state === 'question' ? 'Your answer' : busy ? 'Change something or add detail' : 'What should Golem do?';
    const keep = document.activeElement === input, sel = [input.selectionStart, input.selectionEnd];
    const editing = left.contains(document.activeElement) && document.activeElement.closest('.planedit') && s.state === 'approve'; if (!editing) fill(left, h('div.pc-head', badge(word, tone), h('span.muted.small.grow', s.screen.id + (s.front ? ' · ' + (s.front.title || s.front.app) : '')), s.state === 'paused' ? h('button.btn.sm.primary', { onclick: run(() => call('computer:resume')) }, 'Resume') : ['working', 'checking', 'waiting'].includes(s.state) && h('button.btn.sm', { onclick: run(() => call('computer:pause')) }, 'Pause'), busy && h('button.btn.sm.danger', { onclick: run(() => call('computer:stop')) }, 'Stop'), h('button.btn.sm', { onclick: run(() => call('computer:end')) }, 'End session')),
      h('div.pc-shot', shot, h('span.muted.small', icon('eye', 14), 'What Golem sees. Not saved.')), (s.question || s.asking) && h('div.card.askbox', icon('orb', 18), h('span', s.question || s.asking)), ap && approvalCard(ap), s.result && s.state === 'idle' && h('div.card.result', { class: s.result.ok ? 'good' : 'badly' }, icon(s.result.ok ? 'check' : 'warning', 18), h('div', h('b', s.result.ok ? 'Done and checked' : 'Not finished'), h('p', s.result.text), s.result.evidence && h('p.muted.small', 'What Golem saw: ' + s.result.evidence))), s.state === 'planning' && h('div.row', h('span.spin'), 'Making a plan'), s.state !== 'idle' && plan(s));
    if (keep) { input.focus(); input.setSelectionRange(...sel); } fill(right, h('h3', 'Activity'), logEl); log(s);
  };
  const log = s => { const stick = logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 60; fill(logEl, ...s.log.map(l => h('div.log', h('span.dot', { class: { done: 'ok', failed: 'bad', blocked: 'bad', waiting: 'warn', running: 'warn' }[l.status] || '' }), h('div', h('div', l.text), l.detail && h('div.muted.small', l.detail), h('div.muted.small', clock(l.t, { second: '2-digit' })))))); if (stick) logEl.scrollTop = logEl.scrollHeight; };
  call('computer:screens').then(l => { screens = l; if (!live()) draw(); }).catch(() => {}); sc.on('computer-view', draw); sc.on('approvals', draw); sc.on('ai', draw); call('computer:state').then(d => { data = d; draw(); }).catch(e => toast(e.message, { bad: true })); return () => sc.end();
}
export function installComputer(addView) {
  addView('computer', { label: 'Computer', icon: 'computer', view: computerView, after: 'research' });
  // Visible everywhere in the window while a session is on
  const sign = () => { const at = document.querySelector('#top .extra'); if (!at) return; at.querySelector('.pc-on')?.remove(); if (live()) at.append(h('button.badge.gold.pc-on', { onclick: () => nav.go('computer') }, icon('eye', 14), 'Golem can see this computer')); }; on('top-ready', sign); on('computer-view', sign);
  addSection('computer', 'Computer control', 'computer', root => Promise.all([call('computer:state'), call('computer:screens')]).then(([d, screens]) => {
    data = d; const c = d.config, set = run(async p => { data.config = await call('computer:config', p); }), apps = h('input.input', { value: c.blocked.join(', '), placeholder: 'For example: Discord, Steam', onchange: e => set({ blocked: e.target.value.split(',').map(x => x.trim().replace(/\.exe$/i, '')).filter(Boolean) }) });
    root.append(h('section.group', h('h2', 'How Golem works on this PC'), row('Speed', 'Slow gives you more time to see each step coming', select(c.speed, [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']], v => set({ speed: v }), 'Speed')), row('How often it asks', 'Sending, buying, deleting and submitting always ask', select(c.asks, [['plan', 'Once, for the whole plan'], ['step', 'Before every step']], v => set({ asks: v }), 'Asking')), row('Display', 'Golem only looks at one display at a time', displayPick(screens)), row('Most steps in one task', '', select(String(c.maxSteps), [['20', '20'], ['40', '40'], ['80', '80']], v => set({ maxSteps: +v }), 'Steps')), row('Longest task', '', select(String(c.maxMinutes), [['5', '5 minutes'], ['15', '15 minutes'], ['30', '30 minutes']], v => set({ maxMinutes: +v }), 'Time')), row('Apps Golem must not touch', 'Added to the built-in list: command lines, system tools, security settings and password managers', apps)));
  }).catch(e => toast(e.message, { bad: true })), 'permissions');
}
