// The classic Golem screens run in a frame. This is everything they can reach.
import { call, toast, promptBox, h, $ } from './lib.js';
import { state, on, emit, nav } from './state.js';
let data = { app: null, texts: {}, ext: {} }, frame = null, win = null, ready = null, asked = 0;
const reloads = new Set(), links = new Set(), streams = new Map();
on('ask', ({ id, text }) => streams.get(id)?.(text));

const shell = {
  saveKeys: part => { data.app = { ...(data.app || {}), ...structuredClone(part) }; call('legacy:save', part).catch(e => toast('Not saved: ' + e.message, { bad: true })); },
  async ask(prompt, { system, image, json, signal, onText } = {}) {
    if (!state.ai.ready) { nav.go('settings/ai'); throw new Error('Set up an AI provider in Settings first.'); }
    const id = 'q' + Date.now() + (asked++); streams.set(id, t => onText?.(t)); const stop = () => call('ai:ask-stop', { id }).catch(() => {}); signal?.addEventListener('abort', stop, { once: true });
    try { return await call('ai:ask', { id, prompt, system, image: image || undefined, json }); } finally { streams.delete(id); signal?.removeEventListener('abort', stop); }
  },
  openChat: text => nav.chat(text), open: view => nav.go(view), voice: () => nav.voice(), toast: t => toast(t),
  speak: text => emit('speak', text), notify: text => toast(text), promptText: q => promptBox(q, { long: true }),
  pdfText: buffer => call('files:pdf-text', { data: buffer }), today: snap => { state.today = snap; emit('today', snap); call('legacy:today', snap).catch(() => {}); },
  mcp: () => state.features.mcp || null, tts: true,
  assets: { upload: async file => { const f = await call('files:add', { name: file.name, type: file.type, data: await file.arrayBuffer() }); return { id: f.id, contentType: f.type }; } },
  downloads: { save: ({ filename, data: text }) => call('files:save-text', { name: filename, text }) },
  onReload: fn => reloads.add(fn), onConnections: fn => links.add(fn)
};
const storage = {
  getItem: k => k === 'golem.v1' ? (data.app ? JSON.stringify(data.app) : null) : k === 'golem.ext.v1' ? JSON.stringify(data.ext || {}) : data.texts[k] ?? null,
  setItem: (k, v) => { data.texts[k] = String(v); call('legacy:text', { key: k, value: String(v) }).catch(e => toast('Not saved: ' + e.message, { bad: true })); },
  removeItem: k => { delete data.texts[k]; }
};
window.GolemHost = { shell, storage, loaded: w => { win = w; ready?.(); }, moved: view => { if (view && frame && !frame.hidden && nav.current?.() !== 'tab/' + view) nav.go('tab/' + view); }, key: e => emit('key', e), active: () => { $('.popmenu')?.remove(); } };

async function refresh() { data = await call('legacy:load'); for (const fn of reloads) { try { fn(); } catch (e) { console.warn(e.message); } } }
on('records', () => refresh().catch(() => {}));
on('memory', () => refresh().catch(() => {}));
on('frame-links', () => { for (const fn of links) fn(); });

// Starts the frame once, in the background, so today's plan is known even before a classic tab is opened.
export async function startFrame() {
  if (frame) return; data = await call('legacy:load');
  frame = h('iframe', { src: '/legacy/index.html#home', title: 'Golem screens', tabIndex: -1 }); frame.className = 'away';
  const done = new Promise(r => { ready = r; }); $('#frames').append(frame); await Promise.race([done, new Promise(r => setTimeout(r, 8000))]);
}
export async function showFrame(view) { await startFrame(); frame.className = ''; if (win && win.location.hash !== '#' + view) win.location.hash = '#' + view; }
export function hideFrame() { if (frame) frame.className = 'away'; }
export const frameWindow = () => win;
