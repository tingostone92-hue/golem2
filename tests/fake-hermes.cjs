'use strict';
// A pretend Hermes Agent API server, shaped like the real one (runs, pending controls, stop), for automated tests.
const http = require('node:http'), KEY = 'hermes-test-key-0123456789';
// script: text => { output } or { ask: { question, choices }, after: answer => output } or { step: { command, description }, after: choice => output }
async function fakeHermes(script = text => ({ output: 'You said: ' + text })) {
  const S = { prompts: [], runs: new Map(), stopped: [], answers: [], script }, server = http.createServer(async (req, res) => {
    const send = (v, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); }; let raw = ''; for await (const c of req) raw += c; const body = raw ? JSON.parse(raw) : {}, p = req.url;
    if (req.headers.authorization !== 'Bearer ' + KEY) return send({ error: { message: 'Invalid gateway API key (API_SERVER_KEY)' } }, 401);
    if (p === '/v1/capabilities') return send({ object: 'hermes.api_server.capabilities', platform: 'hermes-agent', model: 'hermes-agent', features: { run_submission: true, run_status: true, run_stop: true } });
    if (p === '/v1/runs' && req.method === 'POST') {
      const id = 'run_' + (S.runs.size + 1), r = await S.script(body.input), run = { id, status: r.hang || r.ask || r.step ? 'running' : 'completed', output: r.output || '', controls: [], after: r.after }; S.prompts.push(body);
      if (r.ask) run.controls.push({ kind: 'clarify', prompt_id: 'q' + id, execution_generation: 3, choices: [], multi_select: false, ...r.ask }); if (r.step) { run.controls.push({ kind: 'approval', prompt_id: 'a' + id, execution_generation: 3, choices: ['once', 'deny'], ...r.step }); run.status = 'waiting_for_approval'; } S.runs.set(id, run); return send({ run_id: id, status: 'queued', replayed: false }, 202);
    }
    const m = /^\/v1\/runs\/([^/]+)(?:\/(\w+))?$/.exec(p), run = m && S.runs.get(m[1]); if (!run) return send({ error: { message: 'Run not found' } }, 404);
    if (!m[2]) return send({ object: 'hermes.run', run_id: run.id, status: run.status, output: run.output, pending_controls: run.controls, execution_generation: 3 });
    if (m[2] === 'stop') { S.stopped.push(run.id); run.status = 'cancelled'; return send({ run_id: run.id, status: 'stopping' }); }
    const c = run.controls[0], field = m[2] === 'approval' ? 'choice' : 'answer'; if (!c || Object.keys(body).sort().join() !== ['request_id', 'execution_generation', field].sort().join() || body.request_id !== c.prompt_id || body.execution_generation !== 3) return send({ error: { message: 'invalid_params' } }, 400);
    S.answers.push(body[field]); run.controls = []; run.output = run.after(body[field]); run.status = 'completed'; send({ run_id: run.id, status: 'resolved', prompt_id: c.prompt_id });
  }); await new Promise(r => server.listen(0, '127.0.0.1', r)); S.url = 'http://127.0.0.1:' + server.address().port; S.close = () => { server.close(); server.closeAllConnections(); }; return S;
}
module.exports = { fakeHermes, KEY };
