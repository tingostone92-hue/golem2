import { h, fill, icon, toast, page } from './lib.js';
import { state, scope, on } from './state.js';
import { contact } from './team.js';
import { converse, cancel, voiceState } from './voice.js';

let stream = null, overlay = null, selected = 'orchestrator', startingCall = false;
const visibleAgents = () => [...state.team.agents, ...(state.team.staff || [])]
  .filter(a => ['orchestrator', 'assignment-bot', 'calendar-bot', 'gradebot', 'rubric-chaser', 'progress-report-bot', 'chronos'].includes(a.id) && a.runs !== 'scripts');

function stopCamera() {
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  overlay?.remove();
  overlay = null;
}

function drawOverlay() {
  if (!overlay) return;
  fill(overlay, stream && h('video', { autoplay: true, muted: true, playsinline: true, srcObject: stream }),
    h('div.row', h('span.grow', stream ? 'Camera preview · stays on this PC' : 'Voice call'),
      h('button.btn.sm.danger', { onclick: endCall }, 'End call')));
}

async function startCamera() {
  if (stream) return;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is not available in this window.');
  stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  if (!overlay) {
    overlay = h('div.call-float');
    document.body.append(overlay);
  }
  drawOverlay();
}

function endCall() {
  cancel();
  stopCamera();
}
function startCall() {
  startingCall = true;
  if (!overlay) overlay = h('div.call-float');
  drawOverlay();
  contact(selected);
  converse();
  startingCall = false;
}
on('voice-state', v => { if (!v.talk && !v.on && overlay) stopCamera(); });

function callView(root) {
  const sc = scope(), out = h('div.cards'), selectAgent = h('select.input', { 'aria-label': 'Agent to call', onchange: e => { selected = e.target.value; } });
  const draw = () => {
    const agents = visibleAgents();
    if (!agents.some(a => a.id === selected)) selected = agents[0]?.id || '';
    fill(selectAgent, agents.map(a => h('option', { value: a.id, selected: a.id === selected }, a.name)));
    fill(out,
      h('section.card', h('div.row', h('span.node-ic', icon('mic', 20)), h('div.grow', h('b', 'Talk to an agent'),
        h('p.muted.small', 'Uses Golem’s spoken-conversation feature and the selected agent chat.'))),
        h('div.row', h('button.btn.primary', { disabled: !agents.length, onclick: startCall }, icon('speaker', 16), 'Start voice call'), selectAgent)),
      h('section.card', h('div.row', h('span.node-ic', icon('eye', 20)), h('div.grow', h('b', 'Camera access'),
        h('p.muted.small', 'The camera preview stays on this PC and is not sent to an agent. The future tutor can use this camera surface after its vision connection is built.'))),
        h('div.row', h('button.btn', { onclick: async () => { try { await startCamera(); draw(); } catch (e) { toast(e.message || 'Golem could not open the camera.', { bad: true }); } } }, stream ? 'Camera is on' : 'Start camera preview'),
          stream && h('button.btn.sm', { onclick: () => { stopCamera(); draw(); } }, 'Turn off camera'))));
  };
  root.append(page('Call', 'A voice conversation with Apollo or another productivity agent.', out));
  draw();
  sc.on('team', draw);
  sc.add(() => { if (!startingCall && !voiceState.talk) stopCamera(); });
  return () => sc.end();
}

export function installCall(addView) { addView('call', callView); }
