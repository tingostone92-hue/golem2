'use strict';
// Picks the provider, adds the key, and runs requests. Callers never see the key.
const { SPECS, ProviderError, chat, models, checkKey, resolve } = require('./providers.cjs');
const { newId } = require('../core/util.cjs');

class AI {
  constructor({ store, vault, audit, fetcher }) { this.store = store; this.vault = vault; this.audit = audit; this.fetcher = fetcher || ((...a) => fetch(...a)); this.running = new Map(); this.used = null; }
  settings() { const v = this.store.get('ai', {}); return { provider: SPECS[v.provider] ? v.provider : '', model: v.model || '', base: v.base || '', privateMode: !!v.privateMode }; }
  describe() {
    const st = this.settings();
    return { ...st, ready: this.ready(), providers: Object.entries(SPECS).map(([id, x]) => ({ id, label: x.label, note: x.note, needsKey: x.needsKey, local: !!x.local, model: x.model, hasKey: this.vault.has(id) })) };
  }
  // use: another provider than Golem's own for one request, { provider, model }.
  config(use) {
    if (use) return { provider: use.provider, model: use.model || SPECS[use.provider]?.model || '', base: this.settings().provider === use.provider ? this.settings().base : '', key: this.vault.get(use.provider) };
    const st = this.settings(); return { provider: st.provider, model: st.model || SPECS[st.provider]?.model || '', base: st.base, key: st.provider ? this.vault.get(st.provider) : '' };
  }
  ready() { try { const c = this.config(); resolve(c); return !!c.model; } catch { return false; } }
  hears() { const st = this.settings(); return !!SPECS[st.provider]?.audio && this.ready() && !(st.privateMode && !this.isLocal()); }
  isLocal(use) { return !!SPECS[(use || this.settings()).provider]?.local; }
  checkKey(provider, key) { return checkKey({ provider, key: String(key).trim() }, AbortSignal.timeout(15000), this.fetcher); }
  save({ provider, model, base, privateMode }) {
    if (provider && !SPECS[provider]) throw new Error('Unknown provider.');
    const st = this.settings();
    this.store.set('ai', { provider: provider ?? st.provider, model: model ?? st.model, base: base ?? st.base, privateMode: privateMode ?? st.privateMode });
    this.audit.add({ actor: 'owner', action: 'AI provider set', target: SPECS[provider ?? st.provider]?.label || 'none', detail: model ?? st.model });
  }
  setKey(provider, key) {
    if (!SPECS[provider]) throw new Error('Unknown provider.');
    const k = String(key || '').trim();
    if (!k) { this.vault.delete(provider); this.audit.add({ actor: 'owner', action: 'API key removed', target: SPECS[provider].label }); return; }
    if (/\s/.test(k) || k.length > 400) throw new Error('That does not look like an API key.');
    this.vault.set(provider, k, { label: SPECS[provider].label }); this.audit.add({ actor: 'owner', action: 'API key saved', target: SPECS[provider].label });
  }
  models(signal, use) { return models(this.config(use), signal || AbortSignal.timeout(15000), this.fetcher); }
  // from: which part of Golem or which agent asks, for the Usage page.
  from(name) { return { chat: (m, o) => this.chat(m, { ...o, from: name }), json: (m, o) => this.json(m, { ...o, from: name }) }; }
  // onStart: called before every request that is really sent, so a caller can count them and stop at a limit.
  async chat(messages, { signal, onText, onStart, use, from = '', timeout = 180000, ...options } = {}) {
    if (this.settings().privateMode && !this.isLocal(use)) throw new ProviderError('Local-only mode is on, and this provider runs on the internet. Turn it off in Systems or switch to Ollama.', 'private');
    onStart?.(); const id = newId('r'), ctl = new AbortController(), timer = setTimeout(() => ctl.abort(new ProviderError('The AI took too long to answer.', 'timeout')), timeout);
    const stop = () => ctl.abort(signal.reason); if (signal?.aborted) stop(); signal?.addEventListener('abort', stop, { once: true });
    this.running.set(id, ctl);
    const config = this.config(use);
    try { const r = await chat(config, messages, { ...options, signal: ctl.signal, onText, fetcher: this.fetcher }); this.used?.(config.provider, { ...r.usage, from, model: config.model }); return r; }
    catch (e) { if (e.code === 'limit') this.used?.(config.provider, { limited: true, from, model: config.model, max: e.max }); if (ctl.signal.aborted) throw ctl.signal.reason instanceof Error ? ctl.signal.reason : Object.assign(new Error('Stopped.'), { name: 'AbortError' }); throw e; }
    finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); this.running.delete(id); }
  }
  // One request that must come back as JSON. Retries once when the reply cannot be read. send: another way to ask, such as the boost.
  async json(messages, { send, ...options } = {}) {
    let last;
    for (let i = 0; i < 2; i++) {
      const r = await (send || ((m, o) => this.chat(m, o)))(i ? [...messages, { role: 'user', content: 'Reply again with valid JSON only. No other text.' }] : messages, { ...options, json: true });
      const t = r.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      try { return JSON.parse(t); } catch { const m = t.match(/[[{][\s\S]*[\]}]/); try { if (m) return JSON.parse(m[0]); } catch { /* try again */ } last = t; }
    }
    throw new ProviderError('The AI did not answer in the format Golem needed. Try again, or pick another model.' + (last ? '' : ''), 'json');
  }
}
module.exports = { AI };
