import { h, fill, icon, toast, page, call, run, confirmBox, clock, dayName, ymd } from './lib.js';
import { state, scope, on, nav } from './state.js';
import { contact } from './team.js';
import { converse, cancel, voiceState } from './voice.js';
import { callButtons } from './texts.js';
import { current } from './chat.js';

// ---- a voice call: its place on the screen, its length and its tokens ----
let talk = null;
const length = sec => sec < 60 ? `${sec} sec` : sec < 3600 ? `${Math.floor(sec / 60)} min ${sec % 60} sec` : `${Math.floor(sec / 3600)} h ${Math.floor(sec % 3600 / 60)} min`;
const many = n => Number(n || 0).toLocaleString('en-US'), spent = r => (r.in || 0) + (r.out || 0);
const time = () => { const s = Math.floor((Date.now() - talk.t) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const tick = () => { if (talk?.clock) talk.clock.textContent = time(); };
const counted = n => { if (talk && n) { talk.tokens = spent(n); if (talk.meter) talk.meter.textContent = `${many(talk.tokens)} tokens so far`; } };
async function hangUp() {
  const was = talk; talk = null; if (!was) return; clearInterval(was.timer);
  try { const { id } = await was.id; if (was.chatId) { await call('calls:chat', { id, chatId: was.chatId }); } await call('calls:end', { id }); } catch { /* the call itself is over either way */ }
}
on('chat', async e => { if (!talk || !e.chatId || e.chatId !== (talk.chatId || current.id)) return; talk.chatId = e.chatId; if (e.type !== 'done') return; try { const { id } = await talk.id; counted(await call('calls:chat', { id, chatId: e.chatId })); } catch { /* only the count is missing */ } });

let stream = null, overlay = null, selected = 'orchestrator', startingCall = false;
const visibleAgents = () => [...state.team.agents, ...(state.team.staff || [])]
  .filter(a => (a.dept === 'productivity' || a.leads || a.id === 'chronos') && a.runs !== 'scripts');

function stopCamera() {
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  overlay?.remove();
  overlay = null;
}

function drawOverlay() {
  if (!overlay) return;
  fill(overlay, stream && h('video', { autoplay: true, muted: true, playsinline: true, srcObject: stream }),
    talk ? [h('b', talk.name), talk.clock = h('span.muted.meter', time()), talk.meter = h('span.muted.small.meter', { title: 'What your AI provider counted for this call. It goes up after each answer.' }, `${many(talk.tokens)} tokens so far`), h('button.btn.sm.danger', { onclick: endCall }, 'End call')]
      : h('div.row', h('span.grow', 'Camera preview · stays on this PC'), h('button.btn.sm', { onclick: endCall }, 'Turn off')));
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
  startingCall = true; if (voiceState.talk) cancel(); hangUp();
  talk = { name: visibleAgents().find(a => a.id === selected)?.name || 'Voice call', t: Date.now(), tokens: 0, id: call('calls:begin', { agent: selected }), timer: setInterval(tick, 1000) }; talk.id.catch(() => {});
  if (!overlay) { overlay = h('div.call-float.incall', { role: 'region', 'aria-label': 'Call' }); document.body.append(overlay); }
  overlay.classList.add('incall'); drawOverlay();
  contact(selected);
  converse();
  startingCall = false;
}
on('voice-state', v => { if (v.talk || v.on || startingCall) return; hangUp(); if (overlay) stopCamera(); });

// One line per call. A press opens what was said.
const about = r => [r.kind === 'video' ? 'Video call' : 'Voice call', r.device && `from ${r.device}`, clock(r.t)].filter(Boolean).join(' · ');
const amount = r => [r.sec && length(r.sec), spent(r) && `${many(spent(r))} tokens`].filter(Boolean).join(' · ');
const drawCalls = (box, rows, clear) => { let last = ''; fill(box, h('div.row', h('h2.subhead.grow', 'Your calls'), rows.length > 0 && h('button.btn.sm', { onclick: clear }, 'Empty the list')), !rows.length && h('p.muted', 'No calls yet. Each call shows up here after it ends, with its length, its tokens and what was said.'),
  rows.map(r => { const d = dayName(ymd(new Date(r.t))), head = d !== last && h('p.muted.small.calls-day', last = d); return [head, h('button.item.call-row', { onclick: () => nav.go('call/' + r.id) }, icon(r.kind === 'video' ? 'eye' : 'mic', 18), h('div.grow', h('b', r.name), h('div.muted.small', about(r))), h('span.muted.small', amount(r)))]; })); };
function oneCall(root, id) {
  const box = h('div'), sc = scope(); root.append(box);
  const draw = r => fill(box, page(r.name, `${dayName(ymd(new Date(r.t)))} · ${about(r)}`,
    h('div.row', h('button.btn.sm', { onclick: () => nav.go('call') }, 'All calls'), r.chatId && !r.lostChat && h('button.btn.sm', { onclick: () => nav.go('chat/' + r.chatId) }, 'Open the chat'), h('button.btn.sm.danger', { onclick: run(async () => { if (!await confirmBox('Delete this call?', r.chatId ? 'It goes off the list. The chat with its words stays.' : 'Its words are deleted from this PC too.', 'Delete', true)) return; await call('calls:remove', { id }); nav.go('call'); }) }, 'Delete')),
    h('p', { class: 'call-sum' }, r.sec ? `${length(r.sec)}. ` : '', spent(r) ? `${many(spent(r))} tokens: ${many(r.in)} for what went to the AI and ${many(r.out)} for the answers.` : 'No tokens were counted for this call.'),
    h('h2.subhead', 'What was said'), r.lines.length ? h('div.texts-log', r.lines.map(m => h('div.item', h('div.grow', h('b', m.who === 'owner' ? 'You' : r.name), h('div', { style: { whiteSpace: 'pre-wrap' } }, m.text)), h('span.muted.small', clock(m.t))))) : h('p.muted', r.lostChat ? 'The chat of this call was deleted.' : 'No words were kept for this call.'), h('p.muted.small', 'Golem keeps only the words, never sound or pictures.')));
  const look = () => call('calls:get', { id }).then(draw).catch(e => { toast(e.message, { bad: true }); nav.go('call'); }); look(); sc.on('calls', rows => { if (rows.some(r => r.id === id)) look(); }); return () => sc.end();
}
function callView(root, id) {
  if (id) return oneCall(root, id);
  let live = false; const sc = scope(), out = h('div.cards'), list = h('div.calls'), showCalls = rows => drawCalls(list, rows, run(async () => { if (await confirmBox('Empty the list of calls?', 'The words of video calls are deleted from this PC too. Chats stay.', 'Empty the list', true)) await call('calls:clear'); })), selectAgent = h('select.input', { 'aria-label': 'Agent to call', onchange: e => { selected = e.target.value; } });
  const draw = () => {
    const agents = visibleAgents();
    if (!agents.some(a => a.id === selected)) selected = agents[0]?.id || '';
    fill(selectAgent, agents.map(a => h('option', { value: a.id, selected: a.id === selected }, a.name)));
    fill(out,
      h('section.card', h('div.row', h('span.node-ic', icon('mic', 20)), h('div.grow', h('b', 'Talk to an agent'),
        h('p.muted.small', 'Uses Golem’s spoken-conversation feature and the selected agent chat.'))),
        h('div.row', h('button.btn.primary', { disabled: !agents.length, onclick: startCall }, icon('speaker', 16), 'Start voice call'), selectAgent)),
      h('section.card', h('div.row', h('span.node-ic', icon('eye', 20)), h('div.grow', h('b', 'Video call with High John or Tutor bot'),
        h('p.muted.small', live ? 'They hear you, see what your camera sees, and answer out loud. The call opens in your web browser. Pick who to call.' : 'They hear you, see what your camera sees, and answer out loud. Set it up once in Systems, Texting and calls.'))),
        live ? callButtons('here') : h('div.row', h('button.btn', { onclick: () => nav.go('settings/texts') }, 'Set it up'))),
      h('section.card', h('div.row', h('span.node-ic', icon('eye', 20)), h('div.grow', h('b', 'Try your camera'),
        h('p.muted.small', 'This preview stays on this PC and is not sent to an agent.'))),
        h('div.row', h('button.btn', { onclick: async () => { try { await startCamera(); draw(); } catch (e) { toast(e.message || 'Golem could not open the camera.', { bad: true }); } } }, stream ? 'Camera is on' : 'Start camera preview'),
          stream && h('button.btn.sm', { onclick: () => { stopCamera(); draw(); } }, 'Turn off camera'))));
  };
  root.append(page('Call', 'A voice conversation with a lead or an agent, or a video call.', out, list)); call('calls:list').then(showCalls).catch(() => {}); sc.on('calls', showCalls);
  draw(); const look = st => { if (live !== !!st.calls) { live = !!st.calls; draw(); } }; call('texts:state').then(look).catch(() => {}); sc.on('texts', look);
  sc.on('team', draw);
  sc.add(() => { if (!startingCall && !voiceState.talk) stopCamera(); });
  return () => sc.end();
}

export function installCall(addView) { addView('call', callView); }
