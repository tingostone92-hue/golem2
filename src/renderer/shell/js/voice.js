// Talking to Golem. The microphone opens only when you ask for it, and the red dot shows whenever it is open.
import { h, fill, icon, call, run, toast, row, toggle, select } from './lib.js';
import { state, on, emit, nav } from './state.js';
import { addSection, setPref, shortcut } from './settings.js';
import * as chat from './chat.js';
const v = { on: false, phase: '', talk: false, engine: '', text: '', level: 0, wake: false }; let mic = null, quiet = 0, ending = false;
export const voiceState = v;
const show = () => { drawPill(); emit('voice-state', v); };

// ---- speaking ----
const plain = t => t.replace(/```[\s\S]*?```/g, ' (code left out) ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, 'a link').replace(/[*_#`>|]/g, '').replace(/\n+/g, '. ').slice(0, 4000);
export const voices = () => speechSynthesis.getVoices().filter(x => x.localService !== false).sort((a, b) => rank(a) - rank(b));
const rank = x => (x.lang === 'en-GB' ? 0 : x.lang.startsWith('en') ? 2 : 9) + (/natural/i.test(x.name) ? 0 : 1);
export function hush() { speechSynthesis.cancel(); if (v.phase === 'speaking') { v.phase = ''; show(); } }
export function speak(text, then) {
  hush(); const p = state.prefs, all = voices(), voice = all.find(x => x.voiceURI === p.voice) || all[0], parts = plain(text).match(/[^.!?]+[.!?]*\s*/g) || []; if (!parts.length || !all.length) { if (!all.length) toast('Windows has no voice installed to read with.', { bad: true }); then?.(); return; }
  v.phase = 'speaking'; show(); const mine = speak.turn = (speak.turn || 0) + 1; let left = parts.length;
  for (const t of parts) { const u = new SpeechSynthesisUtterance(t); u.voice = voice; u.lang = voice.lang; u.rate = p.voiceRate || 1; u.onend = u.onerror = () => { if (mine !== speak.turn || --left > 0 || v.phase !== 'speaking') return; v.phase = ''; show(); then?.(); }; speechSynthesis.speak(u); }
}

// ---- listening ----
function wav(chunks) { const n = chunks.reduce((a, c) => a + c.length, 0), b = new ArrayBuffer(44 + n * 2), d = new DataView(b), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 16000, true); d.setUint32(28, 32000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 2, true); let o = 44; for (const c of chunks) for (const x of c) { d.setInt16(o, Math.max(-1, Math.min(1, x)) * 32767, true); o += 2; } return b; }
async function openMic(onframe) {
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { throw new Error('Golem cannot reach a microphone. Check Windows Settings, Privacy, Microphone.'); }
  const ctx = new AudioContext(); await ctx.audioWorklet.addModule('js/recorder.js'); const node = new AudioWorkletNode(ctx, 'golem-recorder'); node.port.onmessage = e => onframe(e.data); ctx.createMediaStreamSource(stream).connect(node);
  return { close() { node.port.onmessage = null; stream.getTracks().forEach(t => t.stop()); ctx.close(); } };
}
const closeMic = () => { mic?.close(); mic = null; };
// hands: stop by itself when you go quiet
export async function listen({ hands = false } = {}) {
  if (v.on) return; hush(); const info = await call('voice:info'); if (!info.engine) { toast(info.why, { bad: true, action: 'Voice settings', onaction: () => nav.go('settings/voice') }); v.talk = false; show(); return; }
  Object.assign(v, { on: true, phase: 'listening', engine: info.engine, provider: info.provider, text: '', level: 0, hands }); ending = false; show();
  try {
    if (info.engine === 'windows') { await wakeOff(); await call('voice:start', { mode: 'talk' }); if (!v.on) await call('voice:stop'); return; }
    const chunks = []; let heard = 0, silent = 0, floor = 0.01, total = 0;
    mic = await openMic(({ out, level }) => { chunks.push(out); total += out.length; v.level = Math.min(1, level * 8); floor = Math.min(floor * 1.02, Math.max(level, 0.002)); const loud = level > Math.max(0.012, floor * 3); if (loud) { heard++; silent = 0; } else silent++; if (!heard && chunks.length > 12 && hands) total -= chunks.shift().length; pillLevel(); if (total > 16000 * 90 || (hands && heard > 3 && silent > 20) || (hands && !heard && silent > 200)) finish(); });
    v.chunks = chunks; v.heard = () => heard; if (!v.on) closeMic();
  } catch (e) { closeMic(); Object.assign(v, { on: false, phase: '', talk: false }); show(); toast(e.message, { bad: true }); }
}
// Turn over: work out the words and use them.
export async function finish() {
  if (!v.on || ending) return; ending = true; clearTimeout(quiet); let text = v.text;
  try {
    if (v.engine === 'windows') { await new Promise(r => setTimeout(r, 350)); text = v.text; await call('voice:stop'); }
    else { closeMic(); if (v.chunks?.length > 5 && v.heard() > 2) { v.phase = 'thinking'; show(); text = await call('voice:transcribe', { sound: wav(v.chunks) }); } }
  } catch (e) { toast(e.message, { bad: true }); } finally { v.chunks = null; v.on = false; v.phase = ''; show(); }
  text = text.trim(); if (text) use(text); else if (v.talk) { v.talk = false; show(); toast('I did not hear anything, so the microphone is off.'); } wakeOn();
}
export async function cancel() { const was = v.on; v.on = false; v.talk = false; v.phase = ''; v.chunks = null; clearTimeout(quiet); closeMic(); hush(); show(); if (was && v.engine === 'windows') await call('voice:stop').catch(() => {}); wakeOn(); }
function use(text) {
  if (/^(stop|cancel|never mind)[.! ]*$/i.test(text)) { cancel(); if (nav.current().startsWith('computer')) run(() => call('computer:stop'))(); return; }
  if (nav.current() === 'computer') { run(() => call('computer:tell', { text }))(); return; }
  if (!nav.current().startsWith('chat')) nav.go('chat'); if (v.talk || state.prefs.voiceSend) chat.send(text); else chat.focusBox(text);
}
on('voice', d => {
  if (!d) { talkKey(); return; } if (d.kind === 'off') { cancel(); return; } if (d.kind === 'wake') { if (!v.on) { v.wake = false; call('voice:stop').finally(() => listen({ hands: true })); } return; }
  if (!v.on || v.engine !== 'windows') return; if (d.kind === 'level') { v.level = +d.text / 100; pillLevel(); return; }
  if (d.kind === 'partial') { v.partial = d.text; clearTimeout(quiet); } if (d.kind === 'heard') { v.text += (v.text ? ' ' : '') + d.text; v.partial = ''; clearTimeout(quiet); if (v.hands) quiet = setTimeout(finish, 1100); } drawPill();
});
// The global shortcut can only report a press, so it starts and then stops when you go quiet or press again.
const talkKey = () => v.phase === 'speaking' ? (hush(), listen({ hands: true })) : v.on ? finish() : listen({ hands: true }); on('talk', talkKey);
on('speak', text => speak(text));
// Conversation: listen, answer, read aloud, listen again.
export function converse() { if (v.talk) { cancel(); return; } v.talk = true; show(); listen({ hands: true }); }
on('chat', e => { if (v.talk && e.type === 'done' && e.chatId === chat.current.id) { const go = () => { if (v.talk) listen({ hands: true }); }; if (e.message.text) { if (!state.prefs.speakReplies) speak(e.message.text, go); else setTimeout(() => speak(e.message.text, go), 0); barge(); } else go(); } });
// Speaking over Golem stops it. Needs the echo removal of the browser microphone, so only with the AI engine.
async function barge() { if (v.engine !== 'ai') return; let loud = 0; try { const m = await openMic(({ level }) => { if (!v.talk || v.phase !== 'speaking') { m.close(); return; } loud = level > 0.05 ? loud + 1 : 0; if (loud > 4) { m.close(); hush(); listen({ hands: true }); } }); } catch { /* the button still works */ } }
// Things that need a yes are read out, but only a click can allow them.
let told = ''; on('approvals', list => { const a = list[0]; if (a && a.id !== told && (v.talk || state.prefs.speakReplies)) { told = a.id; speak(`I need your OK. ${a.summary}. Press Allow if that is right.`); } });
async function wakeOn() { if (!state.prefs.wakeWord || v.wake || v.on || v.talk) return; try { await call('voice:start', { mode: 'wake' }); v.wake = true; } catch (e) { toast(e.message, { bad: true }); setPref({ wakeWord: false }); } show(); }
async function wakeOff() { if (!v.wake) return; v.wake = false; await call('voice:stop'); show(); }

// ---- what you see ----
let pill = null;
const pillLevel = () => { if (pill) pill.style.setProperty('--level', v.level); };
function drawPill() {
  const word = { listening: v.text || v.partial ? `${v.text} ${v.partial || ''}`.trim() : 'Listening', thinking: 'Working out what you said', speaking: 'Speaking' }[v.phase] || (v.talk ? 'Waiting for Golem' : v.wake ? 'Microphone on: say "Hey Golem"' : '');
  if (!word) { pill?.remove(); pill = null; return; } if (!pill) { pill = h('div'); pill.id = 'voice'; document.body.append(pill); }
  pill.className = v.on || v.wake ? 'open' : ''; fill(pill, h('span.meter', h('i'), h('i'), h('i')), h('span.words', word), v.on && v.engine === 'ai' && h('span.muted.small', 'sent to ' + v.provider), v.phase === 'listening' && h('button.btn.sm.primary', { onclick: finish }, 'Done'), h('button.btn.sm', { onclick: () => { if (v.wake && !v.on && !v.talk && !v.phase) { wakeOff(); setPref({ wakeWord: false }); } else cancel(); } }, v.wake && !v.on && !v.phase ? 'Turn off' : 'Stop'));
}
export function micButton() {
  let held = 0; const b = h('button.icon.mic', { title: 'Talk to Golem', 'aria-label': 'Talk to Golem' }, icon('mic'));
  b.addEventListener('pointerdown', e => { if (e.button) return; if (state.prefs.voiceMode === 'hold') { held = Date.now(); b.setPointerCapture(e.pointerId); listen(); } });
  b.addEventListener('pointerup', () => { if (state.prefs.voiceMode === 'hold' && held) { const short = Date.now() - held < 350; held = 0; if (short) { cancel(); toast('Hold the button while you talk, then let go.'); } else finish(); } });
  b.addEventListener('click', e => { if (state.prefs.voiceMode !== 'hold' || e.detail === 0) { if (v.on) finish(); else listen({ hands: true }); } });
  return b;
}
export const talkButton = () => h('button.icon.talk', { title: 'Conversation: talk back and forth', 'aria-label': 'Start or stop a spoken conversation', onclick: converse }, icon('speaker'));
export function installVoice() {
  on('composer', box => fill(box.voice, talkButton(), micButton()));
  on('voice-state', () => { for (const b of document.querySelectorAll('.mic')) b.classList.toggle('on', v.on); for (const b of document.querySelectorAll('.talk')) b.classList.toggle('on', v.talk); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && (v.on || v.phase === 'speaking')) cancel(); });
  addSection('voice', 'Voice', 'mic', root => {
    const p = state.prefs, about = h('p.muted.small'), all = voices(); call('voice:info').then(i => { about.textContent = i.engine === 'ai' ? `Right now your recordings go to ${i.provider} to be turned into text. They are not saved by Golem.` : i.engine === 'windows' ? 'Right now Windows turns your speech into text on this PC. Nothing is sent anywhere.' : i.why; });
    root.append(h('section.group', h('h2', 'Talking'), about, row('What turns speech into text', 'Windows stays on this PC but makes more mistakes. An AI provider is more accurate.', select(p.voiceEngine, [['auto', 'Best available'], ['windows', 'Windows, on this PC'], ['ai', 'My AI provider']], x => setPref({ voiceEngine: x }).then(() => nav.go('settings/voice')), 'Speech to text')), row('Microphone button', '', select(p.voiceMode, [['hold', 'Hold to talk'], ['toggle', 'Press once, stops when you go quiet']], x => setPref({ voiceMode: x }), 'Microphone button')), row('Talk shortcut', 'Works from any app. Press, speak, and stop when you are done.', shortcut('pushToTalk')), row('Send what I say straight away', 'Off puts the words in the message box so you can check them', toggle(p.voiceSend, x => setPref({ voiceSend: x }), 'Send straight away'))),
      h('section.group', h('h2', 'Golem\'s voice'), row('Read replies aloud', '', toggle(p.speakReplies, x => { setPref({ speakReplies: x }); if (!x) hush(); }, 'Read replies aloud')), row('Voice', all.length ? '' : 'Windows has no voices installed', h('div.row', select(p.voice || all[0]?.voiceURI || '', all.map(x => [x.voiceURI, `${x.name} (${x.lang})`]), x => setPref({ voice: x }), 'Voice'), h('button.btn.sm', { onclick: () => speak(`Right then, ${state.prefs.nick}. This is how I sound.`) }, 'Try it'))), row('Speed', '', select(String(p.voiceRate), [['0.8', 'Slower'], ['1', 'Normal'], ['1.2', 'Faster'], ['1.4', 'Much faster']], x => setPref({ voiceRate: +x }), 'Speed'))),
      h('section.group', h('h2', 'Hey Golem (experimental)'), row('Listen for "Hey Golem"', 'Keeps the microphone open while Golem runs, and shows that at the bottom of the window. Windows listens for those words on this PC and nothing is recorded. It has not been proven on many PCs, so it may miss you or wake by mistake.', toggle(p.wakeWord, async x => { await setPref({ wakeWord: x }); if (x) wakeOn(); else wakeOff(); }, 'Wake word'))));
  }, 'permissions');
  speechSynthesis.getVoices(); if (state.prefs.wakeWord) wakeOn();
}
