'use strict';
// One interface over the supported AI services. Keys are passed in by the main process and never leave it.
// Messages: { role: 'system'|'user'|'assistant'|'tool', content, images: [dataUrl], audio: {mime,data}, toolCalls, toolCallId, name, raw }
const SPECS = {
  gemini: { label: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta', kind: 'gemini', model: 'gemini-3.5-flash-lite', audio: true, needsKey: true,
    note: 'Has a free tier. Google\'s terms say API users must be 18 or older, and on the free tier Google may use what you send to improve its products, including human review.' },
  ollama: { label: 'Ollama (on this PC)', base: 'http://127.0.0.1:11434', kind: 'ollama', model: '', needsKey: false, local: true,
    note: 'Runs on your own computer. Nothing you type leaves the PC, but answers are slower and depend on the model you installed.' },
  anthropic: { label: 'Anthropic Claude', base: 'https://api.anthropic.com/v1', kind: 'anthropic', model: 'claude-haiku-5-5', needsKey: true,
    note: 'Paid by use. API accounts are for people 18 or older.' },
  openai: { label: 'OpenAI', base: 'https://api.openai.com/v1', kind: 'compatible', model: 'gpt-6-luna', needsKey: true, note: 'Paid by use. Check the provider\'s age and parental permission rules.' },
  xai: { label: 'xAI Grok', base: 'https://api.x.ai/v1', kind: 'compatible', model: 'grok-4.7', needsKey: true, note: 'Paid by use. Check the provider\'s age and parental permission rules.' },
  deepseek: { label: 'DeepSeek', base: 'https://api.deepseek.com', kind: 'compatible', model: 'deepseek-flash', needsKey: true, note: 'Paid by use. The company and its servers are in China, so its own data rules apply.' },
  groq: { label: 'Groq', dayHeader: 'x-ratelimit-limit-requests', base: 'https://api.groq.com/openai/v1', kind: 'compatible', model: 'openai/gpt-oss-120b', needsKey: true, note: 'Has a free plan without a card, with a small limit for each day. Runs open models such as OpenAI\'s gpt-oss. Not the same as Grok.' },
  openrouter: { label: 'OpenRouter', base: 'https://openrouter.ai/api/v1', kind: 'compatible', model: 'openrouter/free', keyCheck: '/key', needsKey: true, note: 'A gateway to many models. Each one has its own price and data rules. openrouter/free picks one of the models that are free that day.' },
  custom: { label: 'Compatible endpoint', base: '', kind: 'compatible', model: '', needsKey: false, note: 'Any service that speaks the OpenAI chat format.' }
};
class ProviderError extends Error { constructor(message, code) { super(message); this.name = 'ProviderError'; this.code = code; } }

const isLoopback = h => /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/.test(h);
function resolve(config = {}) {
  const spec = SPECS[config.provider];
  if (!spec) throw new ProviderError('Choose an AI provider in Systems first.', 'no-provider');
  let base = spec.base;
  if (config.provider === 'custom' || (config.provider === 'ollama' && config.base)) {
    let url; try { url = new URL(config.base); } catch { throw new ProviderError('Enter a valid API address.', 'config'); }
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback(url.hostname))) throw new ProviderError('Use an https address. Plain http only works for this computer.', 'config');
    if (url.username || url.password) throw new ProviderError('Put the key in the key box, not in the address.', 'config');
    if (spec.local && !isLoopback(url.hostname)) throw new ProviderError('Ollama must run on this computer. For another machine, use "Compatible endpoint".', 'config');
    base = url.href;
  }
  const key = String(config.key || '');
  if (spec.needsKey && !key) throw new ProviderError(`Add your ${spec.label} API key in Systems.`, 'no-key');
  const headers = { 'Content-Type': 'application/json' };
  if (key && spec.kind === 'compatible') headers.Authorization = 'Bearer ' + key;
  if (spec.kind === 'anthropic') { headers['x-api-key'] = key; headers['anthropic-version'] = '2023-06-01'; }
  if (spec.kind === 'gemini') headers['x-goog-api-key'] = key;
  return { ...spec, base: base.replace(/\/+$/, ''), headers };
}
async function checked(response, label) {
  if (response.ok) return response;
  let detail = '', info = null;
  try { const e = JSON.parse(await response.text())?.error; detail = e?.message || ''; info = Array.isArray(e?.details) ? e.details : null; } catch { /* body is optional */ }
  const s = response.status, more = detail ? ` (${detail.slice(0, 200)})` : '';
  // Google words every limit as "exceeded your current quota". Its details say which one: for a minute, or for the day.
  const quota = s === 429 && info?.find(d => /QuotaFailure/.test(d?.['@type'] || ''));
  if (quota) {
    const daily = /PerDay/i.test(JSON.stringify(quota)) || /\blimit: 0\b/.test(detail), wait = parseFloat(info.find(d => /RetryInfo/.test(d?.['@type'] || ''))?.retryDelay) || 0;
    const max = daily ? Number(quota.violations?.find(v => /PerDay/i.test(v?.quotaId || ''))?.quotaValue) : NaN;
    throw Object.assign(new ProviderError(daily ? `${label} says this model has no free requests left today. It starts again at midnight Pacific time. You can pick another model in Systems.` : `${label} says you have hit its limit. Wait a bit and try again.`, 'limit'), { daily, wait, ...(Number.isFinite(max) ? { max } : {}) });
  }
  // No money left is something else than going too fast: waiting does not help.
  if (s === 402 || /credit balance|insufficient[_ ](quota|balance|credits?|funds)|exceeded your current quota|used all available credits|no credits/i.test(detail)) throw new ProviderError(`${label} says this account has no credit. Add some on its website, or pick another AI.${more}`, 'credit');
  if (s === 401 || s === 403 || (s === 400 && /api key/i.test(detail))) throw new ProviderError(`${label} refused the key. Check it in Systems.${more}`, 'auth');
  if (s === 404) throw new ProviderError(`${label} does not know that model. Pick another one in Systems.${more}`, 'model');
  if (s === 429) throw new ProviderError(`${label} says you have hit its limit. Wait a bit and try again.${more}`, 'limit');
  if (s >= 500) throw new ProviderError(`${label} is having problems right now (error ${s}). Try again shortly.`, 'down');
  throw new ProviderError(`${label} could not handle that request (error ${s}).${more}`, 'request');
}
async function call(p, path, init, fetcher) {
  try { return await checked(await fetcher(p.base + path, { ...init, headers: p.headers, redirect: 'error' }), p.label); }
  catch (e) {
    if (e instanceof ProviderError || e?.name === 'AbortError' || e?.name === 'TimeoutError') throw e;
    throw new ProviderError(p.local ? 'Ollama is not answering. Open the Ollama app and try again.' : `Could not reach ${p.label}. Check your internet connection.`, 'network');
  }
}
async function models(config, signal, fetcher = fetch) {
  const p = resolve(config);
  const data = await (await call(p, p.kind === 'ollama' ? '/api/tags' : p.kind === 'gemini' ? '/models?pageSize=200' : '/models', { signal }, fetcher)).json();
  if (p.kind === 'ollama') return (data.models || []).map(m => m.name);
  if (p.kind === 'gemini') return (data.models || []).filter(m => m.supportedGenerationMethods?.includes('generateContent')).map(m => m.name.replace(/^models\//, ''));
  return (data.data || []).map(m => m.id);
}
// Does the key work? Costs nothing. OpenRouter shows its models to everybody, so it is asked about the key itself.
async function checkKey(config, signal, fetcher = fetch) { const p = resolve(config); await call(p, p.keyCheck || (p.kind === 'gemini' ? '/models?pageSize=1' : '/models'), { signal }, fetcher); }
function dataPart(url, kinds) {
  const m = String(url || '').match(/^data:([a-z]+\/[a-z0-9.+-]+)(?:;[a-z]+=[^;,]+)*;base64,([A-Za-z0-9+/=]+)$/i);
  return m && kinds.test(m[1]) ? { mime: m[1], data: m[2] } : null;
}
const pics = m => (m.images || []).map(i => dataPart(i, /^image\/(png|jpeg|webp)$/)).filter(Boolean);
const text = m => String(m.content ?? '').slice(0, 120000);
// Gemini accepts a subset of JSON Schema, and one bad tool makes it refuse the whole message.
const plainSchema = v => Array.isArray(v) ? v.map(plainSchema) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !['additionalProperties', '$schema', 'default'].includes(k)).map(([k, x]) => [k, plainSchema(x)])) : v;

function bodyFor(p, config, messages, options = {}) {
  const model = String(config.model || p.model || '').trim();
  if (!model) throw new ProviderError('Choose a model in Systems first.', 'config');
  const system = messages.filter(m => m.role === 'system').map(text).join('\n\n'), rest = messages.filter(m => m.role !== 'system');
  if (!rest.length) throw new ProviderError('There is no message to send.', 'request');
  const tools = options.tools?.length ? options.tools : null;
  if (p.kind === 'gemini') {
    const contents = [];
    for (const m of rest) {
      let role = 'user', parts;
      if (m.role === 'assistant') { role = 'model'; parts = m.raw?.kind === 'gemini' ? m.raw.parts : [...(text(m) ? [{ text: text(m) }] : []), ...(m.toolCalls || []).map(t => ({ functionCall: { name: t.name, args: t.args } }))]; }
      else if (m.role === 'tool') parts = [{ functionResponse: { name: m.name, ...(m.toolCallId && !m.toolCallId.startsWith('local-') ? { id: m.toolCallId } : {}), response: { result: text(m) } } }];
      else { parts = [{ text: text(m) }, ...pics(m).map(x => ({ inlineData: { mimeType: x.mime, data: x.data } }))]; if (m.audio) parts.push({ inlineData: { mimeType: m.audio.mime, data: m.audio.data } }); }
      if (!parts.length) continue;
      const last = contents.at(-1);
      if (last && last.role === role && role === 'user') last.parts.push(...parts); else contents.push({ role, parts: [...parts] });
    }
    const body = { contents };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    if (tools) body.tools = [{ functionDeclarations: tools.map(t => ({ name: t.name, description: t.description, ...(Object.keys(t.parameters?.properties || {}).length ? { parameters: plainSchema(t.parameters) } : {}) })) }];
    if (options.searchWeb && !tools) body.tools = [{ google_search: {} }];
    body.generationConfig = { ...(options.json ? { responseMimeType: 'application/json' } : {}), ...(options.maxTokens ? { maxOutputTokens: options.maxTokens } : {}), ...(options.thinking && /^(models\/)?gemini-([3-9]|\d\d)/.test(model) ? { thinkingConfig: { thinkingLevel: options.thinking } } : {}) };
    return { path: `/models/${encodeURIComponent(model.replace(/^models\//, ''))}:streamGenerateContent?alt=sse`, body, format: 'sse' };
  }
  if (p.kind === 'anthropic') {
    const out = [];
    for (const m of rest) {
      const role = m.role === 'assistant' ? 'assistant' : 'user';
      const content = m.role === 'assistant' ? (m.raw?.kind === 'anthropic' ? m.raw.parts : null) || [...(text(m) ? [{ type: 'text', text: text(m) }] : []), ...(m.toolCalls || []).map(t => ({ type: 'tool_use', id: t.id, name: t.name, input: t.args }))]
        : m.role === 'tool' ? [{ type: 'tool_result', tool_use_id: m.toolCallId, content: text(m) || 'done' }]
        : [...pics(m).map(x => ({ type: 'image', source: { type: 'base64', media_type: x.mime, data: x.data } })), { type: 'text', text: text(m) || '(no text)' }];
      if (!content.length) continue;
      if (out.at(-1)?.role === role) out.at(-1).content.push(...content); else out.push({ role, content });
    }
    const body = { model, stream: true, max_tokens: options.maxTokens || 16000, messages: out };
    if (system) body.system = system;
    if (tools) body.tools = tools.map(t => ({ name: t.name, description: t.description, input_schema: t.parameters }));
    return { path: '/messages', body, format: 'sse' };
  }
  const list = messages.filter(m => text(m) || m.toolCalls?.length || m.role === 'tool' || m.images?.length).map(m => {
    if (p.kind === 'ollama') return { role: m.role, content: text(m), ...(pics(m).length ? { images: pics(m).map(x => x.data) } : {}), ...(m.toolCalls?.length ? { tool_calls: m.toolCalls.map(t => ({ function: { name: t.name, arguments: t.args } })) } : {}), ...(m.role === 'tool' ? { tool_name: m.name } : {}) };
    if (m.role === 'tool') return { role: 'tool', tool_call_id: m.toolCallId, content: text(m) };
    if (m.toolCalls?.length) return { role: 'assistant', content: text(m) || null, tool_calls: m.toolCalls.map(t => ({ id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args) } })) };
    return { role: m.role, content: pics(m).length ? [{ type: 'text', text: text(m) }, ...pics(m).map(x => ({ type: 'image_url', image_url: { url: `data:${x.mime};base64,${x.data}` } }))] : text(m) };
  });
  const body = { model, stream: true, messages: list };
  if (tools) body.tools = tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
  if (p.kind === 'ollama') { if (options.json) body.format = 'json'; return { path: '/api/chat', body, format: 'ndjson' }; }
  if (options.maxTokens) body.max_tokens = options.maxTokens;
  if (options.json) body.response_format = { type: 'json_object' };
  return { path: '/chat/completions', body, format: 'sse' };
}
async function* records(response, format) {
  const reader = response.body.getReader(), decoder = new TextDecoder(); let pending = '', data = [];
  const parse = line => { try { return JSON.parse(line); } catch { throw new ProviderError('The provider sent a reply Golem could not read.', 'stream'); } };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      pending += decoder.decode(value || new Uint8Array(), { stream: !done });
      const lines = pending.split(/\r?\n/); pending = lines.pop() || '';
      if (done && pending) { lines.push(pending); pending = ''; }
      for (const line of lines) {
        if (format === 'ndjson') { if (line.trim()) yield parse(line); continue; }
        if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
        else if (!line && data.length) { const joined = data.join('\n'); data = []; if (joined !== '[DONE]') yield parse(joined); }
      }
      if (done) break;
    }
    if (data.length && data.join('\n') !== '[DONE]') yield parse(data.join('\n'));
  } finally { reader.releaseLock(); }
}
const safeArgs = v => { if (v && typeof v === 'object') return v; try { const o = JSON.parse(v || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return { _unreadable: true }; } };
// Streams a reply. onText gets the full text so far. Resolves to { text, toolCalls, raw, sources, stopped }.
async function chat(config, messages, { signal, onText, fetcher = fetch, ...options } = {}) {
  const p = resolve(config), req = bodyFor(p, config, messages, options);
  const response = await call(p, req.path, { method: 'POST', body: JSON.stringify(req.body), signal }, fetcher);
  let out = '', finish = ''; const usage = { input: 0, output: 0 }, max = p.dayHeader ? Number(response.headers?.get(p.dayHeader)) : 0; if (max > 0) usage.max = max; const calls = new Map(), parts = [], sources = [];
  const say = t => { if (t) { out += t; onText?.(out); } };
  for await (const x of records(response, req.format)) {
    if (x.error) throw new ProviderError(`${p.label} reported an error${x.error.message ? ': ' + String(x.error.message).slice(0, 200) : '.'}`, 'stream');
    if (p.kind === 'gemini') {
      if (x.usageMetadata) { usage.input = x.usageMetadata.promptTokenCount || 0; usage.output = (x.usageMetadata.candidatesTokenCount || 0) + (x.usageMetadata.thoughtsTokenCount || 0); }
      if (x.promptFeedback?.blockReason) throw new ProviderError('Gemini declined to answer that.', 'blocked');
      const c = x.candidates?.[0]; if (c?.finishReason) finish = c.finishReason;
      for (const part of c?.content?.parts || []) {
        const last = parts.at(-1);
        // Signatures must go back exactly as they came, so only plain text pieces are merged.
        if (part.text !== undefined && !part.thoughtSignature && last && last.text !== undefined && !last.thoughtSignature && !!last.thought === !!part.thought) last.text += part.text; else parts.push({ ...part });
        if (part.text && !part.thought) say(part.text);
        if (part.functionCall) calls.set(calls.size, { id: part.functionCall.id || `local-${calls.size + 1}`, name: part.functionCall.name, args: part.functionCall.args || {} });
      }
      for (const g of c?.groundingMetadata?.groundingChunks || []) if (g.web?.uri) sources.push({ url: g.web.uri, title: g.web.title || '' });
    } else if (p.kind === 'anthropic') {
      const u = x.message?.usage || x.usage; if (u) { if (u.input_tokens !== undefined) usage.input = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0); usage.output = u.output_tokens || usage.output; }
      // Blocks are kept whole: thinking blocks must go back unchanged while a tool loop runs.
      if (x.type === 'content_block_start') { parts[x.index] = { ...x.content_block }; if (x.content_block?.type === 'tool_use') calls.set(x.index, { id: x.content_block.id, name: x.content_block.name, args: '' }); }
      const block = parts[x.index];
      if (block && x.delta?.type === 'text_delta') block.text = (block.text || '') + x.delta.text;
      if (block && x.delta?.type === 'thinking_delta') block.thinking = (block.thinking || '') + x.delta.thinking;
      if (block && x.delta?.type === 'signature_delta') block.signature = (block.signature || '') + x.delta.signature;
      if (x.delta?.type === 'text_delta') say(x.delta.text);
      if (x.delta?.type === 'input_json_delta' && calls.has(x.index)) calls.get(x.index).args += x.delta.partial_json;
      if (x.delta?.stop_reason) finish = x.delta.stop_reason;
    } else if (p.kind === 'ollama') {
      say(x.message?.content); if (x.done) { usage.input = x.prompt_eval_count || 0; usage.output = x.eval_count || 0; }
      for (const t of x.message?.tool_calls || []) calls.set(calls.size, { id: `local-${calls.size + 1}`, name: t.function?.name, args: t.function?.arguments || {} });
      if (x.done_reason) finish = x.done_reason;
    } else {
      if (x.usage) { usage.input = x.usage.prompt_tokens || 0; usage.output = x.usage.completion_tokens || 0; }
      const c = x.choices?.[0]; say(c?.delta?.content); if (c?.finish_reason) finish = c.finish_reason;
      for (const t of c?.delta?.tool_calls || []) {
        const i = t.index ?? calls.size, cur = calls.get(i) || { id: '', name: '', args: '' };
        cur.id = t.id || cur.id; cur.name += t.function?.name || ''; cur.args += t.function?.arguments || ''; calls.set(i, cur);
      }
    }
  }
  if (p.kind === 'anthropic') {
    if (finish === 'refusal') throw new ProviderError(`${p.label} declined to answer that.`, 'blocked');
    if (finish !== 'tool_use') calls.clear(); // a cut-off tool call must never run
    for (const [i, c] of calls) parts[i].input = safeArgs(c.args);
  }
  const toolCalls = [...calls.values()].filter(c => c.name).map((c, i) => ({ id: c.id || `local-${i + 1}`, name: c.name, args: safeArgs(c.args) }));
  if (!out && !toolCalls.length) throw new ProviderError(/safety|blocked|prohibited/i.test(finish) ? `${p.label} declined to answer that.` : `${p.label} sent an empty reply. Try again.`, 'empty');
  return { text: out, toolCalls, raw: p.kind === 'gemini' || p.kind === 'anthropic' ? { kind: p.kind, parts: parts.filter(b => b && (b.type !== 'text' || b.text)) } : null, sources, usage, cut: /max|length/i.test(finish) };
}
module.exports = { SPECS, ProviderError, resolve, models, checkKey, bodyFor, chat, records, isLoopback };
