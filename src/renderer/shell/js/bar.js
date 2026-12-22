// The small bar over other apps: what Golem is doing, Stop, Pause, answer, approve.
import { h, fill } from './lib.js';
const root = document.getElementById('bar'), act = (n, v) => () => window.bar.act(n, v); let typing = false, last = null;
const WORDS = { idle: 'Golem can see this display', planning: 'Making a plan', approve: 'The plan is ready in Golem', clarify: 'Golem has a question', working: 'Working', waiting: 'Needs your OK', checking: 'Checking that it worked', paused: 'Paused. You have control', question: 'Golem has a question' };
function draw() {
  const d = last; if (!d) return; const busy = ['working', 'waiting', 'checking', 'question', 'planning'].includes(d.state), ask = d.approval || d.asking;
  const kids = [h('div.line', h('span.dot', { class: ['idle', 'paused', 'approve', 'clarify'].includes(d.state) ? 'off' : '' }), h('div.text', { title: d.note }, d.approval ? d.approval.text : d.asking || d.note || WORDS[d.state] || ''),
    d.state === 'paused' && h('button.go', { onclick: act('resume') }, 'Resume'), ['working', 'checking', 'waiting'].includes(d.state) && !d.approval && h('button', { onclick: act('pause') }, 'Pause'), !typing && ['working', 'paused', 'question'].includes(d.state) && h('button', { onclick: open }, d.asking ? 'Answer' : 'Tell Golem'), !busy && d.state !== 'paused' && h('button', { onclick: act('show') }, 'Open Golem'), h('button.stop', { onclick: act(busy || d.state === 'paused' ? 'stop' : 'end') }, busy || d.state === 'paused' ? 'Stop' : 'End session'))];
  if (d.approval) kids.push(h('div.line', h('span.text.why', d.approval.why), h('button.go', { onclick: act('yes', d.approval.id) }, 'Allow once'), h('button', { onclick: act('no', d.approval.id) }, 'Don\'t allow')));
  const old = root.querySelector('input'); if (typing) kids.push(h('div.line', old || h('input', { placeholder: d.asking ? 'Your answer' : 'What should change?', 'aria-label': 'Message', maxLength: 2000, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) done(e.target.value); if (e.key === 'Escape') done(''); } }), h('button.go', { onclick: () => done(root.querySelector('input').value) }, 'Send')));
  root.classList.toggle('ask', !!ask); fill(root, ...kids); if (typing) root.querySelector('input').focus(); window.bar.act('size', Math.ceil(root.getBoundingClientRect().height));
}
function open() { typing = true; window.bar.act('type'); draw(); }
function done(text) { typing = false; window.bar.act('typed', text); draw(); }
window.bar.on(d => { if (d.state) { last = d; draw(); } });
