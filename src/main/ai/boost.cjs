'use strict';
// The creation boost: projects, and chats that make something, use a stronger AI model than the rest of Golem.
// Free plans allow few requests a day on strong models, so every request has a list of models to try. A model that
// reached its limit rests until it works again, and the last on the list is always Golem's own AI.
const { SPECS } = require('./providers.cjs');
const MIN = 60e3, LONG = 420000;
// Strong models that are on each provider's free plan (checked December 2026), best first. Google allowed about 20 requests a day on each.
const STRONG = { gemini: ['gemini-4-hydrogen', 'gemini-3.8-flash'], openrouter: ['z-ai/glm-5.3:free', 'openrouter/free'] };
const LIGHT = /flash-lite|openrouter\/free/i; // a model the owner chose that is not one of the light ones counts as strong already
// Problems another model may not have. A refusal, a wrong key or local-only mode is not one of them.
const ELSEWHERE = new Set(['limit', 'credit', 'model', 'down', 'timeout', 'stream', 'empty', 'request', 'network']);
const MAKE = /\b(make|build|create|design|code|write|draw|generate|program|develop)\b[^.?!\n]{0,120}\b(games?|apps?|(web ?)?pages?|web ?sites?|quiz(zes)?|tools?|scripts?|programs?|code|html|css|animations?|svg|pictures?|drawings?|diagrams?|logos?|posters?|dashboards?|calculators?|timers?|simulat(or|ion)s?|trackers?|roblox|creations?)\b/i;
const CHANGE = /\b(change|fix|improve|add|remove|make it|redo|update|bigger|smaller|faster|slower|better|bug|broken|does ?n[o']t work|not working)\b/i;
const GUIDE = `When you make a page, game, tool or picture for the owner:
- First decide who uses it, the one thing it must do well, and what happens on every click and key.
- Give it one look that fits the subject: two or three colours, one accent, clear text sizes, good contrast. No generic purple gradient, no rows of identical cards.
- Build all of it: no dead buttons, no "rest goes here", no invented numbers shown as real. It must work in a narrow and a wide window, with mouse, touch and keyboard.
- Start, empty, win, lose and error all need a proper screen. Games move by elapsed time, get harder slowly and can be restarted at once.
- Read your code once as the person using it before you hand it over, and fix what breaks. Then go through the request point by point and find the line of code that does each one. Where your plan and the code differ, correct one of them.
- "Newest first" goes by the date a person entered, not by when it was added. For today and this week use getFullYear, getMonth and getDate: toISOString is UTC, and in the evening that is already tomorrow. A repeated button says what it belongs to: "Delete Lacrosse, March 3".
- Save it with make_creation, and do not paste its code into your answer. Only use ids that a tool gave you.
- You cannot run code yourself. Golem tests the page after your answer and shows the owner the results. So never say that you tested or checked something. When the owner wants test cases, write what to do and what should happen, under "To check". Name every wish that is not met.`;
const name = (provider, model) => model || SPECS[provider]?.label || provider;
const idOf = u => `${u.provider}|${u.model}`;
// Google counts days in Pacific time.
function untilMidnightPacific(now) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour12: false, hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(now).map(x => [x.type, +x.value])); return 864e5 - ((p.hour % 24) * 3600 + p.minute * 60 + p.second) * 1000 + 30e3; }
const restFor = (e, now) => e.code === 'limit' ? e.daily ? untilMidnightPacific(now) : Math.min(Math.max((e.wait || 60) * 1000, 5000), 10 * MIN) : e.code === 'credit' || e.code === 'model' ? 360 * MIN : ['request', 'empty', 'stream'].includes(e.code) ? 0 : 2 * MIN;
// What tools did so far, as plain text. A model cannot always continue from another model's tool calls.
function plain(messages) {
  return messages.map(m => {
    if (m.role === 'assistant' && m.toolCalls?.length) return { role: 'assistant', content: [m.content, ...m.toolCalls.map(t => { const a = JSON.stringify(t.args); return `(I used ${t.name} with ${a.length > 4000 ? a.slice(0, 4000) + ' ... (shortened)' : a})`; })].filter(Boolean).join('\n') };
    if (m.role === 'tool') return { role: 'user', content: `<app_notes>\nResult of ${m.name}:\n${m.content}\n</app_notes>` };
    const { raw, ...rest } = m; void raw; return rest;
  });
}

class Boost {
  constructor({ store, ai, audit, now = () => new Date() }) { Object.assign(this, { store, ai, audit, now }); this.resting = new Map(); }
  // on: the boost. test: try out pages and fix them. pick: '' picks the best free one, 'golem' is Golem's own AI, or a provider with a model.
  settings() { const v = this.store.get('boost', {}); return { on: v.on !== false, test: v.test !== false, provider: SPECS[v.provider] || v.provider === 'golem' ? v.provider : '', model: v.model || '' }; }
  save(patch) { const now = { ...this.settings(), ...patch }; if ('provider' in patch) Object.assign(now, this.valid(patch)); this.store.set('boost', now); this.audit.add({ actor: 'owner', action: 'AI for projects changed', target: now.on ? this.label(now) : 'Boost off' }); return this.describe(); }
  valid({ provider = '', model = '' }) {
    model = String(model).trim(); if (!provider || provider === 'golem') return { provider, model: '' }; const spec = SPECS[provider]; if (!spec) throw new Error('Golem does not know that AI.');
    if (spec.needsKey && !this.ai.vault.has(provider)) throw new Error(`${spec.label} needs a key first.`); if (!model && !spec.model) throw new Error('Write the name of the model.'); return { provider, model };
  }
  label({ provider, model }) { return !provider ? 'Best free one' : provider === 'golem' ? 'Same as Golem' : `${SPECS[provider].label}${model ? ': ' + model : ''}`; }
  // The models for one request, best first. pick: what a single project uses instead of the setting for all projects.
  list(pick = null) {
    const set = this.settings(), own = this.ai.config(), mine = { provider: own.provider, model: own.model }; if (!set.on && !pick?.provider) return [mine]; const { provider, model } = pick?.provider ? pick : set; if (provider === 'golem') return [mine];
    // One the owner picked on this PC stays on this PC, whatever happens.
    if (provider && SPECS[provider].local) return [{ provider, model: model || SPECS[provider].model }]; let out;
    if (provider) out = [...(model ? [model] : STRONG[provider] || [SPECS[provider].model]).map(m => ({ provider, model: m })), ...(model && STRONG[provider] && own.provider !== provider ? [{ provider, model: STRONG[provider].at(-1) }] : []), mine];
    else out = !STRONG[mine.provider] ? [mine] : LIGHT.test(mine.model) ? [...STRONG[mine.provider].map(m => ({ provider: mine.provider, model: m })), mine] : [mine, ...STRONG[mine.provider].map(m => ({ provider: mine.provider, model: m }))];
    return out.filter((u, i) => out.findIndex(x => idOf(x) === idOf(u)) === i);
  }
  // Is there something better than Golem's own AI to ask?
  strong(pick) { const l = this.list(pick), own = this.ai.config(); return l.length > 1 || idOf(l[0]) !== idOf(own); }
  // One request. The answer says who gave it (by) and why an earlier one on the list did not (instead).
  async chat(messages, options = {}, pick = null) {
    const list = this.list(pick), own = this.ai.config(), ownId = idOf(own), t = +this.now(), awake = list.filter(u => !((this.resting.get(idOf(u))?.until || 0) > t)), tries = awake.length ? awake : list.slice(-1); let missed = tries[0] === list[0] ? null : { from: list[0], why: this.resting.get(idOf(list[0]))?.why || 'limit' }, last;
    for (const u of tries) {
      const id = idOf(u), moved = messages.some(m => m.toolCalls?.length && m.by && m.by !== id), normal = id === ownId;
      try {
        const go = () => this.ai.chat(moved ? plain(messages) : messages, { ...options, ...(normal && list.length === 1 && !pick?.provider ? {} : { timeout: Math.max(options.timeout || 0, LONG), ...(u.provider === 'gemini' ? { thinking: 'high' } : {}) }), ...(normal ? {} : { use: u }) });
        // An empty or broken answer is often a one-off, also from a strong model. It gets one more chance before a lighter one takes over.
        const r = await go().catch(e => { if (options.signal?.aborted || !['empty', 'stream'].includes(e.code)) throw e; return go(); });
        return { ...r, by: id, model: name(u.provider, u.model), ...(missed ? { instead: this.explain(missed, u) } : {}) };
      } catch (e) {
        if (options.signal?.aborted || !ELSEWHERE.has(e.code)) throw e; last = e; const ms = restFor(e, this.now()); if (ms && list.length > 1) this.resting.set(id, { until: +this.now() + ms, why: e.daily ? 'daily' : e.code }); missed ||= { from: u, why: e.daily ? 'daily' : e.code };
      }
    }
    throw last;
  }
  explain({ from, why }, to) { return `${name(from.provider, from.model)} ${{ daily: 'has reached its free limit for today', limit: 'has reached its limit for the moment', credit: 'has no free use left', model: 'is not available', request: 'could not handle this' }[why] || 'did not answer'}, so ${name(to.provider, to.model)} helped.`; }
  wants(text, hasCreations = false) { return this.settings().on && (MAKE.test(text) || (hasCreations && CHANGE.test(text))); }
  describe() {
    const s = this.settings(), t = +this.now(), own = this.ai.config(), can = id => !SPECS[id].needsKey || this.ai.vault.has(id);
    return { ...s, label: this.label(s), own: name(own.provider, own.model), now: this.list().map(u => ({ provider: SPECS[u.provider]?.label || '', model: u.model, resting: (this.resting.get(idOf(u))?.until || 0) > t })),
      choices: Object.entries(SPECS).map(([id, x]) => ({ id, name: x.label, note: x.note, needsKey: x.needsKey, hasKey: can(id) && x.needsKey, model: STRONG[id]?.[0] || x.model, free: !!STRONG[id] || id === 'groq' || !!x.local })) };
  }
}
module.exports = { Boost, STRONG, GUIDE, plain, untilMidnightPacific };
